// Side-effect free: items.ts, world.ts and the db tests import this without pulling in supabase.ts,
// which throws at import when the Vite env vars are unset.

/** How a whole request failed. One classification for every caller, so the two channels never drift. */
export type Failure = "session" | "retry";

const SESSION_CODES = new Set(["PGRST301", "PGRST302", "PGRST303"]);

/**
 * ACCT-043 against ACCT-041. `session`: HTTP 401 or PostgREST's JWT errors: the token is gone.
 * `retry`: everything else: no network, 5xx, a deadlock, the statement timeout.
 */
export function failureOf(error: unknown): Failure {
  if (typeof error !== "object" || error === null) return "retry";
  const e = error as { status?: unknown; code?: unknown; message?: unknown; name?: unknown };
  if (e.status === 401) return "session";
  if (typeof e.code === "string" && SESSION_CODES.has(e.code)) return "session";
  if (e.name === "AuthSessionMissingError" || e.name === "AuthApiError") return "session";
  if (typeof e.message === "string" && /\bjwt\b/i.test(e.message)) return "session";
  return "retry";
}

/** The status a thrown request carried, attached by the one place that makes the request. */
export function withStatus<E>(error: E, status: number | null): E {
  if (typeof error === "object" && error !== null && status !== null) {
    Object.defineProperty(error, "status", { value: status, enumerable: false, configurable: true, writable: true });
  }
  return error;
}
