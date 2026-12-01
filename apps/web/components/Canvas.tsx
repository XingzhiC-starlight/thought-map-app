import { useStatusWord, type CanvasSession } from "@/lib/store";
import { Brand } from "./Brand";
import { StatusWord } from "./StatusWord";

type Props = { state: "loading" | CanvasSession | "failed"; leave: () => void };

// ACCT-027, ACCT-028, WS-004: the bare canvas surface, the failure sentence, and the compass back.
// The map, the dock, the library and the document arrive with their own features.
export function Canvas({ state, leave }: Props) {
  const word = useStatusWord("canvas");
  return (
    <main className="canvas-shell">
      <header className="canvas-header">
        <button className="icon-button" title='Canvases — keeps its state' onClick={leave}>
          <Brand />
        </button>
        {typeof state !== "string" && <StatusWord word={state.role() === "viewer" ? "viewOnly" : word} />}
      </header>
      {state === "failed" ? (
        <div className="failure">Thought Map couldn&apos;t reach this canvas. Reload to try again.</div>
      ) : (
        <section className="canvas-surface" aria-label="Canvas" />
      )}
    </main>
  );
}
