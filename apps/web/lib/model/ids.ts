import type { ItemKind } from "./schema";

declare const brand: unique symbol;
/** A primitive the compiler tells apart from others of the same base type. */
export type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type UserId = Brand<string, "UserId">;
/** OM-035: client-minted and unique across all accounts. */
export type CanvasId = Brand<string, "CanvasId">;
export type FolderId = Brand<string, "FolderId">;
/**
 * One per tab, minted fresh at each `startSync` (ACCT-044). A new tab never mints an old one, but it
 * may send under one: a writer id is stored in exactly one place, inside each pending entry, as the
 * writer of that unconfirmed change, and a tab that adopts a dead tab's entries at replay sends them
 * under that writer so the guard's same-writer exemption covers a send whose reply was lost (NEW-73).
 */
export type WriterId = Brand<string, "WriterId">;
/** ACCT-071, FIX-05: minted with an item, re-sent unchanged with every send of its create. */
export type CreateKey = Brand<string, "CreateKey">;
/** A stamp of the global `item_version` sequence. Versions only order saves (ACCT-066). */
export type Version = Brand<number, "Version">;
/** Before any save. A base of NO_VERSION is the server's `null` base (counts as 0). */
export const NO_VERSION = 0 as Version;

declare const itemKind: unique symbol;
/**
 * Item ids are branded with their kind (OM-035: unique per scope). The kind is read off the id, so
 * `set(id, group, value)` accepts only that kind's groups and each group's exact value.
 */
export type ItemId<K extends ItemKind = ItemKind> = string & { readonly [itemKind]: K };
export type NodeId = ItemId<"node">;
export type EdgeId = ItemId<"edge">;
export type DocId = ItemId<"doc">;
export type BlockId = ItemId<"block">;
export type SlideId = ItemId<"slide">;

/** OM-035: at least 122 random bits. The one source of fresh ids and keys. */
export function newId(): string {
  return crypto.randomUUID();
}
export function mint<K extends ItemKind>(kind: K): ItemId<K> {
  void kind;
  return newId() as ItemId<K>;
}
/**
 * NEW-77, amending OM-035 for imports: an id derived from its parts (122 bits of SHA-256, in UUID
 * version 8 form), so every tab and device that imports one card names the same item. Callers
 * include the canvas id among the parts, which keeps derived ids apart from every minted one.
 */
export async function derivedId<K extends ItemKind>(kind: K, ...parts: readonly string[]): Promise<ItemId<K>> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode([kind, ...parts].join("\u0000"))));
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes.subarray(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}` as ItemId<K>;
}
export function newCreateKey(): CreateKey {
  return newId() as CreateKey;
}
/** OM-035: the client mints canvas ids too and passes them to the insert. */
export function newCanvasId(): CanvasId {
  return newId() as CanvasId;
}
export function newFolderId(): FolderId {
  return newId() as FolderId;
}
export function newWriterId(): WriterId {
  return newId() as WriterId;
}
