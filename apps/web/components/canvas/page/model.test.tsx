import { describe, expect, it } from "vitest";
import { applyMark, covers, marksAfterTyping, normalizeMarks, parsePlain, typedBold } from "./model";
import { initialsOf, nameOf, people, type Peer } from "../presence";
import { jpegsToPdf } from "../pdf";

describe("marks", () => {
  it("merges touching runs of one kind", () => {
    expect(normalizeMarks([{ start: 0, end: 2, kind: "bold" }, { start: 2, end: 5, kind: "bold" }])).toEqual([{ start: 0, end: 5, kind: "bold" }]);
  });
  it("removes a mark from the middle of a run", () => {
    const m = applyMark([{ start: 0, end: 10, kind: "bold" }], 3, 6, "bold", false);
    expect(m).toEqual([
      { start: 0, end: 3, kind: "bold" },
      { start: 6, end: 10, kind: "bold" },
    ]);
    expect(covers(m, 3, 6, "bold")).toBe(false);
  });
  it("typing after a bold run continues it, unless armed off", () => {
    const old = [{ start: 0, end: 3, kind: "bold" as const }];
    expect(covers(marksAfterTyping("use", old, "used", null), 3, 4, "bold")).toBe(true);
    expect(covers(marksAfterTyping("use", old, "used", { bold: false }), 3, 4, "bold")).toBe(false);
  });
  it("shifts marks past an insertion", () => {
    const m = marksAfterTyping("ab cd", [{ start: 3, end: 5, kind: "highlight" }], "ab xx cd", null);
    expect(m).toEqual([{ start: 6, end: 8, kind: "highlight" }]);
  });
});

describe("EDIT-069: **run**", () => {
  it("turns the closed run bold and drops the stars", () => {
    const r = typedBold("x **use**", [], 9)!;
    expect(r.text).toBe("x use");
    expect(r.caret).toBe(5);
    expect(covers(r.marks, 2, 5, "bold")).toBe(true);
  });
  it("leaves runs with edge spaces alone", () => {
    expect(typedBold("** use**", [], 8)).toBeNull();
  });
});

describe("EDIT-072: plain paste", () => {
  it("reads headings, bullets, numbers and depth", () => {
    const rows = parsePlain("# Title\n- one\n  - two\n1. first\n\n---\nplain **b**");
    expect(rows.map((r) => [r.form, r.depth, r.text])).toEqual([
      ["p", 0, "Title"],
      ["ul", 0, "one"],
      ["ul", 1, "two"],
      ["ol", 0, "first"],
      ["p", 0, "plain b"],
    ]);
    expect(covers(rows[0].marks, 0, 5, "bold")).toBe(true);
    expect(covers(rows[4].marks, 6, 7, "bold")).toBe(true);
  });
});

describe("COLLAB-033: names and initials", () => {
  it("prefers the full name, then the email's local part", () => {
    expect(nameOf({ email: "jun@example.com", user_metadata: { full_name: "Jun Park" } })).toBe("Jun Park");
    expect(nameOf({ email: "ari@example.com", user_metadata: {} })).toBe("ari");
    expect(nameOf(null)).toBe("Guest");
  });
  it("takes two words' first letters, else two letters", () => {
    expect(initialsOf("Jun Park")).toBe("JP");
    expect(initialsOf("ari")).toBe("AR");
  });
  it("shows one square per person, the latest arrival first", () => {
    const peer = (tab: string, user: string, joinedAt: number) => ({ tab, user, joinedAt }) as Peer;
    expect(people([peer("a1", "a", 1), peer("b1", "b", 2), peer("a2", "a", 3)]).map((p) => p.tab)).toEqual(["a2", "b1"]);
  });
});

describe("PRES-061: the PDF", () => {
  it("has one page per image and a valid cross-reference table", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const blob = jpegsToPdf([jpeg, jpeg], { w: 1920, h: 1080 }, { w: 960, h: 540 }, "Human memory");
    const text = new TextDecoder("latin1").decode(await blob.arrayBuffer());
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text).toContain("/MediaBox [0 0 960 540]");
    expect(text).toContain("/Title (Human memory)");
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    // Every offset in the table points at its object's header.
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });
});
