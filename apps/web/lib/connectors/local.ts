import type { CanvasId, CanvasView, DocId, NodeId } from "@/lib/model";
import type { AppChannel, CardFeed, CardSource } from "./feed";
import type { Ledger } from "./importer";

// NEW-77: where this browser's cards come from, and what it remembers about them: which map they
// feed and which cards it has imported. Per browser on purpose: the cards are on this computer, so
// the link belongs to it, not to the account. Nothing here is a secret.
// NEW-86, NEW-89

const BRIDGE = "thought-map:ideator:bridge";
const LINK = "thought-map:ideator:link";
const seenKey = (canvas: CanvasId, source: string) => `thought-map:ideator:seen:${canvas}:${source}`;
const filedKey = (canvas: CanvasId, source: string) => `thought-map:ideator:filed:${canvas}:${source}`;
export const DEFAULT_BRIDGE = "http://127.0.0.1:55340";

const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$/;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage refused (private mode, quota): the connector simply stays off.
  }
};

/**
 * The bridge's address, or null while the connector is off. A build sets VITE_IDEATOR_BRIDGE to turn
 * it on for every visit; otherwise one browser opts in by opening the app with ?ideator=on (and out
 * with ?ideator=off), so no other visitor's browser ever reaches for this computer's ports. Only a
 * loopback address is accepted, so a link can point the app at nothing but the visitor's own machine.
 */
function bridgeUrl(): string | null {
  const built = import.meta.env.VITE_IDEATOR_BRIDGE;
  if (typeof built === "string" && LOOPBACK.test(built)) return built;
  const url = new URL(location.href);
  const flag = url.searchParams.get("ideator");
  if (flag === "on" || flag === "off") {
    write(BRIDGE, flag === "on" ? DEFAULT_BRIDGE : null);
    url.searchParams.delete("ideator");
    history.replaceState(history.state, "", url);
  }
  const stored = read(BRIDGE);
  return stored && LOOPBACK.test(stored) ? stored : null;
}

let source: CardSource | null | undefined;
/** NEW-89: the app this page runs in, else this browser's bridge (NEW-77 (2)), else null while the connector is off. */
export function cardSource(): CardSource | null {
  if (source !== undefined) return source;
  const app = (globalThis as { webkit?: { messageHandlers?: { ideator?: AppChannel } } }).webkit?.messageHandlers?.ideator;
  if (app) return (source = { kind: "app", app });
  const base = bridgeUrl();
  return (source = base === null ? null : { kind: "loopback", base });
}

const linkListeners = new Set<() => void>();
/** The canvas this browser's cards feed, if any. */
export function linkedCanvas(): CanvasId | null {
  return (read(LINK) || null) as CanvasId | null;
}
/** NEW-89: no canvas is stored as "", a choice, which a browser that never made one doesn't have. */
export function linkCanvas(canvas: CanvasId | null): void {
  write(LINK, canvas ?? "");
  for (const l of linkListeners) l();
}
/**
 * NEW-89: in the app, where no choice was ever made, a map that already holds one of the feed's cards
 * links itself. Matched on the card as well as the source: every Ideator Local has the same source
 * id, and a map someone else shared must not take this one's cards.
 */
export function selfLink(from: CardSource, canvas: CanvasId, view: CanvasView, feed: CardFeed): void {
  if (from.kind !== "app" || read(LINK) !== null) return;
  const refs = new Set(feed.cards.map((c) => c.ref));
  for (const { type, origin } of view.nodes.values()) {
    if (type === "question" && origin?.source === feed.source.id && refs.has(origin.ref)) return linkCanvas(canvas);
  }
}
export function subscribeLink(listener: () => void): () => void {
  linkListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === LINK) listener();
  };
  addEventListener("storage", onStorage);
  return () => {
    linkListeners.delete(listener);
    removeEventListener("storage", onStorage);
  };
}

/** The refs this browser has imported into `canvas` from `source`: a question deleted on the map stays deleted. */
export function seenLedger(canvas: CanvasId, source: string): Ledger {
  const key = seenKey(canvas, source);
  const load = (): Set<string> => {
    try {
      const list: unknown = JSON.parse(read(key) ?? "[]");
      return new Set(Array.isArray(list) ? list.filter((r): r is string => typeof r === "string") : []);
    } catch {
      return new Set();
    }
  };
  let refs = load();
  return {
    has: (ref) => refs.has(ref),
    add: (more) => {
      refs = load();
      const size = refs.size;
      for (const r of more) refs.add(r);
      if (refs.size !== size) write(key, JSON.stringify([...refs]));
    },
  };
}

/** NEW-86 */
export interface FiledAt {
  readonly archive: DocId;
  readonly x: number;
  readonly y: number;
}
export type Filed = ReadonlyMap<NodeId, FiledAt>;

/** Empty when none is saved, or when any entry doesn't read as one. */
export function loadFiled(canvas: CanvasId, source: string): Filed {
  try {
    const raw: unknown = JSON.parse(read(filedKey(canvas, source)) ?? "[]");
    if (!Array.isArray(raw)) return new Map();
    const filed = new Map<NodeId, FiledAt>();
    for (const e of raw) {
      if (typeof e !== "object" || e === null) return new Map();
      const { id, archive, x, y } = e as Record<string, unknown>;
      if (typeof id !== "string" || typeof archive !== "string" || typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return new Map();
      filed.set(id as NodeId, { archive: archive as DocId, x, y });
    }
    return filed;
  } catch {
    return new Map();
  }
}

export function saveFiled(canvas: CanvasId, source: string, filed: Filed): void {
  write(filedKey(canvas, source), filed.size === 0 ? null : JSON.stringify([...filed].map(([id, at]) => ({ id, ...at }))));
}
