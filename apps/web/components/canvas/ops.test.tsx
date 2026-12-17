import { describe, expect, it } from "vitest";
import {
  SCHEMA,
  buildView,
  create,
  project,
  remove,
  set,
  type Block,
  type CanvasContent,
  type CanvasView,
  type Change,
  type Doc,
  type DocId,
  type ItemOf,
  type NodeId,
  type PositionKey,
  type Rect,
} from "@/lib/model";
import { center, contains, freeSpot, insideWholly } from "./geometry";
import { archivable, archiveOf, members, planArchive, planMove, resizeHits, resizedFrame, type ArchiveRequest, type Handle, type MovePlan } from "./ops";

const k = (s: string) => s as PositionKey;
const style = { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" as const };
const W = 210;
const H = 88;

function question(id: string, x: number, y: number): ItemOf<"node"> {
  return { id: id as NodeId, text: id, x, y, w: W, h: H, style, type: "question", z: k(`z${id}`) };
}
function shape(id: string, x: number, y: number): ItemOf<"node"> {
  return { ...question(id, x, y), type: "shape" };
}
function doc(id: string, frame: Rect, createdAt = 1): Doc {
  return { id: id as DocId, name: id, pos: k(id), createdAt, frame };
}
function marker(node: string, d: string, pos: string): Block {
  return { id: `m-${node}` as Block["id"], text: "", marks: [], kind: "h1", nodeId: node as NodeId, owner: { doc: d as DocId }, pos: k(pos) };
}
function answer(node: string): Block {
  return { id: `a-${node}` as Block["id"], text: "written", marks: [], kind: "p", owner: { answerOf: node as NodeId }, pos: k("A") };
}
function view(items: { node?: ItemOf<"node">[]; doc?: Doc[]; block?: Block[] }): CanvasView {
  const map = <T extends { id: string }>(list: T[] = []) => new Map(list.map((i) => [i.id, i])) as never;
  const content: CanvasContent = { node: map(items.node), edge: map(), doc: map(items.doc), block: map(items.block), slide: map() };
  return buildView(content);
}

const D_FRAME = { x: 0, y: 0, w: 600, h: 400 };
const T_FRAME = { x: 1000, y: 0, w: 600, h: 400 };
const IN_D = { x: 100, y: 100 };
const IN_D2 = { x: 300, y: 200 };
const IN_T = { x: 1100, y: 100 };
const GROUND = { x: 100, y: 700 };
const GROUND2 = { x: 500, y: 700 };

const id = (s: string) => s as NodeId;
const docId = (s: string) => s as DocId;
const markerId = (node: string) => `m-${node}` as Block["id"];
const boxAt = (p: { x: number; y: number }): Rect => ({ ...p, w: W, h: H });

function planChecked(v: CanvasView, to: Record<string, { x: number; y: number }>): MovePlan {
  const before = new Map(Object.keys(to).map((n) => [id(n), boxAt(v.nodes.get(id(n))!)]));
  const after = new Map(Object.entries(to).map(([n, p]) => [id(n), boxAt(p)]));
  const plan = planMove(v, before, after);

  const joined = plan.joins.flatMap((j) => j.added);
  const left = plan.leaves.flatMap((l) => l.nodes);
  expect(joined.filter((q) => left.includes(q))).toEqual([]);

  const gone = new Set(plan.emptied.map((s) => s.doc));
  for (const c of plan.changes.filter((c) => !c.offStack)) {
    const owner = (v.item(c.id) as { owner?: Block["owner"] } | undefined)?.owner;
    expect(gone.has(c.id as DocId) || (owner !== undefined && "doc" in owner && gone.has(owner.doc))).toBe(false);
  }

  const targets = new Set(plan.joins.map((j) => j.doc));
  for (const c of plan.changes) {
    if (c.op !== "set" || c.group !== "frame") continue;
    expect(targets.has(c.id as DocId)).toBe(true);
    const leavers = plan.leaves.find((l) => l.doc === c.id)?.nodes ?? [];
    const elsewhere = plan.joins.filter((j) => j.doc !== c.id).flatMap((j) => j.added.filter((q) => docOfIn(v, q) === c.id));
    for (const q of [...leavers, ...elsewhere]) expect(contains((c.value as { frame: Rect }).frame, center(after.get(q)!))).toBe(false);
  }
  return plan;
}
const frameOf = (v: CanvasView, d: string) => v.docs.get(docId(d))?.frame;
const docOfIn = (v: CanvasView, q: string) => {
  const m = v.sectionOf(id(q));
  return m && "doc" in m.owner ? m.owner.doc : null;
};

describe("planMove", () => {
  it("a member moved inside its frame saves its box and changes no document or frame (NEW-79)", () => {
    const v = view({ node: [question("q1", IN_D.x, IN_D.y)], doc: [doc("D", D_FRAME)], block: [marker("q1", "D", "M")] });
    const plan = planChecked(v, { q1: IN_D2 });
    expect(plan.joins).toEqual([]);
    expect(plan.leaves).toEqual([]);
    expect(plan.emptied).toEqual([]);
    expect(plan.changes).toEqual([set(id("q1"), "box", boxAt(IN_D2))]);
  });

  it("a member moved to open ground leaves its document and keeps its answer; the frame stays", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("q2", IN_D2.x, IN_D2.y)],
      doc: [doc("D", D_FRAME)],
      block: [marker("q1", "D", "M"), marker("q2", "D", "N"), answer("q1")],
    });
    const plan = planChecked(v, { q1: GROUND });
    expect(plan.leaves).toEqual([{ doc: "D", name: "D", nodes: ["q1"] }]);
    expect(plan.joins).toEqual([]);
    expect(plan.emptied).toEqual([]);
    expect(plan.changes).toEqual([set(id("q1"), "box", boxAt(GROUND)), remove(markerId("q1"))]);
    const next = project(v, plan.changes);
    expect(docOfIn(next, "q1")).toBeNull();
    expect(next.answerOf(id("q1")).map((b) => b.id)).toEqual(["a-q1"]);
    expect(frameOf(next, "D")).toEqual(D_FRAME);
  });

  it("a member that already sat outside its frame and is moved, still outside, leaves", () => {
    const v = view({
      node: [question("q1", GROUND.x, GROUND.y), question("q2", IN_D.x, IN_D.y)],
      doc: [doc("D", D_FRAME)],
      block: [marker("q1", "D", "M"), marker("q2", "D", "N")],
    });
    const plan = planChecked(v, { q1: GROUND2 });
    expect(plan.leaves).toEqual([{ doc: "D", name: "D", nodes: ["q1"] }]);
  });

  it("a loose question dropped into a frame joins at the end, and the frame grows to reach it (FRAME-030)", () => {
    const v = view({ node: [question("q", GROUND.x, GROUND.y), question("t1", IN_T.x, IN_T.y)], doc: [doc("T", T_FRAME)], block: [marker("t1", "T", "M")] });
    const plan = planChecked(v, { q: { x: 1450, y: 100 } });
    expect(plan.joins).toEqual([{ doc: "T", name: "T", added: ["q"], moved: false }]);
    expect(plan.leaves).toEqual([]);
    const next = project(v, plan.changes);
    expect(docOfIn(next, "q")).toBe("T");
    expect(next.blocksOf(docId("T")).map((b) => b.kind === "h1" && b.nodeId)).toEqual(["t1", "q"]);
    expect(frameOf(next, "T")).toEqual({ x: 1000, y: 0, w: 1450 + W + 24 - 1000, h: 400 });
  });

  it("a member of one document dropped into another frame moves its section there; its old frame stays", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("q2", IN_D2.x, IN_D2.y), question("t1", IN_T.x, IN_T.y)],
      doc: [doc("D", D_FRAME), doc("T", T_FRAME, 2)],
      block: [marker("q1", "D", "M"), marker("q2", "D", "N"), marker("t1", "T", "M")],
    });
    const plan = planChecked(v, { q1: { x: 1300, y: 200 } });
    expect(plan.joins).toEqual([{ doc: "T", name: "T", added: ["q1"], moved: true }]);
    expect(plan.leaves).toEqual([]);
    expect(plan.emptied).toEqual([]);
    const next = project(v, plan.changes);
    expect(next.sectionOf(id("q1"))?.id).toBe(markerId("q1"));
    expect(docOfIn(next, "q1")).toBe("T");
    expect(frameOf(next, "D")).toEqual(D_FRAME);
  });

  it("the last member dropped into another frame empties its document, which goes off the stack (DEL-029, FRAME-032)", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("t1", IN_T.x, IN_T.y)],
      doc: [doc("D", D_FRAME), doc("T", T_FRAME, 2)],
      block: [marker("q1", "D", "M"), marker("t1", "T", "M")],
    });
    const plan = planChecked(v, { q1: { x: 1300, y: 200 } });
    expect(plan.emptied.map((s) => s.doc)).toEqual(["D"]);
    expect(plan.into).toBe("T");
    const replace = plan.changes.find((c) => c.id === markerId("q1"));
    expect(replace).toMatchObject({ op: "set", group: "place", offStack: true });
    expect(plan.changes.at(-1)).toEqual({ ...remove(docId("D")), offStack: true });
    const next = project(v, plan.changes);
    expect(next.docs.has(docId("D"))).toBe(false);
    expect(docOfIn(next, "q1")).toBe("T");
  });

  it("the last two members going by two routes, one into a frame and one to open ground, empty the document", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("q2", IN_D2.x, IN_D2.y), question("t1", IN_T.x, IN_T.y)],
      doc: [doc("D", D_FRAME), doc("T", T_FRAME, 2)],
      block: [marker("q1", "D", "M"), marker("q2", "D", "N"), marker("t1", "T", "M")],
    });
    const plan = planChecked(v, { q1: { x: 1300, y: 200 }, q2: GROUND });
    expect(plan.emptied.map((s) => s.doc)).toEqual(["D"]);
    expect(plan.into).toBeNull();
    expect(plan.leaves).toEqual([{ doc: "D", name: "D", nodes: ["q2"] }]);
    expect(project(v, plan.changes).docs.has(docId("D"))).toBe(false);
  });

  it("two members moved to open ground leave, and a document with a third section is not emptied", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("q2", IN_D2.x, IN_D2.y), question("q3", 100, 250)],
      doc: [doc("D", D_FRAME)],
      block: [marker("q1", "D", "M"), marker("q2", "D", "N"), marker("q3", "D", "O")],
    });
    const plan = planChecked(v, { q1: GROUND, q2: GROUND2 });
    expect(plan.leaves).toEqual([{ doc: "D", name: "D", nodes: ["q1", "q2"] }]);
    expect(plan.emptied).toEqual([]);
    expect(plan.changes.every((c) => !c.offStack)).toBe(true);
  });

  it("a swap of the only members of two documents empties neither", () => {
    const v = view({
      node: [question("q1", IN_D.x, IN_D.y), question("t1", IN_T.x, IN_T.y)],
      doc: [doc("D", D_FRAME), doc("T", T_FRAME, 2)],
      block: [marker("q1", "D", "M"), marker("t1", "T", "M")],
    });
    const plan = planChecked(v, { q1: IN_T, t1: IN_D });
    expect(plan.emptied).toEqual([]);
    expect(plan.leaves).toEqual([]);
    const next = project(v, plan.changes);
    expect([docOfIn(next, "q1"), docOfIn(next, "t1")]).toEqual(["T", "D"]);
    expect([frameOf(next, "D"), frameOf(next, "T")]).toEqual([D_FRAME, T_FRAME]);
  });

  it("the topmost newly entered frame wins, and a frame the center was already in is not joined", () => {
    const outer = { x: 0, y: 0, w: 1000, h: 1000 };
    const inner = { x: 400, y: 400, w: 400, h: 400 };
    const v = view({ node: [question("a", 2000, 100), question("b", 100, 100)], doc: [doc("O", outer), doc("I", inner, 2)] });
    expect(planChecked(v, { a: { x: 500, y: 500 } }).joins.map((j) => j.doc)).toEqual(["I"]);
    expect(planChecked(v, { b: { x: 500, y: 500 } }).joins.map((j) => j.doc)).toEqual(["I"]);
    expect(planChecked(v, { b: { x: 100, y: 700 } }).joins).toEqual([]);
  });

  it("a member of an inner frame moved out of it but still inside the outer frame leaves and joins nothing", () => {
    const outer = { x: 0, y: 0, w: 1000, h: 1000 };
    const inner = { x: 400, y: 400, w: 400, h: 400 };
    const v = view({
      node: [question("q1", 450, 450), question("q2", 500, 600)],
      doc: [doc("O", outer), doc("I", inner, 2)],
      block: [marker("q1", "I", "M"), marker("q2", "I", "N")],
    });
    const plan = planChecked(v, { q1: { x: 100, y: 100 } });
    expect(plan.leaves).toEqual([{ doc: "I", name: "I", nodes: ["q1"] }]);
    expect(plan.joins).toEqual([]);
  });

  it("shapes moved into or out of frames join and leave nothing (INV-001)", () => {
    const v = view({ node: [shape("s1", GROUND.x, GROUND.y), shape("s2", IN_D.x, IN_D.y)], doc: [doc("D", D_FRAME)], block: [marker("s2", "D", "M")] });
    const plan = planChecked(v, { s1: IN_D2, s2: GROUND2 });
    expect(plan.joins).toEqual([]);
    expect(plan.leaves).toEqual([]);
    expect(plan.changes.map((c) => c.id)).toEqual(["s1", "s2"]);
  });

  it("a release back where it started changes nothing", () => {
    const v = view({ node: [question("q1", GROUND.x, GROUND.y)], doc: [doc("D", D_FRAME)], block: [marker("q1", "D", "M")] });
    expect(planChecked(v, { q1: GROUND }).changes).toEqual([]);
  });

  it("a frame that gains one question and loses another does not grow around the one that left", () => {
    const v = view({
      node: [question("t1", IN_T.x, IN_T.y), question("t2", 1300, 250), question("q", GROUND.x, GROUND.y)],
      doc: [doc("T", T_FRAME)],
      block: [marker("t1", "T", "M"), marker("t2", "T", "N")],
    });
    const plan = planChecked(v, { t1: { x: 1100, y: 700 }, q: { x: 1300, y: 50 } });
    expect(plan.joins.map((j) => j.added)).toEqual([["q"]]);
    expect(plan.leaves).toEqual([{ doc: "T", name: "T", nodes: ["t1"] }]);
    expect(frameOf(project(v, plan.changes), "T")).toEqual(T_FRAME);
  });
});

describe("resizedFrame", () => {
  const frame = { x: 0, y: 0, w: 400, h: 300 };
  const inside = { x: 100, y: 100, w: 200, h: 100 };

  it("enlarges freely from every handle", () => {
    const out: Record<Handle, Rect> = {
      n: { x: 0, y: -50, w: 400, h: 350 },
      s: { x: 0, y: 0, w: 400, h: 350 },
      e: { x: 0, y: 0, w: 450, h: 300 },
      w: { x: -50, y: 0, w: 450, h: 300 },
      nw: { x: -50, y: -50, w: 450, h: 350 },
      ne: { x: 0, y: -50, w: 450, h: 350 },
      sw: { x: -50, y: 0, w: 450, h: 350 },
      se: { x: 0, y: 0, w: 450, h: 350 },
    };
    const drag: Record<Handle, [number, number]> = { n: [0, -50], s: [0, 50], e: [50, 0], w: [-50, 0], nw: [-50, -50], ne: [50, -50], sw: [-50, 50], se: [50, 50] };
    for (const h of Object.keys(out) as Handle[]) expect(resizedFrame(frame, h, ...drag[h], inside)).toEqual(out[h]);
  });

  it("shrinks until the members are 24 inside each edge", () => {
    expect(resizedFrame(frame, "e", -300, 0, inside)).toEqual({ x: 0, y: 0, w: 324, h: 300 });
    expect(resizedFrame(frame, "w", 300, 0, inside)).toEqual({ x: 76, y: 0, w: 324, h: 300 });
    expect(resizedFrame(frame, "n", 0, 300, inside)).toEqual({ x: 0, y: 76, w: 400, h: 224 });
    expect(resizedFrame(frame, "s", 0, -300, inside)).toEqual({ x: 0, y: 0, w: 400, h: 224 });
  });

  it("never grows by itself when a member already pokes out (NEW-79)", () => {
    const pokes = { x: 300, y: 100, w: 200, h: 100 };
    expect(resizedFrame(frame, "e", -50, 0, pokes)).toEqual(frame);
    for (const h of ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const) expect(resizedFrame(frame, h, 0, 0, pokes)).toEqual(frame);
  });

  it("stays at least 120 by 80, keeping the opposite edge where it was", () => {
    expect(resizedFrame(frame, "w", 1000, 0, null)).toEqual({ x: 280, y: 0, w: 120, h: 300 });
    expect(resizedFrame(frame, "n", 0, 1000, null)).toEqual({ x: 0, y: 220, w: 400, h: 80 });
    expect(resizedFrame(frame, "se", -1000, -1000, null)).toEqual({ x: 0, y: 0, w: 120, h: 80 });
  });

  it("lands on whole units", () => {
    expect(resizedFrame(frame, "se", 10.4, 20.6, null)).toEqual({ x: 0, y: 0, w: 410, h: 321 });
  });
});

describe("resizeHits", () => {
  const box = { x: 100, y: 50, w: 400, h: 300 };
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  it("gives one hit area per handle, the corners centered on the box's corners at a screen-fixed size", () => {
    for (const z of [0.5, 2]) {
      const hits = resizeHits(box, z);
      expect(hits.map((h) => h.handle).sort()).toEqual(["e", "n", "ne", "nw", "s", "se", "sw", "w"]);
      const corners = { nw: [100, 50], ne: [500, 50], sw: [100, 350], se: [500, 350] } as const;
      for (const [handle, [x, y]] of Object.entries(corners)) {
        const hit = hits.find((h) => h.handle === handle)!;
        expect(hit.kind).toBe("corner");
        expect(center(hit.rect)).toEqual({ x, y });
        expect(hit.rect.w * z).toBeCloseTo(14);
      }
    }
  });

  it("covers the middle of each edge with a strip that never overlaps a corner", () => {
    const hits = resizeHits(box, 1);
    const mids = { n: { x: 300, y: 50 }, s: { x: 300, y: 350 }, w: { x: 100, y: 200 }, e: { x: 500, y: 200 } } as const;
    for (const [handle, mid] of Object.entries(mids)) {
      const strip = hits.find((h) => h.handle === handle)!;
      expect(strip.kind).toBe("strip");
      expect(contains(strip.rect, mid)).toBe(true);
      for (const c of hits.filter((h) => h.kind === "corner")) expect(overlaps(strip.rect, c.rect)).toBe(false);
    }
  });
});

describe("freeSpot", () => {
  it("takes the first spot row by row from the area's top left, 24 clear of what is taken", () => {
    expect(freeSpot({ x: 0, y: 0, w: 100, h: 100 }, 210, 88, [])).toEqual({ x: 0, y: 0 });
    expect(freeSpot({ x: 0, y: 0, w: 500, h: 500 }, 210, 88, [{ x: 0, y: 0, w: 210, h: 88 }])).toEqual({ x: 234, y: 0 });
  });
});

describe("the archive (NEW-81)", () => {
  const AREA = { x: 0, y: 0, w: 1600, h: 900 };
  const ARCHIVE_W = 3 * W + 2 * 24 + 2 * 24;
  const archive = (d: string, frame: Rect, createdAt = 1): Doc => ({ ...doc(d, frame, createdAt), role: "archive" });
  const fresh = (text: string) => create("node", { text, x: 0, y: 0, w: W, h: H, style, type: "question", z: k(`z${text}`) });
  const overlap = (a: Rect, b: Rect, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
  const rectOf = (n: Rect): Rect => ({ x: n.x, y: n.y, w: n.w, h: n.h });
  const boxesIn = (v: CanvasView) => [...v.nodes.values()].map((n) => ({ id: n.id, box: rectOf(n) }));
  const within = (box: Rect, frame: Rect) =>
    box.x >= frame.x + 24 && box.y >= frame.y + 24 && box.x + box.w <= frame.x + frame.w - 24 && box.y + box.h <= frame.y + frame.h - 24;

  function archived(v: CanvasView, request: Partial<ArchiveRequest>) {
    const plan = planArchive(v, { area: AREA, takeFromDocs: true, now: 5, ...request });
    const made = new Set(plan.changes.filter((c) => c.op === "create").map((c) => c.id));
    expect(made.size).toBe(plan.changes.filter((c) => c.op === "create").length);
    expect(plan.changes.filter((c) => c.op === "set" && made.has(c.id))).toEqual([]);
    const after = project(v, plan.changes);
    const boxes = boxesIn(after);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(overlap(a.box, b.box), `${a.id} and ${b.id}`).toBe(false);
    return { plan, after };
  }
  const offStackOnly = (changes: readonly Change[], ids: readonly string[]) => changes.filter((c) => ids.includes(c.id)).every((c) => c.offStack);

  it("makes the archive on the first act: named, marked, last in the library, clear of everything, its questions inside in order", () => {
    const v = view({
      node: [question("d1", IN_D.x, IN_D.y), question("q", GROUND.x, GROUND.y), question("r", GROUND2.x, GROUND2.y), shape("s", 1300, 600)],
      doc: [doc("D", D_FRAME)],
      block: [marker("d1", "D", "M")],
    });
    const { plan, after } = archived(v, { file: [id("q"), id("r")] });
    const made = archiveOf(after)!;
    expect(made).toMatchObject({ name: "Archive", role: "archive", createdAt: 5 });
    expect(plan.archive).toEqual({ id: made.id, name: "Archive", made: true });
    expect(plan.filed).toEqual(["q", "r"]);
    expect([...after.docs.keys()]).toEqual(["D", made.id]);
    expect(members(after, made.id)).toEqual(["q", "r"]);
    expect(made.frame.w).toBe(ARCHIVE_W);
    expect(insideWholly(made.frame, AREA)).toBe(true);
    for (const q of ["q", "r"]) expect(within(rectOf(after.nodes.get(id(q))!), made.frame)).toBe(true);
    const [q, r] = [after.nodes.get(id("q"))!, after.nodes.get(id("r"))!];
    expect(q.y).toBe(r.y);
    expect(r.x - (q.x + q.w)).toBe(24);
    for (const n of ["d1", "s"]) expect(overlap(rectOf(after.nodes.get(id(n))!), made.frame, 24)).toBe(false);
    expect(overlap(D_FRAME, made.frame, 24)).toBe(false);
    expect(docOfIn(after, "d1")).toBe("D");
  });

  it("packs a second act into the archive's free slots, clear of what is inside, and grows it down", () => {
    const A = { x: 1000, y: 0, w: ARCHIVE_W, h: 136 };
    const v = view({
      node: [question("a", 1024, 24), shape("s", 1258, 24), ...["b", "c", "d", "e"].map((n, i) => question(n, i * 250, 700))],
      doc: [archive("A", A)],
      block: [marker("a", "A", "M")],
    });
    const { plan, after } = archived(v, { file: ["b", "c", "d", "e"].map(id) });
    expect(plan.archive).toEqual({ id: "A", name: "A", made: false });
    expect(members(after, docId("A"))).toEqual(["a", "b", "c", "d", "e"]);
    const frame = frameOf(after, "A")!;
    expect(frame).toMatchObject({ x: A.x, y: A.y, w: A.w });
    expect(frame.h).toBeGreaterThan(A.h);
    for (const n of ["a", "b", "c", "d", "e"]) expect(within(rectOf(after.nodes.get(id(n))!), frame)).toBe(true);
    expect(after.nodes.get(id("b"))).toMatchObject({ x: 1492, y: 24 });
    expect(after.nodes.get(id("s"))).toMatchObject({ x: 1258, y: 24 });
  });

  it("takes questions out of other documents by moving their markers; the last one out empties its document", () => {
    const v = view({
      node: [question("a", IN_D.x, IN_D.y), question("b", IN_T.x, IN_T.y), question("c", 1300, 200)],
      doc: [doc("D", D_FRAME), doc("T", T_FRAME)],
      block: [marker("a", "D", "M"), marker("b", "T", "M"), marker("c", "T", "N"), answer("a")],
    });
    const { plan, after } = archived(v, { file: [id("a"), id("b")] });
    const made = archiveOf(after)!;
    expect(plan.taken).toBe(2);
    expect(after.sectionOf(id("a"))?.id).toBe(markerId("a"));
    expect(members(after, made.id)).toEqual(["a", "b"]);
    expect(after.answerOf(id("a")).map((b) => b.id)).toEqual(["a-a"]);
    expect(plan.emptied.map((s) => s.doc)).toEqual(["D"]);
    expect(after.docs.has(docId("D"))).toBe(false);
    expect(offStackOnly(plan.changes, ["D", markerId("a")])).toBe(true);
    expect(members(after, docId("T"))).toEqual(["c"]);
    expect(frameOf(after, "T")).toEqual(T_FRAME);
  });

  it("files only questions not already in the archive; shapes and members plan nothing", () => {
    const v = view({
      node: [question("a", 1024, 24), shape("s", GROUND.x, GROUND.y), question("q", GROUND2.x, GROUND2.y)],
      doc: [archive("A", { x: 1000, y: 0, w: ARCHIVE_W, h: 136 })],
      block: [marker("a", "A", "M")],
    });
    expect(archivable(v, [id("a"), id("s"), id("q")])).toEqual(["q"]);
    expect(archivable(view({ node: [shape("s", 0, 0), question("q", 300, 0)] }), [id("s"), id("q")])).toEqual(["q"]);
    const plan = planArchive(v, { file: [id("a"), id("s")], area: AREA, takeFromDocs: true, now: 5 });
    expect(plan).toMatchObject({ archive: null, filed: [], changes: [] });
  });

  it("leaves a question in a user's document where it is when told not to take from documents", () => {
    const v = view({
      node: [question("a", IN_D.x, IN_D.y), question("q", GROUND.x, GROUND.y)],
      doc: [doc("D", D_FRAME)],
      block: [marker("a", "D", "M")],
    });
    const { plan, after } = archived(v, { file: [id("a"), id("q")], takeFromDocs: false });
    expect(plan.kept).toEqual(["a"]);
    expect(plan.filed).toEqual(["q"]);
    expect(docOfIn(after, "a")).toBe("D");
    expect(after.nodes.get(id("a"))).toMatchObject(IN_D);
  });

  it("frees an archive member into the open, clear of every node and frame, and leaves a loose question alone", () => {
    const A = { x: 0, y: 0, w: ARCHIVE_W, h: 248 };
    const v = view({
      node: [question("a", 24, 24), question("b", 258, 24), question("q", 900, 100)],
      doc: [archive("A", A)],
      block: [marker("a", "A", "M"), marker("b", "A", "N"), answer("a")],
    });
    const { plan, after } = archived(v, { free: [id("a"), id("q")], takeFromDocs: false });
    expect(plan.freed).toEqual(["a"]);
    expect(members(after, docId("A"))).toEqual(["b"]);
    expect(after.answerOf(id("a")).map((b) => b.id)).toEqual(["a-a"]);
    const a = rectOf(after.nodes.get(id("a"))!);
    expect(insideWholly(a, AREA)).toBe(true);
    expect(overlap(a, A, 24)).toBe(false);
    expect(overlap(a, rectOf(after.nodes.get(id("q"))!), 24)).toBe(false);
    expect(after.nodes.get(id("q"))).toMatchObject({ x: 900, y: 100 });
  });

  it("deletes the archive its last member leaves, on no stack, unless the same plan files another", () => {
    const A = { x: 0, y: 0, w: ARCHIVE_W, h: 136 };
    const v = view({ node: [question("a", 24, 24), question("q", 900, 100)], doc: [archive("A", A)], block: [marker("a", "A", "M")] });
    const gone = archived(v, { free: [id("a")] });
    expect(gone.after.docs.has(docId("A"))).toBe(false);
    expect(gone.plan.emptied.map((s) => s.doc)).toEqual(["A"]);
    expect(offStackOnly(gone.plan.changes, ["A", markerId("a")])).toBe(true);
    const swapped = archived(v, { free: [id("a")], file: [id("q")] });
    expect(members(swapped.after, docId("A"))).toEqual(["q"]);
    expect(swapped.plan.emptied).toEqual([]);
  });

  it("places new questions once each: filed ones inside the archive as members, free ones in the open", () => {
    const v = view({ node: [question("x", 40, 40)] });
    const [c1, c2, c3] = [fresh("one"), fresh("two"), fresh("three")];
    const { plan, after } = archived(v, { file: [c1, c2], free: [c3], takeFromDocs: false });
    const made = archiveOf(after)!;
    expect(plan.filed).toEqual([c1.id, c2.id]);
    expect(plan.freed).toEqual([c3.id]);
    expect(members(after, made.id)).toEqual([c1.id, c2.id]);
    for (const c of [c1, c2]) expect(within(rectOf(after.nodes.get(c.id)!), made.frame)).toBe(true);
    expect(insideWholly(rectOf(after.nodes.get(c3.id)!), AREA)).toBe(true);
    expect(overlap(rectOf(after.nodes.get(c3.id)!), made.frame, 24)).toBe(false);
    expect(after.sectionOf(c3.id)).toBeUndefined();
  });

  it("files into the oldest document marked archive, whatever its name; any other stays ordinary", () => {
    const v = view({
      node: [question("q", GROUND.x, GROUND.y)],
      doc: [{ ...archive("A2", { x: 1000, y: 0, w: ARCHIVE_W, h: 136 }, 5) }, { ...archive("A1", { x: 0, y: 0, w: ARCHIVE_W, h: 136 }, 3), name: "Old stuff" }, archive("A0", T_FRAME, 5)],
    });
    expect(archiveOf(v)?.id).toBe("A1");
    const { after } = archived(v, { file: [id("q")] });
    expect(members(after, docId("A1"))).toEqual(["q"]);
    expect(archiveOf(view({ doc: [archive("A2", D_FRAME, 5), archive("A0", T_FRAME, 5)] }))?.id).toBe("A0");
  });
});
