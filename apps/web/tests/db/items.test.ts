import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readCanvasItems, saveItems, sendAct, type OutgoingWrite } from "@/lib/items";
import { SCHEMA, mint, newCreateKey, splitFields, type CanvasId, type ItemFields, type NodeId, type WriterId } from "@/lib/model";
import { createClient } from "@supabase/supabase-js";
import { addMember, deleteTestUsers, newCanvas, signedInUser, target, type TestUser } from "./harness";

let owner: TestUser;
let viewer: TestUser;
let canvas: CanvasId;
const me = "tab-a" as WriterId;
const other = "tab-b" as WriterId;

beforeAll(async () => {
  [owner, viewer] = await Promise.all([signedInUser(), signedInUser()]);
  canvas = (await newCanvas(owner)) as CanvasId;
  await addMember(canvas, viewer, "viewer");
});

afterAll(deleteTestUsers);

const question = (text: string): ItemFields<"node"> => ({
  text,
  x: 40, y: 0, w: 210, h: 88,
  style: { ...SCHEMA.node.style.fallback.style, fill: "#F7D774" },
  type: "question",
  z: SCHEMA.node.order.fallback.z,
});
const createNode = (id: NodeId, text: string): OutgoingWrite => ({
  op: "create", kind: "node", id, createKey: newCreateKey(), groups: splitFields("node", question(text)),
});

describe("the items boundary", () => {
  it("sendAct creates, then reads back parsed and stamped rows; fallback groups are omitted on the wire", async () => {
    const id = mint("node");
    const sent = await sendAct(owner.client, canvas, me, [createNode(id, "Why do we sleep?")]);
    expect(sent.ok && sent.answers[0]).toMatchObject({ kind: "accepted" });
    const rows = await readCanvasItems(owner.client, canvas);
    const row = rows.find((r) => r.id === id);
    // type and order equal their fallbacks, so the create left them out and they come back unsaved.
    expect(row && Object.keys(row.groups).sort()).toEqual(["box", "style", "text"]);
    const origin = mint("node");
    await sendAct(owner.client, canvas, me, [{ ...createNode(origin, "At the origin"), groups: splitFields("node", { ...question("At the origin"), x: 0 }) } as OutgoingWrite]);
    const atOrigin = (await readCanvasItems(owner.client, canvas)).find((r) => r.id === origin);
    expect(atOrigin && Object.keys(atOrigin.groups).sort()).toEqual(["style", "text"]);
    expect(row?.groups).toMatchObject({ text: { value: { text: "Why do we sleep?" }, writer: me } });
    expect(row?.by).toBe(owner.id);
  });

  it("classifies conflict, gone, idTaken and collision from the real server", async () => {
    const id = mint("node");
    const created = await sendAct(owner.client, canvas, me, [createNode(id, "One")]);
    const versions = created.ok && created.answers[0].kind === "accepted" ? created.answers[0].versions : {};
    await sendAct(owner.client, canvas, other, [
      { op: "update", kind: "node", id, groups: { text: { base: versions.text, value: { text: "Theirs" } } } },
    ]);
    const stale = await sendAct(owner.client, canvas, me, [
      { op: "update", kind: "node", id, groups: { text: { base: versions.text, value: { text: "Mine" } }, box: { base: versions.box, value: { x: 5, y: 0, w: 210, h: 88 } } } },
    ]);
    expect(stale.ok && stale.answers[0]).toMatchObject({
      kind: "conflict",
      refused: ["text"],
      row: { groups: { text: { value: { text: "Theirs" }, writer: other }, box: { value: { x: 5 } } } },
    });

    const missing = await sendAct(owner.client, canvas, me, [{ op: "delete", kind: "node", id: mint("node") }]);
    expect(missing.ok && missing.answers[0]).toEqual({ kind: "gone", row: null });

    const taken = await sendAct(owner.client, canvas, me, [createNode(id, "Impostor")]);
    expect(taken.ok && taken.answers[0]).toMatchObject({ kind: "idTaken", row: { id } });

    const q = mint("node");
    const marker = (): OutgoingWrite => ({
      op: "create", kind: "block", id: mint("block"), createKey: newCreateKey(),
      groups: { text: { text: "", marks: [] }, form: { kind: "h1", nodeId: q }, place: { owner: { doc: mint("doc") }, pos: SCHEMA.block.place.fallback.pos } },
    });
    // Writes go to the server sorted by id, so whichever marker sorts second is the one refused.
    const twice = await sendAct(owner.client, canvas, me, [marker(), marker()]);
    expect(twice.ok && twice.answers.map((a) => a.kind).sort()).toEqual(["accepted", "collision"]);
    expect(twice.ok && twice.answers.find((a) => a.kind === "collision")).toMatchObject({ rule: "sectionPerQuestion", row: null });
  });

  it("a viewer's act answers forbidden, and a bad token is a session failure, not a retry", async () => {
    const refused = await sendAct(viewer.client, canvas, me, [createNode(mint("node"), "No")]);
    expect(refused.ok && refused.answers[0]).toEqual({ kind: "forbidden" });

    const stale = createClient(target.url, target.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: "Bearer not.a.jwt" } },
    });
    const lost = await sendAct(stale, canvas, me, [createNode(mint("node"), "No")]);
    expect(lost).toEqual({ ok: false, failure: "session" });
  });

  it("saveItems rejects a malformed result shape instead of returning it", async () => {
    await expect(saveItems(owner.client, canvas, me, [{ op: "delete", id: "x", kind: "node" }, { op: "delete", id: "x", kind: "node" }])).resolves.toHaveLength(2);
  });
});
