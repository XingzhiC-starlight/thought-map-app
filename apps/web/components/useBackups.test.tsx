import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { writeArchive, type Archive } from "@/lib/archive/file";
import type { CanvasId } from "@/lib/model";
import type { WorldStore } from "@/lib/store";
import { FACTORY_PREFERENCES, type CanvasEntry, type World } from "@/lib/world";
import { stamp } from "./Backups";
import { useBackups } from "./useBackups";

const TAKEN = "2026-12-22T15:07:00Z";
const server = vi.hoisted(() => ({ rpc: vi.fn(), backups: [] as object[], items: [] as object[] }));
vi.mock("@/lib/supabase", () => {
  const from = (table: string) => {
    const query = { select: () => query, eq: () => query, order: () => query, limit: async () => ({ data: table === "items" ? server.items : server.backups, error: null, status: 200 }) };
    return query;
  };
  return { supabase: { from, rpc: server.rpc } };
});

const canvas = { id: "trip" as CanvasId, name: "Trip plan", placement: { folderId: null, ord: 0 } } as CanvasEntry;
const world: World = { canvases: [canvas], folders: [], preferences: FACTORY_PREFERENCES };

function setup({ settled = true, load = async () => world as World } = {}) {
  const toast = vi.fn();
  const store = { sync: { settled: async () => settled, asUser: (read: unknown) => read }, view: () => world, load: vi.fn(load), act: vi.fn(), subscribe: () => () => {} } as unknown as WorldStore;
  function Page({ of = store }: { of?: WorldStore | null }) {
    const b = useBackups(of, toast);
    return (
      <>
        {b.rows.map((r) => (
          <button key={r.label} onClick={r.run}>
            {r.label}
          </button>
        ))}
        <button onClick={() => b.canvas.downloadMarkdown(canvas.id)}>Download as Markdown</button>
        <button onClick={() => b.canvas.versions(canvas.id)}>Earlier versions…</button>
        {b.element}
      </>
    );
  }
  const { rerender } = render(<Page />);
  return { toast, store, as: (of: WorldStore | null) => rerender(<Page of={of} />), user: userEvent.setup(), press: (name: string) => userEvent.click(screen.getByRole("button", { name })) };
}
const pick = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, new File([text], "backup.json", { type: "application/json" }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  server.rpc.mockReset();
  server.backups = [];
  server.items = [];
});

it("toasts how a backup came back: as itself, or beside the canvas that still exists", async () => {
  server.backups = [{ id: "b1", canvas_id: "trip", name: "Trip plan", taken_at: TAKEN, question_count: 1 }];
  const at = stamp(new Date(TAKEN));
  for (const [id, said] of [["trip", '"Trip plan" is back'], ["new", `Restored as "Trip plan (${at})"`]]) {
    server.rpc.mockResolvedValue({ data: id, error: null, status: 200 });
    const { toast, store, user, press } = setup();
    await press("Earlier versions…");
    await user.click(await within(screen.getByRole("dialog")).findByRole("button", { name: /^Restore/ }));
    await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith(said));
    expect(server.rpc).toHaveBeenLastCalledWith("restore_backup", { p_backup: "b1", p_copy_name: `Trip plan (${at})` });
    expect(store.load).toHaveBeenCalledExactlyOnceWith([id]);
    expect(screen.queryByRole("dialog")).toBeNull();
    cleanup();
  }
});

it("a restore this tab can't show yet still says that it worked", async () => {
  server.backups = [{ id: "b1", canvas_id: "trip", name: "Trip plan", taken_at: TAKEN, question_count: 1 }];
  server.rpc.mockResolvedValue({ data: "trip", error: null, status: 200 });
  const { toast, user, press } = setup({ load: () => Promise.reject(new Error("fetch failed")) });
  await press("Earlier versions…");
  await user.click(await within(screen.getByRole("dialog")).findByRole("button", { name: /^Restore/ }));
  await vi.waitFor(() => expect(toast).toHaveBeenCalledExactlyOnceWith('"Trip plan" is back — reload to see it'));
});

it("refuses a bad file with its reason and restores nothing", async () => {
  const { toast, user } = setup();
  for (const [text, said] of [
    ["not json", "That file isn't a Thought Map backup."],
    ['{"app":"thought-map","format":2}', "That backup was made by a newer version of Thought Map."],
    ['{"app":"thought-map","format":1,"fold', "That backup is damaged, so nothing was restored."],
  ]) {
    await pick(user, text);
    await vi.waitFor(() => expect(toast).toHaveBeenLastCalledWith(said));
  }
  expect(server.rpc).not.toHaveBeenCalled();
});

it("counts the canvases a file brought back, and how many it could not", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const file = (...names: string[]) => writeArchive({ folders: [], canvases: names.map((name) => ({ name, folderId: null, items: [] })) } satisfies Archive, new Date(TAKEN));
  server.rpc.mockImplementation(async (_: string, { p_name }: { p_name: string }) =>
    p_name === "bad" ? { data: null, error: { message: "fetch failed" }, status: 503 } : { data: `new ${p_name}`, error: null, status: 200 },
  );
  const { toast, user } = setup();
  for (const [text, said] of [
    [file("a", "b", "c"), "Restored 3 canvases"],
    [file("a"), "Restored 1 canvas"],
    [file("a", "bad", "c"), "Restored 2 of 3 canvases"],
    [file("bad"), "Couldn't restore — check your connection and try again."],
  ]) {
    await pick(user, text);
    await vi.waitFor(() => expect(toast).toHaveBeenLastCalledWith(said));
  }
});

it("downloads a plain file, or nothing at all when a change isn't saved", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const saved: { file: string; blob: Blob }[] = [];
  let blob: Blob;
  URL.createObjectURL = (b) => ((blob = b as Blob), "blob:x");
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ file: this.download, blob });
  });
  server.items = [{ id: "q", kind: "node", data: { text: "Where do we sleep?" }, vers: { text: 3, deleted: 4 } }];

  const { toast, press } = setup();
  await press("Download as Markdown");
  await vi.waitFor(() => expect(saved).toHaveLength(1));
  await press("Download everything");
  await vi.waitFor(() => expect(saved).toHaveLength(2));
  expect(saved.map((s) => s.file.replace(/\d{4}-\d\d-\d\d/, "DAY"))).toEqual(["Trip plan DAY.md", "Thought Map DAY.thought-map.json"]);
  expect(await saved[0].blob.text()).toBe("# Trip plan\n\n## Questions not in a document\n\n### Where do we sleep?\n");
  expect(JSON.parse(await saved[1].blob.text())).toMatchObject({ canvases: [{ name: "Trip plan", folderId: null, items: [{ id: "q", kind: "node", groups: ["text"], data: { text: "Where do we sleep?" } }] }] });
  expect(toast).not.toHaveBeenCalled();
  cleanup();

  const unsaved = setup({ settled: false });
  await unsaved.press("Download everything");
  await vi.waitFor(() => expect(unsaved.toast).toHaveBeenCalledWith("Couldn't download — check your connection and try again."));
  expect(saved).toHaveLength(2);
});

it("closes the dialog with the account it was opened for", async () => {
  const { as, press, store } = setup();
  await press("Backups…");
  expect(await screen.findByText("No backups yet.")).toBeTruthy();
  as(null);
  as({ ...store });
  expect(screen.queryByRole("dialog")).toBeNull();
});
