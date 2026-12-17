import { createContext, useContext } from "react";
import {
  PALETTE,
  create,
  offStack,
  remove,
  sectionMarker,
  set,
  type Anchor,
  type BlockId,
  type CanvasNode,
  type CanvasView,
  type Change,
  type DocId,
  type EdgeId,
  type ItemFields,
  type ItemId,
  type NodeId,
  type NodeStyle,
  type Rect,
  type ShapeKind,
} from "@/lib/model";
import { HeldElsewhere, type CanvasSession, type Field, type Grip, type Loss, type Stack, type StepMemo, type WorldStore } from "@/lib/store";
import type { DocState, Posture, Preferences } from "@/lib/world";
import { FACTORY_SIZE, boxOf, readingOrder, unionBox, type Point } from "./geometry";
import {
  addedToast,
  archivedToast,
  compiledToast,
  convertDialog,
  convertedToast,
  deleteDocDialog,
  deleteQuestionsDialog,
  deletedEverywhereToast,
  lastSectionDialog,
  mergeDialog,
  mergedToast,
  moveEmptiesDialog,
  moveToasts,
  pastedToast,
  removedToast,
} from "./copy";
import {
  EDGE_DEFAULTS,
  archivable,
  deleteDocs,
  docOf,
  edgesTouching,
  endQuestions,
  foldStyle,
  frameAround,
  grownFrame,
  insertShape,
  joinDoc,
  leaveDoc,
  members,
  ownText,
  pastedStyle,
  planArchive,
  planMove,
  questionFields,
  restack,
  sectionCount,
  shapeFields,
  sideAnchors,
  stakeNote,
  stakes,
  stakesOfEmptied,
  styleChanges,
  textFields,
  written,
} from "./ops";
import type { Presence } from "./presence";
import type { DialogSpec, Layout, Shell, ShellPatch, ShellState, Tool } from "./shell";
import { arrivalStyle, batchBox, copyPayload, readPaste, textGrid } from "./clipboard";

/** CLIP-009: the viewport center, in canvas units. */
const toCanvasPoint = (s: ShellState): Point => ({ x: (s.viewport.w / 2 - s.pan.x) / s.zoom, y: (s.viewport.h / 2 - s.pan.y) / s.zoom });

// The canvas shell's commands: every act the map, the dock, the toolbar, the library and the page
// start goes through here, so the selection, undo, dialogs and toasts follow one set of rules.

const ZOOM_MIN = 0.05;
const ZOOM_MAX = 2.5;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export type PageEvent = { readonly kind: "undo"; readonly memo: StepMemo } | { readonly kind: "focus"; readonly block: BlockId; readonly at: "start" | "end" };

export class Controller {
  #field: { id: NodeId; field: Field<"node", "text">; original: string } | null = null;
  #postureTimer: ReturnType<typeof setTimeout> | null = null;
  #lastPosture = "";
  readonly #pageListeners = new Set<(e: PageEvent) => void>();
  readonly #cleanups: (() => void)[] = [];
  /** CLIP-009. */
  pasteCascade = { at: null as Point | null, count: 0 };
  /** ACCT-030: the account rows in MAP SETTINGS. */
  account: { email: string; signOut: (() => void) | null; deleteAccount: (() => void) | null } = { email: "", signOut: null, deleteAccount: null };
  setAccount(account: Controller["account"]): void {
    this.account = account;
  }
  /** KEY-010 rung 2: open menus outside the shell state (library rows, page menus) close themselves. */
  readonly menuEscapes = new Set<() => boolean>();
  /** KEY-010 rung 3 and CLIP-001: the page's block selection, registered by the page. */
  page: { escape: () => boolean; holdsSelection: () => boolean } | null = null;
  /** The pointer's last canvas position over the map, for paste. */
  pointer: Point | null = null;
  /** COLLAB-030: the canvas's presence channel, once joined. */
  presence: Presence | null = null;

  constructor(
    readonly session: CanvasSession,
    readonly world: WorldStore,
    readonly shell: Shell,
    readonly toast: (text: string) => void,
    readonly leave: () => void,
  ) {
    this.#lastPosture = JSON.stringify(this.posture());
  }

  /** Subscribes to the shell and the session; the returned function undoes it (and survives StrictMode's remount). */
  start(): () => void {
    const shell = this.shell;
    const session = this.session;
    this.#cleanups.push(shell.subscribe(() => this.#postureChanged()));
    this.#cleanups.push(
      session.onRemoved((r) => {
        // COLLAB-053: an open document deleted by someone else closes.
        const s = this.shell.get();
        if (s.doc === r.id && !this.session.view().docs.has(s.doc)) this.closeDoc(true);
      }),
    );
    this.#cleanups.push(
      session.subscribe(() => {
        const s = this.shell.get();
        const view = this.session.view();
        // Selections drop what no longer shows; an open document that went closes (DEL-026).
        const nodes = s.nodes.filter((id) => view.nodes.has(id));
        const edges = s.edges.filter((id) => view.edges.has(id));
        const patch: ShellPatch = {};
        if (nodes.length !== s.nodes.length) patch.nodes = nodes;
        if (edges.length !== s.edges.length) patch.edges = edges;
        if (s.frame && !view.docs.has(s.frame)) patch.frame = null;
        if (s.editing && !view.nodes.has(s.editing)) this.#dropField();
        if (Object.keys(patch).length) this.shell.set(patch);
        if (s.doc && !view.docs.has(s.doc)) this.closeDoc(true);
      }),
    );
    return () => this.dispose();
  }

  dispose(): void {
    this.#dropField();
    for (const c of this.#cleanups.splice(0)) c();
    if (this.#postureTimer) {
      clearTimeout(this.#postureTimer);
      this.#savePosture();
    }
  }

  view(): CanvasView {
    return this.session.view();
  }
  prefs(): Preferences {
    return this.world.view().preferences;
  }
  canEdit(): boolean {
    return this.session.role() !== "viewer";
  }
  /** SPLIT-001: the canvas shows and is editable. */
  mapEditable(): boolean {
    const s = this.shell.get();
    return this.canEdit() && !(s.doc && s.layout === "doc") && !s.presentation;
  }
  /** NEW-77: an import's changes, on no undo stack and touching no selection. False, applying nothing, while an edit holds one. */
  imported(changes: readonly Change[]): boolean {
    if (!this.canEdit() || this.session.closed()) return false;
    try {
      this.session.act("none", changes);
      return true;
    } catch (e) {
      if (e instanceof HeldElsewhere) return false;
      throw e;
    }
  }
  setPrefs(patch: Partial<Preferences>): void {
    if (Object.keys(patch).length) this.world.act([{ op: "preferences", patch }]);
  }

  // ---- posture (OM-027) ----

  posture(): Posture {
    const s = this.shell.get();
    return {
      pan: s.pan,
      zoom: s.zoom,
      openDocId: s.doc,
      layout: s.layout,
      libCollapsed: s.libCollapsed,
      fitPending: s.fitPending,
      docStates: s.docStates,
    };
  }
  #postureChanged(): void {
    const json = JSON.stringify(this.posture());
    if (json === this.#lastPosture) return;
    this.#lastPosture = json;
    if (this.#postureTimer) clearTimeout(this.#postureTimer);
    this.#postureTimer = setTimeout(() => this.#savePosture(), 500);
  }
  #savePosture(): void {
    this.#postureTimer = null;
    if (this.session.closed()) return;
    this.world.act([{ op: "placement", canvas: this.session.id, patch: { view: this.posture() } }]);
  }
  docState(doc: DocId): DocState {
    return this.shell.get().docStates[doc] ?? {};
  }
  setDocState(doc: DocId, patch: Partial<DocState>): void {
    const s = this.shell.get();
    this.shell.set({ docStates: { ...s.docStates, [doc]: { ...s.docStates[doc], ...patch } } });
  }

  // ---- page events ----

  onPage(listener: (e: PageEvent) => void): () => void {
    this.#pageListeners.add(listener);
    return () => void this.#pageListeners.delete(listener);
  }
  emitPage(e: PageEvent): void {
    for (const l of this.#pageListeners) l(e);
  }

  // ---- acting ----

  /** Every canvas act: on the canvas stack, it also ends the full-map page-undo window (SPLIT-011). */
  act(stack: Stack | "none", changes: readonly Change[], memo?: StepMemo): void {
    if (changes.length === 0) return;
    this.session.act(stack, changes, memo);
    if (stack === "canvas") this.shell.set({ pageUndoInMap: false });
    else if (stack !== "none") this.shell.set(this.shell.get().layout === "map" ? { pageUndoInMap: true } : { active: "page" });
  }
  onLost = (loss: Loss): void => {
    if (loss.kind === "deleted" && !loss.removal.fromYou) this.toast("Someone deleted what you were editing");
    this.#field = null;
    this.shell.set({ editing: null, gesture: null });
  };

  // ---- selection and tools ----

  /** SEL-006, SPLIT-032: every route to a selection dismisses the member highlight. */
  dismissHighlight(): void {
    const s = this.shell.get();
    if (!s.highlightDismissed || s.frozenHighlight) this.shell.set({ highlightDismissed: true, frozenHighlight: null });
  }
  selectNodes(ids: readonly NodeId[]): void {
    this.dismissHighlight();
    this.shell.set({ nodes: ids, edges: [], frame: null, popover: null });
  }
  selectEdges(ids: readonly EdgeId[]): void {
    this.dismissHighlight();
    this.shell.set({ nodes: [], edges: ids, frame: null, popover: null });
  }
  selectFrame(doc: DocId | null): void {
    this.dismissHighlight();
    this.shell.set({ nodes: [], edges: [], frame: doc, popover: null });
  }
  clearSelection(): void {
    this.shell.set({ nodes: [], edges: [], frame: null, popover: null });
  }
  /** CANVAS-004, CANVAS-048, KEY-013. */
  arm(tool: Tool, flyout: "toggle" | "close" = "close"): void {
    this.commitEdit();
    const s = this.shell.get();
    const patch: ShellPatch = { tool, settings: false };
    if (tool !== "select") Object.assign(patch, { nodes: [], edges: [], frame: null, popover: null });
    if (flyout === "toggle" && (tool === "question" || tool === "shape")) patch.flyout = s.flyout === tool ? null : tool;
    else patch.flyout = null;
    this.shell.set(patch);
  }
  pickQuestionColor(fill: (typeof PALETTE)[number]): void {
    this.commitEdit();
    this.setPrefs({ qColor: fill });
    this.shell.set({ tool: "question", flyout: null, nodes: [], edges: [], frame: null, popover: null });
  }
  pickShapeKind(kind: ShapeKind): void {
    this.commitEdit();
    this.setPrefs({ shapeKind: kind });
    this.shell.set({ tool: "shape", flyout: null, nodes: [], edges: [], frame: null, popover: null });
  }
  pickShapeColor(fill: string): void {
    this.commitEdit();
    this.setPrefs({ shapeColor: fill });
    this.shell.set({ tool: "shape", nodes: [], edges: [], frame: null, popover: null });
  }

  // ---- creation and in-place editing ----

  /** CANVAS-015. */
  createAt(p: Point): void {
    const s = this.shell.get();
    const view = this.view();
    const z = view.slot({ of: "stack" }, "last");
    const prefs = this.prefs();
    const fields: ItemFields<"node"> = s.tool === "question" ? questionFields(prefs, p, z) : s.tool === "shape" ? shapeFields(prefs, p, z) : textFields(p, z);
    const node = create("node", fields);
    this.dismissHighlight();
    this.act("canvas", [node]);
    this.shell.set({ tool: "select", flyout: null, nodes: [node.id], edges: [], frame: null, popover: null });
    this.startEdit(node.id);
  }
  /** CANVAS-024. */
  startEdit(id: NodeId): void {
    if (!this.mapEditable()) return;
    this.commitEdit();
    const node = this.view().nodes.get(id);
    if (!node) return;
    this.#field = { id, field: this.session.focus(id, "text", { stack: "canvas", onLost: this.onLost }), original: node.text };
    this.shell.set({ editing: id, popover: null });
  }
  editText(text: string): void {
    this.#field?.field.edit({ text });
  }
  /** CANVAS-025, CANVAS-026. */
  commitEdit(): void {
    if (!this.#field) return;
    const { field } = this.#field;
    this.#field = null;
    field.release();
    this.shell.set({ editing: null });
  }
  #dropField(): void {
    if (!this.#field) return;
    this.#field.field.release();
    this.#field = null;
    this.shell.set({ editing: null });
  }

  // ---- undo (CANVAS-038 to CANVAS-041, KEY-014) ----

  activeStack(): Stack {
    const s = this.shell.get();
    if (s.doc && (s.layout === "doc" || (s.layout === "split" && s.active === "page") || (s.layout === "map" && s.pageUndoInMap))) return { page: s.doc };
    return "canvas";
  }
  undo(redo = false): void {
    if (!this.canEdit()) return;
    const stack = this.activeStack();
    if (stack === "canvas") {
      if (!this.mapEditable()) return;
      this.commitEdit();
      this.shell.set({ nodes: [], edges: [], frame: null, popover: null });
    }
    const done = redo ? this.session.redo(stack) : this.session.undo(stack);
    if (done.applied && stack !== "canvas") this.emitPage({ kind: "undo", memo: done.memo });
  }

  // ---- viewport (CANVAS-028 to CANVAS-033) ----

  zoomAbout(p: Point, factor: number): void {
    const s = this.shell.get();
    const z = clamp(s.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    const pan = { x: p.x - ((p.x - s.pan.x) * z) / s.zoom, y: p.y - ((p.y - s.pan.y) * z) / s.zoom };
    this.shell.set({ zoom: z, pan });
  }
  panBy(dx: number, dy: number): void {
    const s = this.shell.get();
    this.shell.set({ pan: { x: s.pan.x + dx, y: s.pan.y + dy } });
  }
  fitTo(box: Rect | null, cap = 1.15): void {
    if (!box) return;
    const { w, h } = this.shell.get().viewport;
    const zoom = clamp(Math.min((w - 180) / Math.max(1, box.w), (h - 180) / Math.max(1, box.h)), ZOOM_MIN, cap);
    this.shell.set({ zoom, pan: { x: w / 2 - (box.x + box.w / 2) * zoom, y: h / 2 - (box.y + box.h / 2) * zoom } });
  }
  /** FRAME-053: a frame with its tab. */
  /** The visible map, inset past the dock (left) and the top and bottom chrome, in canvas units. */
  visibleArea(): Rect {
    const s = this.shell.get();
    const [left, top, right, bottom] = [80, 72, 24, 72];
    const w = Math.max(0, s.viewport.w - left - right);
    const h = Math.max(0, s.viewport.h - top - bottom);
    return { x: (left - s.pan.x) / s.zoom, y: (top - s.pan.y) / s.zoom, w: w / s.zoom, h: h / s.zoom };
  }
  frameExtent(doc: DocId): Rect | null {
    const d = this.view().docs.get(doc);
    if (!d) return null;
    const tab = 22 / this.shell.get().zoom;
    return { x: d.frame.x, y: d.frame.y - tab, w: d.frame.w, h: d.frame.h + tab };
  }
  /** CANVAS-032. */
  zoomToFit(): void {
    const view = this.view();
    if (view.nodes.size === 0) return;
    const boxes = [...view.nodes.values()].map(boxOf);
    for (const d of view.docs.keys()) boxes.push(this.frameExtent(d)!);
    this.fitTo(unionBox(boxes));
  }

  // ---- moving, resizing (SEL-008, SEL-014, FRAME-014, FRAME-030) ----

  grip(ids: readonly ItemId[]): Grip {
    return this.session.grip(ids, { onLost: this.onLost });
  }
  /** FRAME-030, NEW-79: one canvas step. */
  finishMove(grip: Grip, before: ReadonlyMap<NodeId, Rect>, after: ReadonlyMap<NodeId, Rect>, done: () => void): void {
    const planAndCommit = (confirmed: ReadonlySet<DocId>): void => {
      const plan = planMove(this.view(), before, after);
      if (plan.changes.length === 0) {
        grip.cancel();
        return done();
      }
      if (plan.emptied.some((s) => !confirmed.has(s.doc))) {
        const d = moveEmptiesDialog(plan.emptied, plan.into);
        return this.dialog({
          title: d.title,
          body: d.body,
          rows: plan.emptied.map((s) => ({ name: s.name || "Untitled", note: stakeNote(s) })),
          actions: [{ label: d.confirm, dark: true, run: () => planAndCommit(new Set(plan.emptied.map((s) => s.doc))) }],
          onCancel: () => {
            grip.cancel();
            done();
          },
        });
      }
      grip.commit("canvas", plan.changes);
      this.shell.set({ pageUndoInMap: false });
      for (const t of moveToasts(plan)) this.toast(t);
      for (const j of plan.joins) if (this.shell.get().doc === j.doc) this.revealNodes(j.doc, j.added);
      done();
    };
    planAndCommit(new Set());
  }
  /** SEL-014, CANVAS-011, NEW-79. */
  finishResize(grip: Grip, id: NodeId, box: Rect): void {
    const node = this.view().nodes.get(id);
    if (!node) return grip.cancel();
    grip.commit("canvas", [set(id, "box", box)]);
    this.setPrefs(node.type === "question" ? { qSetup: { ...this.prefs().qSetup, w: box.w, h: box.h } } : { shapeSetup: { ...this.prefs().shapeSetup, w: box.w, h: box.h } });
  }

  // ---- styling (SEL-024 to SEL-032) ----

  selectedNodes(): CanvasNode[] {
    const view = this.view();
    return this.shell.get().nodes.flatMap((id) => view.nodes.get(id) ?? []);
  }
  applyStyle(patch: Partial<NodeStyle>): void {
    const nodes = this.selectedNodes();
    this.act("canvas", styleChanges(nodes, patch));
    this.setPrefs(foldStyle(this.prefs(), nodes, patch));
  }
  copyStyle(): void {
    const nodes = this.selectedNodes();
    if (nodes.length !== 1) return;
    this.shell.set({ styleClip: nodes[0].style });
    this.toast("Style copied");
  }
  pasteStyle(): void {
    const clip = this.shell.get().styleClip;
    if (!clip) return;
    const nodes = this.selectedNodes();
    const changes = nodes.flatMap((n) => styleChanges([n], pastedStyle(n, clip)));
    this.act("canvas", changes);
    for (const n of nodes) this.setPrefs(foldStyle(this.prefs(), [n], pastedStyle(n, clip)));
  }
  restack(to: "front" | "back"): void {
    const s = this.shell.get();
    if (s.nodes.length === 0) return;
    this.act("canvas", restack(this.view(), new Set(s.nodes), to));
  }

  // ---- deletion and conversion (SEL-036, DEL-010 to DEL-034) ----

  /** EDIT-005, EDIT-014: the end-of-question dialog for one question, from the page. */
  requestDeleteQuestion(node: NodeId): void {
    this.requestDelete([node]);
  }
  requestDelete(only?: readonly NodeId[]): void {
    const s = this.shell.get();
    if (!only && s.edges.length > 0) {
      this.act("canvas", s.edges.map((id) => remove(id)));
      this.shell.set({ edges: [] });
      return;
    }
    if (!only && s.frame) return this.requestDeleteDoc(s.frame);
    const nodes = only ? only.flatMap((id) => this.view().nodes.get(id) ?? []) : this.selectedNodes();
    if (nodes.length === 0) return;
    const questions = nodes.filter((n) => n.type === "question").map((n) => n.id);
    const all = nodes.map((n) => n.id);
    const run = () => {
      const view = this.view();
      const alive = all.filter((id) => view.nodes.has(id));
      const qs = questions.filter((id) => view.nodes.has(id));
      const end = endQuestions(view, qs);
      this.act("canvas", [...alive.map((id) => remove(id)), ...edgesTouching(view, alive).map((id) => remove(id)), ...end.changes]);
      this.shell.set({ nodes: [] });
      if (qs.length) this.toast(deletedEverywhereToast(end.emptied.length));
    };
    if (questions.length === 0) return run();
    const view = this.view();
    const st = stakes(view, questions);
    const w = questions.filter((q) => written(view, q)).length;
    const arrows = edgesTouching(view, questions).length;
    const d = deleteQuestionsDialog(questions.length, arrows, st, w);
    this.dialog({
      title: d.title,
      body: d.body,
      rows: st.map((x) => ({ name: x.name || "Untitled", note: stakeNote(x) })),
      actions: [{ label: d.confirm, dark: true, run }],
    });
  }
  /** SEL-034. */
  toQuestions(ids?: readonly NodeId[]): void {
    const shapes = (ids ? ids.flatMap((id) => this.view().nodes.get(id) ?? []) : this.selectedNodes()).filter((n) => n.type === "shape");
    if (shapes.length === 0) return;
    const fill = this.prefs().qColor;
    this.act(
      "canvas",
      shapes.flatMap((n) => [
        set(n.id, "type", { type: "question" }),
        set(n.id, "style", { style: { ...n.style, shape: "square", fill, borderColor: "none", borderStyle: "solid", opacity: 100 } }),
      ]),
    );
    this.toast(shapes.length === 1 ? "Now a question" : `${shapes.length} shapes are now questions`);
  }
  /** DEL-030 to DEL-034: always asks. */
  requestToShapes(ids?: readonly NodeId[]): void {
    const view = this.view();
    const questions = (ids ? ids.flatMap((id) => view.nodes.get(id) ?? []) : this.selectedNodes()).filter((n) => n.type === "question").map((n) => n.id);
    if (questions.length === 0) return;
    const st = stakes(view, questions);
    const w = questions.filter((q) => written(view, q)).length;
    const d = convertDialog(questions.length, st, w);
    this.dialog({
      title: d.title,
      body: d.body,
      rows: st.map((x) => ({ name: x.name || "Untitled", note: stakeNote(x) })),
      actions: [
        {
          label: d.confirm,
          dark: true,
          run: () => {
            const now = this.view();
            const qs = questions.filter((id) => now.nodes.get(id)?.type === "question");
            const anyWritten = qs.some((q) => written(now, q));
            const end = endQuestions(now, qs);
            this.act("canvas", [...qs.map((id) => set(id, "type", { type: "shape" })), ...end.changes]);
            this.toast(convertedToast(qs.length, end.docs, end.emptied.length, anyWritten));
          },
        },
      ],
    });
  }

  // ---- arrows (ARROW-004, ARROW-013 to ARROW-027) ----

  edgeChanges(ids: readonly EdgeId[], f: (e: ItemFields<"edge">) => Partial<ItemFields<"edge">>): Change[] {
    const view = this.view();
    const out: Change[] = [];
    for (const id of ids) {
      const e = view.edges.get(id);
      if (!e) continue;
      const p = { ...e, ...f(e) };
      if (p.direction !== e.direction || p.headEnd !== e.headEnd) out.push(set(id, "heads", { direction: p.direction, headEnd: p.headEnd }));
      if (p.routing !== e.routing || JSON.stringify(p.bend) !== JSON.stringify(e.bend) || JSON.stringify(p.style) !== JSON.stringify(e.style))
        out.push(set(id, "look", { routing: p.routing, bend: p.bend, style: p.style }));
      if (p.a !== e.a || p.aAnchor !== e.aAnchor || p.b !== e.b || p.bAnchor !== e.bAnchor) out.push(set(id, "ends", { a: p.a, aAnchor: p.aAnchor, b: p.b, bAnchor: p.bAnchor }));
    }
    return out;
  }
  editEdges(f: (e: ItemFields<"edge">) => Partial<ItemFields<"edge">>): void {
    this.act("canvas", this.edgeChanges(this.shell.get().edges, f));
  }
  createEdge(a: NodeId, aAnchor: Anchor, b: NodeId, bAnchor: Anchor): void {
    const view = this.view();
    for (const e of view.edges.values())
      if ((e.a === a && e.aAnchor === aAnchor && e.b === b && e.bAnchor === bAnchor) || (e.a === b && e.aAnchor === bAnchor && e.b === a && e.bAnchor === aAnchor)) return;
    this.act("canvas", [create("edge", { a, aAnchor, b, bAnchor, direction: "single", headEnd: "b", routing: "curved", bend: null, style: { color: "#9A7B4F", thickness: 2, dash: "solid" } })]);
  }
  insertShape(kind: ShapeKind): void {
    const s = this.shell.get();
    const edge = s.edges.length === 1 ? this.view().edges.get(s.edges[0]) : undefined;
    if (!edge) return;
    const r = insertShape(this.view(), this.prefs(), edge, kind);
    this.act("canvas", r.changes);
    this.shell.set({ nodes: [r.shape], edges: [], popover: null });
    this.toast("Arrow split");
  }

  editEdgesById(ids: readonly EdgeId[], f: (e: ItemFields<"edge">) => Partial<ItemFields<"edge">>): void {
    this.act("canvas", this.edgeChanges(ids, f));
  }

  // ---- frames (FRAME-021, FRAME-040 to FRAME-042) ----

  finishFrameMove(grip: Grip, doc: DocId, frames: ReadonlySet<DocId>, nodes: ReadonlySet<NodeId>, dx: number, dy: number, target: DocId | null, done: () => void): void {
    const view = this.view();
    const changes: Change[] = [];
    for (const d of [doc, ...frames]) {
      const f = view.docs.get(d)?.frame;
      if (f) changes.push(set(d, "frame", { frame: { ...f, x: f.x + dx, y: f.y + dy } }));
    }
    const boxes = new Map<NodeId, Rect>();
    for (const id of nodes) {
      const n = view.nodes.get(id);
      if (!n) continue;
      const box = { x: n.x + dx, y: n.y + dy, w: n.w, h: n.h };
      boxes.set(id, box);
      changes.push(set(id, "box", box));
    }
    if (!target) {
      grip.commit("canvas", changes);
      this.shell.set({ pageUndoInMap: false });
      return done();
    }
    const A = view.docs.get(target);
    const B = view.docs.get(doc);
    if (!A || !B) {
      grip.cancel();
      return done();
    }
    const d = mergeDialog(B.name, A.name, sectionCount(view, doc));
    this.dialog({
      title: d.title,
      body: d.body,
      actions: [
        {
          label: d.confirm,
          dark: true,
          run: () => {
            const now = this.view();
            const bBlocks = now.blocksOf(doc);
            const firstH1 = bBlocks.findIndex((b) => b.kind === "h1");
            const free = firstH1 < 0 ? bBlocks : bBlocks.slice(0, firstH1);
            const rest = firstH1 < 0 ? [] : bBlocks.slice(firstH1);
            const aFirstH1 = now.blocksOf(target).find((b) => b.kind === "h1");
            const freeKeys = now.slots({ of: "doc", doc: target }, aFirstH1 ? { before: aFirstH1.id } : "last", free.length);
            const restKeys = now.slots({ of: "doc", doc: target }, "last", rest.length);
            const merge: Change[] = [
              ...free.map((b, i) => set(b.id, "place", { owner: { doc: target }, pos: freeKeys[i] })),
              ...rest.map((b, i) => set(b.id, "place", { owner: { doc: target }, pos: restKeys[i] })),
              remove(doc),
            ];
            const dropped = { ...B.frame, x: B.frame.x + dx, y: B.frame.y + dy };
            const memberBoxes = [...members(now, target), ...members(now, doc)].map((id) => boxes.get(id) ?? boxOf(now.nodes.get(id)!));
            merge.push(set(target, "frame", { frame: grownFrame(A.frame, [dropped, ...memberBoxes]) }));
            grip.commit("none", [...changes.filter((c) => c.id !== doc), ...merge]);
            done();
            this.toast(mergedToast(A.name));
            const s = this.shell.get();
            if (s.doc === doc) {
              const layout = s.layout;
              this.shell.set({ doc: target, layout, frozenHighlight: null, highlightDismissed: false });
              this.setDocState(target, { layout });
            } else if (s.doc === target) this.revealNodes(target, members(now, doc));
          },
        },
      ],
      onCancel: () => {
        grip.cancel();
        done();
      },
    });
  }

  // ---- the section chip (SPLIT-020 to SPLIT-027) ----

  /** Registered by the page while it shows in split layout. */
  pageDrop: {
    contains(x: number, y: number): boolean;
    slot(x: number, y: number): { before: BlockId | "end"; ordinal: number };
  } | null = null;
  overPage(x: number, y: number): boolean {
    return this.pageDrop?.contains(x, y) ?? false;
  }
  chipStart(node: NodeId, x: number, y: number): void {
    this.chipMove(x, y, node);
  }
  chipMove(x: number, y: number, start?: NodeId): void {
    const g = this.shell.get().gesture;
    const node = start ?? (g?.kind === "chip" ? g.node : null);
    const doc = this.shell.get().doc;
    if (!node || !doc) return;
    const view = this.view();
    const member = docOf(view, node) === doc;
    const over = this.overPage(x, y);
    let before: BlockId | "end" | null = null;
    let ordinal = sectionCount(view, doc) + 1;
    if (member) ordinal = view.blocksOf(doc).filter((b) => b.kind === "h1").findIndex((b) => b.kind === "h1" && b.nodeId === node) + 1;
    else if (over && this.pageDrop) {
      const slot = this.pageDrop.slot(x, y);
      before = slot.before;
      ordinal = slot.ordinal;
    }
    this.shell.set({ gesture: { kind: "chip", node, x, y, before, ordinal, member, over, snapBack: null } });
  }
  chipRelease(x: number, y: number): void {
    const g = this.shell.get().gesture;
    if (g?.kind !== "chip") return;
    const doc = this.shell.get().doc;
    if (doc && this.overPage(x, y)) {
      this.shell.set({ gesture: null });
      const view = this.view();
      if (docOf(view, g.node) === doc) return this.revealNodes(doc, [g.node]);
      const slot = this.pageDrop?.slot(x, y);
      this.addToDoc([g.node], slot && slot.before !== "end" ? { before: slot.before } : "last");
      this.shell.set({ active: "page" });
      return;
    }
    // SPLIT-026: snap back to the node's screen position.
    const n = this.view().nodes.get(g.node);
    const s = this.shell.get();
    const back = n ? { x: n.x * s.zoom + s.pan.x + this.mapOrigin().x, y: n.y * s.zoom + s.pan.y + this.mapOrigin().y } : { x, y };
    this.shell.set({ gesture: { ...g, snapBack: back } });
    setTimeout(() => {
      if (this.shell.get().gesture === g || this.shell.get().gesture?.kind === "chip") this.shell.set({ gesture: null });
    }, 210);
  }
  mapOrigin: () => Point = () => ({ x: 0, y: 0 });
  /** The map reports where it sits on screen, and where the pointer is over it. */
  setMapOrigin(origin: () => Point): void {
    this.mapOrigin = origin;
  }
  setPointer(p: Point | null): void {
    this.pointer = p;
    this.presence?.pointer(p);
  }

  // ---- dialogs ----

  dialog(spec: DialogSpec): void {
    this.commitEdit();
    this.shell.set({ dialog: spec, popover: null });
  }
  closeDialog(confirm?: () => void): void {
    const d = this.shell.get().dialog;
    this.shell.set({ dialog: null });
    if (confirm) confirm();
    else d?.onCancel?.();
  }

  // ---- documents (DOC-010 to DOC-033, SPLIT-*) ----

  /** DOC-010 to DOC-014. */
  compile(): void {
    const view = this.view();
    const qs = readingOrder(this.selectedNodes().filter((n) => n.type === "question"));
    if (qs.length === 0) return;
    const name = qs[0].text.trim().replace(/\s+/g, " ") || "Untitled document"; // NEW-79
    const leaving = new Map<DocId, number>();
    for (const q of qs) {
      const d = docOf(view, q.id);
      if (d) leaving.set(d, (leaving.get(d) ?? 0) + 1);
    }
    const emptied = [...leaving].filter(([d, n]) => sectionCount(view, d) <= n).map(([d]) => d);
    const run = () => {
      const now = this.view();
      const alive = qs.filter((q) => now.nodes.get(q.id)?.type === "question");
      if (alive.length === 0) return;
      const doc = create("doc", { name, pos: now.slot({ of: "library" }, "first"), createdAt: Date.now(), frame: frameAround(alive.map(boxOf)) });
      const keys = now.slots({ of: "doc", doc: doc.id }, "last", alive.length);
      const changes: Change[] = [doc];
      let taken = 0;
      alive.forEach((q, i) => {
        const m = now.sectionOf(q.id);
        if (m && "doc" in m.owner) {
          taken++;
          changes.push(set(m.id, "place", { owner: { doc: doc.id }, pos: keys[i] }));
        } else changes.push(sectionMarker(q.id, doc.id, keys[i]));
      });
      const gone = emptied.filter((d) => now.docs.has(d) && sectionCount(now, d) <= (leaving.get(d) ?? 0));
      this.act("none", [...changes, ...deleteDocs(now, gone)]);
      this.toast(compiledToast(alive.length, taken, gone.length));
      this.openDoc(doc.id);
    };
    if (emptied.length === 0) return run();
    const st = stakesOfEmptied(view, emptied);
    const d = moveEmptiesDialog(st, name);
    this.dialog({ title: d.title, body: d.body, rows: st.map((s) => ({ name: s.name || "Untitled", note: stakeNote(s) })), actions: [{ label: d.confirm, dark: true, run }] });
  }

  /**
   * NEW-81: files the questions among `nodes` not already in the archive, in reading order, as one
   * canvas step; DEL-029's dialog first when another document would empty.
   */
  archive(nodes: readonly NodeId[]): void {
    const plan = () => {
      const view = this.view();
      const file = readingOrder(archivable(view, nodes).map((id) => view.nodes.get(id)!)).map((n) => n.id);
      return planArchive(view, { file, area: this.visibleArea(), takeFromDocs: true, now: Date.now() });
    };
    const run = () => {
      const p = plan();
      if (!p.archive) return;
      this.act("canvas", p.changes);
      this.clearSelection();
      this.toast(archivedToast(p.filed.length, p.taken, p.emptied.length));
      if (this.shell.get().doc === p.archive.id) this.revealNodes(p.archive.id, p.filed);
    };
    const first = plan();
    if (!first.archive) return;
    if (first.emptied.length === 0) return run();
    const d = moveEmptiesDialog(first.emptied, first.archive.name);
    this.dialog({ title: d.title, body: d.body, rows: first.emptied.map((x) => ({ name: x.name || "Untitled", note: stakeNote(x) })), actions: [{ label: d.confirm, dark: true, run }] });
  }

  /** SPLIT-016, SPLIT-023: one action, appended or at a slot; on the page's stack. */
  addToDoc(nodes: readonly NodeId[], at: "last" | { before: BlockId } = "last"): void {
    const s = this.shell.get();
    const doc = s.doc;
    if (!doc) return;
    const view = this.view();
    const chosen = nodes.flatMap((id) => view.nodes.get(id) ?? []);
    if (chosen.length > 0 && chosen.every((n) => n.type === "shape")) return this.toast("Shapes never compile — only question nodes become sections");
    const ordered = at === "last" ? readingOrder(chosen) : chosen;
    const j = joinDoc(view, doc, ordered.map((n) => n.id), at);
    if (j.added.length === 0) {
      const first = ordered.find((n) => n.type === "question");
      if (first) this.revealNodes(doc, [first.id]);
      return;
    }
    const run = () => {
      const now = this.view();
      const jj = joinDoc(now, doc, j.added, at);
      const gone = jj.emptied.filter((d) => d !== doc);
      this.act({ page: doc }, [...jj.changes, ...deleteDocs(now, gone)]);
      this.toast(addedToast(now.docs.get(doc)?.name ?? "", jj.moved > 0, gone.length));
      this.revealNodes(doc, jj.added);
    };
    const emptied = j.emptied.filter((d) => d !== doc);
    if (emptied.length === 0) return run();
    const st = stakesOfEmptied(view, emptied);
    const d = moveEmptiesDialog(st, view.docs.get(doc)?.name ?? "");
    this.dialog({ title: d.title, body: d.body, rows: st.map((x) => ({ name: x.name || "Untitled", note: stakeNote(x) })), actions: [{ label: d.confirm, dark: true, run }] });
  }
  /** DEL-020, DEL-022. */
  removeFromDoc(node: NodeId): void {
    const view = this.view();
    const m = view.sectionOf(node);
    if (!m || !("doc" in m.owner)) return;
    const doc = m.owner.doc;
    const name = view.docs.get(doc)?.name ?? "";
    if (sectionCount(view, doc) <= 1) {
      const d = lastSectionDialog(name, ownText(view, doc));
      this.dialog({ title: d.title, body: d.body, actions: [{ label: d.confirm, dark: true, run: () => this.deleteDoc(doc) }] });
      return;
    }
    this.act({ page: doc }, leaveDoc(view, [node]));
    this.toast(removedToast(name));
  }
  requestDeleteDoc(doc: DocId): void {
    const d = deleteDocDialog(this.view().docs.get(doc)?.name ?? "");
    this.dialog({ title: d.title, body: d.body, actions: [{ label: d.confirm, dark: true, run: () => this.deleteDoc(doc) }] });
  }
  /** DEL-051: not undoable. */
  deleteDoc(doc: DocId): void {
    const view = this.view();
    if (!view.docs.has(doc)) return;
    const markers = view.blocksOf(doc).map((b) => offStack(remove(b.id)));
    this.act("none", [...markers, offStack(remove(doc))]);
    if (this.shell.get().frame === doc) this.shell.set({ frame: null });
    if (this.shell.get().doc === doc) this.closeDoc(true);
    this.toast("Document deleted");
  }
  renameDoc(doc: DocId, name: string): void {
    this.act("none", [set(doc, "name", { name })]);
  }

  /** KEY-010: one rung per press. */
  escape(): void {
    const s = this.shell.get();
    if (s.popover || s.settings || s.flyout) return this.shell.set({ popover: null, settings: false, flyout: null });
    for (const close of this.menuEscapes) if (close()) return;
    if (this.page?.escape()) return;
    const chosen = s.nodes.length > 0 || s.edges.length > 0 || s.frame !== null || s.tool !== "select";
    if (s.doc && s.layout !== "doc" && chosen) return this.shell.set({ tool: "select", nodes: [], edges: [], frame: null });
    if (s.doc && s.layout !== "split") return this.setLayout("split");
    if (s.doc) return this.closeDoc();
    this.commitEdit();
    this.shell.set({ tool: "select", nodes: [], edges: [], frame: null });
  }
  pageHoldsSelection(): boolean {
    return this.page?.holdsSelection() ?? false;
  }

  // ---- clipboard (CLIP-001 to CLIP-027) ----

  /** CLIP-001 to CLIP-006: null when the copy is not the canvas's. */
  copy(): { plain: string; html: string; json: string } | null {
    const ids = this.shell.get().nodes;
    if (ids.length === 0) return null;
    const { payload, plain, html } = copyPayload(this.view(), ids);
    this.pasteCascade = { at: null, count: 0 };
    return { plain, html, json: JSON.stringify(payload) };
  }
  /** CLIP-007 to CLIP-027: true when the canvas took the paste. */
  paste(data: { custom: string; html: string; plain: string }): boolean {
    const pasted = readPaste(data);
    if (!pasted) return false;
    const s = this.shell.get();
    const at = this.pointer ?? toCanvasPoint(s);
    const c = this.pasteCascade;
    const cascade = c.at && Math.abs(c.at.x - at.x) <= 8 && Math.abs(c.at.y - at.y) <= 8 ? c.count + 1 : 0;
    this.pasteCascade = { at, count: cascade };
    const off = 16 * cascade;
    const view = this.view();
    const prefs = this.prefs();
    const changes: Change[] = [];
    const ids: NodeId[] = [];
    if (pasted.kind === "text") {
      const zs = view.slots({ of: "stack" }, "last", pasted.entries.length);
      textGrid(pasted.entries, at).forEach((e, i) => {
        const n = create("node", { text: e.text, x: e.x + off, y: e.y + off, w: 210, h: 88, type: "shape", z: zs[i], style: arrivalStyle() });
        changes.push(n);
        ids.push(n.id);
      });
    } else {
      const { nodes, edges } = pasted.payload;
      const box = batchBox(nodes);
      const dx = at.x - (box.x + box.w / 2) + off;
      const dy = at.y - (box.y + box.h / 2) + off;
      const zs = view.slots({ of: "stack" }, "last", nodes.length);
      const minted = new Map<string, { id: NodeId; box: Rect }>();
      nodes.forEach((n, i) => {
        const base = n.type === "question" ? questionFields(prefs, { x: 0, y: 0 }, zs[i]).style : arrivalStyle();
        const style = { ...base, ...n.style } as NodeStyle;
        const fixed: NodeStyle = n.type === "question" ? { ...style, shape: "square", borderColor: "none", opacity: 100, fill: PALETTE.includes(style.fill as never) ? style.fill : prefs.qColor } : style;
        const b = { x: Math.round(n.x + dx), y: Math.round(n.y + dy), w: Math.round(n.w), h: Math.round(n.h) };
        const node = create("node", { text: n.text, ...b, type: n.type, z: zs[i], style: fixed });
        minted.set(n.id, { id: node.id, box: b });
        changes.push(node);
        ids.push(node.id);
      });
      let arrows = 0;
      for (const e of edges) {
        const A = minted.get(e.a);
        const B = minted.get(e.b);
        if (!A || !B) continue;
        const sides = sideAnchors(A.box, B.box);
        changes.push(
          create("edge", {
            a: A.id,
            b: B.id,
            aAnchor: e.aAnchor ?? sides.aAnchor,
            bAnchor: e.bAnchor ?? sides.bAnchor,
            direction: e.direction ?? "none",
            headEnd: e.headEnd ?? "b",
            routing: e.routing ?? "straight",
            bend: e.bend ?? null,
            style: e.style ?? EDGE_DEFAULTS.style,
          }),
        );
        arrows++;
      }
      if (pasted.kind === "miro") this.toast(pastedToast(nodes.length, arrows));
    }
    this.dismissHighlight();
    this.act("canvas", changes);
    this.shell.set({ tool: "select", flyout: null, nodes: ids, edges: [], frame: null, popover: null });
    if (pasted.kind === "text") this.toast(pastedToast(ids.length));
    return true;
  }

  // ---- the page (EDIT-040 to EDIT-044) ----

  /** SPLIT-013: a press in the document pane ends the map's selection, tool and in-place edit. */
  pageSide(): void {
    this.commitEdit();
    const s = this.shell.get();
    if (s.nodes.length || s.edges.length || s.frame || s.tool !== "select" || s.popover || s.flyout)
      this.shell.set({ nodes: [], edges: [], frame: null, tool: "select", popover: null, flyout: null, active: "page" });
    else if (s.active !== "page") this.shell.set({ active: "page" });
  }

  /** EDIT-042: the teal arrival flash, then a minimal pan to bring the node inside the margins. */
  arrived(node: NodeId): void {
    this.shell.set({ minted: new Set([...this.shell.get().minted, node]) });
    setTimeout(() => {
      const m = new Set(this.shell.get().minted);
      m.delete(node);
      this.shell.set({ minted: m });
    }, 1400);
    setTimeout(() => {
      const s = this.shell.get();
      const n = this.view().nodes.get(node);
      if (!n || (s.doc && s.layout === "doc")) return;
      const x0 = n.x * s.zoom + s.pan.x;
      const y0 = n.y * s.zoom + s.pan.y;
      const x1 = x0 + n.w * s.zoom;
      const y1 = y0 + n.h * s.zoom;
      const dx = x0 < 30 ? 30 - x0 : x1 > s.viewport.w - 30 ? s.viewport.w - 30 - x1 : 0;
      const dy = y0 < 70 ? 70 - y0 : y1 > s.viewport.h - 30 ? s.viewport.h - 30 - y1 : 0;
      if (dx || dy) this.nudge({ x: s.pan.x + dx, y: s.pan.y + dy });
    }, 40);
  }
  /** COMP-003: a pan with the 180ms transition. */
  nudge(pan: Point): void {
    this.shell.set({ nudging: true, pan });
    setTimeout(() => this.shell.set({ nudging: false }), 200);
  }

  /** DOC-079: a new key between the new neighbours; not undoable. */
  moveDoc(doc: DocId, before: DocId | null): void {
    const view = this.view();
    const d = view.docs.get(doc);
    if (!d) return;
    const pos = view.slot({ of: "library" }, before ? { before } : "last");
    this.act("none", [set(doc, "place", { pos, createdAt: d.createdAt })]);
  }
  /** PRES-022. */
  openPresentation(): void {
    this.commitEdit();
    this.shell.set({ presentation: true, popover: null, flyout: null, settings: false, gesture: null });
  }
  closePresentation(): void {
    this.shell.set({ presentation: false });
  }

  /** PRES-010 to PRES-013: appended, never undoable, the selection left as it was. */
  addSlide(): void {
    const nodeIds = this.shell.get().nodes;
    if (nodeIds.length === 0) return;
    const view = this.view();
    this.act("none", [create("slide", { title: null, nodeIds: [...nodeIds], pos: view.slot({ of: "presentation" }, "last") })]);
    this.toast(`Added as slide ${String(view.slides.size + 1).padStart(2, "0")}`);
  }

  /** DOC-030. */
  openDoc(doc: DocId): void {
    this.commitEdit();
    const layout: Layout = this.docState(doc).layout === "doc" ? "doc" : "split";
    this.shell.set({
      doc,
      layout,
      nodes: [],
      edges: [],
      frame: null,
      tool: "select",
      flyout: null,
      popover: null,
      settings: false,
      active: "page",
      pageUndoInMap: false,
      frozenHighlight: null,
      highlightDismissed: false,
      fitPending: layout === "doc",
    });
    this.setDocState(doc, { layout });
    if (layout === "split") setTimeout(() => this.shell.get().doc === doc && this.fitTo(this.frameExtent(doc)), 200);
  }
  /** DOC-031: browse. */
  closeDoc(deleted = false): void {
    const s = this.shell.get();
    if (!s.doc) return;
    const doc = s.doc;
    const frozen = deleted ? [] : members(this.view(), doc);
    if (!deleted) this.setDocState(doc, { layout: s.layout === "map" ? "split" : s.layout });
    this.shell.set({ doc: null, libCollapsed: false, fitPending: false, popover: null, frozenHighlight: frozen, active: "map", pageUndoInMap: false, gesture: s.gesture?.kind === "chip" ? null : s.gesture });
  }
  /** SPLIT-006. */
  setLayout(layout: Layout): void {
    const s = this.shell.get();
    if (!s.doc || s.layout === layout) return;
    this.commitEdit();
    const prev = s.layout;
    this.shell.set({
      layout,
      nodes: [],
      edges: [],
      frame: null,
      tool: "select",
      flyout: null,
      popover: null,
      settings: false,
      active: layout === "doc" ? "page" : layout === "map" ? "map" : prev === "map" ? "map" : "page",
      pageUndoInMap: false,
    });
    this.setDocState(s.doc, { layout });
    if (layout !== "doc" && s.fitPending) {
      const doc = s.doc;
      setTimeout(() => {
        if (this.shell.get().doc !== doc) return;
        this.fitTo(this.frameExtent(doc));
        this.shell.set({ fitPending: false });
      }, 220);
    }
  }
  stepLayout(dir: -1 | 1): void {
    const order: Layout[] = ["doc", "split", "map"];
    const s = this.shell.get();
    if (!s.doc) return;
    const i = order.indexOf(s.layout) + dir;
    if (i >= 0 && i < order.length) this.setLayout(order[i]);
  }
  /** DOC-022, DOC-066: scroll to and flash these questions' sections. */
  revealNodes(doc: DocId, nodes: readonly NodeId[]): void {
    setTimeout(() => {
      const view = this.view();
      const blocks = nodes.flatMap((n) => {
        const m = view.sectionOf(n);
        return m && "doc" in m.owner && m.owner.doc === doc ? [m.id] : [];
      });
      if (blocks.length) this.flash(blocks);
    }, 60);
  }
  flash(blocks: readonly BlockId[]): void {
    this.shell.set({ reveal: { blocks }, flashing: new Set(blocks) });
    setTimeout(() => {
      const f = this.shell.get().flashing;
      if (blocks.some((b) => f.has(b))) this.shell.set({ flashing: new Set([...f].filter((b) => !blocks.includes(b))) });
    }, 1500);
  }
}

export const ControllerContext = createContext<Controller | null>(null);
export function useCtl(): Controller {
  const c = useContext(ControllerContext);
  if (!c) throw new Error("useCtl needs a ControllerContext above it");
  return c;
}
export { FACTORY_SIZE };
