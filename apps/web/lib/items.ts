import type { SupabaseClient } from "@supabase/supabase-js";

// ACCT-012: the field groups that save, and win, independently.
export const FIELD_GROUPS = {
  node: ["text", "box", "style", "type", "order"],
  edge: ["ends", "heads", "look"],
  doc: ["name", "place", "frame"],
  block: ["text", "form", "place"],
  slide: ["title", "nodes", "place"],
} as const;

export type ItemKind = keyof typeof FIELD_GROUPS;
export type FieldGroup<K extends ItemKind> = (typeof FIELD_GROUPS)[K][number];
export type Version = number;
type Fields = Record<string, unknown>;

type Groups<K extends ItemKind, G> = Partial<Record<FieldGroup<K>, G>>;
type Based = { base: Version | null; fields: Fields };

export type ItemWrite<K extends ItemKind = ItemKind> =
  | { op: "create"; id: string; kind: K; createKey: string; groups: Groups<K, { fields: Fields }> }
  | { op: "update"; id: string; kind: K; groups: Groups<K, Based> }
  | { op: "restore"; id: string; kind: K; groups: Groups<K, Based> }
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

// One call is one act (ACCT-011): the server applies it in one transaction.
export async function saveItems(
  client: SupabaseClient,
  canvasId: string,
  writerId: string,
  writes: ItemWrite[],
): Promise<WriteResult[]> {
  const { data, error } = await client.rpc("save_items", {
    p_canvas: canvasId,
    p_writer: writerId,
    p_writes: writes,
  });
  if (error) throw error;
  if (!Array.isArray(data) || data.length !== writes.length) {
    throw new Error("save_items returned a malformed result");
  }
  return data as WriteResult[];
}

// OM-035: ids and create keys carry at least 122 random bits.
export const newId = (): string => crypto.randomUUID();
