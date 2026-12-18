// Reads an Ideator notes folder (Ideator's CARDS-SPEC.md › Storage) and turns each card into the
// card feed's neutral shape: a reference, a title, and the body as the blocks the System Map stores
// as a question's canonical answer (OM-018, OM-022). Pure apart from readCards and archiveCards.
// NEW-77; archiveCards is NEW-85.

import { createHash } from "node:crypto";
import { link, mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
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

/** Every card file the feed names, with the folder and name of its file. */
async function scan(folder) {
  const entries = [];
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
      if (refs.has(card.ref)) card.ref = stemOf(name);
      if (card.title === "" && card.blocks.length === 0) continue;
      refs.add(card.ref);
      entries.push({ card: { ...card, place, updatedAt: info.mtime.toISOString() }, dir, name });
    }
  }
  return { entries, missing };
}

/**
 * Every card in the folder: Current's, then Backlog's, then Archive's, each in the order they were
 * made. A card with neither a title nor a body (a card just made in Ideator) is left out until it has one. `missing`
 * is true while the folder doesn't exist.
 */
export async function readCards(folder) {
  const { entries, missing } = await scan(folder);
  const cards = entries.map((e) => e.card);
  const order = (c) => PLACES.findIndex(([p]) => p === c.place);
  cards.sort((a, b) => order(a) - order(b) || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  return { cards, missing };
}

// ---- moving cards into Archive (NEW-85) ----

const stemOf = (name) => name.replace(/\.md$/i, "");

/**
 * Where Ideator keeps a card's color and deadline while it is in each list, as lists of
 * `{ card, color }` and `{ card, day }` named by the file's name without `.md` (CARDS-SPEC › Storage).
 * Current's live in the sidecar, which only Ideator may write; Backlog's and Archive's in their folders.
 */
const KEPT = {
  current: { colors: ".cards.json", due: ".cards.json" },
  backlog: { colors: ".colors.json", due: ".due.json" },
  archive: { colors: ".colors.json", due: ".due.json" },
};
const KEYS = { colors: "color", due: "day" };

/** A hidden JSON file of Ideator's: null when there is none, and a throw when it doesn't parse. */
async function readHidden(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (cause) {
    if (cause.code === "ENOENT") return null;
    throw cause;
  }
}

/** The card's color or deadline in `dir`'s file for `list`, if it has one there. */
async function keptValue(dir, place, list, stem) {
  try {
    const entries = (await readHidden(path.join(dir, KEPT[place][list])))?.[list];
    const value = Array.isArray(entries) ? entries.find((e) => e?.card === stem)?.[KEYS[list]] : undefined;
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Records the card's color or deadline in Archive's file for `list`, as Ideator writes it: version 1,
 * sorted by card, every other card's entry kept. A file from a newer Ideator (version above 1), or one
 * that doesn't read as Ideator's, is left alone, as Ideator leaves it.
 */
async function keep(dir, list, stem, value) {
  const file = path.join(dir, KEPT.archive[list]);
  let saved;
  try {
    saved = (await readHidden(file)) ?? { version: 1, [list]: [] };
  } catch {
    return console.warn(`[ideator-bridge] left ${file} alone: it doesn't read as JSON`);
  }
  if (!Array.isArray(saved[list]) || (typeof saved.version === "number" && saved.version > 1)) return;
  const entries = saved[list].filter((e) => e?.card !== stem);
  entries.push({ card: stem, [KEYS[list]]: value });
  entries.sort((a, b) => (a.card < b.card ? -1 : a.card > b.card ? 1 : 0));
  const tmp = path.join(dir, `.${list}.${process.pid}.tmp`);
  try {
    await writeFile(tmp, `${JSON.stringify({ [list]: entries, version: 1 }, null, 2)}\n`);
    await rename(tmp, file);
  } catch (cause) {
    await unlink(tmp).catch(() => {});
    throw cause;
  }
}

/** Moves one card into Archive: null once it is there, else why it isn't. */
async function archiveOne({ dir, name, card }, shelf) {
  if (card.place === "archive") return null;
  const id = cardRef(name);
  const there = await readdir(shelf).catch((cause) => (cause.code === "ENOENT" ? [] : Promise.reject(cause)));
  if (there.some((n) => !n.startsWith(".") && /\.md$/i.test(n) && (n === name || cardRef(n) === id))) return "taken";
  const stem = stemOf(name);
  const kept = { colors: await keptValue(dir, card.place, "colors", stem), due: await keptValue(dir, card.place, "due", stem) };
  const from = path.join(dir, name);
  const to = path.join(shelf, name);
  await mkdir(shelf, { recursive: true });
  try {
    // A link, unlike rename, refuses a name that came into Archive since the check.
    await link(from, to);
  } catch (cause) {
    if (cause.code === "EEXIST") return "taken";
    if (cause.code === "ENOENT") return "missing";
    throw cause;
  }
  try {
    await unlink(from);
  } catch (cause) {
    if (cause.code !== "ENOENT") {
      await unlink(to).catch(() => {});
      throw cause;
    }
  }
  // After the move: Ideator keeps only entries whose card is in the folder.
  for (const [list, value] of Object.entries(kept)) {
    if (value) await keep(shelf, list, stem, value).catch((cause) => console.warn(`[ideator-bridge] ${stem} lost its ${list}: ${cause.message}`));
  }
  return null;
}

/**
 * Moves the cards named by `refs` from Current or Backlog into Archive, as Ideator's own move does: the
 * file goes into Archive/ under its name, its color and deadline go into Archive's hidden files, and
 * nothing is ever replaced. A running Ideator sees the file leave and lets the card go (CARDS-SPEC ›
 * Storage); the sidecar is never written. A card already in Archive counts as archived, so a retry
 * changes nothing. Refused: a ref no card has (`missing`), a card whose name or ID Archive already
 * holds (`taken`), and a move the file system refused (`failed`), which leaves the card where it was.
 */
export async function archiveCards(folder, refs) {
  const { entries } = await scan(folder);
  const byRef = new Map(entries.map((e) => [e.card.ref, e]));
  const shelf = path.join(folder, "Archive");
  const archived = [];
  const refused = [];
  for (const ref of refs) {
    const entry = byRef.get(ref);
    let why;
    try {
      why = entry ? await archiveOne(entry, shelf) : "missing";
    } catch (cause) {
      console.error(`[ideator-bridge] couldn't archive ${ref}:`, cause.message);
      why = "failed";
    }
    if (why) refused.push({ ref, why });
    else archived.push(ref);
  }
  return { archived, refused };
}
