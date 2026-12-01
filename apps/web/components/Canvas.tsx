import type { CanvasSession, WorldStore } from "@/lib/store";
import { CanvasShell } from "./canvas/CanvasShell";

type Props = {
  state: "loading" | CanvasSession | "failed";
  world: WorldStore;
  leave: () => void;
  toast: (text: string) => void;
  email: string;
  signOut: (() => void) | null;
  deleteAccount: (() => void) | null;
};

// ACCT-027, ACCT-028: the bare canvas surface while loading, the failure sentence, then the shell.
export function Canvas({ state, world, leave, toast, email, signOut, deleteAccount }: Props) {
  if (state === "failed") return <div className="failure">Thought Map couldn&apos;t reach this canvas. Reload to try again.</div>;
  if (state === "loading") return <main className="canvas-loading" aria-label="Canvas" />;
  return <CanvasShell key={state.id} session={state} world={world} leave={leave} toast={toast} email={email} signOut={signOut} deleteAccount={deleteAccount} />;
}
