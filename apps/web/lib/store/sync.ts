import type { SupabaseClient } from "@supabase/supabase-js";
import { failureOf, type Failure } from "@/lib/failure";
import { sendAct, type Answer, type Collision, type Inbound, type OutgoingWrite } from "@/lib/items";
import {
  NO_VERSION,
  SCHEMA,
  codecOf,
  isMalformed,
  newCreateKey,
  newWriterId,
  sameValue,
  splitFields,
  type CanvasId,
  type CreateKey,
  type Edit,
  type GroupCodec,
  type GroupName,
  type GroupOf,
  type GroupValue,
  type ItemFields,
  type ItemId,
  type ItemKind,
  type JsonObject,
  type UserId,
  type Version,
  type WriterId,
} from "@/lib/model";
import { sendWorldChange, type RecordAnswer, type World, type WorldChange } from "@/lib/world";
import { memoryFeed, type LiveFeed, type LiveState } from "./live";
import { MemoryStore, degrading, openPendingStore, type PendingEntry, type PendingStore, type SentMark, type Seq } from "./pending";

// The per-tab engine. Public: Sync, SyncDeps, Clock, Notice, SaveState, StatusWord, statusWord,
// startSync. Store-internal: internals, SyncInternals, CanvasOutbox, RecordOutbox, OutboxSink,
// RecordSink, LocalWrite, Unconfirmed, ActOutcome, Drain.

export type StatusWord = "saved" | "saving" | "offline";
export interface SaveState {
  /** A change in a debounce window, in flight, or not yet confirmed, in any canvas or the world. */
  readonly unsaved: boolean;
  /** The last write failed and a retry is scheduled (ACCT-041). */
  readonly retrying: boolean;
  /** `navigator.onLine`. */
  readonly online: boolean;
  /** The pending store is IndexedDB, not memory (ACCT-076). */
  readonly durable: boolean;
  /** Saving stopped because the session is gone (ACCT-043). */
  readonly halted: boolean;
}
/**
 * ACCT-040, derived and never stored: OFFLINE when offline, retrying, or the open canvas's live
 * connection is down; SAVING when anything is unsaved; else SAVED. `○ VIEW ONLY` is the UI's,
 * from the role (COLLAB-005).
 */
export function statusWord(save: SaveState, live: LiveState | null): StatusWord {
  if (!save.online || save.retrying || live === "down") return "offline";
  return save.unsaved ? "saving" : "saved";
}

/** Things the app turns into toasts or notes. One channel, given to startSync. */
export type Notice =
  /** ACCT-017: once every write of a reconnect or replay is answered; items whose value the server overrode. */
  | { readonly kind: "discarded"; readonly items: number }
  /** ACCT-043: which sign-in note to show. */
  | { readonly kind: "sessionLost"; readonly pending: "kept" | "lost" | "none" };

/** Injected time, so the debounce, the backoff and the DEL-027 settle window run under test without real timers. */
export interface Clock {
  now(): number;
  /** Schedules `fn` after `ms`; returns a cancel. */
  after(ms: number, fn: () => void): () => void;
}
export const realClock: Clock = {
  now: () => Date.now(),
  after(ms, fn) {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
};

export interface SyncDeps {
  readonly client: SupabaseClient;
  /** The signed-in session; only the user id is read. */
  readonly session: { readonly user: { readonly id: string } };
  /** ACCT-037: the guest whose canvases moved into this account, so its pending changes move too. */
  readonly movedFrom?: string | null;
  readonly notify: (notice: Notice) => void;
  /** Defaults to Date.now and setTimeout. */
  readonly clock?: Clock;
  /** Defaults to an in-memory feed until a live transport is chosen; tests pass their own. */
  readonly feed?: LiveFeed;
  /** Defaults to IndexedDB (ACCT-076: memory when refused). Tests pass a named or memory store. */
  readonly pending?: PendingStore;
}

/** Store-internal capabilities, reachable only with the `internals` symbol, which index.ts does not export. */
export const internals: unique symbol = Symbol("sync internals");

/** One per signed-in tab. The app reads its state and ends it; everything else is internal. */
export interface Sync {
  /** For the status word (ACCT-040) and for whether Sign out asks first (ACCT-031: `unsaved`). */
  state(): SaveState;
  subscribe(listener: () => void): () => void;
  /**
   * Sends everything unsaved now. True once nothing is unsaved; false when something is and saving is failing,
   * offline or halted. For acts that read the account back (NEW-87) or leave it behind (NEW-88).
   */
  settled(): Promise<boolean>;
  /** ACCT-037: what was read under this user's session. Throws when the browser has changed user meanwhile. */
  asUser<T>(read: Promise<T>): Promise<T>;
  /**
   * ACCT-031, ACCT-074: halts saving, empties this user's pending entries, then signs this browser
   * out (local scope). The engine's own auth listener knows this SIGNED_OUT was asked for, so it is
   * never mistaken for a lost session. Also the last step after `delete_account()` (ACCT-032).
   */
  signOut(): Promise<void>;
  /**
   * Unmount (StrictMode runs boot twice) and a change of user (ACCT-037): halts, moves what sits in a debounce
   * window into the pending store, releases the writer lock. Idempotent.
   */
  stop(): Promise<void>;
  readonly [internals]: SyncInternals;
}

export interface SyncInternals {
  readonly client: SupabaseClient;
  readonly user: UserId;
  readonly writer: WriterId;
  readonly feed: LiveFeed;
  readonly clock: Clock;
  /** The canvas's outbox, created on first use and kept after its session closes so it can drain. */
  outbox(canvas: CanvasId): CanvasOutbox;
  records(): RecordOutbox;
  /** This tab's writer or one whose orphaned entries it adopted: its saves are never "someone else's". */
  mine(writer: WriterId): boolean;
  /** ACCT-027, ACCT-073: this canvas's entries from this tab or orphaned tabs, into its outbox. Idempotent. */
  adoptFor(canvas: CanvasId): Promise<void>;
  /** ACCT-073: every canvas's entries but `except`'s go to their outboxes; viewer or gone canvases drop. */
  replay(world: World, except: CanvasId | null): Promise<void>;
  /** One open canvas per tab: `claim` makes the token current and ends the previous holder; `isCurrent` checks after every await. */
  claim(close: () => void): symbol;
  isCurrent(token: symbol): boolean;
  /** The open canvas's live state, folded into the status word (ACCT-040). */
  liveState(state: LiveState | null): void;
  /** Ends every outbox's sending and notifies the app (ACCT-043). */
  sessionLost(): void;
  asUser: Sync["asUser"];
}

/** An Edit with its item's kind, which the session resolves from what it has received or created. */
export interface LocalWrite {
  readonly kind: ItemKind;
  readonly edit: Edit;
}

/** This tab's unconfirmed state of one item: what the overlay shows (ACCT-027). */
export type Unconfirmed = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    /** create: never confirmed (shown on its own); update: groups over a received item; delete: hidden; restore: shown again. */
    readonly op: "create" | "update" | "delete" | "restore";
    readonly groups: { readonly [G in GroupOf<K>]?: GroupValue<K, G> };
  };
}[ItemKind];

/** Resolves once every write of the act is answered. A feature rarely awaits it. */
export interface ActOutcome {
  /** COLLAB-054: the second add becomes a jump; the second arrow is refused silently. */
  readonly collisions: readonly Collision[];
}

/** A set of writes whose answers end with one discarded-edits toast (ACCT-017, ACCT-073). */
export interface Drain {
  seal(): void;
}

/** What a canvas's outbox needs from the session attached to it. A closed canvas has none. */
export interface OutboxSink {
  /** Acks and refusal rows, as Inbound, for the session's one merge. */
  settle(rows: readonly Inbound[]): void;
  /** ACCT-016: is this group being typed in? Then a refused change is re-sent on top. */
  typingIn(id: ItemId, group: GroupName): boolean;
  /** ACCT-017: re-read the canvas before the backlog goes after a reconnect. */
  catchUp(): Promise<void>;
  /** ACCT-071: the received version of a group, the base of its first unconfirmed change. */
  baseOf(id: ItemId, group: GroupName): Version;
  /** The overlay changed without a local act: an adoption, an answer, a discard. */
  changed(): void;
}

export interface CanvasOutbox {
  readonly canvas: CanvasId;
  overlay(): ReadonlyMap<ItemId, Unconfirmed>;
  /** The kind of an item this outbox holds a slot for, shown or not: a deleted unsent create is hidden but known (OM-035). */
  kindOf(id: ItemId): ItemKind | undefined;
  /** One act (ACCT-011). Updates the overlay synchronously; gives every item one shared 350 ms deadline (ACCT-010). */
  put(writes: readonly LocalWrite[]): Promise<ActOutcome>;
  /** Pauses sending (not recording) until the returned function runs: loads and catch-ups (ACCT-017). */
  holdSends(): () => void;
  /** Entries from the pending store, with their writer, base and create key (ACCT-071, ACCT-073). Idempotent. */
  adopt(entries: readonly PendingEntry[], drain: Drain | null): void;
  attach(sink: OutboxSink): () => void;
  /** COLLAB-019, COLLAB-020: drop every unsent change; what is in flight is answered and then dropped. */
  discard(): void;
  /** ACCT-042: move debounce windows into the pending store and try one send now. */
  flushNow(): Promise<void>;
  /** ACCT-043: move debounce windows into the pending store without sending. */
  stash(): Promise<void>;
  /** ACCT-042: a change the pending store does not hold yet (its deadline has not written it). */
  readonly inWindow: boolean;
  /** ACCT-017: the catch-up, then the backlog with a drain. */
  reconnect(): Promise<void>;
  readonly unsaved: boolean;
  readonly retrying: boolean;
}

/** What the records outbox needs from the world store. */
export interface RecordSink {
  base(change: WorldChange): Version | null;
  settle(change: WorldChange, answer: RecordAnswer): void;
}

/** Workspace records: the same debounce, one-in-flight, pending and retry rules, sent as table writes. */
export interface RecordOutbox {
  overlay(): readonly WorldChange[];
  put(changes: readonly WorldChange[]): void;
  attach(sink: RecordSink): () => void;
  adopt(entries: readonly PendingEntry[], drain: Drain | null): void;
  flushNow(): Promise<void>;
  stash(): Promise<void>;
  readonly inWindow: boolean;
  readonly unsaved: boolean;
  readonly retrying: boolean;
}

export const DEBOUNCE_MS = 350;
/** ACCT-041: 2, 4, 8, 16, 32, then every 60 seconds. */
export const BACKOFF_MS = [2000, 4000, 8000, 16000, 32000, 60000];

// ---- the engine ----

type Group = { value: unknown; base: Version; seq: Seq };
/** One writer's unconfirmed state of one item: what one call will carry. */
interface Wave {
  writer: WriterId;
  op: Unconfirmed["op"];
  createKey: CreateKey | null;
  groups: Map<string, Group>;
  seq: Seq;
  /** ACCT-010: when this wave sends; null while nothing is waiting. */
  dueAt: number | null;
  /** ACCT-011: the waves of one act send in one call. */
  act: number;
  /** ACCT-017: the toast this wave's answer counts toward, if any. */
  drain: DrainImpl | null;
  /** Whether this writer's create has been sent at least once (a delete of a never-sent create is dropped, ACCT-013). */
  sent: boolean;
  /** ACCT-042, ACCT-071: this state is not in the pending store yet. Cleared when its entries are written. */
  dirty: boolean;
  outcome: ActWaiter[];
}
interface Flight {
  wave: Wave;
  write: OutgoingWrite;
  marks: SentMark[];
  groups: Map<string, Group>;
}
/**
 * One item's unconfirmed changes: a queue of waves, each under one writer, and at most one flight.
 * A local change joins the last wave when it is this tab's, else opens a new wave under this tab's
 * writer behind the adopted one, so every call carries exactly one writer.
 */
interface Slot {
  readonly id: ItemId;
  readonly kind: ItemKind;
  waves: Wave[];
  flight: Flight | null;
}
type SendResult = "ok" | "failed" | "session" | "none";
interface ActWaiter {
  pending: number;
  collisions: Collision[];
  resolve: (outcome: ActOutcome) => void;
}

class DrainImpl implements Drain {
  #open = 0;
  #sealed = false;
  readonly #items = new Set<string>();
  constructor(private readonly engine: Engine) {}
  take(): void {
    this.#open++;
  }
  discarded(item: string): void {
    this.#items.add(item);
  }
  answered(): void {
    this.#open--;
    this.#check();
  }
  seal(): void {
    this.#sealed = true;
    this.#check();
  }
  #check(): void {
    if (!this.#sealed || this.#open > 0 || this.#items.size === 0) return;
    this.engine.notify({ kind: "discarded", items: this.#items.size });
    this.#items.clear();
  }
}

class CanvasOutboxImpl implements CanvasOutbox {
  readonly #slots = new Map<ItemId, Slot>();
  #sink: OutboxSink | null = null;
  #holds = 0;
  #timer: (() => void) | null = null;
  #attempt = 0;
  #retryAt: number | null = null;
  #nextAct = 1;

  constructor(
    readonly canvas: CanvasId,
    private readonly engine: Engine,
  ) {}

  get unsaved(): boolean {
    for (const slot of this.#slots.values()) if (slot.flight || slot.waves.some((w) => w.dueAt !== null)) return true;
    return false;
  }
  get retrying(): boolean {
    return this.#retryAt !== null;
  }
  get inWindow(): boolean {
    for (const slot of this.#slots.values()) if (slot.waves.some((w) => w.dueAt !== null && w.dirty)) return true;
    return false;
  }

  /** The canvas this outbox writes to has just been created on the server: what waited for it goes now. */
  created(): void {
    this.#schedule();
  }

  /** ACCT-043: every waiting wave into the pending store, due or not. */
  stash(): Promise<void> {
    return this.#persist(true);
  }
  /**
   * ACCT-071, ACCT-042: the pending entries of every due wave the store does not hold yet, whether or
   * not a call can go now (offline, backing off, blocked behind a flight or a sibling, sends held).
   */
  async #persist(all: boolean): Promise<void> {
    const now = this.engine.clock.now();
    const puts: PendingEntry[] = [];
    const removes: SentMark[] = [];
    for (const slot of this.#slots.values()) {
      for (const wave of slot.waves) {
        if (!wave.dirty || wave.dueAt === null || (!all && wave.dueAt > now)) continue;
        const entries = this.#entriesOf(slot, { wave, groups: new Map(wave.groups) });
        puts.push(...entries.puts);
        removes.push(...entries.removes);
        wave.dirty = false;
      }
    }
    if (puts.length > 0) await this.engine.pending.write(puts, removes);
  }

  kindOf(id: ItemId): ItemKind | undefined {
    return this.#slots.get(id)?.kind;
  }
  overlay(): ReadonlyMap<ItemId, Unconfirmed> {
    const out = new Map<ItemId, Unconfirmed>();
    for (const slot of this.#slots.values()) {
      const shown = this.#fold(slot);
      if (shown) out.set(slot.id, shown);
    }
    return out;
  }
  /** The overlay of one slot: its flight, then its waves, later ones over earlier ones. */
  #fold(slot: Slot): Unconfirmed | null {
    let op: Unconfirmed["op"] | null = null;
    let groups: Record<string, unknown> = {};
    const apply = (wave: Wave, waveGroups: Map<string, Group>) => {
      switch (wave.op) {
        case "create":
          op = "create";
          groups = {};
          break;
        case "delete":
          op = wave.createKey !== null && !wave.sent ? null : "delete";
          groups = {};
          return;
        case "restore":
          op = op === "create" ? "create" : "restore";
          break;
        case "update":
          op ??= "update";
          break;
      }
      for (const [group, g] of waveGroups) groups[group] = g.value;
    };
    if (slot.flight) apply(slot.flight.wave, slot.flight.groups);
    for (const wave of slot.waves) apply(wave, wave.groups);
    if (op === null) return null;
    return { kind: slot.kind, id: slot.id, op, groups } as Unconfirmed;
  }

  attach(sink: OutboxSink): () => void {
    this.#sink = sink;
    return () => {
      if (this.#sink === sink) this.#sink = null;
    };
  }
  holdSends(): () => void {
    this.#holds++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.#holds--;
      this.#schedule();
    };
  }

  #slot(id: ItemId, kind: ItemKind): Slot {
    let slot = this.#slots.get(id);
    if (!slot) this.#slots.set(id, (slot = { id, kind, waves: [], flight: null }));
    return slot;
  }
  /**
   * The wave a local change joins: the last one when it is this tab's, else a new one behind it. Joining
   * a wave of an earlier act merges the two acts (`merged`), so the earlier act's other items still go
   * in the same call (ACCT-011).
   */
  #myWave(slot: Slot, act: number, merged: Set<number>): Wave {
    const last = slot.waves.at(-1);
    if (last && last.writer === this.engine.writer) {
      if (last.act !== act) merged.add(last.act);
      last.act = act;
      return last;
    }
    const wave: Wave = {
      writer: this.engine.writer, op: "update", createKey: null, groups: new Map(), seq: this.engine.nextSeq(),
      dueAt: null, act, drain: null, sent: false, dirty: true, outcome: [],
    };
    // A create confirmed in an earlier wave, then edited: an update. A never-sent create carries on in the new wave.
    slot.waves.push(wave);
    return wave;
  }

  put(writes: readonly LocalWrite[]): Promise<ActOutcome> {
    const act = this.#nextAct++;
    const now = this.engine.clock.now();
    const touched = new Set<Wave>();
    const merged = new Set<number>();
    for (const { kind, edit } of writes) {
      const slot = this.#slot(edit.id, kind);
      const wave = this.#myWave(slot, act, merged);
      touched.add(wave);
      switch (edit.op) {
        case "set": {
          const prior = wave.groups.get(edit.group);
          const base = prior?.base ?? (wave.op === "create" ? NO_VERSION : (this.#sink?.baseOf(edit.id, edit.group) ?? NO_VERSION));
          wave.groups.set(edit.group, { value: edit.value, base, seq: this.engine.nextSeq() });
          break;
        }
        case "create": {
          wave.op = "create";
          wave.createKey = newCreateKey();
          wave.sent = false;
          wave.groups = new Map();
          for (const [group, value] of Object.entries(splitFields(kind, edit.fields as ItemFields<ItemKind>))) {
            wave.groups.set(group, { value, base: NO_VERSION, seq: this.engine.nextSeq() });
          }
          break;
        }
        case "delete":
          // A never-sent create is dropped locally (ACCT-013). The groups stay with the wave: a restore in the
          // same window carries them (OM-035), and the wire ignores them on a delete.
          wave.op = "delete";
          break;
        case "restore":
          wave.op = wave.createKey !== null && !wave.sent ? "create" : "restore";
          break;
      }
    }
    // ACCT-011: the waves of an act this act joined share its deadline and go in its call.
    if (merged.size > 0) {
      for (const slot of this.#slots.values()) for (const wave of slot.waves) if (merged.has(wave.act)) touched.add(wave);
    }
    const waiter: ActWaiter = { pending: touched.size, collisions: [], resolve: () => {} };
    const landed = new Promise<ActOutcome>((resolve) => (waiter.resolve = resolve));
    for (const wave of touched) {
      wave.act = act;
      wave.dueAt = now + DEBOUNCE_MS;
      wave.dirty = true;
      wave.outcome.push(waiter);
    }
    if (touched.size === 0) waiter.resolve({ collisions: [] });
    this.#schedule();
    this.engine.emit();
    return landed;
  }

  adopt(entries: readonly PendingEntry[], drain: Drain | null): void {
    const byItem = new Map<string, PendingEntry[]>();
    for (const entry of entries) (byItem.get(entry.item) ?? byItem.set(entry.item, []).get(entry.item)!).push(entry);
    const act = this.#nextAct++;
    for (const [item, group] of byItem) {
      const kind = kindOf(group);
      if (!kind) continue;
      const slot = this.#slot(item as ItemId, kind);
      const writer = group[0].writer;
      const seq = Math.max(...group.map((e) => e.seq)) as Seq;
      // Idempotent: a wave of this writer that already holds this state, or a newer one, stands.
      const newest = (w: Wave) => Math.max(w.seq, ...[...w.groups.values()].map((g) => g.seq));
      if (slot.waves.some((w) => w.writer === writer && newest(w) >= seq) || (slot.flight && slot.flight.wave.writer === writer && newest(slot.flight.wave) >= seq)) continue;
      const wave: Wave = {
        writer, op: "update", createKey: null, groups: new Map(), seq,
        dueAt: this.engine.clock.now(), act, drain: drain as DrainImpl | null, sent: true, dirty: false, outcome: [],
      };
      for (const entry of group) {
        const body = entry.body;
        if (body.op === "create") {
          wave.op = "create";
          wave.createKey = body.createKey;
          for (const [g, encoded] of Object.entries(body.groups)) {
            const codec = codecOf(kind, g);
            if (!codec) continue;
            const value = codec.parse(encoded);
            if (isMalformed(value)) continue;
            wave.groups.set(g, { value, base: NO_VERSION, seq: entry.seq });
          }
        } else if (body.op === "update") {
          const value = codecOf(kind, entry.group)?.parse(body.value);
          if (value === undefined || isMalformed(value)) continue;
          wave.groups.set(entry.group, { value, base: body.base, seq: entry.seq });
        } else if (body.op === "delete") {
          wave.op = "delete";
        } else if (body.op === "restore") {
          wave.op = "restore";
        }
      }
      if (wave.op === "update" && wave.groups.size === 0) {
        // Entries no codec of this build can read: the server would get nothing, and a wave with nothing to
        // send would block the item for good. Dropped, and removed so the next boot does not find them again.
        console.error("Dropped pending entries this build cannot read", item, group.map((e) => e.group));
        void this.engine.pending.remove(group);
        if (slot.waves.length === 0 && !slot.flight) this.#slots.delete(slot.id);
        continue;
      }
      // An adopted wave goes behind what is already queued; a wave of this tab behind it waits for it.
      const mine = slot.waves.findIndex((w) => w.writer === this.engine.writer);
      if (mine >= 0) slot.waves.splice(mine, 0, wave);
      else slot.waves.push(wave);
    }
    this.#schedule();
    this.#sink?.changed();
    this.engine.emit();
  }

  discard(): void {
    for (const slot of this.#slots.values()) {
      this.#dropQueued(slot);
      if (!slot.flight) this.#slots.delete(slot.id);
    }
    this.#sink?.changed();
    this.engine.emit();
  }

  async flushNow(): Promise<void> {
    const now = this.engine.clock.now();
    for (const slot of this.#slots.values()) for (const wave of slot.waves) if (wave.dueAt !== null) wave.dueAt = now;
    this.#retryAt = null;
    await this.#tick(true);
  }

  async reconnect(): Promise<void> {
    this.#attempt = 0;
    this.#retryAt = null;
    const resume = this.holdSends();
    try {
      await this.#sink?.catchUp();
    } finally {
      const drain = this.engine.drains();
      const now = this.engine.clock.now();
      for (const slot of this.#slots.values()) {
        for (const wave of slot.waves) {
          wave.drain ??= drain;
          if (wave.dueAt !== null) wave.dueAt = now;
        }
      }
      drain.seal();
      resume();
    }
  }

  /** Drops every queued wave of a slot, settling the acts that waited on them (ACCT-011). */
  #dropQueued(slot: Slot): void {
    for (const wave of slot.waves) {
      for (const w of wave.outcome) settleWaiter(w, []);
      wave.outcome = [];
    }
    slot.waves = [];
  }

  /** ACCT-011: the acts that cannot go now: one of their items is in flight, or sits behind another wave. */
  #blocked(): Set<number> {
    const blocked = new Set<number>();
    for (const slot of this.#slots.values()) {
      const first = slot.waves[0];
      if (first && slot.flight) blocked.add(first.act);
      for (const later of slot.waves.slice(1)) blocked.add(later.act);
    }
    return blocked;
  }

  /**
   * The next moment the tick has work: the latest deadline among an unblocked act's waves, the retry, or
   * the deadline of a wave the pending store does not hold yet (ACCT-071: written when due, blocked or not).
   * A blocked act with nothing to persist arms nothing; the flight's answer reschedules it.
   */
  #schedule(): void {
    this.#timer?.();
    this.#timer = null;
    if (this.engine.halted || this.#holds > 0) return;
    let next: number | null = this.#retryAt;
    if (next === null) {
      const blocked = this.#blocked();
      const deadlines = new Map<number, number>();
      for (const slot of this.#slots.values()) {
        for (const wave of slot.waves) if (wave.dirty && wave.dueAt !== null && (next === null || wave.dueAt < next)) next = wave.dueAt;
        const wave = slot.waves[0];
        if (!wave || slot.flight || wave.dueAt === null || blocked.has(wave.act)) continue;
        deadlines.set(wave.act, Math.max(deadlines.get(wave.act) ?? wave.dueAt, wave.dueAt));
      }
      for (const deadline of deadlines.values()) if (next === null || deadline < next) next = deadline;
    }
    if (next === null) return;
    const delay = Math.max(0, next - this.engine.clock.now());
    this.#timer = this.engine.clock.after(delay, () => {
      this.#timer = null;
      void this.#tick(false);
    });
  }

  /** The debounce tick: pending entries, then one call per act and writer (ACCT-010, ACCT-011, ACCT-071). */
  async #tick(force: boolean): Promise<void> {
    if (this.engine.halted) return;
    // ACCT-071, ACCT-042: what is due is in the pending store before anything else is decided.
    await this.#persist(force);
    // A new canvas's items wait for the canvas: the server refuses, for good, what it cannot place yet.
    if (this.#holds > 0 || this.engine.creating(this.canvas)) return;
    if (!force && (this.#retryAt !== null && this.#retryAt > this.engine.clock.now())) return this.#schedule();
    if (!force && !this.engine.online) return;
    this.#retryAt = null;
    const now = this.engine.clock.now();
    // Due: the first wave of every slot with no flight. Waves of one act go together; an act with an
    // item in flight, or whose later wave sits behind another writer's, waits (ACCT-011).
    const due = new Map<string, { writer: WriterId; waves: { slot: Slot; wave: Wave }[] }>();
    const blocked = this.#blocked();
    for (const slot of this.#slots.values()) {
      const wave = slot.waves[0];
      if (!wave || slot.flight) continue;
      if (wave.dueAt === null || wave.dueAt > now) {
        if (wave.dueAt !== null) blocked.add(wave.act);
        continue;
      }
      const key = `${wave.act}:${wave.writer}`;
      (due.get(key) ?? due.set(key, { writer: wave.writer, waves: [] }).get(key)!).waves.push({ slot, wave });
    }
    const calls = [...due.entries()].filter(([, call]) => !call.waves.some(({ wave }) => blocked.has(wave.act)));
    if (calls.length === 0) return this.#schedule();
    const results = await Promise.all(calls.map(([, call]) => this.#send(call.writer, call.waves)));
    this.#backOff(results);
    this.#schedule();
  }

  /** ACCT-041: one step up the ladder per failed tick, reset by any success. */
  #backOff(results: readonly SendResult[]): void {
    if (results.includes("session")) return this.engine.sessionLost();
    if (results.includes("failed")) {
      this.#retryAt = this.engine.clock.now() + BACKOFF_MS[Math.min(this.#attempt, BACKOFF_MS.length - 1)];
      this.#attempt++;
    } else if (results.includes("ok")) this.#attempt = 0;
    this.engine.emit();
  }

  async #send(writer: WriterId, items: { slot: Slot; wave: Wave }[]): Promise<SendResult> {
    const flights: Flight[] = [];
    const puts: PendingEntry[] = [];
    const removes: SentMark[] = [];
    for (const { slot, wave } of items) {
      const flight = this.#flightOf(slot, wave);
      if (!flight) {
        // Nothing to send: a dropped unsent create stays, hidden, so an undo can bring it back (OM-035).
        wave.dueAt = null;
        for (const w of wave.outcome) settleWaiter(w, []);
        wave.outcome = [];
        continue;
      }
      slot.waves.shift();
      slot.flight = flight;
      wave.dueAt = null;
      wave.sent = true;
      wave.dirty = false;
      flights.push(flight);
      const entries = this.#entriesOf(slot, flight);
      puts.push(...entries.puts);
      removes.push(...entries.removes);
    }
    if (flights.length === 0) return "none";
    await this.engine.pending.write(puts, removes);
    for (const f of flights) f.wave.drain?.take();
    const outcome = await this.engine.vouch(await sendAct(this.engine.client, this.canvas, writer, flights.map((f) => f.write)));
    if (!outcome.ok) {
      for (const f of flights) {
        // Back into the queue ahead of anything newer, state intact, bases unchanged (ACCT-041).
        const slot = this.#slots.get(f.write.id as ItemId)!;
        slot.flight = null;
        f.wave.dueAt = this.engine.clock.now();
        slot.waves.unshift(f.wave);
        f.wave.drain?.answered();
      }
      return outcome.failure === "session" ? "session" : "failed";
    }
    const rows: Inbound[] = [];
    const clears: SentMark[] = [];
    flights.forEach((flight, i) => this.#answer(flight, outcome.answers[i], rows, clears));
    this.#sink?.settle(rows);
    this.#sink?.changed();
    await this.engine.pending.clear(clears);
    this.engine.emit();
    return "ok";
  }

  /** The write one wave carries now, and the groups it carries (so the answer clears exactly those). */
  #flightOf(slot: Slot, wave: Wave): Flight | null {
    const { id, kind } = slot;
    const base = { user: this.engine.user, scope: this.canvas, item: id, writer: wave.writer };
    const groups = new Map(wave.groups);
    switch (wave.op) {
      case "create": {
        const values: Record<string, unknown> = {};
        for (const [g, group] of groups) values[g] = group.value;
        return {
          wave, groups,
          write: { op: "create", kind, id, createKey: wave.createKey!, groups: values } as OutgoingWrite,
          marks: [{ ...base, group: "*", seq: wave.seq }],
        };
      }
      case "update":
      case "restore": {
        if (wave.op === "update" && groups.size === 0) return null;
        const based: Record<string, { base: Version; value: unknown }> = {};
        for (const [g, group] of groups) based[g] = { base: group.base, value: group.value };
        const marks = [...groups].map(([g, group]) => ({ ...base, group: g, seq: group.seq }));
        // A restore carries the groups changed in its window (an edit right after an undo of a deletion):
        // save_items un-deletes, then applies them under the guard.
        if (wave.op === "restore") marks.unshift({ ...base, group: "*", seq: wave.seq });
        return { wave, groups, write: { op: wave.op, kind, id, groups: based } as OutgoingWrite, marks };
      }
      case "delete":
        if (wave.createKey !== null && !wave.sent) return null;
        return { wave, groups: new Map(), write: { op: "delete", kind, id } as OutgoingWrite, marks: [{ ...base, group: "*", seq: wave.seq }] };
    }
  }

  /** ACCT-071: the pending entries of one send. A whole-item entry replaces the item's group entries. */
  #entriesOf(slot: Slot, flight: Pick<Flight, "wave" | "groups">): { puts: PendingEntry[]; removes: SentMark[] } {
    const { id, kind } = slot;
    const wave = flight.wave;
    const head = { user: this.engine.user, scope: this.canvas, item: id, writer: wave.writer };
    const encode = (g: string, value: unknown): JsonObject => codecOf(kind, g)!.encode(value);
    const groupMarks = [...flight.groups.keys()].map((g) => ({ ...head, group: g, seq: 0 as Seq }));
    switch (wave.op) {
      case "create": {
        const groups: Record<string, JsonObject> = {};
        for (const [g, codec] of codecs(kind)) {
          groups[g] = encode(g, flight.groups.get(g)?.value ?? codec.fallback);
        }
        return {
          puts: [{ ...head, group: "*", seq: wave.seq, body: { op: "create", kind, createKey: wave.createKey!, groups } }],
          removes: groupMarks,
        };
      }
      case "update":
      case "restore": {
        const puts: PendingEntry[] = [...flight.groups].map(([g, group]) => ({
          ...head, group: g, seq: group.seq, body: { op: "update", kind, base: group.base, value: encode(g, group.value) },
        }));
        if (wave.op === "update") return { puts, removes: [] };
        // The whole-item entry replaces the item's group entries, then this window's groups are put back.
        return { puts: [{ ...head, group: "*", seq: wave.seq, body: { op: "restore", kind } }, ...puts], removes: this.#allMarks(slot, wave) };
      }
      case "delete":
        return { puts: [{ ...head, group: "*", seq: wave.seq, body: { op: "delete", kind } }], removes: this.#allMarks(slot, wave) };
    }
  }
  #allMarks(slot: Slot, wave: Wave): SentMark[] {
    const head = { user: this.engine.user, scope: this.canvas, item: slot.id, writer: wave.writer, seq: 0 as Seq };
    return codecs(slot.kind).map(([g]) => ({ ...head, group: g }));
  }

  /** Reconciles one answer with the slot (the TODO slot rules of the sketch). */
  #answer(flight: Flight, answer: Answer, rows: Inbound[], clears: SentMark[]): void {
    const slot = this.#slots.get(flight.write.id as ItemId)!;
    const { wave, write } = flight;
    const { id, kind } = slot;
    slot.flight = null;
    const confirmed = () => clears.push(...flight.marks);
    const next = slot.waves[0];
    const inbound = (groups: Record<string, { value: unknown; version: Version; writer: WriterId }>, life?: { value: boolean; version: Version; writer: WriterId }) =>
      ({ kind, id, groups, life } as unknown as Inbound);
    const settleWave = (collisions: Collision[]) => {
      for (const w of wave.outcome) settleWaiter(w, collisions);
      wave.outcome = [];
    };
    const finish = () => {
      if (slot.waves.length === 0 && !slot.flight) this.#slots.delete(id);
      else for (const w of slot.waves) if (w.dueAt !== null) w.dueAt = Math.min(w.dueAt, this.engine.clock.now());
    };
    const rebaseNext = (versions: { readonly [g: string]: Version }) => {
      // The wave behind this one (another writer's, or this tab's behind an adopted one) goes on the versions this send got.
      if (!next) return;
      for (const [g, group] of next.groups) if (versions[g] !== undefined && group.base < versions[g]) group.base = versions[g];
    };
    const accepted = (versions: { readonly [g: string]: Version }) => {
      const groups: Record<string, { value: unknown; version: Version; writer: WriterId }> = {};
      for (const [g, group] of flight.groups) if (versions[g] !== undefined) groups[g] = { value: group.value, version: versions[g], writer: wave.writer };
      const life = versions.deleted !== undefined ? { value: write.op === "delete", version: versions.deleted, writer: wave.writer } : undefined;
      rows.push(inbound(groups, life));
      rebaseNext(versions);
    };
    const drop = () => {
      wave.drain?.answered();
      confirmed();
      settleWave([]);
      finish();
    };

    switch (answer.kind) {
      case "accepted":
        accepted(answer.versions);
        wave.drain?.answered();
        confirmed();
        settleWave([]);
        finish();
        return;
      case "conflict": {
        accepted(answer.versions);
        rows.push(answer.row);
        const rowGroups = answer.row.groups as Record<string, { value: unknown; version: Version; writer: WriterId } | undefined>;
        const resend = new Map<string, Group>();
        for (const g of answer.refused) {
          const sent = flight.groups.get(g);
          const theirs = rowGroups[g];
          if (!sent || !theirs) continue;
          if (this.engine.mine(theirs.writer) || this.#sink?.typingIn(id, g)) {
            // My own earlier save beat it, or the field is being typed in: re-send on top (ACCT-016).
            resend.set(g, { value: sent.value, base: theirs.version, seq: this.engine.nextSeq() });
          } else if (wave.drain && !sameValue(kind, g, sent.value, theirs.value)) {
            wave.drain.discarded(id);
          }
        }
        wave.drain?.answered();
        confirmed();
        if (resend.size > 0) {
          const again: Wave = { ...wave, op: "update", createKey: null, groups: resend, seq: this.engine.nextSeq(), dueAt: this.engine.clock.now(), sent: true, dirty: true, outcome: wave.outcome };
          wave.outcome = [];
          slot.waves.unshift(again);
        } else settleWave([]);
        finish();
        return;
      }
      case "raced":
        // Two sends of this create overlapped (a retry or a replay against a call still running): the row is
        // the landed create. Back to the head of the queue, state intact, so the next tick re-sends it with the
        // same key and save_items takes the matching-key path (ACCT-052).
        if (answer.row) rows.push(answer.row);
        wave.drain?.answered();
        wave.dueAt = this.engine.clock.now();
        slot.waves.unshift(wave);
        return;
      case "idTaken":
        console.error("A create reused an id the canvas already holds (ACCT-052)", id);
        rows.push(answer.row);
        this.#dropQueued(slot);
        drop();
        return;
      case "gone":
        if (answer.row) rows.push(answer.row);
        this.#dropQueued(slot);
        drop();
        return;
      case "forbidden":
        this.#dropQueued(slot);
        drop();
        return;
      case "collision":
        if (answer.row) rows.push(answer.row);
        this.#dropQueued(slot);
        wave.drain?.answered();
        confirmed();
        settleWave([{ id, rule: answer.rule }]);
        finish();
        return;
      case "invalid":
        console.error("The server refused a write as invalid", id, answer.detail);
        this.#dropQueued(slot);
        drop();
        return;
    }
  }
}

function settleWaiter(waiter: ActWaiter, collisions: Collision[]): void {
  waiter.collisions.push(...collisions);
  if (--waiter.pending <= 0) waiter.resolve({ collisions: waiter.collisions });
}
function kindOf(entries: readonly PendingEntry[]): ItemKind | null {
  for (const e of entries) if (e.body.op !== "record") return e.body.kind;
  return null;
}
/** Every group's codec of one kind, for code that walks the groups by name. */
function codecs(kind: ItemKind): [string, GroupCodec<unknown>][] {
  return Object.entries(SCHEMA[kind]) as [string, GroupCodec<unknown>][];
}

// ---- workspace records ----

type RecordSlot = {
  readonly key: string;
  change: WorldChange;
  seq: Seq;
  writer: WriterId;
  dueAt: number | null;
  /** The base a replayed entry was stored with (ACCT-073); undefined: read from the sink at send time. */
  base: Version | null | undefined;
  drain: DrainImpl | null;
  /** ACCT-042: this state is not in the pending store yet. */
  dirty: boolean;
  flight: { change: WorldChange; seq: Seq; writer: WriterId; base: Version | null } | null;
};

/** One slot per record. A canvas's create has its own key, so a rename in the same window never replaces it. */
const recordKey = (change: WorldChange): string => {
  switch (change.op) {
    case "preferences":
      return "preferences";
    case "placement":
      return `placement:${change.canvas}`;
    case "folder":
      return `folder:${change.folder.id}`;
    case "deleteFolder":
      return `folder:${change.folder}`;
    case "createCanvas":
      return `create:${change.canvas}`;
    default:
      return `canvas:${change.canvas}`;
  }
};

class RecordOutboxImpl implements RecordOutbox {
  readonly #slots = new Map<string, RecordSlot>();
  #sink: RecordSink | null = null;
  #timer: (() => void) | null = null;
  #attempt = 0;
  #retryAt: number | null = null;

  constructor(private readonly engine: Engine) {}

  get unsaved(): boolean {
    return this.#slots.size > 0;
  }
  get retrying(): boolean {
    return this.#retryAt !== null;
  }
  get inWindow(): boolean {
    for (const slot of this.#slots.values()) if (slot.dueAt !== null && slot.dirty) return true;
    return false;
  }
  stash(): Promise<void> {
    return this.#persist(true);
  }
  /** ACCT-071, ACCT-042: every due slot the store does not hold yet, whether or not it can send now. */
  async #persist(all: boolean): Promise<void> {
    const now = this.engine.clock.now();
    const puts: PendingEntry[] = [];
    for (const slot of this.#slots.values()) {
      if (!slot.dirty || slot.dueAt === null || (!all && slot.dueAt > now)) continue;
      puts.push(this.#entryOf(slot, slot.change, slot.seq, slot.writer, this.#baseOf(slot)));
      slot.dirty = false;
    }
    if (puts.length > 0) await this.engine.pending.write(puts, []);
  }
  #baseOf(slot: RecordSlot): Version | null {
    return slot.base !== undefined ? slot.base : (this.#sink?.base(slot.change) ?? null);
  }
  #entryOf(slot: RecordSlot, change: WorldChange, seq: Seq, writer: WriterId, base: Version | null): PendingEntry {
    return { user: this.engine.user, scope: "world", item: slot.key, group: "*", writer, seq, body: { op: "record", change: change as unknown as JsonObject, base } };
  }
  overlay(): readonly WorldChange[] {
    const out: WorldChange[] = [];
    for (const slot of this.#slots.values()) {
      if (slot.flight) out.push(slot.flight.change);
      if (slot.dueAt !== null) out.push(slot.change);
    }
    return out;
  }
  attach(sink: RecordSink): () => void {
    this.#sink = sink;
    return () => {
      if (this.#sink === sink) this.#sink = null;
    };
  }
  /** One mutable slot per key: a change made while the slot's flight is out waits in the same slot. */
  put(changes: readonly WorldChange[]): void {
    const now = this.engine.clock.now();
    for (const change of changes) {
      const key = recordKey(change);
      const prior = this.#slots.get(key);
      if (prior) {
        prior.change = prior.dueAt !== null ? mergeRecord(prior.change, change) : change;
        prior.seq = this.engine.nextSeq();
        prior.writer = this.engine.writer;
        prior.dueAt = now + DEBOUNCE_MS;
        prior.base = undefined;
        prior.dirty = true;
      } else {
        this.#slots.set(key, { key, change, seq: this.engine.nextSeq(), writer: this.engine.writer, dueAt: now + DEBOUNCE_MS, base: undefined, drain: null, dirty: true, flight: null });
      }
    }
    this.#schedule();
    this.engine.emit();
  }
  adopt(entries: readonly PendingEntry[], drain: Drain | null): void {
    for (const entry of entries) {
      if (entry.body.op !== "record") continue;
      if (this.#slots.has(entry.item)) continue; // a live change or flight of this tab stands (ACCT-044)
      this.#slots.set(entry.item, {
        key: entry.item, change: entry.body.change as unknown as WorldChange, seq: entry.seq, writer: entry.writer,
        dueAt: this.engine.clock.now(), base: entry.body.base, drain: drain as DrainImpl | null, dirty: false, flight: null,
      });
    }
    this.#schedule();
    this.engine.emit();
  }
  async flushNow(): Promise<void> {
    const now = this.engine.clock.now();
    for (const slot of this.#slots.values()) if (slot.dueAt !== null) slot.dueAt = now;
    this.#retryAt = null;
    await this.#tick(true);
  }
  creating(canvas: CanvasId): boolean {
    return this.#slots.has(`create:${canvas}`);
  }
  /** A canvas's rename or placement waits for its pending create, and a placement for its pending folder (ACCT-025): the server knows neither before the insert. */
  #waits(slot: RecordSlot): boolean {
    const { change } = slot;
    const folder = change.op === "placement" ? change.patch.folderId : change.op === "createCanvas" ? change.placement.folderId : null;
    if (folder && this.#slots.get(`folder:${folder}`)?.change.op === "folder") return true;
    const i = slot.key.indexOf(":");
    if (i < 0) return false;
    const prefix = slot.key.slice(0, i);
    return (prefix === "canvas" || prefix === "placement") && this.#slots.has(`create:${slot.key.slice(i + 1)}`);
  }
  #ready(slot: RecordSlot, now: number): boolean {
    return !slot.flight && slot.dueAt !== null && slot.dueAt <= now && !this.#waits(slot);
  }
  #schedule(): void {
    this.#timer?.();
    this.#timer = null;
    if (this.engine.halted) return;
    let next: number | null = this.#retryAt;
    if (next === null) {
      for (const slot of this.#slots.values()) {
        if (slot.dueAt === null) continue;
        // A due slot that can send, or one the pending store does not hold yet (persisted at its deadline, flight or not).
        if ((slot.dirty || (!slot.flight && !this.#waits(slot))) && (next === null || slot.dueAt < next)) next = slot.dueAt;
      }
    }
    if (next === null) return;
    this.#timer = this.engine.clock.after(Math.max(0, next - this.engine.clock.now()), () => {
      this.#timer = null;
      void this.#tick(false);
    });
  }
  async #tick(force: boolean): Promise<void> {
    if (this.engine.halted) return;
    await this.#persist(force);
    if (!force && this.#retryAt !== null && this.#retryAt > this.engine.clock.now()) return this.#schedule();
    if (!force && !this.engine.online) return;
    this.#retryAt = null;
    const now = this.engine.clock.now();
    const due = [...this.#slots.values()].filter((s) => this.#ready(s, now));
    if (due.length === 0) return this.#schedule();
    const results = await Promise.all(due.map((slot) => this.#send(slot)));
    if (results.includes("session")) return this.engine.sessionLost();
    if (results.includes("failed")) {
      this.#retryAt = this.engine.clock.now() + BACKOFF_MS[Math.min(this.#attempt, BACKOFF_MS.length - 1)];
      this.#attempt++;
    } else this.#attempt = 0;
    this.engine.emit();
    this.#schedule();
  }
  async #send(slot: RecordSlot): Promise<SendResult> {
    const { change, seq, writer } = slot;
    const base = this.#baseOf(slot);
    slot.flight = { change, seq, writer, base };
    slot.dueAt = null;
    slot.dirty = false;
    const mark: SentMark = { user: this.engine.user, scope: "world", item: slot.key, group: "*", writer, seq };
    await this.engine.pending.write([this.#entryOf(slot, change, seq, writer, base)], []);
    slot.drain?.take();
    const outcome = await this.engine.vouch(await sendWorldChange(this.engine.client, writer, change, base));
    // ACCT-017, ACCT-073: a replayed rename someone else beat counts toward the toast like any refused group.
    if (outcome.ok && outcome.answer.kind === "conflict") slot.drain?.discarded(slot.key);
    slot.drain?.answered();
    slot.flight = null;
    if (!outcome.ok) {
      // Back into the slot, ahead of nothing newer: a change made meanwhile is laid over the failed one (ACCT-041).
      if (slot.dueAt === null) {
        slot.change = change;
        slot.seq = seq;
        slot.writer = writer;
        slot.base = base;
      } else slot.change = mergeRecord(change, slot.change);
      slot.dueAt = this.engine.clock.now();
      slot.dirty = true;
      return outcome.failure === "session" ? "session" : "failed";
    }
    this.#sink?.settle(change, outcome.answer);
    if (slot.dueAt === null) this.#slots.delete(slot.key);
    if (change.op === "createCanvas") this.engine.created(change.canvas);
    await this.engine.pending.clear([mark]);
    this.engine.emit();
    return "ok";
  }
}

function mergeRecord(prior: WorldChange, next: WorldChange): WorldChange {
  if (prior.op === "preferences" && next.op === "preferences") return { op: "preferences", patch: { ...prior.patch, ...next.patch } };
  if (prior.op === "placement" && next.op === "placement") return { op: "placement", canvas: next.canvas, patch: { ...prior.patch, ...next.patch } };
  return next;
}

// ---- the engine ----

class Engine implements SyncInternals {
  readonly writer: WriterId = newWriterId();
  readonly user: UserId;
  readonly client: SupabaseClient;
  readonly feed: LiveFeed;
  readonly clock: Clock;
  readonly notify: (notice: Notice) => void;
  pending: PendingStore = new MemoryStore();
  halted = false;
  online = true;
  readonly #outboxes = new Map<CanvasId, CanvasOutboxImpl>();
  readonly #records = new RecordOutboxImpl(this);
  readonly #adopted = new Set<WriterId>();
  readonly #listeners = new Set<() => void>();
  readonly #cleanups: (() => void)[] = [];
  /** The Web Lock releases: this tab's writer and every writer it adopted. Released on stop, and when saving halts. */
  readonly #locks: (() => void)[] = [];
  #stashed: Promise<unknown> = Promise.resolve();
  #seq = 0;
  #live: LiveState | null = null;
  #current: { token: symbol; close: () => void } | null = null;
  #stopped = false;
  #signingOut = false;

  constructor(deps: SyncDeps) {
    this.client = deps.client;
    this.user = deps.session.user.id as UserId;
    this.feed = deps.feed ?? memoryFeed();
    this.clock = deps.clock ?? realClock;
    this.notify = deps.notify;
    if (deps.pending) this.pending = deps.pending;
  }

  async start(given: PendingStore | undefined, movedFrom: string | null): Promise<void> {
    await this.#holdLock(this.writer);
    // ACCT-076: a store that fails later (quota, a dropped connection) degrades to memory and saving goes on.
    this.pending = degrading(given ?? (await openPendingStore()));
    // ACCT-061, ACCT-074, ACCT-037. Not after another tab has changed the user: this would delete the new user's entries.
    if (!(await this.#sessionFailure())) await this.pending.purge(this.user, movedFrom as UserId | null);
    if (typeof window !== "undefined") {
      this.online = navigator.onLine;
      const on = (name: string, fn: (e: Event) => void) => {
        window.addEventListener(name, fn);
        this.#cleanups.push(() => window.removeEventListener(name, fn));
      };
      on("online", () => {
        this.online = true;
        this.emit();
        for (const outbox of this.#outboxes.values()) void outbox.reconnect();
        void this.#records.flushNow();
      });
      on("offline", () => {
        this.online = false;
        this.emit();
      });
      on("pagehide", () => {
        for (const outbox of this.#outboxes.values()) void outbox.flushNow();
        void this.#records.flushNow();
      });
      on("beforeunload", (e) => {
        if (this.#leaveArmed()) {
          e.preventDefault();
          (e as BeforeUnloadEvent).returnValue = "";
        }
      });
    }
    const { data } = this.client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && !this.#signingOut && !this.#stopped) this.sessionLost();
    });
    this.#cleanups.push(() => data.subscription.unsubscribe());
  }

  /** ACCT-042: a change sits in a debounce window, or anything is unconfirmed with no durable store. */
  #leaveArmed(): boolean {
    if (!this.pending.durable && this.state().unsaved) return true;
    if (this.#records.inWindow) return true;
    for (const outbox of this.#outboxes.values()) if (outbox.inWindow) return true;
    return false;
  }

  async #holdLock(name: WriterId): Promise<void> {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) return;
    await new Promise<void>((granted) => {
      void locks.request(`writer:${name}`, () => {
        granted();
        return new Promise<void>((release) => this.#keepLock(release));
      });
    });
  }
  /** Holds a lock's release until the tab stops or halts; a lock granted after that is released at once. */
  #keepLock(release: () => void): void {
    if (this.#stopped || this.halted) release();
    else this.#locks.push(release);
  }
  /**
   * ACCT-043, ACCT-073: a halted tab sends nothing more, so its writer locks are released: the tab the user
   * signs in on next (a magic link opens a new one) can adopt the kept entries.
   */
  #releaseLocks(): void {
    for (const release of this.#locks.splice(0)) release();
  }
  /** ACCT-073: the lock of a dead tab's writer is free; taking it makes its entries this tab's. */
  async #adoptWriter(writer: WriterId): Promise<boolean> {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) return true; // no liveness signal: replay everything
    return new Promise<boolean>((decide) => {
      void locks.request(`writer:${writer}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          decide(false);
          return;
        }
        decide(true);
        return new Promise<void>((release) => this.#keepLock(release));
      });
    });
  }

  nextSeq(): Seq {
    return ++this.#seq as Seq;
  }
  mine(writer: WriterId): boolean {
    return writer === this.writer || this.#adopted.has(writer);
  }
  outbox(canvas: CanvasId): CanvasOutbox {
    let outbox = this.#outboxes.get(canvas);
    if (!outbox) this.#outboxes.set(canvas, (outbox = new CanvasOutboxImpl(canvas, this)));
    return outbox;
  }
  records(): RecordOutbox {
    return this.#records;
  }
  creating(canvas: CanvasId): boolean {
    return this.#records.creating(canvas);
  }
  created(canvas: CanvasId): void {
    this.#outboxes.get(canvas)?.created();
  }
  drains(): DrainImpl {
    return new DrainImpl(this);
  }

  /**
   * Entries this tab may send: those of writers whose lock it could take. Its own entries are already in
   * its outboxes (a flight, a retry, a stashed window), so adopting them again would send them twice.
   */
  async #adoptable(entries: readonly PendingEntry[]): Promise<PendingEntry[]> {
    const writers = new Set(entries.map((e) => e.writer));
    for (const writer of writers) {
      if (this.mine(writer)) continue;
      if (await this.#adoptWriter(writer)) this.#adopted.add(writer);
    }
    return entries.filter((e) => e.writer !== this.writer && this.mine(e.writer));
  }

  async adoptFor(canvas: CanvasId): Promise<void> {
    const entries = await this.#adoptable(await this.pending.load(this.user, canvas));
    if (entries.length === 0) return;
    const drain = this.drains();
    this.outbox(canvas).adopt(entries, drain);
    drain.seal();
  }

  async replay(world: World, except: CanvasId | null): Promise<void> {
    const mine = await this.#adoptable(await this.pending.load(this.user));
    const drain = this.drains();
    const byScope = new Map<string, PendingEntry[]>();
    for (const e of mine) (byScope.get(e.scope) ?? byScope.set(e.scope, []).get(e.scope)!).push(e);
    this.#records.adopt(byScope.get("world") ?? [], drain); // first: a canvas whose create is pending is not gone
    byScope.delete("world");
    for (const [scope, group] of byScope) {
      const canvas = scope as CanvasId;
      const entry = world.canvases.find((c) => c.id === canvas);
      if (entry ? entry.role === "viewer" : !this.creating(canvas)) {
        await this.pending.remove(group); // ACCT-073, ACCT-065: canvas gone or not editable, dropped silently
        continue;
      }
      if (canvas === except) continue; // openCanvas adopts these after its catch-up
      this.outbox(canvas).adopt(group, drain);
    }
    drain.seal();
  }

  claim(close: () => void): symbol {
    this.#current?.close();
    const token = Symbol("open canvas");
    this.#current = { token, close };
    return token;
  }
  isCurrent(token: symbol): boolean {
    return this.#current?.token === token;
  }
  liveState(state: LiveState | null): void {
    this.#live = state;
    this.emit();
  }
  get live(): LiveState | null {
    return this.#live;
  }

  state(): SaveState {
    let unsaved = this.#records.unsaved;
    let retrying = this.#records.retrying;
    for (const outbox of this.#outboxes.values()) {
      unsaved ||= outbox.unsaved;
      retrying ||= outbox.retrying;
    }
    return { unsaved, retrying, online: this.online, durable: this.pending.durable, halted: this.halted };
  }
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
  emit(): void {
    for (const l of this.#listeners) l();
  }

  async settled(): Promise<boolean> {
    await Promise.all([this.#records.flushNow(), ...[...this.#outboxes.values()].map((o) => o.flushNow())]);
    return new Promise((resolve) => {
      const check = () => {
        const { unsaved, retrying, online, halted } = this.state();
        if (unsaved && !retrying && online && !halted) return;
        unsubscribe();
        resolve(!unsaved);
      };
      const unsubscribe = this.subscribe(check);
      check();
    });
  }

  /** Why the session in this browser no longer speaks for this user, or null while it does. */
  async #sessionFailure(): Promise<Failure | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) return failureOf(error);
    return data.session?.user.id === this.user ? null : "session";
  }
  /**
   * ACCT-037: a request carries whichever session the browser holds when it leaves, and another tab may have
   * changed the user by then. An answer counts only while the session is still this user's. Any other is a
   * failure, so the change stays pending where a refusal would drop it.
   */
  async vouch<T>(outcome: T): Promise<T | { readonly ok: false; readonly failure: Failure }> {
    const failure = await this.#sessionFailure();
    return failure ? { ok: false, failure } : outcome;
  }
  async asUser<T>(read: Promise<T>): Promise<T> {
    const result = await read;
    if (await this.#sessionFailure()) throw new Error("the session is no longer this user's");
    return result;
  }

  /** What sits in a debounce window goes into the pending store, so the next boot replays it (ACCT-043, ACCT-037). */
  #stash(): Promise<unknown> {
    if (this.#signingOut) return this.#stashed; // ACCT-074: signing out has just emptied the store
    return (this.#stashed = Promise.allSettled([this.#stashed, this.#records.stash(), ...[...this.#outboxes.values()].map((o) => o.stash())]));
  }
  sessionLost(): void {
    if (this.halted) return;
    const unsaved = this.state().unsaved;
    this.halted = true;
    void this.#stash().then(() => this.#releaseLocks()); // the locks go last, so the next tab can adopt it all
    this.emit();
    this.notify({ kind: "sessionLost", pending: !unsaved ? "none" : this.pending.durable ? "kept" : "lost" });
  }

  async signOut(): Promise<void> {
    this.#signingOut = true;
    this.halted = true;
    this.#releaseLocks();
    await this.pending.purge(null);
    await this.client.auth.signOut({ scope: "local" });
    this.emit();
  }

  async stop(): Promise<void> {
    if (this.#stopped) return;
    this.#stopped = true;
    this.halted = true;
    this.#current?.close();
    for (const cleanup of this.#cleanups.splice(0)) cleanup();
    await this.#stash();
    this.#releaseLocks();
    this.pending.close();
    this.emit();
  }
}

/**
 * Mints this tab's writer id and holds a Web Lock named after it for the tab's life (ACCT-044);
 * opens the pending store, in memory when IndexedDB is refused (ACCT-076); purges every other
 * user's entries (ACCT-061, ACCT-074). Wires, itself: `online` and `offline` (ACCT-017, ACCT-041);
 * `pagehide`, which moves debounce windows into the pending store and tries one last send
 * (ACCT-042); `beforeunload`, armed while anything is unconfirmed with no durable store (ACCT-042,
 * ACCT-076); and auth, so a session lost without sign-out halts saving, keeps the store and
 * notifies `sessionLost` (ACCT-043). Sends nothing until openWorld replays.
 */
export async function startSync(deps: SyncDeps): Promise<Sync> {
  const engine = new Engine(deps);
  await engine.start(deps.pending, deps.movedFrom ?? null);
  return {
    state: () => engine.state(),
    subscribe: (l) => engine.subscribe(l),
    settled: () => engine.settled(),
    asUser: (read) => engine.asUser(read),
    signOut: () => engine.signOut(),
    stop: () => engine.stop(),
    [internals]: engine,
  };
}

/** The open canvas's live state, for the status word at the canvas level. */
export function liveStateOf(sync: Sync): LiveState | null {
  return (sync[internals] as Engine).live;
}
