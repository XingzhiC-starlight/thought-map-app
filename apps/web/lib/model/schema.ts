import type { DocId, NodeId } from "./ids";
import type { PositionKey } from "./position";

export type Color = string; // "#RRGGBB"; tokens.json owns the values
/** OM-005: the four question fills, the only fills a question may have. */
export type PaletteFill = "#F7D774" | "#FCE7DA" | "#EBE3F0" | "#DDEFE7";
export const PALETTE: readonly PaletteFill[] = ["#F7D774", "#FCE7DA", "#EBE3F0", "#DDEFE7"];
/** OM-004: the 12 node shapes. */
export type ShapeKind =
  | "square" | "rounded" | "circle" | "triangle" | "diamond" | "hexagon"
  | "speech" | "arrow" | "brace" | "braceR" | "oval" | "para";
const SHAPES: readonly ShapeKind[] = [
  "square", "rounded", "circle", "triangle", "diamond", "hexagon",
  "speech", "arrow", "brace", "braceR", "oval", "para",
];
export type NodeType = "question" | "shape";
/** OM-007: 12, 14, 18, 24 for tool-created nodes; 16 for the factory text node. */
export type TextSize = 12 | 14 | 16 | 18 | 24;
const TEXT_SIZES: readonly TextSize[] = [12, 14, 16, 18, 24];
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
/** OM-004 to OM-008: what a question's style always is. Assembly enforces it (see CanvasView). */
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
const ANCHORS: readonly Anchor[] = ["left", "right", "top", "bottom"];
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
 * NEW-77: where an imported question came from. `source` names the connector instance, `ref` the
 * card's stable id there, `rev` the card revision last applied, and `applied` the fingerprint of the
 * text and answer that import wrote, so the next import can tell whether the map has edited them since.
 * `place` is the card's list whose color the import last gave the question (NEW-78), "" for none yet.
 * `grouped` is whether the import has applied the card's stay in Archive to the question's membership
 * (NEW-81); an origin saved before reads false, so a question NEW-78 made sage is grouped once.
 * `was` is the list the card was in before it last went into Archive, where NEW-86 sends it back when
 * its question leaves the map's archive; "" when unknown or while the card is not in Archive.
 */
export interface Origin {
  readonly source: string;
  readonly ref: string;
  readonly rev: string;
  readonly applied: string;
  readonly place: string;
  readonly grouped: boolean;
  readonly was: string;
}
/** NEW-81: what a document is to the canvas besides its content. */
export type DocRole = "archive";
const DOC_ROLES: readonly DocRole[] = ["archive"];

/**
 * ACCT-012, NEW-28: every item kind, its field groups, and each group's fields. The single source.
 * The item types, the change constructors, FIELD_GROUPS, the wire encoding's key sets and the
 * pending store's group keys all derive from this interface; the SCHEMA table must then supply one
 * codec per group or the build fails.
 *
 * Invariants, checked at compile time below: within a kind no two groups share a `data` key (the
 * server merges every group's fields into one flat object), and no group is named `deleted`
 * (save_items reserves it).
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
    /** NEW-77: written only by an import; optional, so what the map makes never names it, and paste never copies it. */
    origin: { readonly origin?: Origin | null };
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
     * because ACCT-012 gives it no group and every wire key needs one; it is write-once.
     */
    place: { readonly pos: PositionKey; readonly createdAt: number };
    /** FRAME-010. */
    frame: { readonly frame: Rect };
    /** NEW-81: written once, when the archive is made; optional, so an ordinary document stores none. */
    role: { readonly role?: DocRole | null };
  };
  block: {
    /** OM-044: marks save and win with the text. A section marker stores none (OM-019): see GroupCodec.fallback. */
    text: { readonly text: string; readonly marks: readonly Mark[] };
    form: BlockForm;
    /** Owner and position move together, so moving a section is one group's write. */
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
export const ITEM_KINDS: readonly ItemKind[] = ["node", "edge", "doc", "block", "slide"];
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

/** JSON as stored in `items.data`, IndexedDB and wire payloads (ACCT-054: the server never reads it). */
export type Json = string | number | boolean | null | readonly Json[] | JsonObject;
export interface JsonObject {
  readonly [key: string]: Json;
}
/** Data that failed a boundary parse; `reason` goes to the console (ACCT-021, ACCT-028). */
export interface Malformed {
  readonly malformed: string;
}
export function isMalformed(value: unknown): value is Malformed {
  return typeof value === "object" && value !== null && "malformed" in value;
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
   * reading restores the fallback. An arrow's `ends` fallback names no node, and an arrow whose
   * ends are not both shown nodes is not shown (CLIP-011).
   */
  readonly fallback: V;
  /** The flat `data` keys the group owns (every variant's), so flat fields split into groups. */
  readonly keys: readonly string[];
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

// Compile-time checks of the invariants stated on ItemGroups. A violation fails the build.
type IsNever<T> = [T] extends [never] ? true : false;
type Assert<T extends true> = T;
type Overlap<K extends ItemKind> = {
  [G in GroupOf<K>]: KeysOfUnion<ItemGroups[K][G]> & KeysOfUnion<ItemGroups[K][Exclude<GroupOf<K>, G>]>;
}[GroupOf<K>];
export type GroupsAreDisjoint = Assert<IsNever<{ [K in ItemKind]: Overlap<K> }[ItemKind]>>;
export type NoGroupNamedDeleted = Assert<IsNever<Extract<GroupName, "deleted">>>;

// ---- the codecs ----

type Check<T> = (value: Json | undefined, at: string) => T | Malformed;

const bad = (at: string, want: string): Malformed => ({ malformed: `${at} is not ${want}` });

function withFallback<T>(fallback: T, check: (value: Json, at: string) => T | Malformed): Check<T> {
  return (value, at) => (value === undefined ? fallback : check(value, at));
}
const str = (fallback: string): Check<string> =>
  withFallback(fallback, (v, at) => (typeof v === "string" ? v : bad(at, "a string")));
const num = (fallback: number): Check<number> =>
  withFallback(fallback, (v, at) => (typeof v === "number" && Number.isFinite(v) ? v : bad(at, "a number")));
const bool = (fallback: boolean): Check<boolean> =>
  withFallback(fallback, (v, at) => (typeof v === "boolean" ? v : bad(at, "a boolean")));
const oneOf = <T extends string | number>(options: readonly T[], fallback: T): Check<T> =>
  withFallback(fallback, (v, at) =>
    (options as readonly (string | number)[]).includes(v as string | number) ? (v as T) : bad(at, `one of ${options.join(", ")}`),
  );
const isObject = (v: Json | undefined): v is JsonObject => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads the keys of `shape` out of `data`; the first Malformed field wins. */
function fields<T extends object>(data: JsonObject, at: string, shape: { readonly [P in keyof T]: Check<T[P]> }): T | Malformed {
  const out: Partial<T> = {};
  for (const key in shape) {
    const value = shape[key](data[key], at ? `${at}.${key}` : key);
    if (isMalformed(value)) return value;
    out[key] = value;
  }
  return out as T;
}
const nested = <T extends object>(fallback: T, shape: { readonly [P in keyof T]: Check<T[P]> }): Check<T> =>
  withFallback(fallback, (v, at) => (isObject(v) ? fields(v, at, shape) : bad(at, "an object")));

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const colorOrNone = (fallback: Color | "none"): Check<Color | "none"> =>
  withFallback(fallback, (v, at) => (v === "none" || (typeof v === "string" && COLOR.test(v)) ? v : bad(at, "a color")));
const color = (fallback: Color): Check<Color> =>
  withFallback(fallback, (v, at) => (typeof v === "string" && COLOR.test(v) ? v : bad(at, "a color")));

const rect = (fallback: Rect, minW = 0, minH = 0): Check<Rect> =>
  withFallback(fallback, (v, at) => {
    if (!isObject(v)) return bad(at, "a rectangle");
    const r = fields<Rect>(v, at, { x: num(fallback.x), y: num(fallback.y), w: num(fallback.w), h: num(fallback.h) });
    return isMalformed(r) ? r : { ...r, w: Math.max(minW, r.w), h: Math.max(minH, r.h) };
  });

/** OM-037: the minimum node size. CLIP-011 floors to it on read. */
const MIN_NODE: Rect = { x: 0, y: 0, w: 60, h: 36 };

const NODE_STYLE_FALLBACK: NodeStyle = {
  shape: "square", fill: "none", textColor: "#2D2D2D", borderColor: "none", borderStyle: "none",
  textSize: 14, bold: false, align: "center", opacity: 100,
};
const nodeStyle: Check<NodeStyle> = nested<NodeStyle>(NODE_STYLE_FALLBACK, {
  shape: oneOf(SHAPES, "square"),
  fill: colorOrNone("none"),
  textColor: color("#2D2D2D"),
  borderColor: colorOrNone("none"),
  borderStyle: oneOf(["solid", "dashed", "none"] as const, "none"),
  textSize: oneOf(TEXT_SIZES, 14),
  bold: bool(false),
  align: oneOf(["left", "center", "right"] as const, "center"),
  opacity: withFallback(100, (v, at) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : bad(at, "a percent"),
  ),
});

const nodeId: Check<NodeId> = str("") as Check<NodeId>;
const positionKey = (fallback: string): Check<PositionKey> => str(fallback) as Check<PositionKey>;
/** The key an item placed before any order existed takes; ties break by id (OM-041). */
export const UNPLACED = "V" as PositionKey;

/** OM-016: one key for a pair in either orientation. */
export function pairKey(ends: ItemGroups["edge"]["ends"]): string {
  const a = `${ends.a}:${ends.aAnchor}`;
  const b = `${ends.b}:${ends.bAnchor}`;
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

const EDGE_STYLE_FALLBACK: EdgeStyle = { color: "#9A7B4F", thickness: 2, dash: "solid" };
const edgeStyle: Check<EdgeStyle> = nested<EdgeStyle>(EDGE_STYLE_FALLBACK, {
  color: color("#9A7B4F"),
  thickness: oneOf([1, 1.5, 2, 3, 4.5] as const, 2),
  dash: oneOf(["solid", "dashed", "dotted"] as const, "solid"),
});
const bend: Check<{ readonly u: number; readonly v: number } | null> = (v, at) => {
  if (v === undefined || v === null) return null;
  if (!isObject(v) || typeof v.u !== "number" || typeof v.v !== "number") return bad(at, "a bend");
  return { u: v.u, v: v.v };
};

const marks: Check<readonly Mark[]> = withFallback<readonly Mark[]>([], (v, at) => {
  if (!Array.isArray(v)) return bad(at, "a list of marks");
  const out: Mark[] = [];
  for (const [i, m] of v.entries()) {
    const mark = isObject(m)
      ? fields<Mark>(m, `${at}[${i}]`, { start: num(0), end: num(0), kind: oneOf(["bold", "highlight"] as const, "bold") })
      : bad(`${at}[${i}]`, "a mark");
    if (isMalformed(mark)) return mark;
    out.push(mark);
  }
  return out;
});

const blockForm: GroupCodec<BlockForm> = {
  fallback: { kind: "p" },
  keys: ["kind", "nodeId", "list", "depth"],
  parse(data) {
    const kind = oneOf(["h1", "p", "li"] as const, "p")(data.kind, "form.kind");
    if (isMalformed(kind)) return kind;
    if (kind === "h1") {
      const id = nodeId(data.nodeId, "form.nodeId");
      return isMalformed(id) ? id : { kind, nodeId: id };
    }
    if (kind === "p") return { kind };
    const list = oneOf(["ul", "ol"] as const, "ul")(data.list, "form.list");
    if (isMalformed(list)) return list;
    const depth = oneOf([0, 1, 2, 3] as const, 0)(data.depth, "form.depth");
    return isMalformed(depth) ? depth : { kind, list, depth };
  },
  encode(value) {
    return {
      kind: value.kind,
      nodeId: value.kind === "h1" ? value.nodeId : null,
      list: value.kind === "li" ? value.list : null,
      depth: value.kind === "li" ? value.depth : null,
    };
  },
};

const blockOwner: Check<BlockOwner> = withFallback<BlockOwner>({ doc: "" as DocId }, (v, at) => {
  if (!isObject(v)) return bad(at, "an owner");
  if (typeof v.doc === "string") return { doc: v.doc as DocId };
  if (typeof v.answerOf === "string") return { answerOf: v.answerOf as NodeId };
  return bad(at, "a document or a question");
});

const nodeIds: Check<readonly NodeId[]> = withFallback<readonly NodeId[]>([], (v, at) =>
  Array.isArray(v) && v.every((id) => typeof id === "string") ? (v as NodeId[]) : bad(at, "a list of ids"),
);

/** A codec whose value is a flat record of checked fields, encoded as the same keys. */
function flat<V extends object>(fallback: V, shape: { readonly [P in keyof V]: Check<V[P]> }, extra?: (value: V) => JsonObject): GroupCodec<V> {
  return {
    fallback,
    keys: Object.keys(shape),
    parse: (data) => fields<V>(data, "", shape),
    encode: (value) => {
      const out: Record<string, Json> = {};
      for (const key in shape) out[key] = value[key] as unknown as Json;
      return { ...out, ...extra?.(value) } as EncodedGroup<V>;
    },
  };
}

type G<K extends ItemKind, Gr extends GroupOf<K>> = GroupValue<K, Gr>;

/** NEW-77: absent and null both read as null, so a node made on the map stores no origin key (the wire omits the fallback). */
const origin: GroupCodec<G<"node", "origin">> = {
  fallback: { origin: null },
  keys: ["origin"],
  parse(data) {
    const v = data.origin;
    if (v === undefined || v === null) return { origin: null };
    if (!isObject(v)) return bad("origin", "an origin");
    const o = fields<Origin>(v, "origin", { source: str(""), ref: str(""), rev: str(""), applied: str(""), place: str(""), grouped: bool(false), was: str("") });
    return isMalformed(o) ? o : { origin: o };
  },
  encode: ({ origin: o }) => ({ origin: o ? { source: o.source, ref: o.ref, rev: o.rev, applied: o.applied, place: o.place, grouped: o.grouped, was: o.was } : null }),
};
/** NEW-81: a role this build does not know reads as an ordinary document, never as malformed. */
const role: GroupCodec<G<"doc", "role">> = {
  fallback: { role: null },
  keys: ["role"],
  parse: (data) => ({ role: DOC_ROLES.find((r) => r === data.role) ?? null }),
  encode: ({ role: r }) => ({ role: r ?? null }),
};

export const SCHEMA: Schema = {
  node: {
    text: flat<G<"node", "text">>({ text: "" }, { text: str("") }),
    box: {
      fallback: { x: 0, y: 0, w: 210, h: 88 },
      keys: ["x", "y", "w", "h"],
      parse: (data) => rect({ x: 0, y: 0, w: 210, h: 88 }, MIN_NODE.w, MIN_NODE.h)(data, "box"),
      encode: (value) => ({ x: value.x, y: value.y, w: value.w, h: value.h }),
    },
    style: flat<G<"node", "style">>({ style: NODE_STYLE_FALLBACK }, { style: nodeStyle }),
    type: flat<G<"node", "type">>({ type: "question" }, { type: oneOf(["question", "shape"] as const, "question") }),
    order: flat<G<"node", "order">>({ z: UNPLACED }, { z: positionKey(UNPLACED) }),
    origin,
  },
  edge: {
    ends: flat<G<"edge", "ends">>(
      { a: "" as NodeId, aAnchor: "right", b: "" as NodeId, bAnchor: "left" },
      { a: nodeId, aAnchor: oneOf(ANCHORS, "right"), b: nodeId, bAnchor: oneOf(ANCHORS, "left") },
      (value) => ({ pairKey: pairKey(value) }),
    ),
    heads: flat<G<"edge", "heads">>(
      { direction: "single", headEnd: "b" },
      { direction: oneOf(["none", "single", "both"] as const, "single"), headEnd: oneOf(["a", "b"] as const, "b") },
    ),
    look: flat<G<"edge", "look">>(
      { routing: "straight", bend: null, style: EDGE_STYLE_FALLBACK },
      { routing: oneOf(["straight", "curved", "elbow"] as const, "straight"), bend, style: edgeStyle },
    ),
  },
  doc: {
    name: flat<G<"doc", "name">>({ name: "" }, { name: str("") }),
    place: flat<G<"doc", "place">>({ pos: UNPLACED, createdAt: 0 }, { pos: positionKey(UNPLACED), createdAt: num(0) }),
    frame: flat<G<"doc", "frame">>({ frame: { x: 0, y: 0, w: 0, h: 0 } }, { frame: rect({ x: 0, y: 0, w: 0, h: 0 }) }),
    role,
  },
  block: {
    text: flat<G<"block", "text">>({ text: "", marks: [] }, { text: str(""), marks }),
    form: blockForm,
    place: flat<G<"block", "place">>({ owner: { doc: "" as DocId }, pos: UNPLACED }, { owner: blockOwner, pos: positionKey(UNPLACED) }),
  },
  slide: {
    title: flat<G<"slide", "title">>({ title: null }, { title: withFallback<string | null>(null, (v, at) => (v === null || typeof v === "string" ? v : bad(at, "a title"))) }),
    nodes: flat<G<"slide", "nodes">>({ nodeIds: [] }, { nodeIds }),
    place: flat<G<"slide", "place">>({ pos: UNPLACED }, { pos: positionKey(UNPLACED) }),
  },
};

/** ACCT-012's group names, derived: `Object.keys(SCHEMA[kind])`. No hand-kept list remains. */
export const FIELD_GROUPS: { readonly [K in ItemKind]: readonly GroupOf<K>[] } = {
  node: Object.keys(SCHEMA.node) as GroupOf<"node">[],
  edge: Object.keys(SCHEMA.edge) as GroupOf<"edge">[],
  doc: Object.keys(SCHEMA.doc) as GroupOf<"doc">[],
  block: Object.keys(SCHEMA.block) as GroupOf<"block">[],
  slide: Object.keys(SCHEMA.slide) as GroupOf<"slide">[],
};

/** Splits an item's flat fields (ItemFields) into its groups, by each codec's keys. */
export function splitFields<K extends ItemKind>(kind: K, flat: ItemFields<K>): { readonly [G in GroupOf<K>]: GroupValue<K, G> } {
  const out: Record<string, Record<string, unknown>> = {};
  const source = flat as Record<string, unknown>;
  for (const [group, codec] of Object.entries(SCHEMA[kind]) as [string, GroupCodec<unknown>][]) {
    const value: Record<string, unknown> = {};
    for (const key of codec.keys) if (key in source) value[key] = source[key];
    out[group] = value;
  }
  return out as { readonly [G in GroupOf<K>]: GroupValue<K, G> };
}

export function isItemKind(value: unknown): value is ItemKind {
  return typeof value === "string" && (ITEM_KINDS as readonly string[]).includes(value);
}

/** The codec of one group, typed loosely for code that walks groups by name. */
export function codecOf(kind: ItemKind, group: string): GroupCodec<unknown> | undefined {
  return (SCHEMA[kind] as Record<string, GroupCodec<unknown> | undefined>)[group];
}

/** Two group values are the same value: the codecs write every key, so encoded JSON compares. */
export function sameValue(kind: ItemKind, group: string, a: unknown, b: unknown): boolean {
  const codec = codecOf(kind, group);
  if (!codec) return a === b;
  return JSON.stringify(codec.encode(a)) === JSON.stringify(codec.encode(b));
}
