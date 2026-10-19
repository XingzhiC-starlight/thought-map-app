# Document editing: blocks, keyboard, menus, minting

## Purpose

How text is written on the page: the insert and action menus on each row, the exact keyboard behavior in headers and body blocks, markdown triggers, how a question created from inside a document is minted onto the map, selecting text and whole blocks across rows and acting on the selection, the selection bar, bold and highlight, copy, cut and paste on the page, and the page's own undo. IDs: `EDIT-`.

## Worked example

Under "Can a memory be edited after the fact?" Mei types "The reconsolidation literature says yes." and presses Enter: a new empty line opens below. She types `- Evidence` — the `- ` turns the line into a bullet. Enter, Tab: a nested bullet `◦`. Later, in the middle of the answer, she types `# What counts as an edit?`: that line becomes a new section header right after the current one, a yellow question "What counts as an edit?" appears on the map beside the document's other members with a teal flash, and everything she had written below that line now belongs to the new question. A badge `NEW QUESTION · ADDED TO THE MAP` sits under the header for a moment. She presses Backspace at the start of a non-empty paragraph: nothing happens — Backspace never merges paragraphs.

Later she pastes an answer copied from her AI chat: its `## Mechanisms` line arrives as a bold paragraph, its `- ` lines as bullets nested as they were, and `**reconsolidation**` as one bold word. She presses in the margin left of the bullets and drags down over four of them: the four rows tint pale blue and the selection bar appears above them. Tab nests all four one level. In the bar she picks `Turn into → Numbered list`, changes her mind and presses `⌘Z`: the four items are bullets again, still nested. She drags across two sentences and clicks the highlighter: they sit on a soft yellow.

## Behaviors

### Hover controls and the insert menu

EDIT-001 — Hovering a row shows two 16px controls in its gutter in place of the ordinal: `+` opens the insert-below menu; `⋮` opens the row's action menu. Clicking an open menu's control again closes it; opening one closes the other; an outside mousedown closes any open menu.

EDIT-002 — The insert menu (270px, [CDOC-040](../design/components-document.md)) offers, in order: **Question** (rendered as a 16px heading with the yellow badge `NEW QUESTION · ADDS TO MAP`), **Bullet list**, **Numbered list**, **Text** — each row rendered true to form — and the footer hint `Type #, -, 1. + space · Tab indents lists`.

EDIT-003 — Insert Text, Bullet list or Numbered list below a row routes by the row's owner: below an answer block → the new empty block is inserted right after it in that answer; below a header → the new block becomes the FIRST block of that header's answer; below a free block → inserted right after it among the document's free blocks; below a document-local block that follows a section (one saved before [NEW-59](../_extraction-notes.md)) → appended to the end of the preceding section's canonical answer, since no act creates such blocks any more ([OM-023](object-model.md)). The new block is focused. A new list item is depth 0.

EDIT-004 — Insert Question below a row mints a question ([EDIT-040](documents-editing.md)) with empty text and places its section: below an answer block → the answer is split after that block, the blocks after it move to the new question's answer, and the new marker goes directly after the current section's marker; below a header → the new question takes over that header's ENTIRE answer (a split at position 0) and its marker goes directly after; below a document-local block → the following contiguous run of document-local blocks (up to the next marker) becomes the new question's answer and the new marker replaces that run's position, directly after the clicked row. The new empty header is focused.

### The row action menu

EDIT-005 — The `⋮` menu (170px) on a section header holds `Remove from this document` (neutral ink) above `Delete question…` (destructive, past a hairline). Remove detaches the section from this document only ([DEL-020](deletion.md)); on the document's last section it asks first, since it deletes the document ([DEL-022](deletion.md)). Delete question opens the end-of-question dialog ([DEL-010](deletion.md)) for that question.

EDIT-006 — The `⋮` menu on a paragraph holds `Delete block`; on a list item `Delete item`. Picking it removes exactly that block from its owner (the answer or the document's own blocks) at once, with no confirmation, and toasts `Block deleted` / `Item deleted`. It is one step on the page's undo stack ([EDIT-080](documents-editing.md)).

### Typing

EDIT-007 — Typing in a header writes the node's text on every keystroke and the field auto-grows. Typing in a body block writes that block's text and auto-grows the field.

EDIT-008 — Markdown triggers fire when a PARAGRAPH's text comes to start with the prefix (checked on every input change; list items never convert further): `# ` → the paragraph becomes a section header, minting a question whose text is the rest of the line ([EDIT-040](documents-editing.md)); `- ` → a bullet item at depth 0 holding the rest; `1. ` → a numbered item at depth 0 holding the rest. The converted block keeps its id and focus.

EDIT-009 — `# ` on an answer block splits the canonical answer: the blocks before it stay with the current question, the converted block's text becomes the minted question's text, every block after it moves to the new question's canonical answer, and the new marker goes directly after the current section's marker in this document. The moved tail becomes the new question's answer, and the new question is a member of this document ([FRAME-001](document-frames.md)).

EDIT-010 — `# ` on a document-local paragraph converts it in place into the new question's marker, and the following contiguous run of document-local blocks (up to the next marker) becomes the new question's canonical answer.

EDIT-011 — After a `# ` mint the post-commit badge `NEW QUESTION · ADDED TO THE MAP` shows under the header for 2.6s; this path has no pre-commit moment. The insert-menu path shows the same badge after the mint.

### Keyboard in a header

EDIT-012 — Enter (with or without Shift) in a header with the caret at the very start (position 0, no selection) of a NON-EMPTY header opens an unfocused empty text line above the section: appended to the end of the previous section's canonical answer whenever a section precedes this one; on the first section, inserted into the document's own blocks directly before the marker as a free block. No act creates a document-local block below the first section ([OM-023](object-model.md)).

EDIT-013 — Enter anywhere else in a header (including on an empty header) inserts an empty paragraph as the FIRST block of this question's answer and focuses it with the caret at the start.

EDIT-014 — Backspace in a header with the caret at the very start: a no-op while any text remains; on an EMPTIED header it opens the end-of-question dialog for the question ([DEL-010](deletion.md)); cancelling the dialog keeps the empty header — an empty title is a legal transient state. No keystroke ever merges a question into another or silently destroys it.

EDIT-015 — Headers hold one string: there is no newline inside a header.

### Keyboard in body blocks

EDIT-016 — Enter on an EMPTY list item outdents it one level; at depth 0 it exits to a text block (the block keeps its id and focus).

EDIT-017 — Enter with the caret at the very start of a non-empty block inserts an empty block of the same kind (and, for a list item, the same list type and depth) above it; focus stays in the current block.

EDIT-018 — Enter with the caret elsewhere splits the block at the caret (a selection is deleted): the text before stays, the text after moves to a new block of the same kind, list type and depth, inserted below and focused at its start. At the end of the text the new block is empty.

EDIT-019 — Shift+Enter in a body block inserts a newline inside the block (native behavior; the block grows).

EDIT-020 — Tab / Shift+Tab in a list item indents / outdents one level within 0–3; at a bound it is a consumed no-op. Tab in a paragraph is not consumed (native focus movement). With a selection that spans rows, Tab and Shift+Tab act on every selected list item instead ([EDIT-055](documents-editing.md)).

EDIT-021 — Backspace with the caret at the very start of a list item converts it to a paragraph keeping its text, caret at the start.

EDIT-022 — Backspace at the start of an EMPTY paragraph removes it; focus moves to the previous block in render order unless that block is a header, in which case nothing is focused. In a canonical answer this may remove the last block (the question then reads unanswered). In the document's own blocks the last document-local paragraph or list item is never removed this way.

EDIT-023 — Backspace at the start of a NON-EMPTY paragraph is a no-op: no keystroke at a block's edge ever merges two blocks. The one way two blocks join is deleting a selection that spans them ([EDIT-057](documents-editing.md)).

EDIT-024 — Every other keystroke in a body block is native text editing within that block, except the mark keys ([EDIT-067](documents-editing.md)), `⌘A` ([EDIT-059](documents-editing.md)), the clipboard keys ([EDIT-070](documents-editing.md)) and the page's undo ([EDIT-080](documents-editing.md)).

### Focus

EDIT-025 — Whenever an edit creates or converts a block that should take focus, the caret lands at the requested position (the start for a split, the end when unspecified) once the block exists.

EDIT-026 — The page's empty-document hint, when clicked, seeds the first question's answer with one empty paragraph and focuses it ([DOC-067](documents.md)).

### Minting

EDIT-040 — Minting creates a full question node on the canvas: `type 'question'`, the given text (empty for the insert menu), the Question tool's working color and working setup (size from the setup), badge on, live-linked from birth, indistinguishable from a tool-created question — no provenance marker, ever. Minting never updates the working setups. The whole mint — the node's creation, its new section and any answer it takes over — is one step on the page's undo stack ([EDIT-081](documents-editing.md)) and never enters the canvas's ([CANVAS-039](canvas.md)).

EDIT-041 — Placement is a slot search around the bounding box of the open document's member nodes currently on the map, in this order: right column — `(box.right + 32, box.top + k × (H + 16))` for k = 0..8; bottom row — `(box.left + k × (W + 16), box.bottom + 32)`; left column — `(box.left − 32 − W, box.top + k × (H + 16))`; top row — `(box.left + k × (W + 16), box.top − 32 − H)`; W and H are the new node's size. The first slot whose rectangle stays at least 24px clear of every existing node wins; if none does, the node lands at `(box.right + 280, box.top)`. With no members on the map it lands centered in the viewport. Wherever it lands, the document's frame grows to hold it as part of the mint ([FRAME-014](document-frames.md)).

EDIT-042 — Arrival: the node flashes teal — a white and teal double outline — for 1.4s, fading over 1.2s; while the member highlight is standing, the member outline takes over as the flash ends, with no gap. 40ms after the mint, if the node lies outside the viewport's margins (30px left, right and bottom; 70px top) the view pans the minimal distance to bring it inside, animated over 180ms.

EDIT-043 — The minted question belongs to the open document immediately as its new section; the member highlight includes it after its flash. Compiling or minting never merges documents; only dropping one frame onto another does ([FRAME-040](document-frames.md)).

EDIT-044 — Minting behaves identically in split layout, where the minted node arrives on the map beside the page; the mint is the page's step, so `⌘Z` right after it undoes the mint ([KEY-014](keyboard.md)).

### Selecting across blocks

EDIT-050 — The page is one editing surface: a text selection made by dragging, ⇧-click or ⇧ with the arrow keys runs from row to row in render order — across paragraphs, list items, headers and section boundaries — as on any single page of text. Selected text shows on the pale blue of [GRAM-035](../design/grammar.md); list markers, ordinals, the `¶` mark and the gutter's controls are never selected.

EDIT-051 — A block selection selects whole rows instead of text. It starts three ways: a press in the page's margin — the gutter outside its hover controls, or the space left or right of the rows — dragged up or down selects every row the drag's vertical span touches, updating as the pointer moves and auto-scrolling within 40px of the scroll area's top or bottom edge as [DOC-078](documents.md) does; Esc with the caret or a text selection in a header or body block selects the rows it touches ([KEY-030](keyboard.md)); and a second `⌘A` selects every row of the page (EDIT-059). Selected rows wear the pale blue behind their content ([CDOC-073](../design/components-document.md)); no caret shows while a block selection stands. A press in the margin with no drag (under 5px of travel) selects nothing and keeps [DOC-068](documents.md)'s whitespace click.

EDIT-052 — With a block selection standing: ⇧-click on a row extends it from its first row to that row; ⇧↑ and ⇧↓ grow or shrink it by one row at its moving end; ↑ and ↓ alone reduce it to the single row above or below its moving end; Enter ends it and puts the caret at the end of its first row's text; a click in any row's text, or any press outside the page, ends it. Esc clears it ([KEY-010](keyboard.md)). Typing a character while it stands does nothing.

EDIT-053 — Headers can be selected, as text and as rows, so they copy with the blocks around them, but no act on a selection ever changes a header's text, removes a section or touches a question's membership: wherever this file says an act applies to a selection, it applies to the body blocks in it and the headers stay as they are. Free blocks, answer blocks and document-local blocks select alike.

EDIT-054 — A selection is never stored and never seen by anyone else; other people see only the caret bar on the row where its moving end is ([COLLAB-045](collaboration.md)).

### Acting on a selection

EDIT-055 — Tab and ⇧Tab with a block selection, or a text selection that spans rows, indent or outdent every selected list item one level, each clamped to 0–3 on its own; paragraphs and headers in the selection are untouched and the selection stands. When no selected item can move, the key is a consumed no-op.

EDIT-056 — Backspace or Delete with a block selection removes every selected body block from its owner at once — answers and the document's own blocks alike — and leaves the headers ([EDIT-053](documents-editing.md)). The caret then goes to the end of the row above the first removed block, unless that row is a header or there is none, in which case nothing is focused. No toast. A selection of headers only makes the key a consumed no-op.

EDIT-057 — Deleting a text selection that spans rows — by Backspace, Delete, typing a character over it, cut, or a paste over it — removes the selected text of its body blocks: body blocks wholly inside the selection go; the first body row keeps its text before the selection and the last body row its text after it; header text is never removed (EDIT-053). When the first and last rows are both body blocks with the same owner and no header between them, they then join: the first block survives with its id, kind, list type and depth, the last block's remaining text and marks are appended to it, and the last block is removed; the caret sits at the join, where the typed character or pasted content goes. Otherwise nothing joins and the caret sits at the end of the first body row's remaining text, or nothing is focused when no body row remains. Two questions' answers never join. A selection inside one row is ordinary text editing.

EDIT-058 — Turn into ([EDIT-063](documents-editing.md)) converts every selected body block: `Text` → a paragraph; `Bullet list` or `Numbered list` → a list item of that type, keeping a list item's depth and giving a paragraph depth 0. Each block keeps its id, text and marks. Turn into never offers Question: a question is made only by `# ` or the insert menu, one at a time.

EDIT-059 — `⌘A` with the caret in a header or body block first selects that row's whole text; pressed again it makes a block selection of every row of the page. In the title field `⌘A` is native.

EDIT-060 — Every act on a selection is one act ([ACCT-011](account-and-data.md)) and one step on the page's undo stack ([EDIT-080](documents-editing.md)).

### The selection bar

EDIT-061 — Whenever a non-empty selection on the page includes at least one body block — a text selection once the pointer is released or the keyboard stops extending it, or any block selection — the selection bar shows above it ([CDOC-074](../design/components-document.md)): the Turn into chip, a divider, then Bold and Highlight. It never shows while the drag that makes the selection is still running, for a selection of header text only, in the title field, or for a viewer.

EDIT-062 — Position: centered on the selection's first line (for a block selection, on the text column of its first row), its bottom 8px above that line's top; when that would bring it within 8px of the scroll area's top it sits 8px below the selection's last line instead. It moves with the page as it scrolls and hides while its selection is out of view. It closes when the selection collapses or ends and when typing starts; Esc closes its menu first ([KEY-010](keyboard.md)).

EDIT-063 — The Turn into chip is labeled with the selected body blocks' form — `Text ▾`, `Bullet list ▾`, `Numbered list ▾` — or `Turn into ▾` when they differ. It opens a menu under it with `Text`, `Bullet list` and `Numbered list`, each rendered true to form as in the insert menu, the current form checked (none when they differ). Picking an entry applies EDIT-058; the selection and the bar stay.

EDIT-064 — Bold and Highlight show as on when every selected body character already carries that mark; clicking one applies EDIT-067 and keeps the selection and the bar.

### Bold and highlight

EDIT-065 — Body text — paragraphs and list items, in answers and document-local blocks alike — can carry two marks on any run of characters: bold and highlight ([OM-044](object-model.md)). Headers and the title never carry marks: a header is the question's text, and only plain text crosses the live link ([DOC-020](documents.md)). Marks inside an answer belong to the answer and travel with it when its question moves to another document ([DOC-020](documents.md)).

EDIT-066 — Bold renders the run in the thought face's bold weight; highlight lays the highlighter yellow behind the run's characters ([CDOC-075](../design/components-document.md)). One run may carry both. While highlighted text is selected, the selection's pale blue shows over the yellow.

EDIT-067 — `⌘B` toggles bold and `⇧⌘H` toggles highlight on the selection, and the selection bar's buttons do the same: when every selected body character already carries the mark it is removed from all of them, otherwise it is added to all of them; header text in the selection is skipped. With the caret collapsed in a body block, the key arms the mark — or, inside a marked run, disarms it — for the characters typed next at the caret; moving the caret ends the arming.

EDIT-068 — A typed character takes the marks of the character before it in the block (none at a block's start) unless a mark is armed or disarmed (EDIT-067). Enter's split carries each half's marks with its text; list conversions, Turn into and Backspace keep marks; a paragraph converted to a section header by `# ` drops its marks, since a header holds plain text.

EDIT-069 — Typed bold: in a paragraph or list item, typing `**` right after a run that begins with `**` removes both pairs of asterisks and bolds the run between them, provided the run holds at least one character and neither begins nor ends with a space. Highlight has no typed trigger.

### Copy, cut and paste on the page

EDIT-070 — `⌘C` with a selection on the page — a text selection across rows or a block selection — writes three flavors: the page's own payload (the rows with their kinds, list types, depths, text and marks, headers as plain text); `text/html` (paragraphs, nested `ul`/`ol` lists, `strong` for bold, `mark` for highlight, headers as `h1`); and `text/plain` as markdown — `- ` before bullets, `1. `-style numbers before numbered items (letters and roman numerals written as their numbers), two spaces of indent per depth, `**…**` around bold runs, highlight dropped, headers as `# ` lines, one row per line. A selection inside one row copies its text the same way. `⌘X` copies the same way, then deletes the selection by [EDIT-056](documents-editing.md) or [EDIT-057](documents-editing.md); headers copy but never cut (EDIT-053).

EDIT-071 — `⌘V` with the caret or a selection on the page pastes into the page; a selection is deleted first (EDIT-056, EDIT-057) and the paste lands at the caret that leaves, or — for a block selection — in the first removed block's place, with its owner. The canvas never takes a paste meant for the page ([CLIP-007](canvas-clipboard.md)). Flavors are tried in order, the first that yields content winning: the page's own payload; `text/html` read as EDIT-073; `text/plain` read as EDIT-072. A canvas copy of nodes ([CLIP-003](canvas-clipboard.md)) pastes as its plain-text lines.

EDIT-072 — Plain text is read line by line, and empty lines are dropped. A line that, after its indent, starts with `- `, `* ` or `+ ` becomes a bullet item; with digits or a single letter followed by `. ` or `) ` a numbered item; a list line's depth is its indent at two spaces or one tab per level, capped at 3. A line starting with one to six `#` and a space becomes a bold paragraph of the rest of the line ([EDIT-074](documents-editing.md)); `> ` at a line's start is dropped; a line of three or more `-`, `*` or `_` alone is dropped. Every other line is a paragraph. Within a line, `**…**` and `__…__` runs become bold with their markers removed; no other markdown is read, and backticks and the rest stay as typed.

EDIT-073 — HTML is read by its structure: each block element becomes a paragraph; `li` inside `ul` or `ol` becomes a bullet or numbered item at the depth of its nesting, capped at 3; `h1`–`h6` become bold paragraphs; a table becomes one paragraph per row with its cells joined by spaces; `strong`, `b` and text in a font weight of 600 or more become bold; `mark` becomes highlight. Every other style, color, link and image is dropped and the text kept.

EDIT-074 — Placement: a single pasted line that is not a list item or heading inserts its text, with its marks, at the caret. Several rows: the first row's text joins the current block at the caret; the rows after it become new blocks inserted after the current block, with the same owner (an answer or the document's own blocks); the text that followed the caret moves to the end of the last pasted row, and the caret lands just before it. The current block keeps its own kind, except that an empty paragraph takes the first pasted row's kind and depth. When the current block is a list item, pasted list items' depths are offset by its depth, capped at 3. With the caret in a header the paste is plain text, every line break turned into a space (a header holds one string, [EDIT-015](documents-editing.md)). A paste never mints a question, never adds a section and never carries a section marker: headers in the page's own payload, like `#` lines, arrive as bold paragraphs.

EDIT-075 — A paste and a cut are each one act and one undo step (EDIT-060). A viewer can select text and copy it, but cannot cut, paste, mark, turn into or undo; for a viewer the selection bar never shows.

### Undo on the page

EDIT-080 — Each document has its own undo stack for everything you do on its page: typing in headers, body blocks and the title; Enter and Backspace splits, removals and joins; markdown conversions; list type and depth; Turn into; bold and highlight; insert-menu inserts; `⋮` deletions; cuts, pastes and selection deletes; section reorders in the outline ([DOC-052](documents.md)); adding sections by the floating toolbar's document chip or the section-chip drag ([SPLIT-016](split-view.md), [SPLIT-023](split-view.md)); Remove from this document ([DEL-020](deletion.md)), except on the last section, which deletes the document ([DEL-022](deletion.md)); and minting (EDIT-040). `⌘Z` undoes and `⇧⌘Z` redoes, routed by [KEY-014](keyboard.md). Each stack holds 80 steps; a new step clears its redo.

EDIT-081 — Each act above is one step. Typing coalesces: a run of typed characters and character deletions in one field is one step, ended by a pause of 1s, a caret move by click or arrow key, leaving the field, or any other act. A mint is one step covering the node's creation, the new section and any answer it takes over ([EDIT-004](documents-editing.md), [EDIT-009](documents-editing.md), [EDIT-010](documents-editing.md)); undoing it removes the section, returns the answer blocks it took to where they were, and deletes the node.

EDIT-082 — Undo writes back what the step changed — header text, block text and marks, block form, block place, section markers, the document's name, a minted node — by the canvas's rules ([CANVAS-040](canvas.md)): per field group it writes back only groups that still hold the version the step saved, skipping any that someone else, or your own other tab, has saved since, so their newer change stands; undoing a creation removes the block, marker or node only while no one has changed it since; undoing a deletion restores the item; a step with nothing left to apply is dropped and the next one undone in the same press. Restoring a section is skipped when the question is a member of the document again by then ([OM-021](object-model.md)). A step that would remove the document's last section is dropped too, so undo never empties a document ([DEL-023](deletion.md)). Redo is the same in reverse.

EDIT-083 — After an undo or redo the caret or selection returns to where it was just before the step (undo) or just after it (redo), and the page scrolls the least distance that shows it; a step that touched only the outline leaves focus where it is. Undoing an answer edit changes the question's one canonical answer, which travels with it to any document it moves to; undoing a header edit changes the node's text on the map.

EDIT-084 — The page stacks are yours alone and live in memory: a document's stack survives closing and reopening it during your visit to the canvas and resets on canvas switch and reload, like the canvas's ([CANVAS-041](canvas.md)). Other people's changes never enter or clear them ([COLLAB-052](collaboration.md)).

EDIT-085 — On no page stack: compiling, deleting a document (removing its last section included, [DEL-022](deletion.md)), the library's order and renames made in the library or on the frame's tab — each one committed act, unlike the page title's live typing, which is on the stack (EDIT-080) — the end-of-question dialog and everything it decides ([DEL-010](deletion.md)), layout, scroll, the outline's width and collapse, the Full width switch, and slides.

## Edge cases

EDIT-045 — `# ` typed into an empty paragraph mints a question with empty text; the header shows the `Untitled question` placeholder and is focused.

EDIT-046 — Enter at the start of an empty header behaves as "elsewhere" (EDIT-013): the header has no text, so a line opens below it.

EDIT-047 — Deleting the only block of an answer through `⋮ → Delete block` leaves the question unanswered; the placeholder may reappear when the document has no other body content.

EDIT-048 — Mid-answer minting below a block whose following blocks are empty still moves them (an empty tail is a valid answer of the new question).

EDIT-089 — Rows of your block selection that another person deletes leave it silently; a block selection left with no rows ends. A remote change to a selected row's text or form keeps the row selected ([COLLAB-051](collaboration.md)).

EDIT-090 — Deleting a selection that removes every block of an answer leaves the question unanswered, as [EDIT-047](documents-editing.md) does; the empty-document hint returns only under [DOC-067](documents.md)'s rule.

EDIT-091 — Undo after an end-of-question act: the act is on no page stack (EDIT-085); earlier steps whose blocks or markers it destroyed find nothing to restore and are dropped by EDIT-082.

EDIT-092 — `****` with nothing between is not a bold trigger, and a pasted `**` with no closing pair stays as typed.

## Out of scope

Styles of menus, badges, the selection bar and selected rows ([components-document.md](../design/components-document.md)); the end-of-question dialog ([deletion.md](deletion.md)); dragging blocks to reorder them (sections reorder in the outline, [DOC-052](documents.md)); italic, underline, strikethrough, links, inline code, text colors and any highlighter color but the one; block kinds beyond the paragraph and the two lists.
