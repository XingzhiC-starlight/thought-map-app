import {
  create,
  remove,
  sectionMarker,
  set,
  type Block,
  type BlockForm,
  type BlockId,
  type CanvasView,
  type Change,
  type DocId,
  type ItemFields,
  type Mark,
  type NodeId,
  type OrderedList,
} from "@/lib/model";
import type { Preferences } from "@/lib/world";
import { boxOf, unionBox, type Point } from "../geometry";
import { grownFrame, members, questionFields } from "../ops";

// The page's rows and every structural edit on them (DOC-060 to DOC-068, EDIT-003 to EDIT-075),
// as pure functions over the view. The page component turns the DOM into calls on these.

export type MarkKind = Mark["kind"];
export type Header = { readonly kind: "header"; readonly id: BlockId; readonly node: NodeId; readonly ordinal: number; readonly text: string };
export type Body = {
  readonly kind: "body";
  readonly id: BlockId;
  readonly block: Block;
  readonly text: string;
  readonly marks: readonly Mark[];
  /** DOC-053: a document-local block above the first section. */
  readonly free: boolean;
  /** The question whose answer holds it; null for the document's own blocks. */
  readonly section: NodeId | null;
  readonly list: OrderedList;
};
export type Row = Header | Body;

/** DOC-060: the document's own blocks, each marker followed by its question's answer. */
export function pageRows(view: CanvasView, doc: DocId): Row[] {
  const rows: Row[] = [];
  let ordinal = 0;
  let seen = false;
  for (const b of view.blocksOf(doc)) {
    if (b.kind === "h1") {
      const node = view.nodes.get(b.nodeId);
      if (!node) continue;
      seen = true;
      rows.push({ kind: "header", id: b.id, node: b.nodeId, ordinal: ++ordinal, text: node.text });
      for (const a of view.answerOf(b.nodeId)) rows.push(bodyRow(a, false, b.nodeId, { of: "answer", node: b.nodeId }));
    } else rows.push(bodyRow(b, !seen, null, { of: "doc", doc }));
  }
  return rows;
}
const bodyRow = (b: Block, free: boolean, section: NodeId | null, list: OrderedList): Body => ({ kind: "body", id: b.id, block: b, text: b.text, marks: b.marks, free, section, list });

export const formOf = (b: Block): BlockForm => (b.kind === "li" ? { kind: "li", list: b.list, depth: b.depth } : b.kind === "h1" ? { kind: "h1", nodeId: b.nodeId } : { kind: "p" });
const sameOwner = (a: Body, b: Body) => a.section === b.section && (a.section !== null || a.list.of === b.list.of);

// ---- list markers (DOC-064) ----

const BULLETS = ["•", "◦", "▪", "–"];
function alpha(n: number): string {
  let s = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s;
  return s;
}
function roman(n: number): string {
  const table: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let s = "";
  let k = n;
  for (const [v, r] of table)
    while (k >= v) {
      s += r;
      k -= v;
    }
  return s;
}
export function listNumber(rows: readonly Row[], i: number): number {
  const r = rows[i] as Body;
  if (r.block.kind !== "li") return 0;
  const { depth, list } = r.block;
  let n = 1;
  for (let j = i - 1; j >= 0; j--) {
    const p = rows[j];
    if (p.kind !== "body" || !sameOwner(p, r) || p.block.kind !== "li") break;
    if (p.block.depth < depth) break;
    if (p.block.depth === depth) {
      if (p.block.list !== list) break;
      n++;
    }
  }
  return n;
}
/** DOC-064: the marker of a run's `n`th item at `depth` (a bullet ignores `n`). The note view uses it too (NEW-76). */
export function listMark(list: "ul" | "ol", depth: 0 | 1 | 2 | 3, n: number): string {
  if (list === "ul") return BULLETS[depth];
  return [`${n}.`, `${alpha(n)}.`, `${roman(n)}.`, `${n})`][depth];
}
export function listMarker(rows: readonly Row[], i: number): string {
  const r = rows[i] as Body;
  if (r.block.kind !== "li") return "";
  return listMark(r.block.list, r.block.depth, r.block.list === "ul" ? 0 : listNumber(rows, i));
}

// ---- marks (OM-044) ----

export function normalizeMarks(marks: readonly Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const kind of ["bold", "highlight"] as const) {
    const rs = marks.filter((m) => m.kind === kind && m.end > m.start).sort((a, b) => a.start - b.start);
    for (const m of rs) {
      const last = out.length && out[out.length - 1].kind === kind ? out[out.length - 1] : null;
      if (last && m.start <= last.end) out[out.length - 1] = { ...last, end: Math.max(last.end, m.end) };
      else out.push({ start: m.start, end: m.end, kind });
    }
  }
  return out.sort((a, b) => a.start - b.start || (a.kind < b.kind ? -1 : 1));
}
export function sliceMarks(marks: readonly Mark[], start: number, end: number): Mark[] {
  return marks.flatMap((m) => {
    const s = Math.max(m.start, start);
    const e = Math.min(m.end, end);
    return e > s ? [{ start: s - start, end: e - start, kind: m.kind }] : [];
  });
}
export const shiftMarks = (marks: readonly Mark[], d: number): Mark[] => marks.map((m) => ({ ...m, start: m.start + d, end: m.end + d }));
export function joinRuns(a: { text: string; marks: readonly Mark[] }, b: { text: string; marks: readonly Mark[] }) {
  return { text: a.text + b.text, marks: normalizeMarks([...a.marks, ...shiftMarks(b.marks, a.text.length)]) };
}
export function covers(marks: readonly Mark[], start: number, end: number, kind: MarkKind): boolean {
  if (end <= start) return false;
  let at = start;
  for (const m of normalizeMarks(marks)) {
    if (m.kind !== kind || m.end <= at) continue;
    if (m.start > at) return false;
    at = m.end;
    if (at >= end) return true;
  }
  return at >= end;
}
export function applyMark(marks: readonly Mark[], start: number, end: number, kind: MarkKind, on: boolean): Mark[] {
  if (end <= start) return [...marks];
  if (on) return normalizeMarks([...marks, { start, end, kind }]);
  return normalizeMarks(
    marks.flatMap((m) => {
      if (m.kind !== kind || m.end <= start || m.start >= end) return [m];
      const out: Mark[] = [];
      if (m.start < start) out.push({ ...m, end: start });
      if (m.end > end) out.push({ ...m, start: end });
      return out;
    }),
  );
}
/** EDIT-068: a typed run takes the marks of the character before it; the armed toggles override. */
export function marksAfterTyping(oldText: string, oldMarks: readonly Mark[], newText: string, armed: { bold?: boolean; highlight?: boolean } | null): Mark[] {
  let p = 0;
  while (p < oldText.length && p < newText.length && oldText[p] === newText[p]) p++;
  let s = 0;
  while (s < oldText.length - p && s < newText.length - p && oldText[oldText.length - 1 - s] === newText[newText.length - 1 - s]) s++;
  const removedEnd = oldText.length - s;
  const inserted = newText.length - s - p;
  const kept = [...sliceMarks(oldMarks, 0, p), ...shiftMarks(sliceMarks(oldMarks, removedEnd, oldText.length), p + inserted)];
  // Marks spanning the cut rejoin across it.
  let out = normalizeMarks([...kept, ...oldMarks.filter((m) => m.start < p && m.end > removedEnd).map((m) => ({ ...m, start: p, end: p }))]);
  if (inserted > 0) {
    for (const kind of ["bold", "highlight"] as const) {
      const before = p > 0 && covers(oldMarks, p - 1, p, kind);
      const want = armed && armed[kind] !== undefined ? armed[kind]! : before;
      out = applyMark(out, p, p + inserted, kind, want);
    }
  }
  return out;
}
/** EDIT-069: `**run**` typed in a body block. */
export function typedBold(text: string, marks: readonly Mark[], caret: number): { text: string; marks: Mark[]; caret: number } | null {
  if (caret < 4 || text.slice(caret - 2, caret) !== "**") return null;
  const open = text.lastIndexOf("**", caret - 3);
  if (open < 0) return null;
  const inner = text.slice(open + 2, caret - 2);
  if (inner.length === 0 || /^\s|\s$/.test(inner) || inner.includes("**")) return null;
  const t = text.slice(0, open) + inner + text.slice(caret);
  const ms = marksAfterTyping(text, marks, t, null);
  return { text: t, marks: applyMark(ms, open, open + inner.length, "bold", true), caret: caret - 4 };
}

// ---- edits ----

export interface Caret {
  readonly block: BlockId;
  readonly offset: number;
}
export interface Edit {
  readonly changes: Change[];
  readonly caret?: Caret | null;
  readonly minted?: NodeId;
  readonly toast?: string;
  readonly badge?: BlockId;
}
export interface Ctx {
  readonly view: CanvasView;
  readonly doc: DocId;
  readonly prefs: Preferences;
  readonly rows: readonly Row[];
  /** The viewport's center in canvas units, for a mint with no members on the map (EDIT-041). */
  readonly center: Point;
}

const blockFields = (text: string, marks: readonly Mark[], form: BlockForm, owner: Block["owner"], pos: Block["pos"]) =>
  ({ text, marks: [...marks], ...form, owner, pos }) as ItemFields<"block">;
const ownerOf = (r: Body): Block["owner"] => r.block.owner;
const P: BlockForm = { kind: "p" };

/** EDIT-012, EDIT-013. */
export function enterInHeader(c: Ctx, i: number, atStart: boolean): Edit {
  const h = c.rows[i] as Header;
  if (atStart && h.text !== "") {
    const prev = [...c.rows.slice(0, i)].reverse().find((r): r is Header => r.kind === "header");
    if (prev) {
      const pos = c.view.slot({ of: "answer", node: prev.node }, "last");
      return { changes: [create("block", blockFields("", [], P, { answerOf: prev.node }, pos))], caret: undefined };
    }
    const pos = c.view.slot({ of: "doc", doc: c.doc }, { before: h.id });
    return { changes: [create("block", blockFields("", [], P, { doc: c.doc }, pos))], caret: undefined };
  }
  const pos = c.view.slot({ of: "answer", node: h.node }, "first");
  const b = create("block", blockFields("", [], P, { answerOf: h.node }, pos));
  return { changes: [b], caret: { block: b.id as BlockId, offset: 0 } };
}

/** EDIT-016 to EDIT-018. */
export function enterInBody(c: Ctx, i: number, start: number, end: number): Edit {
  const r = c.rows[i] as Body;
  const form = formOf(r.block);
  if (r.block.kind === "li" && r.text === "") {
    const next: BlockForm = r.block.depth > 0 ? { kind: "li", list: r.block.list, depth: (r.block.depth - 1) as 0 | 1 | 2 } : P;
    return { changes: [set(r.id, "form", next)], caret: { block: r.id, offset: 0 } };
  }
  if (start === 0 && end === 0 && r.text !== "") {
    const pos = c.view.slot(r.list, { before: r.id });
    return { changes: [create("block", blockFields("", [], form, ownerOf(r), pos))], caret: { block: r.id, offset: 0 } };
  }
  const before = { text: r.text.slice(0, start), marks: sliceMarks(r.marks, 0, start) };
  const after = { text: r.text.slice(end), marks: sliceMarks(r.marks, end, r.text.length) };
  const pos = c.view.slot(r.list, { after: r.id });
  const b = create("block", blockFields(after.text, after.marks, form, ownerOf(r), pos));
  return { changes: [set(r.id, "text", before), b], caret: { block: b.id as BlockId, offset: 0 } };
}

/** EDIT-020, EDIT-055. */
export function indent(c: Ctx, indices: readonly number[], dir: 1 | -1): Edit | null {
  const changes: Change[] = [];
  for (const i of indices) {
    const r = c.rows[i];
    if (r.kind !== "body" || r.block.kind !== "li") continue;
    const d = r.block.depth + dir;
    if (d < 0 || d > 3) continue;
    changes.push(set(r.id, "form", { kind: "li", list: r.block.list, depth: d as 0 | 1 | 2 | 3 }));
  }
  return changes.length ? { changes } : null;
}

/** EDIT-021, EDIT-022. Null: the key is a no-op. */
export function backspaceAtStart(c: Ctx, i: number): Edit | null {
  const r = c.rows[i] as Body;
  if (r.block.kind === "li") return { changes: [set(r.id, "form", P)], caret: { block: r.id, offset: 0 } };
  if (r.text !== "") return null;
  if (r.section === null) {
    const locals = c.rows.filter((x) => x.kind === "body" && x.section === null);
    if (locals.length <= 1) return null;
  }
  const prev = c.rows[i - 1];
  return { changes: [remove(r.id)], caret: prev && prev.kind === "body" ? { block: prev.id, offset: prev.text.length } : null };
}

/** EDIT-008: the markdown prefixes on a paragraph. */
export function markdownTrigger(c: Ctx, i: number, text: string): Edit | null {
  const r = c.rows[i] as Body;
  if (r.block.kind !== "p") return null;
  if (text.startsWith("- ")) return { changes: [set(r.id, "text", { text: text.slice(2), marks: shiftMarks(sliceMarks(r.marks, 2, text.length), 0) }), set(r.id, "form", { kind: "li", list: "ul", depth: 0 })], caret: { block: r.id, offset: 0 } };
  if (text.startsWith("1. ")) return { changes: [set(r.id, "text", { text: text.slice(3), marks: sliceMarks(r.marks, 3, text.length) }), set(r.id, "form", { kind: "li", list: "ol", depth: 0 })], caret: { block: r.id, offset: 0 } };
  if (text.startsWith("# ")) return mintFromParagraph(c, i, text.slice(2));
  return null;
}

/** EDIT-041: a slot beside the document's members, at least 24 clear of every node. */
export function mintSpot(view: CanvasView, doc: DocId, W: number, H: number, center: Point): { x: number; y: number } {
  const boxes = members(view, doc).flatMap((id) => {
    const n = view.nodes.get(id);
    return n ? [boxOf(n)] : [];
  });
  const box = unionBox(boxes);
  if (!box) return { x: Math.round(center.x - W / 2), y: Math.round(center.y - H / 2) };
  const all = [...view.nodes.values()].map(boxOf);
  const clear = (x: number, y: number) => all.every((b) => x + W + 24 <= b.x || b.x + b.w + 24 <= x || y + H + 24 <= b.y || b.y + b.h + 24 <= y);
  const right = box.x + box.w;
  const bottom = box.y + box.h;
  const slots: [number, number][] = [];
  for (let k = 0; k <= 8; k++) slots.push([right + 32, box.y + k * (H + 16)]);
  for (let k = 0; k <= 8; k++) slots.push([box.x + k * (W + 16), bottom + 32]);
  for (let k = 0; k <= 8; k++) slots.push([box.x - 32 - W, box.y + k * (H + 16)]);
  for (let k = 0; k <= 8; k++) slots.push([box.x + k * (W + 16), box.y - 32 - H]);
  for (const [x, y] of slots) if (clear(x, y)) return { x: Math.round(x), y: Math.round(y) };
  return { x: Math.round(right + 280), y: Math.round(box.y) };
}

/** EDIT-040, EDIT-041: the node, its marker (new, or `convert` turned into one) and the answer it takes. */
function mint(c: Ctx, text: string, markerAfter: BlockId, takes: readonly Body[], convert?: Body): Edit {
  const z = c.view.slot({ of: "stack" }, "last");
  const fields = questionFields(c.prefs, { x: 0, y: 0 }, z, text);
  const spot = mintSpot(c.view, c.doc, fields.w, fields.h, c.center);
  const node = create("node", { ...fields, x: spot.x, y: spot.y });
  const id = node.id as NodeId;
  const pos = c.view.slot({ of: "doc", doc: c.doc }, { after: markerAfter });
  const changes: Change[] = [node];
  let marker: BlockId;
  if (convert) {
    marker = convert.id;
    changes.push(set(convert.id, "text", { text: "", marks: [] }), set(convert.id, "form", { kind: "h1", nodeId: id }), set(convert.id, "place", { owner: { doc: c.doc }, pos }));
  } else {
    const m = sectionMarker(id, c.doc, pos);
    marker = m.id as BlockId;
    changes.push(m);
  }
  for (const t of takes) changes.push(set(t.id, "place", { owner: { answerOf: id }, pos: t.block.pos }));
  const d = c.view.docs.get(c.doc);
  if (d) changes.push(set(c.doc, "frame", { frame: grownFrame(d.frame, [{ x: spot.x, y: spot.y, w: fields.w, h: fields.h }]) }));
  return { changes, minted: id, caret: { block: marker, offset: text.length }, badge: marker };
}

const headerBefore = (rows: readonly Row[], i: number) => [...rows.slice(0, i)].reverse().find((r): r is Header => r.kind === "header");
const localRunAfter = (rows: readonly Row[], i: number): Body[] => {
  const out: Body[] = [];
  for (let j = i + 1; j < rows.length; j++) {
    const r = rows[j];
    if (r.kind !== "body" || r.section !== null) break;
    out.push(r);
  }
  return out;
};

/** EDIT-009, EDIT-010, EDIT-045. */
function mintFromParagraph(c: Ctx, i: number, text: string): Edit {
  const r = c.rows[i] as Body;
  if (r.section !== null) {
    const h = headerBefore(c.rows, i)!;
    const tail = c.rows.slice(i + 1).filter((x): x is Body => x.kind === "body" && x.section === r.section);
    return mint(c, text, h.id, tail, r);
  }
  // A local paragraph turns into the marker where it stands.
  const prev = c.rows[i - 1];
  const edit = mint(c, text, prev ? prev.id : r.id, localRunAfter(c.rows, i), r);
  // In place: keep the paragraph's own position among the document's blocks.
  return { ...edit, changes: edit.changes.map((ch) => (ch.op === "set" && ch.id === r.id && ch.group === "place" ? set(r.id, "place", { owner: { doc: c.doc }, pos: r.block.pos }) : ch)) };
}

/** EDIT-003, EDIT-004: the insert menu below row i. */
export function insertBelow(c: Ctx, i: number, what: "p" | "ul" | "ol" | "question"): Edit {
  const r = c.rows[i];
  if (what === "question") {
    if (r.kind === "header") return mint(c, "", r.id, c.rows.slice(i + 1).filter((x): x is Body => x.kind === "body" && x.section === r.node));
    if (r.section !== null) {
      const h = headerBefore(c.rows, i)!;
      return mint(c, "", h.id, c.rows.slice(i + 1).filter((x): x is Body => x.kind === "body" && x.section === r.section));
    }
    return mint(c, "", r.id, localRunAfter(c.rows, i));
  }
  const form: BlockForm = what === "p" ? P : { kind: "li", list: what, depth: 0 };
  let owner: Block["owner"];
  let pos: Block["pos"];
  if (r.kind === "header") {
    owner = { answerOf: r.node };
    pos = c.view.slot({ of: "answer", node: r.node }, "first");
  } else if (r.section !== null || r.free) {
    owner = r.block.owner;
    pos = c.view.slot(r.list, { after: r.id });
  } else {
    const h = headerBefore(c.rows, i)!;
    owner = { answerOf: h.node };
    pos = c.view.slot({ of: "answer", node: h.node }, "last");
  }
  const b = create("block", blockFields("", [], form, owner, pos));
  return { changes: [b], caret: { block: b.id as BlockId, offset: 0 } };
}

/** DOC-068, DOC-067: a new empty paragraph below the last row, where the page's whitespace asks for one. */
export function trailingBlock(c: Ctx): Edit {
  const last = c.rows[c.rows.length - 1];
  if (last && last.kind === "body" && last.text === "" && last.block.kind !== "h1") return { changes: [], caret: { block: last.id, offset: 0 } };
  const lastHeader = headerBefore(c.rows, c.rows.length);
  let owner: Block["owner"];
  let pos: Block["pos"];
  if (lastHeader) {
    owner = { answerOf: lastHeader.node };
    pos = c.view.slot({ of: "answer", node: lastHeader.node }, "last");
  } else {
    owner = { doc: c.doc };
    pos = c.view.slot({ of: "doc", doc: c.doc }, "last");
  }
  const b = create("block", blockFields("", [], P, owner, pos));
  return { changes: [b], caret: { block: b.id as BlockId, offset: 0 } };
}

/** DOC-052: the marker moves before `before` (or to the end). */
export function reorderSection(c: Ctx, marker: BlockId, before: BlockId | null): Edit | null {
  if (marker === before) return null;
  const pos = c.view.slot({ of: "doc", doc: c.doc }, before ? { before } : "last");
  return { changes: [set(marker, "place", { owner: { doc: c.doc }, pos })] };
}

// ---- selections (EDIT-050 to EDIT-060) ----

export interface Point2 {
  readonly row: number;
  readonly offset: number;
}
export interface Span {
  readonly start: Point2;
  readonly end: Point2;
}
const rowLen = (r: Row) => r.text.length;

/** EDIT-057: delete a text selection that spans rows. */
export function deleteSpan(c: Ctx, s: Span): Edit {
  const changes: Change[] = [];
  const first = c.rows[s.start.row];
  const last = c.rows[s.end.row];
  const keepFirst = first.kind === "body" ? { text: first.text.slice(0, s.start.offset), marks: sliceMarks(first.marks, 0, s.start.offset) } : null;
  const keepLast = last.kind === "body" ? { text: last.text.slice(s.end.offset), marks: sliceMarks(last.marks, s.end.offset, last.text.length) } : null;
  for (let i = s.start.row + 1; i < s.end.row; i++) {
    const r = c.rows[i];
    if (r.kind === "body") changes.push(remove(r.id));
  }
  const headerBetween = c.rows.slice(s.start.row + 1, s.end.row).some((r) => r.kind === "header");
  if (first.kind === "body" && last.kind === "body" && sameOwner(first, last) && !headerBetween) {
    const joined = joinRuns(keepFirst!, keepLast!);
    changes.push(set(first.id, "text", joined), remove(last.id));
    return { changes, caret: { block: first.id, offset: keepFirst!.text.length } };
  }
  if (first.kind === "body") changes.push(set(first.id, "text", keepFirst!));
  if (last.kind === "body") changes.push(set(last.id, "text", keepLast!));
  if (first.kind === "body") return { changes, caret: { block: first.id, offset: keepFirst!.text.length } };
  const firstBody = c.rows.slice(s.start.row, s.end.row + 1).find((r): r is Body => r.kind === "body");
  return { changes, caret: firstBody === last && last.kind === "body" ? { block: last.id, offset: 0 } : null };
}

/** EDIT-056. */
export function deleteRows(c: Ctx, from: number, to: number): Edit | null {
  const bodies = c.rows.slice(from, to + 1).filter((r): r is Body => r.kind === "body");
  if (bodies.length === 0) return null;
  const firstIdx = c.rows.indexOf(bodies[0]);
  const above = c.rows[firstIdx - 1];
  return { changes: bodies.map((b) => remove(b.id)), caret: above && above.kind === "body" ? { block: above.id, offset: above.text.length } : null };
}

/** The body rows a span or row range touches, with each one's selected character range. */
export function bodyRanges(rows: readonly Row[], s: Span): { row: Body; start: number; end: number }[] {
  const out: { row: Body; start: number; end: number }[] = [];
  for (let i = s.start.row; i <= s.end.row; i++) {
    const r = rows[i];
    if (r.kind !== "body") continue;
    out.push({ row: r, start: i === s.start.row ? s.start.offset : 0, end: i === s.end.row ? s.end.offset : rowLen(r) });
  }
  return out;
}
export const rowsSpan = (rows: readonly Row[], from: number, to: number): Span => ({ start: { row: from, offset: 0 }, end: { row: to, offset: rowLen(rows[to]) } });

/** EDIT-064, EDIT-067. */
export function marked(rows: readonly Row[], s: Span, kind: MarkKind): boolean {
  const rs = bodyRanges(rows, s).filter((x) => x.end > x.start);
  return rs.length > 0 && rs.every((x) => covers(x.row.marks, x.start, x.end, kind));
}
export function toggleMarks(c: Ctx, s: Span, kind: MarkKind): Edit | null {
  const on = !marked(c.rows, s, kind);
  const changes = bodyRanges(c.rows, s)
    .filter((x) => x.end > x.start)
    .map((x) => set(x.row.id, "text", { text: x.row.text, marks: applyMark(x.row.marks, x.start, x.end, kind, on) }));
  return changes.length ? { changes } : null;
}

/** EDIT-058, EDIT-063. */
export type FormName = "p" | "ul" | "ol";
export function formName(b: Block): FormName {
  return b.kind === "li" ? b.list : "p";
}
export function turnInto(c: Ctx, s: Span, to: FormName): Edit | null {
  const changes = bodyRanges(c.rows, s).map(({ row }) =>
    set(row.id, "form", to === "p" ? P : { kind: "li", list: to, depth: row.block.kind === "li" ? row.block.depth : 0 }),
  );
  return changes.length ? { changes } : null;
}

// ---- clipboard on the page (EDIT-070 to EDIT-075) ----

export interface PasteRow {
  readonly form: FormName;
  readonly depth: number;
  readonly text: string;
  readonly marks: readonly Mark[];
}
export const PAGE_TYPE = "application/x-thought-map-page";

/** EDIT-070. */
export function copySpan(rows: readonly Row[], s: Span): { json: string; html: string; plain: string } {
  const picked: { header: boolean; form: FormName; depth: number; text: string; marks: Mark[]; number: number }[] = [];
  for (let i = s.start.row; i <= s.end.row; i++) {
    const r = rows[i];
    const a = i === s.start.row ? s.start.offset : 0;
    const b = i === s.end.row ? s.end.offset : rowLen(r);
    if (r.kind === "header") picked.push({ header: true, form: "p", depth: 0, text: r.text.slice(a, b), marks: [], number: 0 });
    else picked.push({ header: false, form: formName(r.block), depth: r.block.kind === "li" ? r.block.depth : 0, text: r.text.slice(a, b), marks: sliceMarks(r.marks, a, b), number: listNumber(rows, i) });
  }
  const json = JSON.stringify({ kind: "thought-map-page", rows: picked.map((p) => ({ form: p.header ? "p" : p.form, depth: p.depth, text: p.text, marks: p.header ? [{ start: 0, end: p.text.length, kind: "bold" }] : p.marks })) });
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const runs = (text: string, marks: readonly Mark[], wrap: (seg: string, bold: boolean, hl: boolean) => string) => {
    const cuts = new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])]);
    const pts = [...cuts].filter((x) => x >= 0 && x <= text.length).sort((x, y) => x - y);
    let out = "";
    for (let k = 0; k < pts.length - 1; k++) {
      const seg = text.slice(pts[k], pts[k + 1]);
      out += wrap(seg, covers(marks, pts[k], pts[k + 1], "bold"), covers(marks, pts[k], pts[k + 1], "highlight"));
    }
    return out;
  };
  let html = "";
  const stack: ("ul" | "ol")[] = [];
  const closeTo = (d: number) => {
    while (stack.length > d) html += `</li></${stack.pop()}>`;
  };
  for (const p of picked) {
    const inner = runs(p.text, p.marks, (seg, bold, hl) => {
      let h = esc(seg);
      if (hl) h = `<mark>${h}</mark>`;
      if (bold) h = `<strong>${h}</strong>`;
      return h;
    });
    if (p.header || p.form === "p") {
      closeTo(0);
      html += p.header ? `<h1>${esc(p.text)}</h1>` : `<p>${inner}</p>`;
      continue;
    }
    const tag = p.form as "ul" | "ol";
    if (stack.length > p.depth + 1) closeTo(p.depth + 1);
    if (stack.length === p.depth + 1 && stack[p.depth] !== tag) closeTo(p.depth);
    if (stack.length === p.depth + 1) html += `</li><li>${inner}`;
    else {
      while (stack.length < p.depth + 1) {
        stack.push(tag);
        html += `<${tag}><li>`;
      }
      html += inner;
    }
  }
  closeTo(0);
  const plain = picked
    .map((p) => {
      const md = runs(p.text, p.marks, (seg, bold) => (bold && seg.trim() ? `**${seg}**` : seg));
      if (p.header) return `# ${p.text}`;
      if (p.form === "p") return md;
      return `${"  ".repeat(p.depth)}${p.form === "ul" ? "- " : `${p.number}. `}${md}`;
    })
    .join("\n");
  return { json, html, plain };
}

/** EDIT-072. */
export function parsePlain(text: string): PasteRow[] {
  const out: PasteRow[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === "") continue;
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) continue;
    const m = /^([ \t]*)/.exec(raw)!;
    const indent = m[1].replace(/\t/g, "  ").length;
    let line = raw.slice(m[1].length);
    if (line.startsWith("> ")) line = line.slice(2);
    const heading = /^#{1,6} (.*)$/.exec(line);
    const bullet = /^[-*+] (.*)$/.exec(line);
    const numbered = /^(?:\d+|[A-Za-z])[.)] (.*)$/.exec(line);
    const depth = Math.min(3, Math.floor(indent / 2));
    if (heading) {
      const r = inlineBold(heading[1]);
      out.push({ form: "p", depth: 0, text: r.text, marks: applyMark(r.marks, 0, r.text.length, "bold", true) });
    } else if (bullet) out.push({ form: "ul", depth, ...inlineBold(bullet[1]) });
    else if (numbered) out.push({ form: "ol", depth, ...inlineBold(numbered[1]) });
    else out.push({ form: "p", depth: 0, ...inlineBold(line.trim()) });
  }
  return out;
}
function inlineBold(line: string): { text: string; marks: Mark[] } {
  let text = "";
  const marks: Mark[] = [];
  const re = /(\*\*|__)(.+?)\1/g;
  let at = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    text += line.slice(at, m.index);
    marks.push({ start: text.length, end: text.length + m[2].length, kind: "bold" });
    text += m[2];
    at = m.index + m[0].length;
  }
  text += line.slice(at);
  return { text, marks: normalizeMarks(marks) };
}

/** EDIT-073: HTML by its structure. Uses the DOM parser, so it runs in the browser. */
export function parseHtml(html: string): PasteRow[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: PasteRow[] = [];
  const BLOCK = new Set(["P", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "SECTION", "ARTICLE", "HEADER", "FOOTER"]);
  type Acc = { text: string; marks: Mark[] };
  const inline = (n: Node, acc: Acc, bold: boolean, hl: boolean) => {
    if (n.nodeType === 3) {
      const t = (n.textContent ?? "").replace(/\s+/g, " ");
      if (!t) return;
      const s = acc.text.length;
      acc.text += t;
      if (bold) acc.marks.push({ start: s, end: acc.text.length, kind: "bold" });
      if (hl) acc.marks.push({ start: s, end: acc.text.length, kind: "highlight" });
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    if (el.tagName === "BR") {
      acc.text += " ";
      return;
    }
    const w = el.style?.fontWeight;
    const b = bold || el.tagName === "STRONG" || el.tagName === "B" || (w !== undefined && (w === "bold" || Number(w) >= 600));
    const h = hl || el.tagName === "MARK";
    el.childNodes.forEach((c) => inline(c, acc, b, h));
  };
  const push = (acc: Acc, form: FormName, depth: number, boldAll = false) => {
    const lead = acc.text.length - acc.text.trimStart().length;
    const text = acc.text.trim();
    if (!text) return;
    let marks = normalizeMarks(shiftMarks(sliceMarks(acc.marks, lead, lead + text.length), 0));
    if (boldAll) marks = applyMark(marks, 0, text.length, "bold", true);
    out.push({ form, depth: Math.min(3, depth), text, marks });
  };
  const walk = (n: Node, depth: number, list: "ul" | "ol" | null) => {
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName;
    if (tag === "SCRIPT" || tag === "STYLE") return;
    if (tag === "UL" || tag === "OL") {
      el.childNodes.forEach((c) => walk(c, list ? depth + 1 : depth, tag === "UL" ? "ul" : "ol"));
      return;
    }
    if (tag === "LI") {
      const acc: Acc = { text: "", marks: [] };
      const nested: Node[] = [];
      el.childNodes.forEach((c) => (c.nodeType === 1 && ((c as HTMLElement).tagName === "UL" || (c as HTMLElement).tagName === "OL") ? nested.push(c) : inline(c, acc, false, false)));
      push(acc, list ?? "ul", depth);
      nested.forEach((c) => walk(c, depth, list));
      return;
    }
    if (tag === "TR") {
      const acc: Acc = { text: "", marks: [] };
      el.querySelectorAll("td, th").forEach((cell, k) => {
        if (k) acc.text += " ";
        inline(cell, acc, false, false);
      });
      push(acc, "p", 0);
      return;
    }
    const hasBlockChild = [...el.children].some((c) => BLOCK.has(c.tagName) || c.tagName === "UL" || c.tagName === "OL" || c.tagName === "TABLE" || c.tagName === "TR" || c.tagName === "TBODY");
    if ((BLOCK.has(tag) || tag === "BODY") && !hasBlockChild) {
      const acc: Acc = { text: "", marks: [] };
      el.childNodes.forEach((c) => inline(c, acc, false, false));
      push(acc, "p", 0, /^H[1-6]$/.test(tag));
      return;
    }
    if (!hasBlockChild) {
      const acc: Acc = { text: "", marks: [] };
      inline(el, acc, false, false);
      push(acc, "p", 0);
      return;
    }
    // Mixed content: inline runs between blocks become their own paragraphs.
    let acc: Acc = { text: "", marks: [] };
    el.childNodes.forEach((c) => {
      const isBlock = c.nodeType === 1 && (BLOCK.has((c as HTMLElement).tagName) || ["UL", "OL", "TABLE", "TBODY", "TR", "LI"].includes((c as HTMLElement).tagName));
      if (isBlock) {
        push(acc, "p", 0);
        acc = { text: "", marks: [] };
        walk(c, depth, list);
      } else inline(c, acc, false, false);
    });
    push(acc, "p", 0);
  };
  walk(doc.body, 0, null);
  return out;
}

/** EDIT-071: the page's own payload first. */
export function readPagePaste(data: { page: string; html: string; plain: string }): PasteRow[] {
  if (data.page) {
    try {
      const p = JSON.parse(data.page) as { kind?: string; rows?: PasteRow[] };
      if (p.kind === "thought-map-page" && Array.isArray(p.rows) && p.rows.length) return p.rows;
    } catch {
      /* the next flavor */
    }
  }
  if (data.html && !/data-thought-map="/.test(data.html)) {
    const rows = parseHtml(data.html);
    if (rows.length) return rows;
  }
  return parsePlain(data.plain);
}

/** EDIT-074: the rows land at the caret. */
export function pasteAt(c: Ctx, at: Point2, rows: readonly PasteRow[]): Edit | null {
  if (rows.length === 0) return null;
  const r = c.rows[at.row];
  if (r.kind === "header") {
    const t = rows.map((x) => x.text).join(" ");
    return { changes: [set(r.node, "text", { text: r.text.slice(0, at.offset) + t + r.text.slice(at.offset) })], caret: { block: r.id, offset: at.offset + t.length } };
  }
  const head = { text: r.text.slice(0, at.offset), marks: sliceMarks(r.marks, 0, at.offset) };
  const tail = { text: r.text.slice(at.offset), marks: sliceMarks(r.marks, at.offset, r.text.length) };
  const base = r.block.kind === "li" ? r.block.depth : 0;
  const formFor = (p: PasteRow): BlockForm => (p.form === "p" ? P : { kind: "li", list: p.form, depth: Math.min(3, p.depth + base) as 0 | 1 | 2 | 3 });
  const changes: Change[] = [];
  if (rows.length === 1 && rows[0].form === "p") {
    const j = joinRuns(joinRuns(head, rows[0]), tail);
    return { changes: [set(r.id, "text", j)], caret: { block: r.id, offset: head.text.length + rows[0].text.length } };
  }
  const first = joinRuns(head, rows[0]);
  if (r.block.kind === "p" && r.text === "") changes.push(set(r.id, "form", formFor(rows[0])));
  const rest = rows.slice(1);
  if (rest.length === 0) {
    changes.push(set(r.id, "text", joinRuns(first, tail)));
    return { changes, caret: { block: r.id, offset: first.text.length } };
  }
  changes.push(set(r.id, "text", first));
  const keys = c.view.slots(r.list, { after: r.id }, rest.length);
  let caret: Caret | null = null;
  rest.forEach((p, k) => {
    const last = k === rest.length - 1;
    const run = last ? joinRuns(p, tail) : p;
    const b = create("block", blockFields(run.text, run.marks, formFor(p), r.block.owner, keys[k]));
    changes.push(b);
    if (last) caret = { block: b.id as BlockId, offset: p.text.length };
  });
  return { changes, caret };
}

