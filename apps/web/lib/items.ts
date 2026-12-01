import type { SupabaseClient } from "@supabase/supabase-js";
import { failureOf, withStatus, type Failure } from "./failure";
import {
  SCHEMA,
  codecOf,
  isItemKind,
  isMalformed,
  newId,
  sameValue,
  type CanvasId,
  type CreateKey,
  type GroupName,
  type GroupOf,
  type GroupValue,
  type ItemId,
  type ItemKind,
  type JsonObject,
  type Malformed,
  type UserId,
  type Version,
  type WriterId,
} from "./model";

// The one module that knows the save_items and items-row wire shapes. Lint lets only lib/store/**
// and tests/db/** import it. Kept for the db tests unchanged: ItemWrite, ItemRow, WriteResult,
// RefusalReason, saveItems, newId.

export { newId };

/** Wire fields of one group: a flat slice of `data`. */
type Fields = JsonObject;
type WireGroups<K extends ItemKind, G> = Partial<Record<GroupOf<K>, G>>;
type Based = { base: Version | null; fields: Fields };

/** The save_items request element. Group names come from ItemGroups. */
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

// `conflict`: some groups were refused under the version guard (ACCT-014).
// Any other string is the name of the uniqueness rule the write broke (ACCT-050).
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

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function checkResult(raw: unknown): WriteResult | null {
  if (!isObject(raw) || typeof raw.id !== "string" || !isObject(raw.accepted) || !Array.isArray(raw.refused)) return null;
  if (raw.reason !== null && typeof raw.reason !== "string") return null;
  if (raw.row !== null && !isObject(raw.row)) return null;
  if (!Object.values(raw.accepted).every((v) => typeof v === "number")) return null;
  if (!raw.refused.every((g) => typeof g === "string")) return null;
  return raw as WriteResult;
}

// One call is one act (ACCT-011): the server applies it in one transaction.
export async function saveItems(
  client: SupabaseClient,
  canvasId: string,
  writerId: string,
  writes: ItemWrite[],
): Promise<WriteResult[]> {
  const { data, error, status } = await client.rpc("save_items", {
    p_canvas: canvasId,
    p_writer: writerId,
    p_writes: writes,
  });
  if (error) throw withStatus(error, status);
  if (!Array.isArray(data) || data.length !== writes.length) {
    throw new Error("save_items returned a malformed result");
  }
  const results = data.map(checkResult);
  if (results.some((r) => r === null)) throw new Error("save_items returned a malformed result");
  return results as WriteResult[];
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

const ROW_COLUMNS = "id, kind, data, vers, writers, ver, deleted, updated_by";

/**
 * The boundary for every stored row. `data` that is not an object, an unknown kind, or a group no
 * default can repair is Malformed (ACCT-063). Missing fields default (ACCT-024). A group absent from
 * `vers` (never saved) is absent here and shows its codec's fallback.
 */
export function parseItemRow(raw: unknown): Inbound | Malformed {
  if (!isObject(raw)) return { malformed: "item row is not an object" };
  const { id, kind, data, vers, writers, deleted, updated_by } = raw;
  if (typeof id !== "string") return { malformed: "item row has no id" };
  if (!isItemKind(kind)) return { malformed: `item ${id} has the unknown kind ${String(kind)}` };
  if (!isObject(data)) return { malformed: `item ${id}: data is not an object` };
  if (!isObject(vers) || !isObject(writers)) return { malformed: `item ${id}: vers or writers is not an object` };
  const stamp = <V>(group: string, value: V): Stamp<V> | Malformed => {
    const version = vers[group];
    const writer = writers[group];
    if (typeof version !== "number") return { malformed: `item ${id}: ${group} has no version` };
    if (typeof writer !== "string") return { malformed: `item ${id}: ${group} has no writer` };
    return { value, version: version as Version, writer: writer as WriterId };
  };
  const groups: Record<string, Stamp<unknown>> = {};
  for (const group of Object.keys(SCHEMA[kind])) {
    if (vers[group] === undefined) continue;
    const value = codecOf(kind, group)!.parse(data as JsonObject);
    if (isMalformed(value)) return { malformed: `item ${id}: ${value.malformed}` };
    const stamped = stamp(group, value);
    if (isMalformed(stamped)) return stamped;
    groups[group] = stamped;
  }
  let life: Stamp<boolean> | undefined;
  if (vers.deleted !== undefined) {
    if (typeof deleted !== "boolean") return { malformed: `item ${id}: deleted is not a boolean` };
    const stamped = stamp("deleted", deleted);
    if (isMalformed(stamped)) return stamped;
    life = stamped;
  }
  const by = updated_by === undefined ? undefined : updated_by === null ? null : typeof updated_by === "string" ? (updated_by as UserId) : undefined;
  return { kind, id, groups, life, by } as unknown as Inbound;
}

/** PostgREST's `max_rows` (supabase/config.toml): a page this full may have been cut, so the read goes on. */
const PAGE = 1000;

/**
 * ACCT-027 and every catch-up (ACCT-017): the whole canvas, keyset-paged by id (`id > last`,
 * `limit 1000`) so rows inserted during the read never shift a page. Deleted rows come too, so a
 * deletion missed while offline is still learned. Throws on transport errors and on the first
 * Malformed row (ACCT-028).
 */
export async function readCanvasItems(client: SupabaseClient, canvas: CanvasId): Promise<readonly Inbound[]> {
  const rows: Inbound[] = [];
  let last: string | null = null;
  for (;;) {
    let query = client.from("items").select(ROW_COLUMNS).eq("canvas_id", canvas).order("id").limit(PAGE);
    if (last !== null) query = query.gt("id", last);
    const { data, error, status } = await query;
    if (error) throw withStatus(error, status);
    const page = data ?? [];
    for (const raw of page) {
      const row = parseItemRow(raw);
      if (isMalformed(row)) throw new Error(`canvas ${canvas} holds a malformed item: ${row.malformed}`);
      rows.push(row);
    }
    if (page.length < PAGE) return rows;
    last = (page[page.length - 1] as { id: string }).id;
  }
}

/** A write in domain terms, as the outbox hands it over; encoded here with SCHEMA's codecs. */
export type OutgoingWrite = {
  [K in ItemKind]:
    | {
        readonly op: "create";
        readonly kind: K;
        readonly id: ItemId<K>;
        readonly createKey: CreateKey;
        /** Every group; the wire omits those equal to their fallback (see GroupCodec.fallback). */
        readonly groups: { readonly [G in GroupOf<K>]?: GroupValue<K, G> };
      }
    | {
        readonly op: "update";
        readonly kind: K;
        readonly id: ItemId<K>;
        readonly groups: { readonly [G in GroupOf<K>]?: { readonly base: Version; readonly value: GroupValue<K, G> } };
      }
    | {
        /** Undoing a deletion, with the groups changed in the same window: save_items un-deletes, then applies them under the guard. */
        readonly op: "restore";
        readonly kind: K;
        readonly id: ItemId<K>;
        readonly groups: { readonly [G in GroupOf<K>]?: { readonly base: Version; readonly value: GroupValue<K, G> } };
      }
    | { readonly op: "delete"; readonly kind: K; readonly id: ItemId<K> };
}[ItemKind];

/** COLLAB-054, OM-016, OM-021: the two structural rules the server enforces (ACCT-054). */
export interface Collision {
  readonly id: ItemId;
  readonly rule: "sectionPerQuestion" | "arrowPerPair";
}
/** The index names map to `Collision.rule` here and nowhere else (why.md, Risk). */
export const COLLISION_INDEXES = {
  one_section_per_question: "sectionPerQuestion",
  one_arrow_per_pair: "arrowPerPair",
} as const;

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
  /**
   * `items_pkey`: a second send of this create overlapped a call still running (a retry, or a replay against a
   * dead tab's send); the row is the landed create. Re-send with the same key: the matching-key path (ACCT-052).
   */
  | { readonly kind: "raced"; readonly row: Inbound | null }
  /** `invalid` or an unknown constraint: a client bug; drop and log. */
  | { readonly kind: "invalid"; readonly detail: string };

/**
 * A whole-call failure, classified by `failureOf`: `session` stops saving and keeps the pending store
 * (ACCT-043); `retry` backs off (ACCT-041).
 */
export type SendOutcome =
  | { readonly ok: true; readonly answers: readonly Answer[] }
  | { readonly ok: false; readonly failure: Failure };

function encodeWrite(write: OutgoingWrite): ItemWrite {
  const { kind, id } = write;
  switch (write.op) {
    case "create": {
      const groups: Record<string, { fields: Fields }> = {};
      for (const [group, value] of Object.entries(write.groups)) {
        const codec = codecOf(kind, group)!;
        if (value === undefined || sameValue(kind, group, value, codec.fallback)) continue;
        groups[group] = { fields: codec.encode(value) };
      }
      return { op: "create", id, kind, createKey: write.createKey, groups };
    }
    case "update":
    case "restore": {
      const groups: Record<string, Based> = {};
      for (const [group, based] of Object.entries(write.groups)) {
        if (based === undefined) continue;
        groups[group] = { base: based.base, fields: codecOf(kind, group)!.encode(based.value) };
      }
      return { op: write.op, id, kind, groups };
    }
    case "delete":
      return { op: "delete", id, kind };
  }
}

function rowOf(result: WriteResult): Inbound | Malformed | null {
  return result.row === null ? null : parseItemRow(result.row);
}

function classify(result: WriteResult): Answer {
  const reason = result.reason;
  if (reason === null) return { kind: "accepted", versions: result.accepted };
  if (reason === "forbidden") return { kind: "forbidden" };
  const row = rowOf(result);
  if (isMalformed(row)) return { kind: "invalid", detail: `${reason}: ${row.malformed}` };
  if (reason === "conflict") {
    if (row === null) return { kind: "invalid", detail: "conflict without a row" };
    return { kind: "conflict", versions: result.accepted, refused: result.refused as GroupName[], row };
  }
  if (reason === "id taken") {
    if (row === null) return { kind: "invalid", detail: "id taken without a row" };
    return { kind: "idTaken", row };
  }
  if (reason === "deleted" || reason === "missing") return { kind: "gone", row };
  if (reason === "items_pkey") return { kind: "raced", row };
  if (Object.hasOwn(COLLISION_INDEXES, reason)) return { kind: "collision", rule: COLLISION_INDEXES[reason as keyof typeof COLLISION_INDEXES], row };
  return { kind: "invalid", detail: reason };
}

/**
 * Encodes the writes (sorted by id, so concurrent acts lock rows in one order and cannot
 * deadlock), calls saveItems, checks and classifies the answers. Never throws.
 */
export async function sendAct(client: SupabaseClient, canvas: CanvasId, writer: WriterId, writes: readonly OutgoingWrite[]): Promise<SendOutcome> {
  const sorted = [...writes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  try {
    const results = await saveItems(client, canvas, writer, sorted.map(encodeWrite));
    const byId = new Map(results.map((r) => [r.id, r]));
    return { ok: true, answers: writes.map((w) => classify(byId.get(w.id)!)) };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}
