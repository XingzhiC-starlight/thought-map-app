import type { Mark } from "@/lib/model";

// NEW-77: the card feed, version 1, as a local connector serves it (tools/ideator-local/bridge.mjs).
// Source-neutral: any connector that serves this shape imports the same way. The map's writes back
// move cards into Archive (NEW-85, archiveCards) and out of it (NEW-86, unarchiveCards). Parsed at the
// boundary like every other input (ACCT-021): a malformed card is skipped, a malformed feed is dropped whole.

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

// ---- the live feed ----

export type FeedStatus = "connecting" | "online" | "offline";
export interface FeedState {
  readonly status: FeedStatus;
  /** The newest feed received; a new object only when the feed changed. */
  readonly feed: CardFeed | null;
}

/**
 * One EventSource per tab and bridge, shared by every subscriber and closed a moment after the last
 * one leaves. The bridge sends the whole feed on connect and again after each change.
 */
class FeedWatch {
  #state: FeedState = { status: "connecting", feed: null };
  readonly #listeners = new Set<() => void>();
  #source: EventSource | null = null;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #idle: ReturnType<typeof setTimeout> | null = null;
  #delay = 2000;

  constructor(readonly base: string) {}

  readonly get = (): FeedState => this.#state;
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    if (this.#idle) clearTimeout(this.#idle);
    this.#idle = null;
    if (!this.#source && !this.#retry) this.#open();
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
    const source = new EventSource(`${this.base}/v1/events`);
    this.#source = source;
    source.addEventListener("cards", (e) => {
      let feed: CardFeed | null = null;
      try {
        feed = parseFeed(JSON.parse((e as MessageEvent<string>).data));
      } catch {
        feed = null;
      }
      if (!feed) {
        console.warn("The card feed was malformed and is ignored (NEW-77).");
        return;
      }
      this.#delay = 2000;
      this.#set({ status: "online", feed });
    });
    source.onerror = () => {
      this.#set({ status: "offline" });
      // A dropped connection retries by itself; a refused one (CLOSED) is reopened here, backing off.
      if (source.readyState === EventSource.CLOSED) {
        source.close();
        this.#source = null;
        this.#retry = setTimeout(() => this.#open(), this.#delay);
        this.#delay = Math.min(30000, this.#delay * 2);
      }
    };
  }
  #close(): void {
    this.#idle = null;
    if (this.#retry) clearTimeout(this.#retry);
    this.#retry = null;
    this.#source?.close();
    this.#source = null;
    this.#state = { status: "connecting", feed: null };
  }
}

const watches = new Map<string, FeedWatch>();
export function feedWatch(base: string): FeedWatch {
  let w = watches.get(base);
  if (!w) watches.set(base, (w = new FeedWatch(base)));
  return w;
}

// ---- the writes back (NEW-85, NEW-86) ----

/** NEW-86: a card to take out of Archive, into the list it came from. */
export interface Unarchive {
  readonly ref: string;
  readonly to: "current" | "backlog";
}

export interface MoveReply {
  /** Refs the bridge won't move: no such card, or the list it goes to holds its name or ID already. */
  readonly refused: readonly string[];
}

/** Posts one write to the bridge. Null when it can't be reached or takes no writes. */
async function post(base: string, path: string, body: object): Promise<MoveReply | null> {
  try {
    const res = await fetch(`${base}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    if (!isRecord(raw) || !Array.isArray(raw.refused)) return null;
    return { refused: raw.refused.flatMap((r) => (isRecord(r) && typeof r.ref === "string" ? [r.ref] : [])) };
  } catch {
    return null;
  }
}

/** NEW-85: asks the bridge to move the cards `refs` names into its Archive. */
export const archiveCards = (base: string, refs: readonly string[]) => post(base, "/v1/archive", { refs });

/** NEW-86: asks the bridge to move each card out of its Archive into the list `to`. */
export const unarchiveCards = (base: string, cards: readonly Unarchive[]) => post(base, "/v1/unarchive", { cards: cards.map(({ ref, to }) => ({ ref, to })) });
