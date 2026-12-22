import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newCanvasId, newFolderId, set, type CanvasId, type FolderId, type NodeId } from "@/lib/model";
import { openCanvas, type Sync, type WorldStore } from "@/lib/store";
import { memoryFeed } from "@/lib/store/live";
import { MemoryStore } from "@/lib/store/pending";
import { DEBOUNCE_MS, startSync } from "@/lib/store/sync";
import { openWorld } from "@/lib/store/workspace";
import { FRESH_POSTURE } from "@/lib/world";
import { fakeClock } from "../../tests/fake-clock";
import { fakeSupabase } from "../../tests/fake-supabase";
import { listBackups, restoreBackup } from "./api";
import type { Archive, ArchiveItem } from "./file";
import { bringBack, takeOut } from "./transfer";

const question = (text: string): ArchiveItem => ({ id: "q1", kind: "node", groups: ["text", "box"], data: { text, x: 0, y: 0, w: 210, h: 88 } });

let server: ReturnType<typeof fakeSupabase>;
let clock: ReturnType<typeof fakeClock>;
let sync: Sync;
let store: WorldStore;
let travel: FolderId;
let trip: CanvasId;

// One tab of an account with the folder Travel and, in it, the canvas Trip plan with one question.
beforeEach(async () => {
  server = fakeSupabase();
  clock = fakeClock();
  sync = await startSync({ client: server.client, session: { user: { id: "u1" } }, notify: () => {}, clock, feed: memoryFeed(), pending: new MemoryStore() });
  store = (await openWorld(sync)).world;
  travel = newFolderId();
  trip = newCanvasId();
  store.act([{ op: "folder", folder: { id: travel, name: "Travel", createdAt: 1, ord: 10 } }]);
  await clock.advance(DEBOUNCE_MS);
  store.act([
    { op: "createCanvas", canvas: trip, placement: { folderId: travel, ord: 20, lastOpened: 0, view: FRESH_POSTURE } },
    { op: "renameCanvas", canvas: trip, name: "Trip plan" },
  ]);
  await clock.advance(DEBOUNCE_MS);
  const { id, kind, data } = question("Where do we sleep?");
  server.items.set(id, { canvas_id: trip, id, kind, data: { ...data }, vers: { text: 1, box: 1 }, writers: { text: "t", box: "t" }, ver: 1, create_key: "k", create_ver: 1, deleted: false, updated_by: "u1" });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await sync.stop();
});

const type = async (text: string) => {
  const canvas = await openCanvas(store, trip);
  canvas.act("canvas", [set("q1" as NodeId, "text", { text })]);
  return canvas;
};
const names = () => [...store.view().canvases].sort((a, b) => a.placement.ord - b.placement.ord).map((c) => c.name);

describe("settled", () => {
  it("sends what waits at once, and is true when nothing is unsaved", async () => {
    expect(await sync.settled()).toBe(true);
    const canvas = await type("Which campsite?");
    expect(sync.state().unsaved).toBe(true);
    expect(await sync.settled()).toBe(true); // the clock never moved
    expect(server.items.get("q1")?.data.text).toBe("Which campsite?");
    canvas.close();
  });

  it("is false while saving fails, and tries again on the next call without waiting out the backoff", async () => {
    const canvas = await type("Which campsite?");
    server.failure = "retry";
    await clock.advance(DEBOUNCE_MS);
    expect(await sync.settled()).toBe(false);
    await clock.settle();
    server.failure = null;
    expect(await sync.settled()).toBe(true);
    canvas.close();
  });
});

describe("a download", () => {
  it("holds every canvas with its folder and the changes made a moment ago", async () => {
    const canvas = await type("Which campsite?");
    expect(await takeOut(server.client, store)).toEqual({
      folders: [{ id: travel, name: "Travel" }],
      canvases: [{ name: "Trip plan", folderId: travel, items: [question("Which campsite?")] }],
    });
    expect(await takeOut(server.client, store, trip)).toEqual({ folders: [], canvases: [{ name: "Trip plan", folderId: null, items: [question("Which campsite?")] }] });
    canvas.close();
  });

  it("holds a canvas another device just made, and refuses one it just deleted", async () => {
    server.tables.canvases.push({ id: "other", name: "Packing", name_ver: 1, name_writer: null });
    server.tables.members.push({ ...server.tables.members[0], canvas_id: "other", ord: 0, folder_id: null, canvases: { id: "other", name: "Packing", name_ver: 1 } });
    expect((await takeOut(server.client, store)).canvases.map((c) => c.name)).toEqual(["Packing", "Trip plan"]);
    await server.client.from("canvases").delete().eq("id", trip);
    await expect(takeOut(server.client, store, trip)).rejects.toThrow("is gone");
  });

  it("is refused rather than missing something: an unsaved change, a failed read or an item no restore would take", async () => {
    server.items.get("q1")!.data.text = 5;
    await expect(takeOut(server.client, store)).rejects.toThrow("malformed");
    server.items.get("q1")!.data.text = "Where do we sleep?";
    server.failure = "retry";
    await expect(takeOut(server.client, store)).rejects.toMatchObject({ message: "fetch failed" });
    store.act([{ op: "renameCanvas", canvas: trip, name: "Trip" }]);
    await expect(takeOut(server.client, store)).rejects.toThrow("not saved");
  });
});

describe("a restore", () => {
  it("opens a canvas that was deleted and brought back in the same tab, and saves its next change", async () => {
    (await type("Which campsite?")).close();
    store.act([{ op: "deleteCanvas", canvas: trip }]);
    await sync.settled();
    expect(names()).toEqual([]);

    const [backup] = await listBackups(server.client);
    expect(backup).toMatchObject({ canvas: trip, name: "Trip plan", questionCount: 1 });
    expect(await restoreBackup(server.client, backup.id, "unused")).toBe(trip);
    await store.load([trip]);
    expect(names()).toEqual(["Trip plan"]);

    const canvas = await openCanvas(store, trip);
    expect(canvas.view().item("q1" as NodeId)?.text).toBe("Which campsite?");
    canvas.act("canvas", [set("q1" as NodeId, "text", { text: "Which lake?" })]);
    expect(await sync.settled()).toBe(true);
    expect(server.items.get("q1")?.data.text).toBe("Which lake?");
    canvas.close();
  });

  it("adds only the named canvas, and leaves a change still on its way alone", async () => {
    server.backUp(trip);
    const copy = await restoreBackup(server.client, (await listBackups(server.client))[0].id, "Trip plan (Dec 22, 3:07 PM)");
    server.tables.folders.push({ id: "elsewhere", user_id: "u1", name: "From another device", ord: 5, created_at: 1 });
    server.hold = true;
    store.act([{ op: "renameCanvas", canvas: trip, name: "Trip" }]);
    await store.load([copy]);
    expect(names()).toEqual(["Trip plan (Dec 22, 3:07 PM)", "Trip"]);
    expect(store.view().folders.map((f) => f.name)).toEqual(["Travel"]);
    server.hold = false;
    server.release();
  });
});

describe("a restore from a file", () => {
  const file: Archive = {
    folders: [{ id: "a", name: "Work" }, { id: "b", name: " Travel " }],
    canvases: [
      { name: "One", folderId: "a", items: [question("1?")] },
      { name: "Two", folderId: "b", items: [question("2?")] },
      { name: "Three", folderId: null, items: [] },
    ],
  };

  it("adds every canvas in the file's order, in the person's folder of that name or a new one", async () => {
    expect(await bringBack(server.client, store, file)).toEqual({ restored: 3, shown: true });
    expect(names()).toEqual(["One", "Two", "Three", "Trip plan"]);
    const folderOf = (name: string) => store.view().folders.find((f) => f.id === store.view().canvases.find((c) => c.name === name)!.placement.folderId)?.name;
    expect(["One", "Two", "Three"].map(folderOf)).toEqual(["Work", "Travel", undefined]);
    expect(store.view().folders).toHaveLength(2);
    await clock.advance(DEBOUNCE_MS);
    expect(server.tables.members.filter((m) => m.folder_id === travel)).toHaveLength(2);
    // It comes back out as it went in, beside what was there.
    expect((await takeOut(server.client, store)).canvases.map((c) => c.items)).toEqual([[question("1?")], [question("2?")], [], [question("Where do we sleep?")]]);
  });

  it("carries on past a canvas that fails, and counts the ones that came back", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = server.client.rpc.bind(server.client);
    vi.spyOn(server.client, "rpc").mockImplementation(((name: string, params: { p_name: string }) =>
      params.p_name === "Two" ? Promise.resolve({ data: null, error: { message: "fetch failed" }, status: 503 }) : rpc(name, params)) as never);
    expect(await bringBack(server.client, store, file)).toEqual({ restored: 2, shown: true });
    expect(names()).toEqual(["One", "Three", "Trip plan"]);
    server.failure = "retry";
    expect(await bringBack(server.client, store, file)).toEqual({ restored: 0, shown: true });
  });
});
