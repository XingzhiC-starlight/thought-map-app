import {
  PALETTE,
  create,
  emptiedDocs,
  offStack,
  project,
  remove,
  sectionMarker,
  set,
  type Anchor,
  type Block,
  type CanvasNode,
  type CanvasView,
  type Change,
  type DocId,
  type Edge,
  type EdgeId,
  type ItemFields,
  type ItemId,
  type NodeId,
  type NodeStyle,
  type PaletteFill,
  type Rect,
  type ShapeKind,
} from "@/lib/model";
import type { Preferences, QuestionSetup, ShapeSetup } from "@/lib/world";
import { FACTORY_SIZE, MIN_H, MIN_W, anchorPoint, boxOf, center, contains, edgeGeometry, nearestAnchor, readingOrder, unionBox } from "./geometry";

// Pure builders of the changes a canvas act saves, read from the view as it shows now.

export const FRAME_PAD = 24;

// ---- creating nodes (CANVAS-009, CANVAS-012, CANVAS-013) ----

export function questionFields(prefs: Preferences, at: { x: number; y: number }, z: ItemFields<"node">["z"], text = ""): ItemFields<"node"> {
  const s = prefs.qSetup;
  return {
    text,
    x: Math.round(at.x - s.w / 2),
    y: Math.round(at.y - s.h / 2),
    w: s.w,
    h: s.h,
    type: "question",
    z,
    style: { shape: "square", fill: prefs.qColor, textColor: s.textColor, borderColor: "none", borderStyle: "solid", textSize: s.textSize, bold: s.bold, align: s.align, opacity: 100 },
  };
}
export function shapeStyle(prefs: Preferences, kind: ShapeKind): NodeStyle {
  const s = prefs.shapeSetup;
  return {
    shape: kind,
    fill: prefs.shapeColor,
    textColor: s.textColor,
    borderColor: s.borderColor,
    borderStyle: s.borderStyle,
    textSize: s.textSize,
    bold: s.bold,
    align: s.align,
    opacity: s.opacity,
  };
}
export function shapeFields(prefs: Preferences, at: { x: number; y: number }, z: ItemFields<"node">["z"]): ItemFields<"node"> {
  const s = prefs.shapeSetup;
  const kind = prefs.shapeKind;
  const size = s.w !== null && s.h !== null ? { w: s.w, h: s.h } : FACTORY_SIZE[kind];
  return { text: "", x: Math.round(at.x - size.w / 2), y: Math.round(at.y - size.h / 2), w: size.w, h: size.h, type: "shape", z, style: shapeStyle(prefs, kind) };
}
export function textFields(at: { x: number; y: number }, z: ItemFields<"node">["z"]): ItemFields<"node"> {
  const size = FACTORY_SIZE.text;
  return {
    text: "",
    x: Math.round(at.x - size.w / 2),
    y: Math.round(at.y - size.h / 2),
    w: size.w,
    h: size.h,
    type: "shape",
    z,
    style: { shape: "square", fill: "none", textColor: "#2D2D2D", borderColor: "none", borderStyle: "none", textSize: 16, bold: false, align: "center", opacity: 100 },
  };
}

// ---- styling (SEL-024 to SEL-032, CANVAS-010) ----

const isPalette = (fill: string): fill is PaletteFill => (PALETTE as readonly string[]).includes(fill);
const QUESTION_KEYS = ["textColor", "textSize", "bold", "align"] as const;

/** The style a node takes from a patch: a question keeps its question form (OM-004 to OM-008). */
export function styled(node: CanvasNode, patch: Partial<NodeStyle>): NodeStyle {
  if (node.type === "shape") return { ...node.style, ...patch };
  const next: Record<string, unknown> = { ...node.style };
  for (const k of QUESTION_KEYS) if (patch[k] !== undefined) next[k] = patch[k];
  if (patch.fill !== undefined && isPalette(patch.fill)) next.fill = patch.fill;
  return next as unknown as NodeStyle;
}
export function styleChanges(nodes: readonly CanvasNode[], patch: Partial<NodeStyle>): Change[] {
  return nodes.flatMap((n) => {
    const style = styled(n, patch);
    return JSON.stringify(style) === JSON.stringify(n.style) ? [] : [set(n.id, "style", { style })];
  });
}
/** CANVAS-010: what a style edit folds into the working setups. */
export function foldStyle(prefs: Preferences, nodes: readonly CanvasNode[], patch: Partial<NodeStyle>): Partial<Preferences> {
  const out: { -readonly [K in keyof Preferences]?: Preferences[K] } = {};
  if (nodes.some((n) => n.type === "question")) {
    const q: Record<string, unknown> = { ...prefs.qSetup };
    for (const k of QUESTION_KEYS) if (patch[k] !== undefined) q[k] = patch[k];
    out.qSetup = q as unknown as QuestionSetup;
    if (patch.fill !== undefined && isPalette(patch.fill)) out.qColor = patch.fill;
  }
  if (nodes.some((n) => n.type === "shape")) {
    const s: Record<string, unknown> = { ...prefs.shapeSetup };
    for (const k of [...QUESTION_KEYS, "borderColor", "borderStyle", "opacity"] as const) if (patch[k] !== undefined) s[k] = patch[k];
    out.shapeSetup = s as unknown as ShapeSetup;
    if (patch.fill !== undefined) out.shapeColor = patch.fill;
    if (patch.shape !== undefined) out.shapeKind = patch.shape;
  }
  return out;
}
/** SEL-032: a copied style on a question: its four keys, and the fill when it is a palette color. */
export function pastedStyle(node: CanvasNode, copied: NodeStyle): Partial<NodeStyle> {
  if (node.type === "shape") return copied;
  const out: { -readonly [K in keyof NodeStyle]?: NodeStyle[K] } = {};
  for (const k of QUESTION_KEYS) (out as Record<string, unknown>)[k] = copied[k];
  if (isPalette(copied.fill)) out.fill = copied.fill;
  return out;
}

// ---- stacking (SEL-045) ----

export function restack(view: CanvasView, ids: ReadonlySet<NodeId>, to: "front" | "back"): Change[] {
  const order = [...view.nodes.keys()];
  const chosen = order.filter((id) => ids.has(id));
  const rest = order.filter((id) => !ids.has(id));
  if (chosen.length === 0 || rest.length === 0) return [];
  const atEnd = to === "front" ? order.slice(-chosen.length) : order.slice(0, chosen.length);
  if (atEnd.every((id, i) => id === chosen[i])) return [];
  const keys = to === "front" ? view.slots({ of: "stack" }, { after: rest.at(-1)! }, chosen.length) : view.slots({ of: "stack" }, { before: rest[0] }, chosen.length);
  return chosen.map((id, i) => set(id, "order", { z: keys[i] }));
}

// ---- documents, sections, frames ----

export function members(view: CanvasView, doc: DocId): NodeId[] {
  return view.blocksOf(doc).flatMap((b) => (b.kind === "h1" && view.nodes.get(b.nodeId)?.type === "question" ? [b.nodeId] : []));
}
export function sectionCount(view: CanvasView, doc: DocId): number {
  return view.blocksOf(doc).filter((b) => b.kind === "h1").length;
}
export function docOf(view: CanvasView, node: NodeId): DocId | null {
  const m = view.sectionOf(node);
  return m && "doc" in m.owner ? m.owner.doc : null;
}
const hasText = (blocks: readonly Block[]) => blocks.some((b) => b.kind !== "h1" && b.text.trim() !== "");
/** OM-026. */
export const written = (view: CanvasView, node: NodeId) => hasText(view.answerOf(node));
/** DEL-002: the document's own blocks hold non-whitespace text. */
export const ownText = (view: CanvasView, doc: DocId) => hasText(view.blocksOf(doc));

/** FRAME-014: the frame grown to hold each box 24 units inside. */
export function grownFrame(frame: Rect, boxes: readonly Rect[]): Rect {
  let x0 = frame.x, y0 = frame.y, x1 = frame.x + frame.w, y1 = frame.y + frame.h;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x - FRAME_PAD);
    y0 = Math.min(y0, b.y - FRAME_PAD);
    x1 = Math.max(x1, b.x + b.w + FRAME_PAD);
    y1 = Math.max(y1, b.y + b.h + FRAME_PAD);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export function frameAround(boxes: readonly Rect[]): Rect {
  const u = unionBox(boxes) ?? { x: 0, y: 0, w: 120, h: 80 };
  return { x: u.x - FRAME_PAD, y: u.y - FRAME_PAD, w: u.w + 2 * FRAME_PAD, h: u.h + 2 * FRAME_PAD };
}
const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Frames drawn bottom first: older documents beneath newer (FRAME-012). */
export function framesInOrder(view: CanvasView) {
  return [...view.docs.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** DOC-013: the first 52 characters (trimmed) plus an ellipsis. */
export function truncate52(text: string): string {
  const t = text.trim();
  return t.length > 52 ? `${t.slice(0, 52).trim()}…` : t;
}
export const docName = (name: string) => (name.trim() === "" ? "Untitled" : name);

/**
 * FRAME-002, OM-021: put questions into a document, in this order, at `at` (default its end). A
 * member is skipped; a question in another document has its marker moved, its answer riding along.
 * Returns the changes, the documents it empties (deleted offStack by `finish`), and the moved count.
 */
export function joinDoc(
  view: CanvasView,
  doc: DocId,
  nodes: readonly NodeId[],
  at: "last" | { before: Block["id"] } = "last",
  boxes?: ReadonlyMap<NodeId, Rect>,
): { changes: Change[]; emptied: DocId[]; moved: number; added: NodeId[] } {
  const joining = nodes.filter((id) => view.nodes.get(id)?.type === "question" && docOf(view, id) !== doc);
  const keys = view.slots({ of: "doc", doc }, at === "last" ? "last" : at, joining.length);
  const changes: Change[] = [];
  const leaving = new Map<DocId, number>();
  let moved = 0;
  joining.forEach((id, i) => {
    const marker = view.sectionOf(id);
    if (marker && "doc" in marker.owner) {
      moved++;
      leaving.set(marker.owner.doc, (leaving.get(marker.owner.doc) ?? 0) + 1);
      changes.push(set(marker.id, "place", { owner: { doc }, pos: keys[i] }));
    } else changes.push(sectionMarker(id, doc, keys[i]));
  });
  const emptied = [...leaving].filter(([d, n]) => sectionCount(view, d) <= n).map(([d]) => d);
  // FRAME-014: the frame reaches every member where it stands.
  const target = view.docs.get(doc);
  if (target) {
    const all = [...members(view, doc), ...joining].map((id) => boxes?.get(id) ?? boxOf(view.nodes.get(id)!));
    const frame = grownFrame(target.frame, all);
    if (!sameRect(frame, target.frame)) changes.push(set(doc, "frame", { frame }));
  }
  return { changes, emptied, moved, added: joining };
}

/** DEL-025: an emptied document goes with its own blocks, on no stack. */
export function deleteDocs(view: CanvasView, docs: readonly DocId[]): Change[] {
  return docs.flatMap((d) => [...view.blocksOf(d).filter((b) => b.kind !== "h1").map((b) => offStack(remove(b.id))), offStack(remove(d))]);
}

/** DEL-020: each question leaves its document; its canonical answer stays with it and no frame changes. */
export function leaveDoc(view: CanvasView, nodes: readonly NodeId[]): Change[] {
  return nodes.flatMap((id) => {
    const m = view.sectionOf(id);
    return m && "doc" in m.owner ? [remove(m.id)] : [];
  });
}

/** FRAME-014 after a move or resize: every frame grown around its members' new boxes. */
export function frameGrowth(view: CanvasView, boxes: ReadonlyMap<NodeId, Rect>, skip?: ReadonlySet<DocId>): Change[] {
  const out: Change[] = [];
  for (const d of view.docs.values()) {
    if (skip?.has(d.id)) continue;
    const ms = members(view, d.id);
    if (!ms.some((id) => boxes.has(id))) continue;
    const frame = grownFrame(d.frame, ms.map((id) => boxes.get(id) ?? boxOf(view.nodes.get(id)!)));
    if (!sameRect(frame, d.frame)) out.push(set(d.id, "frame", { frame }));
  }
  return out;
}

/** FRAME-030: for each moved question, the document of the topmost frame its center newly entered. */
export function dropTargets(view: CanvasView, before: ReadonlyMap<NodeId, Rect>, after: ReadonlyMap<NodeId, Rect>): Map<DocId, NodeId[]> {
  const frames = framesInOrder(view);
  const out = new Map<DocId, NodeId[]>();
  for (const [id, box] of after) {
    if (view.nodes.get(id)?.type !== "question") continue;
    const c0 = center(before.get(id)!);
    const c1 = center(box);
    let target: DocId | null = null;
    for (const f of frames) if (contains(f.frame, c1) && !contains(f.frame, c0)) target = f.id;
    if (!target || docOf(view, id) === target) continue;
    out.set(target, [...(out.get(target) ?? []), id]);
  }
  for (const [d, ids] of out) out.set(d, readingOrder(ids.map((id) => ({ id, ...after.get(id)! }))).map((n) => n.id));
  return out;
}

/** A document gaining questions by a drop (FRAME-030). */
export interface Join {
  readonly doc: DocId;
  readonly name: string;
  /** In reading order (DOC-011). */
  readonly added: readonly NodeId[];
  /** Some came from another document: "Moved to" rather than "Added to". */
  readonly moved: boolean;
}
/** A document losing moved members whose centers ended outside its frame (NEW-79). */
export interface Leave {
  readonly doc: DocId;
  readonly name: string;
  readonly nodes: readonly NodeId[];
}
/**
 * Everything the release of a node move does. The live outline reads `joins` and `leaves`, and the
 * release commits `changes`, asking first when `emptied` is not empty (DEL-029).
 */
export interface MovePlan {
  readonly joins: readonly Join[];
  readonly leaves: readonly Leave[];
  readonly emptied: readonly Stake[];
  /** The one document every question out of an emptied document went to; null when any went to open ground. */
  readonly into: string | null;
  /** One canvas step; whatever belongs to an emptied document is on no stack, then the document goes (DEL-025). */
  readonly changes: readonly Change[];
}

/**
 * FRAME-030, NEW-79: a moved question whose center newly entered a frame joins the topmost one; any
 * other moved member whose center ends outside its own frame leaves. No frame changes except a join
 * target's growth, which never reaches a question going out of it. `after` holds whole-unit boxes.
 */
export function planMove(view: CanvasView, before: ReadonlyMap<NodeId, Rect>, after: ReadonlyMap<NodeId, Rect>): MovePlan {
  const boxes: Change[] = [];
  const moved: NodeId[] = [];
  for (const [id, box] of after) {
    const b = before.get(id)!;
    if (b.x === box.x && b.y === box.y) continue;
    boxes.push(set(id, "box", box));
    moved.push(id);
  }
  const targets = dropTargets(view, before, after);
  const joining = new Map([...targets].flatMap(([doc, ids]) => ids.map((id) => [id, doc] as const)));
  const leaving = new Map<DocId, NodeId[]>();
  for (const id of moved) {
    const d = docOf(view, id);
    if (!d || joining.has(id) || view.nodes.get(id)?.type !== "question" || contains(view.docs.get(d)!.frame, center(after.get(id)!))) continue;
    leaving.set(d, [...(leaving.get(d) ?? []), id]);
  }
  const leaves = leaveDoc(view, [...leaving.values()].flat());

  const joins: Join[] = [];
  const joined: Change[] = [];
  for (const [doc, ids] of targets) {
    const out = [...(leaving.get(doc) ?? []), ...[...joining.keys()].filter((id) => docOf(view, id) === doc)];
    const j = joinDoc(out.length ? project(view, leaveDoc(view, out)) : view, doc, ids, "last", after);
    joined.push(...j.changes);
    joins.push({ doc, name: view.docs.get(doc)?.name ?? "", added: j.added, moved: j.moved > 0 });
  }

  const membership = [...leaves, ...joined];
  const emptied = membership.length ? emptiedDocs(view, project(view, membership)) : [];
  const gone = new Set<DocId | null>(emptied);
  const sealed = membership.map((c) => (gone.has(ownerDoc(view, c.id)) ? offStack(c) : c));

  const routes = new Set<DocId | null>();
  for (const id of moved) if (gone.has(docOf(view, id))) routes.add(joining.get(id) ?? null);
  const [only] = routes;
  const into = routes.size === 1 && only ? (view.docs.get(only)?.name ?? "") : null;

  return {
    joins,
    leaves: [...leaving].map(([doc, nodes]) => ({ doc, name: view.docs.get(doc)?.name ?? "", nodes })),
    emptied: stakesOfEmptied(view, emptied),
    into,
    changes: [...boxes, ...sealed, ...deleteDocs(view, emptied)],
  };
}
const ownerDoc = (view: CanvasView, id: ItemId): DocId | null => {
  const owner = (view.item(id) as { owner?: Block["owner"] } | undefined)?.owner;
  return owner && "doc" in owner ? owner.doc : null;
};

export type Handle = "n" | "s" | "e" | "w" | "nw" | "ne" | "sw" | "se";
/** FRAME-022. */
export const FRAME_MIN = { w: 120, h: 80 } as const;

/**
 * FRAME-022, NEW-79: the frame after dragging `handle` by (dx, dy) from where it was at the press.
 * Enlarging is free; shrinking stops FRAME_PAD from the members' box, but never past where the edge
 * already was, so touching a handle never grows a frame a member pokes out of. `members` is their union.
 */
export function resizedFrame(frame: Rect, handle: Handle, dx: number, dy: number, members: Rect | null): Rect {
  let left = frame.x, top = frame.y, right = frame.x + frame.w, bottom = frame.y + frame.h;
  if (handle.includes("w")) left = Math.min(left + dx, right - FRAME_MIN.w, members ? Math.max(left, members.x - FRAME_PAD) : Infinity);
  if (handle.includes("e")) right = Math.max(right + dx, left + FRAME_MIN.w, members ? Math.min(right, members.x + members.w + FRAME_PAD) : -Infinity);
  if (handle.includes("n")) top = Math.min(top + dy, bottom - FRAME_MIN.h, members ? Math.max(top, members.y - FRAME_PAD) : Infinity);
  if (handle.includes("s")) bottom = Math.max(bottom + dy, top + FRAME_MIN.h, members ? Math.min(bottom, members.y + members.h + FRAME_PAD) : -Infinity);
  const x = Math.round(left), y = Math.round(top);
  return { x, y, w: Math.round(right) - x, h: Math.round(bottom) - y };
}

/** SEL-013, SEL-014: the press areas of a box's eight resize handles, sized in screen pixels at zoom z. */
export function resizeHits(box: Rect, z: number): { handle: Handle; kind: "corner" | "strip"; rect: Rect; cursor: string }[] {
  const px = (n: number) => n / z;
  const { x, y, w, h } = box;
  const strip = (handle: Handle, rx: number, ry: number, rw: number, rh: number, cursor: string) => ({ handle, kind: "strip" as const, rect: { x: rx, y: ry, w: Math.max(0, rw), h: Math.max(0, rh) }, cursor });
  const corner = (handle: Handle, cx: number, cy: number, cursor: string) => ({ handle, kind: "corner" as const, rect: { x: cx - px(7), y: cy - px(7), w: px(14), h: px(14) }, cursor });
  return [
    strip("n", x + px(7), y - px(6), w - px(14), px(10), "ns-resize"),
    strip("s", x + px(7), y + h - px(4), w - px(14), px(10), "ns-resize"),
    strip("w", x - px(6), y + px(7), px(10), h - px(14), "ew-resize"),
    strip("e", x + w - px(4), y + px(7), px(10), h - px(14), "ew-resize"),
    corner("nw", x, y, "nwse-resize"),
    corner("ne", x + w, y, "nesw-resize"),
    corner("sw", x, y + h, "nesw-resize"),
    corner("se", x + w, y + h, "nwse-resize"),
  ];
}

// ---- ending questions (DEL-010 to DEL-034) ----

export interface Stake {
  readonly doc: DocId;
  readonly name: string;
  readonly sections: number;
  readonly written: boolean;
  readonly emptied: boolean;
  readonly ownText: boolean;
}
/** DEL-002: the documents an act on these questions touches. */
export function stakes(view: CanvasView, questions: readonly NodeId[]): Stake[] {
  const by = new Map<DocId, NodeId[]>();
  for (const q of questions) {
    const d = docOf(view, q);
    if (d) by.set(d, [...(by.get(d) ?? []), q]);
  }
  return [...by].map(([doc, qs]) => ({
    doc,
    name: view.docs.get(doc)?.name ?? "",
    sections: qs.length,
    written: qs.some((q) => written(view, q)),
    emptied: sectionCount(view, doc) <= qs.length,
    ownText: ownText(view, doc),
  }));
}
/** DEL-029: the rows of the documents a move or a join would empty. */
export function stakesOfEmptied(view: CanvasView, docs: readonly DocId[]): Stake[] {
  return docs.map((doc) => ({
    doc,
    name: view.docs.get(doc)?.name ?? "",
    sections: sectionCount(view, doc),
    written: members(view, doc).some((q) => written(view, q)),
    emptied: true,
    ownText: ownText(view, doc),
  }));
}
export function stakeNote(s: Stake, withEmptied = true): string {
  let note = `${s.sections} ${s.sections === 1 ? "section" : "sections"}`;
  if (s.written) note += " · written";
  if (withEmptied && s.emptied) note += (s.ownText ? " · own text" : "") + " · document deleted";
  return note;
}

/** The section markers and answers of questions, and the documents left empty: on no stack (DEL-014, DEL-033). */
export function endQuestions(view: CanvasView, questions: readonly NodeId[]): { changes: Change[]; emptied: DocId[]; docs: number } {
  const changes: Change[] = [];
  const touched = new Map<DocId, number>();
  for (const q of questions) {
    const m = view.sectionOf(q);
    if (m && "doc" in m.owner) {
      changes.push(offStack(remove(m.id)));
      touched.set(m.owner.doc, (touched.get(m.owner.doc) ?? 0) + 1);
    }
    // A legacy second marker (OM-040) goes too.
    for (const d of view.docs.keys()) for (const b of view.blocksOf(d)) if (b.kind === "h1" && b.nodeId === q && b.id !== m?.id) changes.push(offStack(remove(b.id)));
    for (const b of view.answerOf(q)) changes.push(offStack(remove(b.id)));
  }
  const emptied = [...touched].filter(([d, n]) => sectionCount(view, d) <= n).map(([d]) => d);
  return { changes: [...changes, ...deleteDocs(view, emptied)], emptied, docs: touched.size };
}

/** ARROW-022, DEL-062: every arrow touching the nodes, once. */
export function edgesTouching(view: CanvasView, nodes: readonly NodeId[]): EdgeId[] {
  const out = new Set<EdgeId>();
  for (const n of nodes) for (const e of view.edgesAt(n)) out.add(e.id);
  return [...out];
}

// ---- arrows ----

export const EDGE_DEFAULTS = {
  direction: "single",
  headEnd: "b",
  routing: "curved",
  bend: null,
  style: { color: "#9A7B4F", thickness: 2, dash: "solid" },
} as const satisfies Partial<ItemFields<"edge">>;

/** OM-016: an arrow already joins this anchor pair, in either orientation. */
export function pairTaken(view: CanvasView, a: NodeId, aAnchor: Anchor, b: NodeId, bAnchor: Anchor, except?: EdgeId): boolean {
  for (const e of view.edges.values()) {
    if (e.id === except) continue;
    if ((e.a === a && e.aAnchor === aAnchor && e.b === b && e.bAnchor === bAnchor) || (e.a === b && e.aAnchor === bAnchor && e.b === a && e.bAnchor === aAnchor)) return true;
  }
  return false;
}

/** ARROW-020: split an arrow through a new shape of `kind`. */
export function insertShape(view: CanvasView, prefs: Preferences, edge: Edge, kind: ShapeKind): { changes: Change[]; shape: NodeId } {
  const A = view.nodes.get(edge.a)!;
  const B = view.nodes.get(edge.b)!;
  const g = edgeGeometry(edge, boxOf(A), boxOf(B));
  const size = { w: Math.round(0.8 * FACTORY_SIZE[kind].w), h: Math.round(0.8 * FACTORY_SIZE[kind].h) };
  const box = { x: Math.round(g.mid.x - size.w / 2), y: Math.round(g.mid.y - size.h / 2), ...size };
  const node = create("node", { text: "", ...box, type: "shape", z: view.slot({ of: "stack" }, "last"), style: shapeStyle(prefs, kind) });
  const look = { routing: edge.routing, bend: null, style: edge.style };
  const heads = { direction: edge.direction, headEnd: edge.headEnd };
  const first = create("edge", { a: edge.a, aAnchor: edge.aAnchor, b: node.id, bAnchor: nearestAnchor(box, g.a), ...heads, ...look });
  const second = create("edge", { a: node.id, aAnchor: nearestAnchor(box, g.b), b: edge.b, bAnchor: edge.bAnchor, ...heads, ...look });
  return { changes: [node, first, second, remove(edge.id)], shape: node.id };
}

/** Clamp a size to OM-037. */
export const floorSize = (w: number, h: number) => ({ w: Math.max(MIN_W, w), h: Math.max(MIN_H, h) });

/** CLIP-011: nearest-side anchors by the center offset. */
export function sideAnchors(a: Rect, b: Rect): { aAnchor: Anchor; bAnchor: Anchor } {
  const ca = center(a);
  const cb = center(b);
  return { aAnchor: nearestAnchor(a, cb), bAnchor: nearestAnchor(b, ca) };
}
export { anchorPoint };
