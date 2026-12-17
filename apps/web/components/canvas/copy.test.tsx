import { describe, expect, it } from "vitest";
import type { DocId, NodeId } from "@/lib/model";
import { archiveLabel, archivedToast, moveEmptiesDialog, moveToasts } from "./copy";
import type { Join, Leave, Stake } from "./ops";

const stake = (name: string, ownText = false): Stake => ({ doc: name as DocId, name, sections: 1, written: false, emptied: true, ownText });
const join = (name: string, moved = false): Join => ({ doc: name as DocId, name, added: ["q" as NodeId], moved });
const leave = (name: string): Leave => ({ doc: name as DocId, name, nodes: ["q" as NodeId] });

describe("moveEmptiesDialog", () => {
  it("names no target when the last questions went out of their frames (DEL-029, NEW-79)", () => {
    expect(moveEmptiesDialog([stake("Sleep")], null)).toEqual({
      title: 'Delete "Sleep"?',
      body: "Moving its last question out of its frame leaves it with no sections, so it is deleted. There is no undo.",
      confirm: "Move and delete",
    });
    expect(moveEmptiesDialog([stake("Sleep", true)], null).body).toBe(
      "Moving its last question out of its frame leaves it with no sections, so it is deleted. Its own text is destroyed with it. There is no undo.",
    );
    expect(moveEmptiesDialog([stake("Sleep"), stake("Dreams", true)], null)).toEqual({
      title: "Delete 2 documents?",
      body: "Moving their last questions out of their frames leaves them with no sections, so they are deleted. Their own text is destroyed with them. There is no undo.",
      confirm: "Move and delete",
    });
  });

  it("names the target when every last question went into one frame", () => {
    expect(moveEmptiesDialog([stake("Sleep")], "Rest")).toEqual({
      title: 'Delete "Sleep"?',
      body: 'Moving its last question to "Rest" leaves it with no sections, so it is deleted. There is no undo.',
      confirm: "Move and delete",
    });
  });
});

describe("moveToasts", () => {
  it("keeps the join toast for a move that joined a document", () => {
    expect(moveToasts({ joins: [join("Rest")], leaves: [], emptied: [] })).toEqual(['Added to "Rest"']);
    expect(moveToasts({ joins: [join("Rest", true)], leaves: [leave("Sleep")], emptied: [stake("Sleep")] })).toEqual(['Moved to "Rest" — 1 emptied document deleted']);
  });

  it("says where a question was removed from, and how many emptied documents went (NEW-79)", () => {
    expect(moveToasts({ joins: [], leaves: [leave("Sleep")], emptied: [] })).toEqual(['Removed from "Sleep"']);
    expect(moveToasts({ joins: [], leaves: [leave("Sleep"), leave("Rest")], emptied: [] })).toEqual(["Removed from 2 documents"]);
    expect(moveToasts({ joins: [], leaves: [leave("Sleep")], emptied: [stake("Sleep")] })).toEqual(['Removed from "Sleep" — 1 emptied document deleted']);
    expect(moveToasts({ joins: [], leaves: [leave("Sleep"), leave("Rest")], emptied: [stake("Sleep"), stake("Rest")] })).toEqual([
      "Removed from 2 documents — 2 emptied documents deleted",
    ]);
  });

  it("says nothing for a move that changed no document", () => {
    expect(moveToasts({ joins: [], leaves: [], emptied: [] })).toEqual([]);
  });
});

describe("the archive's copy (NEW-81)", () => {
  it("labels the chip with how many questions it would file", () => {
    expect(archiveLabel(1)).toBe("Archive");
    expect(archiveLabel(3)).toBe("Archive 3");
  });

  it("counts what was filed, what came from other documents and what was emptied", () => {
    expect(archivedToast(1, 0, 0)).toBe("Archived 1 question");
    expect(archivedToast(3, 0, 1)).toBe("Archived 3 questions — 1 emptied document deleted");
    expect(archivedToast(3, 1, 0)).toBe("Archived 3 questions — 1 taken from another document");
    expect(archivedToast(3, 2, 2)).toBe("Archived 3 questions — 2 taken from other documents, 2 emptied documents deleted");
  });
});
