import { mint, type BlockId, type DocId, type EdgeId, type ItemId, type NodeId, type SlideId } from "./ids";
import { comparePositions, keyBetween, keysBetween, type PositionKey } from "./position";
import {
  PALETTE,
  type GroupOf,
  type GroupValue,
  type ItemFields,
  type ItemKind,
  type NodeStyle,
  type PaletteFill,
  type QuestionStyle,
} from "./schema";

/** An item as features read it: flat, as OM-001, OM-011, OM-017, OM-018 and OM-043 state it. */
export type ItemOf<K extends ItemKind> = { readonly id: ItemId<K> } & ItemFields<K>;

/** OM-003 to OM-008: a question as the view shows it. Assembly normalizes the style (see CanvasView). */
export type Question = ItemOf<"node"> & { readonly type: "question"; readonly style: QuestionStyle };
export type Shape = ItemOf<"node"> & { readonly type: "shape" };
/** OM-001, discriminated by `type`. Named CanvasNode so it never shadows the DOM's `Node`. */
export type CanvasNode = Question | Shape;
export type Edge = ItemOf<"edge">;
export type Doc = ItemOf<"doc">;
/** OM-018: discriminated by `kind` (h1, p, li). */
export type Block = ItemOf<"block">;
export type SectionMarker = Extract<Block, { readonly kind: "h1" }>;
export type Slide = ItemOf<"slide">;

export function isQuestion(node: CanvasNode): node is Question {
  return node.type === "question";
}

/** Set one field group of one existing item to a whole new value (ACCT-012). */
export type SetChange = {
  [K in ItemKind]: {
    [G in GroupOf<K>]: {
      readonly op: "set";
      readonly id: ItemId<K>;
      readonly group: G;
      readonly value: GroupValue<K, G>;
      readonly offStack?: true;
    };
  }[GroupOf<K>];
}[ItemKind];
/** Create an item whole (ACCT-071). The id is minted by `create`; read it from the change. */
export type CreateChange<K extends ItemKind = ItemKind> = {
  [P in K]: {
    readonly op: "create";
    readonly kind: P;
    readonly id: ItemId<P>;
    readonly fields: ItemFields<P>;
    readonly offStack?: true;
  };
}[K];
/** Delete an item. Restoring is not a Change: only undo restores (OM-035, ACCT-013, CANVAS-040). */
export interface DeleteChange {
  readonly op: "delete";
  readonly id: ItemId;
  readonly offStack?: true;
}
/** What a feature hands to `act`. Built only by the constructors below; never by the network. */
export type Change = SetChange | CreateChange | DeleteChange;
/** Undoing a deletion (CANVAS-040). Not a Change: `act` never accepts it, and nothing exports a constructor. */
export interface Restoration {
  readonly op: "restore";
  readonly id: ItemId;
}
/** Everything the session commits: a feature's changes, or an undo's write-back. */
export type Edit = Change | Restoration;

export function set<K extends ItemKind, G extends GroupOf<K>>(id: ItemId<K>, group: G, value: GroupValue<K, G>): SetChange {
  return { op: "set", id, group, value } as SetChange;
}
/** Mints the id (OM-035). Carries every group (ACCT-071); the wire omits groups equal to their fallback. */
export function create<K extends ItemKind>(kind: K, fields: ItemFields<K>): CreateChange<K> {
  return { op: "create", kind, id: mint(kind), fields } as CreateChange<K>;
}
/** NEW-77: an import's create, under the id `derivedId` gave it; save_items accepts the first and refuses the rest ("id taken"). */
export function createAt<K extends ItemKind>(kind: K, id: ItemId<K>, fields: ItemFields<K>): CreateChange<K> {
  return { op: "create", kind, id, fields } as CreateChange<K>;
}
export function remove(id: ItemId): DeleteChange {
  return { op: "delete", id };
}
/**
 * Lands in the same act but on no undo stack: the document and answer changes of the
 * end-of-question dialog (INV-009, CANVAS-039, DEL-010).
 */
export function offStack<C extends Change>(change: C): C {
  return { ...change, offStack: true };
}
/** OM-019: a marker for `node`, placed in `doc` at `pos`. */
export function sectionMarker(node: NodeId, doc: DocId, pos: PositionKey): CreateChange<"block"> {
  return create("block", { text: "", marks: [], kind: "h1", nodeId: node, owner: { doc }, pos });
}

/**
 * The canvas as it shows now: shared content (OM-027) with its derived orders and indexes. Every
 * dominant read is one lookup: draw the map, render a page, find a question's section or answer,
 * find the arrows at a node. Immutable; an item keeps its object identity until what shows changes.
 *
 * Assembly rules, applied once here: a question's style is normalized to QuestionStyle (OM-004 to
 * OM-008), which repairs a Convert that raced a restyle; an arrow whose end node is not shown is not
 * shown; deleted items are absent; legacy shapes stand (OM-023, OM-040, DEL-028).
 */
export interface CanvasView {
  /** Stacking order, bottom first (CANVAS-023, OM-041). */
  readonly nodes: ReadonlyMap<NodeId, CanvasNode>;
  readonly edges: ReadonlyMap<EdgeId, Edge>;
  /** Library order (DOC-002). */
  readonly docs: ReadonlyMap<DocId, Doc>;
  /** Presentation order (OM-043). */
  readonly slides: ReadonlyMap<SlideId, Slide>;
  item<K extends ItemKind>(id: ItemId<K>): ItemOf<K> | undefined;
  /** A document's free blocks and section markers in order (OM-017, OM-023). */
  blocksOf(doc: DocId): readonly Block[];
  /** OM-022: the canonical answer; empty when unanswered. */
  answerOf(node: NodeId): readonly Block[];
  /** OM-021: the question's section marker, if it is a member of a document. */
  sectionOf(node: NodeId): SectionMarker | undefined;
  /** The arrows with an end at the node. */
  edgesAt(node: NodeId): readonly Edge[];
  /** A position key at `at` in `list`, chosen between the neighbours' keys now (OM-041, DOC-014, SEL-045). */
  slot(list: OrderedList, at: SlotAt): PositionKey;
  /** `count` ascending keys at `at`, for compile, paste and multi-row moves. */
  slots(list: OrderedList, at: SlotAt, count: number): readonly PositionKey[];
}

/** OM-041's ordered lists, named so a feature asks for a slot instead of computing a key. */
export type OrderedList =
  | { readonly of: "stack" }
  | { readonly of: "library" }
  | { readonly of: "presentation" }
  | { readonly of: "doc"; readonly doc: DocId }
  | { readonly of: "answer"; readonly node: NodeId };
export type SlotAt = "first" | "last" | { readonly before: ItemId } | { readonly after: ItemId };

/** The items that show, by kind and id, before any index is derived. The store builds it; `project` edits it. */
export interface CanvasContent {
  readonly node: ReadonlyMap<NodeId, ItemOf<"node">>;
  readonly edge: ReadonlyMap<EdgeId, ItemOf<"edge">>;
  readonly doc: ReadonlyMap<DocId, ItemOf<"doc">>;
  readonly block: ReadonlyMap<BlockId, ItemOf<"block">>;
  readonly slide: ReadonlyMap<SlideId, ItemOf<"slide">>;
}
export const EMPTY_CONTENT: CanvasContent = { node: new Map(), edge: new Map(), doc: new Map(), block: new Map(), slide: new Map() };

/** OM-004 to OM-008, applied at assembly: a question's style is always a QuestionStyle. */
export function questionStyle(style: NodeStyle): QuestionStyle {
  const fill = (PALETTE as readonly string[]).includes(style.fill) ? (style.fill as PaletteFill) : PALETTE[0];
  if (style.shape === "square" && style.fill === fill && style.borderColor === "none" && style.opacity === 100) {
    return style as QuestionStyle;
  }
  return { ...style, shape: "square", fill, borderColor: "none", opacity: 100 };
}

type Keyed = { readonly id: string; readonly pos: PositionKey };
const byPosition = <T extends Keyed>(a: T, b: T) => comparePositions(a.pos, a.id, b.pos, b.id);

class View implements CanvasView {
  readonly nodes: ReadonlyMap<NodeId, CanvasNode>;
  readonly edges: ReadonlyMap<EdgeId, Edge>;
  readonly docs: ReadonlyMap<DocId, Doc>;
  readonly slides: ReadonlyMap<SlideId, Slide>;
  readonly #docBlocks = new Map<DocId, Block[]>();
  readonly #answers = new Map<NodeId, Block[]>();
  readonly #sections = new Map<NodeId, SectionMarker>();
  readonly #edgesAt = new Map<NodeId, Edge[]>();
  readonly #stack: NodeId[];

  constructor(readonly content: CanvasContent) {
    const nodes = [...content.node.values()]
      .map((n): CanvasNode => (n.type === "question" ? { ...n, type: "question", style: questionStyle(n.style) } : { ...n, type: "shape" }))
      .sort((a, b) => comparePositions(a.z, a.id, b.z, b.id));
    this.nodes = new Map(nodes.map((n) => [n.id, n]));
    this.#stack = nodes.map((n) => n.id);
    // CLIP-011: an arrow whose ends are not both shown nodes is not shown.
    this.edges = new Map([...content.edge.values()].filter((e) => this.nodes.has(e.a) && this.nodes.has(e.b)).map((e) => [e.id, e]));
    for (const e of this.edges.values()) {
      push(this.#edgesAt, e.a, e);
      if (e.b !== e.a) push(this.#edgesAt, e.b, e);
    }
    this.docs = new Map([...content.doc.values()].sort(byPosition).map((d) => [d.id, d]));
    this.slides = new Map([...content.slide.values()].sort(byPosition).map((s) => [s.id, s]));
    for (const b of [...content.block.values()].sort(byPosition)) {
      if ("doc" in b.owner) push(this.#docBlocks, b.owner.doc, b);
      else push(this.#answers, b.owner.answerOf, b);
    }
    // OM-021, OM-040: at most one section per question; a legacy pair resolves to the first in library order.
    for (const doc of this.docs.keys()) {
      for (const b of this.#docBlocks.get(doc) ?? []) {
        if (b.kind === "h1" && !this.#sections.has(b.nodeId)) this.#sections.set(b.nodeId, b);
      }
    }
  }

  item<K extends ItemKind>(id: ItemId<K>): ItemOf<K> | undefined {
    return (this.nodes.get(id as NodeId) ??
      this.edges.get(id as EdgeId) ??
      this.docs.get(id as DocId) ??
      this.content.block.get(id as BlockId) ??
      this.slides.get(id as SlideId)) as ItemOf<K> | undefined;
  }
  blocksOf(doc: DocId): readonly Block[] {
    return this.#docBlocks.get(doc) ?? [];
  }
  answerOf(node: NodeId): readonly Block[] {
    return this.#answers.get(node) ?? [];
  }
  sectionOf(node: NodeId): SectionMarker | undefined {
    return this.#sections.get(node);
  }
  edgesAt(node: NodeId): readonly Edge[] {
    return this.#edgesAt.get(node) ?? [];
  }
  slot(list: OrderedList, at: SlotAt): PositionKey {
    const [before, after] = this.#neighbours(list, at);
    return keyBetween(before, after);
  }
  slots(list: OrderedList, at: SlotAt, count: number): readonly PositionKey[] {
    const [before, after] = this.#neighbours(list, at);
    return keysBetween(before, after, count);
  }

  #ordered(list: OrderedList): readonly Keyed[] {
    switch (list.of) {
      case "stack":
        return this.#stack.map((id) => ({ id, pos: this.nodes.get(id)!.z }));
      case "library":
        return [...this.docs.values()];
      case "presentation":
        return [...this.slides.values()];
      case "doc":
        return this.blocksOf(list.doc);
      case "answer":
        return this.answerOf(list.node);
    }
  }
  /** The keys on either side of the slot. Equal neighbour keys (a tie) widen to the next distinct key. */
  #neighbours(list: OrderedList, at: SlotAt): [PositionKey | null, PositionKey | null] {
    const items = this.#ordered(list);
    if (at === "first") return [null, items[0]?.pos ?? null];
    if (at === "last") return [items.at(-1)?.pos ?? null, null];
    const anchor = "before" in at ? at.before : at.after;
    const i = items.findIndex((it) => it.id === anchor);
    if (i < 0) throw new Error(`${anchor} is not in the ${list.of} list`);
    const before = "before" in at ? i - 1 : i;
    let lo = before;
    let hi = before + 1;
    while (lo >= 0 && hi < items.length && items[lo].pos === items[hi].pos) {
      if ("before" in at) lo--;
      else hi++;
    }
    return [lo >= 0 ? items[lo].pos : null, hi < items.length ? items[hi].pos : null];
  }
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** Assembles the view the store shows. Pure: the same content gives the same view. */
export function buildView(content: CanvasContent): CanvasView {
  return new View(content);
}

/**
 * The view after `edits`, without saving anything. Used by undo's DEL-023 check and by previews.
 * A restoration is not projected: the view holds no deleted items to bring back, and a restoration
 * can only add, so the DEL-023 question (does anything go empty) never turns on one.
 */
export function project(view: CanvasView, edits: readonly Edit[]): CanvasView {
  if (!(view instanceof View)) throw new Error("not a view this module built");
  const content: { -readonly [K in ItemKind]: Map<ItemId<K>, ItemOf<K>> } = {
    node: new Map(view.content.node),
    edge: new Map(view.content.edge),
    doc: new Map(view.content.doc),
    block: new Map(view.content.block),
    slide: new Map(view.content.slide),
  };
  const maps = Object.values(content) as Map<string, { readonly id: string }>[];
  const holder = (id: string) => maps.find((m) => m.has(id));
  for (const edit of edits) {
    switch (edit.op) {
      case "set": {
        const map = holder(edit.id);
        const item = map?.get(edit.id);
        if (map && item) map.set(edit.id, { ...item, ...edit.value });
        break;
      }
      case "create":
        (content[edit.kind] as Map<string, unknown>).set(edit.id, { id: edit.id, ...edit.fields });
        break;
      case "delete":
        holder(edit.id)?.delete(edit.id);
        break;
      case "restore":
        break;
    }
  }
  return new View(content);
}

/**
 * DEL-023, DEL-027, NEW-61, NEW-67: the documents that had at least one section in `before` and have
 * none in `after`. A legacy zero-section document (DEL-028) and a document whose markers have not
 * arrived yet never qualify, because neither had a section before. One rule for both callers.
 */
export function emptiedDocs(before: CanvasView, after: CanvasView): DocId[] {
  const sections = (view: CanvasView, doc: DocId) => view.blocksOf(doc).some((b) => b.kind === "h1");
  return [...after.docs.keys()].filter((doc) => before.docs.has(doc) && sections(before, doc) && !sections(after, doc));
}

/**
 * NEW-81: the documents in `before` that are gone in `after` yet still own blocks there. Undo skips
 * a step that would leave a section marker or a free block behind a deleted document, as it skips
 * one that would empty a document (DEL-023).
 */
export function strandedDocs(before: CanvasView, after: CanvasView): DocId[] {
  return [...before.docs.keys()].filter((doc) => !after.docs.has(doc) && after.blocksOf(doc).length > 0);
}

/**
 * Folds every `set` on an item that a `create` earlier in the list makes into that create, because
 * CanvasSession.#commit drops a set on an item it does not show yet. Everything else keeps its order.
 */
export function coalesce(changes: readonly Change[]): Change[] {
  const out: Change[] = [];
  const made = new Map<ItemId, number>();
  for (const change of changes) {
    const at = change.op === "set" ? made.get(change.id) : undefined;
    if (change.op === "set" && at !== undefined) {
      const into = out[at] as CreateChange;
      out[at] = { ...into, fields: { ...into.fields, ...change.value } } as CreateChange;
      continue;
    }
    if (change.op === "create") made.set(change.id, out.length);
    out.push(change);
  }
  return out;
}
