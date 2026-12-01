import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { DocId, EdgeId, NodeId } from "@/lib/model";
import type { Role } from "@/lib/world";
import type { Point } from "./geometry";
import type { Shell } from "./shell";

// COLLAB-030 to COLLAB-045: who else is inside this canvas, where their pointer is and what they
// hold. One Realtime channel per canvas: presence carries each tab's state, broadcast its pointer.

/** GRAM-033, in token order. */
export const INKS = ["#C2570C", "#B8336A", "#2E7D32", "#0E7C86", "#7A4FC2", "#8A5A2B"] as const;

interface TabState {
  readonly tab: string;
  readonly user: string;
  readonly name: string;
  readonly role: Role;
  readonly joinedAt: number;
  readonly doc: DocId | null;
  readonly mapShown: boolean;
  readonly nodes: readonly NodeId[];
  readonly edges: readonly EdgeId[];
  readonly editing: NodeId | null;
  readonly selAt: number;
}

export interface Peer extends TabState {
  readonly ink: string;
  readonly initials: string;
  readonly pointer: Point | null;
}

/** COLLAB-033. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return (words[0] ?? "?").slice(0, 2).toUpperCase();
}

/** COLLAB-033: the provider's full name, else the email before the `@`. */
export function nameOf(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null): string {
  const full = user?.user_metadata?.full_name ?? user?.user_metadata?.name;
  if (typeof full === "string" && full.trim()) return full.trim();
  if (user?.email) return user.email.split("@")[0];
  return "Guest";
}

const POINTER_MS = 50; // COLLAB-041: at most 20 a second
const POINTER_TTL = 60_000;
const HIDDEN_MS = 60_000; // COLLAB-031

export class Presence {
  #channel: RealtimeChannel | null = null;
  #tabs: TabState[] = [];
  #pointers = new Map<string, { p: Point; at: number }>();
  #listeners = new Set<() => void>();
  #peers: readonly Peer[] = [];
  #me: TabState;
  #joined = false;
  #lastSent = 0;
  #pendingPointer: Point | null | undefined = undefined;
  #pointerTimer: ReturnType<typeof setTimeout> | null = null;
  #trackTimer: ReturnType<typeof setTimeout> | null = null;
  #hiddenTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    readonly client: SupabaseClient,
    readonly canvas: string,
    me: { user: string; name: string; role: Role },
    readonly shell: Shell,
  ) {
    this.#me = { tab: crypto.randomUUID(), ...me, joinedAt: Date.now(), doc: null, mapShown: true, nodes: [], edges: [], editing: null, selAt: 0 };
  }

  get me(): TabState {
    return this.#me;
  }
  peers = (): readonly Peer[] => this.#peers;
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  start(): () => void {
    const channel = this.client.channel(`presence:${this.canvas}`, { config: { private: true, presence: { key: this.#me.tab }, broadcast: { self: false } } });
    this.#channel = channel;
    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, TabState[]>;
        this.#tabs = Object.values(state).flatMap((metas) => metas.slice(-1));
        this.#recompute();
      })
      .on("broadcast", { event: "pointer" }, (msg: { payload?: { tab?: string; x?: number; y?: number } | null }) => {
        const m = msg.payload;
        if (!m?.tab) return;
        if (typeof m.x === "number" && typeof m.y === "number") this.#pointers.set(m.tab, { p: { x: m.x, y: m.y }, at: Date.now() });
        else this.#pointers.delete(m.tab);
        this.#recompute();
      })
      .subscribe((status: string) => {
        if (status === "SUBSCRIBED") {
          this.#joined = true;
          if (document.visibilityState === "visible") this.#track();
        }
      });
    const offShell = this.shell.subscribe(() => this.#shellChanged());
    this.#shellChanged();
    const onVisibility = () => {
      if (this.#hiddenTimer) clearTimeout(this.#hiddenTimer);
      this.#hiddenTimer = null;
      if (document.visibilityState === "visible") this.#track();
      else this.#hiddenTimer = setTimeout(() => void this.#channel?.untrack(), HIDDEN_MS);
    };
    document.addEventListener("visibilitychange", onVisibility);
    const sweep = setInterval(() => this.#recompute(), 5000);
    return () => {
      offShell();
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(sweep);
      for (const t of [this.#pointerTimer, this.#trackTimer, this.#hiddenTimer]) if (t) clearTimeout(t);
      void channel.untrack().catch(() => {});
      void this.client.removeChannel(channel);
      this.#channel = null;
      this.#joined = false;
    };
  }

  /** The local pointer in canvas units, or null when it left the map (COLLAB-041). */
  pointer(p: Point | null): void {
    this.#pendingPointer = p;
    const now = Date.now();
    const wait = POINTER_MS - (now - this.#lastSent);
    if (wait <= 0) this.#flushPointer();
    else if (!this.#pointerTimer) this.#pointerTimer = setTimeout(() => this.#flushPointer(), wait);
  }
  #flushPointer(): void {
    this.#pointerTimer = null;
    const p = this.#pendingPointer;
    if (p === undefined || !this.#joined) return;
    this.#pendingPointer = undefined;
    this.#lastSent = Date.now();
    void this.#channel?.send({ type: "broadcast", event: "pointer", payload: p ? { tab: this.#me.tab, x: Math.round(p.x), y: Math.round(p.y) } : { tab: this.#me.tab } });
  }

  #shellChanged(): void {
    const s = this.shell.get();
    const mapShown = !s.presentation && !(s.doc && s.layout === "doc");
    const sameSel = s.nodes.length === this.#me.nodes.length && s.nodes.every((id, i) => id === this.#me.nodes[i]) && s.edges.length === this.#me.edges.length && s.edges.every((id, i) => id === this.#me.edges[i]);
    if (s.doc === this.#me.doc && mapShown === this.#me.mapShown && sameSel && s.editing === this.#me.editing) return;
    if (!mapShown && this.#me.mapShown) this.pointer(null);
    this.#me = { ...this.#me, doc: s.doc, mapShown, nodes: s.nodes, edges: s.edges, editing: s.editing, selAt: sameSel ? this.#me.selAt : Date.now() };
    if (this.#trackTimer) clearTimeout(this.#trackTimer);
    this.#trackTimer = setTimeout(() => this.#track(), 80);
  }
  #track(): void {
    this.#trackTimer = null;
    if (this.#joined && document.visibilityState === "visible") void this.#channel?.track({ ...this.#me });
  }

  #recompute(): void {
    const now = Date.now();
    for (const [tab, v] of this.#pointers) if (now - v.at > POINTER_TTL || !this.#tabs.some((t) => t.tab === tab)) this.#pointers.delete(tab);
    // COLLAB-040: the owner holds the first ink, then people in the order they arrived.
    const users = new Map<string, TabState>();
    for (const t of this.#tabs) {
      const prev = users.get(t.user);
      if (!prev || t.joinedAt < prev.joinedAt) users.set(t.user, t);
    }
    if (!users.has(this.#me.user)) users.set(this.#me.user, this.#me);
    const order = [...users.values()].sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner") || a.joinedAt - b.joinedAt);
    const ink = new Map(order.map((t, i) => [t.user, INKS[i % INKS.length]]));
    this.#peers = this.#tabs
      .filter((t) => t.user !== this.#me.user) // COLLAB-056: your other tabs are not people
      .map((t) => {
        const ptr = this.#pointers.get(t.tab);
        return { ...t, ink: ink.get(t.user) ?? INKS[0], initials: initialsOf(t.name), pointer: ptr && t.mapShown ? ptr.p : null };
      });
    for (const l of this.#listeners) l();
  }
}

/** COLLAB-030: one square per person, their most recent tab, most recent arrival first. */
export function people(peers: readonly Peer[]): Peer[] {
  const byUser = new Map<string, Peer>();
  for (const p of peers) {
    const prev = byUser.get(p.user);
    if (!prev || p.joinedAt > prev.joinedAt) byUser.set(p.user, p);
  }
  return [...byUser.values()].sort((a, b) => b.joinedAt - a.joinedAt);
}
