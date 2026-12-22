import "./backups.css";
import { useEffect, useRef, useState } from "react";
import type { Backup } from "@/lib/archive/api";
import type { CanvasId } from "@/lib/model";
import type { CanvasEntry } from "@/lib/world";
import { truncate52 } from "./canvas/ops";

// NEW-87, ACCT-090 to ACCT-093: the canvases that have backups, and one canvas's versions.

type Props = {
  /** Newest first. */
  backups: "loading" | "failed" | readonly Backup[];
  /** The canvases that still exist; a backup of any other is of a deleted one. */
  canvases: readonly CanvasEntry[];
  /** The canvas to open at, or null for the list. */
  at: CanvasId | null;
  /** False when it failed. */
  restore: (backup: Backup) => Promise<boolean>;
  close: () => void;
  toast: (text: string) => void;
};

const FAILED = "Couldn't restore it — try again in a moment.";
const quoted = (name: string) => `"${truncate52(name) || "Untitled canvas"}"`;

/** `Dec 22, 3:07 PM`, in the person's locale and time zone, with the year when it isn't this one. */
export function stamp(at: Date): string {
  const year = at.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return at.toLocaleString(undefined, { year, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
function when(at: Date): string {
  const day = new Date();
  for (const name of ["Today", "Yesterday"]) {
    if (at.toDateString() === day.toDateString()) return `${name}, ${at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
    day.setDate(day.getDate() - 1);
  }
  return stamp(at);
}

export function Backups({ backups, canvases, at, restore, close, toast }: Props) {
  const [canvas, setCanvas] = useState(at);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  // The row that had the focus is gone after a step, so the dialog takes it.
  useEffect(() => box.current?.focus(), [canvas]);
  // Captured, so no key reaches the page or the map behind the dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [close]);

  const run = async (backup: Backup) => {
    setBusy(true);
    setFailed(false);
    const ok = await restore(backup);
    if (!open.current) return ok ? undefined : toast(FAILED);
    if (ok) return close();
    setBusy(false);
    setFailed(true);
  };

  const list = typeof backups === "string" ? [] : backups;
  const existing = new Map(canvases.map((c) => [c.id, c.name]));
  const nameOf = (id: CanvasId) => existing.get(id) ?? list.find((b) => b.canvas === id)?.name ?? "";
  const seen = new Set<CanvasId>();
  const newest = list.filter((b) => !seen.has(b.canvas) && seen.add(b.canvas));
  const deleted = newest.filter((b) => !existing.has(b.canvas));
  const versions = list.filter((b) => b.canvas === canvas);

  const row = (b: Backup) => (
    <button key={b.canvas} className="dialog-row backup-canvas" onClick={() => setCanvas(b.canvas)}>
      <span className="dialog-row-name">{nameOf(b.canvas).trim() || "Untitled canvas"}</span>
      <span className="dialog-row-note">{when(b.takenAt)}</span>
    </button>
  );
  const sentence = (text: string) => <div className="backup-empty">{text}</div>;

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog backups" role="dialog" aria-modal="true" aria-labelledby="backups-title" tabIndex={-1} ref={box}>
        <div className="dialog-title" id="backups-title">
          {canvas === null ? "Backups" : `Earlier versions of ${quoted(nameOf(canvas))}`}
        </div>
        <div className="dialog-body">
          Changed canvases are backed up every hour, and backups are kept for 30 days.
          {canvas !== null && existing.has(canvas) && " Restoring one adds a new canvas and leaves this one as it is."}
        </div>
        {failed && (
          <div className="dialog-note" role="alert">
            {FAILED}
          </div>
        )}
        <div className="backup-list">
          {backups === "failed" && sentence("Thought Map couldn't reach your backups. Close this and try again.")}
          {typeof backups !== "string" && (canvas === null ? list : versions).length === 0 && sentence(canvas === null ? "No backups yet." : "No backups of this canvas yet.")}
          {canvas === null && deleted.length > 0 && <div className="eyebrow">Recently deleted</div>}
          {canvas === null && deleted.map(row)}
          {canvas === null && deleted.length > 0 && deleted.length < newest.length && <div className="eyebrow">Canvases</div>}
          {canvas === null && newest.filter((b) => existing.has(b.canvas)).map(row)}
          {versions.map((b) => (
            <div key={b.id} className="dialog-row backup-version">
              <span className="dialog-row-name">
                {when(b.takenAt)} · {b.questionCount === 1 ? "1 question" : `${b.questionCount} questions`}
              </span>
              <button className="button" disabled={busy} aria-label={`Restore ${when(b.takenAt)}`} onClick={() => void run(b)}>
                Restore
              </button>
            </div>
          ))}
        </div>
        <div className="dialog-actions">
          {canvas !== null && (
            <button className="button" onClick={() => (setCanvas(null), setFailed(false))}>
              All backups
            </button>
          )}
          <button className="button dark" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
