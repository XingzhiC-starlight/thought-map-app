import { describe, expect, it } from "vitest";
import {
  EMPTY_CONTENT,
  PALETTE,
  buildView,
  create,
  derivedId,
  project,
  remove,
  set,
  type CanvasId,
  type CanvasView,
  type Change,
  type ItemFields,
  type NodeId,
  type PositionKey,
} from "@/lib/model";
import { parseFeed, tidyMarks, type CardFeed, type FeedCard } from "./feed";
import { PLACE_FILLS, fingerprint, freeSpot, questionIdOf, runImport, type ImportTarget, type Ledger } from "./importer";

const CANVAS = "c0ffee00-0000-4000-8000-000000000001" as CanvasId;

function question(text: string, z: PositionKey): ItemFields<"node"> {
  return {
    text, x: 0, y: 0, w: 210, h: 88, type: "question", z,
    style: { shape: "square", fill: PALETTE[0], textColor: "#2D2D2D", borderColor: "none", borderStyle: "solid", textSize: 14, bold: false, align: "center", opacity: 100 },
  };
}

/** A map held in memory: acts project onto the view, and `held` refuses acts that touch an id. */
function board(view: CanvasView = buildView(EMPTY_CONTENT)) {
  const held = new Set<string>();
  const target: ImportTarget & { now: CanvasView } = {
    canvas: CANVAS,
    now: view,
    view: () => target.now,
    act: (changes: readonly Change[]) => {
      if (changes.some((c) => held.has(c.id))) return false;
      target.now = project(target.now, changes);
      return true;
    },
    question,
    area: () => ({ x: 0, y: 0, w: 1200, h: 800 }),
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
    expect(again).toEqual({ created: [], updated: 0, diverged: 0, busy: 0 });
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

  it("places new questions in the visible area, clear of what is there", async () => {
    const mine = create("node", question("mine", "a0" as PositionKey));
    const { target } = board(project(buildView(EMPTY_CONTENT), [{ ...mine, fields: { ...mine.fields, x: 40, y: 40 } }]));
    const { created } = await runImport(target, feedOf(card("x", "A", "r1"), card("y", "B", "r1")), ledger());
    const boxes = [...target.now.nodes.values()].map((n) => ({ x: n.x, y: n.y, w: n.w, h: n.h }));
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
    for (const id of created as NodeId[]) expect(target.now.nodes.get(id)!.x).toBeLessThan(1200);
    expect(freeSpot({ x: 0, y: 0, w: 100, h: 100 }, 210, 88, [])).toEqual({ x: 0, y: 0 });
    expect(freeSpot({ x: 0, y: 0, w: 500, h: 500 }, 210, 88, [{ x: 0, y: 0, w: 210, h: 88 }])).toEqual({ x: 234, y: 0 });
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
