import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { importCanvas, listBackups, readItems, restoreBackup } from "@/lib/archive/api";
import type { ArchiveItem } from "@/lib/archive/file";
import { newId, readCanvasItems, saveItems, type ItemWrite } from "@/lib/items";
import { isMalformed, newCanvasId, type CanvasId } from "@/lib/model";
import { loadWorld } from "@/lib/world";
import { addMember, deleteTestUsers, deleteUser, hasSql, newCanvas, signedInUser, sql, type TestUser } from "./harness";

let owner: TestUser;
let editor: TestUser;
beforeAll(async () => {
  [owner, editor] = await Promise.all([signedInUser(), signedInUser()]);
});
afterAll(deleteTestUsers);

const write = async (canvas: string, ...writes: ItemWrite[]) => {
  const results = await saveItems(owner.client, canvas, "tab-a", writes);
  expect(results.map((r) => r.reason)).toEqual(writes.map(() => null));
  return results;
};
const node = (id: string, text: string, type: "question" | "shape" = "question"): ItemWrite<"node"> => ({
  op: "create", id, kind: "node", createKey: newId(),
  groups: { text: { fields: { text } }, box: { fields: { x: 4, y: 8, w: 210, h: 88 } }, type: { fields: { type } } },
});
/** A canvas with one question, its answer and one shape. */
async function tripPlan() {
  const { data } = await owner.client.from("canvases").insert({ name: "Trip plan" }).select("id, name_ver").single();
  const canvas = data!.id as CanvasId;
  const question = newId();
  const [{ accepted }] = await write(canvas, node(question, "Where do we sleep?"), node(newId(), "", "shape"));
  const answer: ItemWrite<"block"> = {
    op: "create", id: newId(), kind: "block", createKey: newId(),
    groups: { text: { fields: { text: "In a tent", marks: [{ kind: "bold", start: 5, end: 9 }] } }, form: { fields: { kind: "p" } }, place: { fields: { owner: { answerOf: question }, pos: "V" } } },
  };
  await write(canvas, answer);
  return { canvas, question, textVersion: accepted.text, nameVersion: data!.name_ver as number };
}
const backupsOf = async (canvas: string, user = owner) => (await listBackups(user.client)).filter((b) => b.canvas === canvas);
const names = async (user = owner) => [...(await loadWorld(user.client, user.id)).canvases].sort((a, b) => a.placement.ord - b.placement.ord).map((c) => c.name);
const remove = async (canvas: string) => expect((await owner.client.from("canvases").delete().eq("id", canvas)).error).toBeNull();

describe.skipIf(!hasSql)("the hourly run", () => {
  const run = () => void sql("select private.back_up_all()");

  it("backs up a canvas when it changed since its last backup, and never an empty one", async () => {
    const empty = await newCanvas(owner);
    const { canvas, question, textVersion, nameVersion } = await tripPlan();
    const count = async () => (run(), (await backupsOf(canvas)).length);
    expect(await count()).toBe(1);
    expect(await count()).toBe(1);
    expect((await backupsOf(canvas))[0]).toMatchObject({ name: "Trip plan", questionCount: 1 });

    await write(canvas, { op: "update", id: question, kind: "node", groups: { text: { base: textVersion, fields: { text: "Which campsite?" } } } });
    expect(await count()).toBe(2);
    await owner.client.rpc("rename_canvas", { p_canvas: canvas, p_writer: "tab-a", p_base: nameVersion, p_name: "Trip" });
    expect(await count()).toBe(3);
    expect((await backupsOf(canvas)).map((b) => b.name)).toEqual(["Trip", "Trip plan", "Trip plan"]);

    // Emptying the canvas leaves its last full backup in place.
    await write(canvas, ...(await readItems(owner.client, canvas)).map(({ id, kind }): ItemWrite => ({ op: "delete", id, kind })));
    expect(await count()).toBe(3);
    expect(await backupsOf(empty)).toEqual([]);
  });

  it("keeps every backup of the last day, then the last of each day for 30 days, and an existing canvas's newest always", async () => {
    const [kept, old, gone, goneOld] = [await newCanvas(owner), await newCanvas(owner), newCanvasId(), newCanvasId()];
    const now = Date.now();
    const hours = (n: number) => new Date(now - n * 3_600_000).toISOString();
    const day = (daysAgo: number, hour: string) => `${new Date(now - daysAgo * 86_400_000).toISOString().slice(0, 10)}T${hour}:00.000Z`;
    const stays: Record<string, string[]> = {
      [kept]: [hours(1), hours(2), hours(23), day(2, "23:30"), day(29, "13:00")],
      [old]: [day(40, "12:00")],
      [gone]: [day(3, "09:00"), day(29, "13:00")],
      [goneOld]: [],
    };
    const goes: Record<string, string[]> = {
      [kept]: [day(2, "01:00"), day(2, "12:00"), day(29, "12:59"), day(31, "12:00")],
      [old]: [day(40, "11:00"), day(50, "12:00")],
      [gone]: [day(3, "08:59"), day(31, "12:00")],
      [goneOld]: [day(31, "12:00"), day(40, "12:00")],
    };
    const rows = [stays, goes].flatMap((all) => Object.entries(all).flatMap(([canvas, times]) => times.map((at) => `('${owner.id}', '${canvas}', 'Old', '${at}', 1, 0, '[]')`)));
    sql(`insert into public.canvas_backups (owner_id, canvas_id, name, taken_at, ver, question_count, items) values ${rows.join(", ")} returning id`);
    run();
    const left = await listBackups(owner.client);
    for (const [canvas, times] of Object.entries(stays)) expect(left.filter((b) => b.canvas === canvas).map((b) => b.takenAt.toISOString())).toEqual(times);
  });
});

describe("a restore", () => {
  it("brings a deleted canvas back as itself, with the same items, first on its owner's page and only there", async () => {
    const { canvas } = await tripPlan();
    await addMember(canvas, editor, "editor");
    const before = await readItems(owner.client, canvas);
    expect(before).toHaveLength(3);
    await remove(canvas);
    expect(await names()).not.toContain("Trip plan");

    const [backup] = await backupsOf(canvas);
    expect(backup).toMatchObject({ name: "Trip plan", questionCount: 1 });
    expect(await restoreBackup(owner.client, backup.id, "Unused")).toBe(canvas);
    expect(await readItems(owner.client, canvas)).toEqual(before);
    expect((await names())[0]).toBe("Trip plan");
    expect(await names(editor)).toEqual([]);

    // The app can open it and save to it.
    const rows = await readCanvasItems(owner.client, canvas);
    expect(rows).toHaveLength(3);
    expect(rows.some(isMalformed)).toBe(false);
    await write(canvas, node(newId(), "Which campsite?"));
    await remove(canvas);
    expect((await backupsOf(canvas)).map((b) => b.questionCount)).toEqual([2, 1]);
  });

  it("brings a backup back beside a canvas that still exists, and leaves that one as it is", async () => {
    const { canvas } = await tripPlan();
    await remove(canvas);
    const [backup] = await backupsOf(canvas);
    await restoreBackup(owner.client, backup.id, "Unused");
    await write(canvas, node(newId(), "Which campsite?"));

    const copy = await restoreBackup(owner.client, backup.id, "Trip plan (Dec 22, 3:07 PM)");
    expect(copy).not.toBe(canvas);
    expect((await names()).slice(0, 2)).toEqual(["Trip plan (Dec 22, 3:07 PM)", "Trip plan"]);
    expect(await readItems(owner.client, copy)).toHaveLength(3);
    expect(await readItems(owner.client, canvas)).toHaveLength(4);
  });

  it("makes a new canvas of a file's items", async () => {
    const { canvas } = await tripPlan();
    const items = await readItems(owner.client, canvas);
    const copy = await importCanvas(editor.client, "From a file", items);
    expect(await readItems(editor.client, copy)).toEqual(items);
    expect(await names(editor)).toEqual(["From a file"]);
    const bare: ArchiveItem = { id: "a", kind: "node", groups: [], data: {} };
    expect(await readItems(editor.client, await importCanvas(editor.client, "", [bare]))).toEqual([bare]);
  });
});

describe("who can reach a backup", () => {
  it("is its owner alone: no other user can read or restore it, not even an editor of the canvas", async () => {
    const { canvas } = await tripPlan();
    await addMember(canvas, editor, "editor");
    await remove(canvas);
    const [backup] = await backupsOf(canvas);
    expect(await backupsOf(canvas, editor)).toEqual([]);
    const before = await names(editor);
    await expect(restoreBackup(editor.client, backup.id, "Mine now")).rejects.toMatchObject({ code: "P0002" });
    expect(await names(editor)).toEqual(before);
  });

  it("no client can write, change or delete one, or run the hourly job", async () => {
    const { canvas } = await tripPlan();
    await remove(canvas);
    const [backup] = await backupsOf(canvas);
    const table = () => owner.client.from("canvas_backups");
    const row = { owner_id: owner.id, canvas_id: canvas, name: "Forged", ver: 1, question_count: 0, items: [] };
    for (const { error } of [await table().insert(row), await table().update({ name: "Forged" }).eq("id", backup.id), await table().delete().eq("id", backup.id)]) expect(error?.code).toBe("42501");
    expect((await owner.client.rpc("back_up_all")).error).not.toBeNull();
    expect((await backupsOf(canvas)).map((b) => b.name)).toEqual(["Trip plan"]);
  });

  it.skipIf(!hasSql)("a deleted account leaves no backup behind", async () => {
    const leaver = await signedInUser();
    const canvas = await importCanvas(leaver.client, "Theirs", [{ id: "q", kind: "node", groups: ["text"], data: { text: "Why?" } }]);
    await leaver.client.from("canvases").delete().eq("id", canvas);
    await importCanvas(leaver.client, "Still there", [{ id: "q", kind: "node", groups: ["text"], data: { text: "Why?" } }]);
    const count = () => sql<{ n: number }>(`select count(*)::int as n from public.canvas_backups where owner_id = '${leaver.id}'`)[0].n;
    expect(count()).toBe(1);
    await deleteUser(leaver.id);
    expect(count()).toBe(0);
  });
});
