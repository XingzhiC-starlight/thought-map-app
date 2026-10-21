import { describe, expect, it } from "vitest";
import { failureOf } from "./failure";
import { parseItemRow, sendAct, type Inbound } from "./items";
import type { CanvasId, CreateKey, NodeId, WriterId } from "./model";

const row = (over: Record<string, unknown> = {}) => ({
  id: "n1",
  kind: "node",
  data: { text: "Why?", x: 1, y: 2, w: 210, h: 88 },
  vers: { text: 5, box: 6 },
  writers: { text: "tab-a", box: "tab-b" },
  ver: 6,
  deleted: false,
  updated_by: "u1",
  ...over,
});

describe("parseItemRow", () => {
  it("stamps each saved group with its version and writer, and leaves unsaved groups absent", () => {
    const parsed = parseItemRow(row()) as Inbound;
    expect(parsed.kind).toBe("node");
    expect(parsed.id).toBe("n1");
    expect(parsed.groups).toEqual({
      text: { value: { text: "Why?" }, version: 5, writer: "tab-a" },
      box: { value: { x: 1, y: 2, w: 210, h: 88 }, version: 6, writer: "tab-b" },
    });
    expect(parsed.life).toBeUndefined();
    expect(parsed.by).toBe("u1");
  });

  it("reads the deletion stamp as life", () => {
    const parsed = parseItemRow(row({ deleted: true, vers: { text: 5, deleted: 9 }, writers: { text: "tab-a", deleted: "tab-c" } })) as Inbound;
    expect(parsed.life).toEqual({ value: true, version: 9, writer: "tab-c" });
  });

  it("defaults missing fields of a saved group (ACCT-024)", () => {
    const parsed = parseItemRow(row({ data: { text: "Why?" }, vers: { text: 1, style: 2 }, writers: { text: "a", style: "a" } })) as Inbound;
    expect(parsed.groups).toMatchObject({ style: { value: { style: { shape: "square", fill: "none" } } } });
  });

  it("is Malformed for a non-object data, an unknown kind, a missing stamp or a bad field (ACCT-063)", () => {
    expect(parseItemRow(row({ data: "nope" }))).toEqual({ malformed: "item n1: data is not an object" });
    expect(parseItemRow(row({ kind: "table" }))).toMatchObject({ malformed: expect.stringContaining("unknown kind") });
    expect(parseItemRow(row({ writers: { text: "a" } }))).toMatchObject({ malformed: expect.stringContaining("box has no writer") });
    expect(parseItemRow(row({ data: { text: 4 } }))).toMatchObject({ malformed: expect.stringContaining("text is not a string") });
    expect(parseItemRow(null)).toMatchObject({ malformed: expect.any(String) });
  });
});

describe("failureOf", () => {
  it("tells a lost session from a failure worth retrying", () => {
    expect(failureOf({ status: 401, message: "x" })).toBe("session");
    expect(failureOf({ code: "PGRST301", message: "JWT expired" })).toBe("session");
    expect(failureOf({ name: "AuthSessionMissingError", message: "Auth session missing!" })).toBe("session");
    expect(failureOf({ status: 503, message: "upstream" })).toBe("retry");
    expect(failureOf(new TypeError("Failed to fetch"))).toBe("retry");
    expect(failureOf({ code: "40P01", message: "deadlock detected" })).toBe("retry");
    expect(failureOf(undefined)).toBe("retry");
  });
});

describe("sendAct", () => {
  it("classifies items_pkey as a raced create carrying the landed row, so the outbox re-sends it", async () => {
    const stored = { id: "n1", kind: "node", data: { text: "Raced" }, vers: { text: 4 }, writers: { text: "tab-a" }, ver: 4, deleted: false };
    const client = {
      rpc: async () => ({ data: [{ id: "n1", accepted: {}, refused: [], reason: "items_pkey", row: stored }], error: null, status: 200 }),
    } as unknown as Parameters<typeof sendAct>[0];
    const outcome = await sendAct(client, "c1" as CanvasId, "tab-a" as WriterId, [
      { op: "create", kind: "node", id: "n1" as NodeId, createKey: "k1" as CreateKey, groups: { text: { text: "Raced" } } },
    ]);
    expect(outcome.ok && outcome.answers[0]).toMatchObject({ kind: "raced", row: { id: "n1", groups: { text: { value: { text: "Raced" }, version: 4 } } } });
  });
});
