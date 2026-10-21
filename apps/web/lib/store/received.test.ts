import { describe, expect, it } from "vitest";
import { parseItemRow, type Inbound } from "@/lib/items";
import type { WriterId } from "@/lib/model";
import { foreignSinceOf, merge, versionOf, type ItemRecord } from "./received";

const node = (r: ItemRecord) => (r.kind === "node" ? r : (() => { throw new Error("not a node"); })());

const me = "tab-me";
const mine = (w: WriterId) => w === me;

function row(vers: Record<string, number>, writers: Record<string, string>, data: Record<string, unknown> = {}, deleted = false, by: string | null = "u1"): Inbound {
  const parsed = parseItemRow({ id: "n1", kind: "node", data: { text: "a", x: 0, y: 0, w: 60, h: 36, ...data }, vers, writers, ver: 0, deleted, updated_by: by });
  if ("malformed" in parsed) throw new Error(parsed.malformed);
  return parsed;
}

describe("merge", () => {
  const load = row({ text: 3, box: 4 }, { text: me, box: "tab-b" }, { text: "mine" });
  const live = row({ text: 7 }, { text: "tab-c" }, { text: "theirs" });
  const echo = row({ box: 9 }, { box: me }, { x: 10 });

  it("takes the higher version per group and joins foreignSince from other writers only", () => {
    const r = merge(merge(undefined, load, mine), live, mine);
    expect(node(r).groups.text).toEqual({ value: { text: "theirs" }, version: 7, writer: "tab-c", foreignSince: 7 });
    expect(node(r).groups.box).toMatchObject({ version: 4, writer: "tab-b", foreignSince: 4 });
    const r2 = merge(r, echo, mine);
    expect(node(r2).groups.box).toMatchObject({ version: 9, writer: me, foreignSince: 4 });
  });

  it("is idempotent and order-free", () => {
    const once = merge(merge(undefined, load, mine), live, mine);
    const twice = merge(merge(once, live, mine), load, mine);
    expect(twice).toEqual(once);
    const reversed = merge(merge(undefined, live, mine), load, mine);
    expect(reversed).toEqual(once);
    const three = [load, live, echo];
    const a = three.reduce((r, x) => merge(r, x, mine), undefined as ReturnType<typeof merge> | undefined);
    const b = [...three].reverse().reduce((r, x) => merge(r, x, mine), undefined as ReturnType<typeof merge> | undefined);
    expect(a).toEqual(b);
  });

  it("keeps the previous stamp on a tie, and still joins a losing foreign version", () => {
    const prev = merge(undefined, row({ text: 5 }, { text: me }, { text: "mine" }), mine);
    const stale = row({ text: 2 }, { text: "tab-b" }, { text: "older" });
    const r = merge(prev, stale, mine);
    expect(node(r).groups.text).toEqual({ value: { text: "mine" }, version: 5, writer: me, foreignSince: 2 });
    const same = merge(prev, row({ text: 5 }, { text: "tab-x" }, { text: "other" }), mine);
    expect(node(same).groups.text?.value).toEqual({ text: "mine" });
  });

  it("tracks life from the deletion stamp, keeps by, and reports item-wide versions", () => {
    const alive = merge(undefined, load, mine);
    expect(alive.life).toMatchObject({ value: false, version: 0 });
    const gone = merge(alive, row({ text: 3, deleted: 11 }, { text: me, deleted: "tab-b" }, {}, true, "u2"), mine);
    expect(gone.life).toEqual({ value: true, version: 11, writer: "tab-b", foreignSince: 11 });
    expect(gone.by).toBe("u2");
    expect(versionOf(gone)).toBe(11);
    expect(foreignSinceOf(gone)).toBe(11);
    expect(foreignSinceOf(alive)).toBe(4);
    const noBy = merge(gone, row({ text: 3 }, { text: me }, {}, false, null), mine);
    expect(noBy.by).toBeNull();
  });
});
