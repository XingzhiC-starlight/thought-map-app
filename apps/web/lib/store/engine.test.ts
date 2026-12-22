import { describe, expect, it } from "vitest";
import { SCHEMA, create, set, type CanvasId, type NodeId, type Version } from "@/lib/model";
import type { World } from "@/lib/world";
import { fakeClock } from "../../tests/fake-clock";
import { fakeSupabase } from "../../tests/fake-supabase";
import { openCanvas } from "./canvas";
import { memoryFeed } from "./live";
import { MemoryStore, type PendingEntry, type PendingStore, type SentMark } from "./pending";
import { DEBOUNCE_MS, internals, startSync, type Clock, type Notice } from "./sync";
import { holdWorld, openWorld } from "./workspace";

// Regressions of the Phase D review: each test pins one defect of the outbox or the engine.

const canvasId = "c1" as CanvasId;
const n1 = "n1" as NodeId;
const n2 = "n2" as NodeId;
const n3 = "n3" as NodeId;
const questionStyle = { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" as const };
const placement = { folderId: null, ord: 0, lastOpened: 0, view: { pan: { x: 0, y: 0 }, zoom: 1, openDocId: null, layout: "split" as const, libCollapsed: false, fitPending: false, docStates: {} } };
const preferences: World["preferences"] = { atHome: true, curCanvasId: null, homeView: "grid", homeLoc: null, settings: { grid: true }, qColor: "#F7D774", shapeKind: "square", shapeColor: "none", qSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", w: 210, h: 88 }, shapeSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", borderColor: "#2D2D2D", borderStyle: "solid", opacity: 100, w: null, h: null } };
const world = (): World => ({ canvases: [{ id: canvasId, name: "Sleep", nameVersion: 1 as Version, role: "owner", ink: 0, shared: false, questionCount: 0, placement }], folders: [], preferences });

function seed(server: ReturnType<typeof fakeSupabase>, ...ids: string[]) {
  for (const id of ids) {
    server.items.set(id, { canvas_id: canvasId, id, kind: "node", data: { text: "Why?", x: 0, y: 0, w: 210, h: 88 }, vers: { text: 1, box: 1 }, writers: { text: "tab-0", box: "tab-0" }, ver: 1, create_key: "k0", create_ver: 1, deleted: false, updated_by: "u2" });
  }
}

async function tab(pending: PendingStore = new MemoryStore(), server = fakeSupabase("u1"), clock: Clock & { advance(ms: number): Promise<void> } = fakeClock()) {
  const notices: Notice[] = [];
  const sync = await startSync({ client: server.client, session: { user: { id: "u1" } }, notify: (n) => notices.push(n), clock, feed: memoryFeed(), pending });
  return { sync, server, clock, notices, pending, store: holdWorld(world(), sync) };
}

const textOf = (c: { writes: Record<string, unknown>[] }) => (c.writes[0].groups as Record<string, { base: number; fields: { text: string } }>).text;

describe("the records outbox", () => {
  it("a record changed while its previous change is in flight is sent after the reply, on success and after a failure", async () => {
    const a = await tab();
    a.server.tables.canvases = [{ id: canvasId, name: "Sleep", name_ver: 1, name_writer: null }];
    a.server.hold = true;
    a.store.act([{ op: "renameCanvas", canvas: canvasId, name: "A" }]);
    await a.clock.advance(DEBOUNCE_MS); // A in flight
    a.store.act([{ op: "renameCanvas", canvas: canvasId, name: "B" }]);
    expect(a.store.view().canvases[0].name).toBe("B");
    a.server.hold = false;
    a.server.release();
    await a.clock.advance(DEBOUNCE_MS);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.tables.canvases[0].name).toBe("B");
    expect(a.store.view().canvases[0].name).toBe("B");
    expect(a.sync.state().unsaved).toBe(false);

    a.server.tables.preferences = [{ user_id: "u1", data: { ...preferences } }];
    a.server.failure = "retry";
    a.store.act([{ op: "preferences", patch: { qColor: "#FCE7DA" } }]);
    await a.clock.advance(DEBOUNCE_MS); // fails
    a.server.failure = null;
    a.store.act([{ op: "preferences", patch: { qColor: "#EBE3F0" } }]);
    await a.clock.advance(60_000);
    expect((a.server.tables.preferences[0].data as { qColor: string }).qColor).toBe("#EBE3F0");
    expect(a.sync.state()).toMatchObject({ unsaved: false, retrying: false });
    await a.sync.stop();
  });

  it("a replayed rename goes out with its stored base, is refused when someone renamed since, and counts toward the toast (ACCT-073, ACCT-017)", async () => {
    const pending = new MemoryStore();
    const server = fakeSupabase("u1");
    server.tables.members = [{ canvas_id: canvasId, user_id: "u1", role: "owner", ink: 0, folder_id: null, ord: 0, last_opened: 0, view: {}, canvases: { id: canvasId, name: "Theirs", name_ver: 7 } }];
    server.tables.canvases = [{ id: canvasId, name: "Theirs", name_ver: 7, name_writer: "tab-z" }];
    server.tables.canvas_stats = [{ canvas_id: canvasId, question_count: 0, member_count: 1 }];
    server.tables.preferences = [{ user_id: "u1", data: { atHome: true } }];
    await pending.write([{ user: "u1" as never, scope: "world", item: `canvas:${canvasId}`, group: "*", writer: "dead-tab" as never, seq: 1 as never, body: { op: "record", change: { op: "renameCanvas", canvas: canvasId, name: "Offline rename" }, base: 1 as Version } }], []);
    const a = await tab(pending, server);
    const { world: store } = await openWorld(a.sync);
    await a.clock.advance(1);
    expect(server.tables.canvases[0].name).toBe("Theirs");
    expect(store.view().canvases[0]).toMatchObject({ name: "Theirs", nameVersion: 7 });
    expect(a.notices).toEqual([{ kind: "discarded", items: 1 }]);
    expect(await pending.load("u1" as never)).toEqual([]);
    await a.sync.stop();
  });

  it("a canvas created in this session carries its name version, so its first rename lands and waits for the create", async () => {
    const a = await tab();
    const fresh = "c2" as CanvasId;
    a.server.hold = false;
    a.store.act([{ op: "createCanvas", canvas: fresh, placement }, { op: "renameCanvas", canvas: fresh, name: "Dreams" }]);
    await a.clock.advance(DEBOUNCE_MS);
    await a.clock.advance(DEBOUNCE_MS);
    const row = a.server.tables.canvases.find((c) => c.id === fresh)!;
    expect(row.name).toBe("Dreams");
    expect(a.store.view().canvases.find((c) => c.id === fresh)).toMatchObject({ name: "Dreams", nameVersion: row.name_ver });
    expect(a.sync.state().unsaved).toBe(false);
    await a.sync.stop();
  });
});

describe("a new canvas", () => {
  const fresh = "c2" as CanvasId;
  const question = () => create("node", { text: "First?", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: "a0" as never });

  it("holds its items back until the canvas itself is on the server", async () => {
    const a = await tab();
    a.server.failure = "retry";
    a.store.act([{ op: "createCanvas", canvas: fresh, placement }]);
    const items = a.sync[internals].outbox(fresh);
    void items.put([{ kind: "node", edit: question() }]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls).toEqual([]);
    expect(await a.pending.load("u1" as never, fresh)).toHaveLength(1);

    a.server.failure = null;
    await a.clock.advance(60_000);
    expect(a.server.tables.canvases.map((c) => c.id)).toEqual([fresh]);
    expect(a.server.calls).toHaveLength(1);
    expect(a.sync.state().unsaved).toBe(false);
    await a.sync.stop();
  });

  it("comes back whole from the pending store when its tab closed before the canvas was created", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    a.server.failure = "retry";
    a.store.act([{ op: "createCanvas", canvas: fresh, placement }]);
    void a.sync[internals].outbox(fresh).put([{ kind: "node", edit: question() }]);
    await a.clock.advance(DEBOUNCE_MS);
    await a.sync.stop();
    a.server.failure = null;

    const b = await tab(pending, a.server);
    const { world: store } = await openWorld(b.sync);
    expect(store.view().canvases.map((c) => c.id)).toEqual([fresh]);
    await b.clock.advance(1);
    await b.clock.advance(1);
    expect(b.server.tables.canvases.map((c) => c.id)).toEqual([fresh]);
    expect([...b.server.items.values()].map((i) => [i.canvas_id, i.data.text])).toEqual([[fresh, "First?"]]);
    expect(await pending.load("u1" as never)).toEqual([]);
    await b.sync.stop();
  });
});

describe("persistence", () => {
  it("due changes reach the pending store before any call: offline, under a hold, and behind a flight; the leave prompt then disarms (ACCT-071, ACCT-042)", async () => {
    const a = await tab();
    seed(a.server, n1, n2);
    const canvas = await openCanvas(a.store, canvasId);
    const outbox = a.sync[internals].outbox(canvasId);
    const engine = a.sync[internals] as unknown as { online: boolean };

    engine.online = false;
    canvas.act("canvas", [set(n1, "text", { text: "offline" })]);
    expect(outbox.inWindow).toBe(true);
    await a.clock.advance(DEBOUNCE_MS);
    expect(await a.pending.load("u1" as never, canvasId)).toHaveLength(1);
    expect(outbox.inWindow).toBe(false);
    expect(a.server.calls).toHaveLength(0);
    engine.online = true;

    canvas.act("canvas", [set(n2, "text", { text: "under a hold" })]);
    const resume = outbox.holdSends();
    await outbox.flushNow(); // page hide during a catch-up or a second open
    expect((await a.pending.load("u1" as never, canvasId)).map((e) => e.item).sort()).toEqual([n1, n2]);
    expect(outbox.inWindow).toBe(false);
    resume();
    await a.clock.advance(DEBOUNCE_MS);

    a.server.hold = true;
    canvas.act("canvas", [set(n1, "text", { text: "first" })]);
    await a.clock.advance(DEBOUNCE_MS); // in flight
    canvas.act("canvas", [set(n1, "text", { text: "behind the flight" })]);
    expect(outbox.inWindow).toBe(true);
    await a.clock.advance(DEBOUNCE_MS); // its deadline: written although it cannot send yet
    expect(outbox.inWindow).toBe(false);
    expect(await a.pending.load("u1" as never, canvasId)).toMatchObject([{ item: n1, body: { value: { text: "behind the flight" } } }]);
    a.server.hold = false;
    a.server.release();
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.items.get(n1)?.data.text).toBe("behind the flight");
    canvas.close();
    await a.sync.stop();
  });

  it("a failing pending write degrades the store to memory and the item still saves (ACCT-076)", async () => {
    class FlakyStore extends MemoryStore {
      failNext = 0;
      override async write(puts: readonly PendingEntry[], removes: readonly SentMark[]): Promise<void> {
        if (this.failNext-- > 0) throw new DOMException("QuotaExceededError", "QuotaExceededError");
        return super.write(puts, removes);
      }
    }
    const flaky = new FlakyStore();
    const a = await tab(flaky);
    seed(a.server, n1);
    const canvas = await openCanvas(a.store, canvasId);
    await a.clock.advance(DEBOUNCE_MS); // the enterCanvas records go first
    expect(a.sync.state().durable).toBe(false); // a MemoryStore was passed in
    flaky.failNext = 1;
    canvas.act("canvas", [set(n1, "text", { text: "first" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.items.get(n1)?.data.text).toBe("first");
    canvas.act("canvas", [set(n1, "text", { text: "second" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.items.get(n1)?.data.text).toBe("second");
    expect(a.sync.state().unsaved).toBe(false);
    canvas.close();
    await a.sync.stop();
  });
});

describe("the scheduler", () => {
  it("an act waiting on another item's flight arms no timer until the flight answers", async () => {
    const base = fakeClock();
    let armed = 0;
    const counting: typeof base = { ...base, after: (ms, fn) => (armed++, base.after(ms, fn)) };
    const a = await tab(new MemoryStore(), fakeSupabase("u1"), counting);
    seed(a.server, n1, n2);
    const canvas = await openCanvas(a.store, canvasId);
    canvas.act("canvas", [set(n2, "text", { text: "Y first" })]);
    a.server.hold = true;
    await a.clock.advance(DEBOUNCE_MS); // n2 in flight
    canvas.act("canvas", [set(n1, "text", { text: "X" }), set(n2, "text", { text: "Y again" })]);
    armed = 0;
    await a.clock.advance(DEBOUNCE_MS + 1); // the act is due but blocked: nothing to re-arm on
    expect(armed).toBeLessThan(5);
    a.server.hold = false;
    a.server.release();
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls.at(-1)?.writes.map((w) => w.id).sort()).toEqual([n1, n2]);
    expect(a.server.items.get(n2)?.data.text).toBe("Y again");
    canvas.close();
    await a.sync.stop();
  });

  it("a later act that re-touches an item joins the earlier act's call (ACCT-011)", async () => {
    const a = await tab();
    seed(a.server, n1, n2, n3);
    const canvas = await openCanvas(a.store, canvasId);
    canvas.act("canvas", [set(n1, "text", { text: "x1" }), set(n3, "text", { text: "z1" })]);
    await a.clock.advance(100);
    canvas.act("canvas", [set(n1, "text", { text: "x2" }), set(n2, "text", { text: "y2" })]);
    await a.clock.advance(DEBOUNCE_MS + 1);
    expect(a.server.calls).toHaveLength(1);
    expect(a.server.calls[0].writes.map((w) => w.id).sort()).toEqual([n1, n2, n3]);
    expect(a.server.items.get(n1)?.data.text).toBe("x2");
    canvas.close();
    await a.sync.stop();
  });
});

describe("answers and adoption", () => {
  it("acts queued behind a dropped slot resolve (ACCT-011)", async () => {
    const a = await tab();
    seed(a.server, n1);
    const canvas = await openCanvas(a.store, canvasId);
    canvas.act("canvas", [set(n1, "text", { text: "one" })]);
    a.server.hold = true;
    await a.clock.advance(DEBOUNCE_MS);
    const second = canvas.act("canvas", [set(n1, "box", { x: 9, y: 0, w: 210, h: 88 })]);
    await a.clock.advance(DEBOUNCE_MS);
    a.server.role = "viewer"; // the flight's answer is forbidden
    a.server.hold = false;
    a.server.release();
    await a.clock.advance(DEBOUNCE_MS);
    await expect(second.landed).resolves.toEqual({ collisions: [] });
    expect(a.sync.state().unsaved).toBe(false);
    canvas.close();
    await a.sync.stop();
  });

  it("a create answered items_pkey is re-sent with its key and lands once", async () => {
    const a = await tab();
    const canvas = await openCanvas(a.store, canvasId);
    const made = create("node", { text: "Raced", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    a.server.raceNext = true;
    canvas.act("canvas", [made]);
    await a.clock.advance(DEBOUNCE_MS);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.server.calls.map((c) => c.writes[0].op)).toEqual(["create", "create"]);
    expect(a.server.items.get(made.id)).toMatchObject({ data: { text: "Raced" }, deleted: false });
    expect(canvas.view().nodes.has(made.id)).toBe(true);
    expect(a.sync.state().unsaved).toBe(false);
    expect(await a.pending.load("u1" as never)).toEqual([]);
    canvas.close();
    await a.sync.stop();
  });

  it("re-entering a canvas does not adopt this tab's own entries again", async () => {
    const a = await tab();
    seed(a.server, n1);
    let canvas = await openCanvas(a.store, canvasId);
    a.server.failure = "retry";
    canvas.act("canvas", [set(n1, "text", { text: "offline edit" })]);
    await a.clock.advance(DEBOUNCE_MS); // the entry is written, the send fails, the wave waits
    canvas.close();
    a.server.failure = null;
    canvas = await openCanvas(a.store, canvasId);
    await a.clock.advance(60_000);
    const sent = a.server.calls.slice(1).map(textOf);
    expect(sent).toEqual([{ base: 1, fields: { text: "offline edit" } }]);
    canvas.close();
    await a.sync.stop();
  });

  it("an adopted entry no codec can read is dropped and removed, and does not block the item", async () => {
    const pending = new MemoryStore();
    const server = fakeSupabase("u1");
    seed(server, n1);
    await pending.write([{ user: "u1" as never, scope: canvasId, item: n1, group: "flavour", writer: "old-build" as never, seq: 1 as never, body: { op: "update", kind: "node", base: 1 as Version, value: { flavour: "mint" } } }], []);
    const a = await tab(pending, server);
    const canvas = await openCanvas(a.store, canvasId);
    expect(await pending.load("u1" as never)).toEqual([]);
    canvas.act("canvas", [set(n1, "text", { text: "still saves" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(server.items.get(n1)?.data.text).toBe("still saves");
    canvas.close();
    await a.sync.stop();
  });

  it("a halted engine releases its writer lock, so the next tab adopts the kept entries (ACCT-043)", async () => {
    const pending = new MemoryStore();
    const a = await tab(pending);
    seed(a.server, n1);
    const canvas = await openCanvas(a.store, canvasId);
    const writer = a.sync[internals].writer;
    const locks = navigator.locks as unknown as { isHeld(name: string): boolean };
    expect(locks.isHeld(`writer:${writer}`)).toBe(true);
    a.server.failure = "session";
    canvas.act("canvas", [set(n1, "text", { text: "kept" })]);
    await a.clock.advance(DEBOUNCE_MS);
    expect(a.sync.state().halted).toBe(true);
    expect(locks.isHeld(`writer:${writer}`)).toBe(false);
    a.server.failure = null;
    const b = await tab(pending, a.server);
    await b.sync[internals].replay(world(), null);
    await b.clock.advance(1);
    expect(b.server.calls.at(-1)?.writer).toBe(writer);
    expect(b.server.items.get(n1)?.data.text).toBe("kept");
    canvas.close();
    await b.sync.stop();
    await a.sync.stop();
  });
});
