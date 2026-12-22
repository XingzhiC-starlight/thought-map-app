import { describe, expect, it } from "vitest";
import type { Mark } from "@/lib/model";
import type { ArchiveItem } from "./file";
import { toMarkdown } from "./markdown";

const node = (id: string, text: string, x = 0, y = 0, type = "question"): ArchiveItem => ({ id, kind: "node", groups: ["text", "box", "type"], data: { text, x, y, w: 210, h: 88, type } });
const doc = (id: string, name: string, pos: string): ArchiveItem => ({ id, kind: "doc", groups: ["name", "place"], data: { name, pos, createdAt: 1 } });
const block = (id: string, owner: { doc: string } | { answerOf: string }, pos: string, text: string, form: object = { kind: "p" }, marks: Mark[] = []): ArchiveItem => ({
  id, kind: "block", groups: ["text", "form", "place"], data: { text, marks, owner, pos, ...form } as never,
});
const section = (question: string, doc: string, pos: string): ArchiveItem => ({ id: `s-${question}`, kind: "block", groups: ["form", "place"], data: { kind: "h1", nodeId: question, owner: { doc }, pos } });
const li = (list: "ul" | "ol", depth: number) => ({ kind: "li", list, depth });
const markdown = (...items: ArchiveItem[]) => toMarkdown({ name: "Trip plan", folderId: null, items });
/** One answer's Markdown, without the headings above it. */
const answer = (...blocks: [text: string, form?: object, marks?: Mark[]][]) =>
  markdown(node("q", "Q"), ...blocks.map(([text, form, marks], i) => block(`b${i}`, { answerOf: "q" }, String(i + 1), text, form, marks)))
    .split("### Q\n\n")[1]
    .trimEnd();

describe("a canvas as Markdown", () => {
  it("writes each document with its free blocks and sections in order, then the questions no document holds in reading order", () => {
    const items = [
      node("late", "Who brings the stove?", 300, 0), node("early", "What if it rains?", 0, 20), node("shape", "Not a question", 0, 0, "shape"),
      node("q1", "Where do we sleep?"), node("q2", "How do we\nget there?"), node("q3", ""),
      doc("d2", "", "B"), doc("d1", "Travel", "A"),
      section("q2", "d1", "3"), section("q1", "d1", "2"), section("q3", "d2", "1"),
      block("free", { doc: "d1" }, "1", "Read this first."),
      block("a1", { answerOf: "q1" }, "1", "In a tent."), block("n1", { answerOf: "early" }, "1", "Tarps."),
    ];
    expect(markdown(...items)).toBe(
      [
        "# Trip plan", "## Travel", "Read this first.", "### Where do we sleep?", "In a tent.", "### How do we get there?", "## Untitled", "### Untitled question",
        "## Questions not in a document", "### What if it rains?", "Tarps.", "### Who brings the stove?",
      ].join("\n\n") + "\n",
    );
    expect(markdown()).toBe("# Trip plan\n");
  });

  it("nests lists under their markers and numbers each run", () => {
    expect(answer(["Pack:"], ["Tent", li("ol", 0)], ["Poles", li("ul", 1)], ["Pegs", li("ul", 3)], ["Stove", li("ol", 0)], ["Gas", li("ol", 1)], ["Then go."], ["Early", li("ol", 0)])).toBe(
      ["Pack:", "", "1. Tent", "   - Poles", "     - Pegs", "2. Stove", "   1. Gas", "", "Then go.", "", "1. Early"].join("\n"),
    );
  });

  it("keeps bold, highlight and line breaks, and drops empty blocks", () => {
    const mark = (kind: Mark["kind"], start: number, end: number): Mark => ({ kind, start, end });
    expect(answer(["go home now", undefined, [mark("bold", 2, 8), mark("highlight", 8, 11)]])).toBe("go **home** <mark>now</mark>");
    expect(answer(["abc", undefined, [mark("bold", 0, 3), mark("highlight", 1, 2)]])).toBe("**a<mark>b</mark>c**");
    expect(answer(["one\n\n  two\n", undefined, [mark("bold", 0, 10)]], ["  "])).toBe("**one**\\\n\\\n**two**");
    expect(answer(["one\ntwo", li("ul", 0)])).toBe("- one\\\n  two");
    // `**` next to a quote mark and a letter is not bold in Markdown.
    expect(answer(["他说“好”吗", undefined, [mark("bold", 2, 5)]])).toBe("他说<strong>“好”</strong>吗");
  });

  it("escapes what Markdown would read as markup, and nothing else", () => {
    expect(answer(["2 * 3 * 4 [x] <b> `c` a|b \\ ~~no~~ &amp; R&D _it_ snake_case"])).toBe("2 \\* 3 \\* 4 \\[x] \\<b> \\`c\\` a\\|b \\\\ \\~\\~no\\~\\~ \\&amp; R&D \\_it\\_ snake_case");
    expect(answer(["https://example.com/~mei/a_b?c=1&d=2"])).toBe("https://example.com/~mei/a_b?c=1&d=2");
    for (const [text, escaped] of [["# one", "\\# one"], ["- one", "\\- one"], ["+ one", "\\+ one"], ["> one", "\\> one"], ["1. one", "1\\. one"], ["12) one", "12\\) one"], ["---", "\\---"], ["one\n===", "one\\\n\\==="], ["    one", "one"]]) {
      expect(answer([text])).toBe(escaped);
    }
    for (const text of ["#one", "-one", "1.5 km", "a - b", "a > b"]) expect(answer([text])).toBe(text);
    expect(markdown(node("q", "Why C #"))).toContain("### Why C \\#\n");
  });
});
