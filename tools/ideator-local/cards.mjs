// Reads an Ideator notes folder (Ideator's CARDS-SPEC.md › Storage) and turns each card into the
// card feed's neutral shape: a reference, a title, and the body as the blocks the System Map stores
// as a question's canonical answer (OM-018, OM-022). Pure apart from readCards. NEW-77.

import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

/** Ideator's card ID: the time the card was made, and " 2", " 3"… when another card has it. */
const ID = /^\d{4}-\d{2}-\d{2} \d{6}(?: \d+)?$/;

/**
 * The card's ID, which never changes when the card is renamed (CARDS-SPEC › Storage): the text after
 * the last " — " when it has an ID's form, a name that is only an ID, else the whole name.
 */
export function cardRef(fileName) {
  const name = fileName.replace(/\.md$/i, "");
  const cut = name.lastIndexOf(" — ");
  if (cut >= 0 && ID.test(name.slice(cut + 3))) return name.slice(cut + 3);
  return name;
}

const ESCAPABLE = /\\([!-/:-@[-`{-~])/g;
const SENTINEL = "";

/** Bold and italic runs, as Ideator reads them: markers that hug the text they style. */
function runs(source, base, marks) {
  const pattern = /(\*{1,3})(?=\S)([\s\S]*?\S)\1/g;
  let out = "";
  let last = 0;
  for (let m = pattern.exec(source); m; m = pattern.exec(source)) {
    out += source.slice(last, m.index);
    const start = base + out.length;
    const inner = runs(m[2], start, marks);
    out += inner;
    if (m[1].length >= 2 && inner.length > 0) marks.push({ start, end: start + inner.length, kind: "bold" });
    last = m.index + m[0].length;
  }
  return out + source.slice(last);
}

/** OM-044: sorted by start; ranges of one kind never overlap or touch. */
function tidyMarks(marks) {
  const sorted = [...marks].sort((a, b) => a.start - b.start || a.end - b.end);
  const out = [];
  for (const m of sorted) {
    const prev = out.at(-1);
    if (prev && prev.kind === m.kind && m.start <= prev.end) prev.end = Math.max(prev.end, m.end);
    else out.push({ ...m });
  }
  return out;
}

/**
 * One line's text and marks. A backslash escapes punctuation only; `**bold**` becomes a bold mark;
 * italic has no mark on the map, so its asterisks go and its words stay.
 */
export function inline(source) {
  const escaped = [];
  const masked = source.replace(ESCAPABLE, (_, ch) => {
    escaped.push(ch);
    return SENTINEL;
  });
  const marks = [];
  let text = runs(masked, 0, marks);
  let i = 0;
  text = text.replace(new RegExp(SENTINEL, "g"), () => escaped[i++]);
  return { text, marks: tidyMarks(marks) };
}

const ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/;
const CHECKBOX = /^\[([ xX]?)\](?:[ \t]+|$)(.*)$/;

/**
 * The body of a card as blocks: each non-empty line is a paragraph or a list item. A list line
 * indented further than the item above it is that item's child (a tab counts as four spaces), at
 * most four levels, and an item right after a plain line is at the top (CARDS-SPEC › Nested lists).
 * Checkboxes keep their state as a leading ☐ or ☑, since the map has no checkbox block.
 */
export function bodyBlocks(lines) {
  const blocks = [];
  /** The indents of the list items the next item may sit under, outermost first. */
  let open = [];
  for (const raw of lines) {
    const line = raw.replace(/\t/g, "    ").replace(/\s+$/, "");
    if (line.trim() === "") continue;
    const item = ITEM.exec(line);
    if (!item) {
      blocks.push({ kind: "p", ...inline(line.trim()) });
      open = [];
      continue;
    }
    const [, indent, marker, rest = ""] = item;
    const box = CHECKBOX.exec(rest);
    const body = box ? `${box[1].trim() ? "☑" : "☐"} ${box[2]}` : rest;
    if (body.trim() === "") continue;
    while (open.length > 0 && open.at(-1) >= indent.length) open.pop();
    const depth = Math.min(3, open.length);
    open.push(indent.length);
    blocks.push({ kind: "li", list: /\d/.test(marker) ? "ol" : "ul", depth, ...inline(body.trim()) });
  }
  return blocks;
}

/** A card file's text as the feed carries it. The first line is the title, without its `# `. */
export function parseCard(fileName, contents) {
  const lines = contents.replace(/\r\n?/g, "\n").split("\n");
  const title = (lines[0] ?? "").replace(/^#\s?/, "").trim();
  return {
    ref: cardRef(fileName),
    title,
    blocks: bodyBlocks(lines.slice(1)),
    rev: createHash("sha256").update(contents).digest("hex").slice(0, 16),
  };
}

/** Ideator's three lists, each a place the System Map colors its questions by (NEW-78). */
const PLACES = [
  ["current", ""],
  ["backlog", "Backlog"],
  ["archive", "Archive"],
];

/**
 * Every card in the folder: Current's, then Backlog's, then Archive's, each in the order they were
 * made. A card with neither a title nor a body (a card just made in Ideator) is left out until it has one. `missing`
 * is true while the folder doesn't exist.
 */
export async function readCards(folder) {
  const cards = [];
  const refs = new Set();
  let missing = false;
  for (const [place, sub] of PLACES) {
    const dir = path.join(folder, sub);
    let names;
    try {
      names = await readdir(dir);
    } catch (cause) {
      if (cause.code !== "ENOENT") throw cause;
      if (place === "current") missing = true;
      continue;
    }
    for (const name of names.sort()) {
      if (name.startsWith(".") || !/\.md$/i.test(name)) continue;
      const file = path.join(dir, name);
      let contents;
      let info;
      try {
        [contents, info] = await Promise.all([readFile(file, "utf8"), stat(file)]);
      } catch (cause) {
        if (cause.code === "ENOENT") continue; // deleted while we read
        throw cause;
      }
      const card = parseCard(name, contents);
      // CARDS-SPEC › Storage: of two files with one ID, the second is a file of the user's.
      if (refs.has(card.ref)) card.ref = name.replace(/\.md$/i, "");
      if (card.title === "" && card.blocks.length === 0) continue;
      refs.add(card.ref);
      cards.push({ ...card, place, updatedAt: info.mtime.toISOString() });
    }
  }
  const order = (c) => PLACES.findIndex(([p]) => p === c.place);
  cards.sort((a, b) => order(a) - order(b) || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  return { cards, missing };
}
