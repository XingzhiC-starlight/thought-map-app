import { describe, expect, it } from "vitest";
import { readArchive, writeArchive, type Archive, type ArchiveItem } from "./file";

const question: ArchiveItem = { id: "q", kind: "node", groups: ["text", "box"], data: { text: "Where do we sleep?", x: 4, y: 8, w: 210, h: 88 } };
const archive: Archive = {
  folders: [{ id: "f", name: "Travel" }],
  canvases: [
    { name: "Trip plan", folderId: "f", items: [question, { id: "a", kind: "block", groups: ["text", "form", "place"], data: { text: "In a tent", marks: [], kind: "p", owner: { answerOf: "q" }, pos: "V" } }] },
    { name: "", folderId: null, items: [] },
  ],
};
const file = writeArchive(archive, new Date("2026-12-22T15:07:00Z"));
/** The file with something in it changed. */
const edited = (change: (raw: Record<string, never> & { canvases: { items: Record<string, unknown>[]; folderId: unknown }[] }) => void) => {
  const raw = JSON.parse(file);
  change(raw);
  return readArchive(JSON.stringify(raw));
};

describe("a backup file", () => {
  it("reads back as it was written", () => {
    expect(readArchive(file)).toEqual(archive);
    expect(JSON.parse(file)).toMatchObject({ app: "thought-map", format: 1, exportedAt: "2026-12-22T15:07:00.000Z" });
  });

  it("is refused as foreign when another app made it, or when it is no JSON at all", () => {
    expect(readArchive('{"app":"other","format":1}')).toBe("foreign");
    expect(readArchive("[]")).toBe("foreign");
    expect(readArchive("null")).toBe("foreign");
    expect(readArchive("a shopping list")).toBe("foreign");
    expect(readArchive("")).toBe("foreign");
  });

  it("is refused as newer when a later format wrote it, whatever that holds", () => {
    expect(readArchive('{"app":"thought-map","format":2,"boards":[]}')).toBe("newer");
  });

  it("is refused as damaged when it was cut short", () => {
    expect(readArchive(file.slice(0, -40))).toBe("damaged");
  });

  it.each<[string, (item: Record<string, unknown>) => void]>([
    ["no id", (i) => delete i.id],
    ["an unknown kind", (i) => (i.kind = "sticker")],
    ["data that is no object", (i) => (i.data = "text")],
    ["a field of the wrong type", (i) => (i.data = { text: 7 })],
    ["no groups", (i) => delete i.groups],
    ["groups that are no names", (i) => (i.groups = [1])],
    ["another item's id", (i) => (i.id = "a")],
  ])("is refused as damaged for one item with %s", (_, change) => {
    expect(edited((raw) => change(raw.canvases[0].items[0]))).toBe("damaged");
  });

  it("is refused as damaged for a canvas in a folder the file doesn't have, or with no items", () => {
    expect(edited((raw) => (raw.canvases[0].folderId = "gone"))).toBe("damaged");
    expect(edited((raw) => delete (raw.canvases[1] as Partial<(typeof raw.canvases)[0]>).items)).toBe("damaged");
  });
});
