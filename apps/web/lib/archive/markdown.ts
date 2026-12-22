import { readingOrder } from "@/components/canvas/geometry";
import { normalizeMarks, pageRows, sliceMarks, type MarkKind } from "@/components/canvas/page/model";
import { SCHEMA, buildView, isMalformed, isQuestion, type Block, type CanvasContent, type CanvasView, type GroupCodec, type Mark } from "@/lib/model";
import { parseItem, type ArchiveCanvas } from "./file";

// NEW-87: one canvas to read. Its documents in library order, then the questions no document holds.
// Shapes, arrows and slides have no reading order, so only the backup file carries them.

export function toMarkdown(canvas: ArchiveCanvas): string {
  const view = viewOf(canvas);
  const parts = [`# ${heading(canvas.name, "Untitled canvas")}`];
  const question = (text: string) => `### ${heading(text, "Untitled question")}`;
  for (const doc of view.docs.values()) {
    parts.push(`## ${heading(doc.name, "Untitled")}`);
    let blocks: Block[] = [];
    for (const row of pageRows(view, doc.id)) {
      if (row.kind === "body") {
        blocks.push(row.block);
        continue;
      }
      parts.push(...body(blocks), question(row.text));
      blocks = [];
    }
    parts.push(...body(blocks));
  }
  const unfiled = readingOrder([...view.nodes.values()].filter((n) => isQuestion(n) && !view.sectionOf(n.id)));
  if (unfiled.length > 0) parts.push("## Questions not in a document");
  for (const n of unfiled) parts.push(question(n.text), ...body(view.answerOf(n.id)));
  return `${parts.join("\n\n")}\n`;
}

function viewOf(canvas: ArchiveCanvas): CanvasView {
  const content = { node: new Map(), edge: new Map(), doc: new Map(), block: new Map(), slide: new Map() };
  for (const raw of canvas.items) {
    const item = parseItem(raw);
    if (isMalformed(item)) throw new Error(item.malformed);
    const saved = item.groups as { readonly [group: string]: { readonly value: object } | undefined };
    const fields = (Object.entries(SCHEMA[item.kind]) as [string, GroupCodec<object>][]).map(([group, codec]) => saved[group]?.value ?? codec.fallback);
    content[item.kind].set(item.id, Object.assign({ id: item.id }, ...fields));
  }
  return buildView(content satisfies CanvasContent);
}

/** Blocks as Markdown blocks: a paragraph is one, and so is a whole run of list items. Empty blocks show nothing. */
function body(blocks: readonly Block[]): string[] {
  const out: string[] = [];
  let items: string[] = [];
  let counts: number[] = [];
  let indents: number[] = [];
  const endList = () => {
    if (items.length > 0) out.push(items.join("\n"));
    items = [];
    counts = [];
    indents = [];
  };
  for (const b of blocks) {
    if (b.kind !== "li") endList();
    if (b.text.trim() === "") continue;
    if (b.kind !== "li") {
      out.push(paragraph(b.text, b.marks, ""));
      continue;
    }
    counts = counts.slice(0, b.depth + 1);
    counts[b.depth] = b.list === "ol" ? (counts[b.depth] ?? 0) + 1 : 0;
    const marker = b.list === "ol" ? `${counts[b.depth]}. ` : "- ";
    // An item goes under the nearest shallower one: Markdown has no way to skip a depth.
    indents = indents.slice(0, b.depth);
    const indent = indents.findLast((n) => n !== undefined) ?? 0;
    indents[b.depth] = indent + marker.length;
    items.push(" ".repeat(indent) + marker + paragraph(b.text, b.marks, " ".repeat(indent + marker.length)));
  }
  endList();
  return out;
}

/** One block's text. Its own line breaks stay, as Markdown's hard breaks. */
function paragraph(text: string, marks: readonly Mark[], indent: string): string {
  const lines: string[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    // Spaces that lead a line would turn it into code.
    const lead = line.length - line.trimStart().length;
    lines.push(lineStart(inline(line.slice(lead), sliceMarks(marks, start + lead, start + line.length))));
    start += line.length + 1;
  }
  while (lines[0] === "") lines.shift();
  while (lines.at(-1) === "") lines.pop();
  return lines.join(`\\\n${indent}`);
}

/** OM-044's marks: bold as `**`, highlight as `<mark>`, since Markdown has no sign of its own for it. */
function inline(text: string, marks: readonly Mark[]): string {
  const highlighted = (from: number, to: number) => {
    let out = "";
    for (const s of stretches(sliceMarks(marks, from, to), "highlight", to - from)) {
      const [a, b] = [from + s.start, from + s.end];
      const run = plain(text.slice(a, b), text[a - 1], text[b]);
      out += s.on ? `<mark>${run}</mark>` : run;
    }
    return out;
  };
  let out = "";
  for (const { start, end, on } of stretches(marks, "bold", text.length)) {
    const run = text.slice(start, end);
    if (!on || run.trim() === "") {
      out += highlighted(start, end);
      continue;
    }
    // Markdown reads no bold that starts or ends in a space, so the spaces stay outside.
    const a = start + run.length - run.trimStart().length;
    const b = start + run.trimEnd().length;
    out += text.slice(start, a);
    const bold = highlighted(a, b);
    out += (isBold(out, bold, text.slice(b)) ? `**${bold}**` : `<strong>${bold}</strong>`) + text.slice(b, end);
  }
  return out;
}

/** The line cut where `kind` starts and stops. */
function stretches(marks: readonly Mark[], kind: MarkKind, length: number): { start: number; end: number; on: boolean }[] {
  const out: { start: number; end: number; on: boolean }[] = [];
  let at = 0;
  for (const m of normalizeMarks(marks)) {
    if (m.kind !== kind) continue;
    if (m.start > at) out.push({ start: at, end: m.start, on: false });
    out.push({ start: m.start, end: m.end, on: true });
    at = m.end;
  }
  if (at < length) out.push({ start: at, end: length, on: false });
  return out;
}

/** Whether `**` around `text` reads as bold: never between a letter and a punctuation mark, as in 他说**“好”**吗. */
function isBold(before: string, text: string, after: string): boolean {
  const mark = /[\p{P}\p{S}]/u;
  const edge = /^[\s\p{P}$+<=>^`|~]?$/u; // or the line's end; readers disagree on 😀, so it doesn't count
  const [b, t, a] = [[...before], [...text], [...after]];
  return (!mark.test(t[0]) || edge.test(b.at(-1) ?? "")) && (!mark.test(t.at(-1)!) || edge.test(a[0] ?? ""));
}

/** Escapes what Markdown would read as markup anywhere in a line. `prev` and `next` are the characters around `text`. */
function plain(text: string, prev = "", next = ""): string {
  const letter = /[\p{L}\p{N}]/u;
  return text.replace(/[\\`*_[<|~]|&(?=#?\w+;)/g, (c, at: number) => {
    const [p, n] = [text[at - 1] ?? prev, text[at + 1] ?? next];
    // Inside a word, or a link's /~name, these are plain text already, and a link breaks when they are escaped.
    if ((c === "_" && letter.test(p) && letter.test(n)) || (c === "~" && p === "/")) return c;
    return `\\${c}`;
  });
}

/** Escapes what counts as markup only at the start of a line: headings, quotes, lists, rules and underlines. */
function lineStart(line: string): string {
  return line.replace(/^(?=#{1,6}(\s|$)|>|[-+](\s|$)|[-=]+\s*$)/, "\\").replace(/^(\d{1,9})(?=[.)](\s|$))/, "$1\\");
}

function heading(text: string, fallback: string): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line === "" ? fallback : plain(line).replace(/(^| )(#+)$/, "$1\\$2");
}
