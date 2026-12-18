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
  type CreateChange,
  type ItemFields,
  type Mark,
  type NodeId,
  type Origin,
  type PaletteFill,
  type PositionKey,
} from "@/lib/model";
import type { CardFeed, FeedBlock, FeedCard, FeedPlace } from "./feed";

// NEW-77: a card feed becomes questions. One way only: a card's title is its question's text and its
// body the question's canonical answer (OM-022). The map's own edits win: once the text or answer of
// an imported question differs from what the last import wrote, later imports leave it alone. Nothing
// is ever deleted: a card that leaves the feed leaves its question standing, and a question deleted on
// the map is not made again (the seen ledger here, and save_items's "id taken" on every other device).
// NEW-78: a question's fill tells which list its card is in. The import gives it when it makes the
// question and again whenever the card moves to another list; a recolor on the map stands until then.
// NEW-81: a card in Archive puts its question in the archive group, once per stay; the map's later
// choices stand, and a question in a user's own document keeps it.
// NEW-85: the other way, a question the map puts in its archive sends its card to Archive (cardsToArchive).

/** NEW-78: each list's question fill (OM-005's yellow, lilac and sage). */
export const PLACE_FILLS: Readonly<Record<FeedPlace, PaletteFill>> = {
  current: "#F7D774",
  backlog: "#EBE3F0",
  archive: "#DDEFE7",
};

type Arrival = NodeId | CreateChange<"node">;
/** NEW-81: where the import wants questions to stand. */
export interface Placement {
  readonly file: readonly Arrival[];
  readonly free: readonly Arrival[];
}

export interface ImportTarget {
  readonly canvas: CanvasId;
  view(): CanvasView;
  /** Lands the changes on no undo stack (an import is not the user's step). False, applying nothing, while an edit holds one. */
  act(changes: readonly Change[]): boolean;
  /** A new question's fields from the map's question setup, sized to `text`, before placement. */
  question(text: string, z: PositionKey): ItemFields<"node">;
  /**
   * NEW-77 (3), FRAME-064: the map's placement of `moves` against `view`, saving nothing. A question
   * in a user's document stays in it; every create comes back once, placed.
   */
  place(view: CanvasView, moves: Placement): readonly Change[];
}

/** The refs already imported into one canvas from one source, kept per browser. */
export interface Ledger {
  has(ref: string): boolean;
  add(refs: readonly string[]): void;
}

export interface ImportResult {
  readonly created: readonly NodeId[];
  /** NEW-81: questions already on the map that this run moved into or out of the archive group. */
  readonly moved: readonly NodeId[];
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
  const updated = updates.length - busy;

  // FRAME-064: keyed on `grouped`, not on a change of list, so a refused act leaves the flag as it
  // was and the next run tries the same move again.
  const now = target.view();
  const file: Arrival[] = [];
  const free: Arrival[] = [];
  const flips: Change[] = [];
  const answers: Change[] = [];
  feed.cards.forEach((card, i) => {
    const node = now.nodes.get(ids[i]);
    const origin = node?.origin;
    if (!node || node.type !== "question" || !origin || origin.source !== source || origin.ref !== card.ref || !card.place) return;
    const archived = card.place === "archive";
    if (archived === origin.grouped) return;
    (archived ? file : free).push(node.id);
    flips.push(set(node.id, "origin", { origin: { ...origin, grouped: archived } }));
  });
  const zs = view.slots({ of: "stack" }, "last", creates.length);
  creates.forEach(({ card, id, blocks }, n) => {
    const made = target.question(card.title, zs[n]);
    const fields = card.place ? { ...made, style: { ...made.style, fill: PLACE_FILLS[card.place] } } : made;
    const archived = card.place === "archive";
    const origin: Origin = { source, ref: card.ref, rev: card.rev, applied: fingerprint(card.title, card.blocks), place: card.place ?? "", grouped: archived };
    (archived ? file : free).push(createAt("node", id, { ...fields, origin }));
    const keys = keysBetween(null, null, card.blocks.length);
    card.blocks.forEach((b, k) => answers.push(createAt("block", blocks[k], answerFields(id, b, keys[k]))));
  });

  let landed = true;
  let moved: NodeId[] = [];
  if (file.length + free.length > 0) {
    const placed = target.place(now, { file, free });
    landed = target.act([...placed, ...flips, ...answers]);
    if (landed) moved = [...file, ...free].filter((a): a is NodeId => typeof a === "string" && placed.some((c) => c.op === "set" && c.group === "box" && c.id === a));
    else busy += flips.length + creates.length;
  }
  seen.add([...known, ...(landed ? creates.map((c) => c.card.ref) : [])]);
  return { created: landed ? creates.map((c) => c.id) : [], moved, updated, diverged, busy };
}

/**
 * NEW-85: the cards to move into Archive at their source: those of the imported questions in the map's
 * archive (`archived`) whose cards are in Current or Backlog. Read from the map and the feed each time,
 * so it asks again until the feed shows the card in Archive. A question the import grouped is left
 * out: its card has left Archive in Ideator, and the import is taking the question out (NEW-81 (4)).
 */
export function cardsToArchive(view: CanvasView, feed: CardFeed, archived: (id: NodeId) => boolean): string[] {
  const places = new Map(feed.cards.map((c) => [c.ref, c.place]));
  const refs: string[] = [];
  for (const node of view.nodes.values()) {
    const origin = node.origin;
    if (node.type !== "question" || !origin || origin.source !== feed.source.id || origin.grouped || !archived(node.id)) continue;
    const place = places.get(origin.ref);
    if (place === "current" || place === "backlog") refs.push(origin.ref);
  }
  return refs;
}
