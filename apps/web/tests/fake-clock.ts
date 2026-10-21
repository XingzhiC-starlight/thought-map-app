import type { Clock } from "@/lib/store/sync";

/** A clock the tests move by hand. `advance` runs every timer that comes due, in order, letting promises settle between them. */
export function fakeClock(start = 1_000_000): Clock & { advance(ms: number): Promise<void>; settle(): Promise<void> } {
  let now = start;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let ids = 0;
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
  };
  return {
    now: () => now,
    after(ms, fn) {
      const id = ++ids;
      timers.push({ at: now + ms, fn, id });
      return () => {
        timers = timers.filter((t) => t.id !== id);
      };
    },
    settle,
    async advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) {
          now = end;
          await settle();
          if (!timers.some((t) => t.at <= end)) break;
          continue;
        }
        now = Math.max(now, due.at);
        timers = timers.filter((t) => t.id !== due.id);
        due.fn();
        await settle();
      }
    },
  };
}
