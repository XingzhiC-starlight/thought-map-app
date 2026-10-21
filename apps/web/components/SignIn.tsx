import { useState } from "react";
import { Brand } from "./Brand";

type Step = { kind: "form"; failed: boolean } | { kind: "sent"; address: string };

type Props = {
  sendLink: (email: string) => Promise<{ ok: boolean }>;
  continueWithGoogle: () => void;
  /** ACCT-043: what happened to unsaved work when the session was lost. */
  note?: string | null;
};

// ACCT-001 to ACCT-004, CDLG-020 and CDLG-021.
export function SignIn({ sendLink, continueWithGoogle, note = null }: Props) {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<Step>({ kind: "form", failed: false });
  const canSend = email.includes("@");

  async function send() {
    if (!canSend) return;
    const address = email.trim();
    const { ok } = await sendLink(address);
    setStep(ok ? { kind: "sent", address } : { kind: "form", failed: true });
  }

  return (
    <main className="signin">
      <Brand />
      <div className="dialog" role="dialog" aria-labelledby="signin-title">
        <div className="dialog-title" id="signin-title">
          Sign in
        </div>
        {step.kind === "sent" ? (
          <>
            <div className="dialog-body">
              A sign-in link is on its way to {step.address}. Open it in this browser.
            </div>
            <div className="dialog-actions">
              <button className="button" onClick={() => setStep({ kind: "form", failed: false })}>
                Back
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="dialog-body">
              Your canvases live in your account and open on every device signed into it.
            </div>
            {note && <div className="dialog-note">{note}</div>}
            {step.failed && <div className="dialog-note">Couldn&apos;t send the link — try again in a minute.</div>}
            <input
              className="dialog-field"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-label="Email"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void send();
              }}
            />
            <div className="dialog-actions">
              <button className="button" onClick={continueWithGoogle}>
                Continue with Google
              </button>
              <button className="button dark" disabled={!canSend} onClick={() => void send()}>
                Send sign-in link
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
