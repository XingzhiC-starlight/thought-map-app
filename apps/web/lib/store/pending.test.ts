import { afterEach, describe, expect, it } from "vitest";
import type { CanvasId, UserId, WriterId } from "@/lib/model";
import { MemoryStore, openPendingStore, parseEntry, type PendingEntry, type PendingStore, type Seq } from "./pending";

const u1 = "u1" as UserId;
const u2 = "u2" as UserId;
const c1 = "c1" as CanvasId;
const w = "tab-a" as WriterId;

const entry = (over: Partial<PendingEntry> = {}): PendingEntry => ({
  user: u1, scope: c1, item: "n1", group: "text", writer: w, seq: 1 as Seq,
  body: { op: "update", kind: "node", base: 0 as never, value: { text: "a" } },
  ...over,
});

const opened: PendingStore[] = [];
afterEach(() => {
  for (const s of opened.splice(0)) s.close();
});

async function stores(): Promise<PendingStore[]> {
  const idb = await openPendingStore(`test-${crypto.randomUUID()}`);
  opened.push(idb);
  return [idb, new MemoryStore()];
}

describe("the pending store", () => {
  it("opens IndexedDB (fake-indexeddb) as durable", async () => {
    const [idb, memory] = await stores();
    expect(idb.durable).toBe(true);
    expect(memory.durable).toBe(false);
  });

  it("writes, loads by user and scope, and a whole-item entry replaces group entries in one transaction", async () => {
    for (const store of await stores()) {
      await store.write([entry(), entry({ group: "box", seq: 2 as Seq }), entry({ user: u2, item: "x" })], []);
      expect((await store.load(u1)).map((e) => e.group).sort()).toEqual(["box", "text"]);
      expect(await store.load(u1, "c2" as CanvasId)).toEqual([]);
      const whole = entry({ group: "*", seq: 3 as Seq, body: { op: "delete", kind: "node" } });
      await store.write([whole], [{ user: u1, scope: c1, item: "n1", group: "text", writer: w, seq: 1 as Seq }, { user: u1, scope: c1, item: "n1", group: "box", writer: w, seq: 2 as Seq }]);
      expect(await store.load(u1, c1)).toEqual([whole]);
    }
  });

  it("clears only while writer and seq still match (ACCT-072)", async () => {
    for (const store of await stores()) {
      await store.write([entry({ seq: 5 as Seq })], []);
      await store.clear([{ user: u1, scope: c1, item: "n1", group: "text", writer: w, seq: 4 as Seq }]);
      expect(await store.load(u1)).toHaveLength(1);
      await store.clear([{ user: u1, scope: c1, item: "n1", group: "text", writer: "tab-b" as WriterId, seq: 5 as Seq }]);
      expect(await store.load(u1)).toHaveLength(1);
      await store.clear([{ user: u1, scope: c1, item: "n1", group: "text", writer: w, seq: 5 as Seq }]);
      expect(await store.load(u1)).toEqual([]);
      await store.clear([{ user: u1, scope: c1, item: "n1", group: "text", writer: w, seq: 5 as Seq }]);
    }
  });

  it("purge keeps one user's entries, or none (ACCT-061, ACCT-074)", async () => {
    for (const store of await stores()) {
      await store.write([entry(), entry({ user: u2 }), entry({ user: "u0" as UserId })], []);
      await store.purge(u1);
      expect(await store.load(u2)).toEqual([]);
      expect(await store.load("u0" as UserId)).toEqual([]);
      expect(await store.load(u1)).toHaveLength(1);
      await store.purge(null);
      expect(await store.load(u1)).toEqual([]);
    }
  });

  describe("purge with a guest whose canvases moved into the account (ACCT-037)", () => {
    const guest = "guest" as UserId;
    const text = (e: PendingEntry) => (e.body as unknown as { value: { text: string } }).value.text;
    const typed = (over: Partial<PendingEntry>, value: string) => entry({ ...over, body: { op: "update", kind: "node", base: 0 as never, value: { text: value } } });

    it("hands the guest's entries to the account, and doing it again changes nothing", async () => {
      for (const store of await stores()) {
        const theirs = [entry({ user: guest }), entry({ user: guest, scope: "world", item: `create:${c1}`, group: "*", body: { op: "record", base: null, change: { op: "createCanvas", canvas: c1 } } as never })];
        await store.write([...theirs, entry({ user: u2 })], []);
        await store.purge(u1, guest);
        const moved = await store.load(u1);
        expect(moved.map((e) => e.item).sort()).toEqual([`create:${c1}`, "n1"]);
        expect(moved.find((e) => e.item === "n1")).toEqual(entry());
        expect(await store.load(guest)).toEqual([]);
        expect(await store.load(u2)).toEqual([]);
        await store.purge(u1, guest);
        expect(await store.load(u1)).toEqual(moved);
      }
    });

    it("keeps the newer of two entries for the same thing, whichever way round they arrived", async () => {
      for (const store of await stores()) {
        // A tab still open as the guest wrote again after the first boot had moved its earlier entry.
        await store.write([typed({ seq: 4 as Seq }, "earlier"), typed({ user: guest, seq: 9 as Seq }, "later")], []);
        await store.purge(u1, guest);
        expect((await store.load(u1)).map(text)).toEqual(["later"]);
        await store.write([typed({ user: guest, seq: 5 as Seq }, "old again")], []);
        await store.purge(u1, guest);
        expect((await store.load(u1)).map(text)).toEqual(["later"]);
        // Another tab's change, made as the account: it came after the guest was gone.
        await store.write([typed({ writer: "tab-b" as WriterId, seq: 1 as Seq }, "as the account"), typed({ user: guest, seq: 99 as Seq }, "as the guest")], []);
        await store.purge(u1, guest);
        expect((await store.load(u1)).map(text)).toEqual(["as the account"]);
      }
    });

    it("leaves the guest's preferences behind", async () => {
      for (const store of await stores()) {
        await store.write([entry({ user: guest, scope: "world", item: "preferences", group: "*", body: { op: "record", base: null, change: { op: "preferences", patch: {} } } as never })], []);
        expect(await store.load(guest)).toHaveLength(1);
        await store.purge(u1, guest);
        expect(await store.load(u1)).toEqual([]);
      }
    });
  });

  it("remove drops the named entries, and an unreadable entry is dropped at load", async () => {
    for (const store of await stores()) {
      await store.write([entry(), entry({ item: "n2" })], []);
      await store.remove([entry()]);
      expect((await store.load(u1)).map((e) => e.item)).toEqual(["n2"]);
    }
    expect(parseEntry({ user: "u", scope: "s", item: "i", group: "g", writer: "w", seq: 1, body: { op: "fly" } })).toBeNull();
    expect(parseEntry({ user: "u", scope: "s", item: "i", group: "g", writer: "w", seq: "1", body: { op: "delete", kind: "node" } })).toBeNull();
    expect(parseEntry(entry())).toEqual(entry());
  });
});
