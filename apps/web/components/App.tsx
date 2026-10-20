"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { loadWorld, type World } from "@/lib/world";
import { SignIn } from "./SignIn";
import { Toast, useToast } from "./Toast";
import { Workspace } from "./Workspace";

// ACCT-020 and ACCT-021: what the frame shows.
type Screen =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "failed" }
  | { kind: "workspace"; email: string; world: World };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const { state: toastState, show: showToast } = useToast();

  useEffect(() => {
    // ACCT-006: only an arrival from a link or from Google toasts.
    const arrived = window.location.hash.includes("access_token=");
    let live = true;

    (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (!live) return;
      const session = data.session;
      if (error || !session) return setScreen({ kind: "signedOut" });
      try {
        const world = await loadWorld(supabase, session.user.id);
        if (!live) return;
        const email = session.user.email ?? "";
        setScreen({ kind: "workspace", email, world });
        if (arrived) showToast(`Signed in as ${email}`);
      } catch (cause) {
        console.error("Thought Map couldn't load the account's world", cause);
        if (live) setScreen({ kind: "failed" });
      }
    })();

    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") setScreen({ kind: "signedOut" });
    });
    return () => {
      live = false;
      data.subscription.unsubscribe();
    };
  }, [showToast]);

  async function signOut() {
    // ACCT-031: this browser only.
    await supabase.auth.signOut({ scope: "local" });
    setScreen({ kind: "signedOut" });
    showToast("Signed out");
  }

  return (
    <>
      {screen.kind === "signedOut" && (
        <SignIn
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
      {screen.kind === "workspace" && <Workspace email={screen.email} signOut={() => void signOut()} />}
      <Toast state={toastState} />
    </>
  );
}
