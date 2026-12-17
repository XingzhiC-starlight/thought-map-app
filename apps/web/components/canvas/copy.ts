import type { MovePlan, Stake } from "./ops";
import { truncate52 } from "./ops";

// The dialog and toast sentences of deletion.md and motion-and-copy.md, assembled verbatim.

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const quoted = (name: string) => `"${truncate52(name) || "Untitled"}"`;

/** DEL-011, DEL-012, DEL-013. */
export function deleteQuestionsDialog(q: number, arrows: number, stakes: readonly Stake[], writtenCount: number) {
  const title = q === 1 ? "Delete this question?" : `Delete ${q} questions?`;
  let body = q === 1 ? "The question node" : `All ${q} question nodes`;
  if (arrows > 0) body += ` and ${arrows} ${plural(arrows, "arrow", "arrows")}`;
  body += q === 1 && arrows === 0 ? " is" : " are";
  body += " removed from the map.";
  if (stakes.length === 0) {
    if (writtenCount > 0) body += q === 1 ? " Its written answer is destroyed too." : ` ${writtenCount} written answers are destroyed too.`;
  } else {
    body += q === 1 ? " Its section is" : " Their sections are";
    body += stakes.length === 1 ? " removed from the 1 document named below" : ` removed from all ${stakes.length} documents named below`;
    if (writtenCount > 0) body += q === 1 ? ", and its written answer is destroyed. There is no undo." : ", and their written answers are destroyed. There is no undo.";
    else body += ".";
    body += emptiedSentence(stakes.filter((s) => s.emptied).length);
  }
  const confirm = stakes.length > 0 ? "Delete everywhere" : q === 1 ? "Delete question" : "Delete questions";
  return { title, body, confirm };
}
const emptiedSentence = (e: number) =>
  e === 0 ? "" : e === 1 ? " The 1 document left with no sections, marked below, is deleted too." : ` The ${e} documents left with no sections, marked below, are deleted too.`;

/** DEL-031, DEL-032. */
export function convertDialog(q: number, stakes: readonly Stake[], writtenCount: number) {
  const title = q === 1 ? "Convert this question to a shape?" : `Convert ${q} questions to shapes?`;
  let body =
    q === 1
      ? "It keeps its look and loses its badge."
      : "They keep their look and lose their badges.";
  if (stakes.length === 0) {
    if (writtenCount > 0)
      body += q === 1 ? " Its written answer is destroyed." : ` ${writtenCount} written answers are destroyed.`;
  } else {
    body += q === 1 ? " It appears in " : " They appear in ";
    body += stakes.length === 1 ? "the 1 document named below — " : `the ${stakes.length} documents named below — `;
    body += q === 1 ? "converting removes its section" : "converting removes their sections";
    if (writtenCount > 0) body += q === 1 ? ", and destroys its written answer. There is no undo." : ", and destroys their written answers. There is no undo.";
    else body += ".";
    body += emptiedSentence(stakes.filter((s) => s.emptied).length);
  }
  return { title, body, confirm: q === 1 ? "Convert to shape" : "Convert to shapes" };
}

/** DEL-014. */
export const deletedEverywhereToast = (e: number) => (e === 0 ? "Deleted everywhere" : `Deleted everywhere — ${e} emptied ${plural(e, "document", "documents")} deleted`);
/** DEL-034. */
export function convertedToast(q: number, docs: number, emptied: number, anyWritten: boolean): string {
  if (docs > 0) return `Converted — sections removed from ${docs} ${plural(docs, "document", "documents")}${emptied > 0 ? `, ${emptied} emptied ${plural(emptied, "document", "documents")} deleted` : ""}`;
  if (anyWritten) return "Now a shape — answer discarded";
  return q === 1 ? "Now a shape" : `${q} questions are now shapes`;
}

/** DEL-029, NEW-79: no target when the last questions went out of their frames. */
export function moveEmptiesDialog(emptied: readonly Stake[], target: string | null) {
  const one = emptied.length === 1;
  const title = one ? `Delete ${quoted(emptied[0].name)}?` : `Delete ${emptied.length} documents?`;
  let body =
    target === null
      ? one
        ? "Moving its last question out of its frame leaves it with no sections, so it is deleted."
        : "Moving their last questions out of their frames leaves them with no sections, so they are deleted."
      : one
        ? `Moving its last question to ${quoted(target)} leaves it with no sections, so it is deleted.`
        : `Moving their last questions to ${quoted(target)} leaves them with no sections, so they are deleted.`;
  if (emptied.some((s) => s.ownText)) body += one ? " Its own text is destroyed with it." : " Their own text is destroyed with them.";
  body += " There is no undo.";
  return { title, body, confirm: "Move and delete" };
}
const emptiedSuffix = (e: number) => (e > 0 ? ` — ${e} emptied ${plural(e, "document", "documents")} deleted` : "");
/** DOC-022, FRAME-033. */
export function addedToast(name: string, moved: boolean, emptied: number): string {
  return `${moved ? "Moved to" : "Added to"} ${quoted(name)}${emptiedSuffix(emptied)}`;
}
/** FRAME-033, NEW-79. */
export function moveToasts(plan: Pick<MovePlan, "joins" | "leaves" | "emptied">): string[] {
  const e = plan.emptied.length;
  if (plan.joins.length > 0) return plan.joins.map((j) => addedToast(j.name, j.moved, e));
  if (plan.leaves.length === 0) return [];
  const head = plan.leaves.length === 1 ? removedToast(plan.leaves[0].name) : `Removed from ${plan.leaves.length} documents`;
  return [head + emptiedSuffix(e)];
}
/** DOC-014. */
export function compiledToast(n: number, taken: number, emptied: number): string {
  let t = taken === 0 ? `Compiled ${n} ${plural(n, "question", "questions")}` : `Compiled ${n} ${plural(n, "question", "questions")} — ${taken} taken from ${taken === 1 ? "another document" : "other documents"}`;
  if (emptied > 0) t += `, ${emptied} emptied ${plural(emptied, "document", "documents")} deleted`;
  return t;
}
/** NEW-81. */
export const archiveLabel = (n: number) => (n === 1 ? "Archive" : `Archive ${n}`);
/** NEW-81, in compiledToast's form. */
export function archivedToast(n: number, taken: number, emptied: number): string {
  const head = `Archived ${n} ${plural(n, "question", "questions")}`;
  if (taken === 0) return head + emptiedSuffix(emptied);
  return `${head} — ${taken} taken from ${taken === 1 ? "another document" : "other documents"}${emptied > 0 ? `, ${emptied} emptied ${plural(emptied, "document", "documents")} deleted` : ""}`;
}
/** DEL-050. */
export function deleteDocDialog(name: string) {
  return {
    title: `Delete ${quoted(name)}?`,
    body: "Its questions and answers stay on the map.",
    confirm: "Delete document",
  };
}
/** DEL-022. */
export function lastSectionDialog(name: string, own: boolean) {
  return {
    title: `Delete ${quoted(name)}?`,
    body: `This is its last section, so the document is deleted too.${own ? " Its own text is destroyed with it." : ""} There is no undo.`,
    confirm: "Delete document",
  };
}
/** FRAME-040. */
export function mergeDialog(b: string, a: string, sections: number) {
  return {
    title: `Merge ${quoted(b)} into ${quoted(a)}?`,
    body: `${sections === 1 ? "Its 1 section joins" : `Its ${sections} sections join`} the end of ${quoted(a)}, and ${quoted(b)} is deleted. There is no undo.`,
    confirm: "Merge documents",
  };
}
export const removedToast = (name: string) => `Removed from ${quoted(name)}`;
export const mergedToast = (name: string) => `Merged into ${quoted(name)}`;
export { quoted, plural };

/** CLIP-024, CLIP-027. */
export const pastedToast = (notes: number, arrows = 0) =>
  `Pasted ${notes} ${plural(notes, "note", "notes")}${arrows ? `, ${arrows} ${plural(arrows, "arrow", "arrows")}` : ""}`;
