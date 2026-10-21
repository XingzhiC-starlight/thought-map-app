import type { SupabaseClient } from "@supabase/supabase-js";
import { failureOf, withStatus, type Failure } from "./failure";
import {
  PALETTE,
  type Align,
  type CanvasId,
  type Color,
  type DocId,
  type FolderId,
  type PaletteFill,
  type ShapeKind,
  type TextSize,
  type Version,
  type WriterId,
} from "./model";

// The one module that knows the workspace tables' shapes (members, canvases, folders,
// preferences, canvas_stats), for reading and for writing. Lint lets only lib/store/** and
// tests/db/** call loadWorld and sendWorldChange; features keep the types.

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

/** ACCT-023, OM-033, OM-034. */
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
/** OM-038, ACCT-024: the posture of a placement that has none. */
export const FRESH_POSTURE: Posture = {
  pan: { x: 60, y: 60 },
  zoom: 0.8,
  openDocId: null,
  layout: "split",
  libCollapsed: false,
  docLibCollapsed: false,
  fitPending: false,
  docStates: {},
};

// ---- parsing the stored records: a wrong-typed field takes its factory value (ACCT-024) ----

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const pick = <T>(value: unknown, fallback: T, ok: (v: unknown) => boolean): T => (ok(value) ? (value as T) : fallback);
const isNum = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const isBool = (v: unknown) => typeof v === "boolean";
const isStrOrNull = (v: unknown) => v === null || typeof v === "string";
const oneOf = (options: readonly unknown[]) => (v: unknown) => options.includes(v);
const LAYOUTS = ["doc", "split", "map"] as const;
const SHAPES = ["square", "rounded", "circle", "triangle", "diamond", "hexagon", "speech", "arrow", "brace", "braceR", "oval", "para"];
const TEXT_SIZES = [12, 14, 16, 18, 24];
const ALIGNS = ["left", "center", "right"];
const COLOR = /^#[0-9A-Fa-f]{6}$/;
const isColor = (v: unknown) => typeof v === "string" && COLOR.test(v);
const isColorOrNone = (v: unknown) => v === "none" || isColor(v);

function parseDocState(raw: unknown): DocState | undefined {
  if (!isRec(raw)) return undefined;
  const out: { -readonly [P in keyof DocState]: DocState[P] } = {};
  if (oneOf(LAYOUTS)(raw.layout)) out.layout = raw.layout as DocState["layout"];
  if (isBool(raw.outlineCollapsed)) out.outlineCollapsed = raw.outlineCollapsed as boolean;
  if (isNum(raw.scroll)) out.scroll = raw.scroll as number;
  if (isBool(raw.fullWidth)) out.fullWidth = raw.fullWidth as boolean;
  return out;
}

export function parsePosture(raw: unknown): Posture {
  if (!isRec(raw)) return FRESH_POSTURE;
  const pan = isRec(raw.pan) ? { x: pick(raw.pan.x, 60, isNum), y: pick(raw.pan.y, 60, isNum) } : FRESH_POSTURE.pan;
  const docStates: Record<string, DocState | undefined> = {};
  if (isRec(raw.docStates)) {
    for (const [doc, state] of Object.entries(raw.docStates)) {
      const parsed = parseDocState(state);
      if (parsed) docStates[doc] = parsed;
    }
  }
  return {
    pan,
    zoom: pick(raw.zoom, FRESH_POSTURE.zoom, isNum),
    openDocId: pick(raw.openDocId, null, isStrOrNull),
    layout: pick(raw.layout, FRESH_POSTURE.layout, oneOf(LAYOUTS)),
    libCollapsed: pick(raw.libCollapsed, false, isBool),
    docLibCollapsed: pick(raw.docLibCollapsed, false, isBool),
    fitPending: pick(raw.fitPending, false, isBool),
    docStates,
  };
}

function parseQuestionSetup(raw: unknown): QuestionSetup {
  const f = FACTORY_PREFERENCES.qSetup;
  if (!isRec(raw)) return f;
  return {
    textColor: pick(raw.textColor, f.textColor, isColor),
    textSize: pick(raw.textSize, f.textSize, oneOf(TEXT_SIZES)),
    bold: pick(raw.bold, f.bold, isBool),
    align: pick(raw.align, f.align, oneOf(ALIGNS)),
    w: pick(raw.w, f.w, isNum),
    h: pick(raw.h, f.h, isNum),
  };
}
function parseShapeSetup(raw: unknown): ShapeSetup {
  const f = FACTORY_PREFERENCES.shapeSetup;
  if (!isRec(raw)) return f;
  const numOrNull = (v: unknown) => v === null || isNum(v);
  return {
    textColor: pick(raw.textColor, f.textColor, isColor),
    textSize: pick(raw.textSize, f.textSize, oneOf(TEXT_SIZES)),
    bold: pick(raw.bold, f.bold, isBool),
    align: pick(raw.align, f.align, oneOf(ALIGNS)),
    borderColor: pick(raw.borderColor, f.borderColor, isColorOrNone),
    borderStyle: pick(raw.borderStyle, f.borderStyle, oneOf(["solid", "dashed", "none"])),
    opacity: pick(raw.opacity, f.opacity, isNum),
    w: pick(raw.w, f.w, numOrNull),
    h: pick(raw.h, f.h, numOrNull),
  };
}

/** ACCT-023: factory preferences for a missing record; a field of the wrong type takes its factory value. */
export function parsePreferences(raw: unknown): Preferences {
  if (raw === undefined || raw === null) return FACTORY_PREFERENCES;
  if (!isRec(raw)) throw new Error("preferences record is not an object");
  const f = FACTORY_PREFERENCES;
  return {
    atHome: pick(raw.atHome, f.atHome, isBool),
    curCanvasId: pick(raw.curCanvasId, null, isStrOrNull),
    homeView: pick(raw.homeView, f.homeView, oneOf(["grid", "list"])),
    homeLoc: pick(raw.homeLoc, null, isStrOrNull),
    outlineWidth: pick(raw.outlineWidth, f.outlineWidth, isNum),
    outlineWidthDoc: pick(raw.outlineWidthDoc, f.outlineWidthDoc, isNum),
    settings: isRec(raw.settings)
      ? { showTypeBadge: pick(raw.settings.showTypeBadge, true, isBool), grid: pick(raw.settings.grid, true, isBool) }
      : f.settings,
    qColor: pick(raw.qColor, f.qColor, oneOf(PALETTE)),
    shapeKind: pick(raw.shapeKind, f.shapeKind, oneOf(SHAPES)),
    shapeColor: pick(raw.shapeColor, f.shapeColor, isColorOrNone),
    qSetup: parseQuestionSetup(raw.qSetup),
    shapeSetup: parseShapeSetup(raw.shapeSetup),
  };
}

// ---- reading ----

/** PostgREST's `max_rows`: a page this full may have been cut, so the read goes on. */
const PAGE = 1000;

/** Every row of a query, keyset-paged on `key`. */
async function allRows<T extends Record<string, unknown>>(
  page: (after: string | null) => PromiseLike<{ data: T[] | null; error: unknown; status: number }>,
  key: string,
): Promise<T[]> {
  const rows: T[] = [];
  let last: string | null = null;
  for (;;) {
    const { data, error, status } = await page(last);
    if (error) throw withStatus(error, status);
    const got = data ?? [];
    rows.push(...got);
    if (got.length < PAGE) return rows;
    last = String(got[got.length - 1][key]);
  }
}

type MemberRow = {
  canvas_id: string;
  role: string;
  ink: number;
  folder_id: string | null;
  ord: number;
  last_opened: number;
  view: unknown;
  canvases: { id: string; name: string; name_ver: number } | { id: string; name: string; name_ver: number }[] | null;
};
type StatsRow = { canvas_id: string; question_count: number; member_count: number };
type FolderRow = { id: string; name: string; ord: number; created_at: number };

/**
 * ACCT-020: the workspace layer in one round of requests, parsed at this boundary. Keeps the
 * `user_id` filter (the members policy also returns co-members' rows). Throws on a transport error
 * or malformed data (ACCT-021). Applies ACCT-023 to ACCT-025. Keyset-pages every query past
 * PostgREST's `max_rows`. Writes nothing. `userId` stays a plain string: it comes straight from the
 * auth session, and the db tests pass it.
 */
export async function loadWorld(client: SupabaseClient, userId: string): Promise<World> {
  const [members, stats, folders, preferences] = await Promise.all([
    allRows<MemberRow>((after) => {
      let q = client
        .from("members")
        .select("canvas_id, role, ink, folder_id, ord, last_opened, view, canvases (id, name, name_ver)")
        .eq("user_id", userId)
        .order("canvas_id")
        .limit(PAGE);
      if (after !== null) q = q.gt("canvas_id", after);
      return q;
    }, "canvas_id"),
    allRows<StatsRow>((after) => {
      let q = client.from("canvas_stats").select("canvas_id, question_count, member_count").order("canvas_id").limit(PAGE);
      if (after !== null) q = q.gt("canvas_id", after);
      return q;
    }, "canvas_id"),
    allRows<FolderRow>((after) => {
      let q = client.from("folders").select("id, name, ord, created_at").order("id").limit(PAGE);
      if (after !== null) q = q.gt("id", after);
      return q;
    }, "id"),
    client.from("preferences").select("data").maybeSingle(),
  ]);
  if (preferences.error) throw withStatus(preferences.error, preferences.status);

  const statsOf = new Map(stats.map((s) => [s.canvas_id, s]));
  const folderIds = new Set(folders.map((f) => f.id));
  const canvases = members.flatMap((m): CanvasEntry[] => {
    const canvas = Array.isArray(m.canvases) ? m.canvases[0] : m.canvases;
    if (!canvas) return [];
    if (m.role !== "owner" && m.role !== "editor" && m.role !== "viewer") throw new Error(`member row has the unknown role ${m.role}`);
    const s = statsOf.get(canvas.id);
    return [
      {
        id: canvas.id as CanvasId,
        name: canvas.name,
        nameVersion: canvas.name_ver as Version,
        role: m.role,
        ink: pick(m.ink, 0, oneOf([0, 1, 2, 3, 4, 5])),
        shared: (s?.member_count ?? 1) > 1,
        questionCount: s?.question_count ?? 0,
        placement: {
          // ACCT-025: a placement whose folder names no folder of the user's shows at the root.
          folderId: m.folder_id !== null && folderIds.has(m.folder_id) ? (m.folder_id as FolderId) : null,
          ord: m.ord,
          lastOpened: pick(m.last_opened, 0, isNum),
          view: parsePosture(m.view),
        },
      },
    ];
  });

  return {
    canvases,
    folders: folders.map((f) => ({ id: f.id as FolderId, name: f.name, createdAt: pick(f.created_at, 0, isNum), ord: f.ord })),
    preferences: parsePreferences(preferences.data?.data),
  };
}

/** WS-001: the canvas to open after load, or null for the Canvases page. */
export function landingCanvas(world: World): CanvasId | null {
  const { atHome, curCanvasId } = world.preferences;
  if (atHome || curCanvasId === null) return null;
  return world.canvases.some((c) => c.id === curCanvasId) ? curCanvasId : null;
}

// ---- writing ----

/**
 * Workspace writes. ACCT-010 counts each as an item for debounce. Plain upserts (ACCT-052), except
 * a rename, which is guarded by `name_ver` through `rename_canvas`. On no undo stack. Pending like
 * any change (ACCT-062: a canvas deleted offline still deletes).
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
  /** `nameVersion` comes back for a rename and for a create: the base of the next rename. */
  | { readonly kind: "accepted"; readonly nameVersion?: Version }
  /** A rename refused because another writer renamed since (ACCT-014, ACCT-016): adopt theirs. */
  | { readonly kind: "conflict"; readonly name: string; readonly nameVersion: Version }
  /** The canvas or membership is gone, or the role forbids it: dropped silently (ACCT-045). */
  | { readonly kind: "gone" };
export type RecordOutcome = { readonly ok: true; readonly answer: RecordAnswer } | { readonly ok: false; readonly failure: Failure };

const ACCEPTED: RecordOutcome = { ok: true, answer: { kind: "accepted" } };
const GONE: RecordOutcome = { ok: true, answer: { kind: "gone" } };

/** A write RLS refused is `gone` (the row is not the caller's to write); anything else thrown is a failure. */
function outcomeOf(error: { code?: string; message?: string } | null, status: number, touched: number | null): RecordOutcome {
  if (error) {
    if (error.code === "42501") return GONE;
    return { ok: false, failure: failureOf(withStatus(error, status)) };
  }
  return touched === 0 ? GONE : ACCEPTED;
}

function placementColumns(patch: Partial<Placement>): Record<string, unknown> {
  const columns: Record<string, unknown> = {};
  if (patch.folderId !== undefined) columns.folder_id = patch.folderId;
  if (patch.ord !== undefined) columns.ord = patch.ord;
  if (patch.lastOpened !== undefined) columns.last_opened = patch.lastOpened;
  if (patch.view !== undefined) columns.view = patch.view;
  return columns;
}

/**
 * Sends one workspace change: a members update limited to the granted columns (placement), an
 * upsert or delete on folders or preferences, an insert or delete on canvases, or `rename_canvas`.
 * Preferences go as the whole merged record (the caller merges; the column is one jsonb value).
 * Never throws.
 */
export async function sendWorldChange(client: SupabaseClient, writer: WriterId, change: WorldChange, base: Version | null): Promise<RecordOutcome> {
  try {
    switch (change.op) {
      case "preferences": {
        const { error, status } = await client.from("preferences").upsert({ data: change.patch }, { onConflict: "user_id" });
        return outcomeOf(error, status, null);
      }
      case "placement": {
        const columns = placementColumns(change.patch);
        if (Object.keys(columns).length === 0) return ACCEPTED;
        const { data, error, status } = await client.from("members").update(columns).eq("canvas_id", change.canvas).select("canvas_id");
        return outcomeOf(error, status, data?.length ?? 0);
      }
      case "folder": {
        const { id, name, ord, createdAt } = change.folder;
        const { error, status } = await client.from("folders").upsert({ id, name, ord, created_at: createdAt }, { onConflict: "user_id,id" });
        return outcomeOf(error, status, null);
      }
      case "deleteFolder": {
        const { error, status } = await client.from("folders").delete().eq("id", change.folder);
        return outcomeOf(error, status, null);
      }
      case "createCanvas": {
        // The insert stamps name_ver (and no name_writer), so the first rename needs that version as its base.
        const inserted = await client.from("canvases").insert({ id: change.canvas }).select("name_ver").single();
        let nameVersion: Version | null = isNum(inserted.data?.name_ver) ? (inserted.data!.name_ver as Version) : null;
        if (inserted.error) {
          if (inserted.error.code !== "23505") return outcomeOf(inserted.error, inserted.status, null);
          // Already inserted (a replay or a retry): read the version it has.
          const again = await client.from("canvases").select("name_ver").eq("id", change.canvas).maybeSingle();
          if (again.error) return outcomeOf(again.error, again.status, null);
          nameVersion = isNum(again.data?.name_ver) ? (again.data!.name_ver as Version) : null;
        }
        const columns = placementColumns(change.placement);
        const { data, error, status } = await client.from("members").update(columns).eq("canvas_id", change.canvas).select("canvas_id");
        const outcome = outcomeOf(error, status, data?.length ?? 0);
        if (outcome.ok && outcome.answer.kind === "accepted" && nameVersion !== null) return { ok: true, answer: { kind: "accepted", nameVersion } };
        return outcome;
      }
      case "renameCanvas": {
        const { data, error, status } = await client.rpc("rename_canvas", {
          p_canvas: change.canvas,
          p_writer: writer,
          p_base: base,
          p_name: change.name,
        });
        if (error) return { ok: false, failure: failureOf(withStatus(error, status)) };
        if (!isRec(data)) return { ok: false, failure: "retry" };
        if (data.reason === null) return { ok: true, answer: { kind: "accepted", nameVersion: data.nameVersion as Version } };
        if (data.reason === "conflict") return { ok: true, answer: { kind: "conflict", name: String(data.name), nameVersion: data.nameVersion as Version } };
        return GONE;
      }
      case "deleteCanvas": {
        const { data, error, status } = await client.from("canvases").delete().eq("id", change.canvas).select("id");
        return outcomeOf(error, status, data?.length ?? 0);
      }
      case "leaveCanvas": {
        const { data, error, status } = await client.from("members").delete().eq("canvas_id", change.canvas).select("canvas_id");
        return outcomeOf(error, status, data?.length ?? 0);
      }
    }
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}
