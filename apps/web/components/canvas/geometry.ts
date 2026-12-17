import type { Anchor, CanvasNode, Edge, NodeStyle, Rect, ShapeKind } from "@/lib/model";

// Pure geometry of the map: factory sizes, anchors, arrow routing, silhouettes, reading order.

export type Point = { readonly x: number; readonly y: number };

/** OM-036. */
export const FACTORY_SIZE: { readonly [K in ShapeKind | "question" | "text"]: { readonly w: number; readonly h: number } } = {
  question: { w: 210, h: 88 },
  square: { w: 130, h: 110 },
  rounded: { w: 130, h: 110 },
  circle: { w: 130, h: 130 },
  triangle: { w: 160, h: 120 },
  diamond: { w: 170, h: 120 },
  hexagon: { w: 180, h: 110 },
  speech: { w: 190, h: 120 },
  arrow: { w: 190, h: 90 },
  brace: { w: 150, h: 120 },
  braceR: { w: 150, h: 120 },
  oval: { w: 175, h: 105 },
  para: { w: 180, h: 100 },
  text: { w: 180, h: 44 },
};
/** OM-037. */
export const MIN_W = 60;
export const MIN_H = 36;

/** COMP-071, in the flyout's order (CANVAS-006). */
export const SHAPE_ORDER: readonly ShapeKind[] = ["square", "rounded", "circle", "triangle", "diamond", "hexagon", "speech", "arrow", "oval", "para", "brace", "braceR"];
export const SHAPE_NAMES: { readonly [K in ShapeKind]: string } = {
  square: "Square",
  rounded: "Rounded square",
  circle: "Circle",
  triangle: "Triangle",
  diamond: "Diamond",
  hexagon: "Hexagon",
  speech: "Speech bubble",
  arrow: "Block arrow",
  brace: "Left brace",
  braceR: "Right brace",
  oval: "Oval",
  para: "Parallelogram",
};
export const SHAPE_GLYPHS: { readonly [K in ShapeKind]: string } = {
  square: "M3 3 H15 V15 H3 Z",
  rounded: "M6.5 3 H11.5 Q15 3 15 6.5 V11.5 Q15 15 11.5 15 H6.5 Q3 15 3 11.5 V6.5 Q3 3 6.5 3 Z",
  circle: "M9 3 A6 6 0 1 0 9 15 A6 6 0 1 0 9 3 Z",
  triangle: "M9 3 L16 15 H2 Z",
  diamond: "M9 2 L16 9 L9 16 L2 9 Z",
  hexagon: "M5.5 3.5 H12.5 L16 9 L12.5 14.5 H5.5 L2 9 Z",
  speech: "M2 3 H16 V11 H8 L4 15.5 L5.2 11 H2 Z",
  arrow: "M2 6.5 H10 V3.5 L16 9 L10 14.5 V11.5 H2 Z",
  brace: "M11.5 2 Q7.5 2 7.5 5 L7.5 7 Q7.5 9 5 9 Q7.5 9 7.5 11 L7.5 13 Q7.5 16 11.5 16",
  braceR: "M6.5 2 Q10.5 2 10.5 5 L10.5 7 Q10.5 9 13 9 Q10.5 9 10.5 11 L10.5 13 Q10.5 16 6.5 16",
  oval: "M9 4.5 A7 4.5 0 1 0 9 13.5 A7 4.5 0 1 0 9 4.5 Z",
  para: "M5.5 4 H16 L12.5 14 H2 Z",
};

const RECTANGULAR: ReadonlySet<ShapeKind> = new Set(["square", "rounded", "circle", "oval"]);
export const isSilhouette = (kind: ShapeKind) => !RECTANGULAR.has(kind);

/** COMP-010: the fill a node draws; braces never fill. */
export const drawnFill = (style: NodeStyle): string => (style.shape === "brace" || style.shape === "braceR" ? "none" : style.fill);

/** COMP-020. */
export function silhouettePath(kind: ShapeKind, w: number, h: number): string {
  const i = 1.25;
  switch (kind) {
    case "triangle":
      return `M ${w / 2} ${i} L ${w - i} ${h - i} L ${i} ${h - i} Z`;
    case "diamond":
      return `M ${w / 2} ${i} L ${w - i} ${h / 2} L ${w / 2} ${h - i} L ${i} ${h / 2} Z`;
    case "hexagon": {
      const k = Math.min(0.24 * w, 0.6 * h);
      return `M ${i + k} ${i} L ${w - i - k} ${i} L ${w - i} ${h / 2} L ${w - i - k} ${h - i} L ${i + k} ${h - i} L ${i} ${h / 2} Z`;
    }
    case "speech": {
      const t = Math.min(18, 0.22 * h);
      const b = h - i - t;
      return `M ${i} ${i} L ${w - i} ${i} L ${w - i} ${b} L ${0.32 * w} ${b} L ${0.17 * w} ${h - i} L ${0.22 * w} ${b} L ${i} ${b} Z`;
    }
    case "arrow": {
      const hd = Math.min(0.38 * w, 56);
      const sh = 0.26 * h;
      return `M ${i} ${sh} L ${w - hd} ${sh} L ${w - hd} ${i} L ${w - i} ${h / 2} L ${w - hd} ${h - i} L ${w - hd} ${h - sh} L ${i} ${h - sh} Z`;
    }
    case "para": {
      const k = Math.min(0.2 * w, 42);
      return `M ${i + k} ${i} L ${w - i} ${i} L ${w - i - k} ${h - i} L ${i} ${h - i} Z`;
    }
    case "brace":
      return `M 22 ${i} Q 12 ${i} 12 ${0.16 * h} L 12 ${0.42 * h} Q 12 ${0.5 * h} 4 ${0.5 * h} Q 12 ${0.5 * h} 12 ${0.58 * h} L 12 ${0.84 * h} Q 12 ${h - i} 22 ${h - i}`;
    case "braceR":
      return `M ${w - 22} ${i} Q ${w - 12} ${i} ${w - 12} ${0.16 * h} L ${w - 12} ${0.42 * h} Q ${w - 12} ${0.5 * h} ${w - 4} ${0.5 * h} Q ${w - 12} ${0.5 * h} ${w - 12} ${0.58 * h} L ${w - 12} ${0.84 * h} Q ${w - 12} ${h - i} ${w - 22} ${h - i}`;
    default:
      return "";
  }
}

/** COMP-022: CSS padding for the node's text. */
export function textPadding(kind: ShapeKind, w: number, h: number): string {
  switch (kind) {
    case "triangle":
      return `${0.32 * h}px ${0.15 * w}px 10px`;
    case "diamond":
      return `${0.2 * h}px ${0.2 * w}px`;
    case "hexagon":
      return `8px ${Math.min(0.22 * w, 44)}px`;
    case "speech":
      return `8px 12px ${Math.min(18, 0.22 * h) + 6}px`;
    case "arrow":
      return `8px ${Math.min(0.38 * w, 56) + 4}px 8px 10px`;
    case "brace":
      return "8px 10px 8px 34px";
    case "braceR":
      return "8px 34px 8px 10px";
    case "oval":
      return `10px ${0.16 * w}px`;
    case "para":
      return `8px ${Math.min(0.2 * w, 42)}px`;
    default:
      return "8px 12px";
  }
}

// ---- boxes ----

export function unionBox(boxes: readonly Rect[]): Rect | null {
  if (boxes.length === 0) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export const intersects = (a: Rect, b: Rect) => a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h;
export const contains = (r: Rect, p: Point) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
export const insideWholly = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
export const boxOf = (n: { x: number; y: number; w: number; h: number }): Rect => ({ x: n.x, y: n.y, w: n.w, h: n.h });

const GAP = 24;

/** EDIT-041's clearance: the first spot, row by row from the area's top left, at least GAP clear of every obstacle. */
export function freeSpot(area: Rect, w: number, h: number, taken: readonly Rect[]): { x: number; y: number } {
  const x0 = Math.round(area.x);
  const y0 = Math.round(area.y);
  const columns = Math.max(1, Math.floor((area.w + GAP) / (w + GAP)));
  const clear = (x: number, y: number) => taken.every((b) => x + w + GAP <= b.x || b.x + b.w + GAP <= x || y + h + GAP <= b.y || b.y + b.h + GAP <= y);
  for (let y = y0; y < y0 + 40000; y += 16) {
    for (let c = 0; c < columns; c++) {
      const x = x0 + c * (w + GAP);
      if (clear(x, y)) return { x, y };
    }
  }
  return { x: x0, y: y0 };
}

/** DOC-011: 140px row bands, then x. Stable for ties. */
export function readingOrder<T extends { readonly x: number; readonly y: number }>(nodes: readonly T[]): T[] {
  return nodes
    .map((n, i) => ({ n, i }))
    .sort((a, b) => Math.round(a.n.y / 140) - Math.round(b.n.y / 140) || a.n.x - b.n.x || a.i - b.i)
    .map((e) => e.n);
}

// ---- anchors and arrows ----

const NORMALS: { readonly [A in Anchor]: Point } = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 } };
export const ANCHORS: readonly Anchor[] = ["left", "right", "top", "bottom"];

/** ARROW-006. */
export function anchorPoint(b: Rect, a: Anchor): Point {
  switch (a) {
    case "left":
      return { x: b.x, y: b.y + b.h / 2 };
    case "right":
      return { x: b.x + b.w, y: b.y + b.h / 2 };
    case "top":
      return { x: b.x + b.w / 2, y: b.y };
    case "bottom":
      return { x: b.x + b.w / 2, y: b.y + b.h };
  }
}
export const normalOf = (a: Anchor) => NORMALS[a];

/** ARROW-003: the nearest anchor; ties left, right, top, bottom. */
export function nearestAnchor(b: Rect, p: Point): Anchor {
  let best: Anchor = "left";
  let bestD = Infinity;
  for (const a of ANCHORS) {
    const q = anchorPoint(b, a);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bestD - 1e-9) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
const len = (a: Point) => Math.hypot(a.x, a.y);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** ARROW-007: the unbent control distance. */
const controlK = (a: Point, b: Point) => clamp(0.4 * len(sub(b, a)), 30, 150);
const bezierAt = (p0: Point, c1: Point, c2: Point, p3: Point, t: number): Point => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
  };
};

export interface Bend {
  readonly u: number;
  readonly v: number;
}
/** ARROW-007: P = A + u(B − A) + v perp(B − A). */
export function bendPoint(a: Point, b: Point, bend: Bend): Point {
  const d = sub(b, a);
  return { x: a.x + bend.u * d.x - bend.v * d.y, y: a.y + bend.u * d.y + bend.v * d.x };
}
export function bendOf(a: Point, b: Point, p: Point): Bend {
  const d = sub(b, a);
  const l2 = Math.max(1e-9, d.x * d.x + d.y * d.y);
  const r = sub(p, a);
  return { u: (r.x * d.x + r.y * d.y) / l2, v: (-r.x * d.y + r.y * d.x) / l2 };
}

/** The curve's control points, bent or not (ARROW-007). */
export function curveControls(a: Point, na: Point, b: Point, nb: Point, bend: Bend | null): [Point, Point] {
  const k = controlK(a, b);
  let c1 = add(a, mul(na, k));
  let c2 = add(b, mul(nb, k));
  if (bend) {
    const m = bezierAt(a, c1, c2, b, 0.5);
    const d = mul(sub(bendPoint(a, b, bend), m), 4 / 3);
    c1 = add(c1, d);
    c2 = add(c2, d);
  }
  return [c1, c2];
}
export function unbentMid(a: Point, na: Point, b: Point, nb: Point): Point {
  const [c1, c2] = curveControls(a, na, b, nb, null);
  return bezierAt(a, c1, c2, b, 0.5);
}

export interface EdgeGeometry {
  readonly a: Point;
  readonly b: Point;
  readonly d: string;
  readonly heads: readonly string[];
  readonly mid: Point;
  readonly extent: Rect;
}

function head(tip: Point, dir: Point, t: number): string {
  const l = len(dir);
  const u = l < 1e-9 ? { x: 1, y: 0 } : mul(dir, 1 / l);
  const L = 9 + 2.2 * t;
  const W = 4.5 + 1.4 * t;
  const base = sub(tip, mul(u, L));
  const p = { x: -u.y, y: u.x };
  const l1 = add(base, mul(p, W));
  const r1 = sub(base, mul(p, W));
  return `M ${tip.x} ${tip.y} L ${l1.x} ${l1.y} L ${r1.x} ${r1.y} Z`;
}

/** ARROW-007 to ARROW-010: path, heads, midpoint and extent of an arrow between two boxes. */
export function edgeGeometry(
  e: Pick<Edge, "aAnchor" | "bAnchor" | "routing" | "bend" | "direction" | "headEnd" | "style">,
  boxA: Rect,
  boxB: Rect,
  ends?: { a?: Point; na?: Point | null; b?: Point; nb?: Point | null },
): EdgeGeometry {
  const a = ends?.a ?? anchorPoint(boxA, e.aAnchor);
  const b = ends?.b ?? anchorPoint(boxB, e.bAnchor);
  const na = ends?.na === undefined ? normalOf(e.aAnchor) : ends.na;
  const nb = ends?.nb === undefined ? normalOf(e.bAnchor) : ends.nb;
  const t = e.style.thickness;
  const headAtB = e.direction === "both" || (e.direction === "single" && e.headEnd === "b");
  const headAtA = e.direction === "both" || (e.direction === "single" && e.headEnd === "a");
  const pts: Point[] = [a, b];
  let d: string;
  let mid: Point;
  let dirA: Point;
  let dirB: Point;
  if (e.routing === "straight" || !na || !nb) {
    d = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
    mid = mul(add(a, b), 0.5);
    dirB = sub(b, a);
    dirA = sub(a, b);
    if (len(dirB) < 1) {
      dirB = nb ? mul(nb, -1) : { x: 1, y: 0 };
      dirA = na ? mul(na, -1) : { x: -1, y: 0 };
    }
  } else if (e.routing === "elbow") {
    const q1 = add(a, mul(na, 24));
    const q2 = add(b, mul(nb, 24));
    const hA = na.y === 0;
    const hB = nb.y === 0;
    let mids: Point[];
    if (hA && hB) {
      const x = (q1.x + q2.x) / 2;
      mids = [{ x, y: q1.y }, { x, y: q2.y }];
    } else if (!hA && !hB) {
      const y = (q1.y + q2.y) / 2;
      mids = [{ x: q1.x, y }, { x: q2.x, y }];
    } else if (hA) mids = [{ x: q2.x, y: q1.y }];
    else mids = [{ x: q1.x, y: q2.y }];
    const all = [a, q1, ...mids, q2, b];
    pts.push(...all);
    d = "M " + all.map((p) => `${p.x} ${p.y}`).join(" L ");
    // The middle segment: of the jog (two mids) or the corner's two legs around it.
    const segs = all.length;
    const m0 = all[Math.floor((segs - 1) / 2)];
    const m1 = all[Math.ceil((segs - 1) / 2)];
    mid = m0 === m1 ? m0 : mul(add(m0, m1), 0.5);
    dirA = mul(na, -1);
    dirB = mul(nb, -1);
  } else {
    const [c1, c2] = curveControls(a, na, b, nb, e.bend);
    d = `M ${a.x} ${a.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`;
    mid = bezierAt(a, c1, c2, b, 0.5);
    for (let i = 0; i <= 10; i++) pts.push(bezierAt(a, c1, c2, b, i / 10));
    dirB = sub(b, c2);
    dirA = sub(a, c1);
    if (len(dirB) < 1) dirB = mul(nb, -1);
    if (len(dirA) < 1) dirA = mul(na, -1);
  }
  const heads: string[] = [];
  if (headAtB) heads.push(head(b, dirB, t));
  if (headAtA) heads.push(head(a, dirA, t));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { a, b, d, heads, mid, extent: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/** ARROW-002: the creation preview from an anchor to a free point (or a landed anchor). */
export function previewPath(a: Point, na: Point, b: Point, nb: Point | null): string {
  const k = controlK(a, b);
  const c1 = add(a, mul(na, k));
  const c2 = nb ? add(b, mul(nb, k)) : b;
  return `M ${a.x} ${a.y} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${b.x} ${b.y}`;
}

/** The topmost node under p (padded), skipping `exclude`. Nodes are in stacking order, bottom first. */
export function topmostAt(nodes: readonly CanvasNode[], p: Point, pad: number, exclude?: (n: CanvasNode) => boolean): CanvasNode | null {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (exclude?.(n)) continue;
    if (p.x >= n.x - pad && p.x <= n.x + n.w + pad && p.y >= n.y - pad && p.y <= n.y + n.h + pad) return n;
  }
  return null;
}
