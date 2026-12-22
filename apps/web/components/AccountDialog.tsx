import { CodeForm, type CodeSteps } from "./CodeForm";

/** ACCT-034: what a guest opened the dialog for. ACCT-038: `link` is the address of a link this browser did not follow. */
export type Ask = { readonly kind: "save" } | { readonly kind: "signIn" } | { readonly kind: "link"; readonly address: string };

const COPY = {
  save: {
    title: "Save to an account",
    intro: "Your canvases are only in this browser. Add your email to open them anywhere and keep them safe. If that address already has an account, they join it.",
  },
  signIn: { title: "Sign in", intro: "We'll email you a code. If the address is new, it gets an account." },
} as const;

type Props = CodeSteps & { ask: Ask; close: () => void };

// ACCT-034, CDLG-022: a guest's way to an account.
export function AccountDialog({ ask, close, send, check }: Props) {
  const { title, intro } =
    ask.kind === "link"
      ? { title: "Sign in", intro: `You opened a sign-in link for ${ask.address}. Send a code from here instead, so the canvases in this browser come along.` }
      : COPY[ask.kind];
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        className="dialog"
        role="dialog"
        aria-labelledby="account-title"
        // Focusable, so a key pressed after a click on its text stays here too and never reaches the canvas.
        tabIndex={-1}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") close();
        }}
      >
        <div className="dialog-title" id="account-title">
          {title}
        </div>
        <CodeForm
          send={send}
          check={check}
          intro={intro}
          address={ask.kind === "link" ? ask.address : ""}
          other={
            <button className="button" onClick={close}>
              Cancel
            </button>
          }
        />
      </div>
    </div>
  );
}
