import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CanvasView, Doc, DocId } from "@/lib/model";
import { useCanvasView, useStatusWord, useWorld } from "@/lib/store";
import { StatusWord } from "../StatusWord";
import { useCtl } from "./controller";
import { sectionCount } from "./ops";
import { useShell } from "./shell";

// The library: the expanded sidebar (CDOC-001 to CDOC-009), the rail (CDOC-010 to CDOC-012), and
// the row reorder drag (DOC-075 to DOC-081).

export function Compass({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12.7 5.3 L10.7 10.7 L5.3 12.7 L7.3 7.3 Z" fill="currentColor" />
    </svg>
  );
}

export function PresentationGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path d="M2.5 3.5 H15.5 V12 H2.5 Z M9 12 V14.5 M6 15 H12" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** DOC-006. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "U";
  return words
    .slice(0, 2)
    .map((w) => [...w][0].toUpperCase())
    .join("");
}

const docsOf = (v: CanvasView) => v.docs;
const slidesOf = (v: CanvasView) => v.slides.size;

/** DOC-009: which library shows. */
export function useLibraryExpanded(): boolean {
  const doc = useShell((s) => s.doc);
  const layout = useShell((s) => s.layout);
  const libCollapsed = useShell((s) => s.libCollapsed);
  const docLibCollapsed = useShell((s) => s.docLibCollapsed);
  if (!doc) return !libCollapsed;
  if (layout === "doc") return !docLibCollapsed;
  return false;
}

export function Library() {
  return useLibraryExpanded() ? <Sidebar /> : <Rail />;
}

function canvasNameOf(id: string) {
  return (w: { canvases: readonly { id: string; name: string }[] }) => w.canvases.find((c) => c.id === id)?.name ?? "";
}

function Sidebar() {
  const ctl = useCtl();
  const docs = useCanvasView(docsOf);
  const view = useCanvasView((v) => v);
  const slides = useCanvasView(slidesOf);
  const open = useShell((s) => s.doc);
  const layout = useShell((s) => s.layout);
  const word = useStatusWord("canvas");
  const name = useWorld(canvasNameOf(ctl.session.id));
  const viewer = !ctl.canEdit();
  const [menu, setMenu] = useState<DocId | null>(null);
  const [renaming, setRenaming] = useState<DocId | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const drag = useLibraryDrag(list, docs, viewer);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(".row-menu, .row-more")) setMenu(null);
    };
    const esc = () => (setMenu(null), true);
    document.addEventListener("mousedown", close, true);
    ctl.menuEscapes.add(esc);
    return () => {
      document.removeEventListener("mousedown", close, true);
      ctl.menuEscapes.delete(esc);
    };
  }, [menu, ctl]);

  const collapse = () => ctl.shell.set(open && layout === "doc" ? { docLibCollapsed: true } : { libCollapsed: true });
  const rows = [...docs.values()];

  return (
    <aside className="library" onPointerDown={() => ctl.shell.get().doc && ctl.shell.get().layout === "doc" && ctl.shell.set({ active: "page" })}>
      <div className="library-header">
        <button className="compass-button" title="Canvases" onClick={ctl.leave}>
          <Compass />
        </button>
        <div className="library-title" onClick={ctl.leave}>
          Thought Map
        </div>
        <button className="chevron" title="Collapse library" onClick={collapse}>
          ⟨
        </button>
      </div>
      <div className="canvas-name-line">
        <span className="canvas-name">{name}</span>
        <StatusWord word={viewer ? "viewOnly" : word} />
      </div>
      <div className="eyebrow library-eyebrow">Library</div>
      <div className="library-rows" ref={list}>
        {rows.length === 0 && <div className="library-empty">No documents yet — select questions on the map and press Compile.</div>}
        {rows.map((d) => (
          <div
            key={d.id}
            data-doc={d.id}
            className={d.id === open ? "library-row active" : "library-row"}
            onPointerDown={(e) => {
              if (renaming === d.id || (e.target as Element).closest(".row-more, .row-menu")) return;
              drag.arm(e, d);
            }}
            onClick={(e) => {
              if (drag.consumedClick() || renaming === d.id || (e.target as Element).closest(".row-more, .row-menu")) return;
              setMenu(null);
              if (d.id !== open) ctl.openDoc(d.id, "library");
            }}
            onDoubleClick={(e) => {
              if (viewer || (e.target as Element).closest(".row-more, .row-menu")) return;
              setRenaming(d.id);
            }}
          >
            <div className="library-row-inner">
              <div className="library-row-text">
                {renaming === d.id ? (
                  <WrapRename
                    initial={d.name}
                    commit={(n) => {
                      setRenaming(null);
                      if (n !== null && n !== d.name) ctl.renameDoc(d.id, n);
                    }}
                  />
                ) : (
                  <div className="library-row-name">{d.name || "Untitled"}</div>
                )}
                <div className="library-row-meta">{sectionCount(view, d.id)} sections</div>
              </div>
              {!viewer && (
                <button className="row-more" title="Document actions" onClick={() => setMenu(menu === d.id ? null : d.id)}>
                  ⋮
                </button>
              )}
            </div>
            {menu === d.id && (
              <div className="row-menu">
                <button
                  onClick={() => {
                    setMenu(null);
                    setRenaming(d.id);
                  }}
                >
                  Rename <span className="hint">or double-click</span>
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    setMenu(null);
                    ctl.requestDeleteDoc(d.id);
                  }}
                >
                  Delete…
                </button>
              </div>
            )}
          </div>
        ))}
        {drag.line !== null && <div className="library-line" style={{ top: drag.line }} />}
      </div>
      <div className="presentation-section">
        <div className="eyebrow library-eyebrow">Presentation</div>
        {slides === 0 ? (
          <div className="library-empty">No slides yet — select nodes on the map and press Add slide.</div>
        ) : (
          <div className="library-row presentation-row" onClick={() => ctl.openPresentation()}>
            <div className="library-row-name">Presentation</div>
            <div className="library-row-meta">{slides === 1 ? "1 slide" : `${slides} slides`}</div>
          </div>
        )}
      </div>
      {drag.chip}
    </aside>
  );
}

/** CDOC-007: the name made editable in place, wrapping as at rest. */
function WrapRename({ initial, commit }: { initial: string; commit: (name: string | null) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    commit(name === null ? null : name.trim() === "" ? "Untitled" : name.trim());
  };
  return (
    <textarea
      ref={ref}
      className="library-rename"
      rows={1}
      value={value}
      onChange={(e) => setValue(e.target.value.replace(/\n/g, ""))}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          finish(value);
        }
        if (e.key === "Escape") finish(null);
      }}
      onBlur={() => finish(value)}
    />
  );
}

/** DOC-075 to DOC-081. */
function useLibraryDrag(list: React.RefObject<HTMLDivElement | null>, docs: ReadonlyMap<DocId, Doc>, viewer: boolean) {
  const ctl = useCtl();
  const [state, setState] = useState<{ doc: Doc; x: number; y: number; sections: number; back: { x: number; y: number } | null } | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const clicked = useRef(false);
  const docsRef = useRef(docs);
  useLayoutEffect(() => {
    docsRef.current = docs;
  });

  const arm = (e: React.PointerEvent, d: Doc) => {
    if (viewer || e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const row = (e.currentTarget as HTMLElement).getBoundingClientRect();
    let lifted = false;
    let target: number | null = null;
    let raf = 0;
    let px = sx;
    let py = sy;
    const sections = sectionCount(ctl.view(), d.id);
    const compute = () => {
      const el = list.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // DOC-078: auto-scroll near the edges.
      if (py < r.top + 40 && el.scrollTop > 0) el.scrollTop -= Math.min(10, (10 * (r.top + 40 - py)) / 40);
      else if (py > r.bottom - 40 && el.scrollTop + el.clientHeight < el.scrollHeight) el.scrollTop += Math.min(10, (10 * (py - (r.bottom - 40))) / 40);
      const inside = px >= r.left - 12 && px <= r.right + 12 && py >= r.top - 12 && py <= r.bottom + 48;
      if (!inside) {
        target = null;
        setLine(null);
        return;
      }
      const rows = [...el.querySelectorAll<HTMLElement>(".library-row[data-doc]")].filter((n) => n.dataset.doc !== d.id);
      let idx = rows.findIndex((n) => {
        const b = n.getBoundingClientRect();
        return b.top + b.height / 2 > py;
      });
      if (idx < 0) idx = rows.length;
      target = idx;
      const top = (n: HTMLElement) => n.getBoundingClientRect().top - r.top + el.scrollTop;
      if (rows.length === 0) setLine(0);
      else if (idx < rows.length) setLine(Math.max(0, top(rows[idx]) - 3.5));
      else setLine(top(rows[rows.length - 1]) + rows[rows.length - 1].offsetHeight + 2.5);
    };
    const tick = () => {
      if (!docsRef.current.has(d.id)) return end(true);
      compute();
      raf = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      px = ev.clientX;
      py = ev.clientY;
      if (!lifted && Math.hypot(px - sx, py - sy) < 5) return;
      if (!lifted) {
        lifted = true;
        document.body.style.cursor = "grabbing";
        raf = requestAnimationFrame(tick);
      }
      setState({ doc: d, x: px, y: py, sections, back: null });
    };
    const end = (silent = false) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      cancelAnimationFrame(raf);
      document.body.style.cursor = "";
      setLine(null);
      if (!lifted) return;
      clicked.current = true;
      setTimeout(() => (clicked.current = false), 0);
      if (silent || !docsRef.current.has(d.id)) return setState(null);
      if (target === null) {
        setState({ doc: d, x: px, y: py, sections, back: { x: row.left - 14, y: row.top - 12 } });
        setTimeout(() => setState(null), 220);
        return;
      }
      setState(null);
      const order = [...docsRef.current.keys()].filter((id) => id !== d.id);
      const at = order[target];
      const own = [...docsRef.current.keys()];
      const i = own.indexOf(d.id);
      if ((at === undefined && i === own.length - 1) || own[i + 1] === at) return;
      ctl.moveDoc(d.id, at ?? null);
    };
    const up = () => end();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const chip = state && (
    <div
      className={state.back ? "drag-chip snap-back" : "drag-chip"}
      style={state.back ? { left: state.back.x + 14, top: state.back.y + 12 } : { left: state.x + 14, top: state.y + 12 }}
    >
      <div className="drag-chip-name">{state.doc.name || "Untitled"}</div>
      <div className="drag-chip-meta">{state.sections} sections</div>
    </div>
  );
  return { arm, chip, line, consumedClick: () => clicked.current };
}

function Rail() {
  const ctl = useCtl();
  const docs = useCanvasView(docsOf);
  const slides = useCanvasView(slidesOf);
  const open = useShell((s) => s.doc);
  const layout = useShell((s) => s.layout);
  // DOC-007, DOC-008: the rail's ground browses.
  const browse = () => {
    if (open && layout === "doc") return ctl.closeDoc();
    if (open) return ctl.closeDoc();
    ctl.shell.set({ libCollapsed: false });
  };
  const groundTitle = open ? "Open the library (closes the document)" : undefined;
  return (
    <aside className="rail" title={groundTitle} onClick={browse}>
      <button
        className="rail-tile compass-tile"
        title="Canvases"
        onClick={(e) => {
          e.stopPropagation();
          ctl.leave();
        }}
      >
        <Compass />
      </button>
      <div className="rail-divider" />
      <button
        className="rail-tile chevron-tile"
        title={open && layout === "doc" ? "Show the library beside the document" : open ? "Open the library (closes the document)" : "Expand library"}
        onClick={(e) => {
          e.stopPropagation();
          if (open && layout === "doc") ctl.shell.set({ docLibCollapsed: false });
          else browse();
        }}
      >
        ⟩
      </button>
      <div className="rail-divider" />
      {[...docs.values()].map((d) => (
        <div key={d.id} className={d.id === open ? "doc-tile active" : "doc-tile"} title={d.name || "Untitled"}>
          {initials(d.name)}
        </div>
      ))}
      {slides > 0 && (
        <>
          <div className="rail-divider" />
          <button
            className="presentation-tile"
            title={slides === 1 ? "Presentation — 1 slide" : `Presentation — ${slides} slides`}
            onClick={(e) => {
              e.stopPropagation();
              ctl.openPresentation();
            }}
          >
            <PresentationGlyph />
          </button>
        </>
      )}
    </aside>
  );
}
