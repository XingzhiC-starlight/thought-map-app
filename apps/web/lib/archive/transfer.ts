import type { SupabaseClient } from "@supabase/supabase-js";
import { newFolderId, type CanvasId, type FolderId } from "@/lib/model";
import type { WorldChange, WorldStore } from "@/lib/store";
import { importCanvas, readItems } from "./api";
import type { Archive } from "./file";

/**
 * NEW-87: one canvas, or every canvas on the Canvases page with its folders, as the account holds them now.
 * Throws rather than leave anything out: while a change of this tab is unsaved, when the canvas is gone, or
 * when any read fails.
 */
export async function takeOut(client: SupabaseClient, store: WorldStore, only?: CanvasId): Promise<Archive> {
  if (!(await store.sync.settled())) throw new Error("some changes are not saved yet");
  const world = await store.load();
  const chosen = world.canvases.filter((c) => only === undefined || c.id === only).sort((a, b) => a.placement.ord - b.placement.ord);
  if (only !== undefined && chosen.length === 0) throw new Error(`canvas ${only} is gone`);
  // ACCT-037: under another user's session a canvas reads as empty, which no file may pass off as its content.
  const canvases = await store.sync.asUser(
    Promise.all(chosen.map(async (c) => ({ name: c.name, folderId: only === undefined ? c.placement.folderId : null, items: await readItems(client, c.id) }))),
  );
  const folders = only === undefined ? [...world.folders].sort((a, b) => a.ord - b.ord).map(({ id, name }) => ({ id, name })) : [];
  return { folders, canvases };
}

/**
 * NEW-87: every canvas of a file as a new canvas, in the person's folder of the same name or a new one. One
 * that fails does not stop the others. `shown` is false when they came back but this tab couldn't load them.
 */
export async function bringBack(client: SupabaseClient, store: WorldStore, archive: Archive): Promise<{ readonly restored: number; readonly shown: boolean }> {
  const back = new Map<CanvasId, string | null>();
  // The server files each new canvas first, so the last one goes in first and the file's order stands.
  for (const canvas of [...archive.canvases].reverse()) {
    try {
      back.set(await importCanvas(client, canvas.name, canvas.items), canvas.folderId);
    } catch (cause) {
      console.error("Thought Map couldn't restore a canvas from the file", cause);
    }
  }
  if (back.size === 0) return { restored: 0, shown: true };
  const shown = await store.load([...back.keys()]).then(
    () => true,
    () => false,
  );

  const { folders, canvases } = store.view();
  const first = Math.min(...folders.map((f) => f.ord), ...canvases.map((c) => c.placement.ord), 0);
  const changes: WorldChange[] = [];
  const folderOf = new Map<string, FolderId>();
  archive.folders.forEach((f, i) => {
    const mine = folders.find((m) => m.name.trim() === f.name.trim());
    const id = mine?.id ?? newFolderId();
    folderOf.set(f.id, id);
    if (!mine) changes.push({ op: "folder", folder: { id, name: f.name, createdAt: Date.now(), ord: first - 10 * (archive.folders.length - i) } });
  });
  for (const [canvas, folder] of back) if (folder !== null) changes.push({ op: "placement", canvas, patch: { folderId: folderOf.get(folder)! } });
  store.act(changes);
  return { restored: back.size, shown };
}
