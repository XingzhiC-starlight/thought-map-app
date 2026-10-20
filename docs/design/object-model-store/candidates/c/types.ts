/**
 * Thought Map: object model and store layer. Candidate C, type sketch.
 *
 * Derived from usage.md. One file so it compiles as one unit; the `---- file:` markers show the
 * module each section becomes. Bodies are `throw new Error("not implemented")` or `// TODO`
 * pseudocode. Rule IDs are from thought-map-specs/specs.
 *
 * The one idea: the CELL, one field group of one item, is the atom of every mechanism the spec
 * names. It is the unit that saves and wins (ACCT-012), that carries a base version (ACCT-014),
 * that has a pending entry (ACCT-070), that an undo step records (CANVAS-038), and that a remote
 * hold parks (COLLAB-051). So the store is cells in three owned places and nothing else:
 *   - Replica   : what the server last told us, per cell (confirmed, plus a parked newer value).
 *   - Outbox    : what the user changed and the server has not confirmed, per cell (drafts).
 *   - UndoStack : what this person did, per cell (before-values and the versions their saves got).
 * What the screen shows is derived: draft ?? confirmed. Nothing is synced between the three.
 *
 * Ownership, one owner per piece of state (INV-010: the browser holds no copy of the world, only
 * unconfirmed changes):
 *   Account  (per sign-in)  : World, the Outbox, the PendingStore, this tab's WriterId.
 *   CanvasSession (per open canvas): the Replica, the holds, the undo stacks, the live subscription.
 * Dependency direction: model <- codec <- replica, pending <- outbox <- session <- account <- index.
 * replica.ts and outbox.ts never import undo.ts or session.ts, so no server row and no save result
 * can reach an undo stack: INV-018 is a property of the import graph, not of discipline.
 */

// ======================================================================================
// ---- file: apps/web/lib/model/ids.ts ----
// Types only. Ids are MINTED in exactly one place, Tx.create in store/session.ts (OM-035).
// ======================================================================================

declare const scope: unique symbol;
/** A string or number that means one thing. The brand is erased at runtime. */
export type Scoped<T, S extends string> = T & { readonly [scope]: S };

export type UserId = Scoped<string, "user">;
/** Canvas ids are minted by the client like item ids and are unique across all accounts (OM-035). */
export type CanvasId = Scoped<string, "canvas">;
/** Unique within the account (OM-035). */
export type FolderId = Scoped<string, "folder">;
/** One per tab, minted fresh at load (ACCT-044, FIX-05). Identifies a tab, never a person. */
export type WriterId = Scoped<string, "writer">;
/** One-time key minted with an item and re-sent unchanged with every send of its create (ACCT-071). */
export type CreateKey = Scoped<string, "createKey">;
/** Position key, chosen between the neighbours' keys (OM-041). Compared as plain strings, ties by id. */
export type PosKey = Scoped<string, "posKey">;
/** Identity of one `act()` call (ACCT-011). Links the items an act touched so they are sent together. */
export type ActId = Scoped<string, "act">;
export type EpochMs = number;
/** Global ever-rising save counter. Versions only order saves; gaps mean nothing (ACCT-066). */
export type Version = number;

export type ItemKind = "node" | "edge" | "doc" | "block" | "slide";

declare const itemKind: unique symbol;
/** An item id carries its kind, so `tx.set(docId, "box", ...)` fails to compile. */
export type ItemId<K extends ItemKind = ItemKind> = string & { readonly [itemKind]: K };
export type NodeId = ItemId<"node">;
export type EdgeId = ItemId<"edge">;
export type DocId = ItemId<"doc">;
export type BlockId = ItemId<"block">;
export type SlideId = ItemId<"slide">;

export type Release = () => void;
export type Unsubscribe = () => void;
/** `useSyncExternalStore`-shaped. `get()` returns a stable reference until something changes. */
export interface Readable<T> {
  get(): T;
  subscribe(listener: () => void): Unsubscribe;
}
export interface Stream<T> {
  subscribe(listener: (value: T) => void): Unsubscribe;
}

// ======================================================================================
// ---- file: apps/web/lib/model/poskey.ts ----
// OM-041. Pure.
// ======================================================================================

/**
 * A key strictly between `lo` and `hi` (null = open end), as a fractional-index string with a few
 * random trailing characters so two people inserting into one gap get different keys. Never
 * rewrites another item's key; keys only grow, which is accepted (see rationale, tradeoffs).
 */
export function between(lo: PosKey | null, hi: PosKey | null): PosKey {
  throw new Error("not implemented");
}

/** The one comparator for every ordered list: key, then id (OM-041). */
export function byPos(a: { pos: PosKey; id: string }, b: { pos: PosKey; id: string }): number {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/model/node.ts ----
// OM-001 to OM-009, OM-033 to OM-037. A group's value is the object of the domain fields it owns.
// ======================================================================================

/** OM-005. */
export const PALETTE = ["#F7D774", "#FCE7DA", "#EBE3F0", "#DDEFE7"] as const;
export type PaletteFill = (typeof PALETTE)[number];
export type HexColor = `#${string}`;
/** OM-004. */
export const SHAPE_KINDS = [
  "square", "rounded", "circle", "triangle", "diamond", "hexagon",
  "speech", "arrow", "brace", "braceR", "oval", "para",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];
/** OM-007: 12, 14, 18, 24 from tools, 16 for the factory text node. */
export type TextSize = 12 | 14 | 16 | 18 | 24;
export type Align = "left" | "center" | "right";
export type BorderStyle = "solid" | "dashed" | "none";
export type NodeType = "question" | "shape";

interface StyleBase {
  textColor: HexColor;
  textSize: TextSize;
  bold: boolean;
  align: Align;
  borderStyle: BorderStyle;
}
/** OM-004, OM-005, OM-006, OM-008: a question's palette, borderlessness and opacity are the type. */
export interface QuestionStyle extends StyleBase {
  shape: "square";
  fill: PaletteFill;
  borderColor: "none";
  opacity: 100;
}
export interface ShapeStyle extends StyleBase {
  shape: ShapeKind;
  fill: HexColor | "none";
  borderColor: HexColor | "none";
  /** Integer percent 0 to 100, applied to the fill only (OM-008). */
  opacity: number;
}
export type NodeStyle = QuestionStyle | ShapeStyle;

// The five groups of a node (ACCT-012).
export interface NodeTextGroup { text: string }
export interface NodeBoxGroup { x: number; y: number; w: number; h: number }
export interface NodeStyleGroup { style: NodeStyle }
export interface NodeTypeGroup { type: NodeType }
export interface NodeOrderGroup { order: PosKey }

interface NodeBase extends NodeTextGroup, NodeBoxGroup, NodeOrderGroup { id: NodeId }
/**
 * OM-001. `type` and `style` are separate groups that win independently, so a race can leave a
 * question with a shape's style. The read model coerces (rules.coerceQuestionStyle); it never
 * stores the repair. See rationale, open questions.
 */
export type Node =
  | (NodeBase & { type: "question"; style: QuestionStyle })
  | (NodeBase & { type: "shape"; style: ShapeStyle });

export function factoryQuestionStyle(): QuestionStyle {
  throw new Error("not implemented"); // OM-033: #2D2D2D, 14, not bold, center, yellow
}

// ======================================================================================
// ---- file: apps/web/lib/model/edge.ts ----
// OM-011 to OM-016.
// ======================================================================================

export type Anchor = "left" | "right" | "top" | "bottom";
export type EdgeDirection = "none" | "single" | "both";
export type EdgeRouting = "straight" | "curved" | "elbow";
export type EdgeThickness = 1 | 1.5 | 2 | 3 | 4.5;
export interface EdgeStyle { color: HexColor; thickness: EdgeThickness; dash: "solid" | "dashed" | "dotted" }

/**
 * `a` is where the creating drag started and never swaps with `b` (OM-012). `pairKey`, which the
 * server's `one_arrow_per_pair` index reads, is NOT a field here: codec derives it from these four
 * at encode time, so it cannot disagree with them and always travels in the same group (OM-016).
 */
export interface EdgeEnds { a: NodeId; aAnchor: Anchor; b: NodeId; bAnchor: Anchor }
/** Reverse changes `headEnd` only (OM-012). */
export interface EdgeHeads { direction: EdgeDirection; headEnd: "a" | "b" }
export interface EdgeLook { routing: EdgeRouting; bend: { u: number; v: number } | null; style: EdgeStyle }
export type Edge = { id: EdgeId } & EdgeEnds & EdgeHeads & EdgeLook;

// ======================================================================================
// ---- file: apps/web/lib/model/doc.ts ----
// OM-017 to OM-026, OM-044, FRAME-010.
// ======================================================================================

export interface Frame { x: number; y: number; w: number; h: number }
export interface Mark { start: number; end: number; kind: "bold" | "highlight" }

export interface DocNameGroup { name: string }
/** `createdAt` is write-once: it rides in `place` because ACCT-012 gives it no group. tx.set rejects a change. */
export interface DocPlaceGroup { pos: PosKey; readonly createdAt: EpochMs }
export interface DocFrameGroup { frame: Frame }

/** Who a block belongs to. A canonical answer is blocks owned by a node, never stored on it (OM-010, OM-022, OM-024). */
export type BlockOwner = { in: "doc"; doc: DocId } | { in: "answer"; node: NodeId };
export interface BlockTextGroup { text: string; marks: readonly Mark[] }
/** Owner and position are written together as one group (ACCT-012: "its place (owner and position)"). */
export interface BlockPlaceGroup { owner: BlockOwner; pos: PosKey }
/**
 * `kind: "h1"` holds only a question's id and no text (OM-019). `nodeId` lives in `form`, not
 * `place`, because the server's `one_section_per_question` index reads `kind` and `nodeId` together.
 */
export type BlockFormGroup =
  | { kind: "h1"; nodeId: NodeId }
  | { kind: "p" }
  | { kind: "li"; list: "ul" | "ol"; depth: 0 | 1 | 2 | 3 };

interface BlockCore { id: BlockId; pos: PosKey }
/** A section marker: a pure membership marker, always in a document (OM-019). */
export type H1Block = BlockCore & { kind: "h1"; nodeId: NodeId; owner: { in: "doc"; doc: DocId } };
export type ParagraphBlock = BlockCore & BlockTextGroup & { kind: "p"; owner: BlockOwner };
export type ListItemBlock = BlockCore & BlockTextGroup & {
  kind: "li"; list: "ul" | "ol"; depth: 0 | 1 | 2 | 3; owner: BlockOwner;
};
export type Block = H1Block | ParagraphBlock | ListItemBlock;
/** The blocks of a canonical answer: p and li only (OM-022). An absent key and [] both mean unanswered. */
export type AnswerBlock = (ParagraphBlock | ListItemBlock) & { owner: { in: "answer"; node: NodeId } };
export type Answer = readonly AnswerBlock[];

/** A block a document owns: section markers, free blocks, and the frozen blocks of OM-023 (OM-024: ownership is explicit). */
export type DocBlock = H1Block | ((ParagraphBlock | ListItemBlock) & { owner: { in: "doc"; doc: DocId } });
/** OM-017. `blocks` is the sorted view of the block items the document owns (OM-041). */
export type Doc = {
  id: DocId;
  name: string;
  pos: PosKey;
  createdAt: EpochMs;
  frame: Frame;
  blocks: readonly DocBlock[];
};

// ======================================================================================
// ---- file: apps/web/lib/model/slide.ts ----
// OM-043. A slide stores no node text, style or position.
// ======================================================================================

export interface SlideTitleGroup { title: string | null }
export interface SlideNodesGroup { nodeIds: readonly NodeId[] }
export interface SlidePlaceGroup { pos: PosKey }
export type Slide = { id: SlideId } & SlideTitleGroup & SlideNodesGroup & SlidePlaceGroup;

// ======================================================================================
// ---- file: apps/web/lib/model/schema.ts ----
// Which groups each kind has and the value type of each. Domain only: no wire key appears here.
// The wire keys of each group live in store/codec.ts, and the build fails if the two disagree.
// ======================================================================================

/**
 * For each kind: the value type of each group. Add a group here and the build fails until
 * codec.ts's WIRE_GROUP_OF places a wire key in it (its agreement assertions).
 */
export interface GroupValues {
  node: { text: NodeTextGroup; box: NodeBoxGroup; style: NodeStyleGroup; type: NodeTypeGroup; order: NodeOrderGroup };
  edge: { ends: EdgeEnds; heads: EdgeHeads; look: EdgeLook };
  doc: { name: DocNameGroup; place: DocPlaceGroup; frame: DocFrameGroup };
  block: { text: BlockTextGroup; form: BlockFormGroup; place: BlockPlaceGroup };
  slide: { title: SlideTitleGroup; nodes: SlideNodesGroup; place: SlidePlaceGroup };
}
/** 'deleted' is reserved by save_items in vers/writers/accepted and can never be a group name. */
export type GroupName<K extends ItemKind> = Exclude<keyof GroupValues[K] & string, "deleted">;
export type GroupValue<K extends ItemKind, G extends GroupName<K>> = GroupValues[K][G];

/** What `tx.create` needs: every group of the kind, so an item is stored whole (ACCT-071). */
export type CreateInit<K extends ItemKind> = K extends "block"
  ? BlockInit
  : { readonly [G in GroupName<K>]: GroupValue<K, G> };
/** An h1 has no text group (OM-019); p and li have all three. */
export type BlockInit =
  | { readonly form: Extract<BlockFormGroup, { kind: "h1" }>; readonly place: BlockPlaceGroup }
  | { readonly form: Extract<BlockFormGroup, { kind: "p" | "li" }>; readonly text: BlockTextGroup; readonly place: BlockPlaceGroup };

/** The domain object `tx.get` and the content snapshot hand out for each kind. */
export interface ItemViews { node: Node; edge: Edge; doc: Doc; block: Block; slide: Slide }

/** One group of one item: the atom of saving, winning, pending entries, undo and holds. */
export type CellAddress = {
  [K in ItemKind]: { readonly kind: K; readonly id: ItemId<K>; readonly group: GroupName<K> };
}[ItemKind];
/** A cell address with a value of exactly that group's type. */
export type CellValueOf = {
  [K in ItemKind]: {
    [G in GroupName<K>]: {
      readonly address: { readonly kind: K; readonly id: ItemId<K>; readonly group: G };
      readonly value: GroupValue<K, G>;
    };
  }[GroupName<K>];
}[ItemKind];

/** `kind/id/group` as a Map key. */
export type CellKey = Scoped<string, "cellKey">;
export function cellKey(address: CellAddress): CellKey {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/model/canvas.ts ----
// OM-027 (shared part), OM-041 (sorted views), CANVAS-023, DOC-002. Immutable snapshots.
// ======================================================================================

export interface SectionRef { doc: DocId; block: BlockId }

/**
 * The shared part of a canvas as the screen sees it: draft ?? confirmed, per cell. Immutable and
 * structurally shared, so a dialog that keeps the snapshot it opened with keeps its counts
 * (COLLAB-051) and an unchanged item keeps its object identity.
 */
export interface CanvasContent {
  readonly nodes: ReadonlyMap<NodeId, Node>;
  /** Back to front: node order keys, then id (CANVAS-023). */
  readonly stacking: readonly NodeId[];
  /** Edges whose two ends both exist and are live; others are hidden, never stored as repaired. */
  readonly edges: ReadonlyMap<EdgeId, Edge>;
  readonly docs: ReadonlyMap<DocId, Doc>;
  /** Library order: one order for everyone in the canvas (DOC-002). */
  readonly library: readonly DocId[];
  /** OM-022. */
  readonly answers: ReadonlyMap<NodeId, Answer>;
  /** Derived index of OM-021: length 1 normally, 2 or more only in legacy data (OM-040). */
  readonly sections: ReadonlyMap<NodeId, readonly SectionRef[]>;
  readonly slides: ReadonlyMap<SlideId, Slide>;
  /** Presentation order (OM-043). */
  readonly presentation: readonly SlideId[];
}

// ======================================================================================
// ---- file: apps/web/lib/model/world.ts ----
// OM-027 (placement), OM-029 to OM-034, ACCT-020 to ACCT-026. Pure types, defaults, ord math.
// ======================================================================================

export type Role = "owner" | "editor" | "viewer";
export type Ink = 0 | 1 | 2 | 3 | 4 | 5;

export interface DocState { layout?: "doc" | "split" | "map"; outlineCollapsed?: boolean; scroll?: number; fullWidth?: boolean }
/** OM-027. Each person's own, never shared (INV-019, ACCT-026). */
export interface ViewPosture {
  pan: { x: number; y: number };
  zoom: number;
  openDocId: DocId | null;
  layout: "doc" | "split" | "map";
  libCollapsed: boolean;
  docLibCollapsed: boolean;
  fitPending: boolean;
  docStates: ReadonlyMap<DocId, DocState>;
}
/** OM-038. */
export const FRESH_POSTURE: ViewPosture = {
  pan: { x: 60, y: 60 }, zoom: 0.8, openDocId: null, layout: "split",
  libCollapsed: false, docLibCollapsed: false, fitPending: false, docStates: new Map(),
};

/** OM-027: one person's filing and view of a canvas. */
export interface Placement { folderId: FolderId | null; ord: number; lastOpened: EpochMs; view: ViewPosture }

/** The row of a canvas on the Canvases page, seen through this user's own placement (ACCT-020). */
export interface CanvasEntry {
  id: CanvasId;
  name: string;
  /** Base version for a guarded rename (ACCT-052): `name_ver`. */
  nameVer: Version;
  ownerId: UserId;
  role: Role;
  ink: Ink;
  shared: boolean;
  questionCount: number;
  placement: Placement;
}
/** OM-029. */
export interface Folder { id: FolderId; name: string; createdAt: EpochMs; ord: number }

export interface QSetup { textColor: HexColor; textSize: TextSize; bold: boolean; align: Align; w: number; h: number }
export interface ShapeSetup {
  textColor: HexColor; textSize: TextSize; bold: boolean; align: Align;
  borderColor: HexColor | "none"; borderStyle: BorderStyle; opacity: number; w: number | null; h: number | null;
}
/** OM-032: all twelve top-level keys plus the two nested settings. */
export interface Preferences {
  atHome: boolean;
  curCanvasId: CanvasId | null;
  homeView: "grid" | "list";
  homeLoc: FolderId | null;
  outlineWidth: number;
  outlineWidthDoc: number;
  settings: { showTypeBadge: boolean; grid: boolean };
  qColor: PaletteFill;
  shapeKind: ShapeKind;
  shapeColor: HexColor | "none";
  qSetup: QSetup;
  shapeSetup: ShapeSetup;
}
/** ACCT-023: what a missing record yields (atHome true, widths 172 and 240, both settings on, OM-033, OM-034 setups). */
export function factoryPreferences(): Preferences {
  throw new Error("not implemented");
}

/** OM-032. */
export interface World {
  readonly canvases: ReadonlyMap<CanvasId, CanvasEntry>;
  readonly folders: ReadonlyMap<FolderId, Folder>;
  readonly preferences: Preferences;
}

/** OM-031: a created or moved item takes the first slot, min(ord) - 10, seeding at 0 in an empty container. */
export function firstSlot(ordsOfRemainingItems: readonly number[]): number {
  throw new Error("not implemented");
}
/** OM-031: a reorder drop rewrites the whole container as 0, 10, 20, and so on. */
export function renumber<T extends { id: string }>(inOrder: readonly T[]): ReadonlyMap<string, number> {
  throw new Error("not implemented");
}
/** WS-001: land on the Canvases page unless atHome is false and curCanvasId names a live canvas. Pure. */
export function decideLanding(world: World): { kind: "workspace" } | { kind: "canvas"; canvas: CanvasId } {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/world.ts (EXTEND; the loader stays here, the types move to model/world.ts) ----
// ======================================================================================

/**
 * ACCT-020: the workspace layer in one round of requests, now complete: every canvas the user owns
 * or is a member of with name, name_ver, role, ink, shared flag, question count and the user's own
 * placement and posture; every folder with createdAt (OM-029); the preferences record merged over
 * factoryPreferences (ACCT-023). Keeps the skeleton's `user_id` filter on `members` (the members
 * policy also returns co-members' rows) and its throw-on-first-error. Placements whose folder is
 * unknown show at the root (ACCT-025); a view without fields takes OM-038. Reads page by keyset
 * past max_rows = 1000. Throws; bootAccount turns that into AccountLoadError.
 */
export async function loadWorld(client: SupabaseClient, userId: string): Promise<World> {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/model/rules.ts ----
// Structural business rules the server does not run (ACCT-054). Pure; no store imports.
// ======================================================================================

/** OM-005, OM-006, OM-008: the read model's repair of a question whose type and style groups raced. Never stored. */
export function coerceQuestionStyle(style: NodeStyle): QuestionStyle {
  throw new Error("not implemented");
}
/** OM-016: the sorted pair of {node, anchor} ends, so both orientations collide. */
export function pairKeyOf(ends: EdgeEnds): string {
  throw new Error("not implemented");
}
/**
 * DEL-027, NEW-61: documents that LOST a section in this change and now have none. Not a document
 * that is new and not yet filled (a compile arrives doc-first), not a legacy zero-section one
 * (DEL-028), because neither lost a section. Evaluated once per received batch.
 */
export function docsEmptiedBy(before: CanvasContent, after: CanvasContent): readonly DocId[] {
  throw new Error("not implemented");
}
/** DEL-023, NEW-67: would applying these block removals leave a document with no section? */
export function wouldEmptyADoc(content: CanvasContent, removedSections: readonly SectionRef[]): boolean {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/items.ts (KEEP; extended in place) ----
// The save_items wire contract. Private to lib/store/outbox.ts and tests/db/. The types below are
// the skeleton's, unchanged, except FieldGroup now comes from the schema above and saveItems
// validates the reply at runtime. Features may not import this file (lint).
// ======================================================================================

/** The skeleton's `SupabaseClient` import, stood in so this sketch compiles from the docs folder. */
declare const supabaseClient: unique symbol;
export interface SupabaseClient { readonly [supabaseClient]: true }

type Fields = Record<string, unknown>;
type Groups<K extends ItemKind, G> = Partial<Record<GroupName<K>, G>>;
type Based = { base: Version | null; fields: Fields };

export type ItemWrite<K extends ItemKind = ItemKind> =
  | { op: "create"; id: string; kind: K; createKey: string; groups: Groups<K, { fields: Fields }> }
  | { op: "update"; id: string; kind: K; groups: Groups<K, Based> }
  | { op: "restore"; id: string; kind: K; groups: Groups<K, Based> }
  | { op: "delete"; id: string; kind: K };

export type ItemRow = {
  id: string; kind: ItemKind; data: Fields;
  vers: Record<string, Version>; writers: Record<string, string>; ver: Version; deleted: boolean;
};
export type RefusalReason = "conflict" | "id taken" | "deleted" | "missing" | "forbidden" | "invalid" | (string & {});
export type WriteResult = {
  id: string; accepted: Record<string, Version>; refused: string[]; reason: RefusalReason | null; row: ItemRow | null;
};

/** EXTENDED: reply shape checked at runtime (array, same length, each element's fields), not cast. */
export async function saveItems(
  client: SupabaseClient, canvasId: string, writerId: string, writes: ItemWrite[],
): Promise<WriteResult[]> {
  throw new Error("not implemented");
}
/**
 * NEW, beside saveItems: the items table's one read. Keyset paging (`id > last order by id limit 1000`)
 * because PostgREST caps a response at max_rows = 1000 and truncates silently; stable while rows are
 * inserted, and anything inserted behind the cursor arrives through the live feed that is already
 * subscribed. Returns raw rows; decoding (and ACCT-063) is codec.ts's job.
 */
export async function fetchItemRows(client: SupabaseClient, canvasId: string): Promise<ItemRow[]> {
  throw new Error("not implemented");
}
/** KEEP: OM-035. Called by Tx.create, AccountTx and tests; no feature calls it. */
export const newId = (): string => crypto.randomUUID();

// ======================================================================================
// ---- file: apps/web/lib/store/errors.ts ----
// ======================================================================================

/** ACCT-021: the workspace layer did not load. App shows the one sentence; nothing is written. */
export class AccountLoadError extends Error {}
/** ACCT-028: this canvas's content did not load (network, server, or ACCT-063 malformed data). */
export class CanvasLoadError extends Error {}
/** A newer `open()` replaced this one (StrictMode's second effect, a quick canvas switch). Ignore it. */
export class SupersededError extends Error {}
export function isSuperseded(cause: unknown): cause is SupersededError {
  throw new Error("not implemented");
}
/** ACCT-063: an item row whose `data` is not an object. */
export class MalformedItemError extends Error {}
/** A programmer error caught at the boundary of Tx: a value outside its group's invariants (OM-005, OM-019). */
export class IllegalEdit extends Error {}
/** COLLAB-003: a viewer's act. The UI already hides every way to get here. */
export class ReadOnlyError extends Error {}

// ======================================================================================
// ---- file: apps/web/lib/store/codec.ts ----
// The one place that knows the wire. Group value <-> flat data fields; row <-> domain; defaults.
// Parse at the boundary, trust the types inside (boundary-discipline).
// ======================================================================================

/** Wire fields of one group. Named only by codec.ts, outbox.ts and pending.ts. */
export type WireFields = Readonly<Record<string, unknown>>;

/**
 * ACCT-012 and the flat `data` object (core.sql merges every group's fields with `||`): every data
 * key of a kind belongs to exactly one group. Written as key -> group, so a key cannot sit in two
 * groups (an object literal cannot repeat a key) and a typo in a group name does not compile.
 * `encodeGroup` must return every key of its group (WireKeysOf below), null for the absent ones, so
 * a shallow merge replaces the group's whole footprint and nothing stale survives a Turn into.
 * A key left out of this table is caught by the round-trip test decode(encode(v)) == v, not by tsc.
 * Nested values (style, bend, marks, frame) are one key and travel whole.
 */
export const WIRE_GROUP_OF = {
  node: { text: "text", x: "box", y: "box", w: "box", h: "box", style: "style", type: "type", order: "order" },
  edge: {
    a: "ends", aAnchor: "ends", b: "ends", bAnchor: "ends", pairKey: "ends", // pairKey: derived, same group (OM-016)
    direction: "heads", headEnd: "heads",
    routing: "look", bend: "look", style: "look",
  },
  doc: { name: "name", pos: "place", createdAt: "place", frame: "frame" },
  block: {
    text: "text", marks: "text",
    kind: "form", nodeId: "form", list: "form", depth: "form", // kind + nodeId together: the unique index reads both
    ownerKind: "place", ownerId: "place", pos: "place",
  },
  slide: { title: "title", nodeIds: "nodes", pos: "place" },
} as const satisfies { [K in ItemKind]: Record<string, GroupName<K>> };

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Assert<T extends true> = T;
type WireGroups<K extends ItemKind> = (typeof WIRE_GROUP_OF)[K][keyof (typeof WIRE_GROUP_OF)[K]];
/** The wire keys a group owns, e.g. WireKeysOf<"node", "box"> = "x" | "y" | "w" | "h". */
export type WireKeysOf<K extends ItemKind, G extends GroupName<K>> = {
  [F in keyof (typeof WIRE_GROUP_OF)[K]]: (typeof WIRE_GROUP_OF)[K][F] extends G ? F : never;
}[keyof (typeof WIRE_GROUP_OF)[K]];
/** The build fails if a group has no field on the wire, or a wire key names a group that does not exist. */
export type _GroupsAgree = [
  Assert<Equal<keyof GroupValues, ItemKind>>, // the kind lists agree: GroupValues, ItemViews, WIRE_GROUP_OF's keys
  Assert<Equal<keyof ItemViews, ItemKind>>,
  Assert<Equal<WireKeysOf<"node", "box">, "x" | "y" | "w" | "h">>,
  Assert<Equal<WireGroups<"node">, GroupName<"node">>>,
  Assert<Equal<WireGroups<"edge">, GroupName<"edge">>>,
  Assert<Equal<WireGroups<"doc">, GroupName<"doc">>>,
  Assert<Equal<WireGroups<"block">, GroupName<"block">>>,
  Assert<Equal<WireGroups<"slide">, GroupName<"slide">>>,
];

/** The runtime list of a kind's group names, derived from WIRE_GROUP_OF. Replaces the hand-written FIELD_GROUPS. */
export function groupsOf<K extends ItemKind>(kind: K): readonly GroupName<K>[] {
  throw new Error("not implemented");
}


/** A cell value with where it came from (ACCT-014). */
export interface Stamped<V> { readonly value: V; readonly version: Version; readonly writer: WriterId }
export type Life =
  | { readonly state: "live" }
  | { readonly state: "deleted"; readonly version: Version; readonly writer: WriterId };

/** One server row, parsed: every group as a stamped domain value, defaults applied (ACCT-024). */
export type DecodedItem = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    readonly groups: { readonly [G in GroupName<K>]?: Stamped<GroupValue<K, G>> };
    readonly life: Life;
    /** Highest version on the row (the catch-up cursor). */
    readonly ver: Version;
  };
}[ItemKind];

/** Every key of the group, null for the absent ones, so a shallow merge leaves nothing stale. */
export function encodeGroup<K extends ItemKind, G extends GroupName<K>>(
  kind: K, group: G, value: GroupValue<K, G>,
): { readonly [F in WireKeysOf<K, G>]: unknown } {
  throw new Error("not implemented"); // TODO edge.ends also writes pairKeyOf(value); block.place writes ownerKind/ownerId/pos
}
export function decodeGroup<K extends ItemKind, G extends GroupName<K>>(
  kind: K, group: G, data: WireFields,
): GroupValue<K, G> {
  throw new Error("not implemented"); // TODO CLIP-011 defaults for nodes and edges, OM-023 frozen blocks, OM-044 marks
}
/** ACCT-063: throws MalformedItemError when `data` is not an object. */
export function decodeRow(row: ItemRow): DecodedItem {
  throw new Error("not implemented");
}

declare const remoteBrand: unique symbol;
/**
 * Rows from the live feed or a catch-up, parsed. Only `parseRemote` makes one, and nothing in
 * undo.ts accepts one: a remote change cannot be handed to an undo API by type (INV-018).
 */
export interface RemoteBatch {
  readonly [remoteBrand]: true;
  readonly canvas: CanvasId;
  readonly items: readonly DecodedItem[];
}
/** The boundary for the live feed's payloads. Rows it cannot decode are logged and skipped, not fatal. */
export function parseRemote(canvas: CanvasId, rows: readonly unknown[]): RemoteBatch {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/replica.ts ----
// What the server last told us. The ONLY place a server row meets local state, whether it came
// from a load, the live feed, a catch-up or a refusal. Pure and immutable.
// ======================================================================================

/**
 * One group of one item as the server has it. `incoming` is a newer remote value parked while the
 * cell is held (COLLAB-051): its version already counts as received, so a save made after it is
 * based on it and stands, but the screen still shows `confirmed`.
 */
export interface Cell<V> {
  readonly confirmed: Stamped<V> | null; // null: a group of a create the server has not confirmed
  readonly incoming: Stamped<V> | null;
}
export type ItemRecord = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    readonly cells: { readonly [G in GroupName<K>]?: Cell<GroupValue<K, G>> };
    readonly life: Life;
  };
}[ItemKind];

export interface Replica {
  readonly canvas: CanvasId;
  readonly items: ReadonlyMap<string, ItemRecord>;
}

/** Which cells are held right now (COLLAB-051). Owned by the session; read here. */
export interface HoldRegistry { isHeld(address: CellAddress): boolean }

export type RowSource = "load" | "feed" | "catch-up" | "refusal";

export interface RemoteDeletion { item: ItemId; by: WriterId; wasHeld: boolean }
export interface ApplyReport {
  readonly replica: Replica;
  /** Cells whose confirmed value changed (the screen must re-derive these). */
  readonly changed: readonly CellAddress[];
  /** Items deleted by someone other than this tab (COLLAB-053). Own echoes are not here (COLLAB-056). */
  readonly remoteDeletions: readonly RemoteDeletion[];
}
/**
 * For each group: version <= what we know -> no-op (duplicate, or an echo we already settled);
 * writer === me -> replace `confirmed` and never park (an echo that beats the RPC reply is ours);
 * held -> park in `incoming`; else replace `confirmed`. Compares versions only (COLLAB-056).
 */
export function applyRows(
  replica: Replica, rows: readonly DecodedItem[], source: RowSource, holds: HoldRegistry, me: WriterId,
): ApplyReport {
  throw new Error("not implemented");
}
/**
 * Own accepted write: `confirmed` becomes what was SENT at the accepted version (a clean write
 * returns row: null, so the reply carries no value). A parked `incoming` with a lower version is
 * superseded. Idempotent when the echo already set this version.
 */
export function applyAccepted(replica: Replica, cell: CellValueOf, version: Version, me: WriterId): ApplyReport {
  throw new Error("not implemented");
}
/** Hold released: parked values become confirmed (COLLAB-051). */
export function releaseHold(replica: Replica, addresses: readonly CellAddress[]): ApplyReport {
  throw new Error("not implemented");
}
/** The latest version we have received for a cell, parked or shown: the base of the next edit (ACCT-014). */
export function receivedVersion(replica: Replica, address: CellAddress): Version | null {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/content.ts ----
// The read model, derived and never synced: shown = draft ?? confirmed, per cell. Pure.
// ======================================================================================

/**
 * Replica + drafts -> immutable CanvasContent. Reuses the previous snapshot's objects for every
 * item whose cells did not change (structural sharing). Applies the read-side repairs: a question's
 * style coerced to its type (rules.coerceQuestionStyle), edges with a missing or deleted end hidden,
 * blocks and docs sorted by (key, id) (OM-041), the sections index built from h1 blocks (OM-021,
 * OM-040), items with a pending delete left out.
 * Dominant accesses: render by id (Map), stacking and library order (sorted id arrays), "which
 * document is this question in" (sections), answers by node (Map). None needs a cache added later.
 */
export function assembleContent(
  replica: Replica, drafts: DraftView, previous: CanvasContent | null,
): CanvasContent {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/pending.ts ----
// ACCT-070 to ACCT-076, NEW-27. IndexedDB. Owned by the outbox; nothing else imports it.
// ======================================================================================

export type PendingKey = Scoped<string, "pendingKey">; // user/canvas/item/group, or user/account/record

export interface PendingEntry {
  readonly key: PendingKey;
  /** The group's latest unconfirmed state as wire fields; null is a deletion entry (ACCT-071). */
  readonly fields: WireFields | null;
  /** Base version of the FIRST unconfirmed change, kept across replacements (ACCT-071). */
  readonly firstBase: Version | null;
  /** Present for an item the account never confirmed: stored whole, marked new (ACCT-071). */
  readonly create: { readonly createKey: CreateKey } | null;
  /**
   * The writer id the change was made under. Replay sends under it, so the server's same-writer
   * exemption covers a write that landed before its reply was lost (why.md, Risk). Decision flagged
   * in rationale: this stores a writer id, which why.md's Preserve line said not to.
   */
  readonly madeAs: WriterId;
  readonly act: ActId;
  /** Strictly increasing; compare-and-delete uses it so a newer replacement survives (ACCT-072). */
  readonly seq: number;
}

export interface PendingStore {
  /** False when storage is blocked or full (ACCT-076); the outbox then keeps everything in memory. */
  readonly available: boolean;
  /** ACCT-061, ACCT-074: discards every entry of every other user; keeps this user's. */
  open(user: UserId): Promise<void>;
  put(entry: PendingEntry): Promise<void>;
  /** ACCT-072: remove only if the stored entry still has this seq (a newer one stays). Idempotent. */
  removeIfUnchanged(key: PendingKey, seq: number): Promise<void>;
  entriesOf(canvas: CanvasId): Promise<readonly PendingEntry[]>;
  all(): Promise<readonly PendingEntry[]>;
  /** ACCT-074: sign out and account deletion. Expiry never calls this (ACCT-043). */
  clear(user: UserId): Promise<void>;
  /** Writer ids with a live tab (Web Locks), so replay leaves their entries to them (ACCT-044). */
  liveWriters(): Promise<ReadonlySet<WriterId>>;
}
export function openIndexedDbPending(): PendingStore {
  throw new Error("not implemented"); // falls back to an in-memory store with available = false (ACCT-076)
}

// ======================================================================================
// ---- file: apps/web/lib/store/changes.ts ----
// The vocabulary of a local write, shared by session, outbox and undo. Types only. A remote row
// is never one of these: there is no ActOrigin for it (INV-018).
// ======================================================================================

/** What Tx can say: create (every group, whole), set (some groups, each with the version it was edited from), delete. */
export type WriteChange = {
  [K in ItemKind]:
    | { readonly op: "create"; readonly kind: K; readonly id: ItemId<K>; readonly groups: { readonly [G in GroupName<K>]?: GroupValue<K, G> } }
    | { readonly op: "set"; readonly kind: K; readonly id: ItemId<K>; readonly groups: { readonly [G in GroupName<K>]?: { readonly value: GroupValue<K, G>; readonly basedOn: Version | null } } }
    | { readonly op: "delete"; readonly kind: K; readonly id: ItemId<K> };
}[ItemKind];
/** The one write only an undo or redo makes (ACCT-013: "the restore its deleter's own undo makes"). */
export type RestoreChange = { [K in ItemKind]: { readonly op: "restore"; readonly kind: K; readonly id: ItemId<K> } }[ItemKind];
export type ItemChange = WriteChange | RestoreChange;

interface ActBase { readonly id: ActId; readonly canvas: CanvasId; readonly at: EpochMs }
/**
 * A local write set. `restore` can only appear in an act whose origin is "undo" or "redo", so a
 * feature cannot send one. Remote rows are not acts and have no origin here (INV-018).
 * "rule" is a device-side rule such as DEL-027's emptied-document deletion: saved, never undoable.
 */
export type LocalAct =
  | (ActBase & { readonly origin: "user" | "rule"; readonly changes: readonly WriteChange[] })
  | (ActBase & { readonly origin: "undo" | "redo"; readonly changes: readonly ItemChange[] });
export type ActOrigin = LocalAct["origin"];

/** The unversioned records and the one guarded rename (ACCT-010's list beyond items, ACCT-052). */
export type AccountChange =
  | { readonly space: "canvas-create"; readonly canvas: CanvasId }
  | { readonly space: "canvas-name"; readonly canvas: CanvasId; readonly name: string; readonly basedOn: Version }
  | { readonly space: "canvas-delete"; readonly canvas: CanvasId }
  | { readonly space: "canvas-leave"; readonly canvas: CanvasId }
  | { readonly space: "placement"; readonly canvas: CanvasId; readonly patch: Partial<Pick<Placement, "folderId" | "ord" | "lastOpened">> }
  | { readonly space: "posture"; readonly canvas: CanvasId; readonly patch: Partial<ViewPosture> }
  | { readonly space: "folder"; readonly id: FolderId; readonly patch: Partial<Pick<Folder, "name" | "ord" | "createdAt">> }
  | { readonly space: "folder-delete"; readonly id: FolderId }
  | { readonly space: "preferences"; readonly patch: Partial<Preferences> };


// ======================================================================================
// ---- file: apps/web/lib/store/outbox.ts ----
// Debounce, one write in flight per item, one follow-up, act batching, backoff, pending-store
// writes, refusal handling, the status word. Private: features reach it only through Account
// and CanvasSession. The only caller of saveItems.
// ======================================================================================

export type SaveStatus = "saved" | "saving" | "offline"; // ACCT-040

/** An unconfirmed value for one cell. The screen shows it in place of `confirmed`. */
export interface Draft<V> {
  readonly value: V;
  /** Version this value was edited from: sent as `base` (ACCT-014). */
  readonly base: Version | null;
  /** Version of the first unconfirmed edit: what the pending entry keeps (ACCT-071). */
  readonly firstBase: Version | null;
}

/**
 * The state machine of one item's pending change (make illegal combinations unrepresentable).
 *  create -> create(+groups merged)   a never-confirmed item is always re-sent whole with its key
 *  create -> delete (not sent yet)    removes the entry: deleting a never-saved item is a no-op (ACCT-013)
 *  create -> delete (in flight)       thenDelete: send the delete after the create is answered
 *  update -> update | delete          a delete drops the groups; delete ignores them on the server
 *  delete -> restore (not sent yet)   cancels the entry
 * After a create is answered, an edit made while it flew goes out as an update whose bases are the
 * versions the create got. If the create's reply is lost, the next send is the create again with
 * the latest values and the same key; the server applies the groups no one has saved since.
 */
export type ItemOutbox =
  | { readonly op: "create"; readonly createKey: CreateKey; readonly thenDelete: boolean }
  | { readonly op: "update" }
  | { readonly op: "delete" }
  | { readonly op: "restore" };

/** ACCT-013, ACCT-016, ACCT-045, ACCT-052: what to do with one write's answer. Pure: settle(). */
export type Settlement =
  | { readonly kind: "accepted"; readonly versions: ReadonlyMap<string, Version> }
  | {
      readonly kind: "refused";
      readonly versions: ReadonlyMap<string, Version>; // groups that DID land (a write can be partly accepted)
      /** The server's row for the refused groups, adopted through replica.applyRows(..., "refusal"). */
      readonly adopt: DecodedItem | null;
      /** Refused groups the user is still typing in: re-sent on top of the new version (ACCT-016). */
      readonly resend: readonly string[];
      /**
       * Counts toward "N offline edits discarded": a stale-base conflict on an offline or replayed
       * edit only, and not when the server's value for the group already equals the value we sent
       * (a create re-sent a second time returns identical data as a conflict; that is no loss).
       */
      readonly countsAsDiscard: boolean;
    }
  /** Never counted, never a toast: ACCT-013 (deleted, missing), ACCT-052 (id taken: the original stands), ACCT-045 (forbidden). */
  | { readonly kind: "silent-drop"; readonly why: "deleted" | "id-taken" | "missing" | "forbidden" | "invalid"; readonly adopt: DecodedItem | null }
  /** A uniqueness rule refused this write alone; the rest of the act landed (COLLAB-054). */
  | { readonly kind: "duplicate-refused"; readonly rule: UniqueRule; readonly adopt: DecodedItem | null }
  | { readonly kind: "retry"; readonly afterMs: number } // network or server error (ACCT-041)
  | { readonly kind: "session-lost" }; // ACCT-043

/** The single sender of everything the account saves, items and records alike (ACCT-010). */
export interface Outbox {
  /** This tab (ACCT-044). Minted fresh at construction, stored only inside the pending entries it makes. */
  readonly writer: WriterId;
  /**
   * Everything a feature's act causes (ACCT-010, ACCT-011): apply to the drafts, restart the item's
   * 350 ms debounce, at the tick write the pending entries (ACCT-071), then send one call per batch.
   * Items linked by a shared act form one batch; a batch waits until none of its items has a write
   * in flight; per item one is in flight and one follow-up carries the latest state.
   */
  submit(act: LocalAct): void;
  /** Same debounce, one-in-flight rule and pending entries for the account's own records. */
  submitAccount(label: string, changes: readonly AccountChange[]): ActId;
  /**
   * ACCT-027, ACCT-073 (call site 2, step 7): read this canvas's pending entries, drop the ones the
   * server will refuse (stale base against the loaded rows; item deleted; viewer now), keep the rest
   * as drafts so the first snapshot already shows them. Returns how many count toward the toast.
   */
  overlayPending(canvas: CanvasId, loaded: readonly DecodedItem[], role: Role): Promise<{ readonly discarded: number }>;
  /** COLLAB-019, COLLAB-020, ACCT-065: role lost or access gone; drop this canvas's drafts and pending entries, silently. */
  discard(canvas: CanvasId): Promise<void>;
  /** The drafts of a canvas, for the content snapshot: shown = draft ?? confirmed. */
  drafts(canvas: CanvasId): Readable<DraftView>;
  /**
   * Fires with what was sent and the version it got. Account-level, so a session opened after the
   * write left still receives it. The session applies it (applyAccepted) and stamps its undo step (CANVAS-038).
   */
  readonly accepted: Stream<{ readonly canvas: CanvasId; readonly act: ActId; readonly cell: CellValueOf; readonly version: Version }>;
  /** Refusal rows and discards; the session routes `adopt` into its replica. */
  readonly settlements: Stream<{ canvas: CanvasId; item: ItemId; settlement: Settlement }>;
  readonly status: Readable<SaveStatus>;
  /** True while a change exists that the pending store does not hold (ACCT-042, ACCT-076). */
  readonly unprotected: Readable<boolean>;
  /** Reconnect or boot: catch up the open canvas first, then send everything queued (ACCT-017, ACCT-073). */
  resync(catchUp: () => Promise<void>): Promise<void>;
  /** ACCT-042: move debounce-window changes into the pending store and try one final save. */
  flushForPageHide(): void;
  /** ACCT-016: "unless the user is still typing in that very field". The session answers from its focus holds. */
  watchTyping(canvas: CanvasId, probe: (address: CellAddress) => boolean): Unsubscribe;
  /** Stops timers; in-flight writes finish. The pending store is not touched here (ACCT-043). */
  stop(): void;
}
/** Read side of the drafts. Typed lookup keeps `unknown` out of the session. */
export interface DraftView {
  get<K extends ItemKind, G extends GroupName<K>>(kind: K, id: ItemId<K>, group: G): Draft<GroupValue<K, G>> | undefined;
  /** Items created locally and not yet confirmed (they have no replica record). */
  created(): ReadonlyMap<string, { kind: ItemKind }>;
  /** Items with a pending delete: hidden from the content. */
  deleted(): ReadonlySet<string>;
}

/**
 * The two server uniqueness rules the client keys behavior on (ACCT-050, ACCT-054). The index names
 * live here and nowhere else; a db test asserts the migration still defines them.
 */
export const SERVER_UNIQUE_RULES = {
  one_section_per_question: "a second add of a question to a document becomes a jump to its section (COLLAB-054, DOC-021)",
  one_arrow_per_pair: "a second identical arrow is dropped silently (OM-016, COLLAB-054)",
} as const;
export type UniqueRule = keyof typeof SERVER_UNIQUE_RULES;

/** Pure: classify one WriteResult for one sent write. All of ACCT-013/016/045/052 in one table, tested without a network. */
export function settle(sent: ItemChange, result: WriteResult, wasOffline: boolean): Settlement {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/undo.ts ----
// CANVAS-038 to CANVAS-041, EDIT-080 to EDIT-084, DEL-023, NEW-67. Pure data and transitions.
// Imports nothing from replica.ts. replica.ts imports nothing from here.
// ======================================================================================

/** The two kinds of stack (INV-009): the canvas's, and one per document's page. */
export type UndoStackRef = "canvas" | { readonly page: DocId };
/** Where an act's undo step goes, or nowhere (CANVAS-039, EDIT-085). Required on every act. */
export type UndoTarget = UndoStackRef | "none";

/** What changed in one cell, with the two versions that make "still mine to revert" decidable. */
export type UndoEntry =
  | {
      readonly kind: "set";
      /** `before.address` equals `after.address`: one cell. */
      readonly before: CellValueOf;
      readonly after: CellValueOf;
      /** The version the edit was based on. Decides applicability while the save is unconfirmed. */
      readonly basedOn: Version | null;
      /** The version this step's save got; null until the outbox reports it, then it keeps tracking while the step is open. */
      readonly saved: Version | null;
    }
  | {
      readonly kind: "create";
      readonly item: { readonly kind: ItemKind; readonly id: ItemId };
      /** Per group, the version the create got. Undo deletes only if EVERY group still has its version (CANVAS-040). */
      readonly saved: ReadonlyMap<string, Version | null>;
    }
  | { readonly kind: "delete"; readonly item: { readonly kind: ItemKind; readonly id: ItemId } };

export interface UndoStep {
  readonly id: string;
  readonly label: string;
  readonly acts: ReadonlySet<ActId>;
  readonly entries: readonly UndoEntry[];
  readonly coalesce: { readonly key: string; readonly idleMs: number } | null;
  readonly lastAt: EpochMs;
}
export interface UndoStack {
  readonly undo: readonly UndoStep[]; // top last; at most 80 (CANVAS-038, EDIT-080)
  readonly redo: readonly UndoStep[];
}
export const UNDO_DEPTH = 80;
export interface UndoState { readonly undoDepth: number; readonly redoDepth: number }

/** A new step. Clears redo; merges into the top step when its coalesce key matches within idleMs (EDIT-081). */
export function record(stack: UndoStack, step: UndoStep, now: EpochMs): UndoStack {
  throw new Error("not implemented");
}
/** The outbox reported a version for a cell of an act: fill `saved` in every step that holds the act. */
export function stamp(stack: UndoStack, act: ActId, address: CellAddress, version: Version): UndoStack {
  throw new Error("not implemented");
}
/**
 * An act can land in part, by write and by group (a compile that loses an h1 race): drop the
 * refused cells from the steps that hold the act, so undo never reverts something that never landed.
 * A refused undo write-back is not retried: that step is spent and the refused groups are adopted.
 */
export function prune(stack: UndoStack, act: ActId, refused: readonly CellAddress[]): UndoStack {
  throw new Error("not implemented");
}
export interface UndoPlan {
  /** Writes to apply, as an act with origin "undo". Empty means nothing left to apply (the step is dropped). */
  readonly changes: readonly ItemChange[]; // for an act with origin "undo" or "redo"
  readonly inverse: UndoStep | null;
  readonly dropped: number;
}
/**
 * CANVAS-040 per entry: set applies iff received version == saved (or basedOn while saved is null);
 * create deletes iff every group still has the version it got; delete restores. DEL-023 / NEW-67:
 * a step that would empty a document is dropped and the next one tried in the same press.
 * Pure: takes the received versions and the content, returns a plan.
 */
export function planUndo(
  stack: UndoStack, which: "undo" | "redo", received: (address: CellAddress) => Version | null, content: CanvasContent,
): { plan: UndoPlan; rest: UndoStack } | null {
  throw new Error("not implemented");
}
/**
 * After this tab's own undo or redo write is accepted at `version`: re-point the neighbouring step
 * on the stack only if it follows cleanly (next.saved === undone.basedOn). If someone else saved in
 * between, the neighbour stays stale and is skipped later. Without this, one undo would make every
 * older step on the same cell look foreign (open question 6 of how.md).
 */
export function repoint(stack: UndoStack, address: CellAddress, undoneBasedOn: Version | null, version: Version): UndoStack {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/session.ts ----
// One open canvas. Owns its replica, holds, undo stacks and live subscription. Built by
// Account.open, disposed by close(): the stacks reset on canvas switch because the session is gone
// (WS-006, CANVAS-041). Features see only the interfaces below.
// ======================================================================================

/** Where a new item sits among its siblings. Resolved against the act's current view (OM-041). */
export type OrderedList =
  | { readonly of: "stack" }
  | { readonly of: "library" }
  | { readonly of: "presentation" }
  | { readonly of: "doc"; readonly doc: DocId }
  | { readonly of: "answer"; readonly node: NodeId };
export type SlotAt = "first" | "last" | { readonly before: ItemId } | { readonly after: ItemId };

export interface WriteOpts {
  /** Keep this write off the undo stack although the act is on one: the end-of-question dialog's document and answer changes (CANVAS-039). */
  readonly untracked?: boolean;
}

/** What a feature does inside `session.act`. There is no `restore`, no id parameter, no base. */
export interface Tx {
  /** Mints the id and the create key (OM-035, ACCT-071). `init` has every group of the kind: stored whole. */
  create<K extends ItemKind>(kind: K, init: CreateInit<K>, opts?: WriteOpts): ItemId<K>;
  /** One group, whole value or an updater of the current shown value. Validates (IllegalEdit). */
  set<K extends ItemKind, G extends GroupName<K>>(
    id: ItemId<K>, group: G, next: GroupValue<K, G> | ((current: GroupValue<K, G>) => GroupValue<K, G>), opts?: WriteOpts,
  ): void;
  /** ACCT-013. An item never saved is dropped from the outbox instead. */
  delete(id: ItemId, opts?: WriteOpts): void;
  /** The item as this act sees it so far (reads its own writes). */
  get<K extends ItemKind>(id: ItemId<K>): ItemViews[K] | undefined;
  /** A position key between neighbours at this moment (OM-041). */
  slot(list: OrderedList, at: SlotAt): PosKey;
}

export interface ActOptions {
  /** For debugging and tests, not user copy. */
  readonly label: string;
  /** Required. There is no default because compile, merge and slides are on no stack (CANVAS-039, EDIT-085). */
  readonly undo: UndoTarget;
  /** Typing: consecutive acts with one key join one step until idleMs of quiet or closeStep() (EDIT-081). */
  readonly coalesce?: { readonly key: string; readonly idleMs: number };
}
export interface ActOutcome { readonly landed: number; readonly refused: number }
export interface ActReceipt {
  readonly id: ActId;
  /** Resolves when every write of the act is answered. Features rarely need it; tests do. */
  readonly settled: Promise<ActOutcome>;
}

/** A target of a hold: whole item, or only some groups of it. */
export type HoldTarget = {
  [K in ItemKind]: { readonly item: ItemId<K>; readonly groups?: readonly GroupName<K>[] };
}[ItemKind];
export interface HoldEnded { readonly item: ItemId; readonly by: WriterId }
export interface HoldOptions {
  /**
   * Both park remote changes to the held cells until released (COLLAB-051). "focus" also tells
   * ACCT-016 the user is still typing here, so a refused group is re-sent on top instead of adopted;
   * a "gesture" has no such cell-level typing (its release saves after the parked change and stands).
   */
  readonly reason: "gesture" | "focus";
  /** The only way a hold ends against the holder's will: someone else deleted the item (COLLAB-053). */
  readonly onEnded?: (ended: HoldEnded) => void;
}

export type SessionEffect =
  /** COLLAB-053: someone else deleted `item`. If it was held (being moved, edited, typed in) the hold has ended. */
  | { readonly kind: "remote-deleted"; readonly item: ItemId; readonly by: WriterId; readonly wasHeld: boolean }
  /** COLLAB-054: the server refused this tab's create under a uniqueness rule; the original stands and the item is gone. */
  | { readonly kind: "duplicate-refused"; readonly rule: UniqueRule; readonly item: ItemId };

export type UndoResult =
  | { readonly kind: "applied"; readonly label: string; readonly touched: readonly ItemId[]; readonly skippedSteps: number }
  | { readonly kind: "empty" }
  | { readonly kind: "inert" }; // read-only map (CANVAS-038)

export interface CanvasSession {
  readonly canvas: CanvasId;
  readonly content: Readable<CanvasContent>;
  readonly role: Readable<Role>;
  readonly canEdit: Readable<boolean>;
  readonly effects: Stream<SessionEffect>;
  /** ACCT-010 to ACCT-016. Synchronous: content shows the result before this returns. Throws ReadOnlyError for a viewer. */
  act(options: ActOptions, fn: (tx: Tx) => void): ActReceipt;
  /** COLLAB-051. Returns the release. */
  hold(targets: readonly HoldTarget[], options: HoldOptions): Release;
  /** Ends the open typing step: caret move, blur, Enter (EDIT-081). */
  closeStep(): void;
  undoState(stack: UndoStackRef): Readable<UndoState>;
  undo(stack: UndoStackRef): UndoResult;
  redo(stack: UndoStackRef): UndoResult;
  /** ACCT-027: stops live changes. Debounced and in-flight writes carry on in the account's outbox. */
  close(): void;
}

// Internal pipeline of FeedSink.receive(batch), all inside the session (INV-018, COLLAB-050..053):
//   applyRows(replica, batch.items, "feed", holds, me)        no undo parameter exists
//   -> publish a new CanvasContent (assembleContent)          a same-frame cut (COLLAB-050)
//   -> emit SessionEffect for each remoteDeletion              (COLLAB-053); end the hold, call onEnded
//   -> docsEmptiedBy(before, after).forEach(delete via act({ undo: "none" }, origin "rule"))   (DEL-027, NEW-61)
// The same applyRows serves the load, a catch-up and a refusal's adopted row (source differs, nothing else).

/** What Account.open hands the session factory. */
export interface SessionDeps {
  readonly client: SupabaseClient;
  readonly outbox: Outbox;
  readonly live: LiveFeed;
  readonly role: Readable<Role>; // from the world: it changes live (COLLAB-019)
  /** False once a newer open() or endSession superseded this one. Checked after every await. */
  readonly isCurrent: () => boolean;
}
/**
 * The canvas load of ACCT-027 (call site 2): subscribe and buffer -> fetchItemRows -> decodeRow each
 * -> Replica -> outbox.overlayPending -> drain the buffer through applyRows -> resolve. Throws
 * CanvasLoadError (any failure, ACCT-063 included) or SupersededError. Account.open adds only the
 * "one open canvas at a time" bookkeeping and the WS-003 stamp.
 */
export async function openSession(deps: SessionDeps, canvas: CanvasId): Promise<CanvasSession> {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/live.ts ----
// The transport seam (ACCT-055 or NEW-72's trigger broadcast; not decided). Presence rides a
// different channel and plugs in here later (COLLAB-041 to COLLAB-045): out of scope.
// ======================================================================================

declare const feedSinkBrand: unique symbol;
/**
 * What the transport holds. It has no act, no undo target and no origin: it can only say
 * "the server says" (INV-018). Defined here, implemented and constructed only in session.ts, handed to the LiveFeed and to nothing else.
 */
export interface FeedSink {
  readonly [feedSinkBrand]: true;
  receive(batch: RemoteBatch): void;
  /** ACCT-040: the live connection is down, the word reads OFFLINE. */
  connection(state: "up" | "down"): void;
  /** The transport lost events (resubscribe, long hidden tab): fetch what was missed. */
  gap(): void;
}

export interface LiveFeed {
  subscribe(canvas: CanvasId, sink: FeedSink): Unsubscribe;
}
// Seams that plug in beside LiveFeed and stop here (out of scope): an AccountFeed for ACCT-018's
// names, sharing and memberships anywhere in the app (it ends in Account's events: role-changed,
// access-lost), and a presence channel for COLLAB-041..045 (pointers, selections, carets), which
// the session does not know about. Resolving a WriterId to a person's name for toasts is presence's job.
export function realtimeFeed(client: SupabaseClient): LiveFeed {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/account.ts ----
// The signed-in user's world and the one outbox. Built by bootAccount (ACCT-020).
// ======================================================================================

export type EndReason = "sign-out" | "account-deleted" | "lost";
/** ACCT-043: which of the three sentences. */
export type PendingFate = "kept" | "lost" | "none";

export type AccountEvent =
  | { readonly kind: "edits-discarded"; readonly count: number } // ACCT-017, ACCT-073: one per item
  | { readonly kind: "session-lost"; readonly pending: PendingFate } // ACCT-043
  | { readonly kind: "access-lost"; readonly canvas: CanvasId; readonly reason: "removed" | "deleted" } // COLLAB-020
  | { readonly kind: "role-changed"; readonly canvas: CanvasId; readonly role: Role }; // COLLAB-019

/** Plain upserts and the one guarded rename. No `base` and no group names here: these are not item rows (ACCT-052). */
export interface AccountTx {
  createCanvas(): CanvasId; // client-minted id (OM-035); the owner member row comes from a trigger
  renameCanvas(id: CanvasId, name: string): void; // guarded on name_ver through save_canvas_name (new migration)
  deleteCanvas(id: CanvasId): void; // owner only; offline: a deletion entry in the pending store (ACCT-062)
  leaveCanvas(id: CanvasId): void;
  placeCanvas(id: CanvasId, patch: Partial<Pick<Placement, "folderId" | "ord" | "lastOpened">>): void;
  setPosture(id: CanvasId, patch: Partial<ViewPosture>): void; // allowed for a viewer (COLLAB-004)
  createFolder(name?: string): FolderId;
  renameFolder(id: FolderId, name: string): void;
  deleteFolder(id: FolderId): void; // the database moves its placements to the root (ACCT-019); the world follows
  setPreferences(patch: Partial<Preferences>): void;
}

export interface Account {
  readonly userId: UserId;
  readonly world: Readable<World>;
  readonly status: Readable<SaveStatus>;
  /** True while a change exists that the pending store does not hold: arms the leave prompt (ACCT-042, ACCT-076). */
  readonly unprotected: Readable<boolean>;
  readonly events: Stream<AccountEvent>;
  /**
   * ACCT-027, ACCT-020, NEW-37. Rejects with CanvasLoadError or SupersededError. Supersedes and
   * closes the previous session (WS-006), runs openSession, then stamps atHome false, curCanvasId
   * and lastOpened through edit() (WS-003).
   */
  open(canvas: CanvasId): Promise<CanvasSession>;
  edit(label: string, fn: (tx: AccountTx) => void): ActReceipt;
  /** ACCT-017, ACCT-073: catch up the open canvas, then send queued writes. Boot, `online` and every backoff retry call this. */
  resync(): Promise<void>;
  flushForPageHide(): void;
  /** Idempotent: the first reason wins. Purges the pending store for "sign-out" and "account-deleted" only (ACCT-074). */
  endSession(reason: EndReason): Promise<void>;
}

export type Landing = { readonly kind: "workspace" } | { readonly kind: "canvas"; readonly session: CanvasSession };
export interface Clock { now(): EpochMs; setTimeout(fn: () => void, ms: number): () => void }
export interface BootDeps {
  readonly client: SupabaseClient;
  readonly user: { readonly id: UserId; readonly email: string };
  readonly pending?: PendingStore;
  readonly live?: LiveFeed;
  readonly clock?: Clock;
  /** React StrictMode runs the boot effect twice: abort the first and bootAccount rejects with SupersededError before it sends anything. */
  readonly signal?: AbortSignal;
}
export interface Booted { readonly account: Account; readonly landing: Landing }

/**
 * ACCT-020 end to end, in the order the spec gives:
 *   pending.open(user) purges other users' entries (ACCT-061) -> claim invites (seam) -> loadWorld
 *   -> decideLanding (WS-001) -> open the landing canvas if any -> resync() without awaiting.
 * Throws AccountLoadError before touching this user's pending entries (ACCT-075).
 */
export async function bootAccount(deps: BootDeps): Promise<Booted> {
  throw new Error("not implemented");
}

// ======================================================================================
// ---- file: apps/web/lib/store/react.ts and index.ts ----
// ======================================================================================

/** `useSyncExternalStore` over a Readable; the selector must return stable references. */
export function useReadable<T>(source: Readable<T>): T;
export function useReadable<T, S>(source: Readable<T>, select: (value: T) => S): S;
export function useReadable<T, S>(source: Readable<T>, select?: (value: T) => S): T | S {
  throw new Error("not implemented");
}
// index.ts re-exports: the model types and pure functions (ids, node..slide, canvas, world, rules,
// poskey is internal), Account, AccountTx, CanvasSession, Tx, ActOptions, HoldTarget, bootAccount,
// useReadable, isSuperseded, AccountLoadError, CanvasLoadError. It does NOT export items.ts, codec,
// replica, outbox, pending, undo internals or FeedSink.
