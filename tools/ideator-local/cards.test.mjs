// node --test tools/ideator-local
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { bodyBlocks, cardRef, inline, parseCard, readCards } from "./cards.mjs";

test("a card's ref is its Ideator ID, which survives a rename", () => {
  assert.equal(cardRef("Grocery list — 2026-10-24 155736.md"), "2026-10-24 155736");
  assert.equal(cardRef("Renamed in Finder — 2026-10-24 155736.md"), "2026-10-24 155736");
  assert.equal(cardRef("Second card — 2026-10-24 155736 2.md"), "2026-10-24 155736 2");
  assert.equal(cardRef("2026-10-24 155736.md"), "2026-10-24 155736");
  // Files of the user's: the whole name is the ID.
  assert.equal(cardRef("Meeting — notes.md"), "Meeting — notes");
  assert.equal(cardRef("Grocery list — 2026-10-24 155736 copy.md"), "Grocery list — 2026-10-24 155736 copy");
});

test("bold becomes a mark, italic keeps its words, escapes keep their punctuation", () => {
  assert.deepEqual(inline("a **bold** word"), { text: "a bold word", marks: [{ start: 2, end: 6, kind: "bold" }] });
  assert.deepEqual(inline("an *italic* word"), { text: "an italic word", marks: [] });
  assert.deepEqual(inline("***both***"), { text: "both", marks: [{ start: 0, end: 4, kind: "bold" }] });
  assert.deepEqual(inline("rm *.txt *.log and 2 * 3 * 4"), { text: "rm *.txt *.log and 2 * 3 * 4", marks: [] });
  assert.deepEqual(inline("C:\\Users\\me and \\*not italic\\*"), { text: "C:\\Users\\me and *not italic*", marks: [] });
  assert.deepEqual(inline("**a** **b**"), { text: "a b", marks: [{ start: 0, end: 1, kind: "bold" }, { start: 2, end: 3, kind: "bold" }] });
});

test("the body reads as paragraphs and nested list items", () => {
  const blocks = bodyBlocks([
    "",
    "1. first",
    "2. second",
    "    1. nested",
    "        - deeper",
    "            - deepest",
    "                - past the fourth level",
    "plain line ",
    "        - after a plain line, at the top",
    "- [ ] open task",
    "- [x] done task",
    "\t- tab-indented child",
    "",
  ]);
  assert.deepEqual(
    blocks.map((b) => (b.kind === "li" ? `${b.list}${b.depth} ${b.text}` : `p ${b.text}`)),
    [
      "ol0 first",
      "ol0 second",
      "ol1 nested",
      "ul2 deeper",
      "ul3 deepest",
      "ul3 past the fourth level",
      "p plain line",
      "ul0 after a plain line, at the top",
      "ul0 ☐ open task",
      "ul0 ☑ done task",
      "ul1 tab-indented child",
    ],
  );
});

test("lines that only look like lists stay plain", () => {
  assert.deepEqual(
    bodyBlocks(["-5 degrees", "1.5 million", "- ", "*"]).map((b) => b.kind + ":" + b.text),
    ["p:-5 degrees", "p:1.5 million"],
  );
});

test("a card file: its first line is the title, without the #", () => {
  const card = parseCard("Idea — 2026-11-11 132453.md", "# Idea\n\n- one\n- **two**\n");
  assert.equal(card.ref, "2026-11-11 132453");
  assert.equal(card.title, "Idea");
  assert.deepEqual(card.blocks, [
    { kind: "li", list: "ul", depth: 0, text: "one", marks: [] },
    { kind: "li", list: "ul", depth: 0, text: "two", marks: [{ start: 0, end: 3, kind: "bold" }] },
  ]);
  assert.match(card.rev, /^[0-9a-f]{16}$/);
  assert.notEqual(parseCard("x.md", "# Idea\n\n- one\n").rev, card.rev);
});

test("the folder: Current, Backlog, then Archive, oldest first; hidden files and blank cards left out", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "ideator-cards-"));
  try {
    await mkdir(path.join(folder, "Backlog"));
    await mkdir(path.join(folder, "Archive"));
    await writeFile(path.join(folder, "Later — 2026-12-02 090000.md"), "# Later\n");
    await writeFile(path.join(folder, "Earlier — 2026-12-01 090000.md"), "# Earlier\n\nbody\n");
    await writeFile(path.join(folder, "Untitled — 2026-12-03 090000.md"), "");
    await writeFile(path.join(folder, ".cards.json"), "{}");
    await writeFile(path.join(folder, "Backlog", "Someday — 2026-11-01 090000.md"), "# Someday\n");
    await writeFile(path.join(folder, "Archive", "Done — 2026-10-01 090000.md"), "# Done\n");
    const { cards, missing } = await readCards(folder);
    assert.equal(missing, false);
    assert.deepEqual(
      cards.map((c) => `${c.place} ${c.title}`),
      ["current Earlier", "current Later", "backlog Someday", "archive Done"],
    );
    assert.equal((await readCards(path.join(folder, "nope"))).missing, true);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
