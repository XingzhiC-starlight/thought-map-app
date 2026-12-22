import { parseItemRow, type Inbound } from "@/lib/items";
import { isMalformed, type ItemKind, type JsonObject, type Malformed } from "@/lib/model";

// NEW-87: the downloaded file, format 1, and the one item shape it shares with a backup's `items` and
// import_canvas's argument (supabase/migrations/20261222224732_backups.sql).

export interface ArchiveItem {
  readonly id: string;
  readonly kind: ItemKind;
  /** The field groups the row had saved: a group is read from `data` only when it is named here. */
  readonly groups: readonly string[];
  readonly data: JsonObject;
}
export interface ArchiveCanvas {
  readonly name: string;
  /** One of the file's folders, or null for none. */
  readonly folderId: string | null;
  readonly items: readonly ArchiveItem[];
}
export interface ArchiveFolder {
  readonly id: string;
  readonly name: string;
}
export interface Archive {
  readonly folders: readonly ArchiveFolder[];
  readonly canvases: readonly ArchiveCanvas[];
}
/** Why a file is refused: not one of ours, from a newer build, or ours but broken. */
export type BadFile = "foreign" | "newer" | "damaged";

// `app` comes first, so a file cut short still reads as ours, only damaged.
const HEAD = '{"app":"thought-map"';
const FORMAT = 1;

export function writeArchive({ folders, canvases }: Archive, now: Date): string {
  return JSON.stringify({ app: "thought-map", format: FORMAT, exportedAt: now.toISOString(), folders, canvases });
}

type Raw = { readonly [key: string]: unknown };
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);

/** Strict and total: one malformed item refuses the whole file, because one malformed row stops a canvas from opening (ACCT-028). */
export function readArchive(text: string): Archive | BadFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return text.startsWith(HEAD) ? "damaged" : "foreign";
  }
  if (!isRecord(raw) || raw.app !== "thought-map") return "foreign";
  if (typeof raw.format === "number" && raw.format > FORMAT) return "newer";
  const { format, folders, canvases } = raw;
  if (format !== FORMAT || !Array.isArray(folders) || !folders.every(isFolder)) return "damaged";
  const known = new Set(folders.map((f) => f.id));
  if (!Array.isArray(canvases) || !canvases.every((c) => isCanvas(c, known))) return "damaged";
  return { folders, canvases };
}
const isFolder = (v: unknown): v is ArchiveFolder => isRecord(v) && typeof v.id === "string" && typeof v.name === "string";
function isCanvas(v: unknown, folders: ReadonlySet<string>): v is ArchiveCanvas {
  if (!isRecord(v) || typeof v.name !== "string" || !Array.isArray(v.items)) return false;
  if (v.folderId !== null && !folders.has(v.folderId as string)) return false;
  return v.items.every((i) => !isMalformed(parseItem(i))) && new Set(v.items.map((i) => i.id)).size === v.items.length;
}

/** An archived item through the boundary parser of every stored row, with stand-in versions and writers. */
export function parseItem(raw: unknown): Inbound | Malformed {
  if (!isRecord(raw)) return parseItemRow(raw);
  const { groups } = raw;
  if (!Array.isArray(groups) || !groups.every((g) => typeof g === "string")) return { malformed: `item ${String(raw.id)}: groups is not a list of names` };
  const each = (value: unknown) => Object.fromEntries(groups.map((g) => [g, value]));
  return parseItemRow({ id: raw.id, kind: raw.kind, data: raw.data, vers: each(1), writers: each("file"), deleted: false });
}
