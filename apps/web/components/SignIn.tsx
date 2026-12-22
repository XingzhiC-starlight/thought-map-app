import { Brand } from "./Brand";
import { CodeForm, type CodeSteps } from "./CodeForm";

type Props = CodeSteps & {
  /** ACCT-002: null hides the button. */
  continueWithGoogle: (() => void) | null;
  /** ACCT-043: what happened to unsaved work when the session was lost; or that a link was dead (ACCT-006). */
  note?: string | null;
};

// ACCT-001 to ACCT-004, CDLG-020 and CDLG-021.
export function SignIn({ send, check, continueWithGoogle, note = null }: Props) {
  return (
    <main className="signin">
      <Brand />
      <div className="dialog" role="dialog" aria-labelledby="signin-title">
        <div className="dialog-title" id="signin-title">
          Sign in
        </div>
        <CodeForm
          send={send}
          check={check}
          intro={null}
          note={note}
          other={
            continueWithGoogle && (
              <button className="button" onClick={continueWithGoogle}>
                Continue with Google
              </button>
            )
          }
        />
      </div>
    </main>
  );
}
