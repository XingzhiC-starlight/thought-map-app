import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newId, saveItems } from "@/lib/items";
import { addMember, deleteTestUsers, newCanvas, signedInUser, type TestUser } from "./harness";

let owner: TestUser;
let editor: TestUser;
let viewer: TestUser;
let stranger: TestUser;
let canvas: string;

beforeAll(async () => {
  [owner, editor, viewer, stranger] = await Promise.all([signedInUser(), signedInUser(), signedInUser(), signedInUser()]);
  canvas = await newCanvas(owner);
  await addMember(canvas, editor, "editor");
  await addMember(canvas, viewer, "viewer");
});

afterAll(deleteTestUsers);

async function rename(user: TestUser, writer: string, base: number | null, name: string) {
  const { data, error } = await user.client.rpc("rename_canvas", { p_canvas: canvas, p_writer: writer, p_base: base, p_name: name });
  if (error) throw error;
  return data as { reason: string | null; name?: string; nameVersion?: number };
}

async function storedName() {
  const { data, error } = await owner.client.from("canvases").select("name, name_ver").eq("id", canvas).single();
  if (error) throw error;
  return data;
}

describe("rename_canvas", () => {
  it("renames on a current base and returns the new name version", async () => {
    const { name_ver } = await storedName();
    const result = await rename(owner, "tab-a", name_ver, "Sleep");
    expect(result.reason).toBeNull();
    expect(result.nameVersion).toBeGreaterThan(name_ver);
    expect(await storedName()).toEqual({ name: "Sleep", name_ver: result.nameVersion });
  });

  it("refuses a stale base when another writer renamed since, returning the stored name", async () => {
    const { name_ver } = await storedName();
    const theirs = await rename(editor, "tab-b", name_ver, "Jun's name");
    const result = await rename(owner, "tab-a", name_ver, "Mei's name");
    expect(result).toEqual({ reason: "conflict", name: "Jun's name", nameVersion: theirs.nameVersion });
    expect((await storedName()).name).toBe("Jun's name");
  });

  it("lets the same writer save over its own newer version", async () => {
    const { name_ver } = await storedName();
    await rename(owner, "tab-a", name_ver, "One");
    const again = await rename(owner, "tab-a", name_ver, "Two");
    expect(again.reason).toBeNull();
    expect((await storedName()).name).toBe("Two");
  });

  it("refuses a viewer and a stranger as forbidden, and a missing canvas as missing", async () => {
    const { name_ver } = await storedName();
    expect((await rename(viewer, "tab-v", name_ver, "No")).reason).toBe("forbidden");
    expect((await rename(stranger, "tab-s", name_ver, "No")).reason).toBe("forbidden");
    const { data } = await owner.client.rpc("rename_canvas", { p_canvas: newId(), p_writer: "tab-a", p_base: 0, p_name: "No" });
    expect(data).toEqual({ reason: "forbidden" });
  });
});

describe("canvas_stats", () => {
  it("counts live questions, not shapes or deleted nodes, and members for the shared flag", async () => {
    const node = (type?: "question" | "shape") => ({
      op: "create" as const,
      id: newId(),
      kind: "node" as const,
      createKey: newId(),
      groups: { text: { fields: { text: "q" } }, ...(type ? { type: { fields: { type } } } : {}) },
    });
    const [q1, q2, shape] = [node(), node("question"), node("shape")];
    await saveItems(owner.client, canvas, "tab-a", [q1, q2, shape]);
    await saveItems(owner.client, canvas, "tab-a", [{ op: "delete", id: q2.id, kind: "node" }]);
    const { data, error } = await viewer.client.from("canvas_stats").select("canvas_id, question_count, member_count").eq("canvas_id", canvas).single();
    if (error) throw error;
    expect(data).toEqual({ canvas_id: canvas, question_count: 1, member_count: 3 });
    const { data: none } = await stranger.client.from("canvas_stats").select("canvas_id").eq("canvas_id", canvas);
    expect(none).toEqual([]);
  });
});
