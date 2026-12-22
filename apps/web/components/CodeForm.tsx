import { useEffect, useRef, useState, type ReactNode } from "react";
import { inWebView, type Checked, type How, type Proof, type Sent } from "@/lib/auth";

export type CodeSteps = {
  send: (address: string) => Promise<Sent>;
  check: (address: string, proof: Proof, how: How) => Promise<Checked>;
};

type Props = CodeSteps & {
  /** What the address step says. */
  intro: string | null;
  note?: string | null;
  address?: string;
  /** The address step's other button. */
  other: ReactNode;
};

type Step =
  | { kind: "address"; failure: string | null }
  | { kind: "sending" }
  | { kind: "code"; how: How; news: { failed: boolean; text: string } | null }
  /** The code is being checked, or another is on its way. */
  | { kind: "waiting"; how: How };

const NOT_SENT = {
  unsaved: "Some changes haven't been saved yet. Check your connection, then try again.",
  address: "Couldn't send a code to that address. Check it for typos.",
  later: "Couldn't send the code — try again in a minute.",
} as const;
const NOT_CHECKED = {
  wrong: "That code didn't work. Check the newest email, or send another.",
  unreachable: "Couldn't check the code — try again in a minute.",
} as const;

/** ACCT-003: a code is 6 to 10 digits; people paste it with spaces. No link opens in the web view, so there it can be pasted. */
function proofIn(typed: string): Proof | null {
  const text = typed.replace(/\s/g, "");
  if (/^\d{6,10}$/.test(text)) return { token: text };
  const token_hash = inWebView() && URL.canParse(text) ? new URL(text).searchParams.get("token") : null;
  return token_hash ? { token_hash } : null;
}

// ACCT-002 to ACCT-004: an email address, then the code sent to it. The sign-in screen and a guest's
// dialog both hold it. When a code is right the page moves on by itself (ACCT-037).
export function CodeForm({ send, check, intro, note = null, address: given = "", other }: Props) {
  const [typed, setTyped] = useState(given);
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>({ kind: "address", failure: null });
  const field = useRef<HTMLInputElement>(null);
  const address = typed.trim();
  const ready = proofIn(code);

  useEffect(() => {
    if (step.kind === "address" || step.kind === "code") field.current?.focus();
  }, [step.kind]);

  async function sendTo() {
    if (!address.includes("@")) return;
    setStep({ kind: "sending" });
    const sent = await send(address);
    setCode("");
    setStep(sent.ok ? { kind: "code", how: sent.how, news: null } : { kind: "address", failure: NOT_SENT[sent.why] });
  }
  async function sendAgain(how: How) {
    setStep({ kind: "waiting", how });
    const sent = await send(address);
    if (sent.ok) setCode("");
    setStep(
      sent.ok
        ? { kind: "code", how: sent.how, news: { failed: false, text: "Sent another code. Only the newest one works." } }
        : { kind: "code", how, news: { failed: true, text: NOT_SENT[sent.why] } },
    );
  }
  async function checkIt(how: How) {
    if (!ready) return;
    setStep({ kind: "waiting", how });
    const checked = await check(address, ready, how);
    if (checked !== "ok") setStep({ kind: "code", how, news: { failed: true, text: NOT_CHECKED[checked] } });
  }

  if (step.kind === "address" || step.kind === "sending") {
    const failure = step.kind === "address" ? step.failure : null;
    return (
      <>
        {intro && <div className="dialog-body">{intro}</div>}
        {note && <div className="dialog-note">{note}</div>}
        {failure && (
          <div className="dialog-note" role="alert">
            {failure}
          </div>
        )}
        <input
          ref={field}
          className="dialog-field"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          aria-label="Email"
          readOnly={step.kind === "sending"}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && step.kind === "address") void sendTo();
          }}
        />
        <div className="dialog-actions">
          {other}
          <button className="button dark" disabled={step.kind === "sending" || !address.includes("@")} onClick={() => void sendTo()}>
            Send code
          </button>
        </div>
      </>
    );
  }

  const { how } = step;
  const waiting = step.kind === "waiting";
  const news = step.kind === "code" ? step.news : null;
  return (
    <>
      <div className="dialog-body">
        {/* The hosted project's own mail holds a link and no code, until custom SMTP lets its templates be edited. */}
        {`We sent an email to ${address}. `}
        {inWebView() ? "Enter its code, or copy its link and paste it here." : "Open its link in this browser, or enter its code here."}
      </div>
      {news && (
        <div className={news.failed ? "dialog-note" : "dialog-body"} role={news.failed ? "alert" : "status"}>
          {news.text}
        </div>
      )}
      <input
        ref={field}
        className="dialog-field"
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Code"
        readOnly={waiting}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !waiting) void checkIt(how);
        }}
      />
      <div className="dialog-actions">
        <button className="button" disabled={waiting} onClick={() => setStep({ kind: "address", failure: null })}>
          Back
        </button>
        <button className="button" disabled={waiting} onClick={() => void sendAgain(how)}>
          Send again
        </button>
        <button className="button dark" disabled={waiting || !ready} onClick={() => void checkIt(how)}>
          Continue
        </button>
      </div>
    </>
  );
}
