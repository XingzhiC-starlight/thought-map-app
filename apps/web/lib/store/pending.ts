import type { Brand, CanvasId, CreateKey, GroupName, ItemKind, JsonObject, UserId, Version, WriterId } from "@/lib/model";
import { isItemKind } from "@/lib/model";

// Store-internal. The one module that knows the IndexedDB layout. Values are stored encoded with
// SCHEMA and parsed back with the same codecs by the outbox, because IndexedDB is a boundary too
// (an older app version may have written it).

/** Per tab, rising. With the writer it names one unconfirmed state of one group. */
export type Seq = Brand<number, "Seq">;

/**
 * ACCT-070: one entry per user, scope, item and group, holding the latest unconfirmed state and the
 * base of the first unconfirmed change, never a history. `scope` is the canvas id for items; the
 * workspace records use the scope "world" and the items `preferences`, `placement:<canvas>`,
 * `folder:<id>` and `canvas:<id>`. A whole-item entry (a create, a deletion or a restore) uses
 * the group "*" and replaces the item's group entries in the same transaction (ACCT-071).
 */
export interface PendingEntry {
  readonly user: UserId;
  readonly scope: CanvasId | "world";
  readonly item: string;
  readonly group: GroupName | "*" | string;
  /**
   * The writer whose change this is. A replay sends the entry under it, so a send that landed but
   * whose reply was lost is this writer's own save and the guard exempts it (NEW-73).
   */
  readonly writer: WriterId;
  readonly seq: Seq;
  readonly body: EntryBody;
}
export type EntryBody =
  /** ACCT-071: the item whole, every group, fallbacks included. */
  | { readonly op: "create"; readonly kind: ItemKind; readonly createKey: CreateKey; readonly groups: { readonly [group: string]: JsonObject } }
  | { readonly op: "update"; readonly kind: ItemKind; readonly base: Version; readonly value: JsonObject }
  | { readonly op: "delete"; readonly kind: ItemKind }
  | { readonly op: "restore"; readonly kind: ItemKind }
  /** A workspace record (ACCT-010, ACCT-052, ACCT-062): a plain upsert or delete, or a guarded rename. */
  | { readonly op: "record"; readonly change: JsonObject; readonly base: Version | null };
/** What a send carried, so its answer can clear exactly that state and nothing newer (ACCT-072). */
export interface SentMark {
  readonly user: UserId;
  readonly scope: CanvasId | "world";
  readonly item: string;
  readonly group: string;
  readonly writer: WriterId;
  readonly seq: Seq;
}
export interface PendingStore {
  /** False when IndexedDB is unavailable; the store then lives in memory (ACCT-076). */
  readonly durable: boolean;
  /** This user's entries, parsed; an unparseable entry is dropped and logged. */
  load(user: UserId, scope?: CanvasId | "world"): Promise<readonly PendingEntry[]>;
  /** ACCT-071: one readwrite transaction. */
  write(puts: readonly PendingEntry[], removes: readonly SentMark[]): Promise<void>;
  /** ACCT-072: removes each entry only while its writer and seq still match. Idempotent. */
  clear(sent: readonly SentMark[]): Promise<void>;
  /** ACCT-073, ACCT-065: drop entries the server will never take. */
  remove(entries: readonly PendingEntry[]): Promise<void>;
  /**
   * ACCT-061, ACCT-074: keep only `keep`'s entries; `null` empties the store. ACCT-037: `movedFrom` is a guest
   * whose canvases are now `keep`'s, so its entries become `keep`'s first, in the same transaction: an entry
   * another tab writes for the guest meanwhile is either moved or left for the next boot, never deleted.
   */
  purge(keep: UserId | null, movedFrom?: UserId | null): Promise<void>;
  close(): void;
}

const DB_NAME = "thought-map-pending";
const STORE = "entries";
const KEY_PATH = ["user", "scope", "item", "group"];

type Key = readonly [string, string, string, string];
const keyOf = (e: { user: string; scope: string; item: string; group: string }): Key => [e.user, e.scope, e.item, e.group];

/**
 * ACCT-037: whether a guest's entry takes the account's place of the same key, where `held` may already be. A change made
 * as the account came later and stands; the guest's own earlier state gives way. The account keeps its own preferences.
 */
const follows = (entry: PendingEntry, held: PendingEntry | null): boolean =>
  entry.item !== "preferences" && (held === null || (held.writer === entry.writer && held.seq < entry.seq));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parseBody(raw: unknown): EntryBody | null {
  if (!isObject(raw) || typeof raw.op !== "string") return null;
  switch (raw.op) {
    case "create":
      return isItemKind(raw.kind) && typeof raw.createKey === "string" && isObject(raw.groups) && Object.values(raw.groups).every(isObject)
        ? (raw as unknown as EntryBody)
        : null;
    case "update":
      return isItemKind(raw.kind) && typeof raw.base === "number" && isObject(raw.value) ? (raw as unknown as EntryBody) : null;
    case "delete":
    case "restore":
      return isItemKind(raw.kind) ? (raw as unknown as EntryBody) : null;
    case "record":
      return isObject(raw.change) && (raw.base === null || typeof raw.base === "number") ? (raw as unknown as EntryBody) : null;
    default:
      return null;
  }
}

/** The shape check at the IndexedDB boundary; group values are parsed later with SCHEMA by the outbox. */
export function parseEntry(raw: unknown): PendingEntry | null {
  if (!isObject(raw)) return null;
  const { user, scope, item, group, writer, seq, body } = raw;
  if ([user, scope, item, group, writer].some((v) => typeof v !== "string") || typeof seq !== "number") return null;
  const parsed = parseBody(body);
  return parsed ? ({ user, scope, item, group, writer, seq, body: parsed } as PendingEntry) : null;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function parseAll(raws: unknown[]): PendingEntry[] {
  const out: PendingEntry[] = [];
  for (const raw of raws) {
    const entry = parseEntry(raw);
    if (entry) out.push(entry);
    else console.error("Dropped an unreadable pending entry", raw);
  }
  return out;
}

class IndexedDbStore implements PendingStore {
  readonly durable = true;
  constructor(private readonly db: IDBDatabase) {}

  async load(user: UserId, scope?: CanvasId | "world"): Promise<readonly PendingEntry[]> {
    const range = scope === undefined ? IDBKeyRange.bound([user], [user, "￿"]) : IDBKeyRange.bound([user, scope], [user, scope, "￿"]);
    const raws = await request(this.db.transaction(STORE, "readonly").objectStore(STORE).getAll(range));
    return parseAll(raws);
  }
  async write(puts: readonly PendingEntry[], removes: readonly SentMark[]): Promise<void> {
    const tx = this.db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const mark of removes) store.delete(keyOf(mark) as unknown as IDBValidKey);
    for (const entry of puts) store.put(entry);
    await done(tx);
  }
  async clear(sent: readonly SentMark[]): Promise<void> {
    if (sent.length === 0) return;
    const tx = this.db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const mark of sent) {
      const req = store.get(keyOf(mark) as unknown as IDBValidKey);
      req.onsuccess = () => {
        const entry = parseEntry(req.result);
        if (entry && entry.writer === mark.writer && entry.seq === mark.seq) store.delete(keyOf(mark) as unknown as IDBValidKey);
      };
    }
    await done(tx);
  }
  async remove(entries: readonly PendingEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const tx = this.db.transaction(STORE, "readwrite");
    for (const entry of entries) tx.objectStore(STORE).delete(keyOf(entry) as unknown as IDBValidKey);
    await done(tx);
  }
  async purge(keep: UserId | null, movedFrom: UserId | null = null): Promise<void> {
    const tx = this.db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    if (keep !== null && movedFrom !== null) {
      for (const entry of parseAll(await request(store.getAll(IDBKeyRange.bound([movedFrom], [movedFrom, "￿"]))))) {
        const moved = { ...entry, user: keep };
        if (follows(entry, parseEntry(await request(store.get(keyOf(moved) as unknown as IDBValidKey))))) store.put(moved);
      }
    }
    if (keep === null) store.clear();
    else {
      store.delete(IDBKeyRange.upperBound([keep], true));
      store.delete(IDBKeyRange.lowerBound([keep, "￿"], true));
    }
    await done(tx);
  }
  close(): void {
    this.db.close();
  }
}

/** ACCT-076: the same store in memory, for a browser that refuses IndexedDB. */
export class MemoryStore implements PendingStore {
  readonly durable = false;
  readonly #entries = new Map<string, PendingEntry>();
  readonly #key = (k: { user: string; scope: string; item: string; group: string }) => keyOf(k).join("\u0000");

  async load(user: UserId, scope?: CanvasId | "world"): Promise<readonly PendingEntry[]> {
    return [...this.#entries.values()].filter((e) => e.user === user && (scope === undefined || e.scope === scope));
  }
  async write(puts: readonly PendingEntry[], removes: readonly SentMark[]): Promise<void> {
    for (const mark of removes) this.#entries.delete(this.#key(mark));
    for (const entry of puts) this.#entries.set(this.#key(entry), entry);
  }
  async clear(sent: readonly SentMark[]): Promise<void> {
    for (const mark of sent) {
      const entry = this.#entries.get(this.#key(mark));
      if (entry && entry.writer === mark.writer && entry.seq === mark.seq) this.#entries.delete(this.#key(mark));
    }
  }
  async remove(entries: readonly PendingEntry[]): Promise<void> {
    for (const entry of entries) this.#entries.delete(this.#key(entry));
  }
  async purge(keep: UserId | null, movedFrom: UserId | null = null): Promise<void> {
    if (keep !== null && movedFrom !== null) {
      for (const entry of await this.load(movedFrom)) {
        const moved = { ...entry, user: keep };
        if (follows(entry, this.#entries.get(this.#key(moved)) ?? null)) this.#entries.set(this.#key(moved), moved);
      }
    }
    for (const [key, entry] of this.#entries) if (keep === null || entry.user !== keep) this.#entries.delete(key);
  }
  close(): void {}
}

/**
 * ACCT-076 after opening: the first failure of the store (quota exceeded, a dropped or closed connection)
 * moves the engine to memory for the rest of the session, as if the store had been refused at the start.
 * The failed call is retried on the memory store, so a send is never left half-applied. `durable` turns
 * false, which arms the leave-page prompt for every pending change (ACCT-042).
 */
export function degrading(store: PendingStore): PendingStore {
  let inner = store;
  const degrade = (cause: unknown) => {
    if (inner instanceof MemoryStore) return;
    console.error("The pending store failed; changes wait in memory from here on", cause);
    try {
      inner.close();
    } catch {
      // closing a broken connection may itself throw; nothing to do
    }
    inner = new MemoryStore();
  };
  const guarded = <A extends unknown[], R>(call: (s: PendingStore, ...args: A) => Promise<R>) => {
    return async (...args: A): Promise<R> => {
      try {
        return await call(inner, ...args);
      } catch (cause) {
        degrade(cause);
        return call(inner, ...args);
      }
    };
  };
  return {
    get durable() {
      return inner.durable;
    },
    load: guarded((s, user: UserId, scope?: CanvasId | "world") => s.load(user, scope)),
    write: guarded((s, puts: readonly PendingEntry[], removes: readonly SentMark[]) => s.write(puts, removes)),
    clear: guarded((s, sent: readonly SentMark[]) => s.clear(sent)),
    remove: guarded((s, entries: readonly PendingEntry[]) => s.remove(entries)),
    purge: guarded((s, keep: UserId | null, movedFrom?: UserId | null) => s.purge(keep, movedFrom)),
    close: () => inner.close(),
  };
}

/** Opens IndexedDB, or falls back to memory when it is missing or refused (ACCT-076). Never throws. */
export async function openPendingStore(name = DB_NAME): Promise<PendingStore> {
  if (typeof indexedDB === "undefined") return new MemoryStore();
  try {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: KEY_PATH });
    };
    const db = await request(req);
    return new IndexedDbStore(db);
  } catch (cause) {
    console.error("The pending store is unavailable; changes wait in memory", cause);
    return new MemoryStore();
  }
}
