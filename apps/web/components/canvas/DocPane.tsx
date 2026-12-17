import { useEffect, useRef, useState } from "react";
import type { DocId } from "@/lib/model";
import { useCanvasView, useStatusWord, type Field } from "@/lib/store";
import { StatusWord } from "../StatusWord";
import { useCtl } from "./controller";
import { sectionCount } from "./ops";
import { Page } from "./page/Page";
import { useShell } from "./shell";

// The document pane (CDOC-020 to CDOC-023, DOC-040 to DOC-041): title, meta and the page.

export function DocPane({ doc }: { doc: DocId }) {
  const ctl = useCtl();
  const layout = useShell((s) => s.layout);
  const fullWidth = useShell((s) => !!s.docStates[doc]?.fullWidth);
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
      <div className={fullWidth ? "doc-inner full" : "doc-inner"}>
        <div className="doc-title-row">{editable ? <TitleField doc={doc} name={d.name} /> : <div className="doc-title">{d.name}</div>}</div>
        <div className="doc-meta">
          <span>
            {n === 1 ? "1 question" : `${n} questions`} · compiled {date}
          </span>
          <StatusWord word={editable ? word : "viewOnly"} />
        </div>
        <div className="doc-body">
          <Page doc={doc} editable={editable} />
        </div>
      </div>
    </section>
  );
}

/** DOC-040: every keystroke renames, on the page's stack (EDIT-080). The title wraps instead of cutting off. */
function TitleField({ doc, name }: { doc: DocId; name: string }) {
  const ctl = useCtl();
  const field = useRef<Field<"doc", "name"> | null>(null);
  const [value, setValue] = useState(name);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setValue(name);
  }, [name]);
  useEffect(() => () => field.current?.release(), []);
  return (
    // The hidden copy of the text in `data-value` sizes the field to its lines (CDOC-021).
    <div className="doc-title-grow" data-value={value}>
      <textarea
        className="doc-title-input"
        rows={1}
        value={value}
        onFocus={() => (focused.current = true)}
        onChange={(e) => {
          const next = e.target.value.replace(/[\r\n]/g, "");
          setValue(next);
          if (!field.current) field.current = ctl.session.focus(doc, "name", { stack: { page: doc }, onLost: ctl.onLost });
          field.current.edit({ name: next });
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
            e.preventDefault();
            field.current?.release();
            field.current = null;
            ctl.undo(e.shiftKey);
          }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        onBlur={() => {
          focused.current = false;
          field.current?.release();
          field.current = null;
        }}
      />
    </div>
  );
}
