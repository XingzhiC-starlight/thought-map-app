import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasId } from "@/lib/model";
import { isSuperseded, openCanvas, openWorld, startSync, realtimeFeed, type CanvasSession, type Notice, type Sync, type WorldStore, StoreProvider } from "@/lib/store";
import { checkCode, guestSaved, offersGoogle, reloadAsNewUser, savedTo, sendCode, startSession } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { Account } from "./account";
import { AccountDialog, type Ask } from "./AccountDialog";
import { Canvas } from "./Canvas";
import { SignIn } from "./SignIn";
import { Toast, useToast } from "./Toast";
import { useBackups } from "./useBackups";
import { Workspace } from "./Workspace";

// ACCT-020, ACCT-021, ACCT-027, ACCT-028: what the frame shows.
type Screen =
  | { kind: "loading" }
  | { kind: "signedOut"; note: string | null }
  | { kind: "failed" }
  | { kind: "workspace"; sync: Sync; world: WorldStore }
  | { kind: "canvas"; sync: Sync; world: WorldStore; id: CanvasId; canvas: "loading" | CanvasSession | "failed" };

// ACCT-043: which sign-in note to show.
const SESSION_NOTES = {
  kept: "Your session expired. Sign in again to save your recent changes.",
  lost: "Your session expired — anything not yet saved was lost.",
  none: "Your session expired.",
} as const;

// ACCT-017.
const discardedToast = (n: number) =>
  n === 1 ? "1 offline edit discarded — someone changed it first" : `${n} offline edits discarded — someone changed those first`;

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const { state: toastState, show: showToast } = useToast();
  const [signOutDialog, setSignOutDialog] = useState(false);
  /** ACCT-034: the guest's dialog; null while it is closed. */
  const [ask, setAsk] = useState<Ask | null>(null);
  /** Empty for a guest. */
  const [email, setEmail] = useState("");
  const booted = useRef<{ sync: Sync; world: WorldStore } | null>(null);
  /** ACCT-037: whose canvases this page shows; null on the sign-in screen. */
  const shown = useRef<{ id: string; guest: boolean } | null>(null);

  const showNotice = useCallback(
    (notice: Notice) => {
      if (notice.kind === "discarded") return showToast(discardedToast(notice.items));
      // ACCT-043: saving has stopped, the store is kept. A guest has nothing to sign in to again.
      const guest = shown.current?.guest;
      shown.current = null;
      setAsk(null);
      setScreen(guest ? { kind: "failed" } : { kind: "signedOut", note: SESSION_NOTES[notice.pending] });
    },
    [showToast],
  );

  useEffect(() => {
    let live = true;
    let sync: Sync | null = null;
    let unsubscribe = () => {};

    // ACCT-037: a code typed here, a link opened in another tab and a sign-in there all arrive as a new session.
    let seen: string | null = null;
    const onSession = (session: Session | null) => {
      if (!session) return; // the engine notices a session that ended (ACCT-043)
      const { user, access_token: token } = session;
      // Coming back to the front, a tab hears its stored session again; on the sign-in screen that one is spent.
      const repeated = token === seen;
      seen = token;
      if (user.id !== shown.current?.id) {
        if (!repeated) void Promise.resolve(sync?.stop()).then(reloadAsNewUser); // stop puts what is unsaved in the pending store
      } else if (shown.current.guest && !user.is_anonymous) {
        shown.current = { id: user.id, guest: false };
        guestSaved();
        setEmail(user.email ?? "");
        setAsk(null);
        showToast(savedTo(user.email ?? ""));
      }
    };

    (async () => {
      try {
        const start = await startSession(supabase);
        if (!live) return;
        if (start.kind === "signedOut") setScreen({ kind: "signedOut", note: start.note });
        else {
          const { user, access_token } = start.session;
          shown.current = { id: user.id, guest: !!user.is_anonymous };
          seen = access_token;
          setEmail(user.is_anonymous ? "" : (user.email ?? ""));
        }
        // Tells of the stored session first, so a change since startSession read it is not missed.
        const { data } = supabase.auth.onAuthStateChange((_event, session) => onSession(session));
        unsubscribe = () => data.subscription.unsubscribe();
        if (start.kind === "signedOut") return;
        // Mints this tab's writer id and holds its lock (ACCT-044), opens the pending store or falls back
        // to memory (ACCT-076), takes in a moved guest's entries (ACCT-037), and discards every other
        // user's (ACCT-061, ACCT-074).
        sync = await startSync({ client: supabase, session: start.session, movedFrom: start.movedFrom, notify: showNotice, feed: realtimeFeed(supabase) });
        // Seam: claim_invites() runs here once sharing exists (ACCT-020, COLLAB-015).
        const { world, landing } = await openWorld(sync); // load, then replay every canvas but `landing`
        if (!live) return;
        booted.current = { sync, world };
        setScreen({ kind: "workspace", sync, world });
        if (start.toast) showToast(start.toast);
        if (start.linkFor) setAsk({ kind: "link", address: start.linkFor });
        if (landing) void enter(landing); // WS-001; its entries replay inside openCanvas, after its catch-up
      } catch (cause) {
        console.error("Thought Map couldn't load the account's world", cause);
        if (live) setScreen({ kind: "failed" }); // ACCT-021; ACCT-075: the pending store is untouched
      }
    })();

    return () => {
      live = false;
      unsubscribe();
      void sync?.stop(); // StrictMode runs this effect twice; stop keeps the pending store and is idempotent
    };
  }, [showNotice, showToast]);

  async function enter(id: CanvasId) {
    const boot = booted.current;
    if (!boot) return;
    setScreen({ kind: "canvas", ...boot, id, canvas: "loading" }); // ACCT-027: the bare canvas surface, nothing on it
    try {
      // One open canvas per tab: a newer enter() supersedes this one inside the store, which also
      // covers StrictMode's double effect. No AbortController in the app.
      const canvas = await openCanvas(boot.world, id);
      setScreen({ kind: "canvas", ...boot, id, canvas });
    } catch (cause) {
      if (isSuperseded(cause)) return;
      console.error("Thought Map couldn't load the canvas", cause);
      setScreen({ kind: "canvas", ...boot, id, canvas: "failed" }); // ACCT-028
    }
  }

  function leave(canvas: CanvasSession | "loading" | "failed") {
    if (typeof canvas !== "string") canvas.close(); // ACCT-027: stops live changes; the undo stacks go with the session (WS-006)
    const boot = booted.current;
    if (boot) setScreen({ kind: "workspace", ...boot }); // its unconfirmed changes keep draining in the background
  }

  // ACCT-031: with a save pending or failed, Sign out asks first.
  function requestSignOut() {
    const boot = booted.current;
    if (!boot) return;
    if (boot.sync.state().unsaved) setSignOutDialog(true);
    else void signOut();
  }
  async function signOut() {
    const boot = booted.current;
    setSignOutDialog(false);
    if (screen.kind === "canvas" && typeof screen.canvas !== "string") screen.canvas.close();
    // ACCT-031, ACCT-074: this browser only; empties this user's pending store, then signs out.
    await boot?.sync.signOut();
    booted.current = null;
    shown.current = null;
    setScreen({ kind: "signedOut", note: null });
    showToast("Signed out");
  }

  const signedIn = screen.kind === "workspace" || screen.kind === "canvas" ? screen : null;
  const backups = useBackups(signedIn?.world ?? null, showToast);
  // ACCT-030. Signing out a guest would lose its canvases, so a guest gets the way to an account in its place.
  const guest = email ? null : { save: () => setAsk({ kind: "save" }), signIn: () => setAsk({ kind: "signIn" }) };
  const account: Account = {
    email,
    guest,
    groups: [[guest ? { label: "Save to an account…", run: guest.save } : { label: "Sign out", run: requestSignOut }], backups.rows],
  };

  return (
    <>
      {screen.kind === "signedOut" && (
        <SignIn
          note={screen.note}
          send={(address) => sendCode(supabase, null, address)}
          check={(address, proof, how) => checkCode(supabase, null, address, proof, how)}
          continueWithGoogle={
            offersGoogle()
              ? () => void supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } })
              : null
          }
        />
      )}
      {screen.kind === "failed" && (
        <div className="failure">Thought Map couldn&apos;t reach your canvases. Reload to try again.</div>
      )}
      {signedIn && (
        <StoreProvider sync={signedIn.sync} world={signedIn.world} canvas={signedIn.kind === "canvas" && typeof signedIn.canvas !== "string" ? signedIn.canvas : null}>
          {signedIn.kind === "workspace" && (
            <Workspace
              world={signedIn.world}
              account={account}
              backups={backups.canvas}
              enter={(id) => void enter(id)}
              toast={showToast}
            />
          )}
          {signedIn.kind === "canvas" && (
            <Canvas
              state={signedIn.canvas}
              world={signedIn.world}
              leave={() => leave(signedIn.canvas)}
              toast={showToast}
              account={account}
            />
          )}
        </StoreProvider>
      )}
      {signedIn && ask && (
        <AccountDialog
          ask={ask}
          close={() => setAsk(null)}
          send={async (address) => {
            // ACCT-034: an account can't save what this guest left unsaved, so that goes first.
            if (!(await signedIn.sync.settled())) return { ok: false, why: "unsaved" };
            return sendCode(supabase, shown.current?.id ?? null, address);
          }}
          check={(address, proof, how) => checkCode(supabase, shown.current?.id ?? null, address, proof, how)}
        />
      )}
      {signOutDialog && (
        <div className="dialog-backdrop">
          <div className="dialog dark" role="dialog" aria-labelledby="signout-title">
            <div className="dialog-title" id="signout-title">
              Sign out?
            </div>
            <div className="dialog-body">Some changes haven&apos;t been saved yet. Signing out now loses them.</div>
            <div className="dialog-actions">
              <button className="button" onClick={() => setSignOutDialog(false)}>
                Cancel
              </button>
              <button className="button dark" onClick={() => void signOut()}>
                Sign out anyway
              </button>
            </div>
          </div>
        </div>
      )}
      {backups.element}
      <Toast state={toastState} />
    </>
  );
}
