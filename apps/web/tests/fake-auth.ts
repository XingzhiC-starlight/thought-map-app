import type { AuthChangeEvent, Session, SupabaseClient } from "@supabase/supabase-js";
import type { FakeSupabase } from "./fake-supabase";

// Supabase Auth in front of fake-supabase.ts, as far as lib/auth.ts and the store use it: a guest, emailed
// codes and links, and one session that every tab of the browser shares through localStorage. No email is
// sent, so any 6 to 10 digits are the right code except WRONG_CODE.

/** This address has an account from the start. */
export const TAKEN = "taken@example.com";
export const WRONG_CODE = "000000";

type User = { id: string; email: string; is_anonymous: boolean };
type Listener = (event: AuthChangeEvent, session: Session | null) => void;

const SESSION = "thought-map-fake-session";
const ACCOUNTS = "thought-map-fake-accounts";

const read = <T>(key: string, empty: T): T => JSON.parse(localStorage.getItem(key) ?? "null") ?? empty;
const accounts = () => read<Record<string, string>>(ACCOUNTS, { [TAKEN]: "account-taken" });

export const sessionOf = (user: User): Session =>
  ({ user, access_token: JSON.stringify(user), refresh_token: user.id, expires_in: 3600, token_type: "bearer" }) as unknown as Session;

/** Gives `fake` this browser's session: requests go out as whoever is signed in when they are sent. */
export function withAuth(fake: FakeSupabase, guest: string): SupabaseClient {
  const listeners = new Set<Listener>();
  const tabs = new BroadcastChannel(SESSION);
  const session = () => read<Session | null>(SESSION, null);
  const tell = (event: AuthChangeEvent) => listeners.forEach((l) => l(event, session()));
  tabs.onmessage = (e) => tell(e.data as AuthChangeEvent);
  Object.defineProperty(fake, "user", { get: () => session()?.user.id ?? "nobody" });

  const answer = () => ({ data: { session: session(), user: session()?.user ?? null }, error: null });
  const refused = (status: number, code: string) => ({
    data: { session: null, user: null },
    error: Object.assign(new Error(code), { name: "AuthApiError", status, code }),
  });
  const change = (event: AuthChangeEvent, user: User | null) => {
    if (user) localStorage.setItem(SESSION, JSON.stringify(sessionOf(user)));
    else localStorage.removeItem(SESSION);
    if (user?.email) localStorage.setItem(ACCOUNTS, JSON.stringify({ ...accounts(), [user.email]: user.id }));
    tabs.postMessage(event);
    tell(event);
    return answer();
  };

  fake.client.auth = {
    onAuthStateChange(listener: Listener) {
      listeners.add(listener);
      queueMicrotask(() => listener("INITIAL_SESSION", session()));
      return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
    },
    getSession: async () => answer(),
    refreshSession: async () => answer(),
    getUser: async (token: string) => ({ data: { user: JSON.parse(token) as User }, error: null }),
    setSession: async (tokens: { access_token: string }) => change("SIGNED_IN", JSON.parse(tokens.access_token) as User),
    signInAnonymously: async () => change("SIGNED_IN", { id: guest, email: "", is_anonymous: true }),
    updateUser: async ({ email }: { email: string }) => (accounts()[email] ? refused(422, "email_exists") : answer()),
    signInWithOtp: async () => ({ data: {}, error: null }),
    signInWithOAuth: async () => ({ data: {}, error: null }),
    async verifyOtp({ email, token, type }: { email: string; token: string; type: "email" | "email_change" }) {
      if (token === WRONG_CODE) return refused(403, "otp_expired");
      const id = type === "email_change" ? session()!.user.id : (accounts()[email] ?? `account-${email}`);
      return change("SIGNED_IN", { id, email, is_anonymous: false });
    },
    async signOut() {
      change("SIGNED_OUT", null);
      return { error: null };
    },
  } as unknown as SupabaseClient["auth"];
  return fake.client;
}
