import { useEffect, useMemo, useRef, useState } from "react";
import type { BlockId, DocId } from "@/lib/model";
import { useCanvasView, useStatusWord, useWorld, type Field } from "@/lib/store";
import { StatusWord } from "../StatusWord";
import { useCtl } from "./controller";
import { sectionCount } from "./ops";
import { Page } from "./page/Page";
import { pageRows, reorderSection, type Row } from "./page/model";
import { useShell } from "./shell";

// The document pane (CDOC-020 to CDOC-033, DOC-040 to DOC-055): title, meta, outline and the page.

const two = (n: number) => String(n).padStart(2, "0");

export function DocPane({ doc }: { doc: DocId }) {
  const ctl = useCtl();
  const layout = useShell((s) => s.layout);
  const d = useCanvasView((v) => v.docs.get(doc));
  const view = useCanvasView((v) => v);
  const editable = ctl.canEdit();
  const word = useStatusWord("canvas");
  if (!d) return null;
  const n = sectionCount(view, doc);
  const date = new Date(d.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <section
      className={`doc-pane ${layout}`}
      onPointerDown={() => {
        if (ctl.shell.get().active !== "page") ctl.pageSide();
      }}
    >
      <div className="doc-inner">
        <div className="doc-title-row">
          {editable ? <TitleInput doc={doc} name={d.name} /> : <div className="doc-title">{d.name}</div>}
          <StatusWord word={editable ? word : "viewOnly"} />
        </div>
        <div className="doc-meta">
          {n === 1 ? "1 question" : `${n} questions`} · compiled {date} · autosaves
        </div>
        <div className="doc-body">
          <Outline doc={doc} />
          <Page doc={doc} editable={editable} />
        </div>
      </div>
    </section>
  );
}

/** DOC-040: every keystroke renames, on the page's stack (EDIT-080). */
function TitleInput({ doc, name }: { doc: DocId; name: string }) {
  const ctl = useCtl();
  const field = useRef<Field<"doc", "name"> | null>(null);
  const [value, setValue] = useState(name);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setValue(name);
  }, [name]);
  useEffect(() => () => field.current?.release(), []);
  return (
    <input
      className="doc-title-input"
      value={value}
      onFocus={() => (focused.current = true)}
      onChange={(e) => {
        setValue(e.target.value);
        if (!field.current) field.current = ctl.session.focus(doc, "name", { stack: { page: doc }, onLost: ctl.onLost });
        field.current.edit({ name: e.target.value });
      }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          field.current?.release();
          field.current = null;
          ctl.undo(e.shiftKey);
        }
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      onBlur={() => {
        focused.current = false;
        field.current?.release();
        field.current = null;
      }}
    />
  );
}

/** DOC-050 to DOC-055. */
function Outline({ doc }: { doc: DocId }) {
  const ctl = useCtl();
  const layout = useShell((s) => s.layout);
  const collapsedPref = useShell((s) => s.docStates[doc]?.outlineCollapsed);
  const collapsed = collapsedPref ?? layout !== "doc";
  const width = useWorld((w) => (layout === "doc" ? w.preferences.outlineWidthDoc : w.preferences.outlineWidth));
  const view = useCanvasView((v) => v);
  const rows = useMemo(() => pageRows(view, doc), [view, doc]);
  const [live, setLive] = useState<number | null>(null);
  const [target, setTarget] = useState<BlockId | "end" | null>(null);
  const editable = ctl.canEdit();
  const headers = rows.filter((r): r is Extract<Row, { kind: "header" }> => r.kind === "header");
  const free = rows.filter((r) => r.kind === "body" && r.free);

  const scrollTo = (block: BlockId, focus: boolean) => ctl.shell.set({ reveal: { blocks: [block], focus } });

  if (collapsed)
    return (
      <div className="outline-tab" title={`Open the outline — ${headers.length} sections`} onClick={() => ctl.setDocState(doc, { outlineCollapsed: false })}>
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M1.5 2.5 H4 M6 2.5 H12.5 M1.5 7 H4 M6 7 H12.5 M1.5 11.5 H4 M6 11.5 H12.5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <span className="outline-tab-text">Outline · {headers.length}</span>
      </div>
    );

  const w = live ?? width;
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const sx = e.clientX;
    const base = width;
    let last = base;
    const move = (ev: PointerEvent) => {
      last = Math.max(120, Math.min(320, base + ev.clientX - sx));
      setLive(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setLive(null);
      if (last !== base) ctl.setPrefs(layout === "doc" ? { outlineWidthDoc: last } : { outlineWidth: last });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const startDrag = (e: React.PointerEvent, marker: BlockId) => {
    if (!editable || e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let over: BlockId | "end" | null = null;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
      moved = true;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-outline]");
      over = el ? (el.dataset.outline as BlockId | "end") : null;
      setTarget(over);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setTarget(null);
      if (!moved || over === null || over === marker) return;
      const v = ctl.view();
      const edit = reorderSection({ view: v, doc, prefs: ctl.prefs(), rows: pageRows(v, doc), center: { x: 0, y: 0 } }, marker, over === "end" ? null : over);
      if (edit) ctl.act({ page: doc }, edit.changes);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <>
      <div className="outline" style={{ flexBasis: w, width: w }}>
        <div className="outline-header">
          <span className="outline-eyebrow">Outline</span>
          <button className="outline-collapse" title="Collapse outline" onClick={() => ctl.setDocState(doc, { outlineCollapsed: true })}>
            ⟨
          </button>
        </div>
        {free.map((r) => (
          <div key={r.id} className="outline-free" onClick={() => scrollTo(r.id, false)}>
            <span className="outline-ordinal">¶</span>
            <span className="outline-label">{r.text.trim() || "Free block"}</span>
          </div>
        ))}
        {headers.map((h) => (
          <div
            key={h.id}
            data-outline={h.id}
            className={target === h.id ? "outline-row target" : "outline-row"}
            onPointerDown={(e) => startDrag(e, h.id)}
            onClick={() => scrollTo(h.id, false)}
            onDoubleClick={() => scrollTo(h.id, true)}
          >
            <span className="outline-ordinal">{two(h.ordinal)}</span>
            <span className={`${h.text.trim() ? "outline-label" : "outline-label untitled"}${w <= 230 ? " single" : ""}`}>{h.text.trim() || "Untitled question"}</span>
          </div>
        ))}
        <div data-outline="end" className={target === "end" ? "outline-end target" : "outline-end"} />
      </div>
      <div className="outline-resize" title="Drag to resize the outline" onPointerDown={startResize} />
    </>
  );
}
