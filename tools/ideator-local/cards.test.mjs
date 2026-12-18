// node --test tools/ideator-local
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { archiveCards, bodyBlocks, cardRef, inline, parseCard, readCards } from "./cards.mjs";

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

/** A card folder laid out as Ideator keeps it; `files` maps paths inside it to their contents. */
async function folderWith(files) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "ideator-archive-"));
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
    await writeFile(path.join(folder, name), typeof contents === "string" ? contents : JSON.stringify(contents));
  }
  return folder;
}
const json = async (file) => JSON.parse(await readFile(file, "utf8"));
const mds = async (dir) => (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".md")).sort();

test("archiving moves a Current card's file into Archive with its color and deadline, and never writes the sidecar", async () => {
  const sidecar = JSON.stringify({
    version: 3,
    stack: ["Idea — 2026-11-11 132453", "Other — 2026-11-12 090000"],
    colors: [{ card: "Idea — 2026-11-11 132453", color: "Teal" }, { card: "Other — 2026-11-12 090000", color: "Clay" }],
    due: [{ card: "Idea — 2026-11-11 132453", day: "2026-12-20" }],
  });
  const folder = await folderWith({
    "Idea — 2026-11-11 132453.md": "# Idea\n",
    "Other — 2026-11-12 090000.md": "# Other\n",
    ".cards.json": sidecar,
    "Archive/Done — 2026-10-01 090000.md": "# Done\n",
    "Archive/.colors.json": { colors: [{ card: "Done — 2026-10-01 090000", color: "Sage" }], version: 1 },
  });
  try {
    assert.deepEqual(await archiveCards(folder, ["2026-11-11 132453"]), { archived: ["2026-11-11 132453"], refused: [] });
    assert.deepEqual(await mds(folder), ["Other — 2026-11-12 090000.md"]);
    assert.deepEqual(await mds(path.join(folder, "Archive")), ["Done — 2026-10-01 090000.md", "Idea — 2026-11-11 132453.md"]);
    assert.deepEqual(await json(path.join(folder, "Archive", ".colors.json")), {
      colors: [{ card: "Done — 2026-10-01 090000", color: "Sage" }, { card: "Idea — 2026-11-11 132453", color: "Teal" }],
      version: 1,
    });
    assert.deepEqual(await json(path.join(folder, "Archive", ".due.json")), { due: [{ card: "Idea — 2026-11-11 132453", day: "2026-12-20" }], version: 1 });
    assert.equal(await readFile(path.join(folder, ".cards.json"), "utf8"), sidecar);
    const { cards } = await readCards(folder);
    assert.deepEqual(cards.map((c) => `${c.place} ${c.ref}`), ["current 2026-11-12 090000", "archive 2026-10-01 090000", "archive 2026-11-11 132453"]);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("archiving a Backlog card takes its color from Backlog, and makes Archive on the first move", async () => {
  const folder = await folderWith({
    "Backlog/Someday — 2026-11-01 090000.md": "# Someday\n",
    "Backlog/.colors.json": { colors: [{ card: "Someday — 2026-11-01 090000", color: "Plum" }], version: 1 },
  });
  try {
    assert.deepEqual(await archiveCards(folder, ["2026-11-01 090000"]), { archived: ["2026-11-01 090000"], refused: [] });
    assert.deepEqual(await mds(path.join(folder, "Backlog")), []);
    assert.deepEqual(await mds(path.join(folder, "Archive")), ["Someday — 2026-11-01 090000.md"]);
    assert.deepEqual(await json(path.join(folder, "Archive", ".colors.json")), { colors: [{ card: "Someday — 2026-11-01 090000", color: "Plum" }], version: 1 });
    assert.deepEqual(await readdir(path.join(folder, "Archive")).then((n) => n.includes(".due.json")), false);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("archiving again changes nothing; an unknown card and a name or ID Archive holds are refused, moving nothing", async () => {
  const folder = await folderWith({
    "Twice — 2026-11-02 090000.md": "# Twice, the newer copy\n",
    "Archive/Twice — 2026-11-02 090000.md": "# Twice\n",
    "Renamed — 2026-11-03 090000.md": "# Renamed\n",
    "Archive/Old name — 2026-11-03 090000.md": "# Old name\n",
    "Archive/Done — 2026-10-01 090000.md": "# Done\n",
  });
  try {
    const before = [await mds(folder), await mds(path.join(folder, "Archive"))];
    assert.deepEqual(await archiveCards(folder, ["2026-10-01 090000", "1999-01-01 000000", "2026-11-02 090000", "2026-11-03 090000"]), {
      archived: ["2026-10-01 090000"],
      refused: [
        { ref: "1999-01-01 000000", why: "missing" },
        { ref: "2026-11-02 090000", why: "taken" },
        { ref: "2026-11-03 090000", why: "taken" },
      ],
    });
    assert.deepEqual([await mds(folder), await mds(path.join(folder, "Archive"))], before);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("Archive's hidden files from a newer Ideator, or that don't read, are left alone", async () => {
  const newer = JSON.stringify({ colors: [], version: 2 });
  const folder = await folderWith({
    "Idea — 2026-11-11 132453.md": "# Idea\n",
    ".cards.json": { version: 3, colors: [{ card: "Idea — 2026-11-11 132453", color: "Teal" }], due: [{ card: "Idea — 2026-11-11 132453", day: "2026-12-20" }] },
    "Archive/.colors.json": newer,
    "Archive/.due.json": "{ not json",
  });
  try {
    assert.deepEqual((await archiveCards(folder, ["2026-11-11 132453"])).archived, ["2026-11-11 132453"]);
    assert.equal(await readFile(path.join(folder, "Archive", ".colors.json"), "utf8"), newer);
    assert.equal(await readFile(path.join(folder, "Archive", ".due.json"), "utf8"), "{ not json");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
