import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeSupabase, type ItemRow } from "./fake-supabase";

// VITE_FAKE_BACKEND=true: the app runs on the in-memory save_items of fake-supabase.ts, kept in
// localStorage, so it can be driven in a browser with no Supabase project. Development only.

const KEY = "thought-map-dev-backend";
const USER = "dev-user";

type Stored = { items: ItemRow[]; tables: Record<string, Record<string, unknown>[]> };

export function devClient(): SupabaseClient {
  const fake = fakeSupabase(USER);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const stored = JSON.parse(raw) as Stored;
      for (const row of stored.items) fake.items.set(fake.keyOf(row.canvas_id, row.id), row);
      Object.assign(fake.tables, stored.tables);
      // Each page load stands in for the hourly run (NEW-87): a backup of every canvas changed since its last.
      for (const { id, name_ver } of fake.tables.canvases) {
        const vers = [...fake.items.values()].filter((r) => r.canvas_id === id).map((r) => r.ver);
        const last = fake.tables.canvas_backups.filter((b) => b.canvas_id === id).at(-1);
        if (Math.max(name_ver as number, ...vers) > ((last?.ver as number) ?? 0)) fake.backUp(id as string);
      }
    }
  } catch (cause) {
    console.warn("dev backend: starting empty", cause);
  }

  // What the real schema derives: the members join, canvas_stats, and the cascade from canvases.
  const derive = () => {
    const canvases = new Map(fake.tables.canvases.map((c) => [c.id as string, c]));
    fake.tables.members = fake.tables.members.filter((m) => canvases.has(m.canvas_id as string));
    for (const m of fake.tables.members) {
      const c = canvases.get(m.canvas_id as string)!;
      m.canvases = { id: c.id, name: c.name, name_ver: c.name_ver };
    }
    for (const [key, row] of fake.items) if (!canvases.has(row.canvas_id)) fake.items.delete(key);
    fake.tables.canvas_stats = [...canvases.keys()].map((id) => ({
      canvas_id: id,
      member_count: fake.tables.members.filter((m) => m.canvas_id === id).length,
      question_count: [...fake.items.values()].filter((r) => r.canvas_id === id && r.kind === "node" && !r.deleted && r.data.type === "question").length,
    }));
  };
  const save = () => {
    derive();
    try {
      localStorage.setItem(KEY, JSON.stringify({ items: [...fake.items.values()], tables: fake.tables } satisfies Stored));
    } catch (cause) {
      console.warn("dev backend: not saved", cause);
    }
  };
  derive();

  const client = fake.client as unknown as Record<string, unknown>;
  const from = client.from as (table: string) => Record<string, unknown>;
  client.from = (table: string) => {
    derive();
    const builder = from(table);
    const then = builder.then as (ok: (r: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise<unknown>;
    builder.then = (ok: (r: unknown) => unknown, bad?: (e: unknown) => unknown) =>
      then((r) => {
        save();
        return ok(r);
      }, bad);
    return builder;
  };
  const rpc = client.rpc as (name: string, params: Record<string, unknown>) => Promise<unknown>;
  client.rpc = async (name: string, params: Record<string, unknown>) => {
    const result = await rpc(name, params);
    save();
    // Other tabs hear the saved rows as postgres_changes would deliver them (ACCT-055).
    if (name === "save_items") {
      const ids = ((params.p_writes as { id: string }[] | undefined) ?? []).map((w) => w.id);
      const rows = ids.flatMap((id) => fake.items.get(fake.keyOf(params.p_canvas as string, id)) ?? []);
      if (rows.length) rowsOut.postMessage(rows);
    }
    return result;
  };
  const rowsOut = new BroadcastChannel(`${KEY}:items`);
  const session = { user: { id: USER, is_anonymous: true, email: null }, access_token: "dev", refresh_token: "dev", expires_in: 3600, token_type: "bearer" };
  const auth = client.auth as Record<string, unknown>;
  auth.getSession = async () => ({ data: { session }, error: null });
  auth.signInAnonymously = async () => ({ data: { session, user: session.user }, error: null });
  auth.signInWithOtp = async () => ({ data: {}, error: null });
  auth.signInWithOAuth = async () => ({ data: {}, error: null });
  client.channel = (name: string) => devChannel(name, (row) => fake.items.set(fake.keyOf(row.canvas_id, row.id), row));
  client.removeChannel = async (ch: { close?: () => void }) => {
    ch.close?.();
    return "ok";
  };
  return fake.client;
}

type Handler = { type: string; filter: { event?: string }; cb: (payload: unknown) => void };

/**
 * A Realtime channel between this browser's tabs, over BroadcastChannel: `items:*` hears other
 * tabs' saves, and presence and broadcast work as supabase-js's do, for the parts the app uses.
 */
function devChannel(name: string, absorb: (row: ItemRow) => void) {
  const handlers: Handler[] = [];
  const bus = new BroadcastChannel(`${KEY}:rt:${name}`);
  const rows = name.startsWith("items:") ? new BroadcastChannel(`${KEY}:items`) : null;
  const canvas = name.slice("items:".length);
  const presence = new Map<string, unknown>();
  const key = crypto.randomUUID();
  let mine: unknown = null;
  const fire = (type: string, event: string, payload: unknown) => {
    for (const h of handlers) if (h.type === type && (!h.filter.event || h.filter.event === "*" || h.filter.event === event)) h.cb(payload);
  };
  const sync = () => fire("presence", "sync", {});
  bus.onmessage = (e: MessageEvent) => {
    const m = e.data as { t: string; key: string; state?: unknown; event?: string; payload?: unknown };
    if (m.t === "track") {
      const isNew = !presence.has(m.key);
      presence.set(m.key, m.state);
      if (isNew && mine) bus.postMessage({ t: "track", key, state: mine });
      sync();
    } else if (m.t === "hello") {
      if (mine) bus.postMessage({ t: "track", key, state: mine });
    } else if (m.t === "untrack") {
      presence.delete(m.key);
      sync();
    } else if (m.t === "broadcast") fire("broadcast", m.event!, { event: m.event, payload: m.payload });
  };
  if (rows)
    rows.onmessage = (e: MessageEvent) => {
      for (const row of e.data as ItemRow[]) {
        if (row.canvas_id !== canvas) continue;
        absorb(row);
        fire("postgres_changes", "*", { new: row });
      }
    };
  const leave = () => bus.postMessage({ t: "untrack", key });
  window.addEventListener("pagehide", leave);
  const channel = {
    on(type: string, filter: { event?: string }, cb: (payload: unknown) => void) {
      handlers.push({ type, filter, cb });
      return channel;
    },
    subscribe(status?: (s: string) => void) {
      setTimeout(() => {
        status?.("SUBSCRIBED");
        bus.postMessage({ t: "hello", key });
      }, 0);
      return channel;
    },
    presenceState() {
      return Object.fromEntries([...presence].map(([k, v]) => [k, [v]]));
    },
    async track(state: unknown) {
      mine = state;
      presence.set(key, state);
      bus.postMessage({ t: "track", key, state });
      sync();
      return "ok";
    },
    async untrack() {
      mine = null;
      presence.delete(key);
      leave();
      sync();
      return "ok";
    },
    async send(msg: { event: string; payload: unknown }) {
      bus.postMessage({ t: "broadcast", key, event: msg.event, payload: msg.payload });
      return "ok";
    },
    close() {
      leave();
      window.removeEventListener("pagehide", leave);
      bus.close();
      rows?.close();
    },
  };
  return channel;
}
