import "./notes.css";
import { Fragment, type ReactNode } from "react";
import { fingerprint } from "@/lib/connectors/importer";
import type { Block, CanvasView, Mark, Question } from "@/lib/model";
import { listMark } from "./page/model";

// NEW-76: a question's note (its canonical answer, OM-022) can be read before the question joins a
// document. Read-only here; a document's section is where it is written.

/** The answer as rows: paragraphs, and list items indented by depth, marked as a document marks them (DOC-064). */
export function NoteBody({ blocks }: { blocks: readonly Block[] }) {
  if (!blocks.some((b) => b.text.trim() !== "")) return <div className="note-empty">No note yet.</div>;
  const counts: number[] = [];
  return (
    <div className="note-body">
      {blocks.map((b) => {
        if (b.kind !== "li") {
          counts.length = 0;
          return (
            <p key={b.id} className="note-p">
              <Inline text={b.text} marks={b.marks} />
            </p>
          );
        }
        counts.length = b.depth + 1;
        counts[b.depth] = b.list === "ol" ? (counts[b.depth] ?? 0) + 1 : 0;
        return (
          <div key={b.id} className="note-li" style={{ paddingLeft: 22 + b.depth * 18 }}>
            <span className="note-marker">{listMark(b.list, b.depth, counts[b.depth])}</span>
            <Inline text={b.text} marks={b.marks} />
          </div>
        );
      })}
    </div>
  );
}

/** OM-044: bold and highlight runs, split at every mark edge. */
function Inline({ text, marks }: { text: string; marks: readonly Mark[] }) {
  if (marks.length === 0) return <>{text}</>;
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])])]
    .map((c) => Math.max(0, Math.min(text.length, c)))
    .sort((a, b) => a - b);
  const parts: ReactNode[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [s, e] = [cuts[i], cuts[i + 1]];
    if (s === e) continue;
    const has = (kind: Mark["kind"]) => marks.some((m) => m.kind === kind && m.start <= s && m.end >= e);
    let run: ReactNode = text.slice(s, e);
    if (has("bold")) run = <strong>{run}</strong>;
    if (has("highlight")) run = <mark>{run}</mark>;
    parts.push(<Fragment key={s}>{run}</Fragment>);
  }
  return <>{parts}</>;
}

/** "ideator-local" → "Ideator Local": a source's name when no feed is at hand to give it. */
export const sourceName = (id: string) => id.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

/** The Note popover's content: the answer, and for an imported question whether it still follows its card. */
export function NoteCard({ view, question }: { view: CanvasView; question: Question }) {
  const blocks = view.answerOf(question.id);
  const origin = question.origin;
  const follows = origin ? fingerprint(question.text, blocks) === origin.applied : false;
  return (
    <div className="note-card">
      <NoteBody blocks={blocks} />
      {origin && (
        <div className="note-origin">
          {follows
            ? `From ${sourceName(origin.source)}. Edits to the card show up here.`
            : `From ${sourceName(origin.source)}, then edited on the map, so edits to the card no longer show up here.`}
        </div>
      )}
    </div>
  );
}
