/**
 * Thought Map: client object model and store layer. Synthesized type sketch.
 * Base: candidate A. Grafts from B (injected Clock, the INV-018 acceptance test) and C (store-level
 * supersede, position slots on the view, the Node union, canvas_stats). See synthesis.md.
 *
 * Derived from usage.md. One file so it compiles on its own; each `// ---- file: … ----` marker
 * says where the code below it lives. A name a section does not export is private to that file.
 * Bodies are `not implemented`; TODO comments carry the tricky logic as pseudocode.
 *
 * The core data structure, per field group of every item of the open canvas, is three layers:
 *   received    the account's copy as this tab last received it: value, version, writer, and the
 *               highest version any other writer has saved (owned by the canvas session)
 *   unconfirmed this tab's change the account has not confirmed, with its base and writer
 *               (owned by the canvas's outbox; shadowed to IndexedDB at the debounce tick)
 *   held        a snapshot kept on screen while the person types in or grips the item
 *               (owned by the canvas session; written only by focus and grip)
 * and shown = unconfirmed ?? held ?? received (ACCT-014, ACCT-027, COLLAB-051).
 */

// ---- stand-ins (not a file): the supabase-js types the sketch names ----

/** Stands in for `SupabaseClient` from @supabase/supabase-js 2.118, so this file compiles alone. */
export interface SupabaseClient {
  readonly __standIn: "SupabaseClient";
}
/** Stands in for supabase-js `Session`. */
export interface AuthSession {
  readonly user: { readonly id: string; readonly email?: string };
}

function notImplemented(): never {
  throw new Error("not implemented");
}

// ---- file: apps/web/lib/model/ids.ts ----
// Exports: Brand, the branded ids, Version, NO_VERSION, newId, mint, newCreateKey, newCanvasId,
// newFolderId, newWriterId. Replaces `newId` in lib/items.ts, which re-exports it for the db tests.

declare const brand: unique symbol;
/** A primitive the compiler tells apart from others of the same base type (type-system-discipline). */
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type UserId = Brand<string, "UserId">;
/** OM-035: client-minted and unique across all accounts. */
export type CanvasId = Brand<string, "CanvasId">;
export type FolderId = Brand<string, "FolderId">;
/**
 * One per tab, minted fresh at each `startSync` (ACCT-044). A new tab never mints an old one, but it
 * may send under one: a writer id is stored in exactly one place, inside each pending entry, as the
 * writer of that unconfirmed change, and a tab that adopts a dead tab's entries at replay sends them
 * under that writer so the guard's same-writer exemption covers a send whose reply was lost (see
 * `PendingEntry`, `SyncInternals.mine`). Open question 1 in rationale.md.
 */
export type WriterId = Brand<string, "WriterId">;
/** ACCT-071, FIX-05: minted with an item, re-sent unchanged with every send of its create. */
export type CreateKey = Brand<string, "CreateKey">;
/** A stamp of the global `item_version` sequence. Versions only order saves (ACCT-066). */
export type Version = Brand<number, "Version">;
/** Before any save. A base of NO_VERSION is the server's `null` base (counts as 0). */
export const NO_VERSION = 0 as Version;

declare const itemKind: unique symbol;
/**
 * Item ids are branded with their kind (OM-035: unique per scope). The kind is read off the id, so
 * `set(id, group, value)` accepts only that kind's groups and each group's exact value.
 */
export type ItemId<K extends ItemKind = ItemKind> = string & { readonly [itemKind]: K };
export type NodeId = ItemId<"node">;
export type EdgeId = ItemId<"edge">;
export type DocId = ItemId<"doc">;
export type BlockId = ItemId<"block">;
export type SlideId = ItemId<"slide">;

/** OM-035: at least 122 random bits (`crypto.randomUUID()`). The one source of fresh ids and keys. */
export function newId(): string {
  return notImplemented();
}
export function mint<K extends ItemKind>(kind: K): ItemId<K> {
  void kind;
  return notImplemented();
}
export function newCreateKey(): CreateKey {
  return notImplemented();
}
/** OM-035: the client mints canvas ids too and passes them to the insert (how.md Q17). */
export function newCanvasId(): CanvasId {
  return notImplemented();
}
export function newFolderId(): FolderId {
  return notImplemented();
}
export function newWriterId(): WriterId {
  return notImplemented();
}

// ---- file: apps/web/lib/model/position.ts ----
// Exports: PositionKey, keyBetween, keysBetween, comparePositions.

/**
 * OM-041, NEW-30: order is carried by position keys, not array indexes. A key is a base-62
 * fractional string chosen between its neighbours' keys when the item is placed; ties break by id.
 * Placing, moving or removing one item never rewrites another's key, so the scheme never rebalances.
 */
export type PositionKey = Brand<string, "PositionKey">;

/** A key strictly between two keys; `null` means the open end (first or last slot). */
export function keyBetween(before: PositionKey | null, after: PositionKey | null): PositionKey {
  void before;
  void after;
  return notImplemented();
}
/** `count` ascending keys between two keys, for compile, paste and multi-row moves. */
export function keysBetween(before: PositionKey | null, after: PositionKey | null, count: number): PositionKey[] {
  void [before, after, count];
  return notImplemented();
}
/** OM-041: by key, then by id. */
export function comparePositions(a: PositionKey, aId: string, b: PositionKey, bId: string): number {
  void [a, aId, b, bId];
  return notImplemented();
}

// ---- file: apps/web/lib/model/schema.ts ----
// Exports: the field value types, ItemGroups, ItemKind, GroupOf, GroupName, GroupValue,
// ItemFields, ItemOf, Json, JsonObject, GroupCodec, Schema, SCHEMA, FIELD_GROUPS, Malformed.
// Replaces FIELD_GROUPS in lib/items.ts. This file is the one list of kinds, groups and fields.

export type Color = string; // "#RRGGBB"; tokens.json owns the values
/** OM-005: the four question fills, the only fills a question may have. */
export type PaletteFill = "#F7D774" | "#FCE7DA" | "#EBE3F0" | "#DDEFE7";
export declare const PALETTE: readonly PaletteFill[];
/** OM-004: the 12 node shapes. */
export type ShapeKind =
  | "square" | "rounded" | "circle" | "triangle" | "diamond" | "hexagon"
  | "speech" | "arrow" | "brace" | "braceR" | "oval" | "para";
export type NodeType = "question" | "shape";
/** OM-007: 12, 14, 18, 24 for tool-created nodes; 16 for the factory text node. */
export type TextSize = 12 | 14 | 16 | 18 | 24;
export type Align = "left" | "center" | "right";

/** OM-001, OM-004 to OM-008. Saved whole as the node's `style` group. */
export interface NodeStyle {
  readonly shape: ShapeKind;
  readonly fill: Color | "none";
  readonly textColor: Color;
  readonly borderColor: Color | "none";
  readonly borderStyle: "solid" | "dashed" | "none";
  readonly textSize: TextSize;
  readonly bold: boolean;
  readonly align: Align;
  /** Integer percent 0 to 100, applied to the fill only (OM-008). */
  readonly opacity: number;
}
/** OM-004 to OM-008: what a question's style always is. Assembly enforces it (see `CanvasView`). */
export interface QuestionStyle extends NodeStyle {
  readonly shape: "square";
  readonly fill: PaletteFill;
  readonly borderColor: "none";
  readonly opacity: 100;
}
/** Canvas units, top-left corner (OM-001, OM-017, FRAME-010). */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}
export type Anchor = "left" | "right" | "top" | "bottom";
/** OM-011, OM-015. */
export interface EdgeStyle {
  readonly color: Color;
  readonly thickness: 1 | 1.5 | 2 | 3 | 4.5;
  readonly dash: "solid" | "dashed" | "dotted";
}
/** OM-044: half-open ranges into the block's text, sorted, same-kind ranges never touch. */
export interface Mark {
  readonly start: number;
  readonly end: number;
  readonly kind: "bold" | "highlight";
}
/**
 * OM-018, OM-019: a block's form. The marker's `nodeId` lives here, with `kind`, because the server's
 * `one_section_per_question` index reads both from `data`, and a marker's question never changes.
 * The db test puts `nodeId` in `form` too; ACCT-012's prose lists only kind, list type and depth.
 */
export type BlockForm =
  | { readonly kind: "h1"; readonly nodeId: NodeId }
  | { readonly kind: "p" }
  | { readonly kind: "li"; readonly list: "ul" | "ol"; readonly depth: 0 | 1 | 2 | 3 };
/**
 * OM-022 to OM-024: who owns a block, explicitly, never by position. A document's own blocks and
 * section markers belong to the document; a canonical answer's blocks belong to its question.
 */
export type BlockOwner = { readonly doc: DocId } | { readonly answerOf: NodeId };

/**
 * ACCT-012, NEW-28: every item kind, its field groups, and each group's fields. The single source.
 * The item types, the change constructors, FIELD_GROUPS, the wire encoding's key sets and the
 * pending store's group keys all derive from this interface; the SCHEMA table must then supply one
 * codec per group or the build fails.
 *
 * Invariants, checked at compile time below: within a kind no two groups share a `data` key (the
 * server merges every group's fields into one flat object), born fields share no key with a group,
 * and no group is named `deleted` (save_items reserves it).
 */
export interface ItemGroups {
  node: {
    /** OM-001, OM-009: empty is legal. The header of the node's section IS this text (DOC-020). */
    text: { readonly text: string };
    /** OM-001, OM-037. */
    box: Rect;
    /** OM-004 to OM-008. */
    style: { readonly style: NodeStyle };
    /** OM-002: written only by Convert (SEL-033, DEL-030). */
    type: { readonly type: NodeType };
    /** OM-041, CANVAS-023, SEL-045: the stacking key. */
    order: { readonly z: PositionKey };
  };
  edge: {
    /** OM-012, OM-013. The codec also writes `pairKey` (OM-016) in this group, so the server's index never goes stale. */
    ends: { readonly a: NodeId; readonly aAnchor: Anchor; readonly b: NodeId; readonly bAnchor: Anchor };
    /** OM-011, ARROW-015: Reverse changes `headEnd` only. */
    heads: { readonly direction: "none" | "single" | "both"; readonly headEnd: "a" | "b" };
    /** OM-011, ARROW-007. */
    look: {
      readonly routing: "straight" | "curved" | "elbow";
      readonly bend: { readonly u: number; readonly v: number } | null;
      readonly style: EdgeStyle;
    };
  };
  doc: {
    name: { readonly name: string };
    /**
     * DOC-002, OM-041: library order. `createdAt` (OM-017, the compile time, DOC-014) rides here
     * because ACCT-012 gives it no group and every wire key needs one; it is write-once, and `set`
     * rejects a place whose createdAt differs from the shown one (a programmer error).
     */
    place: { readonly pos: PositionKey; readonly createdAt: number };
    /** FRAME-010. */
    frame: { readonly frame: Rect };
  };
  block: {
    /** OM-044: marks save and win with the text. A section marker stores none (OM-019): see GroupCodec.fallback. */
    text: { readonly text: string; readonly marks: readonly Mark[] };
    form: BlockForm;
    /** Owner and position move together, so moving a section is one group's write (how.md Q4). */
    place: { readonly owner: BlockOwner; readonly pos: PositionKey };
  };
  slide: {
    /** PRES-004: null while the slide follows its default title. */
    title: { readonly title: string | null };
    /** OM-043: names nodes; ids of deleted nodes stay and render nothing. */
    nodes: { readonly nodeIds: readonly NodeId[] };
    place: { readonly pos: PositionKey };
  };
}

export type ItemKind = keyof ItemGroups;
export type GroupOf<K extends ItemKind> = keyof ItemGroups[K] & string;
/** Every group name of every kind. */
export type GroupName = { [K in ItemKind]: GroupOf<K> }[ItemKind];
export type GroupValue<K extends ItemKind, G extends GroupOf<K>> = ItemGroups[K][G];
/** The intersection of a kind's group values (a union inside one group, like BlockForm, stays a union). */
type AllGroups<K extends ItemKind> = {
  [G in GroupOf<K>]: (value: ItemGroups[K][G]) => void;
}[GroupOf<K>] extends (value: infer I) => void
  ? I
  : never;
/** Everything an item holds besides its id: every group's fields (ACCT-071: a create carries all). */
export type ItemFields<K extends ItemKind> = AllGroups<K>;
/** An item as features read it: flat, as OM-001, OM-011, OM-017, OM-018 and OM-043 state it. */
export type ItemOf<K extends ItemKind> = { readonly id: ItemId<K> } & ItemFields<K>;

/** JSON as stored in `items.data`, IndexedDB and wire payloads (ACCT-054: the server never reads it). */
export type Json = string | number | boolean | null | readonly Json[] | JsonObject;
export interface JsonObject {
  readonly [key: string]: Json;
}
/** Data that failed a boundary parse; `reason` goes to the console (ACCT-021, ACCT-028). */
export interface Malformed {
  readonly malformed: string;
}

type KeysOfUnion<T> = T extends unknown ? keyof T & string : never;
/** Every key the group owns, always present; a variant's absent keys as null. Extra wire keys allowed. */
export type EncodedGroup<V> = { readonly [P in KeysOfUnion<V>]: Json } & JsonObject;
/** One group's boundary codec. Used for server rows, live rows and IndexedDB entries alike. */
export interface GroupCodec<V> {
  /**
   * ACCT-024, CLIP-011, OM-038: the value a group missing from a stored row takes. Three rules
   * keep "stored whole" (ACCT-071, ACCT-052) and "an h1 stores no text" (OM-019) both true:
   * the pending entry stores the item whole, every group, fallbacks included; the create on the
   * wire omits a group equal to its fallback, so a section marker's row holds no text key; and
   * reading restores the fallback. A re-sent create (same key) omits the same groups, so the
   * server's "applies only groups no one saved since" test sees the same set. An arrow's `ends`
   * fallback names no node, and an arrow whose ends are not both shown nodes is not shown (CLIP-011).
   */
  readonly fallback: V;
  /** Picks this group's keys out of a flat `data` object and defaults missing ones (ACCT-024). */
  parse(data: JsonObject): V | Malformed;
  /**
   * Writes every key the group owns, so the server's shallow `data || fields` replaces the group
   * whole: a nested value (style, bend, marks, frame, owner) is never half-written, and a block
   * that turns from li into p clears `list` and `depth`.
   */
  encode(value: V): EncodedGroup<V>;
}
/** One codec per group of every kind, no more and no fewer: the compiler checks it against ItemGroups. */
export type Schema = {
  readonly [K in ItemKind]: { readonly [G in GroupOf<K>]: GroupCodec<GroupValue<K, G>> };
};
export declare const SCHEMA: Schema;
/** ACCT-012's group names, derived: `Object.keys(SCHEMA[kind])`. No hand-kept list remains. */
export declare const FIELD_GROUPS: { readonly [K in ItemKind]: readonly GroupOf<K>[] };

// Compile-time checks of the invariants stated on ItemGroups. A violation fails the build.
type IsNever<T> = [T] extends [never] ? true : false;
type Assert<T extends true> = T;
type Overlap<K extends ItemKind> = {
  [G in GroupOf<K>]: KeysOfUnion<ItemGroups[K][G]> & KeysOfUnion<ItemGroups[K][Exclude<GroupOf<K>, G>]>;
}[GroupOf<K>];
export type GroupsAreDisjoint = Assert<IsNever<{ [K in ItemKind]: Overlap<K> }[ItemKind]>>;
export type NoGroupNamedDeleted = Assert<IsNever<Extract<GroupName, "deleted">>>;

// ---- file: apps/web/lib/model/content.ts ----
// Exports: the item types, Change and its constructors, Restoration, Edit, CanvasView, project,
// emptiedDocs, sectionMarker. Pure: no store, no network. Domain operations (compile, convert, drop into a
// frame, mint) live beside it as pure functions from a CanvasView to Change[].

/** OM-003 to OM-008: a question as the view shows it. Assembly normalizes the style (see CanvasView). */
export type Question = ItemOf<"node"> & { readonly type: "question"; readonly style: QuestionStyle };
export type Shape = ItemOf<"node"> & { readonly type: "shape" };
/** OM-001, discriminated by `type` (graft from C). Named CanvasNode so it never shadows the DOM's `Node`. */
export type CanvasNode = Question | Shape;
export type Edge = ItemOf<"edge">;
export type Doc = ItemOf<"doc">;
/** OM-018: discriminated by `kind` (h1, p, li). */
export type Block = ItemOf<"block">;
export type SectionMarker = Extract<Block, { readonly kind: "h1" }>;
export type Slide = ItemOf<"slide">;

export function isQuestion(node: CanvasNode): node is Question {
  void node;
  return notImplemented();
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
  void [id, group, value];
  return notImplemented();
}
/** Mints the id (OM-035). Carries every group (ACCT-071); the wire omits groups equal to their fallback. */
export function create<K extends ItemKind>(kind: K, fields: ItemFields<K>): CreateChange<K> {
  void [kind, fields];
  return notImplemented();
}
export function remove(id: ItemId): DeleteChange {
  void id;
  return notImplemented();
}
/**
 * Lands in the same act but on no undo stack: the document and answer changes of the
 * end-of-question dialog (INV-009, CANVAS-039, DEL-010).
 */
export function offStack<C extends Change>(change: C): C {
  void change;
  return notImplemented();
}
/** OM-019: a marker for `node`, placed in `doc` at `pos`. */
export function sectionMarker(node: NodeId, doc: DocId, pos: PositionKey): CreateChange<"block"> {
  void [node, doc, pos];
  return notImplemented();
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

/** OM-041's ordered lists, named so a feature asks for a slot instead of computing a key (graft from C). */
export type OrderedList =
  | { readonly of: "stack" }
  | { readonly of: "library" }
  | { readonly of: "presentation" }
  | { readonly of: "doc"; readonly doc: DocId }
  | { readonly of: "answer"; readonly node: NodeId };
export type SlotAt = "first" | "last" | { readonly before: ItemId } | { readonly after: ItemId };

/** The view after `edits`, without saving anything. Used by undo's DEL-023 check and by previews. */
export function project(view: CanvasView, edits: readonly Edit[]): CanvasView {
  void [view, edits];
  return notImplemented();
}
/**
 * DEL-023, DEL-027, NEW-61, NEW-67: the documents that had at least one section in `before` and have
 * none in `after`. A legacy zero-section document (DEL-028) and a document whose markers have not
 * arrived yet never qualify, because neither had a section before. One rule for both callers.
 */
export function emptiedDocs(before: CanvasView, after: CanvasView): DocId[] {
  void [before, after];
  return notImplemented();
}

// ---- file: apps/web/lib/failure.ts ----
// New, side-effect free. Exports: Failure, failureOf. It lives beside supabase.ts, not in it:
// supabase.ts throws at import when VITE_SUPABASE_URL is unset, and items.ts, world.ts and the db
// tests must import the classification without that (cross-judge, flaw 2). supabase.ts is kept
// unchanged (the singleton client, implicit flow, ACCT-005).

/** How a whole request failed. One classification for every caller, so the two channels never drift. */
export type Failure = "session" | "retry";
/**
 * ACCT-043 against ACCT-041. `session`: HTTP 401 or PostgREST's JWT errors (PGRST301, PGRST302):
 * the token is gone. `retry`: everything else: no network, 5xx, a deadlock, the statement timeout.
 */
export function failureOf(error: unknown): Failure {
  void error;
  return notImplemented();
}

// ---- file: apps/web/lib/world.ts ----
// Kept file, extended. The one module that knows the workspace tables' shapes (members, canvases,
// folders, preferences), for reading and for writing. Exports: Role, Ink, Posture, DocState,
// Placement, CanvasEntry, Folder, Preferences, World, FACTORY_PREFERENCES, FRESH_POSTURE, loadWorld,
// landingCanvas, WorldChange, RecordAnswer, RecordOutcome, sendWorldChange.

export type Role = "owner" | "editor" | "viewer";
/** COLLAB-040. */
export type Ink = 0 | 1 | 2 | 3 | 4 | 5;
/** OM-027's per-document state. */
export interface DocState {
  readonly layout?: "doc" | "split" | "map";
  readonly outlineCollapsed?: boolean;
  readonly scroll?: number;
  readonly fullWidth?: boolean;
}
/** OM-027's `view`: one person's posture in one canvas, never seen by anyone else (ACCT-026). */
export interface Posture {
  readonly pan: { readonly x: number; readonly y: number };
  readonly zoom: number;
  readonly openDocId: DocId | null;
  readonly layout: "doc" | "split" | "map";
  readonly libCollapsed: boolean;
  readonly docLibCollapsed: boolean;
  /** DOC-033. */
  readonly fitPending: boolean;
  /** Keyed by DocId. */
  readonly docStates: { readonly [doc: string]: DocState | undefined };
}
/** OM-027: this person's own filing and view of a canvas. Plain upserts, no version (ACCT-052). */
export interface Placement {
  readonly folderId: FolderId | null;
  readonly ord: number;
  /** WS-001: launch restore only; never sorts (OM-030). */
  readonly lastOpened: number;
  readonly view: Posture;
}
/** ACCT-020: what the workspace layer knows about one canvas. */
export interface CanvasEntry {
  readonly id: CanvasId;
  readonly name: string;
  /** The base of a guarded rename (ACCT-052 "the same comparison on name_ver"). */
  readonly nameVersion: Version;
  readonly role: Role;
  readonly ink: Ink;
  /** COLLAB-001: a member or pending invite besides the owner. */
  readonly shared: boolean;
  /** ACCT-020, NEW-37: refreshed each time the Canvases page shows (ACCT-018). */
  readonly questionCount: number;
  readonly placement: Placement;
}
/** OM-029. */
export interface Folder {
  readonly id: FolderId;
  readonly name: string;
  readonly createdAt: number;
  readonly ord: number;
}
/** OM-033. */
export interface QuestionSetup {
  readonly textColor: Color;
  readonly textSize: TextSize;
  readonly bold: boolean;
  readonly align: Align;
  readonly w: number;
  readonly h: number;
}
/** OM-034. */
export interface ShapeSetup {
  readonly textColor: Color;
  readonly textSize: TextSize;
  readonly bold: boolean;
  readonly align: Align;
  readonly borderColor: Color | "none";
  readonly borderStyle: "solid" | "dashed" | "none";
  readonly opacity: number;
  readonly w: number | null;
  readonly h: number | null;
}
/** OM-032: all twelve keys. Tool and posture state, never map content. */
export interface Preferences {
  readonly atHome: boolean;
  readonly curCanvasId: CanvasId | null;
  readonly homeView: "grid" | "list";
  readonly homeLoc: FolderId | null;
  readonly outlineWidth: number;
  readonly outlineWidthDoc: number;
  readonly settings: { readonly showTypeBadge: boolean; readonly grid: boolean };
  readonly qColor: PaletteFill;
  readonly shapeKind: ShapeKind;
  readonly shapeColor: Color | "none";
  readonly qSetup: QuestionSetup;
  readonly shapeSetup: ShapeSetup;
}
/** OM-032: the account's world as the workspace layer loads it (NEW-37). Canvas content is not here. */
export interface World {
  /** Unsorted; OM-030 ordering is derived where it is drawn. */
  readonly canvases: readonly CanvasEntry[];
  readonly folders: readonly Folder[];
  readonly preferences: Preferences;
}
/** ACCT-023. */
export declare const FACTORY_PREFERENCES: Preferences;
/** OM-038, ACCT-024: the posture of a placement that has none. */
export declare const FRESH_POSTURE: Posture;

/**
 * ACCT-020: the workspace layer in one round of requests, parsed at this boundary. Keeps today's
 * `user_id` filter (the members policy also returns co-members' rows) and adds `name_ver`, `ink`,
 * `last_opened` and `view`, the shared flag and the question count (as embedded counts), and the
 * folders' `created_at`. Throws on a transport error or malformed data (ACCT-021). Applies ACCT-023
 * to ACCT-025. Keyset-pages every query past PostgREST's `max_rows = 1000`. Writes nothing.
 * `userId` stays a plain string: it comes straight from the auth session, and the db tests pass it.
 */
export async function loadWorld(client: SupabaseClient, userId: string): Promise<World> {
  void [client, userId];
  return notImplemented();
}
/** WS-001: the canvas to open after load, or null for the Canvases page. */
export function landingCanvas(world: World): CanvasId | null {
  void world;
  return notImplemented();
}

/**
 * Workspace writes. ACCT-010 counts each as an item for debounce. Plain upserts (ACCT-052), except
 * a rename, which is guarded by `name_ver` through the new `rename_canvas`. On no undo stack.
 * Pending like any change (ACCT-062: a canvas deleted offline still deletes).
 */
export type WorldChange =
  | { readonly op: "preferences"; readonly patch: Partial<Preferences> }
  | { readonly op: "placement"; readonly canvas: CanvasId; readonly patch: Partial<Placement> }
  | { readonly op: "folder"; readonly folder: Folder }
  | { readonly op: "deleteFolder"; readonly folder: FolderId }
  | { readonly op: "createCanvas"; readonly canvas: CanvasId; readonly placement: Placement }
  | { readonly op: "renameCanvas"; readonly canvas: CanvasId; readonly name: string }
  | { readonly op: "deleteCanvas"; readonly canvas: CanvasId }
  | { readonly op: "leaveCanvas"; readonly canvas: CanvasId };
export type RecordAnswer =
  /** `nameVersion` comes back for a rename: the base of the next one. */
  | { readonly kind: "accepted"; readonly nameVersion?: Version }
  /** A rename refused because another writer renamed since (ACCT-014, ACCT-016): adopt theirs. */
  | { readonly kind: "conflict"; readonly name: string; readonly nameVersion: Version }
  /** The canvas or membership is gone, or the role forbids it: dropped silently (ACCT-045). */
  | { readonly kind: "gone" };
export type RecordOutcome = { readonly ok: true; readonly answer: RecordAnswer } | { readonly ok: false; readonly failure: Failure };
/**
 * Sends one workspace change: a members update limited to the granted columns (placement), an
 * upsert or delete on folders or preferences, an insert or delete on canvases, or `rename_canvas`.
 * Preferences go as the whole merged record: the column is one jsonb value. Never throws.
 */
export async function sendWorldChange(client: SupabaseClient, writer: WriterId, change: WorldChange, base: Version | null): Promise<RecordOutcome> {
  void [client, writer, change, base];
  return notImplemented();
}

// ---- file: apps/web/lib/items.ts ----
// Kept file, narrowed to the one module that knows the save_items and items-row wire shapes.
// Lint (`no-restricted-imports`) lets only lib/store/** and tests/db/** import it.
// Kept for the db tests unchanged: ItemWrite, ItemRow, WriteResult, RefusalReason, saveItems, newId.
// Added for the store: Stamp, Inbound, parseItemRow, readCanvasItems, OutgoingWrite, Answer,
// Collision, SendOutcome, sendAct.

/** Wire fields of one group: a flat slice of `data`. */
type Fields = JsonObject;
type WireGroups<K extends ItemKind, G> = Partial<Record<GroupOf<K>, G>>;
type Based = { base: Version | null; fields: Fields };

/** The save_items request element (core.sql:143-145). Unchanged in shape; group names now come from ItemGroups. */
export type ItemWrite<K extends ItemKind = ItemKind> =
  | { op: "create"; id: string; kind: K; createKey: string; groups: WireGroups<K, { fields: Fields }> }
  | { op: "update"; id: string; kind: K; groups: WireGroups<K, Based> }
  | { op: "restore"; id: string; kind: K; groups: WireGroups<K, Based> }
  | { op: "delete"; id: string; kind: K };
export type ItemRow = {
  id: string;
  kind: ItemKind;
  data: Fields;
  vers: Record<string, Version>;
  writers: Record<string, string>;
  ver: Version;
  deleted: boolean;
};
/** `conflict`: groups refused by the guard (ACCT-014). Any other unlisted string names a broken uniqueness rule (ACCT-050). */
export type RefusalReason = "conflict" | "id taken" | "deleted" | "missing" | "forbidden" | "invalid" | (string & {});
export type WriteResult = {
  id: string;
  accepted: Record<string, Version>;
  refused: string[];
  reason: RefusalReason | null;
  row: ItemRow | null;
};
/**
 * One call is one act (ACCT-011): one transaction. Kept with today's signature, so the db tests stand.
 * Changed body: the result is checked at runtime instead of cast (boundary-discipline).
 */
export async function saveItems(client: SupabaseClient, canvasId: string, writerId: string, writes: ItemWrite[]): Promise<WriteResult[]> {
  void [client, canvasId, writerId, writes];
  return notImplemented();
}

/** A value with the version and writer that saved it. */
export interface Stamp<V> {
  readonly value: V;
  readonly version: Version;
  readonly writer: WriterId;
}
declare const inbound: unique symbol;
/**
 * What the store learns about one item from the account: a load, a live row, a catch-up, or an
 * answer to one of this tab's writes. Partial: a field that is absent says nothing. Only this
 * module constructs it (the brand), so nothing else can fabricate a remote change.
 */
export type Inbound = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    /** The `deleted` pseudo-group: deletion and restore stamps (ACCT-013). */
    readonly life?: Stamp<boolean>;
    readonly groups: { readonly [G in GroupOf<K>]?: Stamp<GroupValue<K, G>> };
    /** `updated_by`, for "<name> deleted what you were editing" (COLLAB-053). */
    readonly by?: UserId | null;
    readonly [inbound]: true;
  };
}[ItemKind];

/**
 * The boundary for every stored row. `data` that is not an object, an unknown kind, or a group no
 * default can repair is Malformed (ACCT-063). Missing fields default (ACCT-024). A group absent from
 * `vers` (never saved) is absent here and shows its codec's fallback.
 */
export function parseItemRow(raw: unknown): Inbound | Malformed {
  void raw;
  return notImplemented();
}
/**
 * ACCT-027 and every catch-up (ACCT-017): the whole canvas, keyset-paged by id (`id > last`,
 * `limit 1000`) so rows inserted during the read never shift a page. Live rows carry `data`;
 * deleted rows carry only their stamps, so a deletion missed while offline is still learned.
 * Throws on transport errors and on the first Malformed row (ACCT-028).
 */
export async function readCanvasItems(client: SupabaseClient, canvas: CanvasId): Promise<readonly Inbound[]> {
  void [client, canvas];
  return notImplemented();
}

/** A write in domain terms, as the outbox hands it over; encoded here with SCHEMA's codecs. */
export type OutgoingWrite = {
  [K in ItemKind]:
    | {
        readonly op: "create";
        readonly kind: K;
        readonly id: ItemId<K>;
        readonly createKey: CreateKey;
        /** Every group whose value differs from its fallback (see GroupCodec.fallback). */
        readonly groups: { readonly [G in GroupOf<K>]?: GroupValue<K, G> };
      }
    | {
        readonly op: "update";
        readonly kind: K;
        readonly id: ItemId<K>;
        readonly groups: { readonly [G in GroupOf<K>]?: { readonly base: Version; readonly value: GroupValue<K, G> } };
      }
    | { readonly op: "restore"; readonly kind: K; readonly id: ItemId<K> }
    | { readonly op: "delete"; readonly kind: K; readonly id: ItemId<K> };
}[ItemKind];

/** COLLAB-054, OM-016, OM-021: the two structural rules the server enforces (ACCT-054). */
export interface Collision {
  readonly id: ItemId;
  readonly rule: "sectionPerQuestion" | "arrowPerPair";
}
/** The index names map to `Collision.rule` here and nowhere else (why.md, Risk). */
export declare const COLLISION_INDEXES: { readonly one_section_per_question: "sectionPerQuestion"; readonly one_arrow_per_pair: "arrowPerPair" };

/** One write's answer, classified once so the outbox switches on meaning, not on wire strings. */
export type Answer =
  /** reason null: every group (or the deletion stamp) accepted. `row` is null on the wire, so the ack is what was sent plus these versions. */
  | { readonly kind: "accepted"; readonly versions: { readonly [group: string]: Version } }
  /** ACCT-014, ACCT-016: some groups refused; `row` is the stored row after the write. */
  | { readonly kind: "conflict"; readonly versions: { readonly [group: string]: Version }; readonly refused: readonly GroupName[]; readonly row: Inbound }
  /** ACCT-052: a client bug; adopt the stored row; never counts toward the toast. */
  | { readonly kind: "idTaken"; readonly row: Inbound }
  /** `deleted` (someone deleted it) or `missing` (never existed; on a delete, the ACCT-013 no-op). Silent. */
  | { readonly kind: "gone"; readonly row: Inbound | null }
  /** ACCT-045, ACCT-065: role or access lost. Silent. */
  | { readonly kind: "forbidden" }
  /** A broken uniqueness rule (COLLAB-054). A refused create returns no row. */
  | { readonly kind: "collision"; readonly rule: Collision["rule"]; readonly row: Inbound | null }
  /** `invalid` or an unknown constraint: a client bug; drop and log. */
  | { readonly kind: "invalid"; readonly detail: string };

/**
 * A whole-call failure, classified by `failureOf`: `session` stops saving and keeps the pending store
 * (ACCT-043); `retry` backs off (ACCT-041). The client's request timeout exceeds the server's 8 s
 * statement timeout, so a call reported failed cannot land late (no zombie create after a delete).
 */
export type SendOutcome =
  | { readonly ok: true; readonly answers: readonly Answer[] }
  | { readonly ok: false; readonly failure: Failure };

/**
 * Encodes the writes (sorted by id, so concurrent acts lock rows in one order and cannot
 * deadlock), calls saveItems, checks and classifies the answers. Never throws.
 */
export async function sendAct(client: SupabaseClient, canvas: CanvasId, writer: WriterId, writes: readonly OutgoingWrite[]): Promise<SendOutcome> {
  void [client, canvas, writer, writes];
  return notImplemented();
}

// ---- file: apps/web/lib/store/pending.ts ----
// New. Store-internal. Exports: Seq, PendingEntry, EntryBody, SentMark, PendingStore, openPendingStore.
// The one module that knows the IndexedDB layout. Values are stored encoded with SCHEMA and parsed
// back with the same codecs, because IndexedDB is a boundary too (an older app version wrote it).

/** Per tab, rising. With the writer it names one unconfirmed state of one group. */
export type Seq = Brand<number, "Seq">;

/**
 * ACCT-070: one entry per user, scope, item and group, holding the latest unconfirmed state and the
 * base of the first unconfirmed change, never a history. `scope` is the canvas id for items; the
 * workspace records use the scope "world" and the items `preferences`, `placement:<canvas>`,
 * `folder:<id>` and `canvas:<id>` (how.md Q12). A whole-item entry (a create or a deletion) uses
 * the group "*" and replaces the item's group entries in the same transaction (ACCT-071).
 */
export interface PendingEntry {
  readonly user: UserId;
  readonly scope: CanvasId | "world";
  readonly item: string;
  readonly group: GroupName | "*" | string;
  /**
   * The writer whose change this is. A replay sends the entry under it, so a send that landed but
   * whose reply was lost is this writer's own save and the guard exempts it (why.md, Risk).
   */
  readonly writer: WriterId;
  readonly seq: Seq;
  readonly body: EntryBody;
}
export type EntryBody =
  /** ACCT-071: the item whole, every group, fallbacks included. */
  | { readonly op: "create"; readonly kind: ItemKind; readonly createKey: CreateKey; readonly groups: { readonly [group: string]: JsonObject } }
  | { readonly op: "update"; readonly kind: ItemKind; readonly base: Version; readonly value: JsonObject }
  | { readonly op: "delete"; readonly kind: ItemKind }
  | { readonly op: "restore"; readonly kind: ItemKind }
  /** A workspace record (ACCT-010, ACCT-052, ACCT-062): a plain upsert or delete, or a guarded rename. */
  | { readonly op: "record"; readonly change: JsonObject; readonly base: Version | null };
/** What a send carried, so its answer can clear exactly that state and nothing newer (ACCT-072). */
export interface SentMark {
  readonly scope: CanvasId | "world";
  readonly item: string;
  readonly group: string;
  readonly writer: WriterId;
  readonly seq: Seq;
}
export interface PendingStore {
  /** False when IndexedDB is unavailable; the store then lives in memory (ACCT-076). */
  readonly durable: boolean;
  /** This user's entries, parsed; an unparseable entry is dropped and logged. */
  load(user: UserId, scope?: CanvasId): Promise<readonly PendingEntry[]>;
  /** ACCT-071: one readwrite transaction. */
  write(puts: readonly PendingEntry[], removes: readonly SentMark[]): Promise<void>;
  /** ACCT-072: removes each entry only while its writer and seq still match. Idempotent. */
  clear(sent: readonly SentMark[]): Promise<void>;
  /** ACCT-073, ACCT-065: drop entries the server will never take. */
  remove(entries: readonly PendingEntry[]): Promise<void>;
  /** ACCT-061, ACCT-074: keep only `keep`'s entries; `null` empties the store. */
  purge(keep: UserId | null): Promise<void>;
  close(): void;
}
export async function openPendingStore(): Promise<PendingStore> {
  return notImplemented();
}

// ---- file: apps/web/lib/store/live.ts ----
// New. Store-internal. Exports: LiveState, LiveFeed, postgresChangesFeed, broadcastFeed, frameBuffer.

export type LiveState = "connecting" | "up" | "down";
/**
 * Live delivery of one canvas's saved rows (ACCT-018, ACCT-055). Transport-neutral: the session
 * gets parsed Inbound rows in frames and a connection state, whichever transport wins (how.md Q14).
 */
export interface LiveFeed {
  open(canvas: CanvasId, deliver: (frame: readonly Inbound[]) => void, state: (s: LiveState) => void): () => void;
}
/** ACCT-055 as written: postgres_changes on `items` filtered by canvas. Needs the publication migration. */
export function postgresChangesFeed(client: SupabaseClient): LiveFeed {
  void client;
  return notImplemented();
}
/** NEW-72's proposal: a trigger broadcasts each saved row on a private channel per canvas. */
export function broadcastFeed(client: SupabaseClient): LiveFeed {
  void client;
  return notImplemented();
}
/** COLLAB-050: rows delivered in one animation frame land as one same-frame cut. */
export function frameBuffer(deliver: (frame: readonly Inbound[]) => void): { push(row: Inbound): void } {
  void deliver;
  return notImplemented();
}

// ---- file: apps/web/lib/store/sync.ts ----
// New. The per-tab engine: writer id and its lock, one outbox per canvas plus one for workspace
// records, the pending store, backoff, drains and the status. Public exports: Sync, SyncDeps,
// Notice, SaveState, StatusWord, statusWord, startSync. Store-internal exports: internals,
// SyncInternals, CanvasOutbox, RecordOutbox, OutboxSink, LocalWrite, Unconfirmed, ActOutcome, Drain.

export type StatusWord = "saved" | "saving" | "offline";
export interface SaveState {
  /** A change in a debounce window, in flight, or not yet confirmed, in any canvas or the world. */
  readonly unsaved: boolean;
  /** The last write failed and a retry is scheduled (ACCT-041). */
  readonly retrying: boolean;
  /** `navigator.onLine`. */
  readonly online: boolean;
  /** The pending store is IndexedDB, not memory (ACCT-076). */
  readonly durable: boolean;
  /** Saving stopped because the session is gone (ACCT-043). */
  readonly halted: boolean;
}
/**
 * ACCT-040, derived and never stored: OFFLINE when offline, retrying, or the open canvas's live
 * connection is down; SAVING when anything is unsaved; else SAVED. `○ VIEW ONLY` is the UI's,
 * from the role (COLLAB-005).
 */
export function statusWord(save: SaveState, live: LiveState | null): StatusWord {
  void [save, live];
  return notImplemented();
}

/** Things the app turns into toasts or notes. One channel, given to startSync. */
export type Notice =
  /** ACCT-017: once every write of a reconnect or replay is answered; items whose value the server overrode. */
  | { readonly kind: "discarded"; readonly items: number }
  /** ACCT-043: which sign-in note to show. */
  | { readonly kind: "sessionLost"; readonly pending: "kept" | "lost" | "none" };

/** Injected time, so the debounce, the backoff and the DEL-027 settle window run under test without real timers (graft from B). */
export interface Clock {
  now(): number;
  /** Schedules `fn` after `ms`; returns a cancel. */
  after(ms: number, fn: () => void): () => void;
}
export interface SyncDeps {
  readonly client: SupabaseClient;
  readonly session: AuthSession;
  readonly notify: (notice: Notice) => void;
  /** Defaults to Date.now and setTimeout. */
  readonly clock?: Clock;
  /** Defaults to postgresChangesFeed; tests pass an in-memory feed. */
  readonly feed?: LiveFeed;
}

/** Store-internal capabilities, reachable only with the `internals` symbol, which index.ts does not export. */
export const internals: unique symbol = Symbol("sync internals");

/** One per signed-in tab. The app reads its state and ends it; everything else is internal. */
export interface Sync {
  /** For the status word (ACCT-040) and for whether Sign out asks first (ACCT-031: `unsaved`). */
  state(): SaveState;
  subscribe(listener: () => void): () => void;
  /**
   * ACCT-031, ACCT-074: halts saving, empties this user's pending entries, then signs this browser
   * out (local scope). The engine's own auth listener knows this SIGNED_OUT was asked for, so it is
   * never mistaken for a lost session. Also the last step after `delete_account()` (ACCT-032).
   */
  signOut(): Promise<void>;
  /** Unmount (StrictMode runs boot twice, reloads): halts, keeps the pending store, releases the writer lock. Idempotent. */
  stop(): Promise<void>;
  readonly [internals]: SyncInternals;
}

/**
 * Mints this tab's writer id and holds a Web Lock named after it for the tab's life (ACCT-044);
 * opens the pending store, in memory when IndexedDB is refused (ACCT-076); purges every other
 * user's entries (ACCT-061, ACCT-074). Wires, itself: `online` and `offline` (ACCT-017, ACCT-041);
 * `pagehide`, which moves debounce windows into the pending store and tries one last send
 * (ACCT-042); `beforeunload`, armed only while a change sits in a debounce window or anything is
 * unconfirmed with no durable store (ACCT-042, ACCT-076); and auth, so a session lost without
 * sign-out halts saving, keeps the store and notifies `sessionLost` (ACCT-043). Sends nothing
 * until openWorld replays.
 */
export async function startSync(deps: SyncDeps): Promise<Sync> {
  void deps;
  return notImplemented();
}

export interface SyncInternals {
  readonly client: SupabaseClient;
  readonly user: UserId;
  readonly writer: WriterId;
  readonly feed: LiveFeed;
  /** The canvas's outbox, created on first use and kept after its session closes so it can drain. */
  outbox(canvas: CanvasId): CanvasOutbox;
  records(): RecordOutbox;
  /** This tab's writer or one whose orphaned entries it adopted: its saves are never "someone else's". */
  mine(writer: WriterId): boolean;
  /** ACCT-027, ACCT-073: this canvas's entries from this tab or orphaned tabs, into its outbox. Idempotent. */
  adoptFor(canvas: CanvasId): Promise<void>;
  /** ACCT-073: every canvas's entries but `except`'s go to their outboxes; viewer or gone canvases drop. */
  replay(world: World, except: CanvasId | null): Promise<void>;
}

/** An Edit with its item's kind, which the session resolves from what it has received or created. */
export interface LocalWrite {
  readonly kind: ItemKind;
  readonly edit: Edit;
}

/** This tab's unconfirmed state of one item: what the overlay shows (ACCT-027). */
export type Unconfirmed = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    /** create: never confirmed (shown on its own); update: groups over a received item; delete: hidden; restore: shown again. */
    readonly op: "create" | "update" | "delete" | "restore";
    readonly groups: { readonly [G in GroupOf<K>]?: GroupValue<K, G> };
  };
}[ItemKind];

/** Resolves once every write of the act is answered. A feature rarely awaits it. */
export interface ActOutcome {
  /** COLLAB-054: the second add becomes a jump; the second arrow is refused silently. */
  readonly collisions: readonly Collision[];
}

/** A set of writes whose answers end with one discarded-edits toast (ACCT-017, ACCT-073). */
export interface Drain {
  seal(): void;
}

/** What a canvas's outbox needs from the session attached to it. A closed canvas has none. */
export interface OutboxSink {
  /** Acks and refusal rows, as Inbound, for the session's one merge. */
  settle(rows: readonly Inbound[]): void;
  /** ACCT-016: is this group being typed in? Then a refused change is re-sent on top. */
  typingIn(id: ItemId, group: GroupName): boolean;
  /** ACCT-017: re-read the canvas before the backlog goes after a reconnect. */
  catchUp(): Promise<void>;
}

export interface CanvasOutbox {
  readonly canvas: CanvasId;
  overlay(): ReadonlyMap<ItemId, Unconfirmed>;
  /**
   * One act (ACCT-011). Updates the overlay synchronously; gives every item one shared 350 ms
   * deadline (ACCT-010); at the deadline writes the pending entries, then sends.
   *
   * TODO the slot rules, per item:
   *   - base: the received version when the item's first unconfirmed change was made; later
   *     changes keep it (ACCT-071). Writer: this tab's for every change this tab makes.
   *   - in flight: at most one; a later change marks one follow-up with the latest state (ACCT-011).
   *     An act whose items include one in flight waits for it, so the act still goes as one call.
   *   - one writer per call: save_items takes one p_writer (core.sql:147). An adopted slot (a dead
   *     tab's entry, see adopt) keeps that tab's writer and is sent on its own, at once, in a call
   *     under that writer; it never joins this tab's acts. A change this tab makes to an adopted
   *     item waits for that flight like any follow-up and then goes under this tab's writer, based
   *     on the versions the adopted send got. So every call carries exactly one writer.
   *   - create in flight, then an edit: the follow-up is a create re-sent with the same key and the
   *     latest groups if the create's answer was lost, else an update based on its accepted versions.
   *   - delete of a never-sent create: dropped locally (ACCT-013). Of a sent one: a delete follow-up;
   *     `missing` means the create never landed and is the no-op.
   *   - restore of a dropped unsent create: the create comes back with its key (OM-035).
   *   - answer accepted: clear what was sent unless replaced (ACCT-072); settle the ack.
   *   - conflict on a group whose stored writer is mine(): my own earlier save; re-send on top.
   *   - conflict while sink.typingIn: re-send on top with the row's version as base (ACCT-016).
   *   - conflict otherwise: drop the group; count it in the drain only if the row's value differs.
   *   - idTaken, gone, forbidden, collision, invalid: drop the slot; settle the row if any.
   *   - failure retry: back off 2, 4, 8, 16, 32, 60 s, reset by any success (ACCT-041).
   *   - failure session: halt every outbox, notify sessionLost (ACCT-043).
   */
  put(writes: readonly LocalWrite[]): Promise<ActOutcome>;
  /** Pauses sending (not recording) until the returned function runs: loads and catch-ups (ACCT-017). */
  holdSends(): () => void;
  /** Entries from the pending store, with their writer, base and create key (ACCT-071, ACCT-073). Idempotent. */
  adopt(entries: readonly PendingEntry[], drain: Drain | null): void;
  attach(sink: OutboxSink): () => void;
}

/** Workspace records: the same debounce, one-in-flight, pending and retry rules, sent as table writes. */
export interface RecordOutbox {
  overlay(): readonly WorldChange[];
  put(changes: readonly WorldChange[]): void;
}

/**
 * The core state of one outbox slot: one item's unconfirmed changes. Private to sync.ts.
 * Exactly one slot per item; the overlay and the pending entries are both derived from it.
 */
interface Slot {
  readonly id: ItemId;
  readonly kind: ItemKind;
  /** This tab's writer, or the dead tab's for an adopted slot until its flight is answered. */
  writer: WriterId;
  /** The create key while the account has not confirmed the create. */
  createKey: CreateKey | null;
  op: Unconfirmed["op"];
  /** Per group: latest unconfirmed value, its base, and the seq that names this state. */
  groups: Map<GroupName, { value: unknown; base: Version; seq: Seq }>;
  /** ACCT-010: when the slot sends; null when nothing is waiting. */
  dueAt: number | null;
  /** ACCT-011: the slots of one act send in one call. */
  act: number | null;
  /** ACCT-011: the one write in flight, as the marks its answer clears. */
  flight: readonly SentMark[] | null;
  /** ACCT-017: the toast this slot's answer counts toward, if any. */
  drain: Drain | null;
}
export type SlotSketch = Slot; // exported only so the sketch shows the shape; private in the real file

// ---- file: apps/web/lib/store/history.ts ----
// New. Store-internal, pure. Exports: Stack, StepMemo, Step, StepEntry, Knowledge, Stacks,
// STACK_DEPTH, recordStep, planStep, extendRun. Stack and StepMemo are public through index.ts.

/** CANVAS-038, EDIT-080: the canvas's stack, or one document's page stack. */
export type Stack = "canvas" | { readonly page: DocId };
/** What the page needs to put the caret back (EDIT-083). Opaque to the store. */
export type StepMemo = unknown;
/** CANVAS-038, EDIT-080: 80 steps per stack. */
export const STACK_DEPTH = 80;

/**
 * One undo step: for every item and group the act changed, what to write back and the version the
 * act was based on (CANVAS-038). A step is built only from Edits, by recordStep or planStep, and
 * nothing that builds one takes an Inbound.
 */
export interface Step {
  readonly entries: readonly StepEntry[];
  readonly memo: StepMemo;
  /** EDIT-081: an open typing run this step can absorb. */
  readonly run: { readonly field: string; readonly until: "pause" | "release"; readonly lastAt: number; readonly sealed: boolean } | null;
}
export type StepEntry =
  /** Write `change` back unless anyone else saved the group after `basedOn` (CANVAS-040). */
  | { readonly do: "write"; readonly change: SetChange; readonly basedOn: Version }
  /** Undo a creation: delete only while no group was saved by anyone else (CANVAS-040). */
  | { readonly do: "delete"; readonly id: ItemId; readonly basedOn: Version }
  /** Undo a deletion: restore, which only the deleting writer may do (ACCT-013). */
  | { readonly do: "restore"; readonly id: ItemId };

/** What undo reads about the account's copy. */
export interface Knowledge {
  /** The group's received version and the highest version any other writer saved it at. */
  group(id: ItemId, group: GroupName): { readonly version: Version; readonly foreignSince: Version } | undefined;
  /** A set change carrying what the group shows now, to become the inverse entry. */
  shown(id: ItemId, group: GroupName): SetChange | undefined;
  deleted(id: ItemId): boolean;
}

/** The before-values of an act, read from what showed when it was made. */
export function recordStep(edits: readonly Edit[], before: Knowledge, memo: StepMemo, run: Step["run"]): Step {
  void [edits, before, memo, run];
  return notImplemented();
}
/**
 * CANVAS-040, EDIT-082. For each entry: skip it when `group.foreignSince > basedOn` (someone else
 * saved since; their change stands); otherwise emit its write, and an inverse entry based on the
 * received version now. Returns null when nothing is left to apply. Redo is the same function on
 * the redo stack.
 *
 * "Saved since" is "a higher version by another writer", not "the group no longer holds the version
 * the step saved": the two agree whenever another writer is involved, and only this one survives the
 * user's own later undos. basedOn is known when the act is made, so no step is ever updated when a
 * save lands, and the typing clock (EDIT-081) and the save clock (ACCT-010) never have to agree.
 */
export function planStep(step: Step, now: Knowledge): { readonly edits: readonly Edit[]; readonly inverse: Step } | null {
  void [step, now];
  return notImplemented();
}
/** EDIT-081: absorb `next` into `top` when both type in one open, unsealed run within 1 s. Keeps the earliest before-values. */
export function extendRun(top: Step, next: Step, at: number): Step | null {
  void [top, next, at];
  return notImplemented();
}
/** The canvas's stack and each document's page stack (EDIT-084: a page stack survives closing its document). */
export interface Stacks {
  record(stack: Stack, step: Step): void;
  popUndo(stack: Stack): Step | undefined;
  popRedo(stack: Stack): Step | undefined;
  pushUndo(stack: Stack, step: Step): void;
  pushRedo(stack: Stack, step: Step): void;
}

// ---- file: apps/web/lib/store/canvas.ts ----
// New. Public exports: CanvasSession, Field, Grip, FocusOptions, Loss, Removal, Undone, ActReceipt,
// openCanvas, CanvasUnavailable. Store-internal exports: Known, merge.

/** A received group: the stamp, plus the highest version any other writer has saved it at. */
export interface Known<V> extends Stamp<V> {
  /** Joined on every received row, even when its value loses: max over other writers' versions. */
  readonly foreignSince: Version;
}
type ItemRecord = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    readonly life: Known<boolean>;
    readonly groups: { readonly [G in GroupOf<K>]?: Known<GroupValue<K, G>> };
    readonly by: UserId | null;
  };
}[ItemKind];
export type ItemRecordSketch = ItemRecord; // exported only so the sketch shows the shape

/**
 * The one way the account's copy changes, for loads, live rows, catch-ups and answers alike. Per
 * group the higher version wins. The merge is idempotent, commutative and associative, so a row seen
 * twice, rows out of order, and a live row that overlaps the load all converge (make-operations-idempotent).
 * Per-row versions rise in commit order because save_items locks the row before `nextval`.
 */
export function merge(prev: ItemRecordSketch | undefined, row: Inbound, mine: (writer: WriterId) => boolean): ItemRecordSketch {
  void [prev, row, mine];
  // TODO for each group g in row.groups (and for row.life):
  //   value/version/writer := the stamp with the higher version (keep prev on a tie)
  //   foreignSince := max(prev.foreignSince, mine(stamp.writer) ? NO_VERSION : stamp.version)
  //   by := row.by ?? prev.by
  return notImplemented();
}

/** Ends what the person was doing when someone else deleted it (COLLAB-053). */
export interface Removal {
  readonly id: ItemId;
  /** `updated_by` of the deletion. */
  readonly by: UserId | null;
  /** Your own other tab or device did it: end the edit, but never toast about your own act (COLLAB-056). */
  readonly fromYou: boolean;
}
/** Why a hold ended against the holder's will: someone else deleted the item (COLLAB-053), or the role dropped to viewer (COLLAB-019). */
export type Loss = { readonly kind: "deleted"; readonly removal: Removal } | { readonly kind: "readOnly" };
export interface FocusOptions {
  /**
   * The stack the typing lands on. `{ page }`: one step per run, ended by a 1 s pause, seal, release
   * or any other act (EDIT-081). `"canvas"`: one step per focus, the node text commit (CANVAS-039).
   * `"none"`: renames and slide titles (EDIT-085, PRES-013).
   */
  readonly stack: Stack | "none";
  /** The edit ends and its unsent text is discarded; the UI shows the toast for the loss. */
  readonly onLost: (loss: Loss) => void;
}
/** The text field being typed in: holds the group (COLLAB-051) and keeps the typer's text (ACCT-016). */
export interface Field<K extends ItemKind, G extends GroupOf<K>> {
  /** Applies at once and saves on the item's debounce (ACCT-010). */
  edit(value: GroupValue<K, G>): void;
  /** EDIT-081: a caret move by click or arrow key ends the typing step. */
  seal(): void;
  /** Blur: ends the step and the hold; a held remote text shows if nothing was typed after it (COLLAB-051). */
  release(): void;
}
/** A gesture in progress: holds the items whole (COLLAB-051). */
export interface Grip {
  /** Ends the hold and acts; the release saves after whatever was held and stands (ACCT-014). */
  commit(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt;
  cancel(): void;
}
export interface ActReceipt {
  readonly landed: Promise<ActOutcome>;
}
export type Undone = { readonly applied: true; readonly memo: StepMemo } | { readonly applied: false };

/**
 * One open canvas: everything a feature touches inside it. Hides the received layer, the overlay,
 * holds, the undo stacks, the live feed, debounce, versions, the pending store and the network.
 */
export interface CanvasSession {
  readonly id: CanvasId;
  /** Live: COLLAB-019 changes it; a viewer's session refuses acts (COLLAB-003). */
  role(): Role;
  view(): CanvasView;
  subscribe(listener: () => void): () => void;
  /**
   * The only write. Applies the changes at once, records one step on `stack` unless "none"
   * (CANVAS-038, EDIT-080), and saves them as one act (ACCT-010 to ACCT-016). Throws on a viewer's
   * session. A new step clears that stack's redo (CANVAS-038). Throws HeldElsewhere when a change
   * names a group this session holds through a Field, or an item it holds through a Grip: those go
   * through `field.edit` and `grip.commit`, so the hold, the ACCT-016 re-send and EDIT-081
   * coalescing cannot be bypassed by mistake (cross-judge, flaw 3).
   */
  act(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt;
  focus<K extends ItemKind, G extends GroupOf<K>>(id: ItemId<K>, group: G, options: FocusOptions): Field<K, G>;
  grip(ids: readonly ItemId[], options: { readonly onLost: (loss: Loss) => void }): Grip;
  /** CANVAS-040, EDIT-082, DEL-023: undoes the newest step that still has something to apply. */
  undo(stack: Stack): Undone;
  redo(stack: Stack): Undone;
  /** Every item someone else deleted, as it lands (COLLAB-053). focus and grip use it for onLost. */
  onRemoved(listener: (removal: Removal) => void): () => void;
  /** ACCT-027: stops live delivery and drops the stacks; the outbox keeps draining. Idempotent. */
  close(): void;
}

/** A programmer error: `act` on a held group or item. Use the Field or Grip that holds it. */
export class HeldElsewhere extends Error {}
export class CanvasUnavailable extends Error {
  constructor(readonly canvas: CanvasId) {
    super(`canvas ${canvas} is not in this account's world`);
  }
}
/** A newer openCanvas replaced this one: StrictMode's second effect run, or a quick canvas switch. Ignore it. */
export class CanvasSuperseded extends Error {}
export function isSuperseded(cause: unknown): cause is CanvasSuperseded {
  void cause;
  return notImplemented();
}

/**
 * ACCT-027, ACCT-028, WS-003, WS-006: enter a canvas. See usage.md, call site 2, for the order:
 * stamp entry, new session (fresh stacks), hold this canvas's sends, start live delivery into a
 * buffer, read every row, merge, adopt this canvas's pending entries, flush the buffer, resume sends.
 * One open canvas per tab: a newer call closes the older session and rejects its promise with
 * CanvasSuperseded (graft from C), so the app holds no AbortController. Throws on a failed or
 * malformed read (ACCT-028).
 */
export function openCanvas(world: WorldStore, id: CanvasId): Promise<CanvasSession> {
  return Session.open(world, id);
}

/**
 * The session's class, not exported. Its store-only methods (`#receive`, `#commit`, `#listen`,
 * `#knowledge`) are private at runtime too: only `Session.open` and the closures it hands to the
 * live feed and the outbox can call them. None of them is on CanvasSession.
 */
class Session implements CanvasSession {
  /** The received layer: one record per item this tab has heard of. */
  readonly #received = new Map<ItemId, ItemRecordSketch>();
  /** The held layer: per item, groups snapshotted by focus and grip. */
  readonly #held = new Map<ItemId, { readonly groups: ReadonlySet<GroupName> | "item"; readonly snapshot: unknown; readonly holders: number }>();
  /** Undo and redo, per stack. Written by act, undo and redo only. */
  readonly #stacks: Stacks = notImplemented();
  /** Documents that went empty in a received frame, re-checked after a settle window (DEL-027). */
  readonly #emptied = new Map<DocId, number>();

  private constructor(
    readonly id: CanvasId,
    private readonly world: WorldStore,
    private readonly sync: SyncInternals,
  ) {}

  /** See usage.md, call site 2. */
  static async open(world: WorldStore, id: CanvasId): Promise<CanvasSession> {
    void [world, id];
    // TODO supersede: close the session this world has open, reject its pending open with
    //   CanvasSuperseded, and check after every await that this open is still the current one.
    // TODO also subscribe to `world`: when this canvas's role drops to viewer, end every hold with
    //   onLost and discard unsent changes (COLLAB-019); when the entry leaves the world, close
    //   (COLLAB-020). The role has one owner, the world; the session never copies it.
    return notImplemented();
  }

  /** Derived from the world's entry, never copied (COLLAB-019 changes it live). */
  role(): Role {
    void this.world;
    return notImplemented();
  }
  view(): CanvasView {
    return notImplemented();
  }
  subscribe(listener: () => void): () => void {
    void listener;
    return notImplemented();
  }
  act(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt {
    void [stack, changes, memo];
    // TODO refuse on a viewer's session (COLLAB-003);
    //   seal any open typing run (EDIT-081: "any other act");
    //   unless stack is "none": #stacks.record(stack, recordStep(onStack, this.#knowledge(), memo, null)),
    //   leaving out offStack changes; recording clears that stack's redo (CANVAS-038);
    //   return { landed: this.#commit(changes) }.
    return notImplemented();
  }
  /**
   * The one path from an Edit to the outbox, shared by act, Field.edit, Grip.commit, undo and
   * redo. Resolves each edit's kind from #received or the overlay (a create carries its own);
   * drops a set on an item that is not shown (it cannot be saved); puts the act; rebuilds; emits.
   */
  #commit(edits: readonly Edit[]): Promise<ActOutcome> {
    void edits;
    return notImplemented();
  }
  focus<K extends ItemKind, G extends GroupOf<K>>(id: ItemId<K>, group: G, options: FocusOptions): Field<K, G> {
    void [id, group, options];
    // TODO hold [group] of id; each edit acts through extendRun on options.stack;
    //   ACCT-016 re-send: when the outbox rebases this group on a refusal, also rebase the open
    //   step's entry (before := the row's value, basedOn := its version), so undo restores the
    //   text the typer overwrote, not their own older text.
    return notImplemented();
  }
  grip(ids: readonly ItemId[], options: { readonly onLost: (loss: Loss) => void }): Grip {
    void [ids, options];
    return notImplemented();
  }
  undo(stack: Stack): Undone {
    void stack;
    // TODO see usage.md, section 5: planStep, the DEL-023 check with emptiedDocs(project(...)),
    //   #commit(plan.edits), pushRedo. Inert while read-only (CANVAS-038).
    return notImplemented();
  }
  redo(stack: Stack): Undone {
    void stack;
    return notImplemented();
  }
  onRemoved(listener: (removal: Removal) => void): () => void {
    void listener;
    return notImplemented();
  }
  close(): void {
    notImplemented();
  }

  /** The one entry for received rows. See usage.md, call site 3. Never touches #stacks. */
  #receive(frame: readonly Inbound[]): void {
    void frame;
    // TODO merge each row; rebuild; report removals (COLLAB-053); for owners and editors, note
    //   emptiedDocs(before, after) in #emptied and delete each still-empty doc after a settle window
    //   (live rows of one act can arrive in separate frames) with an act on no stack (DEL-027, NEW-61).
    notImplemented();
  }
  /** Opens the live feed into a buffer that `flush` releases (ACCT-027). Rows go to #receive. */
  #listen(): { flush(): void } {
    return notImplemented();
  }
  /** What undo reads: received versions, foreignSince, and what shows now. */
  #knowledge(): Knowledge {
    return notImplemented();
  }
}
export type SessionSketch = Session; // exported only so the sketch shows the class; private in the real file

// ---- file: apps/web/lib/store/workspace.ts ----
// New. Public exports: WorldStore, enterCanvas, openWorld (WorldChange is re-exported from world.ts).

/** The account's world, as loaded plus this tab's unconfirmed workspace changes. */
export interface WorldStore {
  readonly sync: Sync;
  view(): World;
  subscribe(listener: () => void): () => void;
  act(changes: readonly WorldChange[]): void;
}
/** WS-003: entering sets atHome false and curCanvasId, and stamps lastOpened. Never touches ord. */
export function enterCanvas(canvas: CanvasId, now: number): readonly WorldChange[] {
  void [canvas, now];
  return notImplemented();
}
/**
 * ACCT-020 then ACCT-073: loads the workspace layer, decides WS-001's landing canvas, and replays
 * every pending entry except the landing canvas's, which openCanvas replays after its catch-up.
 * Throws when the load fails (ACCT-021); nothing is replayed or removed then (ACCT-075).
 */
export async function openWorld(sync: Sync): Promise<{ readonly world: WorldStore; readonly landing: CanvasId | null }> {
  void sync;
  return notImplemented();
}

// ---- file: apps/web/lib/store/react.ts ----
// New. Public exports: StoreProvider (a component, omitted here because this sketch has no JSX
// types), useSync, useWorld, useCanvas, useCanvasView, useItem, useStatusWord. Each hook is
// useSyncExternalStore over the matching subscribe/view pair.

export function useSync(): Sync {
  return notImplemented();
}
export function useWorld<T>(select: (world: World) => T): T {
  void select;
  return notImplemented();
}
export function useCanvas(): CanvasSession {
  return notImplemented();
}
export function useCanvasView<T>(select: (view: CanvasView) => T): T {
  void select;
  return notImplemented();
}
export function useItem<K extends ItemKind>(id: ItemId<K>): ItemOf<K> | undefined {
  void id;
  return notImplemented();
}
/** ACCT-040: the canvas level folds in the open canvas's live connection. */
export function useStatusWord(level: "workspace" | "canvas"): StatusWord {
  void level;
  return notImplemented();
}

// ---- file: apps/web/lib/store/index.ts ----
// New. The store's public surface, re-exported; nothing else under lib/store/ may be imported from
// outside it (lint). Exports: startSync, Sync, SyncDeps, Clock, Notice, StatusWord, openWorld, WorldStore,
// WorldChange (from world.ts), enterCanvas, openCanvas, isSuperseded, CanvasSession, CanvasUnavailable,
// CanvasSuperseded, HeldElsewhere, Field, Grip, FocusOptions, Loss, Removal, Undone, ActReceipt, ActOutcome,
// Stack, StepMemo, OrderedList, SlotAt, and the hooks of react.ts.
// Not exported: internals, SyncInternals, outboxes, Slot, LocalWrite, Unconfirmed, Session, merge,
// Inbound, the pending store, the live feed.

// ---- usage checks: the call sites of usage.md, compiled against the sketch ----

declare const canvas: CanvasSession;
declare const question: Question;
declare const inboundRow: Inbound;

export function usageChecks(): void {
  // Call site 1: one field group of one item.
  canvas.act("canvas", [set(question.id, "style", { style: { ...question.style, fill: "#FCE7DA" } })]);
  // @ts-expect-error: frame is a document group, not a node group.
  set(question.id, "frame", { frame: { x: 0, y: 0, w: 1, h: 1 } });
  // @ts-expect-error: a group's value is the group's whole field set.
  set(question.id, "style", { fill: "#FCE7DA" });

  // Typing on the page's stack, and a gesture.
  const doc = mint("doc");
  const field: Field<"node", "text"> = canvas.focus(question.id, "text", { stack: { page: doc }, onLost: () => {} });
  field.edit({ text: "Why do we sleep?" });
  field.release();
  const grip = canvas.grip([question.id], { onLost: () => {} });
  grip.commit("canvas", [set(question.id, "box", { x: 40, y: 40, w: 210, h: 88 })]);

  // A compile-shaped act on no stack: create a document and its section markers in one act.
  const view = canvas.view();
  const created = create("doc", { name: "", createdAt: 0, frame: { x: 0, y: 0, w: 1, h: 1 }, pos: view.slot({ of: "library" }, "first") });
  canvas.act("none", [created, sectionMarker(question.id, created.id, view.slot({ of: "doc", doc: created.id }, "first"))]);
  // A question created on top of the stack, with no key computed by the feature (OM-041, CANVAS-023).
  void view.slot({ of: "stack" }, "last");

  // The dialog's split: the node's deletion on the canvas stack, the rest on none.
  canvas.act("canvas", [remove(question.id), offStack(remove(created.id))]);

  // Call site 3: a received row cannot be acted, so it cannot reach an undo stack.
  // @ts-expect-error: an Inbound is not a Change.
  canvas.act("canvas", [inboundRow]);
  // @ts-expect-error: receive is not on CanvasSession.
  canvas.receive([inboundRow]);

  // Undo.
  const undone = canvas.undo({ page: doc });
  if (undone.applied) void undone.memo;
}
