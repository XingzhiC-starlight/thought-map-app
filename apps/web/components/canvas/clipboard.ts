import type { Anchor, CanvasView, EdgeStyle, NodeId, NodeStyle, ShapeKind } from "@/lib/model";
import { nearestAnchor, readingOrder, type Point } from "./geometry";

// CLIP-001 to CLIP-027: what a copy writes and how a paste reads it. Pure; the controller mints ids.

export const CUSTOM_TYPE = "application/x-thought-map";

export interface ClipNode {
  readonly id: string;
  readonly type: "question" | "shape";
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly style: Partial<NodeStyle>;
}
export interface ClipEdge {
  readonly a: string;
  readonly b: string;
  readonly aAnchor?: Anchor;
  readonly bAnchor?: Anchor;
  readonly direction?: "none" | "single" | "both";
  readonly headEnd?: "a" | "b";
  readonly routing?: "straight" | "curved" | "elbow";
  readonly bend?: { readonly u: number; readonly v: number } | null;
  readonly style?: EdgeStyle;
}
export interface Payload {
  readonly kind: "thought-map";
  readonly nodes: readonly ClipNode[];
  readonly edges: readonly ClipEdge[];
}

/** CLIP-002 to CLIP-005. */
export function copyPayload(view: CanvasView, ids: readonly NodeId[]): { payload: Payload; plain: string; html: string } {
  const nodes = readingOrder(ids.flatMap((id) => view.nodes.get(id) ?? []));
  const chosen = new Set(nodes.map((n) => n.id));
  const payload: Payload = {
    kind: "thought-map",
    nodes: nodes.map((n) => ({ id: n.id, type: n.type, text: n.text, x: n.x, y: n.y, w: n.w, h: n.h, style: { ...n.style } })),
    edges: [...view.edges.values()]
      .filter((e) => chosen.has(e.a) && chosen.has(e.b))
      .map((e) => ({ a: e.a, b: e.b, aAnchor: e.aAnchor, bAnchor: e.bAnchor, direction: e.direction, headEnd: e.headEnd, routing: e.routing, bend: e.bend, style: e.style })),
  };
  const texts = nodes.map((n) => n.text.trim()).filter(Boolean);
  const json = JSON.stringify(payload);
  const html = `<div data-thought-map="${encodeURIComponent(json)}">${nodes.map((n) => `<p>${escapeHtml(n.text)}</p>`).join("")}</div>`;
  return { payload, plain: texts.join("\n"), html };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const SHAPES: readonly ShapeKind[] = ["square", "rounded", "circle", "triangle", "diamond", "hexagon", "speech", "arrow", "brace", "braceR", "oval", "para"];
const ANCHOR_SET: readonly Anchor[] = ["left", "right", "top", "bottom"];
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** CLIP-011. */
function validPayload(raw: unknown): Payload | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { kind?: unknown; nodes?: unknown; edges?: unknown };
  if (r.kind !== "thought-map" || !Array.isArray(r.nodes)) return null;
  const nodes: ClipNode[] = [];
  for (const n of r.nodes as Record<string, unknown>[]) {
    if (!n || typeof n.id !== "string" || (n.type !== "question" && n.type !== "shape")) continue;
    if (!num(n.x) || !num(n.y) || !num(n.w) || !num(n.h)) continue;
    const st = (n.style && typeof n.style === "object" ? n.style : {}) as Partial<NodeStyle>;
    nodes.push({
      id: n.id,
      type: n.type,
      text: typeof n.text === "string" ? n.text : "",
      x: n.x,
      y: n.y,
      w: Math.max(60, n.w),
      h: Math.max(36, n.h),
      style: { shape: "square", bold: false, align: "center", opacity: 100, ...st, ...(SHAPES.includes(st.shape as ShapeKind) ? {} : { shape: "square" }) },
    });
  }
  if (nodes.length === 0) return null;
  const ids = new Set(nodes.map((n) => n.id));
  const edges: ClipEdge[] = [];
  for (const e of Array.isArray(r.edges) ? (r.edges as Record<string, unknown>[]) : []) {
    if (!e || typeof e.a !== "string" || typeof e.b !== "string" || !ids.has(e.a) || !ids.has(e.b) || e.a === e.b) continue;
    const bend = e.bend && typeof e.bend === "object" && num((e.bend as { u?: unknown }).u) && num((e.bend as { v?: unknown }).v) ? (e.bend as { u: number; v: number }) : null;
    edges.push({
      a: e.a,
      b: e.b,
      aAnchor: ANCHOR_SET.includes(e.aAnchor as Anchor) ? (e.aAnchor as Anchor) : undefined,
      bAnchor: ANCHOR_SET.includes(e.bAnchor as Anchor) ? (e.bAnchor as Anchor) : undefined,
      direction: e.direction === "none" || e.direction === "single" || e.direction === "both" ? e.direction : undefined,
      headEnd: e.headEnd === "a" || e.headEnd === "b" ? e.headEnd : undefined,
      routing: e.routing === "straight" || e.routing === "curved" || e.routing === "elbow" ? e.routing : undefined,
      bend,
      style: e.style && typeof e.style === "object" ? (e.style as EdgeStyle) : undefined,
    });
  }
  return { kind: "thought-map", nodes, edges };
}

export type Pasted =
  | { readonly kind: "payload"; readonly payload: Payload }
  | { readonly kind: "miro"; readonly payload: Payload }
  | { readonly kind: "text"; readonly entries: readonly string[] };

/** CLIP-008: the first flavor that yields content wins. */
export function readPaste(data: { custom: string; html: string; plain: string }): Pasted | null {
  const tryJson = (s: string) => {
    try {
      return validPayload(JSON.parse(s));
    } catch {
      return null;
    }
  };
  if (data.custom) {
    const p = tryJson(data.custom);
    if (p) return { kind: "payload", payload: p };
  }
  if (data.html) {
    const m = /data-thought-map="([^"]*)"/.exec(data.html);
    if (m) {
      let p: Payload | null = null;
      try {
        p = tryJson(decodeURIComponent(m[1]));
      } catch {
        p = null;
      }
      if (p) return { kind: "payload", payload: p };
    }
    const miro = readMiro(data.html);
    if (miro) return { kind: "miro", payload: miro };
    const entries = htmlEntries(data.html);
    if (entries.length) return { kind: "text", entries: entries.slice(0, 100) };
  }
  const lines = data.plain
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.length ? { kind: "text", entries: lines.slice(0, 100) } : null;
}

/** CLIP-025. */
export function htmlEntries(html: string): string[] {
  const text = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<\/(p|div|li|td|tr|h[1-6]|blockquote)\s*>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, ""),
  );
  return text
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|nbsp|amp);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (k[0] === "#") {
      const code = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      try {
        return String.fromCodePoint(code);
      } catch {
        return "";
      }
    }
    return { lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", amp: "&" }[k] ?? "";
  });
}

// ---- Miro (CLIP-016 to CLIP-023) ----

function miroRun(html: string): string | null {
  if (html.length > 4 * 1024 * 1024) return null;
  for (const src of [html, decodeEntities(html)]) {
    const i = src.indexOf("(miro-data-v1)");
    if (i < 0) continue;
    const rest = src.slice(i + "(miro-data-v1)".length);
    const m = /^[\sA-Za-z0-9+/=]*/.exec(rest);
    const run = (m?.[0] ?? "").replace(/\s+/g, "");
    if (run.length >= 8) return run;
  }
  return null;
}

function decodeMiro(run: string): { objects: unknown[] } | null {
  let bytes: Uint8Array;
  try {
    const bin = atob(run);
    bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length === 0) return null;
  const first = (0x7b - bytes[0] + 256) % 256;
  const shifts = [first, ...Array.from({ length: 256 }, (_, k) => k).filter((k) => k !== first)];
  const printable = (b: number) => (b >= 32 && b < 127) || b === 9 || b === 10 || b === 13;
  for (const k of shifts) {
    if (k !== first && !bytes.subarray(0, 32).every((b) => printable((b + k) % 256))) continue;
    const out = bytes.map((b) => (b + k) % 256);
    try {
      const json = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(out)) as { isProtected?: boolean; data?: { objects?: unknown[] } };
      if (json && Array.isArray(json.data?.objects)) return json.isProtected ? null : { objects: json.data.objects };
    } catch {
      /* the next shift */
    }
  }
  return null;
}

type MiroWidget = { type: string; json: Record<string, unknown> };
function widgetOf(o: unknown): MiroWidget | null {
  if (!o || typeof o !== "object") return null;
  const w = (o as { widgetData?: unknown }).widgetData ?? o;
  if (!w || typeof w !== "object") return null;
  const type = (w as { type?: unknown }).type;
  const json = (w as { json?: unknown }).json ?? w;
  if (typeof type !== "string" || !json || typeof json !== "object") return null;
  return { type, json: json as Record<string, unknown> };
}
const pick = (o: unknown, ...path: string[]): unknown => path.reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), o);
const scaleOf = (j: Record<string, unknown>) => {
  const s = pick(j, "scale", "scale") ?? pick(j, "scale") ?? pick(j, "relativeScale");
  return num(s) ? s : 1;
};
const sizeOf = (j: Record<string, unknown>) => ({ w: pick(j, "size", "width") ?? pick(j, "width"), h: pick(j, "size", "height") ?? pick(j, "height") });

const ARRIVAL: NodeStyle = { shape: "square", fill: "none", textColor: "#2D2D2D", borderColor: "#2D2D2D", borderStyle: "solid", textSize: 14, bold: false, align: "center", opacity: 100 };
export const arrivalStyle = (): NodeStyle => ({ ...ARRIVAL });
const MIRO_SHAPES: Record<number, ShapeKind> = { 3: "square", 4: "circle", 8: "diamond", 10: "para", 24: "braceR" };

function readMiro(html: string): Payload | null {
  const run = miroRun(html);
  if (!run) return null;
  const env = decodeMiro(run);
  if (!env) return null;
  const widgets = env.objects.map(widgetOf);
  const centers = new Map<number, { c: Point; scale: number; w: number; h: number } | null>();
  const resolve = (i: number, depth: number): { c: Point; scale: number; w: number; h: number } | null => {
    if (centers.has(i)) return centers.get(i)!;
    if (depth > 16) return null;
    const wd = widgets[i];
    if (!wd) return null;
    const j = wd.json;
    const scale = scaleOf(j);
    const { w, h } = sizeOf(j);
    const ww = num(w) ? w : 0;
    const hh = num(h) ? h : 0;
    const abs = pick(j, "position", "offsetPx") ?? pick(j, "offsetPx");
    const rel = pick(j, "position", "parentOffsetPx") ?? pick(j, "parentOffsetPx");
    const parent = pick(j, "parentIndex") ?? pick(j, "position", "parentIndex");
    let c: Point | null = null;
    if (rel && num(parent) && num(pick(rel, "x")) && num(pick(rel, "y"))) {
      centers.set(i, null); // cycle guard
      const p = resolve(parent, depth + 1);
      if (p) c = { x: p.c.x + (pick(rel, "x") as number) * p.scale - (p.w * p.scale) / 2, y: p.c.y + (pick(rel, "y") as number) * p.scale - (p.h * p.scale) / 2 };
    } else if (abs && num(pick(abs, "x")) && num(pick(abs, "y"))) c = { x: pick(abs, "x") as number, y: pick(abs, "y") as number };
    const r = c ? { c, scale, w: ww, h: hh } : null;
    centers.set(i, r);
    return r;
  };
  const nodes: (ClipNode & { index: number })[] = [];
  widgets.forEach((wd, i) => {
    if (!wd || nodes.length >= 100) return;
    if (wd.type !== "shape" && wd.type !== "sticker" && wd.type !== "text") return;
    const at = resolve(i, 0);
    if (!at) return;
    const j = wd.json;
    const text = htmlEntries(String(pick(j, "content") ?? pick(j, "text") ?? "")).join("\n");
    const scale = at.scale;
    let w: number;
    let h: number;
    if (wd.type === "sticker") {
      w = 199 * scale;
      h = 228 * scale;
    } else {
      w = (at.w || 210) * scale;
      h = at.h ? at.h * scale : wd.type === "text" ? (22 * Math.max(1, text.split("\n").length) + 14) * scale : 88 * scale;
    }
    w = Math.max(60, Math.round(w));
    h = Math.max(36, Math.round(h));
    const code = pick(j, "shape") ?? pick(j, "style", "sh");
    const shape = wd.type === "shape" && num(Number(code)) ? (MIRO_SHAPES[Number(code)] ?? "square") : "square";
    nodes.push({ index: i, id: `m${i}`, type: "shape", text, x: Math.round(at.c.x - w / 2), y: Math.round(at.c.y - h / 2), w, h, style: { ...ARRIVAL, shape } });
  });
  if (nodes.length === 0) return null;
  const byIndex = new Map(nodes.map((n) => [n.index, n]));
  const edges: ClipEdge[] = [];
  const seen = new Set<string>();
  widgets.forEach((wd) => {
    if (!wd || wd.type !== "line") return;
    const j = wd.json;
    const ends = ["start", "end"].map((k) => {
      const e = pick(j, k) ?? pick(j, `${k}Widget`);
      const idx = pick(e, "widgetIndex") ?? pick(e, "index");
      const pt = pick(e, "positionNormalized") ?? pick(e, "position");
      const snapped = pt && num(pick(pt, "x")) && num(pick(pt, "y")) && pick(e, "positionType") !== 1;
      return { node: num(idx) ? byIndex.get(idx) : undefined, pt: snapped ? { x: pick(pt, "x") as number, y: pick(pt, "y") as number } : null };
    });
    const [A, B] = ends;
    if (!A.node || !B.node || A.node === B.node) return;
    const side = (n: ClipNode, p: { x: number; y: number }): Anchor => {
      const d: [Anchor, number][] = [
        ["left", p.x],
        ["right", 1 - p.x],
        ["top", p.y],
        ["bottom", 1 - p.y],
      ];
      return d.reduce((m, x) => (x[1] < m[1] ? x : m))[0];
    };
    const boxA = A.node;
    const boxB = B.node;
    const pointOf = (n: ClipNode, a: Anchor): Point =>
      a === "left" ? { x: n.x, y: n.y + n.h / 2 } : a === "right" ? { x: n.x + n.w, y: n.y + n.h / 2 } : a === "top" ? { x: n.x + n.w / 2, y: n.y } : { x: n.x + n.w / 2, y: n.y + n.h };
    const mid = (n: ClipNode): Point => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
    let aAnchor: Anchor | null = A.pt ? side(boxA, A.pt) : null;
    let bAnchor: Anchor | null = B.pt ? side(boxB, B.pt) : null;
    if (!aAnchor) aAnchor = nearestAnchor(boxA, bAnchor ? pointOf(boxB, bAnchor) : mid(boxB));
    if (!bAnchor) bAnchor = nearestAnchor(boxB, pointOf(boxA, aAnchor));
    const key = [`${boxA.id}:${aAnchor}`, `${boxB.id}:${bAnchor}`].sort().join("|");
    if (seen.has(key)) return;
    seen.add(key);
    const st = (pick(j, "style") ?? {}) as Record<string, unknown>;
    const hasA = Number(st.a_start ?? 0) !== 0;
    const hasB = Number(st.a_end ?? 0) !== 0;
    const lt = Number(st.lt ?? 2);
    edges.push({
      a: boxA.id,
      b: boxB.id,
      aAnchor,
      bAnchor,
      direction: hasA && hasB ? "both" : hasA || hasB ? "single" : "none",
      headEnd: hasA && !hasB ? "a" : "b",
      routing: lt === 0 ? "straight" : lt === 1 ? "elbow" : "curved",
      bend: null,
    });
  });
  return { kind: "thought-map", nodes: nodes.map((n) => omitIndex(n)), edges };
}

/** CLIP-026: the entries' grid, centered on the paste point. */
export function textGrid(entries: readonly string[], at: Point): { x: number; y: number; text: string }[] {
  const n = entries.length;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const W = cols * 210 + (cols - 1) * 24;
  const H = rows * 88 + (rows - 1) * 24;
  return entries.map((text, i) => ({
    text,
    x: Math.round(at.x - W / 2 + (i % cols) * 234),
    y: Math.round(at.y - H / 2 + Math.floor(i / cols) * 112),
  }));
}

/** CLIP-010: the batch's box, for centering. */
export function batchBox(nodes: readonly ClipNode[]) {
  const x0 = Math.min(...nodes.map((n) => n.x));
  const y0 = Math.min(...nodes.map((n) => n.y));
  const x1 = Math.max(...nodes.map((n) => n.x + n.w));
  const y1 = Math.max(...nodes.map((n) => n.y + n.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}


function omitIndex<T extends { index: unknown }>(n: T): Omit<T, "index"> {
  const copy: Partial<T> = { ...n };
  delete copy.index;
  return copy as Omit<T, "index">;
}
