import type { SupabaseClient } from "@supabase/supabase-js";
import { withStatus } from "@/lib/failure";
import { isMalformed, type CanvasId } from "@/lib/model";
import { parseItem, type ArchiveItem } from "./file";

// NEW-87: what backups, downloads and restores ask of the account. Every call throws when it fails.

/** PostgREST's `max_rows`: a page this full may have been cut, so the read goes on. */
const PAGE = 1000;

/** Every row of a query, keyset-paged by id. */
async function allRows<T extends { id: string }>(page: (after: string | null) => PromiseLike<{ data: T[] | null; error: unknown; status: number }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, status } = await page(rows.at(-1)?.id ?? null);
    if (error) throw withStatus(error, status);
    const got = data ?? [];
    rows.push(...got);
    if (got.length < PAGE) return rows;
  }
}

type ItemRow = Omit<ArchiveItem, "groups"> & { vers: { readonly [group: string]: number } };

/** A canvas's items for a file. An item no restore would accept fails the read, so no such file is ever handed over. */
export async function readItems(client: SupabaseClient, canvas: CanvasId): Promise<ArchiveItem[]> {
  const rows = await allRows<ItemRow>((after) => {
    const q = client.from("items").select("id, kind, data, vers").eq("canvas_id", canvas).eq("deleted", false).order("id").limit(PAGE);
    return after === null ? q : q.gt("id", after);
  });
  return rows.map(({ id, kind, data, vers }) => {
    const item = { id, kind, groups: Object.keys(vers).filter((g) => g !== "deleted"), data };
    const parsed = parseItem(item);
    if (isMalformed(parsed)) throw new Error(`canvas ${canvas} holds a malformed item: ${parsed.malformed}`);
    return item;
  });
}

export interface Backup {
  readonly id: string;
  readonly canvas: CanvasId;
  readonly name: string;
  readonly takenAt: Date;
  readonly questionCount: number;
}
type BackupRow = { id: string; canvas_id: CanvasId; name: string; taken_at: string; question_count: number };

/** Every backup of the person's canvases, newest first, without its items, which can weigh megabytes. */
export async function listBackups(client: SupabaseClient): Promise<Backup[]> {
  const rows = await allRows<BackupRow>((after) => {
    const q = client.from("canvas_backups").select("id, canvas_id, name, taken_at, question_count").order("id").limit(PAGE);
    return after === null ? q : q.gt("id", after);
  });
  return rows
    .map((r) => ({ id: r.id, canvas: r.canvas_id, name: r.name, takenAt: new Date(r.taken_at), questionCount: r.question_count }))
    .sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime());
}

async function made(call: PromiseLike<{ data: unknown; error: unknown; status: number }>): Promise<CanvasId> {
  const { data, error, status } = await call;
  if (error) throw withStatus(error, status);
  return data as CanvasId;
}
/** The canvas that came back: the backup's own when it was gone, else a new one named `copyName`. */
export const restoreBackup = (client: SupabaseClient, backup: string, copyName: string) =>
  made(client.rpc("restore_backup", { p_backup: backup, p_copy_name: copyName }));
export const importCanvas = (client: SupabaseClient, name: string, items: readonly ArchiveItem[]) =>
  made(client.rpc("import_canvas", { p_name: name, p_items: items }));
