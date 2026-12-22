import type { CanvasId } from "@/lib/model";
import { landingCanvas, loadWorld, type CanvasEntry, type Folder, type Placement, type World, type WorldChange } from "@/lib/world";
import { internals, type RecordSink, type Sync } from "./sync";

// Public: WorldStore, enterCanvas, openWorld (WorldChange is re-exported from world.ts).

/** The account's world, as loaded plus this tab's unconfirmed workspace changes. */
export interface WorldStore {
  readonly sync: Sync;
  view(): World;
  subscribe(listener: () => void): () => void;
  act(changes: readonly WorldChange[]): void;
  /**
   * NEW-87: reads the account's world as it is now. Of what it holds, only the canvases in `added`, which the
   * server has just made, join this tab's world; everything else here keeps following the tab's own changes.
   */
  load(added?: readonly CanvasId[]): Promise<World>;
}

/** WS-003: entering sets atHome false and curCanvasId, and stamps lastOpened. Never touches ord. */
export function enterCanvas(canvas: CanvasId, now: number): readonly WorldChange[] {
  return [
    { op: "preferences", patch: { atHome: false, curCanvasId: canvas } },
    { op: "placement", canvas, patch: { lastOpened: now } },
  ];
}

/** One workspace change applied to a world: the overlay's view, and the confirmed state after a save. */
export function applyWorldChange(world: World, change: WorldChange): World {
  const canvases = (f: (c: CanvasEntry) => CanvasEntry | null) => world.canvases.flatMap((c) => (f(c) === null ? [] : [f(c)!]));
  switch (change.op) {
    case "preferences":
      return { ...world, preferences: { ...world.preferences, ...change.patch } };
    case "placement":
      return { ...world, canvases: canvases((c) => (c.id === change.canvas ? { ...c, placement: { ...c.placement, ...change.patch } } : c)) };
    case "folder": {
      const rest = world.folders.filter((f) => f.id !== change.folder.id);
      return { ...world, folders: [...rest, change.folder] };
    }
    case "deleteFolder":
      return {
        ...world,
        folders: world.folders.filter((f) => f.id !== change.folder),
        // WSO-021, ACCT-025: its placements move to the root.
        canvases: canvases((c) => (c.placement.folderId === change.folder ? { ...c, placement: { ...c.placement, folderId: null } } : c)),
      };
    case "createCanvas": {
      if (world.canvases.some((c) => c.id === change.canvas)) return world;
      const entry: CanvasEntry = {
        id: change.canvas, name: "Untitled canvas", nameVersion: 0 as CanvasEntry["nameVersion"], role: "owner", ink: 0,
        shared: false, questionCount: 0, placement: change.placement,
      };
      return { ...world, canvases: [...world.canvases, entry] };
    }
    case "renameCanvas":
      return { ...world, canvases: canvases((c) => (c.id === change.canvas ? { ...c, name: change.name } : c)) };
    case "deleteCanvas":
    case "leaveCanvas":
      return { ...world, canvases: world.canvases.filter((c) => c.id !== change.canvas) };
  }
}

class WorldHolder implements WorldStore {
  #loaded: World;
  #view: World | null = null;
  readonly #listeners = new Set<() => void>();

  constructor(
    loaded: World,
    readonly sync: Sync,
  ) {
    this.#loaded = loaded;
    const sink: RecordSink = {
      base: (change) => (change.op === "renameCanvas" ? (this.#loaded.canvases.find((c) => c.id === change.canvas)?.nameVersion ?? null) : null),
      settle: (change, answer) => {
        if (answer.kind === "accepted") {
          this.#loaded = applyWorldChange(this.#loaded, change);
          if ((change.op === "renameCanvas" || change.op === "createCanvas") && answer.nameVersion !== undefined) {
            this.#loaded = {
              ...this.#loaded,
              canvases: this.#loaded.canvases.map((c) => (c.id === change.canvas ? { ...c, nameVersion: answer.nameVersion! } : c)),
            };
          }
        } else if (answer.kind === "conflict" && change.op === "renameCanvas") {
          // ACCT-016: adopt theirs.
          this.#loaded = {
            ...this.#loaded,
            canvases: this.#loaded.canvases.map((c) => (c.id === change.canvas ? { ...c, name: answer.name, nameVersion: answer.nameVersion } : c)),
          };
        } else if (answer.kind === "gone" && (change.op === "deleteCanvas" || change.op === "leaveCanvas")) {
          this.#loaded = applyWorldChange(this.#loaded, change);
        }
        this.#changed();
      },
    };
    sync[internals].records().attach(sink);
    sync.subscribe(() => this.#changed());
  }

  view(): World {
    if (this.#view) return this.#view;
    let world = this.#loaded;
    for (const change of this.sync[internals].records().overlay()) world = applyWorldChange(world, change);
    return (this.#view = world);
  }
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
  act(changes: readonly WorldChange[]): void {
    // Preferences go as the whole merged record: the column is one jsonb value.
    const view = this.view();
    const whole = changes.map((c): WorldChange => (c.op === "preferences" ? { op: "preferences", patch: { ...view.preferences, ...c.patch } } : c));
    this.sync[internals].records().put(whole);
    this.#changed();
  }
  async load(added: readonly CanvasId[] = []): Promise<World> {
    const s = this.sync[internals];
    const fresh = await s.asUser(loadWorld(s.client, s.user));
    if (added.length > 0) {
      const isAdded = (c: CanvasEntry) => added.includes(c.id);
      this.#loaded = { ...this.#loaded, canvases: [...this.#loaded.canvases.filter((c) => !isAdded(c)), ...fresh.canvases.filter(isAdded)] };
      this.#changed();
    }
    return fresh;
  }
  #changed(): void {
    this.#view = null;
    for (const l of this.#listeners) l();
  }
}

/** For tests: a world store over an already loaded world. */
export function holdWorld(loaded: World, sync: Sync): WorldStore {
  return new WorldHolder(loaded, sync);
}

/**
 * ACCT-020 then ACCT-073: loads the workspace layer, decides WS-001's landing canvas, and replays
 * every pending entry except the landing canvas's, which openCanvas replays after its catch-up.
 * Throws when the load fails (ACCT-021); nothing is replayed or removed then (ACCT-075).
 */
export async function openWorld(sync: Sync): Promise<{ readonly world: WorldStore; readonly landing: CanvasId | null }> {
  const s = sync[internals];
  // ACCT-020: one round; throws on malformed data. ACCT-037: another user's session would read it as empty, and replay
  // would then drop this user's pending changes.
  const loaded = await s.asUser(loadWorld(s.client, s.user));
  const landing = landingCanvas(loaded); // WS-001
  await s.replay(loaded, landing); // ACCT-073
  return { world: new WorldHolder(loaded, sync), landing };
}

export type { Folder, Placement };
