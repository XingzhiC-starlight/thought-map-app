import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import type { BlockId, DocId, EdgeId, NodeId, NodeStyle, Rect } from "@/lib/model";
import type { DocState, Posture } from "@/lib/world";
import type { Point } from "./geometry";
import type { Guide } from "./snapping";

// The canvas shell's own state: tools, selections, popovers, the live gesture, the viewport, the
// open document and its layout. Never saved, except the posture, which the controller writes to the
// placement (OM-027). One instance per open canvas.

export type Tool = "select" | "question" | "shape" | "text";
export type Layout = "doc" | "split" | "map";

/** The drag in progress, as the map draws it. Nothing here is saved until release. */
export type Gesture =
  | { readonly kind: "move"; readonly ids: ReadonlySet<NodeId>; readonly dx: number; readonly dy: number; readonly guides: readonly Guide[]; readonly targets: ReadonlySet<DocId> }
  | { readonly kind: "resize"; readonly id: NodeId | DocId; readonly box: Rect; readonly guides: readonly Guide[]; readonly cursor: string }
  | { readonly kind: "frameMove"; readonly doc: DocId; readonly nodes: ReadonlySet<NodeId>; readonly frames: ReadonlySet<DocId>; readonly dx: number; readonly dy: number; readonly target: DocId | null }
  | { readonly kind: "marquee"; readonly rect: Rect }
  | { readonly kind: "arrow"; readonly from: NodeId; readonly anchor: import("@/lib/model").Anchor; readonly point: Point; readonly target: NodeId | null; readonly landing: import("@/lib/model").Anchor | null }
  | { readonly kind: "reanchor"; readonly edge: EdgeId; readonly end: "a" | "b"; readonly point: Point; readonly target: NodeId | null; readonly landing: import("@/lib/model").Anchor | null }
  | { readonly kind: "bend"; readonly edge: EdgeId; readonly bend: { readonly u: number; readonly v: number } | null }
  | { readonly kind: "pan" }
  | { readonly kind: "chip"; readonly node: NodeId; readonly x: number; readonly y: number; readonly before: BlockId | "end" | null; readonly ordinal: number; readonly member: boolean; readonly over: boolean; readonly snapBack: Point | null };

export interface DialogAction {
  readonly label: string;
  readonly dark?: boolean;
  readonly run: () => void;
}
export interface DialogSpec {
  readonly title: string;
  readonly body: string;
  readonly rows?: readonly { readonly name: string; readonly note: string }[];
  readonly actions: readonly DialogAction[];
  readonly onCancel?: () => void;
}

export interface ShellState {
  readonly tool: Tool;
  readonly flyout: "question" | "shape" | null;
  /** The node selection; the first is the reference node (SEL-023). */
  readonly nodes: readonly NodeId[];
  readonly edges: readonly EdgeId[];
  readonly frame: DocId | null;
  readonly editing: NodeId | null;
  readonly popover: string | null;
  readonly settings: boolean;
  readonly gesture: Gesture | null;
  readonly pan: Point;
  readonly zoom: number;
  /** COMP-003: the pan nudge transition is on. */
  readonly nudging: boolean;
  readonly viewport: { readonly w: number; readonly h: number };
  readonly doc: DocId | null;
  readonly layout: Layout;
  readonly libCollapsed: boolean;
  readonly docLibCollapsed: boolean;
  readonly fitPending: boolean;
  readonly docStates: { readonly [doc: string]: DocState | undefined };
  /** SPLIT-011. */
  readonly active: "map" | "page";
  /** SPLIT-011: in full map, ⌘Z reaches the hidden page's stack right after a document-chip act. */
  readonly pageUndoInMap: boolean;
  /** SPLIT-030 to SPLIT-035: frozen ids after a close; null while the open document's set is live. */
  readonly frozenHighlight: readonly NodeId[] | null;
  readonly highlightDismissed: boolean;
  readonly dialog: DialogSpec | null;
  /** DOC-066: header rows flashing, by block. */
  readonly flashing: ReadonlySet<BlockId>;
  /** EDIT-042, COMP-012: nodes wearing the mint flash. */
  readonly minted: ReadonlySet<NodeId>;
  /** A section to reveal (scroll + flash) once the page shows it. */
  readonly reveal: { readonly blocks: readonly BlockId[]; readonly focus?: boolean } | null;
  /** SEL-032: session-only. */
  readonly styleClip: NodeStyle | null;
  /** PRES-022: the presentation view replaces the shell. */
  readonly presentation: boolean;
  /** A rename on a frame's tab. */
  readonly renamingFrame: DocId | null;
  /** SEL-025: the opacity slider's live preview. */
  readonly opacityPreview: number | null;
}

/** A writable patch, for building one up. */
export type ShellPatch = { -readonly [K in keyof ShellState]?: ShellState[K] };

export function initialShell(posture: Posture): ShellState {
  const doc = posture.openDocId;
  const remembered = doc ? posture.docStates[doc]?.layout : undefined;
  return {
    tool: "select",
    flyout: null,
    nodes: [],
    edges: [],
    frame: null,
    editing: null,
    popover: null,
    settings: false,
    gesture: null,
    pan: posture.pan,
    zoom: posture.zoom,
    nudging: false,
    viewport: { w: 1200, h: 800 },
    doc,
    // WS-005, DOC-030: a restore reopens the remembered layout, full map included.
    layout: doc ? (posture.layout ?? remembered ?? "split") : "split",
    libCollapsed: posture.libCollapsed,
    docLibCollapsed: posture.docLibCollapsed,
    fitPending: posture.fitPending,
    docStates: posture.docStates,
    active: doc ? "page" : "map",
    pageUndoInMap: false,
    frozenHighlight: null,
    highlightDismissed: false,
    dialog: null,
    flashing: new Set(),
    minted: new Set(),
    reveal: null,
    styleClip: null,
    presentation: false,
    renamingFrame: null,
    opacityPreview: null,
  };
}

export class Shell {
  #state: ShellState;
  readonly #listeners = new Set<() => void>();
  constructor(initial: ShellState) {
    this.#state = initial;
  }
  get(): ShellState {
    return this.#state;
  }
  set(patch: Partial<ShellState> | ((s: ShellState) => Partial<ShellState>)): void {
    const p = typeof patch === "function" ? patch(this.#state) : patch;
    let changed = false;
    for (const k in p) if ((p as Record<string, unknown>)[k] !== (this.#state as unknown as Record<string, unknown>)[k]) changed = true;
    if (!changed) return;
    this.#state = { ...this.#state, ...p };
    for (const l of this.#listeners) l();
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };
}

export const ShellContext = createContext<Shell | null>(null);
export function useShellStore(): Shell {
  const shell = useContext(ShellContext);
  if (!shell) throw new Error("useShell needs a ShellContext above it");
  return shell;
}
export function useShell<T>(select: (s: ShellState) => T): T {
  const shell = useShellStore();
  const get = useCallback(() => select(shell.get()), [shell, select]);
  return useSyncExternalStore(shell.subscribe, get);
}

/** Screen ↔ canvas, for a pan and zoom. */
export const toCanvas = (p: Point, pan: Point, zoom: number): Point => ({ x: (p.x - pan.x) / zoom, y: (p.y - pan.y) / zoom });
export const toScreen = (p: Point, pan: Point, zoom: number): Point => ({ x: p.x * zoom + pan.x, y: p.y * zoom + pan.y });
