import { describe, expect, it } from "vitest";
import { mint, type DocId, type NodeId } from "./ids";
import { keyBetween, type PositionKey } from "./position";
import { SCHEMA, type ItemGroups, type NodeStyle } from "./schema";
import {
  buildView,
  coalesce,
  create,
  emptiedDocs,
  offStack,
  project,
  remove,
  sectionMarker,
  set,
  strandedDocs,
  type Block,
  type CanvasContent,
  type Doc,
  type Edge,
  type ItemOf,
} from "./content";

const k = (s: string) => s as PositionKey;
const style: NodeStyle = { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" };

function node(id: string, z: string, extra: Partial<ItemOf<"node">> = {}): ItemOf<"node"> {
  return { id: id as NodeId, text: id, x: 0, y: 0, w: 210, h: 88, style, type: "question", z: k(z), ...extra };
}
function doc(id: string, pos: string): Doc {
  return { id: id as DocId, name: id, pos: k(pos), createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } };
}
function marker(id: string, node: string, doc: string, pos: string): Block {
  return { id: id as Block["id"], text: "", marks: [], kind: "h1", nodeId: node as NodeId, owner: { doc: doc as DocId }, pos: k(pos) };
}
function para(id: string, owner: ItemGroups["block"]["place"]["owner"], pos: string): Block {
  return { id: id as Block["id"], text: id, marks: [], kind: "p", owner, pos: k(pos) };
}
function edge(id: string, a: string, b: string): Edge {
  return {
    id: id as Edge["id"], a: a as NodeId, aAnchor: "right", b: b as NodeId, bAnchor: "left",
    direction: "single", headEnd: "b", routing: "straight", bend: null, style: SCHEMA.edge.look.fallback.style,
  };
}
function content(items: Partial<{ [K in keyof CanvasContent]: ItemOf<K>[] }>): CanvasContent {
  const map = <T extends { id: string }>(list: T[] = []) => new Map(list.map((i) => [i.id, i])) as never;
  return { node: map(items.node), edge: map(items.edge), doc: map(items.doc), block: map(items.block), slide: map(items.slide) };
}

describe("the canvas view", () => {
  it("orders the stack by z then id, and normalizes a question's style", () => {
    const racy = { ...style, shape: "circle" as const, fill: "#123456", opacity: 40 };
    const view = buildView(content({ node: [node("b", "M"), node("a", "M", { style: racy }), node("c", "A")] }));
    expect([...view.nodes.keys()]).toEqual(["c", "a", "b"]);
    const q = view.nodes.get("a" as NodeId)!;
    expect(q.type === "question" && q.style).toEqual({ ...racy, shape: "square", fill: "#F7D774", borderColor: "none", opacity: 100 });
    expect(view.nodes.get("b" as NodeId)!.style).toBe(style);
  });

  it("hides an arrow whose end node is not shown, and indexes arrows at a node", () => {
    const view = buildView(content({ node: [node("a", "A"), node("b", "B")], edge: [edge("e1", "a", "b"), edge("e2", "a", "gone")] }));
    expect([...view.edges.keys()]).toEqual(["e1"]);
    expect(view.edgesAt("a" as NodeId).map((e) => e.id)).toEqual(["e1"]);
    expect(view.edgesAt("b" as NodeId).map((e) => e.id)).toEqual(["e1"]);
  });

  it("gives a document its blocks in order, a question its section and its answer", () => {
    const view = buildView(
      content({
        node: [node("q", "A")],
        doc: [doc("d2", "B"), doc("d1", "A")],
        block: [marker("m", "q", "d1", "M"), para("free", { doc: "d1" as DocId }, "C"), para("ans2", { answerOf: "q" as NodeId }, "B"), para("ans1", { answerOf: "q" as NodeId }, "A")],
      }),
    );
    expect([...view.docs.keys()]).toEqual(["d1", "d2"]);
    expect(view.blocksOf("d1" as DocId).map((b) => b.id)).toEqual(["free", "m"]);
    expect(view.answerOf("q" as NodeId).map((b) => b.id)).toEqual(["ans1", "ans2"]);
    expect(view.sectionOf("q" as NodeId)?.id).toBe("m");
    expect(view.item("free" as Block["id"])?.id).toBe("free");
    expect(view.item("nope" as NodeId)).toBeUndefined();
  });

  it("picks slots between the neighbours' keys, widening past a tie", () => {
    const view = buildView(content({ node: [node("a", "A"), node("b", "B"), node("b2", "B"), node("c", "C")] }));
    expect(view.slot({ of: "stack" }, "last") > "C").toBe(true);
    expect(view.slot({ of: "stack" }, "first") < "A").toBe(true);
    const afterA = view.slot({ of: "stack" }, { after: "a" as NodeId });
    expect(afterA > "A" && afterA < "B").toBe(true);
    const afterB = view.slot({ of: "stack" }, { after: "b" as NodeId });
    expect(afterB > "B" && afterB < "C").toBe(true);
    const beforeB2 = view.slot({ of: "stack" }, { before: "b2" as NodeId });
    expect(beforeB2 > "A" && beforeB2 < "B").toBe(true);
    expect(view.slots({ of: "library" }, "first", 3)).toHaveLength(3);
    expect(() => view.slot({ of: "stack" }, { after: "zz" as NodeId })).toThrow();
    expect(buildView(content({})).slot({ of: "stack" }, "last")).toBe(keyBetween(null, null));
  });

  it("the change constructors mint ids and mark offStack", () => {
    const q = mint("node");
    const c = create("doc", { name: "", createdAt: 0, frame: { x: 0, y: 0, w: 1, h: 1 }, pos: k("V") });
    expect(c.op).toBe("create");
    expect(c.id).toHaveLength(36);
    expect(sectionMarker(q, c.id, k("V")).fields).toMatchObject({ kind: "h1", nodeId: q, owner: { doc: c.id }, text: "" });
    expect(offStack(remove(q))).toEqual({ op: "delete", id: q, offStack: true });
    expect(set(q, "text", { text: "hi" })).toEqual({ op: "set", id: q, group: "text", value: { text: "hi" } });
  });

  it("project applies edits without saving, and emptiedDocs names only docs that lost their last section", () => {
    const before = buildView(
      content({
        node: [node("q", "A"), node("r", "B")],
        doc: [doc("d1", "A"), doc("legacy", "B"), doc("d3", "C")],
        block: [marker("m1", "q", "d1", "A"), marker("m3", "r", "d3", "A")],
      }),
    );
    const after = project(before, [remove("m1" as Block["id"]), set("q" as NodeId, "text", { text: "renamed" }), remove("d3" as DocId)]);
    expect(after.item("q" as NodeId)?.text).toBe("renamed");
    expect(before.item("q" as NodeId)?.text).toBe("q");
    expect(after.docs.has("d3" as DocId)).toBe(false);
    // d1 lost its last section; legacy never had one (DEL-028); d3 is gone, not emptied.
    expect(emptiedDocs(before, after)).toEqual(["d1"]);
    const refilled = project(after, [sectionMarker("q" as NodeId, "d1" as DocId, k("V"))]);
    expect(emptiedDocs(before, refilled)).toEqual([]);
  });

  it("coalesce folds a set on an item made earlier in the list into its create, and keeps everything else in order", () => {
    const made = create("doc", { name: "Archive", createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 }, pos: k("V") });
    const q = "q" as NodeId;
    const grow = set(made.id, "frame", { frame: { x: 0, y: 0, w: 500, h: 300 } });
    const move = set(q, "box", { x: 5, y: 5, w: 210, h: 88 });
    const early = set(made.id, "name", { name: "before" });
    const out = coalesce([early, made, move, grow, remove(q)]);
    expect(out).toEqual([early, { ...made, fields: { ...made.fields, frame: { x: 0, y: 0, w: 500, h: 300 } } }, move, remove(q)]);
    expect(coalesce(out)).toEqual(out);
  });

  it("strandedDocs names a document gone after that still owns blocks, and not one gone with them", () => {
    const before = buildView(
      content({
        node: [node("q", "A"), node("r", "B")],
        doc: [doc("d1", "A"), doc("d2", "B")],
        block: [marker("m1", "q", "d1", "A"), marker("m2", "r", "d2", "A"), para("p2", { doc: "d2" as DocId }, "B")],
      }),
    );
    const after = project(before, [remove("d1" as DocId), remove("d2" as DocId), remove("m2" as Block["id"]), remove("p2" as Block["id"])]);
    expect(strandedDocs(before, after)).toEqual(["d1"]);
    expect(strandedDocs(before, before)).toEqual([]);
  });
});
