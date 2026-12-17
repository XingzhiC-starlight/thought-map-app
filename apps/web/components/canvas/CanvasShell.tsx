import "./canvas.css";
import { useEffect, useLayoutEffect, useState } from "react";
import { useCanvasView, useWorld, type CanvasSession, type WorldStore } from "@/lib/store";
import type { DocId } from "@/lib/model";
import { FRESH_POSTURE } from "@/lib/world";
import { Controller, ControllerContext, useCtl } from "./controller";
import { DocPane } from "./DocPane";
import { IdeatorConnector } from "./ideator";
import { Library } from "./Library";
import { MapView } from "./MapView";
import { PresentationView } from "./Presentation";
import { PresenceContext, PresenceStrip, usePresence } from "./PresenceView";
import { Shell, ShellContext, initialShell, useShell, type Layout } from "./shell";

// The canvas shell: library, document pane and map, with the dialog, the keyboard and the clipboard
// (COMP-001, SPLIT-001 to SPLIT-006, KEY-*, CLIP-*). One Shell and one Controller per open canvas.

export interface ShellProps {
  readonly session: CanvasSession;
  readonly world: WorldStore;
  readonly leave: () => void;
  readonly toast: (text: string) => void;
  readonly email: string;
  readonly signOut: (() => void) | null;
  readonly deleteAccount: (() => void) | null;
}

export function CanvasShell({ session, world, leave, toast, email, signOut, deleteAccount }: ShellProps) {
  const posture = useWorld((w) => w.canvases.find((c) => c.id === session.id)?.placement.view);
  const [{ shell, ctl }] = useState(() => {
    const shell = new Shell(initialShell(posture ?? FRESH_POSTURE));
    return { shell, ctl: new Controller(session, world, shell, toast, leave) };
  });
  useLayoutEffect(() => {
    ctl.setAccount({ email, signOut, deleteAccount });
  }, [ctl, email, signOut, deleteAccount]);
  useEffect(() => ctl.start(), [ctl]);
  useKeyboard(ctl);
  useClipboard(ctl);
  const presence = usePresence(session, ctl);
  return (
    <ShellContext.Provider value={shell}>
      <ControllerContext.Provider value={ctl}>
        <PresenceContext.Provider value={presence}>
          <Frame />
        </PresenceContext.Provider>
      </ControllerContext.Provider>
    </ShellContext.Provider>
  );
}

function Frame() {
  const presentation = useShell((s) => s.presentation);
  const doc = useShell((s) => s.doc);
  const layout = useShell((s) => s.layout);
  if (presentation) return <PresentationView />;
  return (
    <div className="canvas-frame">
      <Library />
      <main className="shell-main">
        {doc && <DocPane key={doc} doc={doc} />}
        <div className={doc && layout === "doc" ? "map-region hidden" : "map-region"}>
          <MapView />
          <IdeatorConnector />
        </div>
        {doc && <LayoutControl layout={layout} />}
        {doc && layout === "doc" && <FullWidthSwitch doc={doc} />}
        <PresenceStrip />
      </main>
      <DialogView />
      <SectionChip />
    </div>
  );
}

/** CDOC-060, SPLIT-002. */
function LayoutControl({ layout }: { layout: Layout }) {
  const ctl = useCtl();
  const seg = (l: Layout, title: string, glyph: React.ReactNode) => (
    <button className={layout === l ? "layout-seg active" : "layout-seg"} title={title} onPointerDown={(e) => e.stopPropagation()} onClick={() => ctl.setLayout(l)}>
      {glyph}
    </button>
  );
  return (
    <div className="layout-control">
      {seg("doc", "Full document — [", <span className="glyph-doc" />)}
      {seg(
        "split",
        "Split — document beside the map",
        <span className="glyph-split">
          <span />
          <span />
        </span>,
      )}
      {seg(
        "map",
        "Full map — ]",
        <span className="glyph-map">
          <span />
        </span>,
      )}
    </div>
  );
}

/** CDOC-076, DOC-086. */
function FullWidthSwitch({ doc }: { doc: DocId }) {
  const ctl = useCtl();
  const on = useShell((s) => !!s.docStates[doc]?.fullWidth);
  return (
    <button
      className={on ? "full-width-switch on" : "full-width-switch"}
      title={on ? "Standard width" : "Full width"}
      onClick={() => ctl.setDocState(doc, { fullWidth: !on })}
    >
      <svg width="14" height="14" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M2 3 V15 M16 3 V15 M5 9 H13 M7 7 L5 9 L7 11 M11 7 L13 9 L11 11" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </button>
  );
}

/** COMP-053, SPLIT-020 to SPLIT-026. */
function SectionChip() {
  const g = useShell((s) => s.gesture);
  const text = useCanvasView((v) => (g?.kind === "chip" ? (v.nodes.get(g.node)?.text ?? "") : ""));
  if (g?.kind !== "chip") return null;
  const at = g.snapBack ?? { x: g.x + 14, y: g.y + 12 };
  return (
    <div className={g.snapBack ? "section-chip snap-back" : "section-chip"} style={{ left: at.x, top: at.y }}>
      <div className="section-chip-row">
        <span className="section-chip-ordinal">{String(g.ordinal).padStart(2, "0")}</span>
        <span className={text.trim() ? "section-chip-text" : "section-chip-text untitled"}>{text.trim() || "Untitled question"}</span>
      </div>
      {g.member && <div className="section-chip-note">{g.over ? "Already in this document · release to jump" : "Already in this document"}</div>}
    </div>
  );
}

/** CDLG-001 to CDLG-005. */
function DialogView() {
  const ctl = useCtl();
  const d = useShell((s) => s.dialog);
  if (!d) return null;
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && ctl.closeDialog()}>
      <div className="dialog" role="dialog" aria-labelledby="dialog-title">
        <div className="dialog-title" id="dialog-title">
          {d.title}
        </div>
        <div className="dialog-body">{d.body}</div>
        {d.rows && d.rows.length > 0 && (
          <div className="dialog-rows">
            {d.rows.map((r, i) => (
              <div className="dialog-row" key={i}>
                <span className="dialog-row-name">{r.name}</span>
                <span className="dialog-row-note">{r.note}</span>
              </div>
            ))}
          </div>
        )}
        <div className="dialog-actions">
          <button className="button" onClick={() => ctl.closeDialog()}>
            Cancel
          </button>
          {d.actions.map((a) => (
            <button key={a.label} className={a.dark ? "button dark" : "button"} onClick={() => ctl.closeDialog(a.run)}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

const isField = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
};
const mod = (e: KeyboardEvent) => e.metaKey || e.ctrlKey;

/** KEY-001 to KEY-028. */
function useKeyboard(ctl: Controller) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = ctl.shell.get();
      // KEY-002: a dialog takes Esc, even from a field, and nothing else.
      if (s.dialog) {
        if (e.key === "Escape") {
          e.preventDefault();
          ctl.closeDialog();
        }
        return;
      }
      if (s.presentation) return; // the presentation view has its own keys (KEY-027)
      if (isField(e.target) || isField(document.activeElement)) return;
      if (e.key === "Escape") {
        if (s.gesture) return; // KEY-026
        e.preventDefault();
        ctl.escape();
        return;
      }
      const mapKeys = ctl.mapEditable() && (!s.doc || s.layout === "map" || (s.layout === "split" && s.active === "map"));
      const k = e.key.toLowerCase();
      if (mod(e)) {
        if (k === "z") {
          e.preventDefault();
          ctl.undo(e.shiftKey);
          return;
        }
        if (k === "a" && !e.shiftKey) {
          if (!mapKeys && ctl.canEdit()) return;
          e.preventDefault();
          if (ctl.canEdit()) ctl.selectNodes([...ctl.view().nodes.keys()]);
          return;
        }
        // KEY-028: physical bracket keys.
        if (e.shiftKey && (e.code === "BracketRight" || e.code === "BracketLeft")) {
          e.preventDefault();
          if (mapKeys && s.nodes.length) ctl.restack(e.code === "BracketRight" ? "front" : "back");
          return;
        }
        return; // KEY-025
      }
      if (e.altKey) return;
      if ((e.key === "[" || e.key === "]") && s.doc) {
        e.preventDefault();
        ctl.stepLayout(e.key === "[" ? -1 : 1);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (!mapKeys) return;
        e.preventDefault();
        ctl.requestDelete();
        return;
      }
      if (!e.shiftKey && (k === "v" || k === "q" || k === "s" || k === "t")) {
        if (!mapKeys) return;
        e.preventDefault();
        ctl.arm(k === "v" ? "select" : k === "q" ? "question" : k === "s" ? "shape" : "text");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctl]);
}

/** CLIP-001, CLIP-007: the OS clipboard, through the native events. */
function useClipboard(ctl: Controller) {
  useEffect(() => {
    const blocked = () => {
      const s = ctl.shell.get();
      if (s.dialog || s.presentation || isField(document.activeElement) || ctl.pageHoldsSelection()) return true;
      const sel = window.getSelection();
      return !!sel && !sel.isCollapsed;
    };
    const onCopy = (e: ClipboardEvent) => {
      if (blocked() || !e.clipboardData) return;
      const out = ctl.copy();
      if (!out) return;
      e.preventDefault();
      e.clipboardData.setData("text/plain", out.plain);
      e.clipboardData.setData("text/html", out.html);
      try {
        e.clipboardData.setData("application/x-thought-map", out.json);
      } catch {
        /* CLIP-005: best effort */
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const s = ctl.shell.get();
      if (blocked() || s.editing || !ctl.mapEditable() || !e.clipboardData) return;
      if (s.doc && s.layout === "split" && s.active === "page") return;
      const d = e.clipboardData;
      const data = { custom: d.getData("application/x-thought-map"), html: d.getData("text/html"), plain: d.getData("text/plain") };
      e.preventDefault();
      ctl.paste(data);
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [ctl]);
}
