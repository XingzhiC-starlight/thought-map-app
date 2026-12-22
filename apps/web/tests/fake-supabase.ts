import type { SupabaseClient } from "@supabase/supabase-js";

// A stand-in for the parts of supabase-js the store uses, over an in-memory save_items that
// follows core.sql branch by branch. For the store's unit tests; the db tests use the real one.

type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null; status: number };

export interface ItemRow {
  canvas_id: string;
  id: string;
  kind: string;
  data: Record<string, unknown>;
  vers: Record<string, number>;
  writers: Record<string, string>;
  ver: number;
  create_key: string;
  create_ver: number;
  deleted: boolean;
  updated_by: string | null;
}

export interface FakeSupabase {
  client: SupabaseClient;
  readonly items: Map<string, ItemRow>;
  readonly tables: Record<string, Row[]>;
  /** Every save_items call, in order. */
  readonly calls: { writer: string; writes: Row[] }[];
  /** The role save_items sees for the caller. */
  role: "owner" | "editor" | "viewer";
  user: string;
  /** While set, every request fails this way. */
  failure: "retry" | "session" | null;
  /** While true, save_items calls wait until `release()` answers them or `drop()` loses their replies. */
  hold: boolean;
  /** While true, the next create write lands but answers `items_pkey` with the row, as two overlapping sends do. */
  raceNext: boolean;
  release(): void;
  drop(): void;
  /** Fires the auth listener. */
  signedOut(): void;
  version(): number;
}

export function fakeSupabase(user = "u1"): FakeSupabase {
  const items = new Map<string, ItemRow>();
  const tables: Record<string, Row[]> = { members: [], folders: [], preferences: [], canvas_stats: [], canvases: [] };
  const calls: { writer: string; writes: Row[] }[] = [];
  let version = 0;
  const nextval = () => {
    for (const r of items.values()) version = Math.max(version, r.ver);
    for (const c of tables.canvases) version = Math.max(version, (c.name_ver as number) ?? 0);
    return ++version;
  };
  let waiting: { run: () => Promise<Result>; resolve: (r: Promise<Result>) => void }[] = [];
  const listeners: ((event: string) => void)[] = [];
  const fake: FakeSupabase = {
    client: null as unknown as SupabaseClient,
    items,
    tables,
    calls,
    role: "owner",
    user,
    failure: null,
    hold: false,
    raceNext: false,
    release() {
      const w = waiting;
      waiting = [];
      for (const { run, resolve } of w) resolve(run());
    },
    drop() {
      const w = waiting;
      waiting = [];
      for (const { run } of w) void run();
    },
    signedOut() {
      for (const l of listeners) l("SIGNED_OUT");
    },
    version: () => version,
  };

  const failed = (): Result | null => {
    if (fake.failure === "retry") return { data: null, error: { message: "fetch failed" }, status: 503 };
    if (fake.failure === "session") return { data: null, error: { code: "PGRST301", message: "JWT expired" }, status: 401 };
    return null;
  };

  function saveItems(canvas: string, writer: string, writes: Row[]): Row[] {
    if (!writer) throw new Error("save_items needs a writer id");
    return writes.map((w) => {
      const id = w.id as string;
      let accepted: Record<string, number> = {};
      const refused: string[] = [];
      let reason: string | null = null;
      const stored = items.get(id);
      let r: ItemRow | undefined = stored;
      let changed = false;
      const groups = (w.groups ?? {}) as Record<string, { base?: number | null; fields?: Record<string, unknown> }>;
      if (fake.role === "viewer") {
        reason = "forbidden";
        r = undefined;
      } else if (w.op === "create" && fake.raceNext) {
        // The other send of this create committed first: the insert hits items_pkey; core.sql re-selects the row.
        fake.raceNext = false;
        if (!stored) {
          const v = nextval();
          r = { canvas_id: canvas, id, kind: w.kind as string, data: {}, vers: {}, writers: {}, ver: v, create_key: w.createKey as string, create_ver: v, deleted: false, updated_by: fake.user };
          for (const [g, gw] of Object.entries(groups)) {
            Object.assign(r.data, gw.fields ?? {});
            r.vers[g] = v;
            r.writers[g] = writer;
          }
          items.set(id, r);
        }
        reason = "items_pkey";
      } else if (w.op === "create" && !stored) {
        const v = nextval();
        r = { canvas_id: canvas, id, kind: w.kind as string, data: {}, vers: {}, writers: {}, ver: v, create_key: w.createKey as string, create_ver: v, deleted: false, updated_by: fake.user };
        for (const [g, gw] of Object.entries(groups)) {
          Object.assign(r.data, gw.fields ?? {});
          r.vers[g] = v;
          r.writers[g] = writer;
          accepted[g] = v;
        }
        const violated = uniqueViolation(r);
        if (violated) {
          reason = violated;
          accepted = {};
          r = undefined;
        } else items.set(id, r);
      } else if (!stored) reason = "missing";
      else if (w.op === "create" && stored.create_key !== w.createKey) reason = "id taken";
      else if (w.op === "delete") {
        if (stored.deleted) reason = "deleted";
        else {
          const v = nextval();
          r = { ...stored, deleted: true, vers: { ...stored.vers, deleted: v }, writers: { ...stored.writers, deleted: writer } };
          accepted = { deleted: v };
          changed = true;
        }
      } else if (stored.deleted && !(w.op === "restore" && stored.writers.deleted === writer)) reason = "deleted";
      else {
        r = { ...stored, data: { ...stored.data }, vers: { ...stored.vers }, writers: { ...stored.writers } };
        if (w.op === "restore") {
          const v = nextval();
          r.deleted = false;
          r.vers.deleted = v;
          r.writers.deleted = writer;
          accepted = { deleted: v };
        }
        for (const [g, gw] of Object.entries(groups)) {
          const stale = w.op === "create" ? (r.vers[g] ?? r.create_ver) !== r.create_ver : r.vers[g] > (gw.base ?? 0) && r.writers[g] !== writer;
          if (stale) refused.push(g);
          else {
            const v = nextval();
            Object.assign(r.data, gw.fields ?? {});
            r.vers[g] = v;
            r.writers[g] = writer;
            accepted[g] = v;
          }
        }
        if (refused.length > 0) reason = "conflict";
        const violated = Object.keys(accepted).length > 0 ? uniqueViolation(r) : null;
        if (violated) {
          reason = violated;
          accepted = {};
          r = stored;
        } else if (Object.keys(accepted).length > 0) changed = true;
      }
      if (changed && r) {
        r.ver = Math.max(r.ver, ...Object.values(accepted));
        r.updated_by = fake.user;
        items.set(id, r);
      }
      return {
        id,
        accepted,
        refused,
        reason,
        row: reason === null || !r ? null : { id: r.id, kind: r.kind, data: r.data, vers: r.vers, writers: r.writers, ver: r.ver, deleted: r.deleted },
      };
    });
  }
  function uniqueViolation(r: ItemRow): string | null {
    for (const other of items.values()) {
      if (other.id === r.id || other.canvas_id !== r.canvas_id || other.deleted || r.deleted) continue;
      if (r.kind === "block" && r.data.kind === "h1" && other.kind === "block" && other.data.kind === "h1" && other.data.nodeId === r.data.nodeId) return "one_section_per_question";
      if (r.kind === "edge" && other.kind === "edge" && other.data.pairKey === r.data.pairKey) return "one_arrow_per_pair";
    }
    return null;
  }

  function rpc(name: string, params: Record<string, unknown>): Promise<Result> {
    if (name === "save_items") calls.push({ writer: params.p_writer as string, writes: params.p_writes as Row[] });
    const run = async (): Promise<Result> => {
      const f = failed();
      if (f) return f;
      if (name === "save_items") {
        try {
          return { data: saveItems(params.p_canvas as string, params.p_writer as string, params.p_writes as Row[]), error: null, status: 200 };
        } catch (e) {
          return { data: null, error: { message: String(e) }, status: 400 };
        }
      }
      if (name === "rename_canvas") {
        const canvas = tables.canvases.find((c) => c.id === params.p_canvas);
        if (!canvas || fake.role === "viewer") return { data: { reason: "forbidden" }, error: null, status: 200 };
        if ((canvas.name_ver as number) > ((params.p_base as number) ?? 0) && canvas.name_writer !== params.p_writer) {
          return { data: { reason: "conflict", name: canvas.name, nameVersion: canvas.name_ver }, error: null, status: 200 };
        }
        canvas.name = params.p_name;
        canvas.name_ver = nextval();
        canvas.name_writer = params.p_writer;
        return { data: { reason: null, nameVersion: canvas.name_ver }, error: null, status: 200 };
      }
      if (name === "offer_guest_canvases") return { data: `ticket-of-${fake.user}`, error: null, status: 200 };
      if (name === "claim_guest_canvases") {
        const guest = (params.p_secret as string).slice("ticket-of-".length);
        const keeps = tables.preferences.some((p) => p.user_id === fake.user);
        if (keeps) tables.preferences = tables.preferences.filter((p) => p.user_id !== guest);
        const theirs = Object.values(tables).flat().filter((r) => r.user_id === guest);
        for (const r of theirs) r.user_id = fake.user;
        return { data: theirs.length, error: null, status: 200 };
      }
      return { data: null, error: { message: `no rpc ${name}` }, status: 404 };
    };
    if (!fake.hold) return run();
    return new Promise((resolve) => waiting.push({ run, resolve: (r) => void r.then(resolve) }));
  }

  function from(table: string) {
    const q = { filters: [] as ((r: Row) => boolean)[], order: null as string | null, limit: null as number | null, op: "select" as string, payload: null as Row | null, single: false, maybe: false };
    // Row-level security, for the tables that belong to one person.
    const mine = (r: Row) => r.user_id === undefined || r.user_id === fake.user;
    const rowsOf = (): Row[] => (table === "items" ? ([...items.values()] as unknown as Row[]) : (tables[table] ?? []).filter(mine));
    const exec = async (): Promise<Result> => {
      const f = failed();
      if (f) return f;
      let rows = rowsOf().filter((r) => q.filters.every((p) => p(r)));
      if (q.op === "update") {
        for (const r of rows) Object.assign(r, q.payload);
      } else if (q.op === "delete") {
        if (table === "items") throw new Error("delete on items is revoked");
        tables[table] = (tables[table] ?? []).filter((r) => !rows.includes(r));
      } else if (q.op === "insert" || q.op === "upsert") {
        const key = table === "preferences" ? "user_id" : "id";
        const existing = rowsOf().find((r) => r[key] === (q.payload![key] ?? fake.user));
        if (existing && q.op === "insert") return { data: null, error: { code: "23505", message: "duplicate" }, status: 409 };
        if (existing) Object.assign(existing, q.payload);
        else {
          const stored: Row = { user_id: fake.user, ...q.payload };
          if (table === "canvases") {
            // The schema's defaults and the canvases_add_owner trigger.
            delete stored.user_id; // its members say whose it is
            stored.name ??= "Untitled canvas";
            stored.name_ver = nextval();
            stored.name_writer = null;
            (tables.members ??= []).push({ canvas_id: stored.id, user_id: fake.user, role: "owner", ink: 0, folder_id: null, ord: 0, last_opened: 0, view: {}, canvases: { id: stored.id, name: stored.name, name_ver: stored.name_ver } });
          }
          (tables[table] ??= []).push(stored);
          rows = [stored];
        }
        if (existing) rows = [existing];
      }
      if (q.order) rows = [...rows].sort((a, b) => (String(a[q.order!]) < String(b[q.order!]) ? -1 : 1));
      if (q.limit !== null) rows = rows.slice(0, q.limit);
      if (q.single || q.maybe) {
        if (rows.length > 1 || (q.single && rows.length === 0)) return { data: null, error: { code: "PGRST116", message: "not one row" }, status: 406 };
        return { data: rows[0] ?? null, error: null, status: 200 };
      }
      return { data: rows, error: null, status: 200 };
    };
    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: (col: string, v: unknown) => (q.filters.push((r) => r[col] === v), builder),
      gt: (col: string, v: unknown) => (q.filters.push((r) => String(r[col]) > String(v)), builder),
      in: (col: string, vs: unknown[]) => (q.filters.push((r) => vs.includes(r[col])), builder),
      order: (col: string) => ((q.order = col), builder),
      limit: (n: number) => ((q.limit = n), builder),
      single: () => ((q.single = true), builder),
      maybeSingle: () => ((q.maybe = true), builder),
      update: (payload: Row) => ((q.op = "update"), (q.payload = payload), builder),
      upsert: (payload: Row) => ((q.op = "upsert"), (q.payload = payload), builder),
      insert: (payload: Row) => ((q.op = "insert"), (q.payload = payload), builder),
      delete: () => ((q.op = "delete"), builder),
      then: (onFulfilled: (r: Result) => unknown, onRejected?: (e: unknown) => unknown) => exec().then(onFulfilled, onRejected),
    };
    return builder;
  }

  fake.client = {
    rpc,
    from,
    auth: {
      onAuthStateChange(listener: (event: string) => void) {
        listeners.push(listener);
        return { data: { subscription: { unsubscribe: () => listeners.splice(listeners.indexOf(listener), 1) } } };
      },
      signOut: async () => ({ error: null }),
      getSession: async () => ({ data: { session: { user: { id: fake.user } } }, error: null }),
    },
  } as unknown as SupabaseClient;
  return fake;
}
