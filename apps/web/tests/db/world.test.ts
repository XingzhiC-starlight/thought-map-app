import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newId, saveItems } from "@/lib/items";
import { newCanvasId, newFolderId, type CanvasId, type WriterId } from "@/lib/model";
import { FACTORY_PREFERENCES, FRESH_POSTURE, landingCanvas, loadWorld, sendWorldChange, type Placement } from "@/lib/world";
import { addMember, deleteTestUsers, newCanvas, signedInUser, type TestUser } from "./harness";

let owner: TestUser;
let editor: TestUser;
let viewer: TestUser;
let canvas: CanvasId;
const me = "tab-a" as WriterId;

beforeAll(async () => {
  [owner, editor, viewer] = await Promise.all([signedInUser(), signedInUser(), signedInUser()]);
  canvas = (await newCanvas(owner)) as CanvasId;
  await addMember(canvas, editor, "editor");
  await addMember(canvas, viewer, "viewer");
});

afterAll(deleteTestUsers);

describe("the workspace boundary", () => {
  it("round-trips preferences, a folder and a placement, and lands on the current canvas (WS-001)", async () => {
    const folder = { id: newFolderId(), name: "Sleep", createdAt: 1700000000000, ord: -10 };
    expect(await sendWorldChange(owner.client, me, { op: "folder", folder }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    const placement: Placement = { folderId: folder.id, ord: 20, lastOpened: 123, view: { ...FRESH_POSTURE, zoom: 1.5, openDocId: null } };
    expect(await sendWorldChange(owner.client, me, { op: "placement", canvas, patch: placement }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    const preferences = { ...FACTORY_PREFERENCES, atHome: false, curCanvasId: canvas, homeView: "list" as const, outlineWidth: 200 };
    expect(await sendWorldChange(owner.client, me, { op: "preferences", patch: preferences }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    await sendWorldChange(owner.client, me, { op: "preferences", patch: { ...preferences, outlineWidth: 210 } }, null);

    const world = await loadWorld(owner.client, owner.id);
    expect(world.folders).toEqual([folder]);
    expect(world.preferences).toEqual({ ...preferences, outlineWidth: 210 });
    expect(world.canvases[0].placement).toEqual(placement);
    expect(landingCanvas(world)).toBe(canvas);
    expect(landingCanvas({ ...world, preferences: { ...world.preferences, atHome: true } })).toBeNull();
    expect(landingCanvas({ ...world, canvases: [] })).toBeNull();

    // ACCT-025: deleting the folder moves the placement to the root.
    expect(await sendWorldChange(owner.client, me, { op: "deleteFolder", folder: folder.id }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    const after = await loadWorld(owner.client, owner.id);
    expect(after.folders).toEqual([]);
    expect(after.canvases[0].placement.folderId).toBeNull();
  });

  it("a stored posture or preferences field of the wrong type takes its factory value", async () => {
    await owner.client.from("members").update({ view: { zoom: "big", pan: { x: 5 }, docStates: { d: { scroll: 40, layout: "weird" } } } }).eq("canvas_id", canvas);
    await owner.client.from("preferences").upsert({ data: { atHome: "yes", qColor: "#000000", settings: { grid: false }, qSetup: { w: 300 } } }, { onConflict: "user_id" });
    const world = await loadWorld(owner.client, owner.id);
    expect(world.canvases[0].placement.view).toEqual({ ...FRESH_POSTURE, pan: { x: 5, y: 60 }, docStates: { d: { scroll: 40 } } });
    expect(world.preferences).toEqual({
      ...FACTORY_PREFERENCES,
      settings: { showTypeBadge: true, grid: false },
      qSetup: { ...FACTORY_PREFERENCES.qSetup, w: 300 },
    });
  });

  it("renames through rename_canvas with the loaded base, and adopts a conflict", async () => {
    const base = (await loadWorld(owner.client, owner.id)).canvases[0].nameVersion;
    const renamed = await sendWorldChange(owner.client, me, { op: "renameCanvas", canvas, name: "Dreams" }, base);
    expect(renamed).toMatchObject({ ok: true, answer: { kind: "accepted", nameVersion: expect.any(Number) } });
    const theirs = await sendWorldChange(editor.client, "tab-b" as WriterId, { op: "renameCanvas", canvas, name: "Jun's" }, base);
    expect(theirs).toMatchObject({ ok: true, answer: { kind: "conflict", name: "Dreams" } });
    expect(await sendWorldChange(viewer.client, "tab-v" as WriterId, { op: "renameCanvas", canvas, name: "No" }, base)).toEqual({ ok: true, answer: { kind: "gone" } });
  });

  it("counts questions and reports the shared flag through canvas_stats", async () => {
    await saveItems(owner.client, canvas, "tab-a", [
      { op: "create", id: newId(), kind: "node", createKey: newId(), groups: { text: { fields: { text: "q" } } } },
      { op: "create", id: newId(), kind: "node", createKey: newId(), groups: { type: { fields: { type: "shape" } } } },
    ]);
    const mine = await newCanvas(owner);
    const world = await loadWorld(owner.client, owner.id);
    expect(world.canvases.find((c) => c.id === canvas)).toMatchObject({ shared: true, questionCount: 1 });
    expect(world.canvases.find((c) => c.id === mine)).toMatchObject({ shared: false, questionCount: 0 });
  });

  it("a canvas created through sendWorldChange returns its name version, and a rename based on it lands", async () => {
    const fresh = newCanvasId();
    const created = await sendWorldChange(owner.client, me, { op: "createCanvas", canvas: fresh, placement: { folderId: null, ord: 0, lastOpened: 0, view: FRESH_POSTURE } }, null);
    expect(created).toMatchObject({ ok: true, answer: { kind: "accepted", nameVersion: expect.any(Number) } });
    const base = created.ok && created.answer.kind === "accepted" ? created.answer.nameVersion! : (0 as never);
    // The insert stamps name_ver with no writer, so a rename based on 0 would be refused; the returned version is the base.
    expect(await sendWorldChange(owner.client, me, { op: "renameCanvas", canvas: fresh, name: "Named at once" }, 0 as never)).toMatchObject({ ok: true, answer: { kind: "conflict" } });
    expect(await sendWorldChange(owner.client, me, { op: "renameCanvas", canvas: fresh, name: "Named at once" }, base)).toMatchObject({ ok: true, answer: { kind: "accepted" } });
    expect((await loadWorld(owner.client, owner.id)).canvases.find((c) => c.id === fresh)?.name).toBe("Named at once");
    await sendWorldChange(owner.client, me, { op: "deleteCanvas", canvas: fresh }, null);
  });

  it("creates, leaves and deletes canvases, and a write to a canvas that is not yours is gone", async () => {
    const fresh = newCanvasId();
    const created = await sendWorldChange(owner.client, me, { op: "createCanvas", canvas: fresh, placement: { folderId: null, ord: -10, lastOpened: 5, view: FRESH_POSTURE } }, null);
    expect(created).toEqual({ ok: true, answer: { kind: "accepted", nameVersion: expect.any(Number) } });
    expect((await loadWorld(owner.client, owner.id)).canvases.find((c) => c.id === fresh)).toMatchObject({ role: "owner", placement: { ord: -10, lastOpened: 5 } });

    expect(await sendWorldChange(editor.client, me, { op: "deleteCanvas", canvas: fresh }, null)).toEqual({ ok: true, answer: { kind: "gone" } });
    expect(await sendWorldChange(editor.client, me, { op: "placement", canvas: fresh, patch: { ord: 1 } }, null)).toEqual({ ok: true, answer: { kind: "gone" } });
    expect(await sendWorldChange(editor.client, me, { op: "leaveCanvas", canvas }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    expect((await loadWorld(editor.client, editor.id)).canvases).toEqual([]);
    expect(await sendWorldChange(owner.client, me, { op: "leaveCanvas", canvas }, null)).toEqual({ ok: true, answer: { kind: "gone" } });
    expect(await sendWorldChange(owner.client, me, { op: "deleteCanvas", canvas: fresh }, null)).toEqual({ ok: true, answer: { kind: "accepted" } });
    expect((await loadWorld(owner.client, owner.id)).canvases.some((c) => c.id === fresh)).toBe(false);
  });
});
