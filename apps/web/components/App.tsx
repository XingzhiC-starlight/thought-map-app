import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasId } from "@/lib/model";
import { isSuperseded, openCanvas, openWorld, startSync, realtimeFeed, type CanvasSession, type Notice, type Sync, type WorldStore, StoreProvider } from "@/lib/store";
import { SIGN_IN_REQUIRED } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { Account } from "./account";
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
  | { kind: "workspace"; email: string; sync: Sync; world: WorldStore }
  | { kind: "canvas"; email: string; sync: Sync; world: WorldStore; id: CanvasId; canvas: "loading" | CanvasSession | "failed" };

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
  const booted = useRef<{ sync: Sync; world: WorldStore; email: string } | null>(null);

  const showNotice = useCallback(
    (notice: Notice) => {
      if (notice.kind === "discarded") showToast(discardedToast(notice.items));
      else setScreen({ kind: "signedOut", note: SESSION_NOTES[notice.pending] }); // ACCT-043: saving has stopped, the store is kept
    },
    [showToast],
  );

  useEffect(() => {
    // ACCT-006: only an arrival from a link or from Google toasts.
    const arrived = window.location.hash.includes("access_token=");
    let live = true;
    let sync: Sync | null = null;

    (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!live) return;
      let session = data.session;
      if (!error && !session && !SIGN_IN_REQUIRED) {
        // No login for now: this browser gets its own anonymous account (see lib/auth.ts).
        const anon = await supabase.auth.signInAnonymously();
        if (!live) return;
        if (anon.error) console.error("Thought Map couldn't start an anonymous session", anon.error);
        session = anon.data.session;
        if (!session) return setScreen({ kind: "failed" });
      }
      if (error || !session) return setScreen({ kind: "signedOut", note: null });
      // Mints this tab's writer id and holds its lock (ACCT-044), opens the pending store or falls back
      // to memory (ACCT-076), and discards every other user's entries (ACCT-061, ACCT-074).
      sync = await startSync({ client: supabase, session, notify: showNotice, feed: realtimeFeed(supabase) });
      // Seam: claim_invites() runs here once sharing exists (ACCT-020, COLLAB-015).
      try {
        const { world, landing } = await openWorld(sync); // load, then replay every canvas but `landing`
        if (!live) return;
        const email = session.user.is_anonymous ? "" : (session.user.email ?? "");
        booted.current = { sync, world, email };
        setScreen({ kind: "workspace", email, sync, world });
        if (arrived) showToast(`Signed in as ${email}`);
        if (landing) void enter(landing); // WS-001; its entries replay inside openCanvas, after its catch-up
      } catch (cause) {
        console.error("Thought Map couldn't load the account's world", cause);
        if (live) setScreen({ kind: "failed" }); // ACCT-021; ACCT-075: the pending store is untouched
      }
    })();

    return () => {
      live = false;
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
    setScreen({ kind: "signedOut", note: null });
    showToast("Signed out");
  }

  const signedIn = screen.kind === "workspace" || screen.kind === "canvas" ? screen : null;
  const backups = useBackups(signedIn?.world ?? null, showToast);
  // Signing out an anonymous account would orphan its canvases, so the menu offers it only with sign-in on.
  const account: Account = {
    email: signedIn?.email ?? "",
    groups: [...(SIGN_IN_REQUIRED ? [[{ label: "Sign out", run: requestSignOut }]] : []), backups.rows],
  };

  return (
    <>
      {screen.kind === "signedOut" && (
        <SignIn
          note={screen.note}
          sendLink={async (email) => {
            const { error } = await supabase.auth.signInWithOtp({
              email,
              options: { emailRedirectTo: window.location.origin },
            });
            if (error) console.error("Sign-in link not sent", error);
            return { ok: !error };
          }}
          continueWithGoogle={() =>
            void supabase.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: window.location.origin },
            })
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
