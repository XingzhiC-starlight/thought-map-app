import { createContext, createElement, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { CanvasView, ItemId, ItemKind, ItemOf } from "@/lib/model";
import type { World } from "@/lib/world";
import type { CanvasSession } from "./canvas";
import { liveStateOf, statusWord, type StatusWord, type Sync } from "./sync";
import type { WorldStore } from "./workspace";

// Public: StoreProvider and the hooks, each built on useSyncExternalStore.

interface StoreContext {
  readonly sync: Sync;
  readonly world: WorldStore;
  readonly canvas: CanvasSession | null;
}
const Context = createContext<StoreContext | null>(null);

export function StoreProvider(props: { sync: Sync; world: WorldStore; canvas?: CanvasSession | null; children?: ReactNode }) {
  return createElement(Context.Provider, { value: { sync: props.sync, world: props.world, canvas: props.canvas ?? null } }, props.children);
}

function useStore(): StoreContext {
  const store = useContext(Context);
  if (!store) throw new Error("useStore needs a StoreProvider above it");
  return store;
}

export function useSync(): Sync {
  return useStore().sync;
}
export function useWorld<T>(select: (world: World) => T): T {
  const { world } = useStore();
  const subscribe = useCallback((l: () => void) => world.subscribe(l), [world]);
  return useSyncExternalStore(subscribe, () => select(world.view()));
}
export function useCanvas(): CanvasSession {
  const { canvas } = useStore();
  if (!canvas) throw new Error("useCanvas needs an open canvas in the StoreProvider");
  return canvas;
}
export function useCanvasView<T>(select: (view: CanvasView) => T): T {
  const canvas = useCanvas();
  const subscribe = useCallback((l: () => void) => canvas.subscribe(l), [canvas]);
  return useSyncExternalStore(subscribe, () => select(canvas.view()));
}
export function useItem<K extends ItemKind>(id: ItemId<K>): ItemOf<K> | undefined {
  return useCanvasView((view) => view.item(id));
}
/** ACCT-040: the canvas level folds in the open canvas's live connection. */
export function useStatusWord(level: "workspace" | "canvas"): StatusWord {
  const { sync } = useStore();
  const subscribe = useCallback((l: () => void) => sync.subscribe(l), [sync]);
  return useSyncExternalStore(subscribe, () => statusWord(sync.state(), level === "canvas" ? liveStateOf(sync) : null));
}
