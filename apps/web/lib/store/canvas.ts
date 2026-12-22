import { readCanvasItems, type Inbound } from "@/lib/items";
import {
  NO_VERSION,
  SCHEMA,
  buildView,
  emptiedDocs,
  project,
  remove,
  set,
  strandedDocs,
  type CanvasContent,
  type CanvasId,
  type CanvasView,
  type Change,
  type DocId,
  type Edit,
  type GroupCodec,
  type GroupOf,
  type GroupValue,
  type ItemId,
  type ItemKind,
  type ItemOf,
  type SetChange,
  type UserId,
  type Version,
} from "@/lib/model";
import type { Role } from "@/lib/world";
import { createStacks, extendRun, planStep, recordStep, type Knowledge, type Run, type Stack, type StepMemo } from "./history";
import type { LiveState } from "./live";
import { foreignSinceOf, merge, versionOf, type ItemRecord, type Known } from "./received";
import { internals, type ActOutcome, type CanvasOutbox, type LocalWrite, type OutboxSink, type SyncInternals } from "./sync";
import { enterCanvas, type WorldStore } from "./workspace";

// One open canvas. Public: CanvasSession, Field, Grip, FocusOptions, Loss, Removal, Undone,
// ActReceipt, openCanvas, isSuperseded, CanvasUnavailable, CanvasSuperseded, HeldElsewhere.

/** Ends what the person was doing when someone else deleted it (COLLAB-053). */
export interface Removal {
  readonly id: ItemId;
  /** `updated_by` of the deletion. */
  readonly by: UserId | null;
  /** Your own other tab or device did it: end the edit, but never toast about your own act (COLLAB-056). */
  readonly fromYou: boolean;
}
/** Why a hold ended against the holder's will: someone else deleted the item (COLLAB-053), or the role dropped to viewer (COLLAB-019). */
export type Loss = { readonly kind: "deleted"; readonly removal: Removal } | { readonly kind: "readOnly" };
export interface FocusOptions {
  /**
   * The stack the typing lands on. `{ page }`: one step per run, ended by a 1 s pause, seal, release
   * or any other act (EDIT-081). `"canvas"`: one step per focus, the node text commit (CANVAS-039).
   * `"none"`: renames and slide titles (EDIT-085, PRES-013).
   */
  readonly stack: Stack | "none";
  /** The edit ends and its unsent text is discarded; the UI shows the toast for the loss. */
  readonly onLost: (loss: Loss) => void;
}
/** The text field being typed in: holds the group (COLLAB-051) and keeps the typer's text (ACCT-016). */
export interface Field<K extends ItemKind, G extends GroupOf<K>> {
  /** Applies at once and saves on the item's debounce (ACCT-010). */
  edit(value: GroupValue<K, G>): void;
  /** EDIT-081: a caret move by click or arrow key ends the typing step. */
  seal(): void;
  /** Blur: ends the step and the hold; a held remote text shows if nothing was typed after it (COLLAB-051). */
  release(): void;
}
/** A gesture in progress: holds the items whole (COLLAB-051). */
export interface Grip {
  /** Ends the hold and acts; the release saves after whatever was held and stands (ACCT-014). */
  commit(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt;
  cancel(): void;
}
export interface ActReceipt {
  readonly landed: Promise<ActOutcome>;
}
export type Undone = { readonly applied: true; readonly memo: StepMemo } | { readonly applied: false };

/**
 * One open canvas: everything a feature touches inside it. Hides the received layer, the overlay,
 * holds, the undo stacks, the live feed, debounce, versions, the pending store and the network.
 */
export interface CanvasSession {
  readonly id: CanvasId;
  /** Live: COLLAB-019 changes it; a viewer's session refuses acts (COLLAB-003). */
  role(): Role;
  view(): CanvasView;
  subscribe(listener: () => void): () => void;
  /**
   * The only write. Applies the changes at once, records one step on `stack` unless "none"
   * (CANVAS-038, EDIT-080), and saves them as one act (ACCT-010 to ACCT-016). Throws on a viewer's
   * session. A new step clears that stack's redo (CANVAS-038). Throws HeldElsewhere when a change
   * names a group this session holds through a Field, or an item it holds through a Grip.
   */
  act(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt;
  focus<K extends ItemKind, G extends GroupOf<K>>(id: ItemId<K>, group: G, options: FocusOptions): Field<K, G>;
  grip(ids: readonly ItemId[], options: { readonly onLost: (loss: Loss) => void }): Grip;
  /** CANVAS-040, EDIT-082, DEL-023: undoes the newest step that still has something to apply. */
  undo(stack: Stack): Undone;
  redo(stack: Stack): Undone;
  /** Every item someone else deleted, as it lands (COLLAB-053). focus and grip use it for onLost. */
  onRemoved(listener: (removal: Removal) => void): () => void;
  /** ACCT-027: stops live delivery and drops the stacks; the outbox keeps draining. Idempotent. */
  close(): void;
  /** True once closed, by `close`, a newer open, or the canvas leaving the world (COLLAB-020). */
  closed(): boolean;
  /** The live connection, for the canvas-level status word (ACCT-040). */
  liveState(): LiveState;
  /** The depth of a stack, for tests and the keyboard layer. */
  depth(stack: Stack): { readonly undo: number; readonly redo: number };
}

/** A programmer error: `act` on a held group or item. Use the Field or Grip that holds it. */
export class HeldElsewhere extends Error {}
export class CanvasUnavailable extends Error {
  constructor(readonly canvas: CanvasId) {
    super(`canvas ${canvas} is not in this account's world`);
  }
}
/** A newer openCanvas replaced this one: StrictMode's second effect run, or a quick canvas switch. Ignore it. */
export class CanvasSuperseded extends Error {
  constructor() {
    super("a newer openCanvas replaced this one");
  }
}
export function isSuperseded(cause: unknown): cause is CanvasSuperseded {
  return cause instanceof CanvasSuperseded;
}

/**
 * ACCT-027, ACCT-028, WS-003, WS-006: enter a canvas. See usage.md, call site 2, for the order:
 * stamp entry, new session (fresh stacks), hold this canvas's sends, start live delivery into a
 * buffer, read every row, merge, adopt this canvas's pending entries, flush the buffer, resume sends.
 * One open canvas per tab: a newer call closes the older session and rejects its promise with
 * CanvasSuperseded, so the app holds no AbortController. Throws on a failed or malformed read (ACCT-028).
 */
export function openCanvas(world: WorldStore, id: CanvasId): Promise<CanvasSession> {
  return Session.open(world, id);
}

/** DEL-027: how long a document left empty by a received frame may wait for the rest of its act. */
export const SETTLE_MS = 1000;

type Hold = { groups: Set<string> | "item"; snapshot: Map<string, unknown>; onLost: (loss: Loss) => void; field: boolean };

class Session implements CanvasSession {
  readonly #received = new Map<ItemId, ItemRecord>();
  readonly #held = new Map<ItemId, Hold[]>();
  readonly #stacks = createStacks();
  readonly #emptied = new Map<DocId, () => void>();
  readonly #listeners = new Set<() => void>();
  readonly #removed = new Set<(removal: Removal) => void>();
  readonly #outbox: CanvasOutbox;
  readonly #cleanups: (() => void)[] = [];
  #view: CanvasView | null = null;
  #items = new Map<string, ItemOf<ItemKind>>();
  #closed = false;
  #live: LiveState = "connecting";

  private constructor(
    readonly id: CanvasId,
    private readonly world: WorldStore,
    private readonly sync: SyncInternals,
  ) {
    this.#outbox = sync.outbox(id);
    const sink: OutboxSink = {
      settle: (rows) => this.#receive(rows),
      typingIn: (id, group) => (this.#held.get(id) ?? []).some((h) => h.field && h.groups !== "item" && h.groups.has(group)),
      catchUp: () => this.#catchUp(),
      baseOf: (id, group) => (this.#received.get(id)?.groups as Record<string, Known<unknown> | undefined> | undefined)?.[group]?.version ?? NO_VERSION,
      changed: () => {
        if (this.#closed) return;
        this.#rebuild();
        this.#emit();
      },
    };
    this.#cleanups.push(this.#outbox.attach(sink));
  }

  static async open(world: WorldStore, id: CanvasId): Promise<CanvasSession> {
    const s = world.sync[internals];
    if (!world.view().canvases.some((c) => c.id === id)) throw new CanvasUnavailable(id);
    world.act(enterCanvas(id, s.clock.now())); // WS-003
    const session = new Session(id, world, s); // fresh canvas and page stacks: WS-006, CANVAS-041, EDIT-084
    const token = s.claim(() => session.close()); // closes the session that was open; its unfinished open throws below
    const resume = session.#outbox.holdSends(); // ACCT-017, ACCT-073: catch up before this canvas sends
    const live = session.#listen(); // ACCT-027, ACCT-018: live rows start now and wait in a buffer
    try {
      const rows = await s.asUser(readCanvasItems(s.client, id)); // keyset-paged; ACCT-063: malformed data throws
      if (!s.isCurrent(token)) throw new CanvasSuperseded();
      session.#receive(rows);
      await s.adoptFor(id); // ACCT-027, ACCT-073: this canvas's pending entries laid over before the first render
      if (!s.isCurrent(token)) throw new CanvasSuperseded();
      live.flush();
      session.#watchWorld();
      return session;
    } catch (cause) {
      session.close();
      throw cause; // ACCT-028; the pending store is untouched
    } finally {
      resume(); // the backlog for this canvas goes now, after its catch-up (ACCT-073)
    }
  }

  /** The role has one owner, the world; a drop to viewer ends holds and drops unsent changes (COLLAB-019), a gone entry closes (COLLAB-020). */
  #watchWorld(): void {
    let role = this.role();
    this.#cleanups.push(
      this.world.subscribe(() => {
        const entry = this.world.view().canvases.find((c) => c.id === this.id);
        if (!entry) return this.close();
        if (entry.role === "viewer" && role !== "viewer") {
          this.#outbox.discard();
          this.#loseHolds(() => ({ kind: "readOnly" }));
          this.#rebuild();
        }
        role = entry.role;
      }),
    );
  }

  role(): Role {
    return this.world.view().canvases.find((c) => c.id === this.id)?.role ?? "viewer";
  }
  view(): CanvasView {
    return (this.#view ??= this.#rebuild());
  }
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
  closed(): boolean {
    return this.#closed;
  }
  liveState(): LiveState {
    return this.#live;
  }
  depth(stack: Stack): { readonly undo: number; readonly redo: number } {
    return this.#stacks.depth(stack);
  }

  act(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): ActReceipt {
    this.#guard(changes);
    return this.#act(stack, changes, memo, null);
  }
  /** A change on a held group or item must go through its Field or Grip. */
  #guard(changes: readonly Change[]): void {
    for (const change of changes) {
      for (const hold of this.#held.get(change.id) ?? []) {
        if (hold.groups === "item" || change.op !== "set" || hold.groups.has(change.group)) {
          throw new HeldElsewhere(`${change.id} is held; act through the Field or Grip that holds it`);
        }
      }
    }
  }
  #act(stack: Stack | "none", changes: readonly Change[], memo: StepMemo, run: Run | null): ActReceipt {
    if (this.role() === "viewer") throw new Error("a viewer's session refuses acts (COLLAB-003)");
    if (this.#closed) throw new Error("the canvas session is closed");
    if (!run) this.#stacks.sealRuns(); // EDIT-081: "any other act"
    if (stack !== "none") {
      const step = recordStep(changes, this.#knowledge(), memo, run);
      const top = run ? this.#stacks.peekUndo(stack) : undefined;
      const joined = top && extendRun(top, step, this.sync.clock.now());
      if (joined) {
        this.#stacks.popUndo(stack);
        this.#stacks.pushUndo(stack, joined);
      } else this.#stacks.record(stack, step); // clears that stack's redo (CANVAS-038)
    }
    return { landed: this.#commit(changes) };
  }

  /**
   * The one path from an Edit to the outbox, shared by act, Field.edit, Grip.commit, undo and
   * redo. Resolves each edit's kind from what is received or shown (a create carries its own);
   * drops a set on an item that is not shown; puts the act; rebuilds; emits.
   */
  #commit(edits: readonly Edit[]): Promise<ActOutcome> {
    const writes: LocalWrite[] = [];
    for (const edit of edits) {
      if (edit.op === "create") {
        writes.push({ kind: edit.kind, edit });
        continue;
      }
      const kind = this.#kindOf(edit.id);
      if (!kind) continue;
      if (edit.op === "set" && !this.view().item(edit.id)) continue;
      writes.push({ kind, edit });
    }
    const landed = this.#outbox.put(writes);
    this.#rebuild();
    this.#emit();
    return landed;
  }
  #kindOf(id: ItemId): ItemKind | undefined {
    return this.#received.get(id)?.kind ?? this.#outbox.kindOf(id);
  }

  focus<K extends ItemKind, G extends GroupOf<K>>(id: ItemId<K>, group: G, options: FocusOptions): Field<K, G> {
    const hold: Hold = { groups: new Set([group]), snapshot: this.#snapshot(id, [group]), onLost: options.onLost, field: true };
    this.#hold(id, hold);
    const runKey = `${id}:${group}`;
    const until = options.stack === "canvas" ? "release" : "pause";
    let open = true;
    return {
      edit: (value) => {
        if (!open) return;
        const run: Run = { field: runKey, until, lastAt: this.sync.clock.now(), sealed: false };
        // The hold keeps remote text off the screen, not the typer's own: the snapshot follows the typing.
        hold.snapshot.set(group, value);
        this.#act(options.stack, [set(id, group, value)], undefined, run);
      },
      seal: () => this.#stacks.sealRuns(),
      release: () => {
        if (!open) return;
        open = false;
        this.#stacks.sealRuns();
        this.#unhold(id, hold);
        this.#rebuild();
        this.#emit();
      },
    };
  }
  grip(ids: readonly ItemId[], options: { readonly onLost: (loss: Loss) => void }): Grip {
    const holds = ids.map((id): [ItemId, Hold] => [id, { groups: "item", snapshot: this.#snapshot(id, null), onLost: options.onLost, field: false }]);
    for (const [id, hold] of holds) this.#hold(id, hold);
    let open = true;
    const end = () => {
      if (!open) return;
      open = false;
      for (const [id, hold] of holds) this.#unhold(id, hold);
    };
    return {
      commit: (stack, changes, memo) => {
        end();
        return this.#act(stack, changes, memo, null);
      },
      cancel: () => {
        end();
        this.#rebuild();
        this.#emit();
      },
    };
  }
  #snapshot(id: ItemId, groups: readonly string[] | null): Map<string, unknown> {
    const item = this.view().item(id) as Record<string, unknown> | undefined;
    const kind = this.#kindOf(id);
    const out = new Map<string, unknown>();
    if (!item || !kind) return out;
    for (const [g, codec] of Object.entries(SCHEMA[kind]) as [string, GroupCodec<unknown>][]) {
      if (groups && !groups.includes(g)) continue;
      const value: Record<string, unknown> = {};
      for (const key of codec.keys) value[key] = item[key];
      out.set(g, value);
    }
    return out;
  }
  #hold(id: ItemId, hold: Hold): void {
    (this.#held.get(id) ?? this.#held.set(id, []).get(id)!).push(hold);
  }
  #unhold(id: ItemId, hold: Hold): void {
    const holds = this.#held.get(id);
    if (!holds) return;
    const i = holds.indexOf(hold);
    if (i >= 0) holds.splice(i, 1);
    if (holds.length === 0) this.#held.delete(id);
  }
  #loseHolds(loss: (id: ItemId) => Loss, only?: ItemId): void {
    for (const [id, holds] of [...this.#held]) {
      if (only !== undefined && id !== only) continue;
      this.#held.delete(id);
      for (const hold of holds) hold.onLost(loss(id));
    }
  }

  undo(stack: Stack): Undone {
    return this.#step(stack, "undo");
  }
  redo(stack: Stack): Undone {
    return this.#step(stack, "redo");
  }
  #step(stack: Stack, direction: "undo" | "redo"): Undone {
    if (this.role() === "viewer" || this.#closed) return { applied: false }; // CANVAS-038: inert while read-only
    this.#stacks.sealRuns();
    const pop = direction === "undo" ? this.#stacks.popUndo : this.#stacks.popRedo;
    for (let step = pop.call(this.#stacks, stack); step; step = pop.call(this.#stacks, stack)) {
      // Per group: skip it when anyone else saved it after the version the step was based on; their
      // change stands. Undoing a creation deletes only when no group was saved by anyone else since.
      // Undoing a deletion restores (CANVAS-040, EDIT-082).
      const plan = planStep(step, this.#knowledge());
      if (!plan) continue; // nothing left to apply: dropped, and the next one is undone in the same press
      const after = project(this.view(), plan.edits);
      if (emptiedDocs(this.view(), after).length > 0) continue; // DEL-023, NEW-67
      if (strandedDocs(this.view(), after).length > 0) continue; // NEW-81
      void this.#commit(plan.edits); // the path act takes: one act that saves like any edit (ACCT-011, ACCT-015)
      if (direction === "undo") this.#stacks.pushRedo(stack, plan.inverse);
      else this.#stacks.pushUndo(stack, plan.inverse);
      return { applied: true, memo: step.memo };
    }
    return { applied: false };
  }

  onRemoved(listener: (removal: Removal) => void): () => void {
    this.#removed.add(listener);
    return () => void this.#removed.delete(listener);
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    for (const cleanup of this.#cleanups.splice(0)) cleanup();
    for (const cancel of this.#emptied.values()) cancel();
    this.#emptied.clear();
    this.#held.clear();
    this.sync.liveState(null);
    this.#emit();
  }

  /** The one entry for received rows. Never touches #stacks (INV-018, COLLAB-052, CANVAS-041). */
  #receive(frame: readonly Inbound[]): void {
    if (this.#closed) return;
    const before = this.view();
    const removals: Removal[] = [];
    for (const row of frame) {
      const prev = this.#received.get(row.id);
      const next = merge(prev, row, (w) => this.sync.mine(w));
      this.#received.set(row.id, next);
      if (next.life.value && !(prev?.life.value ?? false) && row.life?.value) {
        removals.push({ id: row.id, by: next.by, fromYou: this.sync.mine(row.life.writer) || next.by === this.sync.user });
      }
    }
    this.#rebuild();
    const after = this.view();
    for (const removal of removals) {
      if (!this.#held.has(removal.id) && !this.#removed.size) continue;
      this.#loseHolds(() => ({ kind: "deleted", removal }), removal.id); // COLLAB-053
      for (const l of this.#removed) l(removal);
    }
    this.#watchEmptied(before, after); // DEL-027, NEW-61
    this.#emit();
  }
  /** DEL-027: a document a received frame left without sections is deleted after a settle window, by owners and editors. */
  #watchEmptied(before: CanvasView, after: CanvasView): void {
    if (this.role() === "viewer") return;
    for (const doc of emptiedDocs(before, after)) {
      if (this.#emptied.has(doc)) continue;
      const cancel = this.sync.clock.after(SETTLE_MS, () => {
        this.#emptied.delete(doc);
        const view = this.view();
        if (!view.docs.has(doc) || view.blocksOf(doc).some((b) => b.kind === "h1") || this.role() === "viewer") return;
        void this.#commit([{ ...remove(doc), offStack: true }]);
      });
      this.#emptied.set(doc, cancel);
    }
  }
  /** ACCT-017: the whole canvas again; the merge makes the re-read harmless. */
  async #catchUp(): Promise<void> {
    if (this.#closed) return;
    const rows = await this.sync.asUser(readCanvasItems(this.sync.client, this.id));
    this.#receive(rows);
  }
  /** Opens the live feed into a buffer that `flush` releases (ACCT-027). Rows go to #receive. */
  #listen(): { flush(): void } {
    let buffer: Inbound[] | null = [];
    const close = this.sync.feed.open(
      this.id,
      (frame) => {
        if (buffer) buffer.push(...frame);
        else this.#receive(frame);
      },
      (state) => {
        this.#live = state;
        this.sync.liveState(state);
        this.#emit();
      },
    );
    this.#cleanups.push(close);
    return {
      flush: () => {
        const rows = buffer ?? [];
        buffer = null;
        if (rows.length > 0) this.#receive(rows);
      },
    };
  }

  /** shown = unconfirmed, else held, else received (ACCT-014, ACCT-027, COLLAB-051). */
  #rebuild(): CanvasView {
    const overlay = this.#outbox.overlay();
    const content: { [K in ItemKind]: Map<ItemId<K>, ItemOf<K>> } = {
      node: new Map(), edge: new Map(), doc: new Map(), block: new Map(), slide: new Map(),
    };
    const items = new Map<string, ItemOf<ItemKind>>();
    const place = (kind: ItemKind, id: ItemId, groups: Map<string, unknown>) => {
      const flat: Record<string, unknown> = { id };
      for (const [g, codec] of Object.entries(SCHEMA[kind]) as [string, GroupCodec<unknown>][]) {
        const value = (groups.get(g) ?? codec.fallback) as Record<string, unknown>;
        for (const key of codec.keys) flat[key] = value[key];
      }
      const prev = this.#items.get(id);
      const item = (prev && sameItem(prev as Record<string, unknown>, flat) ? prev : flat) as ItemOf<ItemKind>;
      items.set(id, item);
      (content[kind] as Map<string, unknown>).set(id, item);
    };
    const ids = new Set<ItemId>([...this.#received.keys(), ...overlay.keys()]);
    for (const id of ids) {
      const record = this.#received.get(id);
      const unconfirmed = overlay.get(id);
      const kind = unconfirmed?.kind ?? record!.kind;
      const op = unconfirmed?.op;
      const shown = op === "create" || op === "restore" ? true : op === "delete" ? false : record ? !record.life.value : false;
      if (!shown) continue;
      const groups = new Map<string, unknown>();
      if (record) for (const [g, known] of Object.entries(record.groups) as [string, Known<unknown> | undefined][]) if (known) groups.set(g, known.value);
      for (const hold of this.#held.get(id) ?? []) for (const [g, value] of hold.snapshot) groups.set(g, value);
      if (unconfirmed) for (const [g, value] of Object.entries(unconfirmed.groups)) if (value !== undefined) groups.set(g, value);
      place(kind, id, groups);
    }
    this.#items = items;
    return (this.#view = buildView(content as CanvasContent));
  }
  #emit(): void {
    for (const l of this.#listeners) l();
  }

  /**
   * What undo reads: received versions, foreignSince, and the value a step writes back. That value is this
   * tab's unconfirmed change, else the account's copy: never the held snapshot. A held remote change was
   * saved before the act the step records (COLLAB-051: the act stands on top of it), so the value before
   * the act is theirs, and undoing the act restores theirs, not what the screen held (INV-018, CANVAS-038).
   */
  #knowledge(): Knowledge {
    const view = this.view();
    const overlay = this.#outbox.overlay();
    return {
      group: (id, group) => {
        const known = (this.#received.get(id)?.groups as Record<string, Known<unknown> | undefined> | undefined)?.[group];
        return known && { version: known.version, foreignSince: known.foreignSince };
      },
      shown: (id, group) => {
        const kind = this.#kindOf(id);
        if (!kind || !view.item(id)) return undefined;
        const codec = (SCHEMA[kind] as Record<string, GroupCodec<unknown>>)[group];
        if (!codec) return undefined;
        const unconfirmed = (overlay.get(id)?.groups as Record<string, unknown> | undefined)?.[group];
        const received = (this.#received.get(id)?.groups as Record<string, Known<unknown> | undefined> | undefined)?.[group]?.value;
        const value = unconfirmed ?? received ?? codec.fallback;
        return set(id as ItemId<"node">, group as "text", value as { text: string }) as SetChange;
      },
      item: (id) => {
        const record = this.#received.get(id);
        // A deleted unsent create has a slot but no overlay entry: known, and deleted (OM-035: undo brings it back).
        if (!record && !this.#outbox.kindOf(id)) return undefined;
        return {
          version: record ? versionOf(record) : NO_VERSION,
          foreignSince: record ? foreignSinceOf(record) : NO_VERSION,
          deleted: view.item(id) === undefined,
        };
      },
    };
  }
}

function sameItem(prev: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const keys = Object.keys(next);
  if (Object.keys(prev).length !== keys.length) return false;
  return keys.every((k) => prev[k] === next[k]);
}

export type { Version };
