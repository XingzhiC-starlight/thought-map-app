import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { remove, set, type CanvasView, type Slide, type SlideId } from "@/lib/model";
import { useCanvasView, useWorld } from "@/lib/store";
import { useCtl } from "./controller";
import { boxOf, edgeGeometry, readingOrder, unionBox } from "./geometry";
import { paint } from "@/lib/paint";
import { NodeView } from "./NodeView";
import { jpegsToPdf } from "./pdf";

// PRES-020 to PRES-062, CPRS-001 to CPRS-041: the presentation view, presenting and the downloads.

const W = 1280;
const H = 720;
const two = (n: number) => String(n).padStart(2, "0");

/** PRES-004: the typed title, else the first question's text in reading order. */
export function slideTitle(view: CanvasView, slide: Slide): { text: string; fallback: boolean; typed: boolean } {
  if (slide.title !== null) return { text: slide.title, fallback: false, typed: true };
  const d = defaultTitle(view, slide);
  return { ...d, typed: false };
}
function defaultTitle(view: CanvasView, slide: Slide): { text: string; fallback: boolean } {
  const qs = slide.nodeIds.flatMap((id) => {
    const n = view.nodes.get(id);
    return n && n.type === "question" ? [n] : [];
  });
  const first = readingOrder(qs)[0];
  if (!first) return { text: "Untitled slide", fallback: true };
  const t = first.text.trim();
  return t ? { text: t, fallback: false } : { text: "Untitled question", fallback: true };
}

/** PRES-062: a name a file system can hold. */
function fileBase(name: string): string {
  return (name.trim() || "Untitled canvas").replace(/[/\\:*?"<>|]/g, "-");
}

function useCanvasName(): string {
  const ctl = useCtl();
  return useWorld((w) => w.canvases.find((c) => c.id === ctl.session.id)?.name ?? "");
}

/** CPRS-020, CPRS-021: one slide at 1280 × 720 slide units; the caller scales it. */
export function SlidePage({ slide, view, badge, titleSlot, editingTitle }: { slide: Slide; view: CanvasView; badge: boolean; titleSlot?: React.ReactNode; editingTitle?: boolean }) {
  const title = slideTitle(view, slide);
  const titleEl = useRef<HTMLDivElement>(null);
  const [titleH, setTitleH] = useState(50);
  useLayoutEffect(() => {
    if (titleEl.current) setTitleH(titleEl.current.offsetHeight);
  }, [title.text]);
  const ids = new Set(slide.nodeIds);
  const nodes = [...view.nodes.values()].filter((n) => ids.has(n.id));
  const edges = [...view.edges.values()].filter((e) => ids.has(e.a) && ids.has(e.b));
  const top = 56 + titleH + 32;
  const area = { x: 64, y: top, w: 1152, h: Math.max(1, 664 - top) };
  const box = unionBox(nodes.map(boxOf));
  let fit = { s: 1, x: 0, y: 0 };
  if (box) {
    const bw = box.w + 48;
    const bh = box.h + 48;
    const s = Math.min(area.w / bw, area.h / bh, 2);
    fit = { s, x: area.x + (area.w - bw * s) / 2 - (box.x - 24) * s, y: area.y + (area.h - bh * s) / 2 - (box.y - 24) * s };
  }
  return (
    <div className="slide-page" data-theme="light">
      <div ref={titleEl} className={`slide-title${title.fallback ? " fallback" : ""}${editingTitle ? " editing" : ""}`}>
        {title.text}
        {titleSlot}
      </div>
      <div className="slide-graph" style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.s})` }}>
        <svg className="edges" style={{ overflow: "visible" }}>
          {edges.map((e) => {
            const A = view.nodes.get(e.a)!;
            const B = view.nodes.get(e.b)!;
            const geo = edgeGeometry(e, boxOf(A), boxOf(B));
            const t = e.style.thickness;
            const dash = e.style.dash === "dashed" ? `${3.2 * t} ${2.4 * t}` : e.style.dash === "dotted" ? `0.1 ${Math.max(5, 2.8 * t)}` : undefined;
            return (
              <g key={e.id}>
                <path d={geo.d} fill="none" stroke={paint(e.style.color, "stroke")} strokeWidth={t} strokeDasharray={dash} strokeLinecap={e.style.dash === "dashed" ? "butt" : "round"} />
                {geo.heads.map((h, i) => (
                  <path key={i} d={h} fill={paint(e.style.color, "stroke")} stroke={paint(e.style.color, "stroke")} strokeWidth={1} strokeLinejoin="round" />
                ))}
              </g>
            );
          })}
        </svg>
        {nodes.map((n) => (
          <NodeView key={n.id} node={n} x={n.x} y={n.y} w={n.w} h={n.h} zoom={fit.s} selected={false} highlighted={false} minted={false} target={false} badge={badge} editing={false} cursor="default" />
        ))}
      </div>
    </div>
  );
}

function Scaled({ scale, children, className }: { scale: number; children: React.ReactNode; className?: string }) {
  return (
    <div className={className} style={{ width: W * scale, height: H * scale, position: "relative", overflow: "hidden" }}>
      <div style={{ width: W, height: H, transform: `scale(${scale})`, transformOrigin: "0 0" }}>{children}</div>
    </div>
  );
}

function useSize(ref: React.RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

export function PresentationView() {
  const ctl = useCtl();
  const view = useCanvasView((v) => v);
  const badge = useWorld((w) => w.preferences.settings.showTypeBadge);
  const name = useCanvasName();
  const slides = useMemo(() => [...view.slides.values()], [view]);
  const editable = ctl.canEdit();
  const [sel, setSel] = useState<{ id: SlideId | null; at: number }>(() => ({ id: slides[0]?.id ?? null, at: 0 }));
  const setCurrent = (id: SlideId) => setSel({ id, at: Math.max(0, slides.findIndex((s) => s.id === id)) });
  const [menu, setMenu] = useState<SlideId | null>(null);
  const [editing, setEditing] = useState<{ slide: SlideId; text: string } | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [exporting, setExporting] = useState<readonly SlideId[] | null>(null);
  const exportRoot = useRef<HTMLDivElement>(null);
  const exportDone = useRef<((els: HTMLElement[]) => void) | null>(null);

  // PRES-031, PRES-073: the current slide follows deletions; the last one gone closes the view.
  const found = slides.findIndex((s) => s.id === sel.id);
  const index = found >= 0 ? found : Math.min(sel.at, slides.length - 1);
  const slide = index >= 0 ? slides[index] : null;
  const current = slide?.id ?? null;
  useEffect(() => {
    if (slides.length === 0) ctl.closePresentation();
  }, [slides, ctl]);
  // COLLAB-053: a title being typed whose slide someone deleted is discarded.
  const editingGone = !!editing && !view.slides.has(editing.slide);
  useEffect(() => {
    if (editingGone) ctl.toast("Someone deleted what you were editing");
  }, [editingGone, ctl]);
  const step = (d: number) => {
    const i = Math.max(0, Math.min(slides.length - 1, (index < 0 ? 0 : index) + d));
    if (slides[i]) setCurrent(slides[i].id);
  };

  // PRES-024, PRES-025, KEY-027.
  useEffect(() => {
    if (presenting) return;
    const onKey = (e: KeyboardEvent) => {
      const field = (e.target as HTMLElement | null)?.closest?.("input, textarea");
      if (e.key === "Escape") {
        if (field) return;
        e.preventDefault();
        if (menu) setMenu(null);
        else ctl.closePresentation();
        return;
      }
      if (field) return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        step(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        step(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(".sorter-menu, .sorter-more")) setMenu(null);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [menu]);

  /** PRES-005, PRES-030. */
  const commitTitle = () => {
    if (!editing) return;
    const s = view.slides.get(editing.slide);
    setEditing(null);
    if (!s) return;
    const t = editing.text.replace(/\s*\n\s*/g, " ");
    const typed = t.trim() === "" || t === defaultTitle(view, s).text ? null : t;
    if (typed !== s.title) ctl.act("none", [set(s.id, "title", { title: typed })]);
  };
  /** PRES-031. */
  const deleteSlide = (id: SlideId) => {
    setMenu(null);
    ctl.act("none", [remove(id)]);
    ctl.toast("Slide deleted");
  };
  /** PRES-032. */
  const reorder = (id: SlideId, before: SlideId | null) => {
    if (id === before) return;
    const i = slides.findIndex((s) => s.id === id);
    if (before === null ? i === slides.length - 1 : slides[i + 1]?.id === before) return;
    ctl.act("none", [set(id, "place", { pos: view.slot({ of: "presentation" }, before ? { before } : "last") })]);
  };

  // PRES-060 to PRES-062: render the slides offscreen at 1×, then rasterize at 1.5×.
  const rasterize = async (ids: readonly SlideId[]): Promise<HTMLCanvasElement[]> => {
    await document.fonts.ready;
    const els = await new Promise<HTMLElement[]>((resolve) => {
      exportDone.current = resolve;
      setExporting(ids);
    });
    const { toCanvas } = await import("html-to-image");
    const out: HTMLCanvasElement[] = [];
    try {
      for (const el of els) out.push(await toCanvas(el, { width: W, height: H, pixelRatio: 1.5, backgroundColor: "#FFFFFF", canvasWidth: W, canvasHeight: H }));
    } finally {
      setExporting(null);
    }
    return out;
  };
  useLayoutEffect(() => {
    if (!exporting || !exportRoot.current || !exportDone.current) return;
    const done = exportDone.current;
    exportDone.current = null;
    const els = [...exportRoot.current.querySelectorAll<HTMLElement>(".slide-page")];
    requestAnimationFrame(() => done(els));
  }, [exporting]);
  const save = (blob: Blob, file: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const downloadPng = async (id: SlideId) => {
    setMenu(null);
    const n = slides.findIndex((s) => s.id === id) + 1;
    const [canvas] = await rasterize([id]);
    canvas.toBlob((b) => b && save(b, `${fileBase(name)} — slide ${two(n)}.png`), "image/png");
  };
  const downloadPdf = async () => {
    if (preparing) return;
    setPreparing(true);
    try {
      const canvases = await rasterize(slides.map((s) => s.id));
      const jpegs = await Promise.all(
        canvases.map(
          (c) =>
            new Promise<Uint8Array>((resolve, reject) =>
              c.toBlob((b) => (b ? b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject) : reject(new Error("no image"))), "image/jpeg", 0.92),
            ),
        ),
      );
      save(jpegsToPdf(jpegs, { w: 1920, h: 1080 }, { w: 960, h: 540 }, name.trim() || "Untitled canvas"), `${fileBase(name)} — presentation.pdf`);
    } finally {
      setPreparing(false);
    }
  };

  const stage = useRef<HTMLDivElement>(null);
  const size = useSize(stage);
  const scale = Math.max(0.05, Math.min((size.w - 64) / W, (size.h - 64) / H));

  return (
    <div className="presentation">
      <div className="pres-bar">
        <button className="pres-back" title="Back to the map — Esc" onClick={() => ctl.closePresentation()}>
          ⟨
        </button>
        <span className="pres-eyebrow">Presentation</span>
        <span className="pres-name">{name.trim() || "Untitled canvas"}</span>
        <button className={preparing ? "pres-pdf preparing" : "pres-pdf"} title="Download every slide as one PDF" onClick={() => void downloadPdf()}>
          {preparing ? "Preparing…" : "Download PDF"}
        </button>
        <button className="pres-present" title="Present from this slide — full screen" onClick={() => slide && setPresenting(true)}>
          Present
        </button>
      </div>
      <div className="pres-body">
        <Sorter
          slides={slides}
          view={view}
          badge={badge}
          current={current}
          editable={editable}
          menu={menu}
          setMenu={setMenu}
          select={setCurrent}
          reorder={reorder}
          deleteSlide={deleteSlide}
          downloadPng={(id) => void downloadPng(id)}
        />
        <div className="pres-stage" ref={stage}>
          {slide && size.w > 0 && (
            <Scaled scale={scale} className="pres-slide">
              <SlidePage
                slide={slide}
                view={view}
                badge={badge}
                editingTitle={editing?.slide === slide.id}
                titleSlot={
                  editing?.slide === slide.id ? (
                    <TitleField
                      text={editing.text}
                      change={(text) => setEditing({ slide: slide.id, text })}
                      commit={commitTitle}
                    />
                  ) : editable ? (
                    <div className="slide-title-hit" title="Click to retitle" onClick={() => setEditing({ slide: slide.id, text: slideTitle(view, slide).text })} />
                  ) : undefined
                }
              />
            </Scaled>
          )}
        </div>
      </div>
      {presenting && slide && <Presenting slides={slides} view={view} badge={badge} start={index} end={(i) => {
            setPresenting(false);
            if (slides[i]) setCurrent(slides[i].id);
          }} />}
      {exporting && (
        <div className="pres-export" ref={exportRoot} aria-hidden="true">
          {exporting.map((id) => {
            const s = view.slides.get(id);
            return s ? <SlidePage key={id} slide={s} view={view} badge={badge} /> : null;
          })}
        </div>
      )}
    </div>
  );
}

/** CPRS-014: an auto-growing textarea over the title box. */
function TitleField({ text, change, commit }: { text: string; change: (t: string) => void; commit: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  });
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <textarea
      ref={ref}
      className="slide-title-field"
      value={text}
      rows={1}
      onChange={(e) => change(e.target.value.replace(/\n/g, ""))}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          commit();
        }
      }}
      onBlur={commit}
    />
  );
}

function Sorter(props: {
  slides: readonly Slide[];
  view: CanvasView;
  badge: boolean;
  current: SlideId | null;
  editable: boolean;
  menu: SlideId | null;
  setMenu: (id: SlideId | null) => void;
  select: (id: SlideId) => void;
  reorder: (id: SlideId, before: SlideId | null) => void;
  deleteSlide: (id: SlideId) => void;
  downloadPng: (id: SlideId) => void;
}) {
  const { slides, view, badge, current, editable, menu, setMenu, select, reorder } = props;
  const [target, setTarget] = useState<SlideId | "end" | null>(null);
  const rowRefs = useRef(new Map<SlideId, HTMLDivElement>());
  useEffect(() => {
    if (current) rowRefs.current.get(current)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const press = (e: React.PointerEvent, id: SlideId) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let over: SlideId | "end" | null = null;
    const move = (ev: PointerEvent) => {
      if (!editable) return;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      moved = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-sorter]");
      over = el ? (el.dataset.sorter as SlideId | "end") : null;
      setTarget(over);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setTarget(null);
      if (!moved) return select(id);
      if (over !== null) reorder(id, over === "end" ? null : over);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="sorter">
      {slides.map((s, i) => {
        const t = slideTitle(view, s);
        const cls = ["sorter-row", s.id === current ? "active" : "", target === s.id ? "target" : "", editable ? "grab" : ""].filter(Boolean).join(" ");
        return (
          <div
            key={s.id}
            data-sorter={s.id}
            className={cls}
            ref={(el) => {
              if (el) rowRefs.current.set(s.id, el);
              else rowRefs.current.delete(s.id);
            }}
            onPointerDown={(e) => press(e, s.id)}
          >
            <div className="sorter-head">
              <span className="sorter-ordinal">{two(i + 1)}</span>
              <button
                className="sorter-more"
                title="Slide actions"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenu(menu === s.id ? null : s.id);
                }}
              >
                ⋮
              </button>
            </div>
            <Scaled scale={0.15} className="sorter-thumb">
              <SlidePage slide={s} view={view} badge={badge} />
            </Scaled>
            <div className={t.fallback ? "sorter-title fallback" : "sorter-title"}>{t.text}</div>
            {menu === s.id && (
              <div className="menu sorter-menu" onPointerDown={(e) => e.stopPropagation()}>
                <button className="menu-row" onClick={() => props.downloadPng(s.id)}>
                  Download PNG
                </button>
                {editable && (
                  <button className="menu-row danger" onClick={() => props.deleteSlide(s.id)}>
                    Delete slide
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div data-sorter="end" className={target === "end" ? "sorter-end target" : "sorter-end"} />
    </div>
  );
}

/** PRES-050 to PRES-053, CPRS-030. */
function Presenting({ slides, view, badge, start, end }: { slides: readonly Slide[]; view: CanvasView; badge: boolean; start: number; end: (index: number) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(Math.max(0, start));
  const [idle, setIdle] = useState(false);
  const count = slides.length;
  const shown = Math.max(0, Math.min(i, count - 1));
  const iRef = useRef(shown);
  const size = useSize(root);
  const finished = useRef(false);
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    end(Math.min(iRef.current, slides.length - 1));
  };
  const finishRef = useRef(finish);
  useLayoutEffect(() => {
    iRef.current = shown;
    finishRef.current = finish;
  });

  useEffect(() => {
    const el = root.current;
    el?.requestFullscreen?.().catch(() => {}); // refused: the same surface fills the window
    const onFs = () => {
      if (!document.fullscreenElement) finishRef.current();
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  // PRES-074: when slides go, the one taking the place shows; none left ends presenting.
  useEffect(() => {
    if (count === 0) finishRef.current();
  }, [count]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      const next = ["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(k);
      const prev = ["ArrowLeft", "ArrowUp", "PageUp"].includes(k);
      if (k === "Escape") {
        e.preventDefault();
        finishRef.current();
      } else if (next) setI((x) => Math.min(count - 1, x + 1));
      else if (prev) setI((x) => Math.max(0, x - 1));
      else if (k === "Home") setI(0);
      else if (k === "End") setI(count - 1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [count]);
  // PRES-052: the pointer hides after 2s still.
  useEffect(() => {
    let t = setTimeout(() => setIdle(true), 2000);
    const onMove = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 2000);
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  const s = slides[shown];
  const scale = Math.min(size.w / W, size.h / H);
  return (
    <div ref={root} className="presenting" style={{ cursor: idle ? "none" : "default" }} onClick={() => setI((x) => Math.min(count - 1, x + 1))}>
      {s && size.w > 0 && (
        <Scaled scale={scale}>
          <SlidePage slide={s} view={view} badge={badge} />
        </Scaled>
      )}
    </div>
  );
}
