import "./notes.css";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { archiveCards, feedWatch, unarchiveCards, type CardFeed, type CardSource, type FeedState } from "@/lib/connectors/feed";
import { archiveMoves, filedAfter, runImport, type ImportResult, type ImportTarget } from "@/lib/connectors/importer";
import { cardSource, linkCanvas, linkedCanvas, loadFiled, saveFiled, seenLedger, selfLink, subscribeLink } from "@/lib/connectors/local";
import type { ItemFields, NodeId, PositionKey } from "@/lib/model";
import { useOutside } from "./Chrome";
import { useCtl, type Controller } from "./controller";
import { archiveOf, docOf, planArchive, questionFields } from "./ops";

// NEW-77: this computer's Ideator cards become questions on the one map this browser links. The pill
// in the map's corner shows whether they are coming and links or unlinks the map; while the map
// shows, its tab imports. Mounted in the map region, so a presentation pauses imports and they catch
// up after. NEW-85, NEW-86, NEW-89

const OFF: FeedState = { status: "offline", feed: null };
const offSnapshot = () => OFF;
const offSubscribe = () => () => {};
const RETRY_MS = 3000;
/** NEW-85: how long the map is left still before its archive is compared with the feed. */
const SETTLE_MS = 400;

function useFeed(from: CardSource | null): FeedState {
  const watch = from ? feedWatch(from) : null;
  return useSyncExternalStore(watch ? watch.subscribe : offSubscribe, watch ? watch.get : offSnapshot);
}

/** A new question sized to show its whole title (square padding 8px 12px, 2px border, line height 1.35). */
function sizedQuestion(ctl: Controller, text: string, z: PositionKey): ItemFields<"node"> {
  const fields = questionFields(ctl.prefs(), { x: 0, y: 0 }, z, text);
  const size = fields.style.textSize;
  const width = Math.max(40, fields.w - 28);
  let lines = 0;
  for (const line of text.split("\n")) {
    let px = 0;
    for (const ch of line) px += /[⺀-鿿가-힯豈-﫿＀-￯]/.test(ch) ? size : size * 0.58;
    lines += Math.max(1, Math.ceil(px / width));
  }
  return { ...fields, h: Math.min(480, Math.max(fields.h, Math.ceil(lines * size * 1.35 + 24))) };
}

function importTarget(ctl: Controller): ImportTarget {
  return {
    canvas: ctl.session.id,
    view: () => ctl.view(),
    act: (changes) => ctl.imported(changes),
    question: (text, z) => sizedQuestion(ctl, text, z),
    place: (view, moves) => planArchive(view, { ...moves, area: ctl.visibleArea(), takeFromDocs: false, now: Date.now() }).changes,
  };
}

/** One tab per browser imports into a canvas: the holder of its lock. The others wait their turn. */
function useLeader(canvas: string, on: boolean): boolean {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on || !locks) return;
    const abort = new AbortController();
    let release: (() => void) | null = null;
    locks
      .request(`thought-map:ideator:${canvas}`, { signal: abort.signal }, () => new Promise<void>((resolve) => ((release = resolve), setHeld(true))))
      .catch(() => {});
    return () => {
      abort.abort();
      release?.();
      setHeld(false);
    };
  }, [canvas, on, locks]);
  return on && (locks ? held : true);
}

/** Runs one import at a time, always on the newest feed; retries while an edit in progress holds a question. */
class ImportRunner {
  #queued: CardFeed | null = null;
  #newest: CardFeed | null = null;
  #running = false;
  #retry: ReturnType<typeof setTimeout> | null = null;
  #live = false;

  constructor(
    readonly ctl: Controller,
    readonly done: (result: ImportResult) => void,
  ) {}

  start(): void {
    this.#live = true;
  }
  stop(): void {
    this.#live = false;
    if (this.#retry) clearTimeout(this.#retry);
    this.#retry = null;
  }
  push(feed: CardFeed): void {
    this.#newest = feed;
    this.#queued = feed;
    void this.#pump();
  }
  async #pump(): Promise<void> {
    if (this.#running) return;
    this.#running = true;
    const ctl = this.ctl;
    try {
      while (this.#queued && this.#live && !ctl.session.closed() && ctl.canEdit()) {
        const feed = this.#queued;
        this.#queued = null;
        const result = await runImport(importTarget(ctl), feed, seenLedger(ctl.session.id, feed.source.id));
        this.done(result);
        arrived(ctl, result.created, result.moved, feed.source.name);
        if (result.busy > 0 && !this.#retry) {
          // The newest feed, never this one: replaying an older feed would undo what a newer one applied.
          this.#retry = setTimeout(() => {
            this.#retry = null;
            if (!this.#queued && this.#newest) this.push(this.#newest);
          }, RETRY_MS);
        }
      }
    } catch (e) {
      console.error("The Ideator import failed (NEW-77).", e);
    } finally {
      this.#running = false;
    }
  }
}

function useImport(ctl: Controller, feed: CardFeed | null, on: boolean): ImportResult | null {
  const [last, setLast] = useState<ImportResult | null>(null);
  const [runner] = useState(() => new ImportRunner(ctl, setLast));
  useEffect(() => {
    runner.start();
    return () => runner.stop();
  }, [runner]);
  useEffect(() => {
    if (on && feed) runner.push(feed);
  }, [on, feed, runner]);
  return on ? last : null;
}

/** NEW-89: looked at again when the map changes, since its questions can arrive after the feed. */
function useSelfLink(ctl: Controller, from: CardSource | null, feed: CardFeed | null): void {
  useEffect(() => {
    if (!from || !feed) return;
    const check = () => {
      if (ctl.canEdit()) selfLink(from, ctl.session.id, ctl.view(), feed);
    };
    check();
    return ctl.session.subscribe(check);
  }, [ctl, from, feed]);
}

/** NEW-85, NEW-86, DEL-025, DEL-051 */
class ArchiveSync {
  #feed: CardFeed | null = null;
  #last: { feed: CardFeed; failed: true } | { feed: CardFeed; failed: false; asked: ReadonlySet<string> } | null = null;
  readonly #refused = new Set<string>();
  #sending = false;
  #again = false;

  constructor(
    readonly ctl: Controller,
    readonly from: CardSource,
  ) {}

  feed(feed: CardFeed | null): void {
    this.#feed = feed;
    void this.run();
  }
  async run(): Promise<void> {
    if (this.#sending) return void (this.#again = true);
    const feed = this.#feed;
    const ctl = this.ctl;
    const last = this.#last?.feed === feed ? this.#last : null;
    if (!feed || last?.failed || !ctl.canEdit() || ctl.session.closed()) return;
    const view = ctl.view();
    const [canvas, source] = [ctl.session.id, feed.source.id];
    const before = loadFiled(canvas, source);
    const moves = archiveMoves(view, feed, archiveOf(view)?.id ?? null, (id) => docOf(view, id), before);
    const asked = last?.failed === false ? last.asked : new Set<string>();
    const refs = moves.toArchive.filter((r) => !this.#refused.has(r) && !asked.has(r));
    if (refs.length === 0 && moves.toUnarchive.length === 0) return saveFiled(canvas, source, moves.filed);
    this.#sending = true;
    const archived = refs.length > 0 ? await archiveCards(this.from, refs) : { refused: [] };
    const unarchived = moves.toUnarchive.length > 0 ? await unarchiveCards(this.from, moves.toUnarchive) : { refused: [] };
    this.#sending = false;
    this.#last = archived && unarchived ? { feed, failed: false, asked: new Set([...asked, ...refs]) } : { feed, failed: true };
    for (const r of archived?.refused ?? []) this.#refused.add(r);
    saveFiled(canvas, source, filedAfter(moves, before, unarchived !== null));
    if (archived && archived.refused.length > 0) console.warn(`Ideator kept ${archived.refused.length} card(s) out of Archive: no such card, or Ideator didn't move it (NEW-85).`);
    if (unarchived && unarchived.refused.length > 0) console.warn(`Ideator kept ${unarchived.refused.length} card(s) in Archive: no such card, or Ideator didn't move it (NEW-86).`);
    if (this.#again) {
      this.#again = false;
      void this.run();
    }
  }
}

function useArchiveSync(ctl: Controller, from: CardSource | null, feed: CardFeed | null, on: boolean): void {
  const [sync] = useState(() => (from ? new ArchiveSync(ctl, from) : null));
  useEffect(() => {
    if (!on || !sync) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = ctl.session.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync.run(), SETTLE_MS);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [ctl, sync, on]);
  useEffect(() => {
    sync?.feed(on ? feed : null);
    return () => sync?.feed(null);
  }, [sync, on, feed]);
}

/** EDIT-042's mint flash on the new questions and on those moved into or out of the archive (NEW-81), and a toast naming how many came. */
function arrived(ctl: Controller, created: readonly NodeId[], moved: readonly NodeId[], source: string): void {
  const ids = [...created, ...moved];
  if (ids.length === 0) return;
  ctl.shell.set({ minted: new Set([...ctl.shell.get().minted, ...ids]) });
  setTimeout(() => {
    const m = new Set(ctl.shell.get().minted);
    for (const id of ids) m.delete(id);
    ctl.shell.set({ minted: m });
  }, 1400);
  if (created.length > 0) ctl.toast(created.length === 1 ? `Added 1 question from ${source}` : `Added ${created.length} questions from ${source}`);
}

export function IdeatorConnector() {
  const ctl = useCtl();
  const [from] = useState(cardSource);
  const link = useSyncExternalStore(subscribeLink, linkedCanvas, () => null);
  const linked = from !== null && link === ctl.session.id;
  const { status, feed } = useFeed(from);
  useSelfLink(ctl, from, feed);
  const leader = useLeader(ctl.session.id, linked);
  const last = useImport(ctl, feed, linked && leader);
  useArchiveSync(ctl, from, feed, linked && leader);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useOutside(ref, close, open);
  useEffect(() => {
    if (!open) return;
    const esc = () => (setOpen(false), true);
    ctl.menuEscapes.add(esc);
    return () => void ctl.menuEscapes.delete(esc);
  }, [open, ctl]);
  if (!from) return null;

  const name = feed?.source.name ?? "Ideator";
  const count = feed?.cards.length ?? 0;
  const state =
    status === "online" ? `Running · ${count === 1 ? "1 card" : `${count} cards`}` : status === "connecting" ? "Connecting…" : "Not running";
  return (
    <div className="ideator" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <div className="popover flip ideator-pop">
          <div className="popover-title">{name}</div>
          <div className={`ideator-state ${status}`}>{state}</div>
          {linked ? (
            <>
              {last && last.diverged > 0 && (
                <p className="ideator-text">
                  {last.diverged === 1 ? "1 question edited on the map no longer follows its card" : `${last.diverged} questions edited on the map no longer follow their cards`}
                </p>
              )}
              <button className="popover-action" onClick={() => (linkCanvas(null), setOpen(false))}>
                Stop adding cards to this map
              </button>
            </>
          ) : ctl.canEdit() ? (
            <>
              {link && <p className="ideator-text">Cards go to another map now.</p>}
              <button className="popover-action" onClick={() => (linkCanvas(ctl.session.id), setOpen(false))}>
                {link ? "Link this map instead" : "Link this map"}
              </button>
            </>
          ) : (
            <p className="ideator-text">You can only view this map.</p>
          )}
        </div>
      )}
      <button className={open ? "ideator-pill open" : "ideator-pill"} title={`${name}: ${state}`} onClick={() => setOpen((o) => !o)}>
        <span className={`ideator-dot ${status}`} />
        {linked && status === "online" ? `${name} · ${count}` : name}
      </button>
    </div>
  );
}
