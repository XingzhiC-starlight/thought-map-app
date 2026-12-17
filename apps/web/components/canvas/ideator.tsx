import "./notes.css";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { feedWatch, type CardFeed, type FeedState } from "@/lib/connectors/feed";
import { runImport, type ImportResult, type ImportTarget } from "@/lib/connectors/importer";
import { bridgeUrl, linkCanvas, linkedCanvas, seenLedger, subscribeLink } from "@/lib/connectors/local";
import type { ItemFields, NodeId, PositionKey } from "@/lib/model";
import { useOutside } from "./Chrome";
import { useCtl, type Controller } from "./controller";
import { questionFields } from "./ops";

// NEW-77: this computer's Ideator cards become questions on the one map this browser links. The pill
// in the map's corner shows the bridge and links or unlinks the map; while the map shows, its tab
// imports. Mounted in the map region, so a presentation pauses imports and they catch up after.

const OFF: FeedState = { status: "offline", feed: null };
const offSnapshot = () => OFF;
const offSubscribe = () => () => {};
const RETRY_MS = 3000;

function useFeed(base: string | null): FeedState {
  const watch = base ? feedWatch(base) : null;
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
    // The visible map, inset past the dock (left) and the top and bottom chrome, in canvas units.
    area: () => {
      const s = ctl.shell.get();
      const [left, top, right, bottom] = [80, 72, 24, 72];
      const w = Math.max(0, s.viewport.w - left - right);
      const h = Math.max(0, s.viewport.h - top - bottom);
      return { x: (left - s.pan.x) / s.zoom, y: (top - s.pan.y) / s.zoom, w: w / s.zoom, h: h / s.zoom };
    },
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
        arrived(ctl, result.created, feed.source.name);
        if (result.busy > 0 && !this.#retry) {
          this.#retry = setTimeout(() => {
            this.#retry = null;
            if (!this.#queued) this.push(feed);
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

/** EDIT-042's mint flash on the new questions, and a toast naming how many came. */
function arrived(ctl: Controller, ids: readonly NodeId[], source: string): void {
  if (ids.length === 0) return;
  ctl.shell.set({ minted: new Set([...ctl.shell.get().minted, ...ids]) });
  setTimeout(() => {
    const m = new Set(ctl.shell.get().minted);
    for (const id of ids) m.delete(id);
    ctl.shell.set({ minted: m });
  }, 1400);
  ctl.toast(ids.length === 1 ? `Added 1 question from ${source}` : `Added ${ids.length} questions from ${source}`);
}

export function IdeatorConnector() {
  const ctl = useCtl();
  const [base] = useState(bridgeUrl);
  const link = useSyncExternalStore(subscribeLink, linkedCanvas, () => null);
  const linked = base !== null && link === ctl.session.id;
  const { status, feed } = useFeed(base);
  const leader = useLeader(ctl.session.id, linked);
  const last = useImport(ctl, feed, linked && leader);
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
  if (!base) return null;

  const name = feed?.source.name ?? "Ideator";
  const count = feed?.cards.length ?? 0;
  const state =
    status === "online" ? `Running · ${count === 1 ? "1 card" : `${count} cards`}` : status === "connecting" ? "Connecting…" : "Not running. Open Ideator Local to connect.";
  return (
    <div className="ideator" ref={ref} onPointerDown={(e) => e.stopPropagation()}>
      {open && (
        <div className="popover flip ideator-pop">
          <div className="popover-title">{name}</div>
          <div className={`ideator-state ${status}`}>{state}</div>
          {linked ? (
            <>
              <p className="ideator-text">Each card shows here as a question: its title is the question, and the rest is the question’s note.</p>
              {last && last.diverged > 0 && (
                <p className="ideator-text">
                  {last.diverged === 1 ? "1 question was" : `${last.diverged} questions were`} edited on the map, so changes to {last.diverged === 1 ? "its card no longer reach it" : "their cards no longer reach them"}.
                </p>
              )}
              <button className="popover-action" onClick={() => (linkCanvas(null), setOpen(false))}>
                Stop adding cards to this map
              </button>
            </>
          ) : ctl.canEdit() ? (
            <>
              <p className="ideator-text">
                {link ? "Cards go to another map now. Link this map to send them here instead." : "Link this map to bring your Ideator cards onto it as questions."}
              </p>
              <button className="popover-action" onClick={() => (linkCanvas(ctl.session.id), setOpen(false))}>
                {link ? "Link this map instead" : "Link this map"}
              </button>
            </>
          ) : (
            <p className="ideator-text">You can only view this map, so cards can’t be added to it.</p>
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
