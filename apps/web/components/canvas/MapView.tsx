import { RemoteMarks } from "./PresenceView";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { Anchor, CanvasView, DocId, EdgeId, NodeId, Rect } from "@/lib/model";
import { useCanvasView, useWorld, type Grip } from "@/lib/store";
import { useCtl, type Controller } from "./controller";
import { Dock, MapSettingsPanel, ViewingPill, ZoomWidget } from "./Chrome";
import {
  ANCHORS,
  anchorPoint,
  bendOf,
  boxOf,
  center,
  contains,
  drawnFill,
  edgeGeometry,
  insideWholly,
  intersects,
  nearestAnchor,
  normalOf,
  previewPath,
  topmostAt,
  unbentMid,
  type Point,
} from "./geometry";
import { paint, textRole } from "@/lib/paint";
import { NodeView } from "./NodeView";
import { framesInOrder, members, written } from "./ops";
import { useShell, type Gesture, type ShellState } from "./shell";
import { candidatesIn, sizeGuides, snapMove, snapSize, type Guide } from "./snapping";
import { Toolbar } from "./Toolbar";

// The map: the world layer (frames, arrows, nodes, marks), its gestures, and its chrome.

const all = (s: ShellState) => s;
const DEAD = 2;

/** COMP-002. */
function gridStyle(pan: Point, zoom: number): CSSProperties {
  const layers: { s: number; a: number }[] = [];
  for (let L = 0; ; L++) {
    const s = 24 * Math.pow(4, L) * zoom;
    if (s > 3072) break;
    const a = Math.min(1, Math.max(0, (s - 12) / 36));
    if (a > 0) layers.push({ s, a });
  }
  layers.reverse();
  const images: string[] = [];
  const sizes: string[] = [];
  const positions: string[] = [];
  for (const { s, a } of layers) {
    const c = `color-mix(in srgb, var(--canvas-dot) ${(a * 100).toFixed(1)}%, transparent)`;
    images.push(`radial-gradient(circle at 1px 1px, ${c} 1px, transparent 1.4px)`);
    sizes.push(`${s}px ${s}px`);
    positions.push(`${pan.x - 1}px ${pan.y - 1}px`);
  }
  return { backgroundImage: images.join(", "), backgroundSize: sizes.join(", "), backgroundPosition: positions.join(", ") };
}

/** Boxes as the map draws them during the live gesture. */
function displayBox(view: CanvasView, id: NodeId, g: Gesture | null): Rect | null {
  const n = view.nodes.get(id);
  if (!n) return null;
  if (g?.kind === "move" && g.ids.has(id)) return { x: n.x + g.dx, y: n.y + g.dy, w: n.w, h: n.h };
  if (g?.kind === "resize" && g.id === id) return g.box;
  if (g?.kind === "frameMove" && g.nodes.has(id)) return { x: n.x + g.dx, y: n.y + g.dy, w: n.w, h: n.h };
  return boxOf(n);
}
function displayFrame(view: CanvasView, doc: DocId, g: Gesture | null): Rect | null {
  const d = view.docs.get(doc);
  if (!d) return null;
  if (g?.kind === "frameMove" && (g.doc === doc || g.frames.has(doc))) return { ...d.frame, x: d.frame.x + g.dx, y: d.frame.y + g.dy };
  if (g?.kind === "resize" && g.id === doc) return g.box;
  return d.frame;
}

export function MapView() {
  const ctl = useCtl();
  const s = useShell(all);
  const view = useCanvasView((v) => v);
  const settings = useWorld((w) => w.preferences.settings);
  const role = ctl.session.role();
  const editable = role !== "viewer";
  const surface = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);
  const [panning, setPanning] = useState(false);

  // The viewport size, for fit, toolbar placement and paste.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => ctl.shell.set({ viewport: { w: el.clientWidth, h: el.clientHeight } });
    ctl.setMapOrigin(() => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top };
    });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ctl]);

  // CANVAS-028, CANVAS-043: the wheel, consumed; ⌘/Ctrl zoom summed per animation frame.
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    let sum = 0;
    let at: Point = { x: 0, y: 0 };
    let raf = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.metaKey || e.ctrlKey) {
        sum += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
        at = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (!raf)
          raf = requestAnimationFrame(() => {
            raf = 0;
            ctl.zoomAbout(at, Math.exp(-sum * 0.005));
            sum = 0;
          });
      } else ctl.panBy(-e.deltaX, -e.deltaY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(raf);
    };
  }, [ctl]);

  const g = s.gesture;
  const { pan, zoom } = s;
  const nodes = [...view.nodes.values()];
  const mapEditable = editable && !s.presentation;

  // SPLIT-030 to SPLIT-034: the member highlight.
  const highlight = useMemo(() => {
    if (s.highlightDismissed && !s.frozenHighlight) return new Set<NodeId>();
    if (s.frozenHighlight) return new Set(s.frozenHighlight);
    if (s.doc && !s.highlightDismissed) return new Set(members(view, s.doc));
    return new Set<NodeId>();
  }, [s.highlightDismissed, s.frozenHighlight, s.doc, view]);

  const selected = useMemo(() => new Set(s.nodes), [s.nodes]);
  const selectedEdges = useMemo(() => new Set(s.edges), [s.edges]);

  const nodeCursor = !mapEditable ? "grab" : s.tool !== "select" ? "crosshair" : "move";
  const groundCursor = !mapEditable
    ? panning
      ? "grabbing"
      : "grab"
    : g?.kind === "reanchor"
      ? "grabbing"
      : g?.kind === "resize"
        ? g.cursor
        : s.tool !== "select" || g?.kind === "arrow"
          ? "crosshair"
          : "default";

  const toCanvasPoint = (e: { clientX: number; clientY: number }): Point => {
    const r = surface.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - ctl.shell.get().pan.x) / ctl.shell.get().zoom, y: (e.clientY - r.top - ctl.shell.get().pan.y) / ctl.shell.get().zoom };
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if (ctl.shell.get().dialog) return;
    const target = e.target as HTMLElement;
    if (target.closest(".node-editor")) return;
    ctl.commitEdit();
    ctl.shell.set({ active: "map", pageUndoInMap: false, settings: false, popover: null });
    ctl.dismissHighlight(); // SEL-006, SPLIT-032
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (e.button === 1 || (e.button === 0 && !mapEditable)) {
      e.preventDefault();
      return startPan(e);
    }
    if (e.button !== 0) return;
    const hit = target.closest<HTMLElement>("[data-kind]");
    const kind = hit?.dataset.kind;
    const p = toCanvasPoint(e);
    const state = ctl.shell.get();
    if (state.tool !== "select") {
      e.preventDefault();
      return ctl.createAt(p); // CANVAS-015, CANVAS-017
    }
    ctl.shell.set({ flyout: null });
    e.preventDefault();
    switch (kind) {
      case "corner":
      case "strip":
        return startResize(e, hit!.dataset.id as NodeId | DocId, hit!.dataset.handle!, hit!.dataset.frame === "1");
      case "dot":
        return startArrow(e, hit!.dataset.id as NodeId, hit!.dataset.anchor as Anchor);
      case "endpoint":
        return startReanchor(e, hit!.dataset.id as EdgeId, hit!.dataset.end as "a" | "b");
      case "bend":
        return startBend(e, hit!.dataset.id as EdgeId, p);
      case "node": {
        const id = hit!.dataset.id as NodeId;
        if (e.shiftKey) {
          const cur = ctl.shell.get().nodes;
          ctl.selectNodes(cur.includes(id) ? cur.filter((n) => n !== id) : [...cur, id]);
          return;
        }
        if (!ctl.shell.get().nodes.includes(id)) ctl.selectNodes([id]);
        return startMove(e, p);
      }
      case "edge": {
        const id = hit!.dataset.id as EdgeId;
        if (e.shiftKey) {
          const cur = ctl.shell.get().edges;
          ctl.selectEdges(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
        } else ctl.selectEdges([id]);
        return;
      }
      case "tab": {
        const doc = hit!.dataset.id as DocId;
        ctl.selectFrame(doc);
        return startFrameMove(e, doc, p);
      }
      default:
        ctl.clearSelection();
        return startMarquee(e, p);
    }
  };

  // ---- gesture helpers ----

  function track(move: (e: PointerEvent) => void, up: (e: PointerEvent) => void) {
    const onMove = (e: PointerEvent) => move(e);
    const onUp = (e: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      up(e);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startPan(e: ReactPointerEvent) {
    let last = { x: e.clientX, y: e.clientY };
    setPanning(true);
    ctl.shell.set({ gesture: { kind: "pan" } });
    track(
      (m) => {
        ctl.panBy(m.clientX - last.x, m.clientY - last.y);
        last = { x: m.clientX, y: m.clientY };
      },
      () => {
        setPanning(false);
        ctl.shell.set({ gesture: null });
      },
    );
  }

  function viewportRect(): Rect {
    const st = ctl.shell.get();
    return { x: -st.pan.x / st.zoom, y: -st.pan.y / st.zoom, w: st.viewport.w / st.zoom, h: st.viewport.h / st.zoom };
  }

  function startMove(e: ReactPointerEvent, start: Point) {
    const v = ctl.view();
    const ids = ctl.shell.get().nodes.filter((id) => v.nodes.has(id));
    const before = new Map(ids.map((id) => [id, boxOf(v.nodes.get(id)!)]));
    const idSet = new Set(ids);
    let grip: Grip | null = null;
    let last = { dx: 0, dy: 0 };
    let chip = false;
    const single = ids.length === 1 && v.nodes.get(ids[0])?.type === "question";
    const others = [...v.nodes.values()].filter((n) => !idSet.has(n.id)).map(boxOf);
    track(
      (m) => {
        if (chip) return ctl.chipMove(m.clientX, m.clientY);
        const p = toCanvasPoint(m);
        const z = ctl.shell.get().zoom;
        let dx = p.x - start.x;
        let dy = p.y - start.y;
        if (!grip) {
          if (Math.abs(dx) + Math.abs(dy) < DEAD / z) return;
          grip = ctl.grip(ids);
        }
        // SPLIT-020: one question leaving the map for the page becomes a section-chip drag.
        const st = ctl.shell.get();
        if (single && st.doc && st.layout === "split" && ctl.overPage(m.clientX, m.clientY)) {
          grip.cancel();
          chip = true;
          return ctl.chipStart(ids[0], m.clientX, m.clientY);
        }
        let guides: Guide[] = [];
        if (!(m.metaKey || m.ctrlKey)) {
          const u = [...before.values()].reduce<Rect | null>((acc, b) => (acc ? { x: Math.min(acc.x, b.x), y: Math.min(acc.y, b.y), w: Math.max(acc.x + acc.w, b.x + b.w) - Math.min(acc.x, b.x), h: Math.max(acc.y + acc.h, b.y + b.h) - Math.min(acc.y, b.y) } : b), null)!;
          const box = { ...u, x: u.x + dx, y: u.y + dy };
          const tol = 8 / z;
          const snap = snapMove(box, candidatesIn(others, viewportRect(), tol), tol);
          dx += snap.dx;
          dy += snap.dy;
          guides = snap.guides;
        }
        last = { dx, dy };
        const after = new Map([...before].map(([id, b]) => [id, { ...b, x: b.x + dx, y: b.y + dy }]));
        const targets = new Set<DocId>();
        const frames = framesInOrder(ctl.view());
        for (const [id, b] of after) {
          if (ctl.view().nodes.get(id)?.type !== "question") continue;
          let t: DocId | null = null;
          for (const f of frames) if (contains(f.frame, center(b)) && !contains(f.frame, center(before.get(id)!))) t = f.id;
          if (t && ctl.view().sectionOf(id)?.owner && (ctl.view().sectionOf(id)!.owner as { doc?: DocId }).doc !== t) targets.add(t);
          else if (t && !ctl.view().sectionOf(id)) targets.add(t);
        }
        ctl.shell.set({ gesture: { kind: "move", ids: idSet, dx, dy, guides, targets } });
      },
      (u) => {
        if (chip) return ctl.chipRelease(u.clientX, u.clientY);
        if (!grip) return;
        const r = (n: number) => Math.round(n);
        const after = new Map([...before].map(([id, b]) => [id, { ...b, x: r(b.x + last.dx), y: r(b.y + last.dy) }]));
        ctl.finishMove(grip, before, after, () => ctl.shell.set({ gesture: null }));
      },
    );
  }

  function startResize(e: ReactPointerEvent, id: NodeId | DocId, handle: string, frame: boolean) {
    const v = ctl.view();
    const box0 = frame ? v.docs.get(id as DocId)?.frame : (() => {
      const n = v.nodes.get(id as NodeId);
      return n ? boxOf(n) : undefined;
    })();
    if (!box0) return;
    const start = toCanvasPoint(e);
    const grip = ctl.grip(frame ? [id] : [id]);
    const cursor = { n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" }[handle] ?? "default";
    const others = frame ? [] : [...v.nodes.values()].filter((n) => n.id !== id).map(boxOf);
    // FRAME-022: a frame keeps its members 24 inside and stays 120×80.
    const inner = frame ? membersBox(v, id as DocId) : null;
    const minW = frame ? 120 : 60;
    const minH = frame ? 80 : 36;
    let box = box0;
    let moved = false;
    track(
      (m) => {
        moved = true;
        const p = toCanvasPoint(m);
        const z = ctl.shell.get().zoom;
        const dx = p.x - start.x;
        const dy = p.y - start.y;
        let { x, y, w, h } = box0;
        const right = box0.x + box0.w;
        const bottom = box0.y + box0.h;
        const snapping = !frame && !(m.metaKey || m.ctrlKey);
        const tol = 8 / z;
        const cands = snapping ? candidatesIn(others, viewportRect(), tol) : [];
        let guides: Guide[] = [];
        if (handle.includes("e")) w = box0.w + dx;
        if (handle.includes("w")) w = box0.w - dx;
        if (handle.includes("s")) h = box0.h + dy;
        if (handle.includes("n")) h = box0.h - dy;
        const changesW = handle.includes("e") || handle.includes("w");
        const changesH = handle.includes("n") || handle.includes("s");
        if (snapping && changesW) w = snapSize(w, cands, "x", tol).value;
        if (snapping && changesH) h = snapSize(h, cands, "y", tol).value;
        w = Math.max(minW, w);
        h = Math.max(minH, h);
        if (inner) {
          if (handle.includes("e")) w = Math.max(w, inner.x + inner.w + 24 - box0.x);
          if (handle.includes("w")) w = Math.max(w, right - (inner.x - 24));
          if (handle.includes("s")) h = Math.max(h, inner.y + inner.h + 24 - box0.y);
          if (handle.includes("n")) h = Math.max(h, bottom - (inner.y - 24));
        }
        if (handle.includes("w")) x = right - w;
        if (handle.includes("n")) y = bottom - h;
        box = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
        if (snapping) guides = [...(changesW ? sizeGuides(box, cands, "x", z) : []), ...(changesH ? sizeGuides(box, cands, "y", z) : [])];
        ctl.shell.set({ gesture: { kind: "resize", id, box, guides, cursor } });
      },
      () => {
        ctl.shell.set({ gesture: null });
        if (!moved) return grip.cancel();
        if (frame) grip.commit("canvas", [{ op: "set", id: id as DocId, group: "frame", value: { frame: box } }]);
        else ctl.finishResize(grip, id as NodeId, box);
      },
    );
  }

  function startMarquee(e: ReactPointerEvent, start: Point) {
    track(
      (m) => {
        const p = toCanvasPoint(m);
        ctl.shell.set({ gesture: { kind: "marquee", rect: { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) } } });
      },
      () => {
        const g = ctl.shell.get().gesture;
        ctl.shell.set({ gesture: null });
        if (g?.kind !== "marquee" || (g.rect.w <= 4 && g.rect.h <= 4)) return;
        const hits = [...ctl.view().nodes.values()].filter((n) => intersects(boxOf(n), g.rect)).map((n) => n.id);
        if (hits.length) ctl.selectNodes(hits);
      },
    );
  }

  function arrowTarget(p: Point, exclude: NodeId): { target: NodeId | null; landing: Anchor | null } {
    const t = topmostAt([...ctl.view().nodes.values()], p, 4, (n) => n.id === exclude);
    return t ? { target: t.id, landing: nearestAnchor(boxOf(t), p) } : { target: null, landing: null };
  }
  function startArrow(e: ReactPointerEvent, from: NodeId, anchor: Anchor) {
    ctl.shell.set({ edges: [], popover: null });
    const p0 = toCanvasPoint(e);
    ctl.shell.set({ gesture: { kind: "arrow", from, anchor, point: p0, target: null, landing: null } });
    track(
      (m) => {
        const p = toCanvasPoint(m);
        ctl.shell.set({ gesture: { kind: "arrow", from, anchor, point: p, ...arrowTarget(p, from) } });
      },
      () => {
        const g = ctl.shell.get().gesture;
        ctl.shell.set({ gesture: null });
        if (g?.kind === "arrow" && g.target && g.landing) ctl.createEdge(from, anchor, g.target, g.landing);
      },
    );
  }
  function startReanchor(e: ReactPointerEvent, edge: EdgeId, end: "a" | "b") {
    const ed = ctl.view().edges.get(edge);
    if (!ed) return;
    const stationary = end === "a" ? ed.b : ed.a;
    const grip = ctl.grip([edge]);
    track(
      (m) => {
        const p = toCanvasPoint(m);
        ctl.shell.set({ gesture: { kind: "reanchor", edge, end, point: p, ...arrowTarget(p, stationary) } });
      },
      () => {
        const g = ctl.shell.get().gesture;
        ctl.shell.set({ gesture: null });
        const v = ctl.view();
        const cur = v.edges.get(edge);
        if (g?.kind !== "reanchor" || !g.target || !g.landing || !cur) return grip.cancel();
        const next = end === "a" ? { ...cur, a: g.target, aAnchor: g.landing } : { ...cur, b: g.target, bAnchor: g.landing };
        const same = end === "a" ? cur.a === g.target && cur.aAnchor === g.landing : cur.b === g.target && cur.bAnchor === g.landing;
        // ARROW-027: silent no-ops.
        const dup = [...v.edges.values()].some(
          (o) => o.id !== edge && ((o.a === next.a && o.aAnchor === next.aAnchor && o.b === next.b && o.bAnchor === next.bAnchor) || (o.a === next.b && o.aAnchor === next.bAnchor && o.b === next.a && o.bAnchor === next.aAnchor)),
        );
        if (same || dup || next.a === next.b) return grip.cancel();
        grip.commit("canvas", [{ op: "set", id: edge, group: "ends", value: { a: next.a, aAnchor: next.aAnchor, b: next.b, bAnchor: next.bAnchor } }]);
      },
    );
  }
  function startBend(e: ReactPointerEvent, edge: EdgeId, p0: Point) {
    const v = ctl.view();
    const ed = v.edges.get(edge);
    if (!ed) return;
    const A = anchorPoint(boxOf(v.nodes.get(ed.a)!), ed.aAnchor);
    const B = anchorPoint(boxOf(v.nodes.get(ed.b)!), ed.bAnchor);
    const geo = edgeGeometry(ed, boxOf(v.nodes.get(ed.a)!), boxOf(v.nodes.get(ed.b)!));
    const offset = { x: p0.x - geo.mid.x, y: p0.y - geo.mid.y };
    const M = unbentMid(A, normalOf(ed.aAnchor), B, normalOf(ed.bAnchor));
    const grip = ctl.grip([edge]);
    let moved = false;
    ctl.shell.set({ gesture: { kind: "bend", edge, bend: ed.bend } });
    track(
      (m) => {
        moved = true;
        const p = toCanvasPoint(m);
        const P = { x: p.x - offset.x, y: p.y - offset.y };
        const z = ctl.shell.get().zoom;
        const bend = Math.hypot(P.x - M.x, P.y - M.y) <= 8 / z ? null : bendOf(A, B, P);
        ctl.shell.set({ gesture: { kind: "bend", edge, bend } });
      },
      () => {
        const g = ctl.shell.get().gesture;
        ctl.shell.set({ gesture: null });
        const cur = ctl.view().edges.get(edge);
        if (!moved || g?.kind !== "bend" || !cur || JSON.stringify(g.bend) === JSON.stringify(cur.bend)) return grip.cancel();
        grip.commit("canvas", [{ op: "set", id: edge, group: "look", value: { routing: cur.routing, bend: g.bend, style: cur.style } }]);
      },
    );
  }
  function startFrameMove(e: ReactPointerEvent, doc: DocId, start: Point) {
    const v = ctl.view();
    const d = v.docs.get(doc);
    if (!d) return;
    // FRAME-021: contents fixed at the press.
    const frames = new Set<DocId>();
    const nodesIn = new Set<NodeId>(members(v, doc));
    const collect = (rect: Rect) => {
      for (const n of v.nodes.values()) if (insideWholly(boxOf(n), rect)) nodesIn.add(n.id);
      for (const f of v.docs.values()) {
        if (f.id === doc || frames.has(f.id) || !insideWholly(f.frame, rect)) continue;
        frames.add(f.id);
        for (const m of members(v, f.id)) nodesIn.add(m);
        collect(f.frame);
      }
    };
    collect(d.frame);
    let grip: Grip | null = null;
    let last = { dx: 0, dy: 0 };
    const c0 = center(d.frame);
    track(
      (m) => {
        const p = toCanvasPoint(m);
        const z = ctl.shell.get().zoom;
        const dx = p.x - start.x;
        const dy = p.y - start.y;
        if (!grip) {
          if (Math.abs(dx) + Math.abs(dy) < DEAD / z) return;
          grip = ctl.grip([doc, ...frames, ...nodesIn]);
        }
        last = { dx: Math.round(dx), dy: Math.round(dy) };
        const c = { x: c0.x + last.dx, y: c0.y + last.dy };
        let target: DocId | null = null;
        for (const f of framesInOrder(ctl.view())) if (f.id !== doc && !frames.has(f.id) && contains(f.frame, c) && !contains(f.frame, c0)) target = f.id;
        ctl.shell.set({ gesture: { kind: "frameMove", doc, nodes: nodesIn, frames, dx: last.dx, dy: last.dy, target } });
      },
      () => {
        const g = ctl.shell.get().gesture;
        if (!grip || g?.kind !== "frameMove") return ctl.shell.set({ gesture: null });
        ctl.finishFrameMove(grip, doc, frames, nodesIn, last.dx, last.dy, g.target, () => ctl.shell.set({ gesture: null }));
      },
    );
  }

  const onDoubleClick = (e: React.MouseEvent) => {
    if (!mapEditable || ctl.shell.get().tool !== "select") return;
    const hit = (e.target as HTMLElement).closest<HTMLElement>("[data-kind]");
    if (hit?.dataset.kind === "node") ctl.startEdit(hit.dataset.id as NodeId);
    else if (hit?.dataset.kind === "bend") ctl.editEdgesById([hit.dataset.id as EdgeId], () => ({ bend: null }));
    else if (hit?.dataset.kind === "tab") ctl.shell.set({ renamingFrame: hit.dataset.id as DocId });
  };

  return (
    <section
      className="map"
      ref={root}
      onPointerDownCapture={() => ctl.shell.set({ active: "map" })}
      onPointerMove={(e) => {
        if (surface.current) ctl.setPointer(toCanvasPoint(e));
      }}
      onPointerLeave={() => ctl.setPointer(null)}
    >
      <div
        className="map-surface"
        ref={surface}
        style={{ ...(settings.grid ? gridStyle(pan, zoom) : {}), cursor: groundCursor }}
        onPointerDown={onPointerDown}
        onDoubleClick={onDoubleClick}
      >
        <div className="world" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transition: s.nudging ? "transform 180ms cubic-bezier(0.2,0,0,1)" : "none" }}>
          <Frames view={view} s={s} editable={mapEditable} />
          <Edges view={view} s={s} selected={selectedEdges} editable={mapEditable} />
          {nodes.map((n) => {
            const b = displayBox(view, n.id, g)!;
            return (
              <NodeView
                key={n.id}
                node={n}
                x={b.x}
                y={b.y}
                w={b.w}
                h={b.h}
                zoom={zoom}
                selected={selected.has(n.id)}
                highlighted={highlight.has(n.id)}
                minted={s.minted.has(n.id)}
                target={(g?.kind === "arrow" || g?.kind === "reanchor") && g.target === n.id}
                badge={settings.showTypeBadge}
                note={n.type === "question" && !view.sectionOf(n.id) && written(view, n.id)}
                editing={s.editing === n.id}
                cursor={nodeCursor}
                opacity={s.opacityPreview !== null && n.type === "shape" && selected.has(n.id) ? s.opacityPreview : undefined}
              />
            );
          })}
          <RemoteMarks zoom={zoom} />
          {mapEditable && <Marks view={view} s={s} />}
          {s.editing && <NodeEditor id={s.editing} />}
        </div>
      </div>
      {mapEditable && <Toolbar />}
      {mapEditable && <Dock />}
      {!mapEditable && !s.presentation && <ViewingPill />}
      <ZoomWidget />
      {s.settings && <MapSettingsPanel />}
    </section>
  );
}

function membersBox(v: CanvasView, doc: DocId): Rect | null {
  const ms = members(v, doc).map((id) => boxOf(v.nodes.get(id)!));
  if (ms.length === 0) return null;
  const x0 = Math.min(...ms.map((b) => b.x));
  const y0 = Math.min(...ms.map((b) => b.y));
  return { x: x0, y: y0, w: Math.max(...ms.map((b) => b.x + b.w)) - x0, h: Math.max(...ms.map((b) => b.y + b.h)) - y0 };
}

// ---- frames (FRAME-012, COMP-054) ----

function Frames({ view, s, editable }: { view: CanvasView; s: ShellState; editable: boolean }) {
  const ctl = useCtl();
  const z = s.zoom;
  const g = s.gesture;
  return (
    <>
      {framesInOrder(view).map((d) => {
        const f = displayFrame(view, d.id, g)!;
        const selected = s.frame === d.id;
        const drop = (g?.kind === "move" && g.targets.has(d.id)) || (g?.kind === "frameMove" && g.target === d.id);
        const name = d.name.trim() === "" ? null : d.name;
        return (
          <div
            key={d.id}
            className="frame"
            style={{
              left: f.x,
              top: f.y,
              width: f.w,
              height: f.h,
              borderWidth: 1 / z,
              borderRadius: 8 / z,
              boxShadow: drop || selected ? `0 0 0 ${2 / z}px var(--accent)` : "none",
              background: drop ? "var(--accent-soft)" : undefined,
            }}
          >
            <div
              className="frame-tab"
              data-kind={editable ? "tab" : undefined}
              data-id={d.id}
              title={d.name || "Untitled"}
              style={{
                transform: `scale(${1 / z})`,
                maxWidth: Math.max(48, f.w * z),
                color: selected ? "var(--accent-text)" : undefined,
                cursor: !editable ? "grab" : s.tool !== "select" ? "crosshair" : "move",
              }}
            >
              {s.renamingFrame === d.id ? (
                <RenameInput
                  className="frame-tab-input"
                  initial={d.name}
                  commit={(name) => {
                    ctl.shell.set({ renamingFrame: null });
                    if (name !== null) ctl.renameDoc(d.id, name);
                  }}
                />
              ) : name ? (
                <span>{name}</span>
              ) : (
                <span className="untitled">Untitled</span>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** DOC-004, FRAME-023, WS-021: the in-place rename; null on cancel. */
export function RenameInput({ initial, commit, className }: { initial: string; commit: (name: string | null) => void; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    commit(name === null ? null : name.trim() === "" ? "Untitled" : name.trim());
  };
  return (
    <input
      ref={ref}
      className={className}
      value={value}
      size={Math.max(1, value.length)}
      onChange={(e) => setValue(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(value);
        if (e.key === "Escape") finish(null);
      }}
      onBlur={() => finish(value)}
    />
  );
}

// ---- arrows (ARROW-006 to ARROW-010, COMP-033, COMP-034) ----

function Edges({ view, s, selected, editable }: { view: CanvasView; s: ShellState; selected: ReadonlySet<EdgeId>; editable: boolean }) {
  const g = s.gesture;
  const box = (id: NodeId) => displayBox(view, id, g);
  const items = [...view.edges.values()].map((e) => {
    const A = box(e.a);
    const B = box(e.b);
    if (!A || !B) return null;
    let edge = e;
    let ends: Parameters<typeof edgeGeometry>[3];
    if (g?.kind === "bend" && g.edge === e.id) edge = { ...e, bend: g.bend };
    if (g?.kind === "reanchor" && g.edge === e.id) {
      const land = g.target && g.landing ? { p: anchorPoint(box(g.target)!, g.landing), n: normalOf(g.landing) } : { p: g.point, n: null };
      ends = g.end === "a" ? { a: land.p, na: land.n } : { b: land.p, nb: land.n };
    }
    const geo = edgeGeometry(edge, A, B, ends);
    const t = e.style.thickness;
    const dash = e.style.dash === "dashed" ? `${3.2 * t} ${2.4 * t}` : e.style.dash === "dotted" ? `0.1 ${Math.max(5, 2.8 * t)}` : undefined;
    const dim = g?.kind === "reanchor" && g.edge === e.id;
    const sel = selected.has(e.id);
    return (
      <g key={e.id} opacity={dim ? 0.35 : 1}>
        <path d={geo.d} fill="none" stroke={sel && !dim ? "var(--accent-soft)" : "transparent"} strokeWidth={t + 7} strokeLinecap="round" />
        <path d={geo.d} fill="none" stroke={sel && !dim ? "var(--accent)" : paint(e.style.color, "stroke")} strokeWidth={t} strokeDasharray={dash} strokeLinecap={e.style.dash === "dashed" ? "butt" : "round"} />
        {geo.heads.map((h, i) => (
          <path key={i} d={h} fill={sel && !dim ? "var(--accent)" : paint(e.style.color, "stroke")} stroke={sel && !dim ? "var(--accent)" : paint(e.style.color, "stroke")} strokeWidth={1} strokeLinejoin="round" />
        ))}
        {editable && (
          <path d={geo.d} fill="none" stroke="transparent" strokeWidth={Math.max(14, t + 10)} data-kind="edge" data-id={e.id} style={{ cursor: "pointer", pointerEvents: "stroke" }} />
        )}
      </g>
    );
  });
  // ARROW-002, COMP-034: the creation and re-anchor previews.
  let preview: React.ReactNode = null;
  if (g?.kind === "arrow") {
    const src = box(g.from);
    if (src) {
      const a = anchorPoint(src, g.anchor);
      const tb = g.target ? box(g.target) : null;
      const b = tb && g.landing ? anchorPoint(tb, g.landing) : g.point;
      preview = <path d={previewPath(a, normalOf(g.anchor), b, tb && g.landing ? normalOf(g.landing) : null)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" />;
    }
  } else if (g?.kind === "reanchor") {
    const e = view.edges.get(g.edge);
    if (e) {
      const statId = g.end === "a" ? e.b : e.a;
      const statAnchor = g.end === "a" ? e.bAnchor : e.aAnchor;
      const sb = box(statId);
      if (sb) {
        const a = anchorPoint(sb, statAnchor);
        const tb = g.target ? box(g.target) : null;
        const b = tb && g.landing ? anchorPoint(tb, g.landing) : g.point;
        preview = <path d={previewPath(a, normalOf(statAnchor), b, tb && g.landing ? normalOf(g.landing) : null)} fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 5" strokeLinecap="round" />;
      }
    }
  }
  return (
    <svg className="edges" style={{ overflow: "visible" }}>
      {items}
      {preview}
    </svg>
  );
}

// ---- marks (SEL-010 to SEL-018, ARROW-023, ARROW-031, COMP-030 to COMP-039) ----

function Marks({ view, s }: { view: CanvasView; s: ShellState }) {
  const z = s.zoom;
  const g = s.gesture;
  const px = (n: number) => n / z;
  const out: React.ReactNode[] = [];
  const dragging = g !== null && g.kind !== "pan";
  // One selected node, or a selected frame: handles, strips and (nodes only) dots.
  const single = s.nodes.length === 1 && s.tool === "select" ? s.nodes[0] : null;
  const frameSel = s.frame && s.nodes.length === 0 ? s.frame : null;
  const subject = single ? displayBox(view, single, g) : frameSel ? displayFrame(view, frameSel, g) : null;
  const showMarks = subject && (!dragging || g?.kind === "resize") && subject.w * z >= 32 && subject.h * z >= 32;
  if (subject && showMarks) {
    const { x, y, w, h } = subject;
    const id = single ?? frameSel!;
    const frame = single ? "0" : "1";
    const corners: [string, number, number][] = [
      ["nw", x, y],
      ["ne", x + w, y],
      ["sw", x, y + h],
      ["se", x + w, y + h],
    ];
    const strip = (handle: string, left: number, top: number, width: number, height: number, cursor: string) => (
      <div key={`s${handle}`} className="mark-strip" data-kind="strip" data-id={id} data-handle={handle} data-frame={frame} style={{ left, top, width: Math.max(0, width), height: Math.max(0, height), cursor }} />
    );
    if (g?.kind !== "resize") {
      out.push(
        strip("n", x + px(7), y - px(6), w - px(14), px(10), "ns-resize"),
        strip("s", x + px(7), y + h - px(4), w - px(14), px(10), "ns-resize"),
        strip("w", x - px(6), y + px(7), px(10), h - px(14), "ew-resize"),
        strip("e", x + w - px(4), y + px(7), px(10), h - px(14), "ew-resize"),
      );
    }
    for (const [handle, cx, cy] of corners) {
      out.push(
        <div key={`c${handle}`} className="mark-corner" style={{ left: cx - px(5), top: cy - px(5), width: px(10), height: px(10), borderWidth: px(1.5) }} />,
        <div
          key={`h${handle}`}
          className="mark-hit"
          data-kind="corner"
          data-id={id}
          data-handle={handle}
          data-frame={frame}
          style={{ left: cx - px(7), top: cy - px(7), width: px(14), height: px(14), cursor: handle === "nw" || handle === "se" ? "nwse-resize" : "nesw-resize" }}
        />,
      );
    }
    if (single && g?.kind !== "resize") {
      for (const a of ANCHORS) {
        const p = anchorPoint(subject, a);
        const n = normalOf(a);
        const cx = p.x + n.x * px(14);
        const cy = p.y + n.y * px(14);
        out.push(
          <div key={`d${a}`} className="mark-dot" style={{ left: cx - px(3.5), top: cy - px(3.5), width: px(7), height: px(7), borderWidth: px(1) }} />,
          <div key={`dh${a}`} className="mark-dot-hit" data-kind="dot" data-id={single} data-anchor={a} style={{ left: cx - px(9), top: cy - px(9), width: px(18), height: px(18) }} />,
        );
      }
    }
  }
  // ARROW-023, ARROW-031: endpoint and bend handles on one selected arrow.
  if (s.edges.length === 1 && s.nodes.length === 0 && g?.kind !== "reanchor") {
    const e = view.edges.get(s.edges[0]);
    const A = e && displayBox(view, e.a, g);
    const B = e && displayBox(view, e.b, g);
    if (e && A && B) {
      const geo = edgeGeometry(g?.kind === "bend" && g.edge === e.id ? { ...e, bend: g.bend } : e, A, B);
      if (Math.hypot(geo.b.x - geo.a.x, geo.b.y - geo.a.y) * z >= 28) {
        for (const [end, p] of [["a", geo.a], ["b", geo.b]] as const) {
          out.push(
            <div key={`e${end}`} className="mark-endpoint" style={{ left: p.x - px(6), top: p.y - px(6), width: px(12), height: px(12), borderWidth: px(1.5) }} />,
            <div key={`eh${end}`} className="mark-endpoint-hit" data-kind="endpoint" data-id={e.id} data-end={end} style={{ left: p.x - px(8), top: p.y - px(8), width: px(16), height: px(16) }} />,
          );
        }
        if (e.routing === "curved") {
          out.push(
            <div key="bend" className="mark-bend" style={{ left: geo.mid.x - px(6), top: geo.mid.y - px(6), width: px(12), height: px(12), borderWidth: px(1.5) }} />,
            <div
              key="bendh"
              className="mark-endpoint-hit"
              data-kind="bend"
              data-id={e.id}
              style={{ left: geo.mid.x - px(8), top: geo.mid.y - px(8), width: px(16), height: px(16), cursor: g?.kind === "bend" ? "grabbing" : "grab" }}
            />,
          );
        }
      }
    }
  }
  // COMP-034: anchor previews on the target, and the source dot.
  if (g?.kind === "arrow" || g?.kind === "reanchor") {
    if (g.kind === "arrow") {
      const src = displayBox(view, g.from, g);
      if (src) {
        const p = anchorPoint(src, g.anchor);
        out.push(<div key="src" className="mark-dot" style={{ left: p.x - px(3.5), top: p.y - px(3.5), width: px(7), height: px(7), borderWidth: px(1) }} />);
      }
    } else {
      const e = view.edges.get(g.edge);
      const sb = e && displayBox(view, g.end === "a" ? e.b : e.a, g);
      if (e && sb) {
        const p = anchorPoint(sb, g.end === "a" ? e.bAnchor : e.aAnchor);
        out.push(<div key="src" className="mark-endpoint" style={{ left: p.x - px(6), top: p.y - px(6), width: px(12), height: px(12), borderWidth: px(1.5) }} />);
      }
    }
    const tb = g.target ? displayBox(view, g.target, g) : null;
    if (tb) {
      for (const a of ANCHORS) {
        const p = anchorPoint(tb, a);
        const land = a === g.landing;
        const size = land ? 16 : 11;
        out.push(<div key={`ap${a}`} className={land ? "mark-anchor landing" : "mark-anchor"} style={{ left: p.x - px(size / 2), top: p.y - px(size / 2), width: px(size), height: px(size), borderWidth: px(land ? 2 : 1.5) }} />);
      }
    }
  }
  // COMP-036: marquee.
  if (g?.kind === "marquee") out.push(<div key="mq" className="marquee" style={{ left: g.rect.x, top: g.rect.y, width: g.rect.w, height: g.rect.h, borderWidth: px(1.5) }} />);
  // COMP-037: guides.
  const guides = g?.kind === "move" || g?.kind === "resize" ? g.guides : [];
  guides.forEach((gd, i) => out.push(<GuideMark key={`g${i}`} guide={gd} z={z} />));
  return <>{out}</>;
}

function GuideMark({ guide, z }: { guide: Guide; z: number }) {
  const t = 1 / z;
  const cap = 8 / z;
  if (guide.kind === "line") {
    const style: CSSProperties =
      guide.axis === "x"
        ? { left: guide.at - t / 2, top: guide.from, width: t, height: guide.to - guide.from, backgroundImage: `repeating-linear-gradient(180deg, var(--accent-line) 0 ${5 / z}px, transparent ${5 / z}px ${9 / z}px)` }
        : { left: guide.from, top: guide.at - t / 2, width: guide.to - guide.from, height: t, backgroundImage: `repeating-linear-gradient(90deg, var(--accent-line) 0 ${5 / z}px, transparent ${5 / z}px ${9 / z}px)` };
    return <div className="guide" style={style} />;
  }
  // A tick run along `axis` from..to at `at` on the cross axis.
  const along = guide.axis;
  const caps = [guide.from, guide.to, ...(guide.mid ? [(guide.from + guide.to) / 2] : [])];
  return (
    <>
      <div className="guide solid" style={along === "x" ? { left: guide.from, top: guide.at - t / 2, width: guide.to - guide.from, height: t } : { left: guide.at - t / 2, top: guide.from, width: t, height: guide.to - guide.from }} />
      {caps.map((c, i) => (
        <div key={i} className="guide solid" style={along === "x" ? { left: c - t / 2, top: guide.at - cap / 2, width: t, height: cap } : { left: guide.at - cap / 2, top: c - t / 2, width: cap, height: t }} />
      ))}
    </>
  );
}

// ---- in-place editor (CANVAS-024, CANVAS-025, COMP-014) ----

function NodeEditor({ id }: { id: NodeId }) {
  const ctl = useCtl();
  const node = useCanvasView((v) => v.nodes.get(id));
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(() => node?.text ?? "");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(node?.h ?? 0, el.scrollHeight)}px`;
  }, [text, node?.h]);
  if (!node) return null;
  const st = node.style;
  return (
    <textarea
      ref={ref}
      className="node-editor"
      value={text}
      style={{ left: node.x, top: node.y, width: node.w, minHeight: node.h, fontSize: st.textSize, fontWeight: st.bold ? 700 : 500, textAlign: st.align, color: paint(st.textColor, textRole(drawnFill(st), st.opacity)) }}
      onChange={(e) => {
        setText(e.target.value);
        ctl.editText(e.target.value);
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if ((e.key === "Enter" && !e.shiftKey) || e.key === "Escape") {
          e.preventDefault();
          ctl.commitEdit();
        }
      }}
      onBlur={() => ctl.commitEdit()}
    />
  );
}

export type { Controller };
