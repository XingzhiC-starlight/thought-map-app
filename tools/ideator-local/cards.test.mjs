// node --test tools/ideator-local/cards.test.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { archiveCards, bodyBlocks, cardRef, inline, parseCard, readCards, unarchiveCards } from "./cards.mjs";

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

// ---- moving cards, by asking Ideator's helper (NEW-85, NEW-86) ----

/** A card folder laid out as Ideator keeps it; `files` maps paths inside it to their contents. */
async function folderWith(files) {
  const folder = await mkdtemp(path.join(os.tmpdir(), "ideator-folder-"));
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
    await writeFile(path.join(folder, name), contents);
  }
  return folder;
}
const mds = async (dir) => (await readdir(dir).catch(() => [])).filter((n) => n.endsWith(".md")).sort();
/** Every list's card files, as `place name`. */
const lists = async (folder) => [
  ...(await mds(folder)).map((n) => `current ${n}`),
  ...(await mds(path.join(folder, "Backlog"))).map((n) => `backlog ${n}`),
  ...(await mds(path.join(folder, "Archive"))).map((n) => `archive ${n}`),
];

/**
 * A stand-in for Ideator's helper. It reads one line, waits a moment, records the call, and does what
 * the Nth entry of plan.json says for the Nth call (the last entry for later calls): `move` renames
 * the named files (those also in `only`, when given) from `from`'s folder to `to`'s and answers a result,
 * `isError` answers a refusal, `error` a JSON-RPC error (`move-then-error` moves first), `garbage` a
 * line that isn't JSON, `exit` exits without answering, and `hang` never answers. It exits once its
 * stdin ends, and records whether that came before its answer.
 */
const FAKE = `#!${process.execPath}
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const here = __dirname;
const at = (name) => path.join(here, name);
const record = (name, entry) => fs.appendFileSync(at(name), JSON.stringify(entry) + "\\n");
const n = fs.existsSync(at("calls.jsonl")) ? fs.readFileSync(at("calls.jsonl"), "utf8").split("\\n").filter(Boolean).length : 0;
const plan = JSON.parse(fs.readFileSync(at("plan.json"), "utf8"));
const step = plan[Math.min(n, plan.length - 1)];
let overlap = false;
try {
  fs.writeFileSync(at("busy"), "", { flag: "wx" });
} catch {
  overlap = true;
}
const free = () => fs.rmSync(at("busy"), { force: true });
let input = "";
let started = false;
let ended = false;
let answered = false;
setTimeout(() => process.exit(9), 10000); // never outlive the test
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
  if (!started && input.includes("\\n")) {
    started = true;
    setTimeout(go, 50);
  }
});
process.stdin.on("end", () => {
  ended = true;
  if (answered) done();
});
function done() {
  record("ended.jsonl", { call: n });
  process.exit(0);
}
function move(folder, ids, from, to) {
  const dirOf = (list) => (list === "current" ? folder : path.join(folder, list === "backlog" ? "Backlog" : "Archive"));
  for (const id of ids) {
    let names = [];
    try {
      names = fs.readdirSync(dirOf(from));
    } catch {}
    const name = names.find((x) => x === id + ".md" || x.endsWith(" — " + id + ".md"));
    if (!name) continue;
    fs.mkdirSync(dirOf(to), { recursive: true });
    fs.renameSync(path.join(dirOf(from), name), path.join(dirOf(to), name));
  }
}
function go() {
  const line = input.slice(0, input.indexOf("\\n"));
  record("calls.jsonl", { argv: process.argv.slice(2), line, pid: process.pid, overlap, endedEarly: ended });
  const call = JSON.parse(line);
  const { ids, from, to } = call.params.arguments;
  free();
  if (step.do === "hang") return setInterval(() => {}, 1000);
  if (step.do === "exit") process.exit(3);
  if (step.do === "move" || step.do === "move-then-error") move(process.argv[3], ids.filter((id) => !step.only || step.only.includes(id)), from, to);
  const reply =
    step.do === "garbage" ? "Ideator says hi"
    : step.do === "error" || step.do === "move-then-error" ? JSON.stringify({ jsonrpc: "2.0", id: call.id, error: { code: -32601, message: "Unknown tool: move_cards" } })
    : JSON.stringify({ jsonrpc: "2.0", id: call.id, result: { content: [{ type: "text", text: step.text ?? "Moved." }], isError: step.do === "isError" } });
  process.stdout.write(reply + "\\n");
  answered = true;
  if (ended) done();
}
`;

/** A fake helper that follows `plan`, in a folder of its own. `calls` and `ended` read what it recorded. */
async function fakeHelper(plan) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "ideator-helper-"));
  const file = path.join(dir, "ideator-mcp");
  await writeFile(file, FAKE, { mode: 0o755 });
  await writeFile(path.join(dir, "plan.json"), JSON.stringify(plan));
  const lines = async (name) => (await readFile(path.join(dir, name), "utf8").catch(() => "")).split("\n").filter(Boolean).map((l) => JSON.parse(l));
  return { path: file, dir, calls: () => lines("calls.jsonl"), ended: () => lines("ended.jsonl") };
}

/** Runs `body` with a folder of `files` and a helper on `plan`, and removes both after. */
async function withCards(files, plan, body) {
  const folder = await folderWith(files);
  const fake = await fakeHelper(plan);
  try {
    await body({ folder, fake, helper: { path: fake.path, timeoutMs: 5000 } });
  } finally {
    await rm(folder, { recursive: true, force: true });
    await rm(fake.dir, { recursive: true, force: true });
  }
}

/** Waits until `check` stops throwing, for at most `ms`. */
async function eventually(check, ms = 3000) {
  const until = Date.now() + ms;
  for (;;) {
    try {
      return await check();
    } catch (cause) {
      if (Date.now() > until) throw cause;
      await new Promise((r) => setTimeout(r, 25));
    }
  }
}

const call = (ids, from, to) => ({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "move_cards", arguments: { ids, from, to } } });
const A = "2026-11-11 132453";
const B = "2026-11-12 090000";
const C = "2026-11-01 090000";
const D = "2026-10-01 090000";
const E = "2026-11-13 090000";
const NONE = "1999-01-01 000000";

test("archiving asks Ideator once for each list the cards are in, one call after another, on the bridge's folder", async () => {
  const files = {
    [`Idea — ${A}.md`]: "# Idea\n",
    [`Other — ${B}.md`]: "# Other\n",
    [`Backlog/Someday — ${C}.md`]: "# Someday\n",
    [`Archive/Done — ${D}.md`]: "# Done\n",
  };
  await withCards(files, [{ do: "move" }], async ({ folder, fake, helper }) => {
    const result = await archiveCards(folder, [A, C, D, NONE, B, A], helper);
    assert.deepEqual(result.archived, [A, C, D, B]);
    assert.deepEqual(result.refused, [{ ref: NONE, why: "missing" }]);
    assert.deepEqual(result.unasked, []);
    const calls = await fake.calls();
    assert.deepEqual(
      calls.map((c) => [c.argv, JSON.parse(c.line)]),
      [
        [["-CardsFolder", folder], call([A, B], "current", "archive")],
        [["-CardsFolder", folder], call([C], "backlog", "archive")],
      ],
    );
    assert.deepEqual(calls.map((c) => c.overlap), [false, false], "the second call starts after the first answered");
    // Its stdin stays open until it has answered, then ends.
    assert.deepEqual(calls.map((c) => c.endedEarly), [false, false]);
    await eventually(async () => assert.equal((await fake.ended()).length, 2));
    assert.deepEqual(await lists(folder), [`archive Done — ${D}.md`, `archive Idea — ${A}.md`, `archive Other — ${B}.md`, `archive Someday — ${C}.md`]);
  });
});

test("a card already in Archive counts as archived and a ref no card has is refused as missing, neither asked for", async () => {
  await withCards({ [`Archive/Done — ${D}.md`]: "# Done\n" }, [{ do: "move" }], async ({ folder, fake, helper }) => {
    assert.deepEqual(await archiveCards(folder, [D, NONE], helper), { archived: [D], refused: [{ ref: NONE, why: "missing" }], said: new Map(), unasked: [] });
    assert.deepEqual(await unarchiveCards(folder, [{ ref: NONE, to: "current" }], helper), { unarchived: [], refused: [{ ref: NONE, why: "missing" }], said: new Map(), unasked: [] });
    assert.deepEqual(await fake.calls(), []);
  });
});

test("unarchiving asks Ideator to move each card out of Archive into its list; a card already out stays in its list", async () => {
  const files = {
    [`Archive/Idea — ${A}.md`]: "# Idea\n",
    [`Archive/Someday — ${C}.md`]: "# Someday\n",
    [`Archive/Later — ${E}.md`]: "# Later\n",
    [`Other — ${B}.md`]: "# Other\n",
    [`Backlog/Done — ${D}.md`]: "# Done\n",
  };
  await withCards(files, [{ do: "move" }], async ({ folder, fake, helper }) => {
    const result = await unarchiveCards(
      folder,
      [
        { ref: A, to: "current" },
        { ref: C, to: "backlog" },
        { ref: B, to: "backlog" },
        { ref: D, to: "current" },
        { ref: E, to: "current" },
      ],
      helper,
    );
    assert.deepEqual(result.unarchived, [A, C, B, D, E]);
    assert.deepEqual(result.refused, []);
    assert.deepEqual(
      (await fake.calls()).map((c) => JSON.parse(c.line)),
      [call([A, E], "archive", "current"), call([C], "archive", "backlog")],
    );
    assert.deepEqual(await lists(folder), [`current Idea — ${A}.md`, `current Later — ${E}.md`, `current Other — ${B}.md`, `backlog Done — ${D}.md`, `backlog Someday — ${C}.md`]);
  });
});

test("a card Ideator didn't move is refused as stayed, with what Ideator said; the folder, not the answer, decides", async () => {
  const files = { [`Idea — ${A}.md`]: "# Idea\n", [`Other — ${B}.md`]: "# Other\n", [`Archive/Later — ${E}.md`]: "# Later\n" };
  await withCards(files, [{ do: "move", only: [A], text: "Moved 1 card. 1 card wasn't in Current." }], async ({ folder, helper }) => {
    const result = await archiveCards(folder, [A, B], helper);
    assert.deepEqual(result.archived, [A]);
    assert.deepEqual(result.refused, [{ ref: B, why: "stayed" }]);
    assert.deepEqual(result.unasked, []);
    assert.deepEqual([...result.said], [[B, 'Ideator answered "Moved 1 card. 1 card wasn\'t in Current."']]);
    const back = await unarchiveCards(folder, [{ ref: E, to: "backlog" }, { ref: A, to: "current" }], helper);
    assert.deepEqual(back.unarchived, [A]);
    assert.deepEqual(back.refused, [{ ref: E, why: "stayed" }]);
    assert.deepEqual(await lists(folder), [`current Idea — ${A}.md`, `current Other — ${B}.md`, `archive Later — ${E}.md`]);
  });
});

test("when Ideator answers isError (it refused the call, or the helper couldn't reach it), the call did nothing to count on", async () => {
  await withCards({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "isError", text: "AI tools are off in Ideator's Settings." }], async ({ folder, helper }) => {
    const result = await archiveCards(folder, [A], helper);
    assert.deepEqual(result.archived, []);
    assert.deepEqual(result.refused, [{ ref: A, why: "stayed" }]);
    assert.deepEqual(result.unasked, ["current to archive: Ideator refused: AI tools are off in Ideator's Settings."]);
    assert.equal(result.said.get(A), "Ideator refused: AI tools are off in Ideator's Settings.");
    assert.deepEqual(await lists(folder), [`current Idea — ${A}.md`]);
  });
});

test("a move that couldn't be asked is unasked: a JSON-RPC error, an answer that isn't JSON, an exit without answering, a helper that won't start", async () => {
  const cases = [
    ["error", /answered .*Unknown tool: move_cards/],
    ["garbage", /isn't JSON: Ideator says hi/],
    ["exit", /exited \(3\) without answering/],
  ];
  for (const [mode, why] of cases) {
    await withCards({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: mode }], async ({ folder, helper }) => {
      const result = await archiveCards(folder, [A], helper);
      assert.deepEqual([result.archived, result.refused], [[], [{ ref: A, why: "stayed" }]], mode);
      assert.equal(result.unasked.length, 1, mode);
      assert.match(result.unasked[0], /^current to archive: the helper/, mode);
      assert.match(result.unasked[0], why, mode);
    });
  }
  await withCards({ [`Archive/Idea — ${A}.md`]: "# Idea\n" }, [{ do: "move" }], async ({ folder }) => {
    const result = await unarchiveCards(folder, [{ ref: A, to: "current" }], { path: path.join(folder, "no-such-helper"), timeoutMs: 5000 });
    assert.deepEqual(result.refused, [{ ref: A, why: "stayed" }]);
    assert.match(result.unasked[0], /^archive to current: the helper didn't start: .*ENOENT/);
  });
});

test("the folder is read again after a move that couldn't be asked: a card Ideator moved anyway counts", async () => {
  const files = { [`Idea — ${A}.md`]: "# Idea\n", [`Backlog/Someday — ${C}.md`]: "# Someday\n" };
  await withCards(files, [{ do: "move-then-error" }, { do: "move" }], async ({ folder, fake, helper }) => {
    const result = await archiveCards(folder, [A, C], helper);
    assert.deepEqual(result.archived, [A, C]);
    assert.deepEqual(result.refused, []);
    assert.equal(result.unasked.length, 1);
    assert.equal((await fake.calls()).length, 2, "the other list is still asked");
  });
});

test("a helper that never answers is killed at the timeout, and its move is unasked", async () => {
  await withCards({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "hang" }], async ({ folder, fake }) => {
    const started = Date.now();
    const result = await archiveCards(folder, [A], { path: fake.path, timeoutMs: 400 });
    assert.ok(Date.now() - started < 3000);
    assert.deepEqual(result.refused, [{ ref: A, why: "stayed" }]);
    assert.deepEqual(result.unasked, ["current to archive: the helper gave no answer within 0.4 s"]);
    const [{ pid }] = await fake.calls();
    await eventually(() => assert.throws(() => process.kill(pid, 0), { code: "ESRCH" }), 2000);
  });
});

// ---- the bridge, over HTTP ----

const BRIDGE = fileURLToPath(new URL("./bridge.mjs", import.meta.url));

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
    probe.on("error", reject);
  });

/** Starts bridge.mjs on `folder` with `env`, and waits until it serves. `log()` is everything it printed. */
async function startBridge(folder, env = {}) {
  const port = await freePort();
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("IDEATOR_")));
  const child = spawn(process.execPath, [BRIDGE], { env: { ...clean, IDEATOR_FOLDER: folder, IDEATOR_BRIDGE_PORT: String(port), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (c) => (log += c));
  child.stderr.on("data", (c) => (log += c));
  const exited = new Promise((r) => child.on("exit", r));
  await eventually(() => assert.match(log, /serving /), 5000);
  return {
    port,
    log: () => log,
    stop: async () => {
      child.kill("SIGTERM");
      await exited;
    },
  };
}

/** One request to the bridge, with the Host a page on this Mac sends. */
function send(port, method, pathname, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
    const req = http.request({ host: "127.0.0.1", port, method, path: pathname, headers: { host: `127.0.0.1:${port}`, "content-type": "application/json", ...headers } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (text += c));
      res.on("end", () => resolve({ status: res.statusCode, text }));
    });
    req.on("error", reject);
    req.end(data);
  });
}
const placeOf = async (port, ref) => JSON.parse((await send(port, "GET", "/v1/cards")).text).cards.find((c) => c.ref === ref)?.place;

/** Runs `body` with a bridge on a folder of `files`, asking a helper on `plan`. */
async function withBridge(files, plan, env, body) {
  await withCards(files, plan, async ({ folder, fake }) => {
    const bridge = await startBridge(folder, { IDEATOR_HELPER: fake.path, ...env });
    try {
      await body({ folder, fake, bridge, port: bridge.port });
    } finally {
      await bridge.stop();
    }
  });
}

test("the bridge's writes answer {archived|unarchived, refused} once the feed shows the move", async () => {
  await withBridge({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "move" }], {}, async ({ folder, port, fake }) => {
    assert.equal(JSON.parse((await send(port, "GET", "/v1/health")).text).moves, true);
    const archived = await send(port, "POST", "/v1/archive", { refs: [A, NONE] });
    assert.equal(archived.status, 200);
    assert.deepEqual(JSON.parse(archived.text), { archived: [A], refused: [{ ref: NONE, why: "missing" }] });
    assert.equal(await placeOf(port, A), "archive");
    const back = await send(port, "POST", "/v1/unarchive", { cards: [{ ref: A, to: "backlog" }] });
    assert.equal(back.status, 200);
    assert.deepEqual(JSON.parse(back.text), { unarchived: [A], refused: [] });
    assert.equal(await placeOf(port, A), "backlog");
    assert.deepEqual((await fake.calls()).map((c) => [c.argv, JSON.parse(c.line)]), [
      [["-CardsFolder", folder], call([A], "current", "archive")],
      [["-CardsFolder", folder], call([A], "archive", "backlog")],
    ]);
  });
});

test("a call Ideator refused (isError) answers 502, so the map asks again, and the log has what Ideator said", async () => {
  await withBridge({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "isError", text: "AI tools are off in Ideator's Settings." }], {}, async ({ port, bridge }) => {
    const res = await send(port, "POST", "/v1/archive", { refs: [A] });
    assert.equal(res.status, 502);
    assert.equal(res.text, "");
    assert.equal(await placeOf(port, A), "current");
    assert.match(bridge.log(), /moving cards from current to archive: Ideator refused: AI tools are off in Ideator's Settings\.; the map will ask again/);
  });
});

test("a move that couldn't be asked answers 502, once the feed shows what did move", async () => {
  const files = { [`Idea — ${A}.md`]: "# Idea\n", [`Backlog/Someday — ${C}.md`]: "# Someday\n" };
  await withBridge(files, [{ do: "move" }, { do: "error" }], {}, async ({ port, bridge }) => {
    const res = await send(port, "POST", "/v1/archive", { refs: [A, C] });
    assert.equal(res.status, 502);
    assert.equal(res.text, "");
    assert.equal(await placeOf(port, A), "archive");
    assert.equal(await placeOf(port, C), "backlog");
    assert.match(bridge.log(), /moving cards from backlog to archive: the helper answered .*Unknown tool.*; the map will ask again/);
  });
  await withBridge({ [`Archive/Idea — ${A}.md`]: "# Idea\n" }, [{ do: "hang" }], { IDEATOR_HELPER_TIMEOUT_MS: "300" }, async ({ port }) => {
    const started = Date.now();
    const res = await send(port, "POST", "/v1/unarchive", { cards: [{ ref: A, to: "current" }] });
    assert.equal(res.status, 502);
    assert.ok(Date.now() - started < 3000, "IDEATOR_HELPER_TIMEOUT_MS sets the timeout");
    assert.equal(await placeOf(port, A), "archive");
  });
});

test("without a helper, or with one that isn't an executable file, the writes answer 503 and move nothing", async () => {
  const files = { [`Idea — ${A}.md`]: "# Idea\n", [`Archive/Done — ${D}.md`]: "# Done\n", "not-a-helper": "#!/bin/sh\n" };
  await withCards(files, [{ do: "move" }], async ({ folder, fake }) => {
    for (const [env, why] of [
      [{}, /writes are off: IDEATOR_HELPER is not set/],
      [{ IDEATOR_HELPER: path.join(folder, "not-a-helper") }, /writes are off: .*not-a-helper is not an executable file/],
      [{ IDEATOR_HELPER: fake.dir }, /writes are off: .* is not a file/],
    ]) {
      const bridge = await startBridge(folder, env);
      try {
        assert.match(bridge.log(), why);
        assert.equal(JSON.parse((await send(bridge.port, "GET", "/v1/health")).text).moves, false);
        assert.equal((await send(bridge.port, "POST", "/v1/archive", { refs: [A] })).status, 503);
        assert.equal((await send(bridge.port, "POST", "/v1/unarchive", { cards: [{ ref: D, to: "current" }] })).status, 503);
        assert.equal(bridge.log().match(/writes are off/g).length, 1, "said once");
      } finally {
        await bridge.stop();
      }
    }
    assert.deepEqual(await lists(folder), [`current Idea — ${A}.md`, `archive Done — ${D}.md`]);
    assert.deepEqual(await fake.calls(), []);
  });
});

test("the writes turn on once the helper is there, since the launcher makes the app after it starts the bridge", async () => {
  await withCards({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "move" }], async ({ folder, fake }) => {
    const later = path.join(fake.dir, "later", "ideator-mcp");
    const bridge = await startBridge(folder, { IDEATOR_HELPER: later });
    try {
      assert.equal((await send(bridge.port, "POST", "/v1/archive", { refs: [A] })).status, 503);
      await mkdir(path.dirname(later));
      await writeFile(later, FAKE, { mode: 0o755 });
      await writeFile(path.join(fake.dir, "later", "plan.json"), JSON.stringify([{ do: "move" }]));
      assert.equal(JSON.parse((await send(bridge.port, "GET", "/v1/health")).text).moves, true);
      const res = await send(bridge.port, "POST", "/v1/archive", { refs: [A] });
      assert.deepEqual([res.status, JSON.parse(res.text)], [200, { archived: [A], refused: [] }]);
      assert.match(bridge.log(), /writes are on: moving cards through /);
    } finally {
      await bridge.stop();
    }
  });
});

test("the writes still refuse a bad request before asking Ideator", async () => {
  await withBridge({ [`Idea — ${A}.md`]: "# Idea\n" }, [{ do: "move" }], {}, async ({ port, fake }) => {
    assert.equal((await send(port, "GET", "/v1/archive")).status, 405);
    assert.equal((await send(port, "POST", "/v1/archive", "{ not json")).status, 400);
    assert.equal((await send(port, "POST", "/v1/archive", { refs: [""] })).status, 400);
    assert.equal((await send(port, "POST", "/v1/unarchive", { cards: [{ ref: A, to: "archive" }] })).status, 400);
    assert.equal((await send(port, "POST", "/v1/archive", { refs: [A] }, { host: "evil.example:80" })).status, 403);
    assert.equal((await send(port, "POST", "/v1/archive", { refs: [A] }, { origin: "https://evil.example" })).status, 403);
    assert.deepEqual(await fake.calls(), []);
  });
});
