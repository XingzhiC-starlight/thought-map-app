import type { Rect } from "@/lib/model";
import { MIN_H, MIN_W } from "./geometry";

// SNAP-005 to SNAP-012: move and resize snapping, and the marks they draw. Pure.

/** A guide in canvas units. Lines are dashed; ticks are solid runs with end caps (and a center cap). */
export type Guide =
  | { readonly kind: "line"; readonly axis: "x" | "y"; readonly at: number; readonly from: number; readonly to: number }
  | { readonly kind: "tick"; readonly axis: "x" | "y"; readonly at: number; readonly from: number; readonly to: number; readonly mid?: boolean; readonly offset?: number };

type Axis = "x" | "y";
const lo = (r: Rect, a: Axis) => (a === "x" ? r.x : r.y);
const size = (r: Rect, a: Axis) => (a === "x" ? r.w : r.h);
const hi = (r: Rect, a: Axis) => lo(r, a) + size(r, a);
const other = (a: Axis): Axis => (a === "x" ? "y" : "x");
const values = (r: Rect, a: Axis) => [lo(r, a), lo(r, a) + size(r, a) / 2, hi(r, a)];
const overlaps = (p: Rect, q: Rect, a: Axis) => lo(p, a) < hi(q, a) && lo(q, a) < hi(p, a);
const EPS = 0.5;

interface AxisSnap {
  correction: number;
}

function alignment(box: Rect, cands: readonly Rect[], a: Axis, tol: number): number | null {
  let best: number | null = null;
  for (const mv of values(box, a)) {
    for (const c of cands) {
      for (const cv of values(c, a)) {
        const d = cv - mv;
        if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best))) best = d;
      }
    }
  }
  return best;
}

function band(box: Rect, cands: readonly Rect[], a: Axis) {
  return cands.filter((c) => overlaps(c, box, other(a)));
}
function neighbours(box: Rect, b: readonly Rect[], a: Axis): { L: Rect | null; R: Rect | null } {
  let L: Rect | null = null;
  let R: Rect | null = null;
  for (const c of b) {
    if (hi(c, a) <= lo(box, a) && (!L || hi(c, a) > hi(L, a))) L = c;
    if (lo(c, a) >= hi(box, a) && (!R || lo(c, a) < lo(R, a))) R = c;
  }
  return { L, R };
}
/** SNAP-006: gaps between adjacent band pairs. */
function referenceGaps(b: readonly Rect[], a: Axis): { p: Rect; q: Rect; gap: number }[] {
  const out: { p: Rect; q: Rect; gap: number }[] = [];
  const o = other(a);
  for (const p of b) {
    for (const q of b) {
      if (p === q || hi(p, a) > lo(q, a) || !overlaps(p, q, o)) continue;
      const between = b.some((r) => r !== p && r !== q && lo(r, a) >= hi(p, a) && hi(r, a) <= lo(q, a) && overlaps(r, p, o) && overlaps(r, q, o));
      if (!between) out.push({ p, q, gap: lo(q, a) - hi(p, a) });
    }
  }
  return out;
}
function gapSnap(box: Rect, cands: readonly Rect[], a: Axis, tol: number): number | null {
  const b = band(box, cands, a);
  const { L, R } = neighbours(box, b, a);
  const refs = referenceGaps(b, a);
  const options: number[] = [];
  if (L && R && lo(R, a) - hi(L, a) >= size(box, a)) options.push(hi(L, a) + (lo(R, a) - hi(L, a) - size(box, a)) / 2 - lo(box, a));
  for (const { gap } of refs) {
    if (L) options.push(hi(L, a) + gap - lo(box, a));
    if (R) options.push(lo(R, a) - gap - size(box, a) - lo(box, a));
  }
  let best: number | null = null;
  for (const d of options) if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best))) best = d;
  return best;
}

function snapAxis(box: Rect, cands: readonly Rect[], a: Axis, tol: number): AxisSnap | null {
  const al = alignment(box, cands, a, tol);
  const gp = gapSnap(box, cands, a, tol);
  if (al === null && gp === null) return null;
  if (gp === null || (al !== null && Math.abs(al) <= Math.abs(gp))) return { correction: al! };
  return { correction: gp };
}

function guidesFor(box: Rect, cands: readonly Rect[], a: Axis): Guide[] {
  const out: Guide[] = [];
  const o = other(a);
  // SNAP-008: alignment lines.
  const seen = new Set<number>();
  for (const mv of values(box, a)) {
    const key = Math.round(mv * 2) / 2;
    if (seen.has(key)) continue;
    const hits = cands.filter((c) => values(c, a).some((cv) => Math.abs(cv - mv) < EPS));
    if (hits.length === 0) continue;
    seen.add(key);
    let from = lo(box, o);
    let to = hi(box, o);
    for (const c of hits) {
      from = Math.min(from, lo(c, o));
      to = Math.max(to, hi(c, o));
    }
    out.push({ kind: "line", axis: a, at: mv, from, to });
  }
  // SNAP-009: equal-spacing ticks.
  const b = band(box, cands, a);
  const { L, R } = neighbours(box, b, a);
  const refs = referenceGaps(b, a);
  const gL = L ? lo(box, a) - hi(L, a) : null;
  const gR = R ? lo(R, a) - hi(box, a) : null;
  const centered = gL !== null && gR !== null && gL > 0 && Math.abs(gL - gR) < EPS;
  const tick = (p: Rect, q: Rect): Guide => {
    const ov0 = Math.max(lo(p, o), lo(q, o));
    const ov1 = Math.min(hi(p, o), hi(q, o));
    return { kind: "tick", axis: a, from: hi(p, a), to: lo(q, a), at: (ov0 + ov1) / 2 };
  };
  const own: { p: Rect; q: Rect; gap: number }[] = [];
  if (L && gL !== null && gL > 0) own.push({ p: L, q: box, gap: gL });
  if (R && gR !== null && gR > 0) own.push({ p: box, q: R, gap: gR });
  for (const g of own) {
    const matching = refs.filter((r) => Math.abs(r.gap - g.gap) < EPS);
    if (matching.length === 0 && !centered) continue;
    out.push(tick(g.p, g.q));
    for (const r of matching) out.push(tick(r.p, r.q));
  }
  return out;
}

/** SNAP-004: candidates inside the viewport expanded by the tolerance. */
export function candidatesIn(boxes: readonly Rect[], viewport: Rect, tol: number): Rect[] {
  const v = { x: viewport.x - tol, y: viewport.y - tol, w: viewport.w + 2 * tol, h: viewport.h + 2 * tol };
  return boxes.filter((b) => b.x <= v.x + v.w && v.x <= b.x + b.w && b.y <= v.y + v.h && v.y <= b.y + b.h);
}

/** SNAP-005 to SNAP-009: the corrected delta and the marks at the landed position. */
export function snapMove(box: Rect, cands: readonly Rect[], tol: number): { dx: number; dy: number; guides: Guide[] } {
  const sx = snapAxis(box, cands, "x", tol);
  const sy = snapAxis(box, cands, "y", tol);
  const dx = sx?.correction ?? 0;
  const dy = sy?.correction ?? 0;
  const landed = { ...box, x: box.x + dx, y: box.y + dy };
  const guides = [...(sx ? guidesFor(landed, cands, "x") : []), ...(sy ? guidesFor(landed, cands, "y") : [])];
  return { dx, dy, guides };
}

/** SNAP-010 to SNAP-012: dimension matching for one changing size. */
export function snapSize(value: number, cands: readonly Rect[], a: Axis, tol: number): { value: number; matched: boolean } {
  const min = a === "x" ? MIN_W : MIN_H;
  let best: { value: number; d: number; full: boolean } | null = null;
  for (const c of cands) {
    for (const [target, full] of [[size(c, a), true], [size(c, a) / 2, false]] as const) {
      if (target < min) continue;
      const d = Math.abs(target - value);
      if (d > tol) continue;
      if (!best || d < best.d || (d === best.d && full && !best.full)) best = { value: target, d, full };
    }
  }
  return best ? { value: best.value, matched: true } : { value, matched: false };
}
export function sizeGuides(box: Rect, cands: readonly Rect[], a: Axis, zoom: number): Guide[] {
  const out: Guide[] = [];
  const off = 6 / zoom;
  const run = (r: Rect, mid: boolean): Guide =>
    a === "x" ? { kind: "tick", axis: "x", from: r.x, to: r.x + r.w, at: r.y - off, mid } : { kind: "tick", axis: "y", from: r.y, to: r.y + r.h, at: r.x - off, mid };
  const v = size(box, a);
  let any = false;
  for (const c of cands) {
    const s = size(c, a);
    const half = Math.abs(s / 2 - v) < EPS;
    if (Math.abs(s - v) < EPS || half) {
      out.push(run(c, !(Math.abs(s - v) < EPS) && half));
      any = true;
    }
  }
  if (any) out.push(run(box, false));
  return out;
}
