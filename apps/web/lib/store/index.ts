// The store's public surface. The only path under lib/store/ that code outside it may import.
// Not exported: internals, SyncInternals, the outboxes, LocalWrite, Unconfirmed, Session, merge,
// Inbound, the pending store, the live feed (only its Realtime factory, for startSync).
export { startSync, statusWord, type Sync, type SyncDeps, type Clock, type Notice, type StatusWord, type SaveState, type ActOutcome } from "./sync";
export { openWorld, enterCanvas, type WorldStore } from "./workspace";
export type { WorldChange } from "@/lib/world";
export {
  openCanvas,
  isSuperseded,
  CanvasSuperseded,
  CanvasUnavailable,
  HeldElsewhere,
  type CanvasSession,
  type Field,
  type Grip,
  type FocusOptions,
  type Loss,
  type Removal,
  type Undone,
  type ActReceipt,
} from "./canvas";
export type { Stack, StepMemo } from "./history";
export type { OrderedList, SlotAt } from "@/lib/model";
export { StoreProvider, useSync, useWorld, useCanvas, useCanvasView, useItem, useStatusWord } from "./react";
export { postgresChangesFeed as realtimeFeed } from "./live";
