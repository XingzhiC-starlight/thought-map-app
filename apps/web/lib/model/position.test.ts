import { describe, expect, it } from "vitest";
import { comparePositions, keyBetween, keysBetween, type PositionKey } from "./position";

const k = (s: string) => s as PositionKey;

describe("position keys", () => {
  it("picks a key strictly between its neighbours and never ends in 0", () => {
    const first = keyBetween(null, null);
    const after = keyBetween(first, null);
    const before = keyBetween(null, first);
    const mid = keyBetween(before, after);
    expect(before < first && first < after).toBe(true);
    expect(before < mid && mid < after).toBe(true);
    for (const key of [first, after, before, mid]) expect(key.endsWith("0")).toBe(false);
  });

  it("always finds room between two different keys, however close", () => {
    expect(keyBetween(k("V"), k("W"))).toMatch(/^V/);
    expect(keyBetween(k("V"), k("V1")) > "V").toBe(true);
    expect(keyBetween(k("V"), k("V1")) < "V1").toBe(true);
    expect(keyBetween(k("z"), null) > "z").toBe(true);
    expect(keyBetween(null, k("1")) < "1").toBe(true);
    let a = keyBetween(null, null);
    const b = keyBetween(a, null);
    for (let i = 0; i < 200; i++) {
      const next = keyBetween(a, b);
      expect(a < next && next < b).toBe(true);
      a = next;
    }
  });

  it("refuses neighbours out of order", () => {
    expect(() => keyBetween(k("W"), k("V"))).toThrow();
    expect(() => keyBetween(k("V"), k("V"))).toThrow();
  });

  it("keysBetween gives ascending keys inside the gap", () => {
    const keys = keysBetween(k("A"), k("B"), 7);
    expect(keys).toHaveLength(7);
    for (let i = 0; i < keys.length; i++) {
      expect(keys[i] > "A" && keys[i] < "B").toBe(true);
      if (i > 0) expect(keys[i - 1] < keys[i]).toBe(true);
    }
    expect(keysBetween(null, null, 0)).toEqual([]);
  });

  it("orders by key, then by id", () => {
    expect(comparePositions(k("A"), "x", k("B"), "a")).toBe(-1);
    expect(comparePositions(k("B"), "a", k("A"), "x")).toBe(1);
    expect(comparePositions(k("A"), "a", k("A"), "b")).toBe(-1);
    expect(comparePositions(k("A"), "a", k("A"), "a")).toBe(0);
  });
});
