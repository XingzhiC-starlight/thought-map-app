import type { StatusWord as Word } from "@/lib/store";

// CDLG-030, ACCT-040, COLLAB-005: one status word, drawn as a dot and a word.
const COPY = {
  saved: "Saved",
  saving: "Saving…",
  offline: "Offline",
  viewOnly: "View only",
} as const;

export function StatusWord({ word }: { word: Word | "viewOnly" }) {
  return (
    <span className={`status-word ${word === "saved" ? "saved" : ""}`} aria-live="polite">
      {COPY[word]}
    </span>
  );
}
