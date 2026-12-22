import { describe, expect, it } from "vitest";
import { NO_VERSION, SCHEMA, create, remove, set, type CanvasId, type FolderId, type NodeId, type Version } from "@/lib/model";
import type { World } from "@/lib/world";
import { fakeClock } from "../../tests/fake-clock";
import { fakeSupabase } from "../../tests/fake-supabase";
import { openCanvas } from "./canvas";
import { memoryFeed } from "./live";
import { MemoryStore, type PendingStore } from "./pending";
import { BACKOFF_MS, DEBOUNCE_MS, internals, startSync, statusWord, type Notice } from "./sync";
import { holdWorld, openWorld } from "./workspace";

const canvasId = "c1" as CanvasId;
const id = "n1" as NodeId;
const questionStyle = { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" as const };
const placement = { folderId: null, ord: 0, lastOpened: 0, view: { pan: { x: 0, y: 0 }, zoom: 1, openDocId: null, layout: "split" as const, libCollapsed: false, fitPending: false, docStates: {} } };
const preferences: World["preferences"] = { atHome: true, curCanvasId: null, homeView: "grid", homeLoc: null, settings: { grid: true }, qColor: "#F7D774", shapeKind: "square", shapeColor: "none", qSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", w: 210, h: 88 }, shapeSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", borderColor: "#2D2D2D", borderStyle: "solid", opacity: 100, w: null, h: null } };
const world = (role: "owner" | "viewer" = "owner"): World => ({
  canvases: [{ id: canvasId, name: "Sleep", nameVersion: 1 as Version, role, ink: 0, shared: false, questionCount: 0, placement }],
  folders: [],
  preferences,
});

function seed(server: ReturnType<typeof fakeSupabase>) {
  server.items.set(id, { canvas_id: canvasId, id, kind: "node", data: { text: "Why?", x: 0, y: 0, w: 210, h: 88 }, vers: { text: 1, box: 1 }, writers: { text: "tab-0", box: "tab-0" }, ver: 1, create_key: "k0", create_ver: 1, deleted: false, updated_by: "u2" });
}

async function tab(pending: PendingStore, server = fakeSupabase("u1"), clock = fakeClock()) {
  const notices: Notice[] = [];
  const sync = await startSync({ client: server.client, session: { user: { id: "u1" } }, notify: (n) => notices.push(n), clock, feed: memoryFeed(), pending });
  return { sync, server, clock, notices, store: holdWorld(world(), sync) };
}

describe("the engine", () => {
  it("writes pending entries at the tick, clears them on the answer, and a dead tab's entries replay under its writer", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server);
    const canvasA = await openCanvas(a.store, canvasId);
    a.server.hold = true;
    canvasA.act("canvas", [set(id, "text", { text: "Edited" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(await pending.load("u1" as never)).toMatchObject([{ scope: canvasId, item: id, group: "text", writer: a.sync[internals].writer, body: { op: "update", base: 1 } }]);
    // The write lands on the server, but the tab dies before its reply.
    a.server.hold = false;
    a.server.release();
    await a.clock.settle();
    expect(a.server.items.get(id)?.data.text).toBe("Edited");
    expect(await pending.load("u1" as never)).toEqual([]);

    // Again, and this time the tab dies with the reply lost: the entry stays.
    a.server.hold = true;
    canvasA.act("canvas", [set(id, "text", { text: "Edited twice" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(await pending.load("u1" as never, canvasId)).toHaveLength(1);
    a.server.drop(); // the write lands, but the reply never comes back
    await a.clock.settle();
    expect(a.server.items.get(id)?.data.text).toBe("Edited twice");
    canvasA.close();
    await a.sync.stop();

    // A new tab adopts the orphan and sends it under the old writer, which the guard exempts.
    const b = await tab(pending, a.server);
    b.server.hold = false;
    expect(b.server.calls).toHaveLength(2);
    await b.sync[internals].replay(world(), null);
    await b.clock.advance(1);
    expect(b.server.calls).toHaveLength(3);
    expect(b.server.calls[2].writer).toBe(a.sync[internals].writer);
    expect(b.server.calls[2].writes[0]).toMatchObject({ groups: { text: { base: 2, fields: { text: "Edited twice" } } } }); // based on the first edit, as acknowledged
    expect(b.server.items.get(id)?.data.text).toBe("Edited twice");
    expect(await pending.load("u1" as never)).toEqual([]);
    expect(b.notices).toEqual([]);
    await b.sync.stop();
  });

  it("a live tab's entries are left to it, and replay drops entries of gone or view-only canvases", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server);
    const canvasA = await openCanvas(a.store, canvasId);
    a.server.hold = true;
    canvasA.act("canvas", [set(id, "text", { text: "Live" })]);
    await a.clock.advance(DEBOUNCE_MS);
    const b = await tab(pending, a.server);
    await b.sync[internals].replay(world(), null);
    await b.clock.advance(1);
    expect(b.server.calls).toHaveLength(1); // tab A's; B adopted nothing
    await b.sync.stop();
    a.server.drop();
    canvasA.close();
    await a.sync.stop();

    const c = await tab(pending, a.server);
    await c.sync[internals].replay(world("viewer"), null);
    expect(await pending.load("u1" as never)).toEqual([]);
    await c.sync.stop();
  });

  it("backs off 2, 4, 8 seconds on failure, keeps the bases, resets on success, and the status word reads offline", async () => {
    const a = await tab(new MemoryStore());
    seed(a.server);
    const canvas = await openCanvas(a.store, canvasId);
    a.server.failure = "retry";
    canvas.act("canvas", [set(id, "text", { text: "A" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls).toHaveLength(1); // the failed attempt
    expect(a.sync.state().retrying).toBe(true);
    expect(statusWord(a.sync.state(), "up")).toBe("offline");
    await a.clock.advance(BACKOFF_MS[0] - 1);
    expect(a.server.calls).toHaveLength(1);
    await a.clock.advance(1);
    expect(a.server.calls).toHaveLength(2);
    await a.clock.advance(BACKOFF_MS[1]);
    expect(a.server.calls).toHaveLength(3);
    a.server.failure = null;
    canvas.act("canvas", [set(id, "text", { text: "B" })]);
    await a.clock.advance(BACKOFF_MS[2]);
    expect(a.server.calls).toHaveLength(4);
    expect(a.server.calls.at(-1)?.writes[0]).toMatchObject({ groups: { text: { base: 1, fields: { text: "B" } } } });
    expect(a.sync.state()).toMatchObject({ retrying: false, unsaved: false });
    expect(statusWord(a.sync.state(), "up")).toBe("saved");
    canvas.close();
    await a.sync.stop();
  });

  it("a move into a new folder waits for the folder: the server refuses a placement in one it doesn't know", async () => {
    const a = await tab(new MemoryStore());
    const asked: string[] = [];
    const from = a.server.client.from.bind(a.server.client);
    a.server.client.from = ((table: string) => (asked.push(table), from(table))) as never;
    a.server.failure = "retry";
    const folder = { id: "f1" as FolderId, name: "Travel", createdAt: 1, ord: 0 };
    a.store.act([{ op: "folder", folder }, { op: "placement", canvas: canvasId, patch: { folderId: folder.id } }]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(asked).toEqual(["folders"]);
    a.server.failure = null;
    await a.clock.advance(BACKOFF_MS[0]);
    expect(asked).toEqual(["folders", "folders", "members"]);
    expect(a.sync.state().unsaved).toBe(false);
    await a.sync.stop();
  });

  it("a lost session halts saving, keeps the store and notifies which note to show (ACCT-043)", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server);
    const canvas = await openCanvas(a.store, canvasId);
    a.server.failure = "session";
    canvas.act("canvas", [set(id, "text", { text: "A" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.sync.state().halted).toBe(true);
    expect(a.notices).toEqual([{ kind: "sessionLost", pending: "lost" }]); // the memory store is not durable
    expect(await pending.load("u1" as never, canvasId)).toHaveLength(1);
    canvas.close();
    await a.sync.stop();
  });

  it("signOut empties the store first, so its SIGNED_OUT is never a lost session (ACCT-031, ACCT-074)", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server);
    const canvas = await openCanvas(a.store, canvasId);
    canvas.act("canvas", [set(id, "text", { text: "A" })]);
    await a.clock.advance(DEBOUNCE_MS);
    await a.sync.signOut();
    a.server.signedOut();
    expect(a.notices).toEqual([]);
    expect(await pending.load("u1" as never)).toEqual([]);
    const b = await tab(new MemoryStore());
    b.server.signedOut();
    expect(b.notices).toEqual([{ kind: "sessionLost", pending: "none" }]);
    await b.sync.stop();
  });

  it("a replayed entry refused because someone else saved since is dropped and counted once per item (ACCT-017)", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server);
    const canvasA = await openCanvas(a.store, canvasId);
    a.server.hold = true;
    canvasA.act("canvas", [set(id, "text", { text: "Offline edit" }), set(id, "box", { x: 9, y: 0, w: 210, h: 88 })]);
    await a.clock.advance(DEBOUNCE_MS);
    a.server.drop();
    canvasA.close();
    await a.sync.stop();
    // Meanwhile someone else saved the text.
    const b = await tab(pending, a.server);
    b.server.hold = false;
    b.server.calls.length = 0;
    const stored = b.server.items.get(id)!;
    stored.vers.text = 50;
    stored.writers.text = "tab-z";
    stored.data.text = "Theirs";
    await b.sync[internals].replay(world(), null);
    await b.clock.advance(1);
    expect(b.server.calls).toHaveLength(1);
    expect(b.server.items.get(id)?.data).toMatchObject({ text: "Theirs", x: 9 });
    expect(b.notices).toEqual([{ kind: "discarded", items: 1 }]);
    expect(await pending.load("u1" as never)).toEqual([]);
    await b.sync.stop();
  });

  it("a create deleted before it was sent sends nothing; a create then an edit sends a create and an update on its versions", async () => {
    const a = await tab(new MemoryStore());
    seed(a.server);
    const canvas = await openCanvas(a.store, canvasId);
    const made = create("node", { text: "Gone", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("canvas", [made]);
    canvas.act("canvas", [remove(made.id)]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls).toHaveLength(0);
    expect(canvas.view().nodes.has(made.id)).toBe(false);

    const kept = create("node", { text: "Kept", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("canvas", [kept]);
    a.server.hold = true;
    await a.clock.advance(DEBOUNCE_MS);
    canvas.act("canvas", [set(kept.id, "text", { text: "Kept, edited" })]);
    a.server.hold = false;
    a.server.release();
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls.map((c) => c.writes[0].op)).toEqual(["create", "update"]);
    const created = a.server.items.get(kept.id)!;
    expect(a.server.calls[1].writes[0]).toMatchObject({ groups: { text: { base: created.create_ver } } });
    expect(created.data.text).toBe("Kept, edited");
    expect(NO_VERSION).toBe(0);
    canvas.close();
    await a.sync.stop();
  });

  it("openWorld loads, lands per WS-001 and replays everything but the landing canvas (ACCT-073)", async () => {
    const pending = new MemoryStore();
    const server = fakeSupabase("u1");
    seed(server);
    server.tables.members = [{ canvas_id: canvasId, user_id: "u1", role: "owner", ink: 0, folder_id: null, ord: 0, last_opened: 0, view: {}, canvases: { id: canvasId, name: "Sleep", name_ver: 1 } }];
    server.tables.canvas_stats = [{ canvas_id: canvasId, question_count: 1, member_count: 1 }];
    server.tables.preferences = [{ user_id: "u1", data: { atHome: false, curCanvasId: canvasId } }];
    await pending.write([{ user: "u1" as never, scope: canvasId, item: id, group: "text", writer: "dead-tab" as never, seq: 1 as never, body: { op: "update", kind: "node", base: 1 as Version, value: { text: "Replayed" } } }], []);
    const a = await tab(pending, server);
    const { world: store, landing } = await openWorld(a.sync);
    expect(landing).toBe(canvasId);
    expect(store.view().canvases[0]).toMatchObject({ name: "Sleep", questionCount: 1 });
    await a.clock.advance(1);
    expect(server.calls).toHaveLength(0); // the landing canvas's entries wait for openCanvas's catch-up
    const canvas = await openCanvas(store, canvasId);
    expect(canvas.view().item(id)?.text).toBe("Replayed"); // laid over before the first render
    await a.clock.advance(1);
    expect(server.calls).toHaveLength(1);
    expect(server.calls[0].writer).toBe("dead-tab");
    expect(server.items.get(id)?.data.text).toBe("Replayed");
    canvas.close();
    await a.sync.stop();
  });

  describe("a change of user (ACCT-037)", () => {
    /** Signs the browser in as someone else: requests and getSession go out as them from now on. */
    const asSomeoneElse = (server: ReturnType<typeof fakeSupabase>) => (server.user = "u2");

    it("settled sends what sits in the debounce window and says whether everything is saved", async () => {
      const a = await tab(new MemoryStore());
      seed(a.server);
      const canvas = await openCanvas(a.store, canvasId);
      expect(await a.sync.settled()).toBe(true);
      canvas.act("canvas", [set(id, "text", { text: "Typed just now" })]);
      expect(await a.sync.settled()).toBe(true);
      expect(a.server.items.get(id)?.data.text).toBe("Typed just now");
      a.server.failure = "retry";
      canvas.act("canvas", [set(id, "text", { text: "Not saved" })]);
      expect(await a.sync.settled()).toBe(false);
      canvas.close();
      await a.sync.stop();
    });

    it("stop keeps what sits in the debounce window for the next boot", async () => {
      const pending = new MemoryStore();
      const a = await tab(pending);
      seed(a.server);
      const canvas = await openCanvas(a.store, canvasId);
      canvas.act("canvas", [set(id, "text", { text: "Typed just now" })]);
      await a.sync.stop();
      expect(a.server.calls).toHaveLength(0);
      expect(await pending.load("u1" as never, canvasId)).toMatchObject([{ item: id, group: "text", body: { value: { text: "Typed just now" } } }]);
    });

    it("an answer given to someone else's session settles nothing: the change stays pending and saving stops", async () => {
      const pending = new MemoryStore();
      const a = await tab(pending);
      seed(a.server);
      const canvas = await openCanvas(a.store, canvasId);
      await a.sync.settled(); // opening the canvas saved a little of its own
      canvas.act("canvas", [set(id, "text", { text: "Mine" })]);
      asSomeoneElse(a.server);
      a.server.role = "viewer"; // the canvas isn't theirs, so the server answers "forbidden", which would drop the change
      await a.clock.advance(DEBOUNCE_MS);
      expect(a.server.calls).toHaveLength(1);
      expect(a.sync.state().halted).toBe(true);
      expect(a.notices).toEqual([{ kind: "sessionLost", pending: "lost" }]);
      expect(await pending.load("u1" as never, canvasId)).toMatchObject([{ item: id, body: { value: { text: "Mine" } } }]);
      canvas.close();
      await a.sync.stop();
    });

    it("a tab that boots across the change neither empties the new user's entries nor shows their world", async () => {
      const pending = new MemoryStore();
      await pending.write([{ user: "u2" as never, scope: canvasId, item: id, group: "text", writer: "tab-b" as never, seq: 1 as never, body: { op: "update", kind: "node", base: 1 as Version, value: { text: "Theirs" } } }], []);
      const server = fakeSupabase("u1");
      asSomeoneElse(server);
      const a = await tab(pending, server);
      expect(await pending.load("u2" as never)).toHaveLength(1);
      await expect(openWorld(a.sync)).rejects.toThrow();
      await a.sync.stop();
    });

    it("the account replays the moved guest's changes", async () => {
      const pending = new MemoryStore();
      const a = await tab(pending);
      seed(a.server);
      const canvas = await openCanvas(a.store, canvasId);
      canvas.act("canvas", [set(id, "text", { text: "Typed as the guest" })]);
      await a.sync.stop();
      asSomeoneElse(a.server);
      const b = await startSync({ client: a.server.client, session: { user: { id: "u2" } }, movedFrom: "u1", notify: () => {}, clock: a.clock, feed: memoryFeed(), pending });
      await b[internals].replay(world(), null);
      await a.clock.advance(1);
      expect(a.server.items.get(id)?.data.text).toBe("Typed as the guest");
      expect(await pending.load("u2" as never)).toEqual([]);
      await b.stop();
    });
  });
});
