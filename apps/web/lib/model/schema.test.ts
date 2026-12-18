import { describe, expect, it } from "vitest";
import type { NodeId } from "./ids";
import type { PositionKey } from "./position";
import { FIELD_GROUPS, ITEM_KINDS, PALETTE, SCHEMA, isMalformed, pairKey, sameValue, splitFields, type GroupCodec, type ItemKind } from "./schema";

const codecs = (kind: ItemKind) => Object.entries(SCHEMA[kind]) as [string, GroupCodec<unknown>][];

describe("the schema", () => {
  it("derives ACCT-012's groups from the codec table", () => {
    expect(FIELD_GROUPS).toEqual({
      node: ["text", "box", "style", "type", "order", "origin"],
      edge: ["ends", "heads", "look"],
      doc: ["name", "place", "frame", "role"],
      block: ["text", "form", "place"],
      slide: ["title", "nodes", "place"],
    });
    expect(Object.keys(SCHEMA)).toEqual(ITEM_KINDS);
  });

  it("every fallback round-trips through encode and parse, and an empty row parses to it", () => {
    for (const kind of ITEM_KINDS) {
      for (const [group, codec] of codecs(kind)) {
        expect(codec.parse(codec.encode(codec.fallback)), `${kind}.${group}`).toEqual(codec.fallback);
        expect(codec.parse({}), `${kind}.${group}`).toEqual(codec.fallback);
      }
    }
  });

  it("a field of the wrong type is Malformed, naming the field", () => {
    expect(SCHEMA.node.box.parse({ x: "far" })).toEqual({ malformed: "box.x is not a number" });
    expect(SCHEMA.node.style.parse({ style: { fill: 7 } })).toMatchObject({ malformed: expect.stringContaining("style.fill") });
    expect(SCHEMA.block.form.parse({ kind: "h2" })).toMatchObject({ malformed: expect.stringContaining("form.kind") });
    expect(SCHEMA.block.text.parse({ marks: [{ start: 0, end: 2, kind: "italic" }] })).toMatchObject({ malformed: expect.stringContaining("marks[0].kind") });
    expect(isMalformed(SCHEMA.slide.nodes.parse({ nodeIds: [1] }))).toBe(true);
  });

  it("reads a row's groups with ACCT-024 and CLIP-011 defaults", () => {
    expect(SCHEMA.node.box.parse({ x: 1, y: 2, w: 10, h: 10 })).toEqual({ x: 1, y: 2, w: 60, h: 36 });
    expect(SCHEMA.node.style.parse({ style: { fill: "#F7D774" } })).toEqual({
      style: { shape: "square", fill: "#F7D774", textColor: "#2D2D2D", borderColor: "none", borderStyle: "none", textSize: 14, bold: false, align: "center", opacity: 100 },
    });
    expect(SCHEMA.node.style.parse({ style: { opacity: 140.6 } })).toMatchObject({ style: { opacity: 100 } });
    expect(SCHEMA.edge.look.parse({ bend: { u: 0.5, v: -1 } })).toMatchObject({ bend: { u: 0.5, v: -1 }, routing: "straight" });
    expect(SCHEMA.edge.look.parse({ bend: { u: "x" } })).toMatchObject({ malformed: expect.stringContaining("bend") });
  });

  it("encodes every key a group owns, so the server's shallow merge replaces the group whole", () => {
    expect(SCHEMA.block.form.encode({ kind: "li", list: "ol", depth: 2 })).toEqual({ kind: "li", nodeId: null, list: "ol", depth: 2 });
    expect(SCHEMA.block.form.encode({ kind: "p" })).toEqual({ kind: "p", nodeId: null, list: null, depth: null });
    const h1 = SCHEMA.block.form.encode({ kind: "h1", nodeId: "q1" as NodeId });
    expect(h1).toEqual({ kind: "h1", nodeId: "q1", list: null, depth: null });
    expect(SCHEMA.block.form.parse(h1)).toEqual({ kind: "h1", nodeId: "q1" });
  });

  it("the ends codec writes pairKey, the same in either orientation", () => {
    const ends = { a: "n1" as NodeId, aAnchor: "right" as const, b: "n2" as NodeId, bAnchor: "left" as const };
    const flipped = { a: "n2" as NodeId, aAnchor: "left" as const, b: "n1" as NodeId, bAnchor: "right" as const };
    expect(SCHEMA.edge.ends.encode(ends).pairKey).toBe(pairKey(flipped));
    expect(SCHEMA.edge.ends.parse({ ...SCHEMA.edge.ends.encode(ends), pairKey: "stale" })).toEqual(ends);
  });

  it("block owner and marks round-trip", () => {
    const place = { owner: { answerOf: "q1" as NodeId }, pos: "V" as PositionKey };
    expect(SCHEMA.block.place.parse(SCHEMA.block.place.encode(place))).toEqual(place);
    const text = { text: "bold", marks: [{ start: 0, end: 4, kind: "bold" as const }] };
    expect(SCHEMA.block.text.parse(SCHEMA.block.text.encode(text))).toEqual(text);
    expect(SCHEMA.block.place.parse({ owner: {} })).toMatchObject({ malformed: expect.stringContaining("owner") });
  });

  it("splitFields puts each flat field in its group, by the codecs' keys", () => {
    const fields = { text: "", marks: [], kind: "li" as const, list: "ul" as const, depth: 1 as const, owner: { doc: "d" as never }, pos: "V" as PositionKey };
    expect(splitFields("block", fields)).toEqual({
      text: { text: "", marks: [] },
      form: { kind: "li", list: "ul", depth: 1 },
      place: { owner: { doc: "d" }, pos: "V" },
    });
    for (const kind of ITEM_KINDS) {
      const keys = codecs(kind).flatMap(([, c]) => c.keys);
      expect(new Set(keys).size, kind).toBe(keys.length);
    }
  });

  it("an origin round-trips, and a node without one stores none (NEW-77)", () => {
    const value = { origin: { source: "ideator-local", ref: "2026-12-16 101500", rev: "a1b2", applied: "f00", place: "archive", grouped: true, was: "backlog" } };
    expect(SCHEMA.node.origin.parse(SCHEMA.node.origin.encode(value))).toEqual(value);
    // NEW-78, NEW-81, NEW-86: an origin saved before places reads as one whose color was never given, never grouped, and from no known list.
    expect(SCHEMA.node.origin.parse({ origin: { source: "s", ref: "r", rev: "1", applied: "f" } })).toEqual({ origin: { source: "s", ref: "r", rev: "1", applied: "f", place: "", grouped: false, was: "" } });
    expect(SCHEMA.node.origin.parse({ origin: { source: "s", ref: "r", rev: "1", applied: "f", place: "archive", grouped: true } })).toEqual({
      origin: { source: "s", ref: "r", rev: "1", applied: "f", place: "archive", grouped: true, was: "" },
    });
    expect(SCHEMA.node.origin.encode({})).toEqual({ origin: null });
    expect(sameValue("node", "origin", {}, SCHEMA.node.origin.fallback)).toBe(true);
    expect(SCHEMA.node.origin.parse({ origin: "x" })).toMatchObject({ malformed: expect.stringContaining("origin") });
  });

  it("a document's role round-trips, an ordinary one stores none, and an unknown role reads as none (NEW-81)", () => {
    expect(SCHEMA.doc.role.parse(SCHEMA.doc.role.encode({ role: "archive" }))).toEqual({ role: "archive" });
    expect(SCHEMA.doc.role.encode({})).toEqual({ role: null });
    expect(sameValue("doc", "role", {}, SCHEMA.doc.role.fallback)).toBe(true);
    expect(SCHEMA.doc.role.parse({ role: "trash" })).toEqual({ role: null });
  });

  it("sameValue compares by encoding and the palette holds the four fills", () => {
    expect(sameValue("node", "text", { text: "a" }, { text: "a" })).toBe(true);
    expect(sameValue("node", "text", { text: "a" }, { text: "b" })).toBe(false);
    expect(PALETTE).toEqual(["#F7D774", "#FCE7DA", "#EBE3F0", "#DDEFE7"]);
  });
});
