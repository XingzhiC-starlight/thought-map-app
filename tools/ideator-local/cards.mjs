// Reads an Ideator notes folder (Ideator's CARDS-SPEC.md › Storage) and turns each card into the
// card feed's neutral shape: a reference, a title, and the body as the blocks the System Map stores
// as a question's canonical answer (OM-018, OM-022). NEW-77. It never writes the folder: archiveCards
// (NEW-85) and unarchiveCards (NEW-86) ask Ideator to move the cards, through the `move_cards` tool of
// Ideator's helper, so a card keeps its color, deadline and place in the stack as Manage Cards keeps
// them. Pure apart from readCards and those two.

import { spawn } from "node:child_process";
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

const stemOf = (name) => name.replace(/\.md$/i, "");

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

// ---- moving cards into and out of Archive, by asking Ideator (NEW-85, NEW-86) ----

/** The longest reply line read from the helper, as long as the helper's own (HandOff.replyLimit). */
const REPLY_LIMIT = 1 << 20;

/**
 * Runs Ideator's helper on `folder` and has one exchange with it: `line` in, and one line out, with
 * stdin kept open until that line has come. `{ line }`, or `{ failed }` saying why there is none: the
 * helper didn't start, exited first, or gave no line within `timeoutMs`, after which it is killed.
 */
function exchange({ path: helper, timeoutMs }, folder, line) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(helper, ["-CardsFolder", folder], { stdio: ["pipe", "pipe", "pipe"] });
    } catch (cause) {
      return resolve({ failed: `the helper didn't start: ${cause.message}` });
    }
    let out = "";
    let err = "";
    let done = false;
    const finish = (answer) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.stdin.end();
      resolve(answer);
    };
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      finish({ failed: `the helper gave no answer within ${timeoutMs / 1000} s` });
    }, timeoutMs);
    child.on("error", (cause) => finish({ failed: `the helper didn't start: ${cause.message}` }));
    child.stdin.on("error", () => {}); // it exited before reading: "close" tells
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const end = out.indexOf("\n");
      if (end >= 0) finish({ line: out.slice(0, end) });
      else if (out.length > REPLY_LIMIT) {
        child.kill("SIGKILL");
        finish({ failed: "the helper's answer is too long" });
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      if (err.length < 2000) err += chunk;
    });
    child.on("close", (code, signal) => {
      if (out.trim() !== "") return finish({ line: out });
      finish({ failed: `the helper exited (${signal ?? code}) without answering${err.trim() ? `: ${err.trim().slice(0, 500)}` : ""}` });
    });
    child.stdin.write(`${line}\n`);
  });
}

/**
 * One `move_cards` call: asks Ideator to move the cards `ids` (their refs, which are Ideator's card
 * IDs) from the list `from` to `to`, and reads its answer. `asked` is false when the call did nothing
 * the map can count on: no answer (see exchange), an answer that isn't JSON, a JSON-RPC `error`, no
 * `result`, or Ideator's `isError`, which the helper answers both when Ideator refuses the call (its AI
 * tools setting is off, say) and when it can't reach Ideator. `text` is what it said. The tool's shape
 * lives here and nowhere else.
 */
async function askMove(helper, folder, { ids, from, to }) {
  const call = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "move_cards", arguments: { ids, from, to } } };
  const answer = await exchange(helper, folder, JSON.stringify(call));
  if (answer.failed) return { asked: false, text: answer.failed };
  let reply;
  try {
    reply = JSON.parse(answer.line);
  } catch {
    return { asked: false, text: `the helper's answer isn't JSON: ${answer.line.slice(0, 500)}` };
  }
  const result = reply?.result;
  if (reply?.error !== undefined || typeof result !== "object" || result === null) {
    return { asked: false, text: `the helper answered ${answer.line.slice(0, 500)}` };
  }
  const content = Array.isArray(result.content) ? result.content : [];
  const text = content.flatMap((c) => (typeof c?.text === "string" ? [c.text] : [])).join("\n");
  if (result.isError === true) return { asked: false, text: `Ideator refused: ${text}` };
  return { asked: true, text };
}

/** Where each card of the folder is, by ref. */
const placesIn = async (folder) => new Map((await readCards(folder)).cards.map((c) => [c.ref, c.place]));

/**
 * Asks Ideator to move each card of `moves` (`{ ref, to }`) into its list, unless `done` says it is
 * where it should be already, which counts as moved, so asking twice changes nothing. The cards are
 * grouped by the list they are in and the list they go to, one call per group, one after another, and
 * the folder is read again after: a card is moved when `done` says so then. Refused: a ref no card has
 * (`missing`), and an asked card that didn't move (`stayed`), with what the helper said in `said`.
 * `unasked` says why each call that did nothing to count on did nothing. A ref asked twice is answered once.
 */
async function moveCards(folder, moves, done, helper) {
  const before = await placesIn(folder);
  const decided = new Map();
  const groups = new Map();
  for (const { ref, to } of moves) {
    if (decided.has(ref)) continue;
    const place = before.get(ref);
    if (place === undefined) decided.set(ref, "missing");
    else if (done(place)) decided.set(ref, null);
    else {
      const key = `${place} ${to}`;
      if (!groups.has(key)) groups.set(key, { from: place, to, ids: [] });
      groups.get(key).ids.push(ref);
      decided.set(ref, undefined);
    }
  }
  const said = new Map();
  const unasked = [];
  for (const group of groups.values()) {
    const answer = await askMove(helper, folder, group);
    if (!answer.asked) unasked.push(`${group.from} to ${group.to}: ${answer.text}`);
    const text = answer.asked ? `Ideator answered ${JSON.stringify(answer.text)}` : answer.text;
    for (const id of group.ids) said.set(id, text);
  }
  if (groups.size > 0) {
    const after = await placesIn(folder);
    for (const { ids } of groups.values()) for (const id of ids) decided.set(id, done(after.get(id)) ? null : "stayed");
  }
  const moved = [];
  const refused = [];
  for (const [ref, why] of decided) {
    if (why === null) moved.push(ref);
    else refused.push({ ref, why });
  }
  for (const ref of moved) said.delete(ref);
  return { moved, refused, said, unasked };
}

/**
 * NEW-85: asks Ideator to move the cards `refs` names from Current or Backlog into Archive. A card
 * already in Archive counts as archived and isn't asked for. `helper` is `{ path, timeoutMs }`.
 */
export async function archiveCards(folder, refs, helper) {
  const { moved, ...rest } = await moveCards(folder, refs.map((ref) => ({ ref, to: "archive" })), (place) => place === "archive", helper);
  return { archived: moved, ...rest };
}

/**
 * NEW-86: asks Ideator to move each card of `cards` (`{ ref, to }`, `to` current or backlog) out of
 * Archive into its list. A card already out of Archive counts as unarchived and stays where it is,
 * even in the other list.
 */
export async function unarchiveCards(folder, cards, helper) {
  const { moved, ...rest } = await moveCards(folder, cards, (place) => place === "current" || place === "backlog", helper);
  return { unarchived: moved, ...rest };
}
