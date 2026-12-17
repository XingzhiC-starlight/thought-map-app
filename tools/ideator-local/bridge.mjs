#!/usr/bin/env node
// The Ideator bridge (NEW-77): serves one Ideator notes folder to the System Map, read only, on
// this Mac only. It never writes a card and holds no secret: the System Map imports the cards in
// the browser, through the signed-in person's own session.
//
//   GET /v1/cards    the folder's cards, as JSON (the card feed, version 1)
//   GET /v1/events   the same, as server-sent events: once on connect, then on every change
//   GET /v1/health   whether the bridge is up, and on which folder
//
// Settings, all optional: IDEATOR_FOLDER (default ~/Documents/Ideator Local), IDEATOR_BRIDGE_PORT
// (55340), IDEATOR_SOURCE_ID ("ideator-local"), IDEATOR_SOURCE_NAME ("Ideator Local"),
// IDEATOR_ALLOWED_ORIGINS (comma-separated origins beyond localhost and the deployed app).

import { mkdirSync, watch } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { readCards } from "./cards.mjs";

const PORT = Number(process.env.IDEATOR_BRIDGE_PORT ?? 55340);
const FOLDER = path.resolve(process.env.IDEATOR_FOLDER ?? path.join(os.homedir(), "Documents", "Ideator Local"));
const SOURCE = {
  kind: "ideator",
  id: process.env.IDEATOR_SOURCE_ID ?? "ideator-local",
  name: process.env.IDEATOR_SOURCE_NAME ?? "Ideator Local",
};
const ORIGINS = new Set(["https://thought-map-six.vercel.app", ...(process.env.IDEATOR_ALLOWED_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean)]);
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

/** Only the System Map's own pages may read the notes: any other site the browser opens is refused. */
const allowedOrigin = (origin) => origin === undefined || LOCAL_ORIGIN.test(origin) || ORIGINS.has(origin);

let snapshot = { v: 1, source: SOURCE, folder: FOLDER, missing: true, cards: [] };
let body = JSON.stringify(snapshot);
const listeners = new Set();

async function rescan() {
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

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

const server = http.createServer((req, res) => {
  // A page that renamed itself to 127.0.0.1 (DNS rebinding) still sends its own Host: refuse it.
  if (!HOSTS.has(req.headers.host ?? "") || !allowedOrigin(req.headers.origin)) {
    res.writeHead(403).end();
    return;
  }
  cors(req, res);
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Methods": "GET",
      "Access-Control-Allow-Headers": "Cache-Control, Last-Event-ID",
      // Chrome asks before a public page reaches this Mac (Private Network Access).
      "Access-Control-Allow-Private-Network": "true",
      "Access-Control-Max-Age": "600",
    });
    res.end();
    return;
  }
  if (req.method !== "GET") {
    res.writeHead(405).end();
    return;
  }
  switch (url.pathname) {
    case "/v1/health":
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ ok: true, source: SOURCE, folder: FOLDER, missing: snapshot.missing, cards: snapshot.cards.length }));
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
