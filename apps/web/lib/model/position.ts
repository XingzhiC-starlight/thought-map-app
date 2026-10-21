import type { Brand } from "./ids";

/**
 * OM-041, NEW-30: order is carried by position keys, not array indexes. A key is a base-62
 * fractional string chosen between its neighbours' keys when the item is placed; ties break by id.
 * Placing, moving or removing one item never rewrites another's key, so the scheme never rebalances.
 *
 * A key reads as the digits after the point of a base-62 fraction, and keys compare as plain
 * strings because the alphabet is in ASCII order. No key ends in "0", so every fraction has one
 * spelling and there is always room between two different keys.
 */
export type PositionKey = Brand<string, "PositionKey">;

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BASE = ALPHABET.length;

function digit(key: string, i: number): number {
  if (i >= key.length) return 0;
  const d = ALPHABET.indexOf(key[i]);
  if (d < 0) throw new Error(`not a position key: ${key}`);
  return d;
}

/** A string strictly between `a` and `b`, where "" as `b` is the open end above every key. */
function between(a: string, b: string): string {
  let prefix = "";
  for (let i = 0; ; i++) {
    const da = digit(a, i);
    const db = b === "" ? BASE : i < b.length ? digit(b, i) : -1;
    if (db === -1) throw new Error(`position keys out of order: ${a} ${b}`);
    if (da === db) {
      prefix += ALPHABET[da];
      continue;
    }
    if (db - da > 1) return prefix + ALPHABET[Math.floor((da + db) / 2)];
    // db is da + 1: keep a's digit and go above a's tail, which stays below b.
    return prefix + ALPHABET[da] + between(a.slice(i + 1), "");
  }
}

/** A key strictly between two keys; `null` means the open end (first or last slot). */
export function keyBetween(before: PositionKey | null, after: PositionKey | null): PositionKey {
  const a = before ?? "";
  if (after !== null && a >= after) throw new Error(`position keys out of order: ${a} ${after}`);
  return between(a, after ?? "") as PositionKey;
}

/** `count` ascending keys between two keys, for compile, paste and multi-row moves. */
export function keysBetween(before: PositionKey | null, after: PositionKey | null, count: number): PositionKey[] {
  if (count <= 0) return [];
  const half = Math.floor(count / 2);
  const middle = keyBetween(before, after);
  return [...keysBetween(before, middle, half), middle, ...keysBetween(middle, after, count - half - 1)];
}

/** OM-041: by key, then by id. */
export function comparePositions(a: PositionKey, aId: string, b: PositionKey, bId: string): number {
  if (a !== b) return a < b ? -1 : 1;
  if (aId !== bId) return aId < bId ? -1 : 1;
  return 0;
}
