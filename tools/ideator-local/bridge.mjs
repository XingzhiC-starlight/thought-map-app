#!/usr/bin/env node
// The Ideator bridge (NEW-77): serves one Ideator notes folder to the System Map, on this Mac only.
// It holds no secret: the System Map imports the cards in the browser, through the signed-in
// person's own session. NEW-85, NEW-86.
//
//   GET  /v1/cards      the folder's cards, as JSON (the card feed, version 1)
//   GET  /v1/events     the same, as server-sent events: once on connect, then on every change
//   GET  /v1/health     whether the bridge is up, on which folder, and whether it takes writes (`moves`)
//   POST /v1/archive    {"refs": [...]} moves those cards into Archive; answers {archived, refused}
//   POST /v1/unarchive  {"cards": [{ref, to}]} moves those cards out of Archive into `to`, current or
//                       backlog; answers {unarchived, refused}
//
// A write answers once the folder has been read again, and the feed that shows the move has gone
// out. A card already where it should be counts as moved. Refused: a ref no card has (`missing`), and
// a card Ideator was asked to move that didn't (`stayed`, with what Ideator said in the log). It
// answers 502 when a call did nothing to count on (the helper didn't answer, answered with no
// result, or answered `isError`, as it does when Ideator refuses the call or can't be reached), so
// the map asks again on a later feed, and 503, moving nothing, while it has no helper to ask.
//
// Settings, all optional: IDEATOR_FOLDER (default ~/Documents/Ideator Local, Ideator Local's own
// folder; only for another folder does the helper get -CardsFolder), IDEATOR_BRIDGE_PORT (55340),
// IDEATOR_SOURCE_ID ("ideator-local"), IDEATOR_SOURCE_NAME ("Ideator Local"),
// IDEATOR_ALLOWED_ORIGINS (comma-separated origins beyond localhost and the deployed app),
// IDEATOR_HELPER (Ideator's helper, <app>/Contents/Helpers/ideator-mcp; without it the writes are
// off), IDEATOR_HELPER_TIMEOUT_MS (how long a move may take, 75000).

import { accessSync, constants, mkdirSync, statSync, watch } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { archiveCards, readCards, unarchiveCards } from "./cards.mjs";

const PORT = Number(process.env.IDEATOR_BRIDGE_PORT ?? 55340);
const OWN_FOLDER = path.join(os.homedir(), "Documents", "Ideator Local");
const FOLDER = path.resolve(process.env.IDEATOR_FOLDER ?? OWN_FOLDER);
const SOURCE = {
  kind: "ideator",
  id: process.env.IDEATOR_SOURCE_ID ?? "ideator-local",
  name: process.env.IDEATOR_SOURCE_NAME ?? "Ideator Local",
};
const ORIGINS = new Set(["https://thought-map-six.vercel.app", ...(process.env.IDEATOR_ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean)]);
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const HELPER_TIMEOUT_MS = 75_000;
const BODY_LIMIT = 1 << 20;
const timeout = Number(process.env.IDEATOR_HELPER_TIMEOUT_MS);
const HELPER = {
  path: process.env.IDEATOR_HELPER ? path.resolve(process.env.IDEATOR_HELPER) : null,
  // Without arguments the helper reaches Ideator Local's normal run, with -CardsFolder its run on that folder.
  args: FOLDER === OWN_FOLDER ? [] : ["-CardsFolder", FOLDER],
  timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : HELPER_TIMEOUT_MS,
};

function writesOffReason() {
  if (!HELPER.path) return "IDEATOR_HELPER is not set";
  try {
    if (!statSync(HELPER.path).isFile()) return `${HELPER.path} is not a file`;
    accessSync(HELPER.path, constants.X_OK);
    return null;
  } catch (cause) {
    return `${HELPER.path} is not an executable file (${cause.code})`;
  }
}

const sayWrites = (off) => console.log(off ? `[ideator-bridge] writes are off: ${off}` : `[ideator-bridge] writes are on: moving cards through ${HELPER.path}`);
let writesOff = writesOffReason();
sayWrites(writesOff);
function checkWrites() {
  const now = writesOffReason();
  if ((now === null) !== (writesOff === null)) sayWrites(now);
  writesOff = now;
  return now === null;
}

/** Only the System Map's own pages may read the notes: any other site the browser opens is refused. */
const allowedOrigin = (origin) => origin === undefined || LOCAL_ORIGIN.test(origin) || ORIGINS.has(origin);

let snapshot = { v: 1, source: SOURCE, folder: FOLDER, missing: true, cards: [] };
let body = JSON.stringify(snapshot);
const listeners = new Set();

let folderQueue = Promise.resolve();
function onFolder(work) {
  const run = folderQueue.then(work);
  folderQueue = run.catch(() => {});
  return run;
}

const rescan = () => onFolder(scan);
async function scan() {
  let next;
  try {
    const { cards, missing } = await readCards(FOLDER);
    next = { v: 1, source: SOURCE, folder: FOLDER, missing, cards };
  } catch (cause) {
    console.error(`[ideator-bridge] couldn't read ${FOLDER}:`, cause.message);
    return;
  }
  const json = JSON.stringify(next);
  if (json === body) return;
  snapshot = next;
  body = json;
  console.log(`[ideator-bridge] ${next.cards.length} cards`);
  for (const send of listeners) send();
}

let timer = null;
const soon = () => {
  clearTimeout(timer);
  timer = setTimeout(rescan, 150);
};

async function bodyOf(req) {
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      size += chunk.length;
      if (size <= BODY_LIMIT) chunks.push(chunk);
    }
    return size > BODY_LIMIT ? null : JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

const isRef = (r) => typeof r === "string" && r.length > 0 && r.length <= 512;
const listOf = (v, ok) => (Array.isArray(v) && v.length <= 5000 && v.every(ok) ? v : null);

const WRITES = new Map([
  ["/v1/archive", { verb: "archive", parse: (b) => listOf(b?.refs, isRef), run: (refs) => archiveCards(FOLDER, refs, HELPER) }],
  [
    "/v1/unarchive",
    {
      verb: "unarchive",
      parse: (b) => listOf(b?.cards, (c) => isRef(c?.ref) && (c.to === "current" || c.to === "backlog"))?.map(({ ref, to }) => ({ ref, to })) ?? null,
      run: (cards) => unarchiveCards(FOLDER, cards, HELPER),
    },
  ],
]);

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

const server = http.createServer(async (req, res) => {
  // A page that renamed itself to 127.0.0.1 (DNS rebinding) still sends its own Host: refuse it.
  if (!HOSTS.has(req.headers.host ?? "") || !allowedOrigin(req.headers.origin)) {
    res.writeHead(403).end();
    return;
  }
  cors(req, res);
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Methods": "GET, POST",
      "Access-Control-Allow-Headers": "Cache-Control, Content-Type, Last-Event-ID",
      // Chrome asks before a public page reaches this Mac (Private Network Access).
      "Access-Control-Allow-Private-Network": "true",
      "Access-Control-Max-Age": "600",
    });
    res.end();
    return;
  }
  const write = WRITES.get(url.pathname);
  if (write) {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const input = write.parse(await bodyOf(req));
    if (!input) {
      res.writeHead(400).end();
      return;
    }
    if (!checkWrites()) {
      res.writeHead(503).end();
      return;
    }
    let result = null;
    try {
      result = await onFolder(() => write.run(input));
    } catch (cause) {
      console.error(`[ideator-bridge] couldn't ${write.verb}:`, cause.message);
    }
    await rescan();
    if (!result) {
      res.writeHead(500).end();
      return;
    }
    const { said, failedCalls, ...reply } = result;
    const moved = reply[`${write.verb}d`];
    if (moved.length > 0) console.log(`[ideator-bridge] ${write.verb}d ${moved.length} card(s)`);
    for (const why of failedCalls) console.error(`[ideator-bridge] moving cards from ${why}; the map will ask again`);
    for (const { ref, why } of reply.refused) {
      console.warn(`[ideator-bridge] didn't ${write.verb} ${ref}: ${why}${said.has(ref) ? `: ${said.get(ref)}` : ""}`);
    }
    if (failedCalls.length > 0) {
      res.writeHead(502).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(reply));
    return;
  }
  if (req.method !== "GET") {
    res.writeHead(405).end();
    return;
  }
  switch (url.pathname) {
    case "/v1/health":
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ ok: true, source: SOURCE, folder: FOLDER, missing: snapshot.missing, cards: snapshot.cards.length, moves: checkWrites() }));
      return;
    case "/v1/cards":
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(body);
      return;
    case "/v1/events": {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
      const send = () => res.write(`event: cards\ndata: ${body}\n\n`);
      res.write("retry: 3000\n\n");
      send();
      listeners.add(send);
      const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
      req.on("close", () => {
        clearInterval(ping);
        listeners.delete(send);
      });
      return;
    }
    default:
      res.writeHead(404).end();
  }
});

mkdirSync(FOLDER, { recursive: true });
// fs.watch reports Ideator's saves within a moment; the slow poll catches anything it misses.
watch(FOLDER, { recursive: true }, soon);
setInterval(rescan, 5_000);
await rescan();

server.on("error", (cause) => {
  console.error(`[ideator-bridge] ${cause.code === "EADDRINUSE" ? `port ${PORT} is taken: is the bridge already running?` : cause.message}`);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => console.log(`[ideator-bridge] serving ${FOLDER} on http://127.0.0.1:${PORT}`));

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
