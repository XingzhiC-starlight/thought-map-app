import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { PALETTE, type CanvasNode, type Edge, type NodeStyle, type Rect } from "@/lib/model";
import { useCanvasView } from "@/lib/store";
import { COLOR_NAMES, SLASH, ShapeGlyph, useOutside } from "./Chrome";
import { useCtl, type Controller } from "./controller";
import { SHAPE_NAMES, SHAPE_ORDER, boxOf, edgeGeometry, unionBox } from "./geometry";
import { NoteCard } from "./NoteView";
import { docOf, members } from "./ops";
import { paint, type PaintRole } from "@/lib/paint";
import { useShell, type ShellState } from "./shell";

// SEL-019 to SEL-037, ARROW-011 to ARROW-020, FRAME-024, SPLIT-015 to SPLIT-018.

const all = (s: ShellState) => s;
const BAR_H = 38;

const QUESTION_FILLS = PALETTE;
const SHAPE_FILLS = ["#F7D774", "#FCE7DA", "#EBE3F0", "#DDEFE7", "#FFFFFF", "#F6F1E7", "#F4845F", "#7BC8B2", "#B8A9C9", "#3F3020", "none"];
const BORDERS = ["none", "#2D2D2D", "#D6C8AE", "#9A7B4F", "#F4845F", "#7BC8B2"];
const TEXT_COLORS = ["#2D2D2D", "#8A8A8A", "#7B5E3B", "#FFFFFF", "#F4845F"];
const ARROW_COLORS = ["#9A7B4F", "#3F3020", "#F4845F", "#7BC8B2", "#8A8A8A"];
const SIZES: [string, NodeStyle["textSize"]][] = [["S", 12], ["M", 14], ["L", 18], ["XL", 24]];
const STOPS = [10, 25, 50, 75, 100];
const two = (n: number) => String(n).padStart(2, "0");
const swatchTitle = (c: string) => (c === "none" ? "None" : (COLOR_NAMES[c] ?? c));

function Glyph({ d, w = 1.6 }: { d: string; w?: number }) {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
const ALIGN_GLYPH = { left: "M3 4.5 H15 M3 9 H10 M3 13.5 H13", center: "M3 4.5 H15 M5.5 9 H12.5 M4 13.5 H14", right: "M3 4.5 H15 M8 9 H15 M5 13.5 H15" };
const ROUTE_GLYPH = { straight: "M3.5 14.5 L14.5 3.5", elbow: "M3.5 14.5 V9 H14.5 V3.5", curved: "M3 13.5 C7 4 11 14 15 4.5" };

export function Toolbar() {
  const ctl = useCtl();
  const s = useShell(all);
  const view = useCanvasView((v) => v);
  const bar = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);
  useLayoutEffect(() => {
    if (bar.current) setWidth(bar.current.offsetWidth);
  });
  const g = s.gesture;
  if ((g && g.kind !== "pan") || s.editing || s.dialog) return null;
  const nodes = s.nodes.flatMap((id) => view.nodes.get(id) ?? []);
  const edges = s.edges.flatMap((id) => view.edges.get(id) ?? []);
  let extent: Rect | null = null;
  let cx = 0;
  if (nodes.length) {
    extent = unionBox(nodes.map(boxOf));
    cx = extent!.x + extent!.w / 2;
  } else if (edges.length) {
    const geos = edges.flatMap((e) => {
      const a = view.nodes.get(e.a);
      const b = view.nodes.get(e.b);
      return a && b ? [edgeGeometry(e, boxOf(a), boxOf(b))] : [];
    });
    extent = unionBox(geos.map((x) => x.extent));
    const xs = geos.flatMap((x) => [x.a.x, x.b.x]);
    cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  } else if (s.frame && s.frame !== s.doc) {
    const d = view.docs.get(s.frame);
    if (d) {
      const tab = 22 / s.zoom;
      extent = { x: d.frame.x, y: d.frame.y - tab, w: d.frame.w, h: d.frame.h + tab };
      cx = extent.x + extent.w / 2;
    }
  }
  if (!extent) return null;
  const top = extent.y * s.zoom + s.pan.y;
  const bottom = (extent.y + extent.h) * s.zoom + s.pan.y;
  const vw = s.viewport.w;
  const vh = s.viewport.h;
  // SEL-020.
  let barTop = top - 48 - BAR_H;
  if (barTop < 8) barTop = Math.min(bottom + 48, vh - 46);
  let left = cx * s.zoom + s.pan.x;
  if (width + 16 > vw) left = vw / 2;
  else left = Math.min(vw - 8 - width / 2, Math.max(8 + width / 2, left));
  const flip = barTop + BAR_H + 230 > vh;
  return (
    <div className="toolbar" style={{ left, top: barTop }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="toolbar-strip" ref={bar}>
        {nodes.length > 0 ? <NodeBar ctl={ctl} s={s} nodes={nodes} flip={flip} /> : edges.length > 0 ? <ArrowBar ctl={ctl} s={s} edges={edges} flip={flip} /> : <FrameBar ctl={ctl} s={s} />}
      </div>
    </div>
  );
}

function Popover({ id, s, title, flip, children, width }: { id: string; s: ShellState; title?: string; flip: boolean; children: ReactNode; width?: number }) {
  const ctl = useCtl();
  const ref = useRef<HTMLDivElement>(null);
  useOutside(ref, () => ctl.shell.get().popover === id && ctl.shell.set({ popover: null }), s.popover === id);
  if (s.popover !== id) return null;
  return (
    <div className={flip ? "popover flip" : "popover"} ref={ref} style={width ? { width } : undefined} onMouseDown={(e) => e.stopPropagation()}>
      {title && <div className="popover-title">{title}</div>}
      {children}
    </div>
  );
}
function toggle(ctl: Controller, id: string) {
  ctl.shell.set({ popover: ctl.shell.get().popover === id ? null : id });
}
function Trigger({ ctl, s, id, title, children, className = "tool-button" }: { ctl: Controller; s: ShellState; id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <button className={s.popover === id ? `${className} open` : className} title={title} onMouseDown={(e) => e.stopPropagation()} onClick={() => toggle(ctl, id)}>
      {children}
    </button>
  );
}
function Swatches({ colors, role, current, cols, pick }: { colors: readonly string[]; role: PaintRole; current: string | null; cols: number; pick: (c: string) => void }) {
  return (
    <div className="swatch-grid" style={{ gridTemplateColumns: `repeat(${cols}, 22px)` }}>
      {colors.map((c) => (
        <button key={c} className={current === c ? "swatch active" : "swatch"} style={{ background: c === "none" ? SLASH : paint(c, role) }} title={swatchTitle(c)} onClick={() => pick(c)} />
      ))}
    </div>
  );
}
const Divider = () => <div className="toolbar-divider" />;

function NodeBar({ ctl, s, nodes, flip }: { ctl: Controller; s: ShellState; nodes: CanvasNode[]; flip: boolean }) {
  const view = useCanvasView((v) => v);
  const ref = nodes[0];
  const questions = nodes.filter((n) => n.type === "question");
  const shapes = nodes.filter((n) => n.type === "shape");
  const pureShapes = questions.length === 0;
  const st = ref.style;
  const doc = s.doc && view.docs.has(s.doc) ? s.doc : null;
  // SPLIT-015: the document chip.
  let docChip: ReactNode = null;
  if (doc && questions.length > 0) {
    const outside = questions.filter((q) => docOf(view, q.id) !== doc);
    if (outside.length > 0)
      docChip = (
        <button className="chip outline" title="Add to the open document as new sections" onClick={() => ctl.addToDoc(nodes.map((n) => n.id))}>
          {outside.length === 1 ? "Add to document" : `Add ${outside.length} to document`}
        </button>
      );
    else if (questions.length === 1 && nodes.length === 1) {
      const ordinal = members(view, doc).indexOf(questions[0].id) + 1;
      docChip = (
        <span className="popover-anchor">
          <Trigger ctl={ctl} s={s} id="section" title="In the open document — jump to it or remove it" className="chip trigger">
            Section {two(ordinal)} ▾
          </Trigger>
          <Popover id="section" s={s} title={`In this document · Section ${two(ordinal)}`} flip={flip} width={236}>
            <button
              className="popover-action"
              onClick={() => {
                ctl.shell.set({ popover: null });
                if (ctl.shell.get().layout === "map") ctl.setLayout("split");
                ctl.revealNodes(doc, [questions[0].id]);
              }}
            >
              Jump to section {two(ordinal)}
            </button>
            <button
              className="popover-action"
              style={{ marginTop: 6 }}
              onClick={() => {
                ctl.shell.set({ popover: null });
                ctl.removeFromDoc(questions[0].id);
              }}
            >
              Remove from this document
            </button>
          </Popover>
        </span>
      );
    }
  }
  return (
    <>
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="fill" title={pureShapes ? "Fill color" : "Question fill — palette only"}>
          <span className="fill-swatch" style={{ background: st.fill === "none" ? SLASH : paint(st.fill, "fill") }} />
        </Trigger>
        <Popover id="fill" s={s} flip={flip} title={pureShapes ? "Fill" : "Question fill · the four palette colors"}>
          {pureShapes ? (
            <>
              <Swatches colors={SHAPE_FILLS} role="fill" current={st.fill} cols={6} pick={(c) => ctl.applyStyle({ fill: c })} />
              <OpacitySlider ctl={ctl} value={s.opacityPreview ?? st.opacity} />
            </>
          ) : (
            <Swatches colors={QUESTION_FILLS} role="fill" current={st.fill} cols={4} pick={(c) => ctl.applyStyle({ fill: c })} />
          )}
        </Popover>
      </span>
      {pureShapes && (
        <span className="popover-anchor">
          <Trigger ctl={ctl} s={s} id="border" title="Border">
            <span
              className="border-preview"
              style={{ border: st.borderColor === "none" || st.borderStyle === "none" ? "1.5px dashed var(--line-strong)" : `2px ${st.borderStyle} ${paint(st.borderColor, "stroke")}` }}
            />
          </Trigger>
          <Popover id="border" s={s} flip={flip} title="Border">
            <Swatches
              colors={BORDERS}
              role="stroke"
              current={st.borderColor}
              cols={6}
              pick={(c) => ctl.applyStyle(c === "none" ? { borderColor: "none" } : { borderColor: c, borderStyle: st.borderStyle === "none" ? "solid" : st.borderStyle })}
            />
            <div className="chips-row">
              {(["solid", "dashed", "none"] as const).map((b) => (
                <button key={b} className={st.borderStyle === b ? "pchip active" : "pchip"} onClick={() => ctl.applyStyle({ borderStyle: b })}>
                  {b[0].toUpperCase() + b.slice(1)}
                </button>
              ))}
            </div>
          </Popover>
        </span>
      )}
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="text" title="Text color & size">
          <span className="text-glyph" style={{ color: st.textColor === "#FFFFFF" ? "var(--text-3)" : paint(st.textColor, "text") }}>
            A
          </span>
        </Trigger>
        <Popover id="text" s={s} flip={flip} title="Text">
          <Swatches colors={TEXT_COLORS} role="text" current={st.textColor} cols={5} pick={(c) => ctl.applyStyle({ textColor: c })} />
          <div className="chips-row">
            {SIZES.map(([label, size]) => (
              <button key={label} className={st.textSize === size ? "pchip active" : "pchip"} onClick={() => ctl.applyStyle({ textSize: size })}>
                {label}
              </button>
            ))}
          </div>
        </Popover>
      </span>
      <button className={st.bold ? "tool-button active" : "tool-button"} title="Bold — the whole node" onClick={() => ctl.applyStyle({ bold: !st.bold })}>
        <span className="bold-glyph">B</span>
      </button>
      <button
        className="tool-button"
        title={`Align text: ${st.align} — click to cycle`}
        onClick={() => ctl.applyStyle({ align: st.align === "left" ? "center" : st.align === "center" ? "right" : "left" })}
      >
        <Glyph d={ALIGN_GLYPH[st.align]} />
      </button>
      {pureShapes && (
        <span className="popover-anchor">
          <Trigger ctl={ctl} s={s} id="shape" title="Shape">
            <ShapeGlyph kind={st.shape} size={16} width={1.6} />
          </Trigger>
          <Popover id="shape" s={s} flip={flip} title="Shape">
            <div className="shape-grid">
              {SHAPE_ORDER.map((k) => (
                <button key={k} className={st.shape === k ? "shape-cell active" : "shape-cell"} title={SHAPE_NAMES[k]} onClick={() => ctl.applyStyle({ shape: k })}>
                  <ShapeGlyph kind={k} />
                </button>
              ))}
            </div>
          </Popover>
        </span>
      )}
      <Divider />
      <button className="tool-button" title="Bring to front — ⇧⌘]" onClick={() => ctl.restack("front")}>
        <Glyph d="M7 3 H15 V11 H7 Z M7 7 H3 V15 H11 V11" />
      </button>
      <button className="tool-button" title="Send to back — ⇧⌘[" onClick={() => ctl.restack("back")}>
        <Glyph d="M3 7 H11 V15 H3 Z M7 7 V3 H15 V11 H11" />
      </button>
      <Divider />
      <button className={nodes.length === 1 ? "chip ghost" : "chip ghost disabled"} title={nodes.length === 1 ? "Copy this node’s style" : "Copy style — select one node"} onClick={() => ctl.copyStyle()}>
        Copy style
      </button>
      <button className={s.styleClip ? "chip ghost" : "chip ghost disabled"} title="Paste the copied style" onClick={() => ctl.pasteStyle()}>
        Paste
      </button>
      <Divider />
      {questions.length > 0 && shapes.length === 0 && (
        <button className="chip outline" title="Convert to shape — keeps its look, loses the badge, stops compiling" onClick={() => ctl.requestToShapes()}>
          {questions.length === 1 ? "→ Shape" : `→ ${questions.length} shapes`}
        </button>
      )}
      {shapes.length > 0 && questions.length === 0 && (
        <button className="chip outline" title="Convert to question — snaps to the working color, badge on, compiles" onClick={() => ctl.toQuestions()}>
          {shapes.length === 1 ? "→ Question" : `→ ${shapes.length} questions`}
        </button>
      )}
      {shapes.length > 0 && questions.length > 0 && (
        <span className="popover-anchor">
          <Trigger ctl={ctl} s={s} id="convert" title="Convert — mixed selection" className="chip trigger">
            Convert ▾
          </Trigger>
          <Popover id="convert" s={s} flip={flip} title="Convert · applies to the matching nodes">
            <div className="chips-row">
              <button
                className="pchip"
                onClick={() => {
                  ctl.shell.set({ popover: null });
                  ctl.toQuestions(shapes.map((n) => n.id));
                }}
              >
                Shapes → questions ({shapes.length})
              </button>
              <button
                className="pchip"
                onClick={() => {
                  ctl.shell.set({ popover: null });
                  ctl.requestToShapes(questions.map((n) => n.id));
                }}
              >
                Questions → shapes ({questions.length})
              </button>
            </div>
          </Popover>
        </span>
      )}
      <Divider />
      {/* NEW-76: one question, in no document yet, shows its note. */}
      {nodes.length === 1 && questions.length === 1 && !view.sectionOf(questions[0].id) && (
        <span className="popover-anchor note-anchor">
          <Trigger ctl={ctl} s={s} id="note" title="Read this question’s note" className="chip trigger">
            Note ▾
          </Trigger>
          <Popover id="note" s={s} title="Note" flip={flip} width={340}>
            <NoteCard view={view} question={questions[0]} />
          </Popover>
        </span>
      )}
      {questions.length > 0 && (
        <button className="chip primary" title="Compile the selected questions into a document" onClick={() => ctl.compile()}>
          {questions.length === 1 ? "Compile 1 question" : `Compile ${questions.length} questions`}
        </button>
      )}
      {docChip}
      <button className="chip outline" title="Add the selected nodes as the next slide" onClick={() => ctl.addSlide()}>
        Add slide
      </button>
    </>
  );
}

/** SEL-025. */
function OpacitySlider({ ctl, value }: { ctl: Controller; value: number }) {
  const grip = useRef<ReturnType<Controller["grip"]> | null>(null);
  const pointer = useRef(false);
  const snap = (v: number) => (pointer.current ? (STOPS.find((stop) => Math.abs(stop - v) <= 3) ?? v) : v);
  const finish = () => {
    pointer.current = false;
    const g = grip.current;
    grip.current = null;
    const v = ctl.shell.get().opacityPreview;
    ctl.shell.set({ opacityPreview: null });
    if (!g) return;
    const shapes = ctl.selectedNodes().filter((n) => n.type === "shape");
    if (v === null || shapes.every((n) => n.style.opacity === v)) return g.cancel();
    g.commit(
      "canvas",
      shapes.map((n) => ({ op: "set" as const, id: n.id, group: "style" as const, value: { style: { ...n.style, opacity: v } } })),
    );
    ctl.setPrefs({ shapeSetup: { ...ctl.prefs().shapeSetup, opacity: v } });
  };
  return (
    <div className="opacity-block">
      <div className="opacity-head">
        <span>Opacity</span>
        <span className="opacity-readout">{value}%</span>
      </div>
      <div className="opacity-track">
        {STOPS.map((stop) => (
          <span key={stop} className="opacity-stop" style={{ left: 6 + (150 * stop) / 100 - 2.5 }} />
        ))}
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          title="Fill opacity"
          onPointerDown={() => {
            pointer.current = true;
            grip.current = ctl.grip(ctl.shell.get().nodes);
            const up = () => {
              window.removeEventListener("pointerup", up);
              finish();
              (document.activeElement as HTMLElement | null)?.blur?.();
            };
            window.addEventListener("pointerup", up);
          }}
          onChange={(e) => {
            const v = snap(Number(e.target.value));
            if (pointer.current) ctl.shell.set({ opacityPreview: v });
            else ctl.applyStyle({ opacity: v });
          }}
        />
      </div>
    </div>
  );
}

function ArrowBar({ ctl, s, edges, flip }: { ctl: Controller; s: ShellState; edges: Edge[]; flip: boolean }) {
  const first = edges[0];
  const many = edges.length > 1;
  const headA = (e: Edge) => e.direction === "both" || (e.direction === "single" && e.headEnd === "a");
  const headB = (e: Edge) => e.direction === "both" || (e.direction === "single" && e.headEnd === "b");
  const state = (f: (e: Edge) => boolean) => (edges.every(f) ? "arrowhead" : edges.every((e) => !f(e)) ? "no head" : "mixed");
  const suffix = many ? ` — applies to all ${edges.length} selected arrows` : "";
  const setEnd = (end: "a" | "b", on: boolean) =>
    ctl.editEdges((e) => {
      const a = end === "a" ? on : e.direction === "both" || (e.direction === "single" && e.headEnd === "a");
      const b = end === "b" ? on : e.direction === "both" || (e.direction === "single" && e.headEnd === "b");
      return a && b ? { direction: "both" } : a ? { direction: "single", headEnd: "a" } : b ? { direction: "single", headEnd: "b" } : { direction: "none" };
    });
  const uniform = <T,>(f: (e: Edge) => T): T | null => (edges.every((e) => f(e) === f(first)) ? f(first) : null);
  const routing = uniform((e) => e.routing);
  const dash = uniform((e) => e.style.dash);
  const thickness = uniform((e) => e.style.thickness);
  const color = uniform((e) => e.style.color);
  const reversible = edges.some((e) => e.direction === "single");
  const endRow = (end: "a" | "b") => {
    const on = state(end === "a" ? headA : headB);
    return (
      <div className="icon-row">
        <span className="icon-row-label">{end === "a" ? "End A" : "End B"}</span>
        <button className={on === "arrowhead" ? "tool-button active" : "tool-button"} title="Arrowhead" onClick={() => setEnd(end, true)}>
          <Glyph d={end === "a" ? "M4 9 H15 M4 9 L7.5 6.2 M4 9 L7.5 11.8" : "M3 9 H14 M14 9 L10.5 6.2 M14 9 L10.5 11.8"} />
        </button>
        <button className={on === "no head" ? "tool-button active" : "tool-button"} title="No head — plain end" onClick={() => setEnd(end, false)}>
          <Glyph d="M3 9 H15" />
        </button>
      </div>
    );
  };
  return (
    <>
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="endA" title={`End A — where the drag started: ${state(headA)}${suffix}`} className="tool-button end">
          <Glyph d={headA(first) ? "M4 9 H15 M4 9 L7.5 6.2 M4 9 L7.5 11.8" : "M3 9 H15"} />
          <span className="end-label">A ▾</span>
        </Trigger>
        <Popover id="endA" s={s} flip={flip} title="End A · where the drag started">
          {endRow("a")}
        </Popover>
      </span>
      <button
        className={reversible ? "tool-button" : "tool-button disabled"}
        title={reversible ? "Reverse — flip the head to the opposite end" : "Reverse — only for single-head arrows"}
        onClick={() => reversible && ctl.editEdges((e) => (e.direction === "single" ? { headEnd: e.headEnd === "a" ? "b" : "a" } : {}))}
      >
        <Glyph d="M14 9 A5 5 0 1 1 9 4 M9 4 L6.4 2.4 M9 4 L6.4 5.6" />
      </button>
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="endB" title={`End B — where the drag dropped: ${state(headB)}${suffix}`} className="tool-button end">
          <Glyph d={headB(first) ? "M3 9 H14 M14 9 L10.5 6.2 M14 9 L10.5 11.8" : "M3 9 H15"} />
          <span className="end-label">B ▾</span>
        </Trigger>
        <Popover id="endB" s={s} flip={flip} title="End B · where the drag dropped">
          {endRow("b")}
        </Popover>
      </span>
      <Divider />
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="type" title="Type — routing and dash" className="tool-button end">
          <Glyph d={ROUTE_GLYPH[routing ?? "curved"]} />
          <span className="end-label">
            ▾
          </span>
        </Trigger>
        <Popover id="type" s={s} flip={flip} title="Type">
          <div className="icon-row">
            <span className="icon-row-label">Routing</span>
            {(
              [
                ["straight", "Straight"],
                ["elbow", "Rectangular — elbow"],
                ["curved", "Curved (default)"],
              ] as const
            ).map(([r, label]) => (
              <button key={r} className={routing === r ? "tool-button active" : "tool-button"} title={label} onClick={() => ctl.editEdges(() => ({ routing: r }))}>
                <Glyph d={ROUTE_GLYPH[r]} />
              </button>
            ))}
          </div>
          <div className="icon-row" style={{ marginTop: 6 }}>
            <span className="icon-row-label">Dash</span>
            {(
              [
                ["solid", "Solid (default)", undefined],
                ["dashed", "Dashed", "3.5 2.5"],
                ["dotted", "Dotted", "0.1 3.4"],
              ] as const
            ).map(([d, label, arr]) => (
              <button key={d} className={dash === d ? "tool-button active" : "tool-button"} title={label} onClick={() => ctl.editEdges((e) => ({ style: { ...e.style, dash: d } }))}>
                <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M3 9 H15" stroke="currentColor" strokeWidth={d === "dotted" ? 2 : 1.6} strokeDasharray={arr} strokeLinecap={d === "dotted" ? "round" : "butt"} />
                </svg>
              </button>
            ))}
          </div>
        </Popover>
      </span>
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="thickness" title="Thickness">
          <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M3 9 H15" stroke="currentColor" strokeWidth={Math.min(4.5, Math.max(1, first.style.thickness))} />
          </svg>
        </Trigger>
        <Popover id="thickness" s={s} flip={flip} title="Thickness">
          <div className="icon-row">
            <span className="icon-row-label">Weight</span>
            {([1, 1.5, 2, 3, 4.5] as const).map((t) => (
              <button key={t} className={thickness === t ? "tool-button active" : "tool-button"} title={`${t} px`} onClick={() => ctl.editEdges((e) => ({ style: { ...e.style, thickness: t } }))}>
                <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M3 9 H15" stroke="currentColor" strokeWidth={t} />
                </svg>
              </button>
            ))}
          </div>
        </Popover>
      </span>
      <span className="popover-anchor">
        <Trigger ctl={ctl} s={s} id="color" title="Arrow color">
          <span className="fill-swatch" style={{ background: paint(first.style.color, "stroke") }} />
        </Trigger>
        <Popover id="color" s={s} flip={flip} title="Arrow color">
          <Swatches colors={ARROW_COLORS} role="stroke" current={color} cols={5} pick={(c) => ctl.editEdges((e) => ({ style: { ...e.style, color: c } }))} />
        </Popover>
      </span>
      <Divider />
      {!many && (
        <>
          <span className="popover-anchor">
            <Trigger ctl={ctl} s={s} id="insert" title="Insert a shape — splits this arrow into A → shape → B">
              <Glyph d="M3 7 H10 V14 H3 Z M13.5 3.5 V9.5 M10.5 6.5 H16.5" />
            </Trigger>
            <Popover id="insert" s={s} flip={flip} title="Insert shape · splits the arrow">
              <div className="shape-grid">
                {SHAPE_ORDER.map((k) => (
                  <button key={k} className="shape-cell" title={SHAPE_NAMES[k]} onClick={() => ctl.insertShape(k)}>
                    <ShapeGlyph kind={k} />
                  </button>
                ))}
              </div>
              <div className="popover-note">Drops at the midpoint as a real shape. Both halves keep this arrow’s style and direction.</div>
            </Popover>
          </span>
          <Divider />
        </>
      )}
      <button className="chip danger" title={many ? "Delete arrows — ⌫" : "Delete arrow — ⌫"} onClick={() => ctl.requestDelete()}>
        {many ? `Delete ${edges.length}` : "Delete"}
      </button>
    </>
  );
}

function FrameBar({ ctl, s }: { ctl: Controller; s: ShellState }) {
  return (
    <button className="chip outline" title="Open this document beside the map" onClick={() => s.frame && ctl.openDoc(s.frame, "frame")}>
      Open document
    </button>
  );
}
