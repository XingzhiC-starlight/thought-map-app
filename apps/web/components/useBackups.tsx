import { useCallback, useRef, useState, type ReactNode } from "react";
import { listBackups, restoreBackup, type Backup } from "@/lib/archive/api";
import { readArchive, writeArchive, type BadFile } from "@/lib/archive/file";
import { toMarkdown } from "@/lib/archive/markdown";
import { bringBack, takeOut } from "@/lib/archive/transfer";
import type { CanvasId } from "@/lib/model";
import type { WorldStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { AccountRow } from "./account";
import { Backups, stamp } from "./Backups";
import { truncate52 } from "./canvas/ops";
import { datedFile, saveFile } from "./download";

// NEW-87, ACCT-090 to ACCT-097: the account rows, the tile rows and the dialog of backup, download and restore.

export interface CanvasBackups {
  downloadMarkdown(canvas: CanvasId): void;
  downloadBackup(canvas: CanvasId): void;
  versions(canvas: CanvasId): void;
}

const REFUSED: Record<BadFile, string> = {
  foreign: "That file isn't a Thought Map backup.",
  newer: "That backup was made by a newer version of Thought Map.",
  damaged: "That backup is damaged, so nothing was restored.",
};
const BACKUP = "thought-map.json";
const canvasesOf = (n: number) => (n === 1 ? "1 canvas" : `${n} canvases`);

export function useBackups(world: WorldStore | null, toast: (text: string) => void): { rows: readonly AccountRow[]; canvas: CanvasBackups; element: ReactNode } {
  // `of` is the account it was opened for, so it never shows to whoever signs in next.
  const [dialog, setDialog] = useState<{ of: WorldStore; at: CanvasId | null; backups: "loading" | "failed" | readonly Backup[] } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const close = useCallback(() => setDialog(null), []);

  const open = async (at: CanvasId | null) => {
    if (!world) return;
    setDialog({ of: world, at, backups: "loading" });
    // A canvas deleted a moment ago has its last backup once the deletion is saved.
    await world.sync.settled();
    const backups = await listBackups(supabase).catch((cause) => {
      console.error("Thought Map couldn't load the backups", cause);
      return "failed" as const;
    });
    setDialog((d) => (d?.of === world ? { ...d, backups } : d));
  };

  const download = async (make: (world: WorldStore) => Promise<{ text: string; type: string; file: string }>) => {
    if (!world) return;
    try {
      const { text, type, file } = await make(world);
      saveFile(new Blob([text], { type }), file);
    } catch (cause) {
      console.error("Thought Map couldn't make the download", cause);
      toast("Couldn't download — check your connection and try again.");
    }
  };
  const downloadArchive = (only?: CanvasId) =>
    void download(async (w) => {
      const now = new Date();
      const archive = await takeOut(supabase, w, only);
      const name = only === undefined ? "Thought Map" : archive.canvases[0].name;
      return { text: writeArchive(archive, now), type: "application/json", file: datedFile(name, now, BACKUP) };
    });
  const downloadMarkdown = (id: CanvasId) =>
    void download(async (w) => {
      const [canvas] = (await takeOut(supabase, w, id)).canvases;
      return { text: toMarkdown(canvas), type: "text/markdown", file: datedFile(canvas.name, new Date(), "md") };
    });

  const restore = async (backup: Backup): Promise<boolean> => {
    if (!world) return false;
    const name = truncate52(backup.name) || "Untitled canvas";
    const at = stamp(backup.takenAt);
    let id: CanvasId;
    try {
      id = await restoreBackup(supabase, backup.id, `${backup.name.trim() || "Untitled canvas"} (${at})`);
    } catch (cause) {
      console.error("Thought Map couldn't restore the backup", cause);
      return false;
    }
    const done = id === backup.canvas ? `"${name}" is back` : `Restored as "${name} (${at})"`;
    await world.load([id]).then(
      () => toast(done),
      () => toast(`${done} — reload to see it`),
    );
    return true;
  };

  const restoreFile = async (file: File) => {
    if (!world) return;
    const text = await file.text().catch(() => null);
    if (text === null) return toast("Couldn't read that file.");
    const archive = readArchive(text);
    if (typeof archive === "string") return toast(REFUSED[archive]);
    const { restored, shown } = await bringBack(supabase, world, archive);
    const all = archive.canvases.length;
    if (restored === 0 && all > 0) return toast("Couldn't restore — check your connection and try again.");
    const done = restored === all ? `Restored ${canvasesOf(all)}` : `Restored ${restored} of ${canvasesOf(all)}`;
    toast(shown ? done : `${done} — reload to see ${restored === 1 ? "it" : "them"}`);
  };

  return {
    rows: [
      { label: "Backups…", run: () => void open(null) },
      { label: "Download everything", run: () => downloadArchive() },
      { label: "Restore from a file…", run: () => picker.current?.click() },
    ],
    canvas: { downloadMarkdown, downloadBackup: downloadArchive, versions: (id) => void open(id) },
    element: world && (
      <>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so the same file can be picked again
            if (file) void restoreFile(file);
          }}
        />
        {dialog?.of === world && <Backups at={dialog.at} backups={dialog.backups} canvases={world.view().canvases} restore={restore} close={close} toast={toast} />}
      </>
    ),
  };
}
