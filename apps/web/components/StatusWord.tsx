import type { StatusWord as Word } from "@/lib/store";

// CDLG-030, ACCT-040, COLLAB-005: one status word, in the `● SAVED` grammar.
const COPY = {
  saved: "● SAVED",
  saving: "○ SAVING",
  offline: "○ OFFLINE",
  viewOnly: "○ VIEW ONLY",
} as const;

export function StatusWord({ word }: { word: Word | "viewOnly" }) {
  return (
    <span className={`status-word ${word === "saved" ? "saved" : ""}`} aria-live="polite">
      {COPY[word]}
    </span>
  );
}
