import type { AuthError, Session, SupabaseClient } from "@supabase/supabase-js";
import { failureOf } from "./failure";

// Who this browser is signed in as (ACCT-001 to ACCT-009, ACCT-034 to ACCT-038). A visitor starts as a
// guest: a Supabase anonymous user, so auth.uid(), RLS and save_items treat guests and accounts alike.
// A guest's session is the only key to its canvases, so whatever may replace that session goes through here.

/** VITE_REQUIRE_SIGN_IN=true: no guests. A visitor without a session gets the sign-in screen. */
export const SIGN_IN_REQUIRED = import.meta.env.VITE_REQUIRE_SIGN_IN === "true";

/** The Mac app shows this page in a web view with storage of its own, which no emailed link opens in. */
export const inWebView = (): boolean =>
  !!(window as { webkit?: { messageHandlers?: { ideator?: unknown } } }).webkit?.messageHandlers?.ideator;

/** ACCT-002: Google refuses to sign anyone in inside a web view. */
export const offersGoogle = (): boolean => import.meta.env.VITE_GOOGLE_SIGN_IN === "true" && !inWebView();

// ---- what this browser remembers ----

/** An account has been signed in here, so a missing session means signed out, not a new visitor. */
const HAD_ACCOUNT = "thought-map-had-account";
/** ACCT-036: the way back to the guest's canvases once an account's session has replaced the guest's. */
const TICKET = "thought-map-guest-ticket";
interface Ticket {
  readonly guest: string;
  readonly secret: string;
  /** The address a code was last sent to. */
  readonly email: string;
}
/** ACCT-037: the guest whose canvases moved, and the account they moved to. */
const MOVED = "thought-map-moved-guest";
interface Moved {
  readonly from: string;
  readonly to: string;
}

function remembered<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null; // storage blocked
  }
}
const remember = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

function rememberAccount(): void {
  try {
    remember(HAD_ACCOUNT, true);
  } catch {
    // Storage blocked: the session does not outlive this page either.
  }
}
/** ACCT-035: the guest of this browser is an account now. Its canvases stay with it, so no other account takes them in. */
export function guestSaved(): void {
  rememberAccount();
  localStorage.removeItem(TICKET);
}

// ---- the session a page starts with ----

export type Start =
  | { readonly kind: "signedOut"; readonly note: string | null }
  | {
      readonly kind: "session";
      readonly session: Session;
      readonly movedFrom: string | null;
      readonly toast: string | null;
      /** ACCT-038: the address of a link this guest's browser did not follow. */
      readonly linkFor: string | null;
    };

export const savedTo = (email: string) => `Saved to ${email}`;
const signedInAs = (email: string) => `Signed in as ${email}`;
const DEAD_LINK = "That link has expired or was already used.";

/** The server gave no verdict: no network, a server error, or a rate limit. */
const unanswered = (error: AuthError | null): boolean => error !== null && (error.status === 429 || failureOf(error) === "retry");

/** The stored session, refreshed if it was due. Throws when that got no answer: it may still be good. */
async function storedSession(client: SupabaseClient): Promise<Session | null> {
  const { data, error } = await client.auth.getSession();
  if (unanswered(error)) throw error;
  return data.session;
}

/**
 * ACCT-020: follows a sign-in link the page was opened with, makes a guest of a new visitor, and moves a
 * guest's canvases into the account that replaced it. Throws when any of it got no answer; a reload then
 * finds everything where it was and tries again.
 */
export async function startSession(client: SupabaseClient): Promise<Start> {
  const link = new URLSearchParams(window.location.hash.slice(1));
  const changedUser = window.history.state === CHANGED_USER;
  let session = await storedSession(client);
  let toast: string | null = null;
  let linkFor: string | null = null;
  let dead = link.has("error_code");

  const tokens = { access_token: link.get("access_token") ?? "", refresh_token: link.get("refresh_token") ?? "" };
  if (tokens.access_token) {
    const { data, error } = await client.auth.getUser(tokens.access_token);
    if (unanswered(error)) throw error;
    const guest = session?.user.is_anonymous ? session.user.id : null;
    const email = data.user?.email ?? "";
    if (!data.user) dead = true;
    // ACCT-038: following it would drop the guest's session with nothing to bring its canvases along, and anyone can
    // send a person a link to an account of their own. Only the address typed here, or the guest itself, may follow.
    else if (guest && data.user.id !== guest && remembered<Ticket>(TICKET)?.email !== email) linkFor = email;
    else {
      const set = await oneTabAtATime(() => client.auth.setSession(tokens));
      if (set.error) throw set.error;
      session = set.data.session;
      toast = data.user.id === guest ? savedTo(email) : signedInAs(email);
    }
  }
  if (tokens.access_token || dead || changedUser) window.history.replaceState(null, "", window.location.pathname + window.location.search);

  if (!session) {
    // A ticket without a session: the account that replaced the guest is gone, and the next one takes the canvases in.
    if (SIGN_IN_REQUIRED || inWebView() || remembered(HAD_ACCOUNT) || remembered(TICKET)) return { kind: "signedOut", note: dead ? DEAD_LINK : null };
    session = await newGuest(client);
  }
  if (session.user.is_anonymous) return { kind: "session", session, movedFrom: null, toast: dead ? DEAD_LINK : null, linkFor };
  rememberAccount();
  if (changedUser) toast = signedInAs(session.user.email ?? "");
  return { kind: "session", session, movedFrom: await claimGuest(client, session.user.id), toast: dead ? DEAD_LINK : toast, linkFor };
}

function newGuest(client: SupabaseClient): Promise<Session> {
  return oneTabAtATime(async () => {
    const other = await storedSession(client); // a tab opened with this one was first
    if (other) return other;
    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    return data.session!;
  });
}

/** ACCT-036: hands in the ticket. It is kept until the server has answered, and handing it in twice is harmless. */
async function claimGuest(client: SupabaseClient, account: string): Promise<string | null> {
  const ticket = remembered<Ticket>(TICKET);
  // A guest that became this very account has nothing to move.
  if (ticket && ticket.guest !== account) {
    remember(MOVED, { from: ticket.guest, to: account } satisfies Moved);
    const { error } = await client.rpc("claim_guest_canvases", { p_secret: ticket.secret });
    if (error) throw error;
  }
  if (ticket) localStorage.removeItem(TICKET);
  const moved = remembered<Moved>(MOVED);
  return moved?.to === account ? moved.from : null;
}

/** This tab's history entry keeps it across the reload, so the page that comes up can say who is signed in. */
const CHANGED_USER = "changed-user";

/** ACCT-037: another user's canvases are a new page. */
export function reloadAsNewUser(): void {
  window.history.replaceState(CHANGED_USER, "");
  window.location.reload();
}

// ---- the code ----

/** How the server checks the code it sent: it signs in to an account, or gives this guest its address. */
export type How = "email" | "email_change";
export type Sent = { readonly ok: true; readonly how: How } | { readonly ok: false; readonly why: "unsaved" | "address" | "later" };
export type Checked = "ok" | "wrong" | "unreachable";
/** ACCT-003: what the email carries, the code or the token in its link. */
export type Proof = { readonly token: string } | { readonly token_hash: string };

const BAD_ADDRESS = new Set(["email_address_invalid", "email_address_not_authorized", "validation_failed"]);

/** Two tabs changing the user at once would overwrite each other's session. */
async function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request("thought-map-user", work) : work();
}

/** ACCT-003, ACCT-035, ACCT-036: emails a code. `guest` is the guest this page shows, or null on the sign-in screen. */
export function sendCode(client: SupabaseClient, guest: string | null, address: string): Promise<Sent> {
  const refused = (error: { code?: string }): Sent => {
    console.error("The code was not sent", error);
    return { ok: false, why: BAD_ADDRESS.has(error.code ?? "") ? "address" : "later" };
  };
  const emailRedirectTo = window.location.origin;
  return oneTabAtATime(async () => {
    try {
      if (guest !== null) {
        // Another tab has just signed in: updateUser would change that account's address.
        if ((await storedSession(client))?.user.id !== guest) return { ok: false, why: "later" };
        const { error } = await client.auth.updateUser({ email: address }, { emailRedirectTo });
        if (!error) return { ok: true, how: "email_change" };
        if (error.code !== "email_exists") return refused(error);
        await holdTicket(client, guest, address);
      }
      const { error } = await client.auth.signInWithOtp({ email: address, options: { emailRedirectTo, shouldCreateUser: guest === null } });
      return error ? refused(error) : { ok: true, how: "email" };
    } catch (cause) {
      return refused(cause as { code?: string });
    }
  });
}

/** ACCT-036: stored before the email that can end the guest's session is asked for. */
async function holdTicket(client: SupabaseClient, guest: string, address: string): Promise<void> {
  const held = remembered<Ticket>(TICKET);
  let secret = held?.guest === guest ? held.secret : null;
  if (secret === null) {
    const { data, error } = await client.rpc("offer_guest_canvases");
    if (error) throw error;
    secret = data as string;
  }
  remember(TICKET, { guest, secret, email: address.toLowerCase() } satisfies Ticket);
}

/** On "ok" the auth listener has already heard of the new session (ACCT-037). */
export function checkCode(client: SupabaseClient, guest: string | null, address: string, proof: Proof, how: How): Promise<Checked> {
  return oneTabAtATime(async () => {
    if (guest !== null && (await storedSession(client))?.user.id !== guest) return "unreachable";
    const { error } = await client.auth.verifyOtp("token" in proof ? { ...proof, email: address, type: how } : { ...proof, type: how });
    if (!error) return "ok";
    if (unanswered(error)) return "unreachable";
    // The link in the same email, opened on another device, has used up the code and saved this guest.
    if (how === "email_change" && (await client.auth.refreshSession()).data.user?.is_anonymous === false) return "ok";
    return "wrong";
  });
}
