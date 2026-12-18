import type { CanvasId, DocId, NodeId } from "@/lib/model";
import type { Ledger } from "./importer";

// NEW-77: what one browser remembers about its connector: where the bridge is, which map it feeds,
// which cards it has imported, and which imported questions it saw in the map's archive (NEW-86).
// Per browser on purpose: the bridge runs on this computer, so the link belongs to it, not to the
// account. Nothing here is a secret.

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

let bridge: string | null | undefined;
/**
 * The bridge's address, or null while the connector is off. A build sets VITE_IDEATOR_BRIDGE to turn
 * it on for every visit; otherwise one browser opts in by opening the app with ?ideator=on (and out
 * with ?ideator=off), so no other visitor's browser ever reaches for this computer's ports. Only a
 * loopback address is accepted, so a link can point the app at nothing but the visitor's own machine.
 */
export function bridgeUrl(): string | null {
  if (bridge !== undefined) return bridge;
  const built = import.meta.env.VITE_IDEATOR_BRIDGE;
  if (typeof built === "string" && LOOPBACK.test(built)) return (bridge = built);
  const url = new URL(location.href);
  const flag = url.searchParams.get("ideator");
  if (flag === "on" || flag === "off") {
    write(BRIDGE, flag === "on" ? DEFAULT_BRIDGE : null);
    url.searchParams.delete("ideator");
    history.replaceState(history.state, "", url);
  }
  const stored = read(BRIDGE);
  return (bridge = stored && LOOPBACK.test(stored) ? stored : null);
}

const linkListeners = new Set<() => void>();
/** The canvas this browser's bridge feeds, if any. */
export function linkedCanvas(): CanvasId | null {
  return read(LINK) as CanvasId | null;
}
export function linkCanvas(canvas: CanvasId | null): void {
  write(LINK, canvas);
  for (const l of linkListeners) l();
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

/** NEW-86: an imported question this browser last saw in an archive document, and where it stood. */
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
