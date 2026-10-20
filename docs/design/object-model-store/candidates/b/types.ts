/*
 * Candidate B: the client object model and store layer of Thought Map.
 *
 * One file so it compiles as one unit. Each `// ---- file: ... ----` marker is a module of the
 * module map; in the repo every section imports the names it uses from the sections above it,
 * so the dependency direction is top to bottom. Bodies are `not implemented` or TODO pseudocode.
 *
 * Compile from this folder with
 *   ../../../../../apps/web/node_modules/.bin/tsc --strict --noEmit --target es2022 --module esnext \
 *     --moduleResolution bundler --lib dom,esnext --skipLibCheck types.ts
 */

// The repo spells this `import type { SupabaseClient } from "@supabase/supabase-js"`; the
// relative path only lets this sketch resolve the installed package from the design folder.
import type { SupabaseClient } from "../../../../../apps/web/node_modules/@supabase/supabase-js";

const NOT_IMPLEMENTED = "not implemented";

// ---- file: apps/web/lib/items.ts ----
// KEEP + EXTEND. The save_items wire contract (ACCT-052). Everything the skeleton exports stays
// with its name and shape, so tests/db/save-items.test.ts stands unchanged. Added: UNIQUE_RULES,
// `updatedBy` on ItemRow, and fetchCanvasRows. Only lib/model.ts and lib/store/* import this file.

/** ACCT-012: the field groups that save, and win, independently. The names are the client half of
 *  the save_items contract: the server stamps whatever names it is sent and knows no meanings
 *  (ACCT-054). lib/model.ts owns the meanings and must agree with this list (checked at compile time). */
export const FIELD_GROUPS = {
  node: ["text", "box", "style", "type", "order"],
  edge: ["ends", "heads", "look"],
  doc: ["name", "place", "frame"],
  block: ["text", "form", "place"],
  slide: ["title", "nodes", "place"],
} as const;

export type ItemKind = keyof typeof FIELD_GROUPS;
export type FieldGroup<K extends ItemKind> = (typeof FIELD_GROUPS)[K][number];
/** One global counter (ACCT-066). `number` against bigint is fine below 2^53. */
export type Version = number;
/** The flat `data` object of an items row. Group values are merged into it with `||` (core.sql:234). */
export type Fields = Record<string, unknown>;

type Groups<K extends ItemKind, G> = Partial<Record<FieldGroup<K>, G>>;
type Based = { base: Version | null; fields: Fields };

/** One element of p_writes. A create carries its create key and no base (ACCT-052, ACCT-071). */
export type ItemWrite<K extends ItemKind = ItemKind> =
  | { op: "create"; id: string; kind: K; createKey: string; groups: Groups<K, { fields: Fields }> }
  | { op: "update"; id: string; kind: K; groups: Groups<K, Based> }
  | { op: "restore"; id: string; kind: K; groups: Groups<K, Based> }
  | { op: "delete"; id: string; kind: K };

/** A stored row as save_items returns it on refusal, and as the loader and the live feed deliver
 *  it. `updatedBy` is selected by the loader and the feed; save_items' `row` lacks it. */
export type ItemRow = {
  id: string;
  kind: ItemKind;
  data: Fields;
  vers: Record<string, Version>;
  writers: Record<string, string>;
  ver: Version;
  deleted: boolean;
  updatedBy?: string | null;
};

/** The two uniqueness rules the server enforces (ACCT-050, ACCT-054). These are index names in
 *  supabase/migrations/20261019120000_core.sql; test 10 of save-items.test.ts pins the first, and
 *  a new db test pins the second, so a rename of either index fails the db suite, not a user. */
export const UNIQUE_RULES = ["one_section_per_question", "one_arrow_per_pair"] as const;
export type UniqueRule = (typeof UNIQUE_RULES)[number];

/** `conflict`: some groups were refused under the version guard (ACCT-014). Any other string is
 *  the name of the uniqueness rule the write broke (ACCT-050), or `items_pkey` when two creates of
 *  one id raced. */
export type RefusalReason =
  | "conflict"
  | "id taken"
  | "deleted"
  | "missing"
  | "forbidden"
  | "invalid"
  | (string & {});

export type WriteResult = {
  id: string;
  accepted: Record<string, Version>;
  refused: string[];
  reason: RefusalReason | null;
  row: ItemRow | null;
};

/** One call is one act (ACCT-011): the server applies it in one transaction. Throws on a transport
 *  or session error (the caller classifies, see lib/session.ts); refusals come back per write. */
export async function saveItems(
  client: SupabaseClient,
  canvasId: string,
  writerId: string,
  writes: ItemWrite[],
): Promise<WriteResult[]> {
  void client, canvasId, writerId, writes;
  throw new Error(NOT_IMPLEMENTED); // unchanged in the repo
}

/** OM-035: ids and create keys carry at least 122 random bits. */
export const newId = (): string => crypto.randomUUID();

/** NEW. Every row of one canvas, deleted rows included, paged past PostgREST's max_rows (1000).
 *  One query shape for the first load (ACCT-027) and for catch-up after a reconnect (ACCT-017):
 *  the store applies rows by version, so re-fetching everything is the overlap window taken to
 *  its limit, and no cursor can skip a row that committed late with a lower `ver`. */
export async function fetchCanvasRows(client: SupabaseClient, canvasId: string): Promise<ItemRow[]> {
  void client, canvasId;
  // TODO: select id, kind, data, vers, writers, ver, deleted, updated_by
  //       from items where canvas_id = canvasId, order by ver, .range(from, to) until a short page.
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/model.ts ----
// NEW. The domain: the typed shapes of OM-001 to OM-044, the map from each field group to its
// fields, parsing with defaults at the boundary (ACCT-024, ACCT-063), the derived indexes every
// feature reads, position keys (OM-041), and the Change vocabulary a feature hands to the store.
// Imports from lib/items.ts: FIELD_GROUPS, ItemKind, FieldGroup, Version, Fields, ItemRow, newId.

// Ids and brands (OM-035). Brands make a NodeId and a DocId different types over one string.
export type Brand<T, B extends string> = T & { readonly __brand: B };
export type UserId = Brand<string, "UserId">;
export type CanvasId = Brand<string, "CanvasId">;
export type FolderId = Brand<string, "FolderId">;
/** One per tab, minted at load (ACCT-044). Pending entries remember the writer that made them. */
export type WriterId = Brand<string, "WriterId">;
/** Minted with the item, re-sent unchanged with every send of its create (ACCT-071, FIX-05). */
export type CreateKey = Brand<string, "CreateKey">;
/** A fractional-index string; sorts lexicographically (OM-041). Never an array index. */
export type PositionKey = Brand<string, "PositionKey">;
/** An item id branded with its kind, so `set(node.id, "form", …)` does not compile. */
export type ItemId<K extends ItemKind = ItemKind> = Brand<string, `ItemId:${K}`>;
export type NodeId = ItemId<"node">;
export type EdgeId = ItemId<"edge">;
export type DocId = ItemId<"doc">;
export type BlockId = ItemId<"block">;
export type SlideId = ItemId<"slide">;
export type ItemRef = { [K in ItemKind]: { kind: K; id: ItemId<K> } }[ItemKind];

/** OM-035: the feature mints ids; no create path reuses one. */
export function mintId<K extends ItemKind>(): ItemId<K> {
  return newId() as ItemId<K>;
}
/** ACCT-071: the store mints create keys when it first sends a create. */
export const mintCreateKey = (): CreateKey => newId() as CreateKey;

// Node (OM-001 to OM-009).
export type Hex = `#${string}`;
export type ShapeKind =
  | "square" | "rounded" | "circle" | "triangle" | "diamond" | "hexagon"
  | "speech" | "arrow" | "brace" | "braceR" | "oval" | "para"; // OM-004
export type NodeType = "question" | "shape"; // OM-002
export type Align = "left" | "center" | "right";
/** OM-004 to OM-008. A question's shape, fill, border and opacity are constrained by OM-004 to
 *  OM-008; the constraint is the feature's (Convert, the toolbar), not the type's, because `style`
 *  and `type` are different groups that win independently (ACCT-012) and a row may hold any pair. */
export type NodeStyle = {
  shape: ShapeKind;
  fill: Hex | "none";
  textColor: Hex;
  borderColor: Hex | "none";
  borderStyle: "solid" | "dashed" | "none";
  textSize: number;
  bold: boolean;
  align: Align;
  opacity: number;
};
/** Canvas units, top-left corner (OM-001). */
export type Box = { x: number; y: number; w: number; h: number };

// Edge (OM-011 to OM-016).
export type Anchor = "left" | "right" | "top" | "bottom"; // OM-013
/** Both ends in sorted order (ACCT-050), so both orientations of a pair collide on the server's
 *  one_arrow_per_pair index. It travels in the `ends` group so the index never goes stale. */
export type PairKey = Brand<string, "PairKey">;
export type EdgeEnds = { a: NodeId; aAnchor: Anchor; b: NodeId; bAnchor: Anchor; pairKey: PairKey }; // OM-012
export type EdgeHeads = { direction: "none" | "single" | "both"; headEnd: "a" | "b" };
export type EdgeStyle = { color: Hex; thickness: 1 | 1.5 | 2 | 3 | 4.5; dash: "solid" | "dashed" | "dotted" }; // OM-015
export type Bend = { u: number; v: number }; // ARROW-007
export type EdgeLook = { routing: "straight" | "curved" | "elbow"; bend: Bend | null; style: EdgeStyle };

// Document and blocks (OM-017 to OM-026, OM-044).
/** Half-open ranges into the block's text, sorted, non-overlapping per kind (OM-044). */
export type Mark = { start: number; end: number; kind: "bold" | "highlight" };
/** Who a block belongs to: a document's own blocks (free or frozen, OM-023) or a question's
 *  canonical answer (OM-022). Ownership is explicit, never positional (OM-024). */
export type BlockOwner = { doc: DocId } | { node: NodeId };
/** OM-018, OM-019: an h1 is a pure membership marker holding only the question's id. */
export type BlockForm =
  | { kind: "p" }
  | { kind: "li"; list: "ul" | "ol"; depth: 0 | 1 | 2 | 3 }
  | { kind: "h1"; nodeId: NodeId };

/** The value of each field group, per kind. This table is the single source for what a group
 *  means; GROUP_FIELDS below is derived from it and checked against it. */
export type GroupValues = {
  node: {
    text: { text: string };
    box: Box;
    style: { style: NodeStyle };
    type: { type: NodeType };
    order: { order: PositionKey }; // stacking order (CANVAS-023, OM-041)
  };
  edge: { ends: EdgeEnds; heads: EdgeHeads; look: EdgeLook };
  doc: {
    name: { name: string };
    place: { place: PositionKey; createdAt: number }; // library order (NEW-48); createdAt is immutable (OM-017)
    frame: { frame: Box }; // FRAME-010
  };
  block: {
    text: { text: string; marks: Mark[] }; // OM-044: marks save and win with the text
    form: BlockForm;
    place: { owner: BlockOwner; pos: PositionKey };
  };
  slide: { title: { title: string | null }; nodes: { nodeIds: NodeId[] }; place: { place: PositionKey } }; // OM-043
};
export type GroupValue<K extends ItemKind, G extends FieldGroup<K>> = GroupValues[K][G & keyof GroupValues[K]];

type Assert<T extends true> = T;
type KeysOfUnion<T> = T extends T ? keyof T : never;

/** The groups of GroupValues are exactly FIELD_GROUPS' names, per kind. */
type _GroupsMatch = Assert<
  {
    [K in ItemKind]: [keyof GroupValues[K]] extends [FieldGroup<K>]
      ? [FieldGroup<K>] extends [keyof GroupValues[K]] ? true : false
      : false;
  }[ItemKind]
>;

/** Which `data` keys each group owns. The server merges every group into one flat object
 *  (core.sql:187, 234), so three things are checked at compile time below: every group name is
 *  in FIELD_GROUPS, every key of a group's value is listed, and no key is in two groups of one kind. */
export const GROUP_FIELDS = {
  node: { text: ["text"], box: ["x", "y", "w", "h"], style: ["style"], type: ["type"], order: ["order"] },
  edge: { ends: ["a", "aAnchor", "b", "bAnchor", "pairKey"], heads: ["direction", "headEnd"], look: ["routing", "bend", "style"] },
  doc: { name: ["name"], place: ["place", "createdAt"], frame: ["frame"] },
  block: { text: ["text", "marks"], form: ["kind", "list", "depth", "nodeId"], place: ["owner", "pos"] },
  slide: { title: ["title"], nodes: ["nodeIds"], place: ["place"] },
} as const satisfies { [K in ItemKind]: { [G in FieldGroup<K>]: readonly KeysOfUnion<GroupValue<K, G>>[] } };

type FieldsOf<K extends ItemKind, G extends FieldGroup<K>> =
  (typeof GROUP_FIELDS)[K][G & keyof (typeof GROUP_FIELDS)[K]] extends readonly (infer F)[] ? F : never;
type Uncovered<K extends ItemKind, G extends FieldGroup<K>> = Exclude<KeysOfUnion<GroupValue<K, G>>, FieldsOf<K, G>>;
type _EveryFieldHasAGroup = Assert<
  { [K in ItemKind]: { [G in FieldGroup<K>]: [Uncovered<K, G>] extends [never] ? true : false }[FieldGroup<K>] }[ItemKind]
>;
type Overlap<K extends ItemKind> = {
  [G in FieldGroup<K>]: Extract<FieldsOf<K, G>, FieldsOf<K, Exclude<FieldGroup<K>, G>>>;
}[FieldGroup<K>];
type _NoFieldInTwoGroups = Assert<{ [K in ItemKind]: [Overlap<K>] extends [never] ? true : false }[ItemKind]>;
export type _GroupMapChecks = [_GroupsMatch, _EveryFieldHasAGroup, _NoFieldInTwoGroups];

/** The flat item: the intersection of its groups' values. A block's form stays a union, so
 *  `block.kind === "h1"` narrows to `nodeId` (OM-018). */
export type ItemData<K extends ItemKind> =
  ({ [G in FieldGroup<K>]: (x: GroupValue<K, G>) => void }[FieldGroup<K>]) extends (x: infer I) => void ? I : never;
export type Item<K extends ItemKind> = { readonly id: ItemId<K> } & ItemData<K>;
export type Node = Item<"node">; // OM-001 plus `order`
export type Edge = Item<"edge">; // OM-011 plus `pairKey`
/** OM-017 without `blocks`: a document's blocks are derived (CanvasIndex.ownBlocks, .sections). */
export type Doc = Item<"doc">;
export type Block = Item<"block">; // OM-018 plus `owner` and `pos`
export type Slide = Item<"slide">; // OM-043 plus `place`
export type Marker = Extract<Block, { kind: "h1" }>;

/** OM-012/ACCT-050: the pair key of two ends. Pure. */
export function pairKeyOf(ends: Omit<EdgeEnds, "pairKey">): PairKey {
  void ends;
  throw new Error(NOT_IMPLEMENTED);
}

// Position keys (OM-041).
/** A key strictly between its neighbors; `null` means the open end. Never rewrites a neighbor. */
export function positionBetween(before: PositionKey | null, after: PositionKey | null): PositionKey {
  void before, after;
  throw new Error(NOT_IMPLEMENTED);
}
/** Sort order of OM-041: by key, ties broken by id. */
export function comparePositioned(a: { pos: PositionKey; id: string }, b: { pos: PositionKey; id: string }): number {
  void a, b;
  throw new Error(NOT_IMPLEMENTED);
}

// Parsing at the boundary (ACCT-024, ACCT-063) and serializing for the wire.
export class MalformedRow extends Error {}

/** A row after parsing: typed group values with their versions and writers. The only shape the
 *  store's cells accept; wire rows never reach them. */
export type ParsedRow = {
  [K in ItemKind]: {
    kind: K;
    id: ItemId<K>;
    groups: { [G in FieldGroup<K>]: { value: GroupValue<K, G>; ver: Version; writer: WriterId | null } };
    deleted: { value: boolean; ver: Version; writer: WriterId | null };
    updatedBy: UserId | null;
  };
}[ItemKind];

/** Validates and defaults one row. `data` that is not an object, or an unknown kind, is malformed
 *  (ACCT-063). A missing field takes its default (ACCT-024, CLIP-011); a group never stamped has
 *  version 0 and no writer. Legacy shapes load: frozen blocks (OM-023), zero-section docs (DEL-028),
 *  a question in two documents (OM-040). */
export function parseRow(row: ItemRow): ParsedRow {
  void row;
  throw new Error(NOT_IMPLEMENTED);
}

/** One group's value from a flat `data` object, defaulted. Used by parseRow and by refusal
 *  adoption, which takes the server's row for the refused groups only (ACCT-016). */
export function groupFromFields<K extends ItemKind, G extends FieldGroup<K>>(kind: K, group: G, data: Fields): GroupValue<K, G> {
  void kind, group, data;
  throw new Error(NOT_IMPLEMENTED);
}

/** One group's value as the flat fields the server merges. Nested values (`style`, `bend`,
 *  `frame`, `marks`, `owner`) go whole. A block's `form` writes `null` for the keys the form
 *  lacks (`list`, `depth`, `nodeId`), so `||` leaves no stale key behind when a paragraph becomes
 *  a marker (EDIT-008) and the server's one_section_per_question index reads clean data. */
export function fieldsOf<K extends ItemKind, G extends FieldGroup<K>>(kind: K, group: G, value: GroupValue<K, G>): Fields {
  void kind, group, value;
  throw new Error(NOT_IMPLEMENTED);
}

// What a feature reads.
/** The live content of one canvas: shown values only, deleted items excluded. Replaced wholesale
 *  on every change with copy-on-write per changed item, so `useSyncExternalStore` sees a new
 *  reference and memoized selectors keep the rest. */
export type CanvasContent = {
  readonly nodes: ReadonlyMap<NodeId, Node>;
  readonly edges: ReadonlyMap<EdgeId, Edge>;
  readonly docs: ReadonlyMap<DocId, Doc>;
  readonly blocks: ReadonlyMap<BlockId, Block>;
  readonly slides: ReadonlyMap<SlideId, Slide>;
  /** Built lazily on first access and cached on this content object. */
  readonly index: CanvasIndex;
};

/** The derived views every feature and the store's own rules read. All sorted per OM-041. */
export interface CanvasIndex {
  /** The document's markers in order (OM-021). A legacy document may hold none (DEL-028). */
  sections(doc: DocId): Marker[];
  /** Where a question's one section is (OM-021); a legacy pair (OM-040) reports the first. */
  sectionOf(node: NodeId): { doc: DocId; marker: Marker } | null;
  /** The document's own p/li blocks: free blocks above the first marker, frozen ones below (OM-023). */
  ownBlocks(doc: DocId): Block[];
  /** The canonical answer (OM-022): the node's p/li blocks in order; empty means unanswered. */
  answer(node: NodeId): Block[];
  /** OM-026. */
  answered(node: NodeId): boolean;
  edgesOf(node: NodeId): Edge[];
  readonly docsByPlace: Doc[]; // DOC-002, NEW-48
  readonly slidesByPlace: Slide[]; // OM-043
  readonly nodesByOrder: Node[]; // CANVAS-023
  readonly questionCount: number; // WS-012
}
export function buildIndex(content: Omit<CanvasContent, "index">): CanvasIndex {
  void content;
  throw new Error(NOT_IMPLEMENTED);
}

/** DEL-027, NEW-61: documents whose section count fell from above zero to zero between two
 *  contents. A document already at zero (DEL-028) never qualifies. Pure; the store calls it after
 *  each received frame and after each local act, and deletes the result when the user may edit. */
export function emptiedDocs(before: CanvasIndex, after: CanvasIndex): DocId[] {
  void before, after;
  throw new Error(NOT_IMPLEMENTED);
}

// What a feature writes: the Change vocabulary.
/** A set names the item by its branded id and the group by name; the value type follows. The
 *  store resolves the kind from the id at runtime and rejects a group the kind lacks as a bug. */
export type SetChange = {
  [K in ItemKind]: {
    [G in FieldGroup<K>]: { op: "set"; id: ItemId<K>; group: G; value: GroupValue<K, G> };
  }[FieldGroup<K>];
}[ItemKind];
export type CreateChange = { [K in ItemKind]: { op: "create"; kind: K; item: Item<K> } }[ItemKind];
export type DeleteChange = { op: "delete"; id: ItemId };
export type Change = SetChange | CreateChange | DeleteChange;

export function set<K extends ItemKind, G extends FieldGroup<K>>(id: ItemId<K>, group: G, value: GroupValue<K, G>): Change {
  void id, group, value;
  throw new Error(NOT_IMPLEMENTED);
}
/** ACCT-013: a creation is a save. The item is sent whole, as a create based on no version. */
export function create<K extends ItemKind>(kind: K, item: Item<K>): Change {
  void kind, item;
  throw new Error(NOT_IMPLEMENTED);
}
/** ACCT-013: a deletion is a save; of a never-saved item it is a no-op. */
export function remove(id: ItemId): Change {
  void id;
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/world.ts ----
// EXTEND. The workspace layer: the types of OM-027 to OM-034 as the client holds them, the one-round
// loader of ACCT-020, and the plain writes of ACCT-052's last sentence. Versioned only for the
// canvas name. Imports from lib/items.ts (Version) and lib/model.ts (ids, DocId).

export type Role = "owner" | "editor" | "viewer"; // COLLAB-001
export type Ink = 0 | 1 | 2 | 3 | 4 | 5; // COLLAB-040

/** OM-027: a person's own posture in a canvas. */
export type View = {
  pan: { x: number; y: number };
  zoom: number;
  openDocId: DocId | null;
  layout: "doc" | "split" | "map";
  libCollapsed: boolean;
  docLibCollapsed: boolean; // NEW-47
  fitPending: boolean; // NEW-57
  docStates: Record<string, DocState>;
};
export type DocState = { layout?: "doc" | "split" | "map"; outlineCollapsed?: boolean; scroll?: number; fullWidth?: boolean };
/** OM-038: the fresh-canvas posture; also the default for a placement without a view (ACCT-024). */
export const FRESH_VIEW: View = {
  pan: { x: 60, y: 60 },
  zoom: 0.8,
  openDocId: null,
  layout: "split",
  libCollapsed: false,
  docLibCollapsed: false,
  fitPending: false,
  docStates: {},
};

/** OM-027: the member's own columns of their members row (folder_id, ord, last_opened, view). */
export type Placement = { folderId: FolderId | null; ord: number; lastOpened: number; view: View };

/** ACCT-020: what the Canvases page needs per canvas. No version or writer: the name's guard
 *  fields stay inside the world store, as the canvas store keeps every item's. */
export type CanvasEntry = {
  id: CanvasId;
  name: string;
  role: Role;
  ink: Ink;
  shared: boolean; // COLLAB-001: another member or a pending invite exists
  questionCount: number; // WS-012
  placement: Placement;
};
/** What the loader and the canvases feed deliver: the entry plus the name's guard fields (ACCT-052). */
export type LoadedCanvas = CanvasEntry & { nameVer: Version; nameWriter: WriterId | null };

export type Folder = { id: FolderId; name: string; createdAt: number; ord: number }; // OM-029, NEW-25

/** OM-033. */
export type QSetup = { textColor: Hex; textSize: number; bold: boolean; align: Align; w: number; h: number };
/** OM-034. */
export type ShapeSetup = {
  textColor: Hex;
  textSize: number;
  bold: boolean;
  align: Align;
  borderColor: Hex | "none";
  borderStyle: "solid" | "dashed" | "none";
  opacity: number;
  w: number | null;
  h: number | null;
};
/** OM-032: tool and posture state, never map content. Each top-level key is its own save group
 *  (ACCT-010 lists the record as one item; keys debounce and replay independently, see lib/pending.ts). */
export type Preferences = {
  atHome: boolean;
  curCanvasId: CanvasId | null;
  homeView: "grid" | "list";
  homeLoc: FolderId | null;
  outlineWidth: number;
  outlineWidthDoc: number;
  settings: { showTypeBadge: boolean; grid: boolean }; // CANVAS-034
  qColor: Hex;
  shapeKind: ShapeKind;
  shapeColor: Hex | "none";
  qSetup: QSetup;
  shapeSetup: ShapeSetup;
};
/** ACCT-023. The db test "a new account loads as the empty world" changes its expected literal to this. */
export const FACTORY_PREFERENCES: Preferences = {
  atHome: true,
  curCanvasId: null,
  homeView: "grid",
  homeLoc: null,
  outlineWidth: 172,
  outlineWidthDoc: 240,
  settings: { showTypeBadge: true, grid: true },
  qColor: "#F7D774",
  shapeKind: "square",
  shapeColor: "none",
  qSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", w: 210, h: 88 },
  shapeSetup: { textColor: "#2D2D2D", textSize: 14, bold: false, align: "center", borderColor: "#2D2D2D", borderStyle: "solid", opacity: 100, w: null, h: null },
};

/** OM-032, as the Canvases page reads it from WorldStore.snapshot(). */
export type World = { canvases: CanvasEntry[]; folders: Folder[]; preferences: Preferences };
/** The loader's output: the world with each canvas's guard fields, consumed by WorldStore only. */
export type LoadedWorld = { canvases: LoadedCanvas[]; folders: Folder[]; preferences: Preferences };

/** ACCT-020: the workspace layer in one round. Extended from the skeleton: reads every member row
 *  the policy returns and splits it into the user's own placements (the load-bearing user_id
 *  filter moves into the split) and the shared flag; selects name_ver, name_writer, ink,
 *  last_opened and view; counts question nodes per canvas; applies ACCT-023 to ACCT-025. Throws
 *  on any error or malformed record (ACCT-021). */
export async function loadWorld(client: SupabaseClient, userId: UserId): Promise<LoadedWorld> {
  void client, userId;
  // TODO: Promise.all([members+canvases(name, name_ver, name_writer), folders, preferences, questionCounts]);
  //       paging on members and folders past max_rows.
  throw new Error(NOT_IMPLEMENTED);
}

/** WS-012: question nodes per canvas, one aggregate query (PostgREST count with group by, or a view). */
export async function questionCounts(client: SupabaseClient, canvasIds: CanvasId[]): Promise<ReadonlyMap<CanvasId, number>> {
  void client, canvasIds;
  throw new Error(NOT_IMPLEMENTED);
}

/** ACCT-052, "Canvas-name writes use the same comparison on name_ver". The RPC `rename_canvas`
 *  arrives in a new migration (UPDATE on canvases is revoked, core.sql:121): it refuses when
 *  name_ver > base and name_writer is distinct from the writer, else stamps nextval and the writer.
 *  Returns the accepted version, or the stored name and its guard fields to adopt (COLLAB-062). */
export type RenameResult =
  | { accepted: Version }
  | { refused: { name: string; nameVer: Version; nameWriter: WriterId | null } };
export async function renameCanvas(client: SupabaseClient, canvasId: CanvasId, writer: WriterId, name: string, base: Version): Promise<RenameResult> {
  void client, canvasId, writer, name, base;
  throw new Error(NOT_IMPLEMENTED);
}

/** ACCT-052: plain upserts, unversioned. Each writes only the columns of the patch, so two
 *  devices changing filing and posture do not clobber each other (members has one column each). */
export async function writePlacement(client: SupabaseClient, canvasId: CanvasId, patch: Partial<Placement>): Promise<void> {
  void client, canvasId, patch;
  throw new Error(NOT_IMPLEMENTED);
}
/** The preferences row is one jsonb column; the write sends the whole record the device holds. */
export async function writePreferences(client: SupabaseClient, preferences: Preferences): Promise<void> {
  void client, preferences;
  throw new Error(NOT_IMPLEMENTED);
}
export async function writeFolder(client: SupabaseClient, folder: Folder): Promise<void> {
  void client, folder;
  throw new Error(NOT_IMPLEMENTED);
}
/** DEL-045, WSO-021: the foreign key moves the folder's placements to the root. */
export async function deleteFolder(client: SupabaseClient, id: FolderId): Promise<void> {
  void client, id;
  throw new Error(NOT_IMPLEMENTED);
}
/** WS-014: the client mints the id (OM-035); the trigger adds the owner's member row. */
export async function insertCanvas(client: SupabaseClient, id: CanvasId): Promise<void> {
  void client, id;
  throw new Error(NOT_IMPLEMENTED);
}
/** DEL-043: owner only; cascades. ACCT-062: queued while offline like any save. */
export async function deleteCanvas(client: SupabaseClient, id: CanvasId): Promise<void> {
  void client, id;
  throw new Error(NOT_IMPLEMENTED);
}
/** DEL-047: a member's own non-owner row. */
export async function leaveCanvas(client: SupabaseClient, id: CanvasId): Promise<void> {
  void client, id;
  throw new Error(NOT_IMPLEMENTED);
}
// Sharing (invite, set_role, remove_member, claim_invites) and delete_account (ACCT-053) plug in
// here as further wire functions when they are built; nothing in the store depends on them.

// ---- file: apps/web/lib/session.ts ----
// NEW. The tab's identity and the sorting of thrown save errors. Imports lib/items.ts (newId).

/** ACCT-044, FIX-05: one writer id per tab, minted when the page loads and never stored for new
 *  writes. It is a module constant, so there is exactly one and it cannot be reused after a reload. */
export const writerId: WriterId = newId() as WriterId;

export type Session = { userId: UserId; email: string };

/** ACCT-043's three notes under the sign-in body, decided once from the pending store's state:
 *  `held` (it holds changes), `lost` (changes were pending but the store was unavailable), `none`. */
export type SessionNote = "held" | "lost" | "none";

/** A thrown save_items or PostgREST error is one of two things: the session is gone (ACCT-043:
 *  stop saving, keep the pending store, back to sign-in) or the write should be retried with
 *  backoff (ACCT-041: network and server errors alike, silently). Decided once, here. */
export type SaveFailure = "session" | "retry";
export function classifySaveFailure(error: unknown): SaveFailure {
  void error;
  // TODO: a 401 / JWT expired PostgREST error, or AuthSessionMissingError, is "session"; else "retry".
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/pending.ts ----
// NEW. The holding store of ACCT-070 to ACCT-076: IndexedDB with an in-memory fallback. Never a
// copy of the world (ACCT-007). Imports lib/items.ts, lib/model.ts and lib/world.ts for the shapes.

/** `writer:counter`. A write carries the stamp of the entry it sent; removal is refused when the
 *  stored stamp differs, which is ACCT-072's "unless a newer change has replaced it". Stamps from
 *  different tabs never compare, they only differ. */
export type Stamp = Brand<string, "Stamp">;

type EntryBase = { user: UserId; stamp: Stamp };

/** ACCT-070, ACCT-071: one entry per item, replaced by whichever tab changed it last (ACCT-044).
 *  It holds the latest unconfirmed state of each changed group with the base version that state
 *  was based on, the writer id that made it, and for a never-confirmed item the create key. */
export type ItemEntry = {
  [K in ItemKind]: EntryBase & {
    scope: CanvasId;
    kind: K;
    id: ItemId<K>;
    writer: WriterId;
  } & (
    | { op: "create"; createKey: CreateKey; groups: Partial<Record<FieldGroup<K>, { fields: Fields; base: Version }>> }
    | { op: "update"; groups: Partial<Record<FieldGroup<K>, { fields: Fields; base: Version }>> }
    | { op: "delete" }
  );
}[ItemKind];

/** The unversioned items of ACCT-010: a placement (per canvas), the preferences (per key), a
 *  folder, a canvas's name or its deletion (ACCT-062). */
export type WorldEntry =
  | (EntryBase & { scope: CanvasId; kind: "placement"; id: CanvasId; patch: Partial<Placement> })
  | (EntryBase & { scope: "world"; kind: "preferences"; id: keyof Preferences; value: Preferences[keyof Preferences] })
  | (EntryBase & { scope: "world"; kind: "folder"; id: FolderId } & ({ op: "upsert"; folder: Folder } | { op: "delete" }))
  | (EntryBase & { scope: "world"; kind: "canvas"; id: CanvasId } & (
      | { op: "rename"; name: string; base: Version; writer: WriterId }
      | { op: "delete" }
      | { op: "leave" }
    ));

export type PendingEntry = ItemEntry | WorldEntry;
/** The IndexedDB key: [user, scope, kind, id]. */
export type PendingKey = Pick<PendingEntry, "user" | "scope" | "kind" | "id">;

export function isItemEntry(entry: PendingEntry): entry is ItemEntry {
  return entry.kind in FIELD_GROUPS;
}

export interface PendingStore {
  /** false when IndexedDB is blocked (ACCT-076): entries then live in memory for this tab only. */
  readonly available: boolean;
  /** Replaces the entry with the same key (ACCT-071). Idempotent. */
  put(entry: PendingEntry): Promise<void>;
  /** Removes the entry only while its stamp is still `stamp` (ACCT-072). Idempotent. */
  remove(key: PendingKey, stamp: Stamp): Promise<void>;
  /** Every entry of one user, every scope (ACCT-073). Other users' entries are never returned. */
  read(user: UserId): Promise<PendingEntry[]>;
  /** ACCT-074: sign-out and account deletion. */
  purge(user: UserId): Promise<void>;
  /** ACCT-061, ACCT-074: a different account signed in on this browser. */
  purgeOthers(user: UserId): Promise<void>;
}

/** Opens the database `thought-map-pending`, object store `entries`, key path [user, scope, kind, id].
 *  Resolves to the memory fallback when IndexedDB refuses (ACCT-076); nothing tells the user. */
export async function openPendingStore(): Promise<PendingStore> {
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/live.ts ----
// NEW. Live delivery as the store sees it: a feed of rows for one canvas and its connection
// state. ACCT-055's realtime publication and NEW-72's trigger broadcast are two implementations;
// tests use a third. Imports lib/items.ts (ItemRow) and lib/model.ts (CanvasId).

/** ACCT-040: `down` while reconnecting shows OFFLINE. */
export type LiveState = "live" | "down";
export type Unsubscribe = () => void;

export interface LiveFeed {
  /** ACCT-018: every saved row of the canvas, as it is saved, in commit order. Rows may repeat
   *  and may arrive before the write's own reply; the store applies by version, so both are fine. */
  subscribe(canvasId: CanvasId, onRows: (rows: ItemRow[]) => void, onState: (state: LiveState) => void): Unsubscribe;
}

/** ACCT-055: postgres_changes on items filtered by canvas_id, through the signed-in client so RLS
 *  decides what arrives. The members, canvases and invites feeds (names, roles, sharing) plug in
 *  beside it for the world store when sharing is built. */
export function realtimeFeed(client: SupabaseClient): LiveFeed {
  void client;
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/store/cells.ts ----
// NEW, internal to lib/store (an import from outside the folder fails the lint). The per-item,
// per-group state and the two rules the server also applies, mirrored as pure functions. This file
// does not import store/undo.ts: nothing that applies a row can reach a stack.

/** What the account has confirmed or delivered for one group, as this device knows it.
 *  `foreignVer` is the highest version another writer (another person, or this user's other tab
 *  or device) has put on the group; this device's own saves never raise it. Undo reads it
 *  (CANVAS-040) and the local path never writes it. */
export type Known<T> = { value: T; ver: Version; writer: WriterId | null; foreignVer: Version };

/** The group's local situation. `clean`: shown is known.value. `dirty`: an unconfirmed local edit
 *  with the version it was based on (ACCT-014) and the writer it will be sent under (this tab,
 *  or a replayed entry's). `held`: a remote change arrived while the group was held; shown is the
 *  value from before it, and release makes the group clean (COLLAB-051). A held group that is
 *  edited becomes dirty with base = known.ver, which is ACCT-016's "sent again on top". */
export type GroupState<T> =
  | { tag: "clean" }
  | { tag: "dirty"; shown: T; base: Version; writer: WriterId; stamp: Stamp }
  | { tag: "held"; shown: T };

export type GroupCell<T> = { known: Known<T>; state: GroupState<T> };

/** One item. `deleted` is the server's `deleted` pseudo-group under the same state machine: dirty
 *  with shown `true` is a pending delete, dirty with shown `false` a pending restore. It is never
 *  held: a remote deletion always lands (COLLAB-053). `create` is set from the first local create
 *  until the account confirms it (ACCT-071); while set, every send is a create with that key. */
export type ItemCell = {
  [K in ItemKind]: {
    kind: K;
    id: ItemId<K>;
    groups: { [G in FieldGroup<K>]: GroupCell<GroupValue<K, G>> };
    deleted: GroupCell<boolean>;
    create: CreateKey | null;
  };
}[ItemKind];

export type Release = () => void;

/** core.sql:227-228, the staleness test of an update or restore, as the client can also run it:
 *  a group is refused when the stored version is newer than the base and its writer differs.
 *  The server stays the authority; the client uses this to drop a doomed local edit the moment
 *  the newer version arrives (ACCT-016) and to drop a stale pending entry at load (ACCT-073).
 *  A db test sends the same cases through save_items to pin the mirror. */
export function wouldRefuse(known: Known<unknown>, base: Version, writer: WriterId): boolean {
  return known.ver > base && known.writer !== writer;
}

/** CANVAS-040: a step's group is skipped once anyone else has saved it since the step's fence. */
export function fenced(known: Known<unknown>, fence: Version): boolean {
  return known.foreignVer > fence;
}

/** What a received row did, reported to the caller rather than acted on here. */
export type RemoteEffect = {
  item: ItemRef;
  /** Groups whose shown value changed (a same-frame cut, COLLAB-050). */
  shown: string[];
  /** Local edits dropped because their save would be refused (ACCT-016). The loader counts these
   *  during catch-up (ACCT-017); the live path does not toast online races. */
  dropped: string[];
  /** COLLAB-053: the item was deleted while held. The hold has been released. */
  deletedUnderHold: { by: UserId | null } | null;
};

export type ResultEffect = {
  item: ItemRef;
  /** The pending entry this write carried may be removed (ACCT-072), stamp checked by the store. */
  confirmedStamp: Stamp | null;
  /** Refused groups the device could not keep because the group was not held (ACCT-016). */
  dropped: string[];
  /** Still dirty after the result: a follow-up (ACCT-011) or a held re-send (ACCT-016). */
  resend: boolean;
  /** A uniqueness refusal (COLLAB-054): the local attempt is gone, the feature jumps. */
  refusedUnique: UniqueRule | null;
  /** `conflict` on a replayed entry counts toward the discarded toast (ACCT-073). */
  conflicted: boolean;
};

/** The cells of one canvas. Owns every shown and known value and the hold registry. */
export class Cells {
  constructor(me: WriterId) {
    void me;
  }

  get(id: ItemId): ItemCell | undefined {
    void id;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** The current content; a new object only when something shown changed. */
  content(): CanvasContent {
    throw new Error(NOT_IMPLEMENTED);
  }

  // The local path.

  /** Applies a feature's changes to the shown values and marks the groups dirty under `writer`
   *  with base = known.ver (ACCT-014) and the given stamp. Returns the undo patches: for each set,
   *  the value before, the value after and the fence (known.ver now). A create mints the create key
   *  and sets every group dirty with base 0; a delete of a never-sent create drops the cell
   *  (ACCT-013); otherwise it marks `deleted` dirty. A group the cell's kind lacks is a bug. */
  applyLocal(changes: Change[], writer: WriterId, stamp: Stamp): Patch[] {
    void changes, writer, stamp;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** COLLAB-051. Nested holds on one group count once per release. Release flushes held groups:
   *  a held group becomes clean (the remote value shows); a dirty one stays dirty. */
  hold<K extends ItemKind>(id: ItemId<K>, groups: readonly FieldGroup<K>[]): Release {
    void id, groups;
    throw new Error(NOT_IMPLEMENTED);
  }

  // The remote path. Never touches a stack: this file does not import one.

  /** Applies one parsed row by version. Per group, when row.ver > known.ver: known advances; if
   *  the writer is not me, foreignVer advances; then by state: clean and not held → stays clean
   *  (shown follows); clean and held → held, shown kept; dirty and held → base := known.ver (ACCT-016);
   *  dirty and not held → clean, the edit dropped; held → stays held. An older or equal version
   *  is ignored, which makes echoes, repeats and a full re-fetch idempotent. `deleted` applies
   *  unconditionally when newer; a deletion ends holds (COLLAB-053) and drops dirty groups. An
   *  unknown id creates a cell. */
  applyRemote(row: ParsedRow): RemoteEffect {
    void row;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-073: lays pending entries over loaded content before the first render. Per group,
   *  `wouldRefuse(known, entry.base, entry.writer)` drops the group; a kept group becomes dirty with
   *  the stored base, writer and stamp. A create entry whose item is absent materializes the cell
   *  (with the stored key); present, each group is kept only while known.ver equals the version
   *  the insert stamped (core.sql:225). A deletion entry marks `deleted` dirty unless the item is
   *  already deleted. Returns the entries that nothing of survived, for the toast count. */
  overlay(entries: ItemEntry[]): ReadonlySet<ItemEntry> {
    void entries;
    throw new Error(NOT_IMPLEMENTED);
  }

  // The save path.

  /** One write for the item's dirty groups under one writer: a create while `create` is set
   *  (ACCT-071: whole, every group, the key unchanged), else an update with each group's base;
   *  `deleted` dirty true is a delete, dirty false a restore (CANVAS-040). Null when nothing is
   *  dirty under that writer. The stamp is the newest dirty stamp carried. */
  writeFor(id: ItemId, writer: WriterId): { write: ItemWrite; stamp: Stamp } | null {
    void id, writer;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** Per write result: accepted groups → known = {value sent, accepted version, writer}, clean
   *  unless a newer stamp is dirty (then base := accepted version, a follow-up); `create` cleared.
   *  Refused groups with a row → adopt the row's group (groupFromFields) into known and foreignVer;
   *  held → stay dirty with base := new version (ACCT-016), else clean. `id taken` → adopt the
   *  whole row, clear create and every dirty group (ACCT-052). `deleted` → known.deleted true,
   *  dirty groups dropped (ACCT-013). `missing` on a delete → no-op (ACCT-013). `forbidden`,
   *  `invalid` → dirty groups dropped (ACCT-045). A uniqueness name → a refused create drops the
   *  cell; a refused update or restore adopts the row. */
  applyResult(write: ItemWrite, result: WriteResult): ResultEffect {
    void write, result;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** Items with anything dirty, for the status word and for flush (ACCT-040, ACCT-042). */
  dirtyItems(): ItemRef[] {
    throw new Error(NOT_IMPLEMENTED);
  }
}

// ---- file: apps/web/lib/store/undo.ts ----
// NEW, internal. The two kinds of stack (INV-009): the canvas's and one per document page. Steps are
// patches with fences. This file never sees a row; cells.ts never sees this file.

export type Stack = "canvas" | { page: DocId } | "none";

/** CANVAS-038: per group touched, the value before and after, and the fence: the group's known
 *  version when the act ran. Own saves never raise foreignVer, so an older step stays valid
 *  through the user's own later undos and redos; only another writer's save (foreignVer > fence)
 *  retires a group of a step, lazily, at undo time (CANVAS-040). */
export type SetPatch = {
  [K in ItemKind]: {
    [G in FieldGroup<K>]: {
      op: "set";
      kind: K;
      id: ItemId<K>;
      group: G;
      before: GroupValue<K, G>;
      after: GroupValue<K, G>;
      fence: Version;
    };
  }[FieldGroup<K>];
}[ItemKind];
/** Undo deletes the item only while no group has a foreign version at all (CANVAS-040); redo restores. */
export type CreatePatch = { [K in ItemKind]: { op: "create"; kind: K; id: ItemId<K>; item: Item<K> } }[ItemKind];
/** Undo restores (the one write a deleted item accepts from its deleter, ACCT-013); redo deletes. */
export type DeletePatch = { op: "delete"; item: ItemRef };
export type Patch = SetPatch | CreatePatch | DeletePatch;

export type Step = { patches: Patch[]; coalesce: string | null; endedAt: number };

export const STACK_LIMIT = 80; // CANVAS-038, EDIT-080
export const COALESCE_MS = 1000; // EDIT-081

/** In memory only (CANVAS-041, EDIT-084). A page stack survives closing its document during the
 *  visit; every stack dies with the CanvasStore instance (WS-006). */
export class Stacks {
  /** EDIT-081: a push with the same coalesce key within COALESCE_MS extends the open step,
   *  keeping its first `before` and taking the new `after`. Any push clears that stack's redo. */
  push(stack: Exclude<Stack, "none">, patches: Patch[], coalesce: string | null, now: number): void {
    void stack, patches, coalesce, now;
    throw new Error(NOT_IMPLEMENTED);
  }
  takeUndo(stack: Exclude<Stack, "none">): Step | undefined {
    void stack;
    throw new Error(NOT_IMPLEMENTED);
  }
  takeRedo(stack: Exclude<Stack, "none">): Step | undefined {
    void stack;
    throw new Error(NOT_IMPLEMENTED);
  }
  pushRedo(stack: Exclude<Stack, "none">, step: Step): void {
    void stack, step;
    throw new Error(NOT_IMPLEMENTED);
  }
  pushUndo(stack: Exclude<Stack, "none">, step: Step): void {
    void stack, step;
    throw new Error(NOT_IMPLEMENTED);
  }
  depth(stack: Exclude<Stack, "none">): { undo: number; redo: number } {
    void stack;
    throw new Error(NOT_IMPLEMENTED);
  }
}

/** CANVAS-040, EDIT-082, DEL-023: the write-back of one step in one direction, as changes, or
 *  `drop` when nothing survives the fences or the result would leave a document with no sections.
 *  Pure: reads cells through `get` and the index, writes nothing. */
export function writeBack(
  step: Step,
  direction: "undo" | "redo",
  get: (id: ItemId) => ItemCell | undefined,
  index: CanvasIndex,
): Change[] | "drop" {
  void step, direction, get, index;
  // TODO: set → keep while !fenced(cell.groups[g].known, fence); value = undo ? before : after.
  //       create → undo: delete while every group's known.foreignVer === 0; redo: restore.
  //       delete → undo: restore; redo: delete.
  //       drop when empty or when emptiedDocs(index, indexAfter(changes)).length > 0.
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/lib/store/saver.ts ----
// NEW, internal. Time and the network: the 350 ms window, one write in flight per item with one
// follow-up, acts kept together, backoff, page hide, replay, and the status word. It reads and
// writes cells through their save-path methods and never touches a stack.

export type SaveStatus = "saved" | "saving" | "offline"; // ACCT-040

export const DEBOUNCE_MS = 350; // ACCT-010
export const BACKOFF_SECONDS = [2, 4, 8, 16, 32, 60] as const; // ACCT-041

/** Injected so tests drive time. */
export type Clock = { now(): number; after(ms: number, fn: () => void): () => void };

/** A batch is the items of one act, due DEBOUNCE_MS after the last change to any of them, sent as
 *  one call (ACCT-011). A change to an item already in a batch rejoins that batch; an act touching
 *  items in two batches merges them. An item with a write in flight keeps its batch waiting, so an
 *  act's items never land out of order and at most one follow-up exists per item. */
export type Batch = { items: Set<ItemId>; due: number };

export type SaverDeps = {
  cells: Cells;
  canvasId: CanvasId;
  user: UserId;
  writer: WriterId;
  pending: PendingStore;
  send: (writer: WriterId, writes: ItemWrite[]) => Promise<WriteResult[]>;
  clock: Clock;
  /** Each write's effect, for the store to turn into reactions and a snapshot notification. */
  onEffect: (effect: ResultEffect) => void;
  onSessionLost: () => void;
  /** ACCT-017: catch up before the queued writes go out again. The store's resync(). */
  resync: () => Promise<void>;
};

export class Saver {
  constructor(deps: SaverDeps) {
    void deps;
  }

  /** ACCT-010, ACCT-011: the items of one act join one batch due 350 ms from now. */
  touch(items: ItemId[]): void {
    void items;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** At a batch's tick: for each item, writeFor(id, me) → put the pending entry (ACCT-071, before
   *  the send) → one saveItems call for the batch → applyResult per write → remove each pending
   *  entry whose stamp is unchanged (ACCT-072) → re-touch items whose effect says resend. A
   *  thrown error: "session" → onSessionLost, stop; "retry" → the batch is kept and retried
   *  after BACKOFF_SECONDS[n], n reset by any success (ACCT-041). */
  private tick(batch: Batch): Promise<void> {
    void batch;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-073: the entries the overlay kept, one act per stored writer (creates keep their keys,
   *  deletions delete), sent now, after the catch-up. Resolves to how many writes came back
   *  `conflict`, which is the toast's count; other refusals are silent (ACCT-013, ACCT-045, ACCT-052). */
  replay(entries: ItemEntry[]): Promise<number> {
    void entries;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-042: on page hide, every dirty item goes to the pending store now and one best-effort
   *  call is attempted. */
  flush(): Promise<void> {
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-042: a change exists that the pending store does not hold: inside a window, or anything
   *  dirty while the store is unavailable (ACCT-076). The app arms beforeunload on this. */
  unsafeToLeave(): boolean {
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-040: `offline` while navigator says so, while a retry is scheduled, or while the live
   *  connection is down; else `saving` while any batch, write or replay is open; else `saved`. */
  status(): SaveStatus {
    throw new Error(NOT_IMPLEMENTED);
  }
  liveState(state: LiveState): void {
    void state;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** ACCT-041, ACCT-017: the browser's `online` event resyncs through deps.resync, then retries at once. */
  online(): void {
    throw new Error(NOT_IMPLEMENTED);
  }
  /** Lets batches drain after close(); nothing new is scheduled. */
  detach(): void {
    throw new Error(NOT_IMPLEMENTED);
  }
}

// ---- file: apps/web/lib/store/index.ts ----
// NEW, the public surface of lib/store. CanvasStore composes cells, stacks and saver and is the only
// object a feature holds for canvas content. WorldStore (store/world.ts) is re-exported from here.

/** Everything a store needs from the app. `role` decides whether this device may write and
 *  whether it deletes emptied documents (DEL-027); setRole updates it live (COLLAB-019). */
export type StoreDeps = {
  client: SupabaseClient;
  user: UserId;
  writer: WriterId;
  role: Role;
  pending: PendingStore;
  feed: LiveFeed;
  clock?: Clock;
};

/** What the UI must answer. Delivered through CanvasStore.on. */
export type Reaction =
  | { type: "deletedUnderYou"; item: ItemRef; by: UserId | null } // COLLAB-053
  | { type: "refusedUnique"; item: ItemRef; rule: UniqueRule } // COLLAB-054
  | { type: "discarded"; count: number } // ACCT-017, after a replay or a reconnect; never for online races
  | { type: "sessionLost"; note: SessionNote } // ACCT-043
  | { type: "forbidden" }; // ACCT-045: the access change itself explains; the UI awaits the members feed

export type ActOptions = { coalesce?: string };

export class CanvasStore {
  readonly canvasId: CanvasId;
  private readonly cells: Cells;
  private readonly stacks: Stacks;
  private readonly saver: Saver;
  private unsubscribe: Unsubscribe | null = null;

  constructor(canvasId: CanvasId, deps: StoreDeps) {
    this.canvasId = canvasId;
    this.cells = new Cells(deps.writer);
    this.stacks = new Stacks(); // WS-006, CANVAS-041: fresh with the instance
    this.saver = new Saver({
      cells: this.cells,
      canvasId,
      user: deps.user,
      writer: deps.writer,
      pending: deps.pending,
      send: (writer, writes) => saveItems(deps.client, canvasId, writer, writes),
      clock: deps.clock ?? { now: () => Date.now(), after: () => () => undefined },
      onEffect: (effect) => this.onEffect(effect),
      onSessionLost: () => this.emit({ type: "sessionLost", note: "none" }), // TODO: note from pending.available and dirtyItems()
      resync: () => this.resync(),
    });
  }

  /** ACCT-027: subscribe, then sync with the overlay. Resolves after the overlay, so the first
   *  render shows unconfirmed work. Rejects on a malformed row or a failed fetch (ACCT-028); the
   *  pending store is left untouched (ACCT-075). */
  open(): Promise<void> {
    // TODO: this.unsubscribe = deps.feed.subscribe(this.canvasId, rows => this.receive(rows), s => this.saver.liveState(s));
    //       return this.sync(true);
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-017 on reconnect: the same path without the overlay. The saver calls it from online(). */
  resync(): Promise<void> {
    return this.sync(false);
  }

  /** The one place the discarded count is made (ACCT-017, ACCT-073): re-fetch through receive
   *  (catch-up first), then, on the first open only, overlay this canvas's pending entries and
   *  replay what survived; emit one `discarded` reaction when anything was dropped or refused. */
  private sync(withOverlay: boolean): Promise<void> {
    void withOverlay;
    // TODO: this.receive(await fetchCanvasRows(deps.client, this.canvasId));
    //       if (!withOverlay) return;
    //       const entries = (await deps.pending.read(deps.user)).filter(e => e.scope === this.canvasId && isItemEntry(e));
    //       const dropped = this.cells.overlay(entries);
    //       const refused = await this.saver.replay(entries.filter(e => !dropped.has(e)));
    //       if (dropped.size + refused > 0) this.emit({ type: "discarded", count: dropped.size + refused });
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-027: stops live delivery and holds; in-flight and windowed writes drain in the background. */
  close(): void {
    throw new Error(NOT_IMPLEMENTED);
  }

  private emit(reaction: Reaction): void {
    void reaction;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** Turns a write's effect into reactions (refusedUnique, forbidden) and a snapshot notification. */
  private onEffect(effect: ResultEffect): void {
    void effect;
    throw new Error(NOT_IMPLEMENTED);
  }

  snapshot(): CanvasContent {
    return this.cells.content();
  }
  subscribe(listener: () => void): Unsubscribe {
    void listener;
    throw new Error(NOT_IMPLEMENTED);
  }
  on(listener: (reaction: Reaction) => void): Unsubscribe {
    void listener;
    throw new Error(NOT_IMPLEMENTED);
  }
  status(): SaveStatus {
    return this.saver.status();
  }
  setRole(role: Role): void {
    void role;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** The one write entry for features. Applies the changes to the snapshot now, records one step
   *  on `stack` (CANVAS-038; "none" records nothing), schedules the save (ACCT-010, ACCT-011),
   *  then deletes any document the act emptied (DEL-025) as a further change on no stack. */
  act(stack: Stack, changes: Change[], options: ActOptions = {}): void {
    void stack, changes, options;
    // TODO: const patches = this.cells.applyLocal(changes, me, nextStamp());
    //       if (stack !== "none") this.stacks.push(stack, patches, options.coalesce ?? null, now);
    //       this.saver.touch(itemsOf(changes)); this.notify();
    throw new Error(NOT_IMPLEMENTED);
  }

  /** CANVAS-040, EDIT-082, DEL-023: pops steps until one applies; its write-back is an act on no
   *  stack (ACCT-015), the step moves to the redo stack. Returns whether a step applied. */
  undo(stack: Stack): boolean {
    void stack;
    // TODO: while (step = stacks.takeUndo(stack)) { const c = writeBack(step, "undo", id => cells.get(id), snapshot().index);
    //         if (c === "drop") continue; this.act("none", c); stacks.pushRedo(stack, step); return true; } return false;
    throw new Error(NOT_IMPLEMENTED);
  }
  redo(stack: Stack): boolean {
    void stack;
    throw new Error(NOT_IMPLEMENTED);
  }
  undoDepth(stack: Exclude<Stack, "none">): { undo: number; redo: number } {
    return this.stacks.depth(stack);
  }

  /** COLLAB-051: see Cells.hold. The group list is typed by the id's kind. */
  hold<K extends ItemKind>(id: ItemId<K>, groups: readonly FieldGroup<K>[]): Release {
    return this.cells.hold(id, groups);
  }

  /** The only entry for server rows (ACCT-018). Called by the live feed and by open()/resync();
   *  nothing else. Parses each row (a malformed live row is logged and skipped; a malformed fetched
   *  row fails the load), applies it, emits deletedUnderYou (COLLAB-053), then deletes documents
   *  the frame emptied when this device may edit (DEL-027, NEW-61). The stacks are unreachable from
   *  here: see the module map. */
  receive(rows: ItemRow[]): void {
    void rows;
    // TODO: const before = snapshot().index; for (row of rows) effects.push(cells.applyRemote(parseRow(row)));
    //       for (e of effects) if (e.deletedUnderHold) emit({ type: "deletedUnderYou", item: e.item, by: e.deletedUnderHold.by });
    //       if (role !== "viewer") for (doc of emptiedDocs(before, snapshot().index)) this.act("none", [remove(doc)]);
    //       this.notify();
    throw new Error(NOT_IMPLEMENTED);
  }

  flush(): Promise<void> {
    return this.saver.flush();
  }
  unsafeToLeave(): boolean {
    return this.saver.unsafeToLeave();
  }
}

// ---- file: apps/web/lib/store/world.ts ----
// NEW. The world store: the Canvases page's state and the plain-upsert save lane. Same debounce,
// pending entries and status word as the canvas store; no versions except the canvas name, no
// undo (WS and WSO acts are not undoable). Imports lib/world.ts, lib/pending.ts, store/saver.ts (Clock, SaveStatus).

export type WorldDeps = { client: SupabaseClient; user: UserId; writer: WriterId; pending: PendingStore; clock?: Clock };

export class WorldStore {
  constructor(deps: WorldDeps) {
    void deps;
  }

  /** ACCT-020: claim invites (a seam until ACCT-053 exists), loadWorld in one round, then overlay
   *  and replay this user's world-scoped and placement entries (ACCT-073). Rejects per ACCT-021. */
  load(): Promise<void> {
    throw new Error(NOT_IMPLEMENTED);
  }

  snapshot(): World {
    throw new Error(NOT_IMPLEMENTED);
  }
  subscribe(listener: () => void): Unsubscribe {
    void listener;
    throw new Error(NOT_IMPLEMENTED);
  }
  on(listener: (reaction: Reaction) => void): Unsubscribe {
    void listener;
    throw new Error(NOT_IMPLEMENTED);
  }
  status(): SaveStatus {
    throw new Error(NOT_IMPLEMENTED);
  }

  entry(canvasId: CanvasId): CanvasEntry {
    void canvasId;
    throw new Error(NOT_IMPLEMENTED);
  }
  placement(canvasId: CanvasId): Placement {
    void canvasId;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** WS-003: atHome false, curCanvasId, lastOpened. Never touches ord. */
  enter(canvasId: CanvasId): void {
    void canvasId;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** WS-005: the full view into the placement; WS-007's page location into preferences. */
  leave(canvasId: CanvasId, view: View): void {
    void canvasId, view;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** Each key of the patch is its own pending entry and debounces on its own. */
  setPreferences(patch: Partial<Preferences>): void {
    void patch;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** WS-014, OM-031: client-minted id, first slot of the container, entered by the caller. */
  createCanvas(container: FolderId | null): CanvasId {
    void container;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** ACCT-052's name guard through renameCanvas; a refusal adopts the stored name (COLLAB-062)
   *  unless the rename field is still open (WS-034: hold semantics, the same as a canvas group). */
  renameCanvas(canvasId: CanvasId, name: string): void {
    void canvasId, name;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** DEL-043, ACCT-062: local at once, queued like any save; the canvas's pending entries go with it. */
  deleteCanvas(canvasId: CanvasId): void {
    void canvasId;
    throw new Error(NOT_IMPLEMENTED);
  }
  leaveCanvas(canvasId: CanvasId): void {
    void canvasId;
    throw new Error(NOT_IMPLEMENTED);
  }
  createFolder(name: string): FolderId {
    void name;
    throw new Error(NOT_IMPLEMENTED);
  }
  renameFolder(id: FolderId, name: string): void {
    void id, name;
    throw new Error(NOT_IMPLEMENTED);
  }
  deleteFolder(id: FolderId): void {
    void id;
    throw new Error(NOT_IMPLEMENTED);
  }
  /** WSO: filing and ord of one canvas, or ord of one folder (OM-030, OM-031). */
  file(canvasId: CanvasId, folderId: FolderId | null, ord: number): void {
    void canvasId, folderId, ord;
    throw new Error(NOT_IMPLEMENTED);
  }
  reorderFolder(id: FolderId, ord: number): void {
    void id, ord;
    throw new Error(NOT_IMPLEMENTED);
  }

  /** ACCT-018: names, roles and memberships arrive live anywhere in the app. The canvases and
   *  members feeds plug in here when sharing is built; a name applies by nameVer like a group. */
  receiveCanvas(row: LoadedCanvas): void {
    void row;
    throw new Error(NOT_IMPLEMENTED);
  }

  flush(): Promise<void> {
    throw new Error(NOT_IMPLEMENTED);
  }
  unsafeToLeave(): boolean {
    throw new Error(NOT_IMPLEMENTED);
  }
}

/** ACCT-040: the one word, from the levels that are open. */
export function combineStatus(world: SaveStatus, canvas: SaveStatus | null): SaveStatus {
  void world, canvas;
  throw new Error(NOT_IMPLEMENTED);
}

// ---- file: apps/web/components/App.tsx ----
// EXTEND. Boot, the Screen state and the auth listener stay here; the world store is created here
// and handed to Workspace; the canvas store is created on entry. The `live` guard against
// StrictMode's double effect stays. Shown as types and one function; the JSX is unchanged in kind.

/** ACCT-020, ACCT-021, ACCT-043, WS-001. */
export type Screen =
  | { kind: "loading" }
  | { kind: "signedOut"; note: SessionNote | null } // ACCT-043; null after a plain sign-out
  | { kind: "failed" }
  | { kind: "signedIn"; session: Session; world: WorldStore; canvas: CanvasStore | "failed" | null }; // ACCT-028 per canvas

export type AppDeps = Omit<StoreDeps, "role">;

/** The boot effect, in order. */
export async function boot(client: SupabaseClient, setScreen: (s: Screen) => void): Promise<void> {
  void client, setScreen;
  // TODO: session = getSession(); none → signedOut.
  //       pending = await openPendingStore(); await pending.purgeOthers(session.userId)  (ACCT-061)
  //       deps: { client, user, writer: writerId, pending, feed: realtimeFeed(client) }
  //       world = new WorldStore(deps); await world.load()   (ACCT-020; failure → "failed", pending untouched ACCT-075)
  //       WS-001: preferences.atHome || no entry for curCanvasId → workspace; else enterCanvas(curCanvasId)
  //       onAuthStateChange: SIGNED_OUT by the user → pending.purge(user) (ACCT-074); session gone otherwise → signedOut with note (ACCT-043)
  //       window "online" → stores' online(); document hidden → stores' flush() (ACCT-042);
  //       beforeunload armed while any store's unsafeToLeave().
  throw new Error(NOT_IMPLEMENTED);
}
