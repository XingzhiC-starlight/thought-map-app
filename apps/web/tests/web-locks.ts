/**
 * An in-process stand-in for `navigator.locks`: exclusive locks by name, `ifAvailable`, `steal`,
 * `query`, and a lock held while its callback's promise is open. Enough for the engine's writer
 * lock and orphan adoption (ACCT-044, ACCT-073).
 */
type Held = { name: string; release: () => void; clientId: string };
type Waiting = { name: string; run: () => void };

export function webLocks(clientId = "test-tab") {
  const held = new Map<string, Held>();
  const waiting: Waiting[] = [];

  function grant<T>(name: string, callback: (lock: { name: string } | null) => T | Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const release = () => {
        held.delete(name);
        const i = waiting.findIndex((w) => w.name === name);
        if (i >= 0) waiting.splice(i, 1)[0].run();
      };
      held.set(name, { name, release, clientId });
      Promise.resolve()
        .then(() => callback({ name }))
        .then(resolve, reject)
        .finally(release);
    });
  }

  return {
    request<T>(
      name: string,
      optionsOrCallback: { ifAvailable?: boolean; steal?: boolean } | ((lock: { name: string } | null) => T | Promise<T>),
      maybeCallback?: (lock: { name: string } | null) => T | Promise<T>,
    ): Promise<T> {
      const options = typeof optionsOrCallback === "function" ? {} : optionsOrCallback;
      const callback = (typeof optionsOrCallback === "function" ? optionsOrCallback : maybeCallback)!;
      if (options.steal) {
        held.get(name)?.release();
        return grant(name, callback);
      }
      if (!held.has(name)) return grant(name, callback);
      if (options.ifAvailable) return Promise.resolve(callback(null));
      return new Promise<T>((resolve, reject) => {
        waiting.push({ name, run: () => grant(name, callback).then(resolve, reject) });
      });
    },
    query() {
      return Promise.resolve({
        held: [...held.values()].map((h) => ({ name: h.name, mode: "exclusive" as const, clientId: h.clientId })),
        pending: waiting.map((w) => ({ name: w.name, mode: "exclusive" as const, clientId })),
      });
    },
    /** Test-only: is this name held right now? */
    isHeld: (name: string) => held.has(name),
  };
}
