import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CanvasId, DocId, NodeId } from "@/lib/model";
import { loadFiled, saveFiled, type Filed } from "./local";

const CANVAS = "c0ffee00-0000-4000-8000-000000000001" as CanvasId;
const KEY = `thought-map:ideator:filed:${CANVAS}:ideator-local`;

function storage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
}

describe("the archive snapshot (NEW-86)", () => {
  let store: ReturnType<typeof storage>;
  beforeEach(() => {
    store = storage();
    vi.stubGlobal("localStorage", store);
  });
  afterEach(() => vi.unstubAllGlobals());

  const filed: Filed = new Map([
    ["n1" as NodeId, { archive: "a1" as DocId, x: 24, y: -48.5 }],
    ["n2" as NodeId, { archive: "a0" as DocId, x: 0, y: 136 }],
  ]);

  it("reads back what it saved, per canvas and source", () => {
    saveFiled(CANVAS, "ideator-local", filed);
    expect(loadFiled(CANVAS, "ideator-local")).toEqual(filed);
    expect(loadFiled(CANVAS, "other")).toEqual(new Map());
    expect(JSON.parse(store.items.get(KEY)!)).toEqual([
      { id: "n1", archive: "a1", x: 24, y: -48.5 },
      { id: "n2", archive: "a0", x: 0, y: 136 },
    ]);
  });

  it("reads nothing saved, or a value with any malformed entry, as empty", () => {
    expect(loadFiled(CANVAS, "ideator-local")).toEqual(new Map());
    const good = { id: "n1", archive: "a1", x: 24, y: 0 };
    for (const bad of [
      "not json",
      JSON.stringify({ archive: "a1", ids: ["n1"] }),
      JSON.stringify([good, { id: "n2", archive: "a1", x: "24", y: 0 }]),
      JSON.stringify([good, { id: "n2", archive: "a1", x: null, y: 0 }]),
      JSON.stringify([good, { id: "n2", x: 24, y: 0 }]),
      JSON.stringify([good, null]),
    ]) {
      store.items.set(KEY, bad);
      expect(loadFiled(CANVAS, "ideator-local")).toEqual(new Map());
    }
  });

  it("saving an empty snapshot removes the saved value", () => {
    saveFiled(CANVAS, "ideator-local", filed);
    saveFiled(CANVAS, "ideator-local", new Map());
    expect(store.items.has(KEY)).toBe(false);
  });
});
