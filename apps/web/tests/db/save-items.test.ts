import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newId, saveItems, type ItemWrite } from "@/lib/items";
import { FACTORY_PREFERENCES, FRESH_POSTURE, loadWorld } from "@/lib/world";
import { addMember, deleteTestUsers, newCanvas, signedInUser, type TestUser } from "./harness";

let owner: TestUser;
let editor: TestUser;
let viewer: TestUser;
let stranger: TestUser;
let canvas: string;

beforeAll(async () => {
  [owner, editor, viewer, stranger] = await Promise.all([
    signedInUser(),
    signedInUser(),
    signedInUser(),
    signedInUser(),
  ]);
  canvas = await newCanvas(owner);
  await addMember(canvas, editor, "editor");
  await addMember(canvas, viewer, "viewer");
});

afterAll(deleteTestUsers);

type NodeCreate = Extract<ItemWrite<"node">, { op: "create" }>;

const createNode = (id = newId(), createKey = newId(), text = "Why do we sleep?"): NodeCreate => ({
  op: "create",
  id,
  kind: "node",
  createKey,
  groups: { text: { fields: { text } }, box: { fields: { x: 0, y: 0, w: 210, h: 88 } } },
});

async function readItem(user: TestUser, id: string) {
  const { data, error } = await user.client.from("items").select("data, deleted").eq("id", id).single();
  if (error) throw error;
  return data;
}

describe("loading the world", () => {
  it("a new account loads as the empty world with factory preferences", async () => {
    const world = await loadWorld(stranger.client, stranger.id);
    expect(world).toEqual({ canvases: [], folders: [], preferences: FACTORY_PREFERENCES });
  });

  it("each member's world shows a shared canvas once, with their own role, placement and counts", async () => {
    const entry = (role: string) => ({
      id: canvas,
      name: "Untitled canvas",
      nameVersion: expect.any(Number),
      role,
      ink: role === "owner" ? 0 : 1,
      shared: true,
      questionCount: expect.any(Number),
      placement: { folderId: null, ord: 0, lastOpened: 0, view: FRESH_POSTURE },
    });
    expect((await loadWorld(owner.client, owner.id)).canvases).toEqual([entry("owner")]);
    expect((await loadWorld(viewer.client, viewer.id)).canvases).toEqual([entry("viewer")]);
  });
});

describe("save_items", () => {
  it("a create inserts the item whole and stamps every group", async () => {
    const write = createNode();
    const [result] = await saveItems(owner.client, canvas, "tab-a", [write]);
    expect(result.reason).toBeNull();
    expect(Object.keys(result.accepted).sort()).toEqual(["box", "text"]);
    expect(await readItem(editor, write.id)).toEqual({
      data: { text: "Why do we sleep?", x: 0, y: 0, w: 210, h: 88 },
      deleted: false,
    });
  });

  it("a re-sent create with the same key applies only the groups no one has saved since", async () => {
    const write = createNode();
    const [first] = await saveItems(owner.client, canvas, "tab-a", [write]);
    await saveItems(editor.client, canvas, "tab-b", [
      { op: "update", id: write.id, kind: "node", groups: { text: { base: first.accepted.text, fields: { text: "Edited" } } } },
    ]);

    const resend = createNode(write.id, write.createKey, "Original again");
    const [result] = await saveItems(owner.client, canvas, "tab-a2", [resend]);
    expect(result.accepted).toHaveProperty("box");
    expect(result.refused).toEqual(["text"]);
    expect((await readItem(owner, write.id)).data.text).toBe("Edited");
  });

  it("a create that reuses an id with a different key is refused as id taken and the original stands", async () => {
    const write = createNode();
    await saveItems(owner.client, canvas, "tab-a", [write]);
    const [result] = await saveItems(owner.client, canvas, "tab-a", [createNode(write.id, newId(), "Impostor")]);
    expect(result.reason).toBe("id taken");
    expect(result.row?.data.text).toBe("Why do we sleep?");
    expect((await readItem(owner, write.id)).data.text).toBe("Why do we sleep?");
  });

  it("a write based on a stale version is refused when another writer saved the group since", async () => {
    const write = createNode();
    const [created] = await saveItems(owner.client, canvas, "tab-a", [write]);
    const base = created.accepted.text;
    await saveItems(editor.client, canvas, "tab-b", [
      { op: "update", id: write.id, kind: "node", groups: { text: { base, fields: { text: "Jun's title" } } } },
    ]);

    const [stale] = await saveItems(owner.client, canvas, "tab-a", [
      {
        op: "update",
        id: write.id,
        kind: "node",
        groups: { text: { base, fields: { text: "Mei's title" } }, box: { base: created.accepted.box, fields: { x: 40 } } },
      },
    ]);
    expect(stale.reason).toBe("conflict");
    expect(stale.refused).toEqual(["text"]);
    expect(stale.accepted).toHaveProperty("box");
    expect(stale.row?.data).toMatchObject({ text: "Jun's title", x: 40 });
  });

  it("the same writer may save over its own newer version", async () => {
    const write = createNode();
    const [created] = await saveItems(owner.client, canvas, "tab-a", [write]);
    const base = created.accepted.text;
    await saveItems(owner.client, canvas, "tab-a", [
      { op: "update", id: write.id, kind: "node", groups: { text: { base, fields: { text: "One" } } } },
    ]);
    const [again] = await saveItems(owner.client, canvas, "tab-a", [
      { op: "update", id: write.id, kind: "node", groups: { text: { base, fields: { text: "Two" } } } },
    ]);
    expect(again.reason).toBeNull();
    expect((await readItem(owner, write.id)).data.text).toBe("Two");
  });

  it("a deleted item refuses writes except a restore by the writer who deleted it", async () => {
    const write = createNode();
    const [created] = await saveItems(owner.client, canvas, "tab-a", [write]);
    await saveItems(owner.client, canvas, "tab-a", [{ op: "delete", id: write.id, kind: "node" }]);

    const update = { op: "update", id: write.id, kind: "node", groups: { text: { base: created.accepted.text, fields: { text: "Late" } } } } as const;
    expect((await saveItems(editor.client, canvas, "tab-b", [update]))[0].reason).toBe("deleted");
    expect((await saveItems(editor.client, canvas, "tab-b", [{ ...update, op: "restore" }]))[0].reason).toBe("deleted");

    const [restored] = await saveItems(owner.client, canvas, "tab-a", [{ op: "restore", id: write.id, kind: "node", groups: {} }]);
    expect(restored.reason).toBeNull();
    expect((await readItem(owner, write.id)).deleted).toBe(false);
  });

  it("deleting an item someone else already deleted is refused", async () => {
    const write = createNode();
    await saveItems(owner.client, canvas, "tab-a", [write]);
    await saveItems(owner.client, canvas, "tab-a", [{ op: "delete", id: write.id, kind: "node" }]);
    const [again] = await saveItems(editor.client, canvas, "tab-b", [{ op: "delete", id: write.id, kind: "node" }]);
    expect(again.reason).toBe("deleted");
  });

  it("a write that breaks a uniqueness rule is refused alone and the rest of the act lands", async () => {
    const question = newId();
    const section = (id: string): ItemWrite<"block"> => ({
      op: "create",
      id,
      kind: "block",
      createKey: newId(),
      groups: { form: { fields: { kind: "h1", nodeId: question } } },
    });
    const first = section(newId());
    const second = section(newId());
    const node = createNode();
    const results = await saveItems(owner.client, canvas, "tab-a", [first, second, node]);
    expect(results.map((r) => r.reason)).toEqual([null, "one_section_per_question", null]);
  });

  it("a viewer's write is refused as forbidden and stores nothing", async () => {
    const write = createNode();
    const [result] = await saveItems(viewer.client, canvas, "tab-v", [write]);
    expect(result.reason).toBe("forbidden");
    const { data } = await owner.client.from("items").select("id").eq("id", write.id);
    expect(data).toEqual([]);
  });

  it("someone outside the canvas can neither write nor read its items", async () => {
    const [result] = await saveItems(stranger.client, canvas, "tab-s", [createNode()]);
    expect(result.reason).toBe("forbidden");
    const { data } = await stranger.client.from("items").select("id").eq("canvas_id", canvas);
    expect(data).toEqual([]);
  });
});
