import { NO_VERSION, remove, type DocId, type Edit, type GroupName, type ItemId, type SetChange, type Version } from "@/lib/model";

// Store-internal, pure: the undo steps and the stacks. Stack and StepMemo are public through index.ts.

/** CANVAS-038, EDIT-080: the canvas's stack, or one document's page stack. */
export type Stack = "canvas" | { readonly page: DocId };
/** What the page needs to put the caret back (EDIT-083). Opaque to the store. */
export type StepMemo = unknown;
/** CANVAS-038, EDIT-080: 80 steps per stack. */
export const STACK_DEPTH = 80;
/** EDIT-081: a typing run ends after this long a pause. */
export const RUN_PAUSE_MS = 1000;

/** EDIT-081: an open typing run a step can absorb. */
export interface Run {
  readonly field: string;
  readonly until: "pause" | "release";
  readonly lastAt: number;
  readonly sealed: boolean;
}

/**
 * One undo step: for every item and group the act changed, what to write back and the version the
 * act was based on (CANVAS-038). A step is built only from Edits, by recordStep or planStep, and
 * nothing that builds one takes an Inbound.
 */
export interface Step {
  readonly entries: readonly StepEntry[];
  readonly memo: StepMemo;
  readonly run: Run | null;
}
export type StepEntry =
  /** Write `change` back unless anyone else saved the group after `basedOn` (CANVAS-040). */
  | { readonly do: "write"; readonly change: SetChange; readonly basedOn: Version }
  /** Undo a creation: delete only while no group was saved by anyone else after `basedOn` (CANVAS-040). */
  | { readonly do: "delete"; readonly id: ItemId; readonly basedOn: Version }
  /** Undo a deletion: restore, which only the deleting writer may do (ACCT-013). */
  | { readonly do: "restore"; readonly id: ItemId };

/** What undo reads about the account's copy. */
export interface Knowledge {
  /** The group's received version and the highest version any other writer saved it at. */
  group(id: ItemId, group: GroupName): { readonly version: Version; readonly foreignSince: Version } | undefined;
  /** A set change carrying what the group shows now, to become the inverse entry. */
  shown(id: ItemId, group: GroupName): SetChange | undefined;
  /** The item as received: its highest version, the highest another writer saved any part of it at, and whether it is deleted. */
  item(id: ItemId): { readonly version: Version; readonly foreignSince: Version; readonly deleted: boolean } | undefined;
}

/** The before-values of an act, read from what showed when it was made. */
export function recordStep(edits: readonly Edit[], before: Knowledge, memo: StepMemo, run: Run | null): Step {
  const entries: StepEntry[] = [];
  for (const edit of edits) {
    if ("offStack" in edit && edit.offStack) continue;
    switch (edit.op) {
      case "set": {
        const shown = before.shown(edit.id, edit.group);
        if (shown) entries.push({ do: "write", change: shown, basedOn: before.group(edit.id, edit.group)?.version ?? NO_VERSION });
        break;
      }
      case "create":
        entries.push({ do: "delete", id: edit.id, basedOn: before.item(edit.id)?.version ?? NO_VERSION });
        break;
      case "delete":
        entries.push({ do: "restore", id: edit.id });
        break;
      case "restore":
        entries.push({ do: "delete", id: edit.id, basedOn: before.item(edit.id)?.version ?? NO_VERSION });
        break;
    }
  }
  return { entries, memo, run };
}

/**
 * CANVAS-040, EDIT-082. For each entry: skip it when `group.foreignSince > basedOn` (someone else
 * saved since; their change stands); otherwise emit its write, and an inverse entry based on the
 * received version now. Returns null when nothing is left to apply. Redo is the same function on
 * the redo stack.
 *
 * "Saved since" is "a higher version by another writer", not "the group no longer holds the version
 * the step saved": the two agree whenever another writer is involved, and only this one survives the
 * user's own later undos. basedOn is known when the act is made, so no step is ever updated when a
 * save lands, and the typing clock (EDIT-081) and the save clock (ACCT-010) never have to agree.
 */
export function planStep(step: Step, now: Knowledge): { readonly edits: readonly Edit[]; readonly inverse: Step } | null {
  const edits: Edit[] = [];
  const inverse: StepEntry[] = [];
  for (const entry of step.entries) {
    switch (entry.do) {
      case "write": {
        const { id, group } = entry.change;
        const item = now.item(id);
        const known = now.group(id, group);
        if (!item || item.deleted) break;
        if (known && known.foreignSince > entry.basedOn) break;
        const shown = now.shown(id, group);
        if (!shown) break;
        edits.push(entry.change);
        inverse.push({ do: "write", change: shown, basedOn: known?.version ?? NO_VERSION });
        break;
      }
      case "delete": {
        const item = now.item(entry.id);
        if (!item || item.deleted) break;
        if (item.foreignSince > entry.basedOn) break;
        edits.push(remove(entry.id));
        inverse.push({ do: "restore", id: entry.id });
        break;
      }
      case "restore": {
        const item = now.item(entry.id);
        if (!item || !item.deleted) break;
        edits.push({ op: "restore", id: entry.id });
        inverse.push({ do: "delete", id: entry.id, basedOn: item.version });
        break;
      }
    }
  }
  if (edits.length === 0) return null;
  return { edits, inverse: { entries: inverse, memo: step.memo, run: null } };
}

/** EDIT-081: absorb `next` into `top` when both type in one open, unsealed run within 1 s. Keeps the earliest before-values. */
export function extendRun(top: Step, next: Step, at: number): Step | null {
  if (!top.run || !next.run || top.run.sealed) return null;
  if (top.run.field !== next.run.field || top.run.until !== next.run.until) return null;
  if (top.run.until === "pause" && at - top.run.lastAt > RUN_PAUSE_MS) return null;
  const covered = new Set(top.entries.map(entryKey));
  const entries = [...top.entries, ...next.entries.filter((e) => !covered.has(entryKey(e)))];
  return { entries, memo: top.memo, run: { ...top.run, lastAt: at } };
}

function entryKey(entry: StepEntry): string {
  return entry.do === "write" ? `${entry.change.id}:${entry.change.group}` : `${entry.do}:${entry.id}`;
}

/** The canvas's stack and each document's page stack (EDIT-084: a page stack survives closing its document). */
export interface Stacks {
  /** A new step: pushes undo and clears that stack's redo (CANVAS-038). */
  record(stack: Stack, step: Step): void;
  peekUndo(stack: Stack): Step | undefined;
  popUndo(stack: Stack): Step | undefined;
  popRedo(stack: Stack): Step | undefined;
  pushUndo(stack: Stack, step: Step): void;
  pushRedo(stack: Stack, step: Step): void;
  depth(stack: Stack): { readonly undo: number; readonly redo: number };
  /** Marks every open run as ended (EDIT-081: "any other act"). */
  sealRuns(): void;
}

export function createStacks(): Stacks {
  const stacks = new Map<string, { undo: Step[]; redo: Step[] }>();
  const key = (stack: Stack) => (stack === "canvas" ? "canvas" : `page:${stack.page}`);
  const of = (stack: Stack) => {
    const k = key(stack);
    let s = stacks.get(k);
    if (!s) stacks.set(k, (s = { undo: [], redo: [] }));
    return s;
  };
  const push = (list: Step[], step: Step) => {
    list.push(step);
    if (list.length > STACK_DEPTH) list.shift();
  };
  return {
    record(stack, step) {
      const s = of(stack);
      push(s.undo, step);
      s.redo.length = 0;
    },
    peekUndo: (stack) => of(stack).undo.at(-1),
    popUndo: (stack) => of(stack).undo.pop(),
    popRedo: (stack) => of(stack).redo.pop(),
    pushUndo: (stack, step) => push(of(stack).undo, step),
    pushRedo: (stack, step) => push(of(stack).redo, step),
    depth: (stack) => ({ undo: of(stack).undo.length, redo: of(stack).redo.length }),
    sealRuns() {
      for (const s of stacks.values()) {
        const top = s.undo.at(-1);
        if (top?.run && !top.run.sealed) s.undo[s.undo.length - 1] = { ...top, run: { ...top.run, sealed: true } };
      }
    },
  };
}
