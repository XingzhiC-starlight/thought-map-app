import type { SupabaseClient } from "@supabase/supabase-js";
import { parseItemRow, type Inbound } from "@/lib/items";
import { isMalformed, type CanvasId } from "@/lib/model";

// Store-internal. The LiveFeed port and its adapters. Live delivery needs a later migration
// (the publication of ACCT-055, or NEW-72's trigger broadcast); the session works without it.

export type LiveState = "connecting" | "up" | "down";
/**
 * Live delivery of one canvas's saved rows (ACCT-018, ACCT-055). Transport-neutral: the session
 * gets parsed Inbound rows in frames and a connection state, whichever transport wins.
 */
export interface LiveFeed {
  open(canvas: CanvasId, deliver: (frame: readonly Inbound[]) => void, state: (s: LiveState) => void): () => void;
}

/** COLLAB-050: rows delivered in one animation frame land as one same-frame cut. */
export function frameBuffer(deliver: (frame: readonly Inbound[]) => void): { push(row: Inbound): void } {
  let frame: Inbound[] = [];
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    const rows = frame;
    frame = [];
    if (rows.length > 0) deliver(rows);
  };
  const schedule = typeof requestAnimationFrame === "function" ? (fn: () => void) => void requestAnimationFrame(fn) : queueMicrotask;
  return {
    push(row) {
      frame.push(row);
      if (!scheduled) {
        scheduled = true;
        schedule(flush);
      }
    },
  };
}

function deliverParsed(frame: { push(row: Inbound): void }, raw: unknown): void {
  const row = parseItemRow(raw);
  if (isMalformed(row)) console.error("Ignored a malformed live row", row.malformed);
  else frame.push(row);
}

/** ACCT-055 as written: postgres_changes on `items` filtered by canvas. Needs the publication migration. */
export function postgresChangesFeed(client: SupabaseClient): LiveFeed {
  return {
    open(canvas, deliver, state) {
      const frame = frameBuffer(deliver);
      state("connecting");
      const channel = client
        .channel(`items:${canvas}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "items", filter: `canvas_id=eq.${canvas}` }, (payload) => {
          deliverParsed(frame, payload.new);
        })
        .subscribe((status) => state(status === "SUBSCRIBED" ? "up" : "down"));
      return () => void client.removeChannel(channel);
    },
  };
}

/** NEW-72's proposal: a trigger broadcasts each saved row as the `item` event on a private channel per canvas. */
export function broadcastFeed(client: SupabaseClient): LiveFeed {
  return {
    open(canvas, deliver, state) {
      const frame = frameBuffer(deliver);
      state("connecting");
      const channel = client
        .channel(`canvas:${canvas}`, { config: { private: true } })
        .on("broadcast", { event: "item" }, (message) => {
          const payload = message.payload as { record?: unknown } | undefined;
          deliverParsed(frame, payload?.record ?? payload);
        })
        .subscribe((status) => state(status === "SUBSCRIBED" ? "up" : "down"));
      return () => void client.removeChannel(channel);
    },
  };
}

/** For tests and for a build with no live transport yet: rows are pushed by hand and land at once. */
export function memoryFeed(): LiveFeed & { push(...rows: Inbound[]): void; setState(s: LiveState): void; readonly opened: readonly CanvasId[] } {
  const subscribers = new Map<CanvasId, { deliver: (frame: readonly Inbound[]) => void; state: (s: LiveState) => void }>();
  const opened: CanvasId[] = [];
  return {
    opened,
    open(canvas, deliver, state) {
      subscribers.set(canvas, { deliver, state });
      opened.push(canvas);
      state("up");
      return () => {
        if (subscribers.get(canvas)?.deliver === deliver) subscribers.delete(canvas);
      };
    },
    push(...rows) {
      for (const sub of subscribers.values()) sub.deliver(rows);
    },
    setState(s) {
      for (const sub of subscribers.values()) sub.state(s);
    },
  };
}

/** A feed for a build with no live transport: nothing arrives, and the state is never "up". */
export const silentFeed: LiveFeed = {
  open(_canvas, _deliver, state) {
    state("down");
    return () => {};
  },
};
