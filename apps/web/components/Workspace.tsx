import { useEffect, useRef, useState } from "react";
import type { CanvasId } from "@/lib/model";
import { useStatusWord, useWorld } from "@/lib/store";
import { Brand } from "./Brand";
import { StatusWord } from "./StatusWord";

type Props = { email: string; signOut: (() => void) | null; enter: (id: CanvasId) => void };

// WS-002 and WS-009: the Canvases page. Tiles, create and rename arrive with their own features;
// until then each canvas the world holds is a plain row that enters it.
export function Workspace({ email, signOut, enter }: Props) {
  const canvases = useWorld((world) => world.canvases);
  const word = useStatusWord("workspace");
  return (
    <main className="workspace">
      <header className="workspace-header">
        <Brand />
        <StatusWord word={word} />
        <AccountMenu email={email} signOut={signOut} />
      </header>
      <section className="workspace-content">
        <div className="grid">
          <div className="create-tile" title="New canvas">
            <svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 1 V13 M1 7 H13" stroke="#9A7B4F" strokeWidth="1.5" />
            </svg>
          </div>
          {canvases.map((canvas) => (
            <button key={canvas.id} className="create-tile" onClick={() => enter(canvas.id)}>
              {canvas.name}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

// ACCT-030 and CWS-005. `Delete account…` arrives with delete_account().
function AccountMenu({ email, signOut }: { email: string; signOut: (() => void) | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="account" ref={ref}>
      <button className="icon-button" title="Account" onClick={() => setOpen((o) => !o)}>
        ⋮
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-email">{email}</div>
          {signOut && (
            <button className="menu-row" role="menuitem" onClick={signOut}>
              Sign out
            </button>
          )}
        </div>
      )}
    </div>
  );
}
