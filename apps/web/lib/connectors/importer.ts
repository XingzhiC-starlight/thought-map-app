import {
  create,
  createAt,
  derivedId,
  keysBetween,
  remove,
  set,
  type Block,
  type BlockId,
  type CanvasId,
  type CanvasView,
  type Change,
  type ItemFields,
  type Mark,
  type NodeId,
  type Origin,
  type PaletteFill,
  type PositionKey,
  type Rect,
} from "@/lib/model";
import type { CardFeed, FeedBlock, FeedCard, FeedPlace } from "./feed";

// NEW-77: a card feed becomes questions. One way only: a card's title is its question's text and its
// body the question's canonical answer (OM-022). The map's own edits win: once the text or answer of
// an imported question differs from what the last import wrote, later imports leave it alone. Nothing
// is ever deleted: a card that leaves the feed leaves its question standing, and a question deleted on
// the map is not made again (the seen ledger here, and save_items's "id taken" on every other device).
// NEW-78: a question's fill tells which list its card is in. The import gives it when it makes the
// question and again whenever the card moves to another list; a recolor on the map stands until then.

/** NEW-78: each list's question fill (OM-005's yellow, lilac and sage). */
export const PLACE_FILLS: Readonly<Record<FeedPlace, PaletteFill>> = {
  current: "#F7D774",
  backlog: "#EBE3F0",
  archive: "#DDEFE7",
};

export interface ImportTarget {
  readonly canvas: CanvasId;
  view(): CanvasView;
  /** Lands the changes on no undo stack (an import is not the user's step). False, applying nothing, while an edit holds one. */
  act(changes: readonly Change[]): boolean;
  /** A new question's fields from the map's question setup, sized to `text`, before placement. */
  question(text: string, z: PositionKey): ItemFields<"node">;
  /** Where new questions go: the visible part of the map, in canvas units. */
  area(): Rect;
}

/** The refs already imported into one canvas from one source, kept per browser. */
export interface Ledger {
  has(ref: string): boolean;
  add(refs: readonly string[]): void;
}

export interface ImportResult {
  readonly created: readonly NodeId[];
  readonly updated: number;
  /** Imported questions the map has edited since, which this import left alone. */
  readonly diverged: number;
  /** Questions held by an edit in progress; the next run tries them again. */
  readonly busy: number;
}

/** The fingerprint of a question's text and answer, as the import compares them (cyrb53; change detection only). */
export function fingerprint(text: string, blocks: readonly (FeedBlock | Block)[]): string {
  const norm = blocks.map((b) => [b.kind, b.kind === "li" ? b.list : "", b.kind === "li" ? b.depth : 0, b.text, b.marks.map((m: Mark) => [m.start, m.end, m.kind])]);
  return cyrb53(JSON.stringify([text, norm]));
}

function cyrb53(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const answerFields = (node: NodeId, b: FeedBlock, pos: PositionKey): ItemFields<"block"> =>
  b.kind === "li"
    ? { text: b.text, marks: b.marks, kind: "li", list: b.list, depth: b.depth, owner: { answerOf: node }, pos }
    : { text: b.text, marks: b.marks, kind: "p", owner: { answerOf: node }, pos };

/** The question an imported card names in a canvas: the same id in every tab and on every device. */
export const questionIdOf = (canvas: CanvasId, source: string, ref: string) => derivedId("node", canvas, source, ref);

/** Imports `feed` into the target: creates the new cards' questions, updates the unedited ones. */
export async function runImport(target: ImportTarget, feed: CardFeed, seen: Ledger): Promise<ImportResult> {
  const source = feed.source.id;
  const ids = await Promise.all(feed.cards.map((c) => questionIdOf(target.canvas, source, c.ref)));
  const before = target.view();
  const fresh = feed.cards.flatMap((c, i) => (!before.nodes.has(ids[i]) && !seen.has(c.ref) ? [i] : []));
  // The first answer's blocks get derived ids too, so a create refused as "id taken" leaves no stray answer.
  const blockIds = new Map<number, BlockId[]>();
  for (const i of fresh) blockIds.set(i, await Promise.all(feed.cards[i].blocks.map((_, k) => derivedId("block", ids[i], "answer", String(k)))));

  const view = target.view();
  const known: string[] = [];
  const creates: { card: FeedCard; id: NodeId; blocks: BlockId[] }[] = [];
  const updates: Change[][] = [];
  let diverged = 0;
  feed.cards.forEach((card, i) => {
    const id = ids[i];
    const node = view.nodes.get(id);
    if (!node) {
      const blocks = blockIds.get(i);
      if (blocks && !seen.has(card.ref)) creates.push({ card, id, blocks });
      return;
    }
    known.push(card.ref);
    const origin = node.origin;
    if (node.type !== "question" || !origin || origin.source !== source || origin.ref !== card.ref) return;
    const changes: Change[] = [];
    let next: Origin = origin;
    if (origin.rev !== card.rev) {
      if (fingerprint(node.text, view.answerOf(id)) !== origin.applied) diverged++;
      else {
        if (node.text !== card.title) changes.push(set(id, "text", { text: card.title }));
        for (const b of view.answerOf(id)) changes.push(remove(b.id));
        const keys = keysBetween(null, null, card.blocks.length);
        card.blocks.forEach((b, k) => changes.push(create("block", answerFields(id, b, keys[k]))));
        next = { ...next, rev: card.rev, applied: fingerprint(card.title, card.blocks) };
      }
    }
    // The color follows the card's list even once the map has edited the text: it is not an edit (NEW-77 (4)).
    if (card.place && card.place !== origin.place) {
      changes.push(set(id, "style", { style: { ...node.style, fill: PLACE_FILLS[card.place] } }));
      next = { ...next, place: card.place };
    }
    if (next === origin) return;
    changes.push(set(id, "origin", { origin: next }));
    updates.push(changes);
  });

  let busy = 0;
  for (const changes of updates) if (!target.act(changes)) busy++;

  const created: NodeId[] = [];
  if (creates.length > 0) {
    const zs = view.slots({ of: "stack" }, "last", creates.length);
    const taken = obstacles(view);
    const changes: Change[] = [];
    creates.forEach(({ card, id, blocks }, n) => {
      const made = target.question(card.title, zs[n]);
      const fields = card.place ? { ...made, style: { ...made.style, fill: PLACE_FILLS[card.place] } } : made;
      const at = freeSpot(target.area(), fields.w, fields.h, taken);
      taken.push({ x: at.x, y: at.y, w: fields.w, h: fields.h });
      const origin: Origin = { source, ref: card.ref, rev: card.rev, applied: fingerprint(card.title, card.blocks), place: card.place ?? "", grouped: false };
      changes.push(createAt("node", id, { ...fields, x: at.x, y: at.y, origin }));
      const keys = keysBetween(null, null, card.blocks.length);
      card.blocks.forEach((b, k) => changes.push(createAt("block", blocks[k], answerFields(id, b, keys[k]))));
      created.push(id);
    });
    target.act(changes);
  }
  seen.add([...known, ...creates.map((c) => c.card.ref)]);
  return { created, updated: updates.length - busy, diverged, busy };
}

const GAP = 24;

/** Every node box and document frame on the map, which new questions keep clear of. */
function obstacles(view: CanvasView): Rect[] {
  const boxes: Rect[] = [...view.nodes.values()].map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
  for (const d of view.docs.values()) if (d.frame.w > 0 && d.frame.h > 0) boxes.push(d.frame);
  return boxes;
}

/** EDIT-041's clearance: the first spot, row by row from the area's top left, at least GAP clear of every obstacle. */
export function freeSpot(area: Rect, w: number, h: number, taken: readonly Rect[]): { x: number; y: number } {
  const x0 = Math.round(area.x);
  const y0 = Math.round(area.y);
  const columns = Math.max(1, Math.floor((area.w + GAP) / (w + GAP)));
  const clear = (x: number, y: number) => taken.every((b) => x + w + GAP <= b.x || b.x + b.w + GAP <= x || y + h + GAP <= b.y || b.y + b.h + GAP <= y);
  for (let y = y0; y < y0 + 40000; y += 16) {
    for (let c = 0; c < columns; c++) {
      const x = x0 + c * (w + GAP);
      if (clear(x, y)) return { x, y };
    }
  }
  return { x: x0, y: y0 };
}
