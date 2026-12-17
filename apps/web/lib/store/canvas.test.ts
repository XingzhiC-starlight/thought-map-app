import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseItemRow, type Inbound } from "@/lib/items";
import { SCHEMA, create, offStack, remove, set, type CanvasId, type DocId, type NodeId, type Version, type WriterId } from "@/lib/model";
import type { World } from "@/lib/world";
import { archiveOf, members, planArchive } from "@/components/canvas/ops";
import { fakeClock } from "../../tests/fake-clock";
import { fakeSupabase, type FakeSupabase } from "../../tests/fake-supabase";
import { CanvasSuperseded, HeldElsewhere, isSuperseded, openCanvas, type CanvasSession } from "./canvas";
import { memoryFeed } from "./live";
import { MemoryStore } from "./pending";
import { DEBOUNCE_MS, startSync, type Notice, type Sync } from "./sync";
import { holdWorld, type WorldStore } from "./workspace";

const canvasId = "c1" as CanvasId;
const id = "n1" as NodeId;
const questionStyle = { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" as const };

function world(role: "owner" | "editor" | "viewer" = "owner"): World {
  return {
    canvases: [{ id: canvasId, name: "Sleep", nameVersion: 1 as Version, role, ink: 0, shared: false, questionCount: 0, placement: { folderId: null, ord: 0, lastOpened: 0, view: { pan: { x: 0, y: 0 }, zoom: 1, openDocId: null, layout: "split", libCollapsed: false, fitPending: false, docStates: {} } } }],
    folders: [],
    preferences: { atHome: true, curCanvasId: null, homeView: "grid", homeLoc: null, settings: { showTypeBadge: true, grid: true }, qColor: "#F7D774", shapeKind: "square", shapeColor: "none", qSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", w: 210, h: 88 }, shapeSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", borderColor: "#2D2D2D", borderStyle: "solid", opacity: 100, w: null, h: null } },
  };
}

/** A row as the server would deliver it. */
export function row(itemId: string, data: Record<string, unknown>, vers: Record<string, number>, writers: Record<string, string>, deleted = false, by = "u2"): Inbound {
  const parsed = parseItemRow({ id: itemId, kind: "node", data: { text: "Why do we sleep?", x: 0, y: 0, w: 210, h: 88, ...data }, vers, writers, ver: 0, deleted, updated_by: by });
  if ("malformed" in parsed) throw new Error(parsed.malformed);
  return parsed;
}

let server: FakeSupabase;
let clock: ReturnType<typeof fakeClock>;
let feed: ReturnType<typeof memoryFeed>;
let notices: Notice[];
let sync: Sync;
let store: WorldStore;
let canvas: CanvasSession;

async function boot(role: "owner" | "editor" | "viewer" = "owner") {
  server = fakeSupabase("u1");
  server.role = role;
  server.items.set(id, { canvas_id: canvasId, id, kind: "node", data: { text: "Why do we sleep?", x: 0, y: 0, w: 210, h: 88, style: questionStyle }, vers: { text: 1, box: 1, style: 1 }, writers: { text: "tab-0", box: "tab-0", style: "tab-0" }, ver: 1, create_key: "k0", create_ver: 1, deleted: false, updated_by: "u2" });
  clock = fakeClock();
  feed = memoryFeed();
  notices = [];
  sync = await startSync({ client: server.client, session: { user: { id: "u1" } }, notify: (n) => notices.push(n), clock, feed, pending: new MemoryStore() });
  store = holdWorld(world(role), sync);
  canvas = await openCanvas(store, canvasId);
}

beforeEach(() => boot());
afterEach(async () => {
  canvas.close();
  await sync.stop();
});

const depth = (c: CanvasSession, stack: "canvas") => c.depth(stack);
const save = () => clock.advance(DEBOUNCE_MS);

describe("the two INV-018 acceptance tests", () => {
  it("a received row never enters or clears the undo stacks (INV-018, COLLAB-052, CANVAS-041)", () => {
    canvas.act("canvas", [set(id, "box", { x: 10, y: 0, w: 210, h: 88 })]);
    const before = depth(canvas, "canvas"); // one step, no redo
    feed.push(row(id, { text: "Jun's title" }, { text: 9 }, { text: "tab-b" }));
    expect(depth(canvas, "canvas")).toEqual(before);
    expect(canvas.view().item(id)?.text).toBe("Jun's title"); // COLLAB-050: a same-frame cut
    expect(canvas.undo("canvas").applied).toBe(true); // CANVAS-047: box and text are different groups
    expect(canvas.view().item(id)?.text).toBe("Jun's title"); // their text stands
    expect(canvas.view().item(id)?.x).toBe(0);
  });

  it("a held group shows the remote value only on release (COLLAB-051)", () => {
    const field = canvas.focus(id, "text", { stack: "canvas", onLost: () => {} });
    feed.push(row(id, { text: "Jun's title" }, { text: 9 }, { text: "tab-b" }));
    expect(canvas.view().item(id)?.text).toBe("Why do we sleep?");
    field.release();
    expect(canvas.view().item(id)?.text).toBe("Jun's title");
  });
});

describe("the session", () => {
  it("loads the canvas, shows an act at once, and saves it as one call after the debounce", async () => {
    expect(canvas.view().nodes.size).toBe(1);
    const receipt = canvas.act("canvas", [set(id, "text", { text: "Edited" }), set(id, "box", { x: 5, y: 0, w: 210, h: 88 })]);
    expect(canvas.view().item(id)).toMatchObject({ text: "Edited", x: 5 });
    expect(sync.state().unsaved).toBe(true);
    expect(server.calls).toHaveLength(0);
    await save();
    expect(server.calls).toHaveLength(1);
    expect(server.calls[0].writes[0]).toMatchObject({ op: "update", groups: { text: { base: 1, fields: { text: "Edited" } }, box: { base: 1 } } });
    expect(server.items.get(id)?.data).toMatchObject({ text: "Edited", x: 5 });
    expect(await receipt.landed).toEqual({ collisions: [] });
    expect(sync.state().unsaved).toBe(false);
    expect(canvas.view().item(id)).toMatchObject({ text: "Edited", x: 5 }); // the ack is now the received copy
  });

  it("creates with every group, omitting fallbacks on the wire, and undoing the creation deletes it", async () => {
    const made = create("node", { text: "New", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("canvas", [made]);
    expect(canvas.view().nodes.has(made.id)).toBe(true);
    await save();
    const sent = server.calls[0].writes[0] as { groups: Record<string, unknown>; createKey: string };
    expect(Object.keys(sent.groups).sort()).toEqual(["order", "style", "text"]);
    expect(server.items.has(made.id)).toBe(true);
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().nodes.has(made.id)).toBe(false);
    await save();
    expect(server.items.get(made.id)?.deleted).toBe(true);
    expect(canvas.redo("canvas").applied).toBe(true); // restores: the one write a deleted item accepts
    expect(canvas.view().nodes.has(made.id)).toBe(true);
    await save();
    expect(server.items.get(made.id)?.deleted).toBe(false);
  });

  it("a change while a write is in flight becomes one follow-up with the latest state (ACCT-011)", async () => {
    canvas.act("canvas", [set(id, "text", { text: "One" })]);
    server.hold = true;
    await save();
    expect(server.calls).toHaveLength(1);
    canvas.act("canvas", [set(id, "text", { text: "Two" })]);
    canvas.act("canvas", [set(id, "text", { text: "Three" })]);
    await save();
    expect(server.calls).toHaveLength(1); // still in flight
    server.hold = false;
    server.release();
    await clock.advance(DEBOUNCE_MS);
    expect(server.calls).toHaveLength(2);
    expect(server.calls[1].writes[0]).toMatchObject({ groups: { text: { fields: { text: "Three" } } } });
    expect(server.items.get(id)?.data.text).toBe("Three");
  });

  it("a refused group takes the server's value, unless it is being typed in (ACCT-016)", async () => {
    // Someone else saves text at a version this tab has not received.
    server.items.get(id)!.vers.text = 7;
    server.items.get(id)!.writers.text = "tab-b";
    server.items.get(id)!.data.text = "Theirs";
    canvas.act("canvas", [set(id, "text", { text: "Mine" })]);
    await save();
    expect(canvas.view().item(id)?.text).toBe("Theirs");
    expect(server.items.get(id)?.data.text).toBe("Theirs");

    server.items.get(id)!.vers.text = 9;
    server.items.get(id)!.data.text = "Theirs again";
    const field = canvas.focus(id, "text", { stack: { page: "d1" as DocId }, onLost: () => {} });
    field.edit({ text: "Typing" });
    await save();
    expect(server.calls.at(-1)?.writes[0]).toMatchObject({ groups: { text: { base: 9, fields: { text: "Typing" } } } });
    expect(server.items.get(id)?.data.text).toBe("Typing");
    expect(canvas.view().item(id)?.text).toBe("Typing");
    field.release();
  });

  it("act on a held group or item throws HeldElsewhere; a grip commits after the hold", () => {
    const field = canvas.focus(id, "text", { stack: "canvas", onLost: () => {} });
    expect(() => canvas.act("canvas", [set(id, "text", { text: "x" })])).toThrow(HeldElsewhere);
    canvas.act("canvas", [set(id, "box", { x: 1, y: 0, w: 210, h: 88 })]); // another group is fine
    field.release();
    const grip = canvas.grip([id], { onLost: () => {} });
    expect(() => canvas.act("canvas", [set(id, "box", { x: 2, y: 0, w: 210, h: 88 })])).toThrow(HeldElsewhere);
    feed.push(row(id, { x: 99 }, { box: 9 }, { box: "tab-b" }));
    expect(canvas.view().item(id)?.x).toBe(1); // held
    grip.commit("canvas", [set(id, "box", { x: 3, y: 0, w: 210, h: 88 })]);
    expect(canvas.view().item(id)?.x).toBe(3);
  });

  it("typing coalesces into one step on the page stack and seals at a pause (EDIT-081)", async () => {
    const page = { page: "d1" as DocId };
    const field = canvas.focus(id, "text", { stack: page, onLost: () => {} });
    field.edit({ text: "W" });
    field.edit({ text: "Wh" });
    await clock.advance(200);
    field.edit({ text: "Why" });
    expect(canvas.depth(page)).toEqual({ undo: 1, redo: 0 });
    await clock.advance(1500);
    field.edit({ text: "Why?" });
    expect(canvas.depth(page)).toEqual({ undo: 2, redo: 0 });
    field.release();
    expect(canvas.undo(page).applied).toBe(true);
    expect(canvas.view().item(id)?.text).toBe("Why");
    expect(canvas.undo(page).applied).toBe(true);
    expect(canvas.view().item(id)?.text).toBe("Why do we sleep?");
  });

  it("someone else's deletion ends the hold with onLost and reports a removal (COLLAB-053, COLLAB-056)", () => {
    const losses: unknown[] = [];
    const removals: unknown[] = [];
    canvas.onRemoved((r) => removals.push(r));
    canvas.focus(id, "text", { stack: "canvas", onLost: (l) => losses.push(l) });
    feed.push(row(id, {}, { text: 1, deleted: 12 }, { text: "tab-0", deleted: "tab-b" }, true, "u2"));
    expect(losses).toEqual([{ kind: "deleted", removal: { id, by: "u2", fromYou: false } }]);
    expect(removals).toHaveLength(1);
    expect(canvas.view().nodes.has(id)).toBe(false);
    feed.push(row("n2", {}, { text: 1, deleted: 13 }, { text: "tab-0", deleted: "tab-c" }, true, "u1"));
    expect(removals[1]).toMatchObject({ id: "n2", fromYou: true });
  });

  it("a newer openCanvas supersedes the older one (StrictMode's double effect)", async () => {
    const first = openCanvas(store, canvasId);
    const second = openCanvas(store, canvasId);
    await expect(first).rejects.toBeInstanceOf(CanvasSuperseded);
    const session = await second;
    expect(isSuperseded(new CanvasSuperseded())).toBe(true);
    expect(canvas.closed()).toBe(true); // the one from beforeEach was closed by the first new open
    session.close();
  });

  it("a viewer's session refuses acts and undo is inert (COLLAB-003, CANVAS-038)", async () => {
    canvas.close();
    await sync.stop();
    await boot("viewer");
    expect(() => canvas.act("canvas", [set(id, "text", { text: "x" })])).toThrow();
    expect(canvas.undo("canvas")).toEqual({ applied: false });
  });

  it("a document a received frame leaves without sections is deleted after a settle window (DEL-027)", async () => {
    const doc = "d1" as DocId;
    const marker = (mid: string, deleted: boolean, ver: number) =>
      parseItemRow({ id: mid, kind: "block", data: { kind: "h1", nodeId: id, owner: { doc }, pos: "V" }, vers: { form: 1, place: 1, deleted: ver }, writers: { form: "t", place: "t", deleted: "tab-b" }, ver, deleted, updated_by: "u2" }) as Inbound;
    const docRow = parseItemRow({ id: doc, kind: "doc", data: { name: "D", pos: "V", createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } }, vers: { name: 1, place: 1, frame: 1 }, writers: { name: "t", place: "t", frame: "t" }, ver: 1, deleted: false, updated_by: "u2" }) as Inbound;
    feed.push(docRow, marker("m1", false, 2));
    expect(canvas.view().blocksOf(doc)).toHaveLength(1);
    feed.push(marker("m1", true, 5));
    expect(canvas.view().docs.has(doc)).toBe(true);
    await clock.advance(1000);
    expect(canvas.view().docs.has(doc)).toBe(false);
    await save();
    expect(server.calls.at(-1)?.writes[0]).toMatchObject({ op: "delete", id: doc });
    expect(canvas.depth("canvas").undo).toBe(0); // on no stack
  });

  it("a DEL-023 undo that would empty a document is dropped and the next step undone instead", async () => {
    const doc = "d1" as DocId;
    feed.push(parseItemRow({ id: doc, kind: "doc", data: { name: "D", pos: "V", createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } }, vers: { name: 1, place: 1, frame: 1 }, writers: { name: "t", place: "t", frame: "t" }, ver: 1, deleted: false, updated_by: null }) as Inbound);
    canvas.act("canvas", [set(id, "box", { x: 50, y: 0, w: 210, h: 88 })]);
    const marker = create("block", { text: "", marks: [], kind: "h1", nodeId: id, owner: { doc }, pos: canvas.view().slot({ of: "doc", doc }, "first") });
    canvas.act("canvas", [marker]);
    expect(canvas.view().sectionOf(id)?.id).toBe(marker.id);
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().sectionOf(id)?.id).toBe(marker.id); // the marker stayed
    expect(canvas.view().item(id)?.x).toBe(0); // the move was undone instead
    void remove;
  });

  it("the writer this tab sends under is its own, and its echoes never count as foreign", async () => {
    canvas.act("canvas", [set(id, "text", { text: "Mine" })]);
    await save();
    const writer = server.calls[0].writer as WriterId;
    const stored = server.items.get(id)!;
    feed.push(row(id, { text: "Mine" }, { text: stored.vers.text }, { text: writer }));
    expect(canvas.undo("canvas").applied).toBe(true); // my own echo did not block the step
    expect(canvas.view().item(id)?.text).toBe("Why do we sleep?");
  });
});

describe("a move that takes questions out of documents (NEW-79)", () => {
  const doc = "d1" as DocId;
  function withDoc(nodes: NodeId[]) {
    feed.push(parseItemRow({ id: doc, kind: "doc", data: { name: "D", pos: "V", createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } }, vers: { name: 1, place: 1, frame: 1 }, writers: { name: "t", place: "t", frame: "t" }, ver: 1, deleted: false, updated_by: null }) as Inbound);
    const keys = canvas.view().slots({ of: "doc", doc }, "last", nodes.length);
    const markers = nodes.map((n, i) => create("block", { text: "", marks: [], kind: "h1", nodeId: n, owner: { doc }, pos: keys[i] }));
    canvas.act("none", markers);
    return markers.map((m) => m.id);
  }

  it("undo puts back a section removed on the stack, in its place", () => {
    const other = create("node", { text: "Why dream?", x: 0, y: 200, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("none", [other]);
    const [m1, m2] = withDoc([id, other.id]);
    canvas.act("canvas", [set(id, "box", { x: 900, y: 0, w: 210, h: 88 }), remove(m1)]);
    expect(canvas.view().sectionOf(id)).toBeUndefined();
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().item(id)?.x).toBe(0);
    expect(canvas.view().blocksOf(doc).map((b) => b.id)).toEqual([m1, m2]);
  });

  it("undo never brings a section back into a document deleted with it off the stack", async () => {
    const [m1] = withDoc([id]);
    await save();
    expect(server.items.get(m1)?.deleted).toBe(false);
    canvas.act("canvas", [set(id, "box", { x: 900, y: 0, w: 210, h: 88 }), offStack(remove(m1)), offStack(remove(doc))]);
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().item(id)?.x).toBe(0);
    expect(canvas.view().docs.has(doc)).toBe(false);
    expect(canvas.view().sectionOf(id)).toBeUndefined();
    await save();
    expect(server.items.get(m1)?.deleted).toBe(true);
  });
});

describe("archiving (NEW-81)", () => {
  const AREA = { x: 0, y: 0, w: 1600, h: 900 };
  const archiving = (file: NodeId[], stack: "canvas" | "none" = "canvas") =>
    canvas.act(stack, planArchive(canvas.view(), { file, area: AREA, takeFromDocs: true, now: 1 }).changes);
  const addQuestion = (y: number) => {
    const made = create("node", { text: "Why dream?", x: 0, y, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("none", [made]);
    return made.id;
  };

  it("is one canvas step: undo puts the question back and removes the archive the act made; redo makes it again", () => {
    archiving([id]);
    const archive = archiveOf(canvas.view())!;
    expect(members(canvas.view(), archive.id)).toEqual([id]);
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().docs.size).toBe(0);
    expect(canvas.view().sectionOf(id)).toBeUndefined();
    expect(canvas.view().item(id)).toMatchObject({ x: 0, y: 0 });
    expect(canvas.redo("canvas").applied).toBe(true);
    expect(members(canvas.view(), archive.id)).toEqual([id]);
  });

  it("undo of filing into an existing archive puts the question back and the frame back, and keeps the archive", () => {
    archiving([id]);
    const archive = archiveOf(canvas.view())!;
    const others = [addQuestion(1200), addQuestion(1400), addQuestion(1600)];
    archiving(others);
    expect(canvas.view().docs.get(archive.id)!.frame.h).toBeGreaterThan(archive.frame.h);
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().docs.get(archive.id)!.frame).toEqual(archive.frame);
    expect(members(canvas.view(), archive.id)).toEqual([id]);
    expect(canvas.view().item(others[0])).toMatchObject({ x: 0, y: 1200 });
  });

  it("undo skips the act that made the archive once another act has filed into it, so no section is stranded", () => {
    archiving([id]);
    const archive = archiveOf(canvas.view())!;
    const other = addQuestion(1200);
    archiving([other], "none");
    expect(canvas.undo("canvas").applied).toBe(false);
    expect(canvas.view().docs.has(archive.id)).toBe(true);
    expect(members(canvas.view(), archive.id)).toEqual([id, other]);
  });
});

describe("regressions of the Phase D review", () => {
  it("an edit in the window of an undone deletion goes with the restore and stands", async () => {
    const made = create("node", { text: "New", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("canvas", [made]);
    await save();
    expect(canvas.undo("canvas").applied).toBe(true); // deletes
    await save();
    expect(server.items.get(made.id)?.deleted).toBe(true);
    expect(canvas.redo("canvas").applied).toBe(true); // restores, in the window
    canvas.act("canvas", [set(made.id, "text", { text: "Edited right after" })]);
    await save();
    expect(server.calls.at(-1)?.writes[0]).toMatchObject({ op: "restore", groups: { text: { fields: { text: "Edited right after" } } } });
    expect(server.items.get(made.id)).toMatchObject({ deleted: false, data: { text: "Edited right after" } });
    expect(canvas.view().item(made.id)?.text).toBe("Edited right after");
    expect(sync.state().unsaved).toBe(false);
  });

  it("undo after typing over a held remote change restores theirs, not what the screen held (INV-018, CANVAS-038)", async () => {
    const stored = server.items.get(id)!;
    stored.vers.text = 9;
    stored.writers.text = "tab-b";
    stored.data.text = "Jun's title";
    stored.ver = 9;
    const field = canvas.focus(id, "text", { stack: "canvas", onLost: () => {} });
    feed.push(row(id, { text: "Jun's title" }, { text: 9 }, { text: "tab-b" })); // held: the screen keeps the old text
    expect(canvas.view().item(id)?.text).toBe("Why do we sleep?");
    field.edit({ text: "Why do we sleep??" }); // typed after it arrived: stands (COLLAB-051)
    await save();
    field.release();
    expect(server.items.get(id)?.data.text).toBe("Why do we sleep??");
    expect(canvas.undo("canvas").applied).toBe(true);
    await save();
    expect(server.items.get(id)?.data.text).toBe("Jun's title");
    expect(canvas.view().item(id)?.text).toBe("Jun's title");
  });

  it("undoing the deletion of an unsent create brings it back and leaves older steps alone (OM-035)", async () => {
    canvas.act("canvas", [set(id, "box", { x: 77, y: 0, w: 210, h: 88 })]);
    await save();
    const made = create("node", { text: "X", x: 0, y: 0, w: 210, h: 88, style: questionStyle, type: "question", z: canvas.view().slot({ of: "stack" }, "last") });
    canvas.act("canvas", [made]);
    canvas.act("canvas", [remove(made.id)]); // in the window: dropped locally, hidden
    expect(canvas.undo("canvas").applied).toBe(true);
    expect(canvas.view().nodes.has(made.id)).toBe(true);
    expect(canvas.view().item(id)?.x).toBe(77);
    await save();
    expect(server.items.get(made.id)).toMatchObject({ deleted: false, data: { text: "X" } });
    expect(canvas.redo("canvas").applied).toBe(true);
    expect(canvas.view().nodes.has(made.id)).toBe(false);
  });
});
