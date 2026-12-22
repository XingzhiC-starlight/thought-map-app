import { describe, expect, it } from "vitest";
import {
  EMPTY_CONTENT,
  PALETTE,
  SCHEMA,
  buildView,
  create,
  createAt,
  derivedId,
  project,
  remove,
  sectionMarker,
  set,
  type CanvasId,
  type CanvasView,
  type Change,
  type DocId,
  type ItemFields,
  type NodeId,
  type PositionKey,
  type Rect,
} from "@/lib/model";
import { archiveOf, deleteDocs, docOf, joinDoc, leaveDoc, members, planArchive, planMove } from "@/components/canvas/ops";
import { parseFeed, tidyMarks, type CardFeed, type FeedCard } from "./feed";
import { PLACE_FILLS, archiveMoves, filedAfter, fingerprint, questionIdOf, runImport, type ImportTarget, type Ledger } from "./importer";
import type { Filed } from "./local";

const CANVAS = "c0ffee00-0000-4000-8000-000000000001" as CanvasId;

function question(text: string, z: PositionKey): ItemFields<"node"> {
  return {
    text, x: 0, y: 0, w: 210, h: 88, type: "question", z,
    style: { shape: "square", fill: PALETTE[0], textColor: "#2D2D2D", borderColor: "none", borderStyle: "solid", textSize: 14, bold: false, align: "center", opacity: 100 },
  };
}

const AREA = { x: 0, y: 0, w: 1200, h: 800 };

/**
 * A map held in memory: acts project onto the view, dropping a set on an item not shown yet as the
 * store does, and `held` refuses acts that touch an id.
 */
function board(view: CanvasView = buildView(EMPTY_CONTENT)) {
  const held = new Set<string>();
  const target: ImportTarget & { now: CanvasView } = {
    canvas: CANVAS,
    now: view,
    view: () => target.now,
    act: (changes: readonly Change[]) => {
      if (changes.some((c) => held.has(c.id))) return false;
      target.now = project(target.now, changes.filter((c) => c.op !== "set" || target.now.item(c.id) !== undefined));
      return true;
    },
    question,
    place: (v, moves) => planArchive(v, { ...moves, area: AREA, takeFromDocs: false, now: 1 }).changes,
  };
  return { target, held };
}

function ledger(): Ledger & { refs: Set<string> } {
  const refs = new Set<string>();
  return { refs, has: (r) => refs.has(r), add: (more) => more.forEach((r) => refs.add(r)) };
}

const card = (ref: string, title: string, rev: string, blocks: FeedCard["blocks"] = []): FeedCard => ({ ref, title, rev, blocks });
const inList = (c: FeedCard, place: FeedCard["place"]): FeedCard => ({ ...c, place });
const feedOf = (...cards: FeedCard[]): CardFeed => ({ source: { id: "ideator-local", name: "Ideator Local" }, cards });

describe("the Ideator import (NEW-77)", () => {
  it("makes each card a question: the title is its text and the body its answer", async () => {
    const { target } = board();
    const body: FeedCard["blocks"] = [
      { kind: "p", text: "Why it matters", marks: [{ start: 0, end: 3, kind: "bold" }] },
      { kind: "li", list: "ul", depth: 0, text: "first", marks: [] },
      { kind: "li", list: "ol", depth: 1, text: "nested", marks: [] },
    ];
    const result = await runImport(target, feedOf(card("2026-12-16 101500", "What is the system?", "r1", body)), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "2026-12-16 101500");
    expect(result.created).toEqual([id]);
    const node = target.now.nodes.get(id)!;
    expect(node).toMatchObject({ text: "What is the system?", type: "question" });
    expect(node.origin).toMatchObject({ source: "ideator-local", ref: "2026-12-16 101500", rev: "r1" });
    expect(target.now.answerOf(id).map((b) => [b.kind, b.text])).toEqual([["p", "Why it matters"], ["li", "first"], ["li", "nested"]]);
    expect(target.now.answerOf(id)[0].marks).toEqual([{ start: 0, end: 3, kind: "bold" }]);
    expect(target.now.answerOf(id)[2]).toMatchObject({ list: "ol", depth: 1 });
    expect(node.origin!.applied).toBe(fingerprint(node.text, target.now.answerOf(id)));
  });

  it("names the same question on every run and device, so nothing doubles", async () => {
    const a = await questionIdOf(CANVAS, "ideator-local", "x");
    expect(await questionIdOf(CANVAS, "ideator-local", "x")).toBe(a);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await questionIdOf("c0ffee00-0000-4000-8000-000000000002" as CanvasId, "ideator-local", "x")).not.toBe(a);
    expect(await derivedId("block", a, "answer", "0")).not.toBe(a);

    const { target } = board();
    const feed = feedOf(card("x", "One", "r1"));
    await runImport(target, feed, ledger());
    const again = await runImport(target, feed, ledger());
    expect(again).toEqual({ created: [], moved: [], updated: 0, diverged: 0, busy: 0 });
    expect(target.now.nodes.size).toBe(1);
  });

  it("follows a card's edits while the map has not edited its question", async () => {
    const { target } = board();
    await runImport(target, feedOf(card("x", "Old title", "r1", [{ kind: "p", text: "old", marks: [] }])), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    target.now = project(target.now, [set(id, "box", { x: 500, y: 500, w: 300, h: 120 })]);
    const result = await runImport(target, feedOf(card("x", "New title", "r2", [{ kind: "li", list: "ul", depth: 0, text: "new", marks: [] }])), ledger());
    expect(result.updated).toBe(1);
    const node = target.now.nodes.get(id)!;
    expect(node).toMatchObject({ text: "New title", x: 500, w: 300 });
    expect(target.now.answerOf(id).map((b) => b.text)).toEqual(["new"]);
    expect(node.origin).toMatchObject({ rev: "r2" });
  });

  it("leaves a question alone once the map edits its text or note (the map wins)", async () => {
    const { target } = board();
    await runImport(target, feedOf(card("x", "Title", "r1", [{ kind: "p", text: "card text", marks: [] }])), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    const [block] = target.now.answerOf(id);
    target.now = project(target.now, [set(block.id, "text", { text: "edited on the map", marks: [] })]);
    const result = await runImport(target, feedOf(card("x", "Title 2", "r2", [{ kind: "p", text: "card text 2", marks: [] }])), ledger());
    expect(result).toMatchObject({ updated: 0, diverged: 1 });
    expect(target.now.nodes.get(id)!.text).toBe("Title");
    expect(target.now.answerOf(id).map((b) => b.text)).toEqual(["edited on the map"]);
  });

  it("never makes again a question deleted on the map, and deletes nothing itself", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(card("x", "Kept", "r1"), card("y", "Deleted", "r1")), seen);
    const y = await questionIdOf(CANVAS, "ideator-local", "y");
    target.now = project(target.now, [remove(y)]);
    await runImport(target, feedOf(card("x", "Kept", "r1"), card("y", "Deleted", "r2")), seen);
    expect(target.now.nodes.has(y)).toBe(false);
    await runImport(target, feedOf(), seen);
    expect([...target.now.nodes.values()].map((n) => n.text)).toEqual(["Kept"]);
  });

  it("skips a question an edit in progress holds, and says so", async () => {
    const { target, held } = board();
    await runImport(target, feedOf(card("x", "A", "r1")), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    held.add(id);
    const result = await runImport(target, feedOf(card("x", "B", "r2")), ledger());
    expect(result).toMatchObject({ updated: 0, busy: 1 });
    expect(target.now.nodes.get(id)!.text).toBe("A");
  });

  it("knows its questions by the card they came from where a restored canvas gave them other ids (NEW-87)", async () => {
    const { target } = board();
    await runImport(target, feedOf(card("x", "Old title", "r1"), card("y", "Kept", "r1")), ledger());
    const restored = board(
      [...target.now.nodes.values()].reduce(
        (view, { origin }, i) => project(view, [createAt("node", `restored-${i}` as NodeId, { ...question(i === 0 ? "Old title" : "Kept", "a0" as PositionKey), origin })]),
        buildView(EMPTY_CONTENT),
      ),
    ).target;

    const seen = ledger();
    const result = await runImport(restored, feedOf(card("x", "New title", "r2"), card("y", "Kept", "r1"), card("z", "Added", "r1")), seen);

    expect(result).toMatchObject({ created: [await questionIdOf(CANVAS, "ideator-local", "z")], updated: 1 });
    expect([...restored.now.nodes.values()].map((n) => n.text).sort()).toEqual(["Added", "Kept", "New title"]);
    expect([...seen.refs].sort()).toEqual(["x", "y", "z"]);
  });

  it("places new questions in the visible area, clear of what is there", async () => {
    const mine = create("node", question("mine", "a0" as PositionKey));
    const { target } = board(project(buildView(EMPTY_CONTENT), [{ ...mine, fields: { ...mine.fields, x: 40, y: 40 } }]));
    const { created } = await runImport(target, feedOf(card("x", "A", "r1"), card("y", "B", "r1")), ledger());
    const boxes = [...target.now.nodes.values()].map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
    for (const id of created as NodeId[]) expect(target.now.nodes.get(id)!.x).toBeLessThan(1200);
  });
});

describe("colors by list (NEW-78)", () => {
  it("gives each new question its list's color", async () => {
    const { target } = board();
    const feed = feedOf(inList(card("a", "A", "r1"), "current"), inList(card("b", "B", "r1"), "backlog"), inList(card("c", "C", "r1"), "archive"), card("d", "D", "r1"));
    await runImport(target, feed, ledger());
    const fill = async (ref: string) => target.now.nodes.get(await questionIdOf(CANVAS, "ideator-local", ref))!.style.fill;
    expect([await fill("a"), await fill("b"), await fill("c"), await fill("d")]).toEqual([PLACE_FILLS.current, PLACE_FILLS.backlog, PLACE_FILLS.archive, PALETTE[0]]);
    expect(new Set(Object.values(PLACE_FILLS)).size).toBe(3);
    for (const f of Object.values(PLACE_FILLS)) expect(PALETTE).toContain(f);
  });

  it("recolors a question when its card moves to another list, and only then", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current")), seen);
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    const recolor = (fill: string) => (target.now = project(target.now, [set(id, "style", { style: { ...target.now.nodes.get(id)!.style, fill } })]));

    recolor(PALETTE[1]);
    expect(await runImport(target, feedOf(inList(card("x", "X", "r2"), "current")), seen)).toMatchObject({ updated: 1 });
    expect(target.now.nodes.get(id)!.style.fill).toBe(PALETTE[1]);

    expect(await runImport(target, feedOf(inList(card("x", "X", "r2"), "archive")), seen)).toMatchObject({ updated: 1 });
    expect(target.now.nodes.get(id)!.style.fill).toBe(PLACE_FILLS.archive);
    expect(target.now.nodes.get(id)!.origin).toMatchObject({ place: "archive", rev: "r2" });
    expect(await runImport(target, feedOf(inList(card("x", "X", "r2"), "archive")), seen)).toMatchObject({ updated: 0 });
  });

  it("recolors a question the map has edited, and leaves its text alone", async () => {
    const { target } = board();
    await runImport(target, feedOf(inList(card("x", "Title", "r1"), "current")), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    target.now = project(target.now, [set(id, "text", { text: "edited on the map" })]);
    const result = await runImport(target, feedOf(inList(card("x", "Title 2", "r2"), "backlog")), ledger());
    expect(result).toMatchObject({ updated: 1, diverged: 1 });
    expect(target.now.nodes.get(id)).toMatchObject({ text: "edited on the map", style: { fill: PLACE_FILLS.backlog } });
  });

  it("colors a question imported before places once, by its list", async () => {
    const { target } = board();
    await runImport(target, feedOf(card("x", "X", "r1")), ledger());
    const id = await questionIdOf(CANVAS, "ideator-local", "x");
    expect(target.now.nodes.get(id)!.origin).toMatchObject({ place: "" });
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "backlog")), ledger());
    expect(target.now.nodes.get(id)!.style.fill).toBe(PLACE_FILLS.backlog);
  });
});

describe("the archive group (NEW-81)", () => {
  const boxOf = (v: CanvasView, id: NodeId): Rect => {
    const n = v.nodes.get(id)!;
    return { x: n.x, y: n.y, w: n.w, h: n.h };
  };
  const within = (b: Rect, f: Rect) => b.x >= f.x + 24 && b.y >= f.y + 24 && b.x + b.w <= f.x + f.w - 24 && b.y + b.h <= f.y + f.h - 24;
  const apart = (a: Rect, b: Rect) => a.x + a.w + 24 <= b.x || b.x + b.w + 24 <= a.x || a.y + a.h + 24 <= b.y || b.y + b.h + 24 <= a.y;
  const docOf = (v: CanvasView, id: NodeId) => {
    const m = v.sectionOf(id);
    return m && "doc" in m.owner ? m.owner.doc : null;
  };

  it("makes a new Archive card's question inside the archive frame as a member, making the archive if there is none", async () => {
    const { target } = board();
    const seen = ledger();
    const feed = feedOf(inList(card("a", "A", "r1"), "archive"), inList(card("b", "B", "r1"), "current"));
    const result = await runImport(target, feed, seen);
    const [a, b] = [await questionIdOf(CANVAS, "ideator-local", "a"), await questionIdOf(CANVAS, "ideator-local", "b")];
    expect(result.created).toEqual([a, b]);
    const archive = archiveOf(target.now)!;
    expect(archive).toMatchObject({ name: "Archive", role: "archive" });
    expect(members(target.now, archive.id)).toEqual([a]);
    expect(within(boxOf(target.now, a), archive.frame)).toBe(true);
    expect(docOf(target.now, b)).toBeNull();
    expect(apart(boxOf(target.now, b), archive.frame)).toBe(true);
    expect(target.now.nodes.get(a)!.origin).toMatchObject({ place: "archive", grouped: true });
    expect(target.now.nodes.get(b)!.origin).toMatchObject({ place: "current", grouped: false });

    const before = target.now;
    expect(await runImport(target, feed, seen)).toMatchObject({ created: [], moved: [], busy: 0 });
    expect(target.now).toBe(before);
  });

  it("files a question when its card moves into Archive, lets it go into the open when it moves out, and deletes the emptied archive", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current"), inList(card("y", "Y", "r1"), "current")), seen);
    const [x, y] = [await questionIdOf(CANVAS, "ideator-local", "x"), await questionIdOf(CANVAS, "ideator-local", "y")];

    const filed = await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "current")), seen);
    expect(filed.moved).toEqual([x]);
    const archive = archiveOf(target.now)!;
    expect(members(target.now, archive.id)).toEqual([x]);
    expect(within(boxOf(target.now, x), archive.frame)).toBe(true);
    expect(apart(boxOf(target.now, y), archive.frame)).toBe(true);

    const freed = await runImport(target, feedOf(inList(card("x", "X", "r1"), "backlog"), inList(card("y", "Y", "r1"), "current")), seen);
    expect(freed.moved).toEqual([x]);
    expect(target.now.docs.size).toBe(0);
    expect(target.now.sectionOf(x)).toBeUndefined();
    expect(target.now.nodes.get(x)!.origin).toMatchObject({ place: "backlog", grouped: false });
    const box = boxOf(target.now, x);
    expect(box.x + box.w <= AREA.x + AREA.w && box.y + box.h <= AREA.y + AREA.h).toBe(true);
    expect(apart(box, boxOf(target.now, y))).toBe(true);
  });

  it("groups a question NEW-78 colored sage but never grouped, once", async () => {
    const x = await questionIdOf(CANVAS, "ideator-local", "x");
    const legacy = SCHEMA.node.origin.parse({ origin: { source: "ideator-local", ref: "x", rev: "r1", applied: fingerprint("X", []), place: "archive" } });
    if ("malformed" in legacy) throw new Error(legacy.malformed);
    const fields = question("X", "a0" as PositionKey);
    const { target } = board(project(buildView(EMPTY_CONTENT), [createAt("node", x, { ...fields, x: 500, y: 500, style: { ...fields.style, fill: PLACE_FILLS.archive }, origin: legacy.origin })]));
    const seen = ledger();
    const feed = feedOf(inList(card("x", "X", "r1"), "archive"));

    expect(await runImport(target, feed, seen)).toMatchObject({ moved: [x], busy: 0 });
    const archive = archiveOf(target.now)!;
    expect(members(target.now, archive.id)).toEqual([x]);

    const m = target.now.sectionOf(x)!;
    target.now = project(target.now, [remove(m.id), remove(archive.id), set(x, "box", { x: 900, y: 600, w: 210, h: 88 })]);
    expect(await runImport(target, feed, seen)).toMatchObject({ moved: [] });
    expect(target.now.sectionOf(x)).toBeUndefined();
    expect(target.now.nodes.get(x)).toMatchObject({ x: 900, y: 600 });
  });

  it("never takes a question out of a user's document, and does not try again once it leaves it", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current")), seen);
    const x = await questionIdOf(CANVAS, "ideator-local", "x");
    const mine = create("doc", { name: "Mine", pos: "V" as PositionKey, createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } });
    const marker = sectionMarker(x, mine.id, "V" as PositionKey);
    target.now = project(target.now, [mine, marker]);
    const where = boxOf(target.now, x);

    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive")), seen);
    expect(docOf(target.now, x)).toBe(mine.id);
    expect(boxOf(target.now, x)).toEqual(where);
    expect(archiveOf(target.now)).toBeNull();
    expect(target.now.nodes.get(x)!.origin).toMatchObject({ grouped: true });

    target.now = project(target.now, [remove(marker.id)]);
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive")), seen);
    expect(target.now.sectionOf(x)).toBeUndefined();
    expect(archiveOf(target.now)).toBeNull();
  });

  it("leaves a question the map took out of the archive where the map put it when its card leaves Archive", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive")), seen);
    const x = await questionIdOf(CANVAS, "ideator-local", "x");
    target.now = project(target.now, [remove(target.now.sectionOf(x)!.id), set(x, "box", { x: 1500, y: 900, w: 210, h: 88 })]);

    const result = await runImport(target, feedOf(inList(card("x", "X", "r1"), "current"), inList(card("y", "Y", "r1"), "archive")), seen);
    expect(result.moved).toEqual([]);
    expect(target.now.nodes.get(x)).toMatchObject({ x: 1500, y: 900, origin: { grouped: false } });
  });

  it("counts a held question as busy, flips nothing and leaves new cards unseen until the retry applies it all", async () => {
    const { target, held } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current")), seen);
    const [x, y] = [await questionIdOf(CANVAS, "ideator-local", "x"), await questionIdOf(CANVAS, "ideator-local", "y")];
    held.add(x);
    const feed = feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive"));

    const refused = await runImport(target, feed, seen);
    expect(refused.busy).toBeGreaterThan(0);
    expect(refused.created).toEqual([]);
    expect(target.now.nodes.has(y)).toBe(false);
    expect(seen.has("y")).toBe(false);
    expect(target.now.nodes.get(x)!.origin).toMatchObject({ grouped: false });

    held.delete(x);
    const retried = await runImport(target, feed, seen);
    expect(retried).toMatchObject({ created: [y], moved: [x], busy: 0 });
    expect(members(target.now, archiveOf(target.now)!.id)).toEqual([x, y]);
  });
});

type Board = ImportTarget & { now: CanvasView };
const archiveOnMap = (target: Board, ids: NodeId[]) => {
  target.now = project(target.now, planArchive(target.now, { file: ids, area: AREA, takeFromDocs: true, now: 2 }).changes);
};
/** DEL-020 */
const takeOut = (target: Board, ids: NodeId[]) => {
  target.now = project(target.now, leaveDoc(target.now, ids));
};
const movesOf = (target: Board, feed: CardFeed, before: Filed = new Map()) => {
  const v = target.now;
  return archiveMoves(v, feed, archiveOf(v)?.id ?? null, (id) => docOf(v, id), before);
};
const toArchive = (target: Board, feed: CardFeed) => [...movesOf(target, feed).toArchive].sort();
const idsOf = (...refs: string[]) => Promise.all(refs.map((r) => questionIdOf(CANVAS, "ideator-local", r)));

describe("archiving back to Ideator (NEW-85)", () => {
  it("asks for the cards of questions the map archived, from Current and Backlog, until the feed shows them in Archive", async () => {
    const { target } = board();
    const seen = ledger();
    const lists = feedOf(inList(card("x", "X", "r1"), "current"), inList(card("y", "Y", "r1"), "backlog"), inList(card("z", "Z", "r1"), "current"));
    await runImport(target, lists, seen);
    const [x, y] = [await questionIdOf(CANVAS, "ideator-local", "x"), await questionIdOf(CANVAS, "ideator-local", "y")];
    expect(toArchive(target, lists)).toEqual([]);

    archiveOnMap(target, [x, y]);
    expect(toArchive(target, lists)).toEqual(["x", "y"]);

    const moved = feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive"), inList(card("z", "Z", "r1"), "current"));
    expect(toArchive(target, moved)).toEqual([]);
    expect(await runImport(target, moved, seen)).toMatchObject({ moved: [], busy: 0 });
    expect(members(target.now, archiveOf(target.now)!.id).sort()).toEqual([x, y].sort());
    expect(target.now.nodes.get(x)!.origin).toMatchObject({ place: "archive", grouped: true });
    expect(target.now.nodes.get(x)!.style.fill).toBe(PLACE_FILLS.archive);
  });

  it("leaves a card Ideator took out of Archive there, while the import takes its question out", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive")), seen);
    const x = await questionIdOf(CANVAS, "ideator-local", "x");
    const back = feedOf(inList(card("x", "X", "r1"), "current"));
    expect(toArchive(target, back)).toEqual([]);
    await runImport(target, back, seen);
    expect(target.now.sectionOf(x)).toBeUndefined();

    archiveOnMap(target, [x]);
    expect(toArchive(target, back)).toEqual(["x"]);
  });

  it("asks nothing for a question outside the archive, another source's, or a card the feed gives no list", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current"), card("w", "W", "r1")), seen);
    const [x, w] = [await questionIdOf(CANVAS, "ideator-local", "x"), await questionIdOf(CANVAS, "ideator-local", "w")];
    const mine = create("doc", { name: "Mine", pos: "V" as PositionKey, createdAt: 1, frame: { x: 0, y: 0, w: 1, h: 1 } });
    target.now = project(target.now, [mine, sectionMarker(x, mine.id, "V" as PositionKey)]);
    archiveOnMap(target, [w]);
    const feed = feedOf(inList(card("x", "X", "r1"), "current"), card("w", "W", "r1"));
    expect(toArchive(target, feed)).toEqual([]);
    archiveOnMap(target, [x]);
    expect(toArchive(target, feed)).toEqual(["x"]);
    expect(toArchive(target, { ...feed, source: { id: "other", name: "Other" } })).toEqual([]);
  });
});

describe("unarchiving back to Ideator (NEW-86)", () => {
  const sortByRef = <T extends { readonly ref: string }>(list: readonly T[]) => [...list].sort((a, b) => (a.ref < b.ref ? -1 : 1));

  it("remembers the list a card was in while it is in Archive, and forgets it when the card comes out", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "backlog"), inList(card("y", "Y", "r1"), "current"), inList(card("z", "Z", "r1"), "archive")), seen);
    const [x, y, z] = await idsOf("x", "y", "z");
    const originOf = (id: NodeId) => target.now.nodes.get(id)!.origin;
    expect(originOf(x)).toMatchObject({ place: "backlog", was: "" });
    expect(originOf(z)).toMatchObject({ place: "archive", was: "" });

    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive"), inList(card("z", "Z", "r1"), "archive")), seen);
    expect(originOf(x)).toMatchObject({ place: "archive", was: "backlog" });
    expect(originOf(y)).toMatchObject({ place: "archive", was: "current" });
    expect(originOf(z)).toMatchObject({ place: "archive", was: "" });

    await runImport(target, feedOf(inList(card("x", "X", "r1"), "current"), inList(card("y", "Y", "r1"), "archive"), inList(card("z", "Z", "r1"), "backlog")), seen);
    expect(originOf(x)).toMatchObject({ place: "current", was: "" });
    expect(originOf(y)).toMatchObject({ place: "archive", was: "current" });
    expect(originOf(z)).toMatchObject({ place: "backlog", was: "" });
  });

  it("sends a card back to Backlog when it came from there, and to Current otherwise, once its question leaves the archive", async () => {
    const { target } = board();
    const seen = ledger();
    await runImport(
      target,
      feedOf(inList(card("x", "X", "r1"), "backlog"), inList(card("y", "Y", "r1"), "current"), inList(card("z", "Z", "r1"), "archive"), inList(card("w", "W", "r1"), "archive")),
      seen,
    );
    const [x, y, z, w] = await idsOf("x", "y", "z", "w");
    archiveOnMap(target, [x, y]);
    const archived = feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive"), inList(card("z", "Z", "r1"), "archive"), inList(card("w", "W", "r1"), "archive"));
    await runImport(target, archived, seen);
    const { filed } = movesOf(target, archived);
    expect(movesOf(target, archived, filed).toUnarchive).toEqual([]);

    takeOut(target, [x, y, z]);
    const moves = movesOf(target, archived, filed);
    expect(sortByRef(moves.toUnarchive)).toEqual([
      { question: x, ref: "x", to: "backlog" },
      { question: y, ref: "y", to: "current" },
      { question: z, ref: "z", to: "current" },
    ]);
    expect(moves.toArchive).toEqual([]);
    expect([...moves.filed.keys()]).toEqual([w]);
  });

  it("goes by the card's list on the map when the import has not yet seen the card go into Archive", async () => {
    const { target } = board();
    const lists = feedOf(inList(card("x", "X", "r1"), "backlog"), inList(card("y", "Y", "r1"), "current"), inList(card("w", "W", "r1"), "archive"));
    await runImport(target, lists, ledger());
    const [x, y] = await idsOf("x", "y");
    archiveOnMap(target, [x, y]);
    const { filed } = movesOf(target, lists);
    takeOut(target, [x, y]);
    const archived = feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "archive"), inList(card("w", "W", "r1"), "archive"));
    expect(sortByRef(movesOf(target, archived, filed).toUnarchive)).toEqual([
      { question: x, ref: "x", to: "backlog" },
      { question: y, ref: "y", to: "current" },
    ]);
  });

  it("asks nothing for a question that left when its card is already out of Archive, nor for a deleted question, a shape, or another source's", async () => {
    const { target } = board();
    const seen = ledger();
    const feed = feedOf(...["x", "d", "s", "w"].map((r) => inList(card(r, r.toUpperCase(), "r1"), "archive")));
    await runImport(target, feed, seen);
    const [x, d, s] = await idsOf("x", "d", "s");
    const { filed } = movesOf(target, feed);
    expect(filed.size).toBe(4);

    takeOut(target, [x]);
    expect(movesOf(target, feedOf(inList(card("x", "X", "r1"), "current"), inList(card("w", "W", "r1"), "archive")), filed).toUnarchive).toEqual([]);
    expect(movesOf(target, { ...feed, source: { id: "other", name: "Other" } }, filed).toUnarchive).toEqual([]);

    target.now = project(target.now, [remove(d), ...leaveDoc(target.now, [s]), set(s, "type", { type: "shape" })]);
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([{ question: x, ref: "x", to: "current" }]);
  });

  it("files exactly the archive's imported questions of this source, each where it stands", async () => {
    const { target } = board();
    await runImport(target, feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "current")), ledger());
    const [x, y] = await idsOf("x", "y");
    const mine = create("node", question("mine", "a1" as PositionKey));
    const theirs = createAt("node", await questionIdOf(CANVAS, "other", "t"), {
      ...question("theirs", "a2" as PositionKey),
      origin: { source: "other", ref: "t", rev: "r1", applied: "", place: "archive", grouped: false, was: "" },
    });
    target.now = project(target.now, [mine, theirs]);
    archiveOnMap(target, [mine.id, theirs.id]);
    const feed = feedOf(inList(card("x", "X", "r1"), "archive"), inList(card("y", "Y", "r1"), "current"));
    const archive = archiveOf(target.now)!.id;
    expect(members(target.now, archive)).toHaveLength(3);
    const at = (id: NodeId) => ({ archive, x: target.now.nodes.get(id)!.x, y: target.now.nodes.get(id)!.y });
    expect(movesOf(target, feed).filed).toEqual(new Map([[x, at(x)]]));
    archiveOnMap(target, [y]);
    expect(movesOf(target, feed).filed).toEqual(new Map([[x, at(x)], [y, at(y)]]));
  });
});

describe("what stays filed after an unarchive request (NEW-86)", () => {
  it("files only the archive's questions once the request is answered or not sent, and keeps the asked questions filed when it fails", async () => {
    const { target } = board();
    const feed = feedOf(...["x", "y", "w"].map((r) => inList(card(r, r.toUpperCase(), "r1"), "archive")));
    await runImport(target, feed, ledger());
    const [x, y, w] = await idsOf("x", "y", "w");
    const before = movesOf(target, feed).filed;
    takeOut(target, [x]);
    const moves = movesOf(target, feed, before);
    expect(moves.toUnarchive.map((u) => u.question)).toEqual([x]);
    expect([...filedAfter(moves, before, true).keys()].sort()).toEqual([y, w].sort());
    expect(filedAfter(moves, before, false)).toEqual(new Map([...moves.filed, [x, before.get(x)!]]));
    const still = movesOf(target, feed, moves.filed);
    expect(still.toUnarchive).toEqual([]);
    expect(filedAfter(still, moves.filed, false)).toEqual(still.filed);
  });
});

describe("unarchiving when the archive goes (NEW-86, FRAME-066)", () => {
  async function filedOnMap(...file: ("x" | "y")[]) {
    const { target } = board();
    const seen = ledger();
    const lists = { x: "backlog", y: "current" } as const;
    const feedWith = (inArchive: readonly string[]) => feedOf(...(["x", "y"] as const).map((r) => inList(card(r, r.toUpperCase(), "r1"), inArchive.includes(r) ? "archive" : lists[r])));
    await runImport(target, feedWith([]), seen);
    const [x, y] = await idsOf("x", "y");
    const was = target.now;
    archiveOnMap(target, file.map((r) => ({ x, y })[r]));
    const feed = feedWith(file);
    await runImport(target, feed, seen);
    return { target, x, y, was, feed, archive: archiveOf(target.now)!.id, filed: movesOf(target, feed).filed };
  }
  /** FRAME-030, NEW-79 */
  const drag = (target: Board, id: NodeId, to: { x: number; y: number }) => {
    const n = target.now.nodes.get(id)!;
    const from = { x: n.x, y: n.y, w: n.w, h: n.h };
    target.now = project(target.now, planMove(target.now, new Map([[id, from]]), new Map([[id, { ...from, ...to }]])).changes);
  };
  /** DEL-051 */
  const deleteDocument = (target: Board, doc: DocId) => {
    const v = target.now;
    target.now = project(v, [...leaveDoc(v, members(v, doc)), ...deleteDocs(v, [doc])]);
  };
  const OUT = { x: 2400, y: 2400 };

  it("asks the card back when ⌘Z of the act that made the archive puts its one question back where it stood (FRAME-063)", async () => {
    const { target, x, was, feed, filed, archive } = await filedOnMap("x");
    const { x: x0, y: y0, w, h } = was.nodes.get(x)!;
    target.now = project(target.now, [set(x, "box", { x: x0, y: y0, w, h }), ...leaveDoc(target.now, [x]), ...deleteDocs(target.now, [archive])]);
    expect(target.now.docs.size).toBe(0);
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([{ question: x, ref: "x", to: "backlog" }]);
  });

  it("asks the card back when the archive's last question is dragged out of its frame (DEL-025)", async () => {
    const { target, x, feed, filed } = await filedOnMap("x");
    drag(target, x, OUT);
    expect(target.now.docs.size).toBe(0);
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([{ question: x, ref: "x", to: "backlog" }]);
  });

  it("asks the card back when the archive's last question goes into another document, unmoved (DEL-025)", async () => {
    const { target, x, y, feed, filed, archive } = await filedOnMap("x");
    const mine = create("doc", { name: "Mine", pos: "V" as PositionKey, createdAt: 1, frame: { x: 3000, y: 0, w: 300, h: 200 } });
    target.now = project(target.now, [mine, sectionMarker(y, mine.id, "V" as PositionKey)]);
    const { x: x0, y: y0 } = target.now.nodes.get(x)!;
    const joined = joinDoc(target.now, mine.id, [x]);
    target.now = project(target.now, [...joined.changes, ...deleteDocs(target.now, joined.emptied)]);
    expect(target.now.docs.has(archive)).toBe(false);
    expect(target.now.nodes.get(x)).toMatchObject({ x: x0, y: y0 });
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([{ question: x, ref: "x", to: "backlog" }]);
  });

  it("asks nothing when the Archive document is deleted around its questions, nor when they move after (DEL-051)", async () => {
    const { target, x, feed, filed, archive } = await filedOnMap("x", "y");
    deleteDocument(target, archive);
    expect(target.now.docs.size).toBe(0);
    const moves = movesOf(target, feed, filed);
    expect(moves).toMatchObject({ toArchive: [], toUnarchive: [] });
    expect(moves.filed.size).toBe(0);
    drag(target, x, OUT);
    expect(movesOf(target, feed, moves.filed).toUnarchive).toEqual([]);
  });

  it("asks the card back when its question is removed from an archive that still stands, unmoved (DEL-020)", async () => {
    const { target, x, feed, filed, archive } = await filedOnMap("x", "y");
    const { x: x0, y: y0 } = target.now.nodes.get(x)!;
    takeOut(target, [x]);
    expect(members(target.now, archive)).toHaveLength(1);
    expect(target.now.nodes.get(x)).toMatchObject({ x: x0, y: y0 });
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([{ question: x, ref: "x", to: "backlog" }]);
  });

  it("asks nothing for the questions of a document that is no longer the archive (FRAME-060)", async () => {
    const { target, feed, filed } = await filedOnMap("x", "y");
    const theirs = create("node", question("theirs", "a1" as PositionKey));
    const older = create("doc", { name: "Archive", pos: "U" as PositionKey, createdAt: 1, frame: { x: 3000, y: 0, w: 300, h: 200 }, role: "archive" });
    target.now = project(target.now, [theirs, older, sectionMarker(theirs.id, older.id, "V" as PositionKey)]);
    expect(archiveOf(target.now)?.id).toBe(older.id);
    expect(movesOf(target, feed, filed).toUnarchive).toEqual([]);
  });
});

describe("the card feed (NEW-77)", () => {
  it("drops a malformed feed and skips a malformed card", () => {
    expect(parseFeed({ v: 2, source: { id: "a", name: "A" }, cards: [] })).toBeNull();
    expect(parseFeed({ v: 1, source: { id: "Bad Id", name: "A" }, cards: [] })).toBeNull();
    const feed = parseFeed({
      v: 1,
      source: { id: "ideator-local", name: "Ideator Local" },
      cards: [
        { ref: "a", title: " Title ", rev: "1", blocks: [{ kind: "p", text: "hi", marks: [] }] },
        { ref: "b", title: "Bad mark", rev: "1", blocks: [{ kind: "p", text: "hi", marks: [{ start: 0, end: 9, kind: "bold" }] }] },
        { ref: "c", title: "Bad depth", rev: "1", blocks: [{ kind: "li", list: "ul", depth: 7, text: "x", marks: [] }] },
        { ref: "a", title: "Duplicate", rev: "2", blocks: [] },
      ],
    });
    expect(feed?.cards.map((c) => [c.ref, c.title])).toEqual([["a", "Title"]]);
    const placed = parseFeed({
      v: 1,
      source: { id: "s", name: "S" },
      cards: [
        { ref: "a", title: "A", rev: "1", blocks: [], place: "archive" },
        { ref: "b", title: "B", rev: "1", blocks: [], place: "trash" },
      ],
    });
    expect(placed?.cards.map((c) => c.place)).toEqual(["archive", undefined]);
  });

  it("tidies marks to OM-044: sorted, same-kind runs merged where they touch", () => {
    expect(
      tidyMarks([
        { start: 4, end: 6, kind: "bold" },
        { start: 0, end: 2, kind: "highlight" },
        { start: 0, end: 4, kind: "bold" },
      ]),
    ).toEqual([
      { start: 0, end: 2, kind: "highlight" },
      { start: 0, end: 6, kind: "bold" },
    ]);
  });
});
