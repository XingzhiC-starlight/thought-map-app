import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newId, saveItems, type ItemWrite } from "@/lib/items";
import type { Version } from "@/lib/model";
import { deleteTestUsers, newCanvas, signedInUser, type TestUser } from "./harness";

// The server facts the store's replay builds on (rationale.md, decision 3 and NEW-73). If one of
// these fails, the writer-adoption design is wrong, not the test.

let owner: TestUser;
let canvas: string;

beforeAll(async () => {
  owner = await signedInUser();
  canvas = await newCanvas(owner);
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

const textUpdate = (id: string, base: Version, text: string): ItemWrite<"node"> => ({
  op: "update",
  id,
  kind: "node",
  groups: { text: { base, fields: { text } } },
});

describe("replaying the pending store", () => {
  it("an old base sent again under the writer that saved since is accepted (the lost-reply replay)", async () => {
    const write = createNode();
    const [created] = await saveItems(owner.client, canvas, "tab-a", [write]);
    const base = created.accepted.text;

    // The write lands, but its reply is lost: the pending entry keeps base and the old writer.
    const [landed] = await saveItems(owner.client, canvas, "tab-a", [textUpdate(write.id, base, "Edited")]);
    expect(landed.reason).toBeNull();
    expect(landed.accepted.text).toBeGreaterThan(base);

    // After a reload the new tab adopts the entry and sends it under the original writer: accepted.
    const [replayed] = await saveItems(owner.client, canvas, "tab-a", [textUpdate(write.id, base, "Edited")]);
    expect(replayed.reason).toBeNull();
    expect(replayed.accepted.text).toBeGreaterThan(landed.accepted.text);

    // The same entry under the new tab's own writer would be refused: that is why replay adopts.
    const [refused] = await saveItems(owner.client, canvas, "tab-a2", [textUpdate(write.id, base, "Edited")]);
    expect(refused.reason).toBe("conflict");
    expect(refused.refused).toEqual(["text"]);
  });

  it("a re-sent create whose group its own writer updated since is refused for that group", async () => {
    const write = createNode();
    const [created] = await saveItems(owner.client, canvas, "tab-a", [write]);
    await saveItems(owner.client, canvas, "tab-a", [textUpdate(write.id, created.accepted.text, "Edited")]);

    // The re-send test ignores the writer (core.sql: vers[g] <> create_ver), so the creator's own
    // later edit makes the group stale. The store must send the follow-up as an update instead.
    const [resent] = await saveItems(owner.client, canvas, "tab-a", [createNode(write.id, write.createKey, "Original again")]);
    expect(resent.reason).toBe("conflict");
    expect(resent.refused).toEqual(["text"]);
    expect(resent.accepted).toHaveProperty("box");
    expect(resent.row?.data.text).toBe("Edited");
  });

  it("a delete of a row that never existed answers missing (the ACCT-013 no-op)", async () => {
    const [result] = await saveItems(owner.client, canvas, "tab-a", [{ op: "delete", id: newId(), kind: "node" }]);
    expect(result.reason).toBe("missing");
    expect(result.accepted).toEqual({});
    expect(result.row).toBeNull();
  });

  it("both uniqueness rules refuse by their index names, which the client keys on", async () => {
    const question = newId();
    const section = (): ItemWrite<"block"> => ({
      op: "create",
      id: newId(),
      kind: "block",
      createKey: newId(),
      groups: { form: { fields: { kind: "h1", nodeId: question } } },
    });
    const arrow = (): ItemWrite<"edge"> => ({
      op: "create",
      id: newId(),
      kind: "edge",
      createKey: newId(),
      groups: { ends: { fields: { a: "n1", aAnchor: "right", b: "n2", bAnchor: "left", pairKey: "n1:right|n2:left" } } },
    });
    const results = await saveItems(owner.client, canvas, "tab-a", [section(), section(), arrow(), arrow()]);
    expect(results.map((r) => r.reason)).toEqual([null, "one_section_per_question", null, "one_arrow_per_pair"]);
  });
});
