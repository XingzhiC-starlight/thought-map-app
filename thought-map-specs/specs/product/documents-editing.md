# Document editing: blocks, keyboard, menus, minting

## Purpose

How text is written on the page: the insert and action menus on each row, the exact keyboard behavior in headers and body blocks, markdown triggers, and how a question created from inside a document is minted onto the map. IDs: `EDIT-`.

## Worked example

Under "Can a memory be edited after the fact?" Mei types "The reconsolidation literature says yes." and presses Enter: a new empty line opens below. She types `- Evidence` — the `- ` turns the line into a bullet. Enter, Tab: a nested bullet `◦`. Later, in the middle of the answer, she types `# What counts as an edit?`: that line becomes a new section header right after the current one, a yellow question "What counts as an edit?" appears on the map beside the document's other members with a teal flash, and everything she had written below that line now belongs to the new question. A badge `NEW QUESTION · ADDED TO THE MAP` sits under the header for a moment. She presses Backspace at the start of a non-empty paragraph: nothing happens — paragraphs never merge.

## Behaviors

### Hover controls and the insert menu

EDIT-001 — Hovering a row shows two 16px controls in its gutter in place of the ordinal: `+` opens the insert-below menu; `⋮` opens the row's action menu. Clicking an open menu's control again closes it; opening one closes the other; an outside mousedown closes any open menu.

EDIT-002 — The insert menu (270px, [CDOC-040](../design/components-document.md)) offers, in order: **Question** (rendered as a 16px heading with the yellow badge `NEW QUESTION · ADDS TO MAP`), **Bullet list**, **Numbered list**, **Text** — each row rendered true to form — and the footer hint `Type #, -, 1. + space · Tab indents lists`.

EDIT-003 — Insert Text, Bullet list or Numbered list below a row routes by the row's owner: below an answer block → the new empty block is inserted right after it in that answer; below a header → the new block becomes the FIRST block of that header's answer; below a document-local block → inserted right after it in the document's own blocks. The new block is focused. A new list item is depth 0.

EDIT-004 — Insert Question below a row mints a question ([EDIT-040](documents-editing.md)) with empty text and places its section: below an answer block → the answer is split after that block, the blocks after it move to the new question's answer, and the new marker goes directly after the current section's marker; below a header → the new question takes over that header's ENTIRE answer (a split at position 0) and its marker goes directly after; below a document-local block → the following contiguous run of document-local blocks (up to the next marker) becomes the new question's answer and the new marker replaces that run's position, directly after the clicked row. The new empty header is focused.

### The row action menu

EDIT-005 — The `⋮` menu (170px) on a section header holds `Remove from this document` (neutral ink) above `Delete question…` (destructive, past a hairline). Remove detaches the section from this document only ([DEL-020](deletion.md)); Delete question opens the end-of-question dialog ([DEL-010](deletion.md)) for that question.

EDIT-006 — The `⋮` menu on a paragraph holds `Delete block`; on a list item `Delete item`. Picking it removes exactly that block from its owner (the answer or the document's own blocks) at once, with no confirmation, and toasts `Block deleted` / `Item deleted`. Not undoable.

### Typing

EDIT-007 — Typing in a header writes the node's text on every keystroke and the field auto-grows. Typing in a body block writes that block's text and auto-grows the field.

EDIT-008 — Markdown triggers fire when a PARAGRAPH's text comes to start with the prefix (checked on every input change; list items never convert further): `# ` → the paragraph becomes a section header, minting a question whose text is the rest of the line ([EDIT-040](documents-editing.md)); `- ` → a bullet item at depth 0 holding the rest; `1. ` → a numbered item at depth 0 holding the rest. The converted block keeps its id and focus.

EDIT-009 — `# ` on an answer block splits the canonical answer: the blocks before it stay with the current question, the converted block's text becomes the minted question's text, every block after it moves to the new question's canonical answer, and the new marker goes directly after the current section's marker in this document. Because answers are canonical the split is global: the moved tail leaves the old question's sections in every document, while the new question is a member only here.

EDIT-010 — `# ` on a document-local paragraph converts it in place into the new question's marker, and the following contiguous run of document-local blocks (up to the next marker) becomes the new question's canonical answer.

EDIT-011 — After a `# ` mint the post-commit badge `NEW QUESTION · ADDED TO THE MAP` shows under the header for 2.6s; this path has no pre-commit moment. The insert-menu path shows the same badge after the mint.

### Keyboard in a header

EDIT-012 — Enter (with or without Shift) in a header with the caret at the very start (position 0, no selection) of a NON-EMPTY header opens an unfocused empty text line above the section: appended to the previous section's answer when the block directly above the marker is another marker; otherwise inserted into the document's own blocks directly before the marker (a free block above the first section, or a document-local block between sections).

EDIT-013 — Enter anywhere else in a header (including on an empty header) inserts an empty paragraph as the FIRST block of this question's answer and focuses it with the caret at the start.

EDIT-014 — Backspace in a header with the caret at the very start: a no-op while any text remains; on an EMPTIED header it opens the end-of-question dialog for the question ([DEL-010](deletion.md)); cancelling the dialog keeps the empty header — an empty title is a legal transient state. No keystroke ever merges a question into another or silently destroys it.

EDIT-015 — Headers hold one string: there is no newline inside a header.

### Keyboard in body blocks

EDIT-016 — Enter on an EMPTY list item outdents it one level; at depth 0 it exits to a text block (the block keeps its id and focus).

EDIT-017 — Enter with the caret at the very start of a non-empty block inserts an empty block of the same kind (and, for a list item, the same list type and depth) above it; focus stays in the current block.

EDIT-018 — Enter with the caret elsewhere splits the block at the caret (a selection is deleted): the text before stays, the text after moves to a new block of the same kind, list type and depth, inserted below and focused at its start. At the end of the text the new block is empty.

EDIT-019 — Shift+Enter in a body block inserts a newline inside the block (native behavior; the block grows).

EDIT-020 — Tab / Shift+Tab in a list item indents / outdents one level within 0–3; at a bound it is a consumed no-op. Tab in a paragraph is not consumed (native focus movement).

EDIT-021 — Backspace with the caret at the very start of a list item converts it to a paragraph keeping its text, caret at the start.

EDIT-022 — Backspace at the start of an EMPTY paragraph removes it; focus moves to the previous block in render order unless that block is a header, in which case nothing is focused. In a canonical answer this may remove the last block (the question then reads unanswered). In the document's own blocks the last document-local paragraph or list item is never removed this way.

EDIT-023 — Backspace at the start of a NON-EMPTY paragraph is a no-op: paragraphs never merge.

EDIT-024 — Every other keystroke in a body block is native text editing within that block.

### Focus

EDIT-025 — Whenever an edit creates or converts a block that should take focus, the caret lands at the requested position (the start for a split, the end when unspecified) once the block exists.

EDIT-026 — The page's empty-document hint, when clicked, seeds the first question's answer with one empty paragraph and focuses it ([DOC-067](documents.md)).

### Minting

EDIT-040 — Minting creates a full question node on the canvas: `type 'question'`, the given text (empty for the insert menu), the Question tool's working color and working setup (size from the setup), badge on, live-linked from birth, indistinguishable from a tool-created question — no provenance marker, ever. Minting never updates the working setups. The node's creation is one undo step; the membership and answer changes that accompany it are document edits and are not undoable.

EDIT-041 — Placement is a slot search around the bounding box of the open document's member nodes currently on the map, in this order: right column — `(box.right + 32, box.top + k × (H + 16))` for k = 0..8; bottom row — `(box.left + k × (W + 16), box.bottom + 32)`; left column — `(box.left − 32 − W, box.top + k × (H + 16))`; top row — `(box.left + k × (W + 16), box.top − 32 − H)`; W and H are the new node's size. The first slot whose rectangle stays at least 24px clear of every existing node wins; if none does, the node lands at `(box.right + 280, box.top)`. With no members on the map it lands centered in the viewport.

EDIT-042 — Arrival: the node flashes teal — a white and teal double outline — for 1.4s, fading over 1.2s; while the member highlight is standing, the member outline takes over as the flash ends, with no gap. 40ms after the mint, if the node lies outside the viewport's margins (30px left, right and bottom; 70px top) the view pans the minimal distance to bring it inside, animated over 180ms.

EDIT-043 — The minted question belongs to the open document immediately as its new section; the member highlight includes it after its flash. Compiling or minting never merges documents.

EDIT-044 — Minting while the map is read-only (split layout) is allowed and behaves identically; the canvas remains read-only.

## Edge cases

EDIT-045 — `# ` typed into an empty paragraph mints a question with empty text; the header shows the `Untitled question` placeholder and is focused.

EDIT-046 — Enter at the start of an empty header behaves as "elsewhere" (EDIT-013): the header has no text, so a line opens below it.

EDIT-047 — Deleting the only block of an answer through `⋮ → Delete block` leaves the question unanswered; the placeholder may reappear when the document has no other body content.

EDIT-048 — Mid-answer minting below a block whose following blocks are empty still moves them (an empty tail is a valid answer of the new question).

## Out of scope

Styles of menus and badges ([components-document.md](../design/components-document.md)); the end-of-question dialog ([deletion.md](deletion.md)).
