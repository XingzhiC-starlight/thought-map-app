"use client";

import { useEffect, useRef, useState } from "react";
import { Brand } from "./Brand";

type Props = { email: string; signOut: () => void };

// WS-002 and WS-009: the Canvases page of an account with nothing in it yet.
// Creating a canvas, the tiles, the view toggle and the status word arrive with the canvas.
export function Workspace({ email, signOut }: Props) {
  return (
    <main className="workspace">
      <header className="workspace-header">
        <Brand />
        <AccountMenu email={email} signOut={signOut} />
      </header>
      <section className="workspace-content">
        <div className="grid">
          <div className="create-tile" title="New canvas">
            <svg width="15" height="15" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M7 1 V13 M1 7 H13" stroke="#9A7B4F" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
      </section>
    </main>
  );
}

// ACCT-030 and CWS-005. `Delete account…` arrives with delete_account().
function AccountMenu({ email, signOut }: Props) {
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
          <button className="menu-row" role="menuitem" onClick={signOut}>
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
