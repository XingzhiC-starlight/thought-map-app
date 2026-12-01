import type { Inbound, Stamp } from "@/lib/items";
import { NO_VERSION, type GroupOf, type GroupValue, type ItemId, type ItemKind, type UserId, type Version, type WriterId } from "@/lib/model";

// Store-internal. The received layer's record and its one merge. canvas.ts owns the layer; this
// file holds the pure part so it has tests of its own.

/** A received group: the stamp, plus the highest version any other writer has saved it at. */
export interface Known<V> extends Stamp<V> {
  /** Joined on every received row, even when its value loses: max over other writers' versions. */
  readonly foreignSince: Version;
}
export type ItemRecord = {
  [K in ItemKind]: {
    readonly kind: K;
    readonly id: ItemId<K>;
    readonly life: Known<boolean>;
    readonly groups: { readonly [G in GroupOf<K>]?: Known<GroupValue<K, G>> };
    readonly by: UserId | null;
  };
}[ItemKind];

const NEVER_DELETED: Known<boolean> = { value: false, version: NO_VERSION, writer: "" as WriterId, foreignSince: NO_VERSION };

function join<V>(prev: Known<V> | undefined, stamp: Stamp<V> | undefined, mine: (writer: WriterId) => boolean): Known<V> | undefined {
  if (!stamp) return prev;
  const foreign = mine(stamp.writer) ? NO_VERSION : stamp.version;
  const foreignSince = Math.max(prev?.foreignSince ?? NO_VERSION, foreign) as Version;
  // The higher version wins; a tie keeps what was there.
  if (prev && prev.version >= stamp.version) return prev.foreignSince === foreignSince ? prev : { ...prev, foreignSince };
  return { ...stamp, foreignSince };
}

/**
 * The one way the account's copy changes, for loads, live rows, catch-ups and answers alike. Per
 * group the higher version wins. The merge is idempotent, commutative and associative, so a row seen
 * twice, rows out of order, and a live row that overlaps the load all converge. Per-row versions rise
 * in commit order because save_items locks the row before `nextval`.
 */
export function merge(prev: ItemRecord | undefined, row: Inbound, mine: (writer: WriterId) => boolean): ItemRecord {
  const groups: Record<string, Known<unknown>> = { ...(prev?.groups ?? {}) };
  for (const [group, stamp] of Object.entries(row.groups) as [string, Stamp<unknown> | undefined][]) {
    const joined = join(groups[group], stamp, mine);
    if (joined) groups[group] = joined;
  }
  const by = row.by === undefined ? (prev?.by ?? null) : row.by;
  return {
    kind: row.kind,
    id: row.id,
    life: join(prev?.life ?? NEVER_DELETED, row.life, mine) ?? NEVER_DELETED,
    groups,
    by,
  } as ItemRecord;
}

/** The highest version another writer saved any group or the life of the item at. */
export function foreignSinceOf(record: ItemRecord): Version {
  let max = record.life.foreignSince;
  for (const known of Object.values(record.groups) as (Known<unknown> | undefined)[]) {
    if (known && known.foreignSince > max) max = known.foreignSince;
  }
  return max;
}

/** The highest version this tab has received for the item, any writer. */
export function versionOf(record: ItemRecord): Version {
  let max = record.life.version;
  for (const known of Object.values(record.groups) as (Known<unknown> | undefined)[]) {
    if (known && known.version > max) max = known.version;
  }
  return max;
}
