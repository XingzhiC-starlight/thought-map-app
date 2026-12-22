import type { Mark } from "@/lib/model";

// NEW-77: the card feed, version 1, as a local connector serves it (tools/ideator-local/bridge.mjs,
// or the Ideator Local app the page runs in). Source-neutral: any connector that serves this shape
// imports the same way. NEW-85, NEW-86, NEW-89. Parsed at the boundary like every other input
// (ACCT-021): a malformed card is skipped, a malformed feed is dropped whole.

export type FeedBlock =
  | { readonly kind: "p"; readonly text: string; readonly marks: readonly Mark[] }
  | { readonly kind: "li"; readonly list: "ul" | "ol"; readonly depth: 0 | 1 | 2 | 3; readonly text: string; readonly marks: readonly Mark[] };

/** NEW-78: the list a card is in at its source, which colors its question. */
export type FeedPlace = "current" | "backlog" | "archive";
const PLACES: readonly FeedPlace[] = ["current", "backlog", "archive"];

export interface FeedCard {
  /** Stable for the card's whole life in its source. */
  readonly ref: string;
  /** Becomes the question's text. */
  readonly title: string;
  /** Becomes the question's canonical answer (OM-022). */
  readonly blocks: readonly FeedBlock[];
  /** Changes whenever the card does. */
  readonly rev: string;
  /** Optional: a feed without places, or a place this build doesn't know, leaves the question's color alone. */
  readonly place?: FeedPlace;
}

export interface CardFeed {
  readonly source: { readonly id: string; readonly name: string };
  readonly cards: readonly FeedCard[];
}

const MAX = { cards: 5000, blocks: 1000, text: 20000, ref: 512, rev: 128 } as const;

type Raw = { readonly [key: string]: unknown };
const isRecord = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;

export function parseFeed(raw: unknown): CardFeed | null {
  if (!isRecord(raw) || raw.v !== 1 || !isRecord(raw.source) || !Array.isArray(raw.cards)) return null;
  const { id, name } = raw.source;
  if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) return null;
  const cards: FeedCard[] = [];
  const refs = new Set<string>();
  for (const c of raw.cards.slice(0, MAX.cards)) {
    const card = parseCard(c);
    if (card && !refs.has(card.ref)) {
      refs.add(card.ref);
      cards.push(card);
    }
  }
  const label = typeof name === "string" && name.trim() !== "" ? name.trim().slice(0, 80) : id;
  return { source: { id, name: label }, cards };
}

function parseCard(c: unknown): FeedCard | null {
  if (!isRecord(c) || !isText(c.ref, MAX.ref) || c.ref === "" || !isText(c.rev, MAX.rev) || c.rev === "") return null;
  if (!isText(c.title, MAX.text) || !Array.isArray(c.blocks) || c.blocks.length > MAX.blocks) return null;
  const blocks: FeedBlock[] = [];
  for (const b of c.blocks) {
    const block = parseBlock(b);
    if (!block) return null;
    blocks.push(block);
  }
  const place = PLACES.find((p) => p === c.place);
  return { ref: c.ref, title: c.title.trim(), blocks, rev: c.rev, ...(place && { place }) };
}

function parseBlock(b: unknown): FeedBlock | null {
  if (!isRecord(b) || !isText(b.text, MAX.text) || !Array.isArray(b.marks)) return null;
  const marks = parseMarks(b.marks, b.text.length);
  if (!marks) return null;
  if (b.kind === "p") return { kind: "p", text: b.text, marks };
  if (b.kind !== "li" || (b.list !== "ul" && b.list !== "ol")) return null;
  if (b.depth !== 0 && b.depth !== 1 && b.depth !== 2 && b.depth !== 3) return null;
  return { kind: "li", list: b.list, depth: b.depth, text: b.text, marks };
}

function parseMarks(raw: readonly unknown[], length: number): Mark[] | null {
  const marks: Mark[] = [];
  for (const m of raw) {
    if (!isRecord(m) || (m.kind !== "bold" && m.kind !== "highlight")) return null;
    const { start, end } = m;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
    const s = start as number;
    const e = end as number;
    if (s < 0 || e > length || s >= e) return null;
    marks.push({ start: s, end: e, kind: m.kind });
  }
  return tidyMarks(marks);
}

/** OM-044: sorted, and same-kind ranges merged where they overlap or touch. */
export function tidyMarks(marks: readonly Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const kind of ["bold", "highlight"] as const) {
    const runs = marks.filter((m) => m.kind === kind).sort((a, b) => a.start - b.start);
    const merged: Mark[] = [];
    for (const m of runs) {
      const prev = merged.at(-1);
      if (prev && m.start <= prev.end) merged[merged.length - 1] = { start: prev.start, end: Math.max(prev.end, m.end), kind };
      else merged.push(m);
    }
    out.push(...merged);
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end || (a.kind < b.kind ? -1 : 1));
}

// ---- where the cards come from ----

/** NEW-89: the message handler Ideator Local gives the page it shows. */
export interface AppChannel {
  postMessage(
    message: { readonly call: "cards"; readonly after: number | null } | { readonly call: "archive" | "unarchive"; readonly body: string },
  ): Promise<unknown>;
}

export type CardSource = { readonly kind: "app"; readonly app: AppChannel } | { readonly kind: "loopback"; readonly base: string };

// ---- the live feed ----

export type FeedStatus = "connecting" | "online" | "offline";
export interface FeedState {
  readonly status: FeedStatus;
  /** The newest feed received; a new object only when the feed changed. */
  readonly feed: CardFeed | null;
}

/**
 * One run of the feed's JSON from a source: the whole feed at once and again after each change, until
 * it is stopped. `lost` says whether the run is over, so that another has to be started.
 */
function listen(from: CardSource, receive: (json: string) => void, lost: (over: boolean) => void): () => void {
  if (from.kind === "loopback") {
    const events = new EventSource(`${from.base}/v1/events`);
    events.addEventListener("cards", (e) => receive((e as MessageEvent<string>).data));
    // A dropped connection retries by itself; a refused one (CLOSED) is over.
    events.onerror = () => lost(events.readyState === EventSource.CLOSED);
    return () => events.close();
  }
  // NEW-89: each ask waits until the app has a version other than `after`.
  let stopped = false;
  void (async () => {
    let after: number | null = null;
    for (;;) {
      const reply: unknown = await from.app.postMessage({ call: "cards", after }).catch(() => null);
      if (stopped) return;
      if (!isRecord(reply) || typeof reply.version !== "number" || typeof reply.feed !== "string") return lost(true);
      after = reply.version;
      receive(reply.feed);
    }
  })();
  return () => {
    stopped = true;
  };
}

/** One run per tab and source, shared by every subscriber and stopped a moment after the last one leaves. */
class FeedWatch {
  #state: FeedState = { status: "connecting", feed: null };
  readonly #listeners = new Set<() => void>();
  #stop: (() => void) | null = null;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #idle: ReturnType<typeof setTimeout> | null = null;
  #delay = 2000;

  constructor(readonly from: CardSource) {}

  readonly get = (): FeedState => this.#state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    if (this.#idle) clearTimeout(this.#idle);
    this.#idle = null;
    if (!this.#stop && !this.#retry) this.#open();
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0) this.#idle = setTimeout(() => this.#close(), 1000);
    };
  };

  #set(patch: Partial<FeedState>): void {
    const next = { ...this.#state, ...patch };
    if (next.status === this.#state.status && next.feed === this.#state.feed) return;
    this.#state = next;
    for (const l of this.#listeners) l();
  }
  #open(): void {
    this.#retry = null;
    this.#stop = listen(
      this.from,
      (json) => this.#receive(json),
      (over) => this.#lost(over),
    );
  }
  #receive(json: string): void {
    let feed: CardFeed | null = null;
    try {
      feed = parseFeed(JSON.parse(json));
    } catch {
      feed = null;
    }
    if (!feed) {
      console.warn("The card feed was malformed and is ignored (NEW-77).");
      return;
    }
    this.#delay = 2000;
    this.#set({ status: "online", feed });
  }
  #lost(over: boolean): void {
    this.#set({ status: "offline" });
    if (!over) return;
    // Started again here, backing off.
    this.#stop?.();
    this.#stop = null;
    this.#retry = setTimeout(() => this.#open(), this.#delay);
    this.#delay = Math.min(30000, this.#delay * 2);
  }
  #close(): void {
    this.#idle = null;
    if (this.#retry) clearTimeout(this.#retry);
    this.#retry = null;
    this.#stop?.();
    this.#stop = null;
    this.#state = { status: "connecting", feed: null };
  }
}

const watches = new Map<CardSource, FeedWatch>();
export function feedWatch(from: CardSource): FeedWatch {
  let w = watches.get(from);
  if (!w) watches.set(from, (w = new FeedWatch(from)));
  return w;
}

// NEW-85, NEW-86

/** NEW-86 */
export interface Unarchive {
  readonly ref: string;
  readonly to: "current" | "backlog";
}

export interface MoveReply {
  /** Refs that didn't move: no such card, or Ideator kept the card where it was. */
  readonly refused: readonly string[];
}

/** A move's answer as the source gives it, or null when the move did nothing to count on. */
async function ask(from: CardSource, call: "archive" | "unarchive", body: string): Promise<unknown> {
  if (from.kind === "app") {
    const reply = await from.app.postMessage({ call, body });
    return typeof reply === "string" ? JSON.parse(reply) : null;
  }
  const res = await fetch(`${from.base}/v1/${call}`, { method: "POST", headers: { "Content-Type": "application/json" }, body });
  return res.ok ? res.json() : null;
}

async function move(from: CardSource, call: "archive" | "unarchive", body: object): Promise<MoveReply | null> {
  try {
    const raw = await ask(from, call, JSON.stringify(body));
    if (!isRecord(raw) || !Array.isArray(raw.refused)) return null;
    return { refused: raw.refused.flatMap((r) => (isRecord(r) && typeof r.ref === "string" ? [r.ref] : [])) };
  } catch {
    return null;
  }
}

/** NEW-85 */
export const archiveCards = (from: CardSource, refs: readonly string[]) => move(from, "archive", { refs });

/** NEW-86 */
export const unarchiveCards = (from: CardSource, cards: readonly Unarchive[]) => move(from, "unarchive", { cards: cards.map(({ ref, to }) => ({ ref, to })) });
