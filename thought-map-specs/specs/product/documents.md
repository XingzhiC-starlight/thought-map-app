# Documents: library, compile, membership, page structure

## Purpose

The library sidebar and rail, compiling selected questions into a new document, the membership and live-link rules, opening and closing a document, the page's chrome, outline rail, block rendering and typography rules. Editing keystrokes, menus and minting are in [documents-editing.md](documents-editing.md); the read-only map and add-to-document gestures in [split-view.md](split-view.md). IDs: `DOC-`.

## Worked example

Mei marquees four questions and presses `Compile 4 questions`. A document named "Why do we remember emotional events more vividly?" (the first question in reading order) prepends to the library, the library collapses to a rail of initials tiles, the document opens beside the read-only map, the map zooms to fit the four members, and a toast says `Compiled 4 questions — saved to the library`. The page shows four numbered headers, the first followed by the italic hint "Write the answer — or paste one back from your AI chat." She clicks the hint and writes. In the outline rail she drags section 04 above 02; the whole section moves and the ordinals renumber. She double-clicks a header, edits a word, and watches the node on the map change too.

## Behaviors

### Library sidebar and rail

DOC-001 — The library sidebar is expanded (230px) or collapsed to a rail (56px); the state is part of the canvas's view and persists with it. The expanded sidebar shows: the compass mark and the title "Thought Map" (both leave for the workspace page, [WS-004](workspace.md)) with a collapse chevron (tooltip `Collapse library`); a line with the current canvas's name (ellipsized) and the save-status word right-aligned ([ACCT-040](account-and-data.md)); the eyebrow `LIBRARY`; the document rows, or the empty state; and, at the foot, the presentation section ([PRES-020](presentation.md)).

DOC-002 — Rows list the canvas's documents most recent first (a new document prepends). A row shows the name ("Untitled" when empty) over the meta `N SECTIONS`, where N is the count of section markers (the string is `N SECTIONS` for every N; no singular form); no date. The open document's row renders as the active card. In a shared canvas, a row also carries the initials of the other people who have that document open ([COLLAB-045](collaboration.md)).

DOC-003 — Clicking a row opens the document ([DOC-030](documents.md)) unless that row is renaming. Each row has an always-visible `⋮` (tooltip `Document actions`) opening a 150px menu: `Rename` with the small hint "or double-click", and `Delete…` (destructive) which opens the document-delete dialog ([DEL-050](deletion.md)). Double-clicking the row starts a rename.

DOC-004 — Renaming: the name swaps for a bordered inline input holding the name; Enter or blur commits; the committed name is trimmed and an empty commit becomes "Untitled". Opening the menu or another row closes any open menu.

DOC-005 — Empty state (no documents): `No documents yet — select questions on the map and press Compile.`

DOC-006 — Opening a document collapses the library to the rail. The rail shows: the compass as the top tile (leaves for the workspace page), a divider, the expand chevron `⟩`, a divider, then one 32×32 tile per document carrying its initials — the uppercase first letters of the first two words of its name ("U" when the name is empty) — in library order, each with the document name as tooltip. The open document's tile is active. While the canvas has slides, a divider and the presentation tile follow ([PRES-021](presentation.md)).

DOC-007 — Clicking anywhere on the rail except the compass and the presentation tile ([PRES-021](presentation.md)) is **browse**: the library expands AND the open document closes ([DOC-031](documents.md)). Browse and read are mutually exclusive. Rail tooltip `Open the library (closes the document)`.

DOC-008 — The collapse chevron collapses the library with no document open; the rail then shows the compass, chevron and tiles, and a click expands it.

### Compile

DOC-010 — Compile (the toolbar chip, [SEL-035](canvas-selection.md)) takes the question nodes of the selection and creates a NEW document every time; shapes and arrows in the selection are ignored; existing documents are never merged into.

DOC-011 — Section order is spatial reading order: sort the questions by `round(y / 140)` (140px row bands) ascending, then by `x` ascending.

DOC-012 — The document gets one section marker per question in that order and no other blocks. Each section surfaces the question's existing canonical answer immediately — questions answered in other documents arrive with their answers; unanswered questions render as a bare header.

DOC-013 — The name is the first ordered question's trimmed text, truncated to its first 52 characters (trimmed) plus `…` when longer; an empty first question yields `Untitled document`. Any document can be renamed at any time.

DOC-014 — The document's `createdAt` is the compile time; it prepends to the library, opens in split layout with the map fitted to its members (DOC-030), and toasts `Compiled N questions — saved to the library` (`Compiled 1 question — …`).

### Membership and the live link

DOC-020 — A section header IS the node's text: editing the header edits the node, and editing the node (in-place on the canvas) updates every header for it, live, in every document. A section body IS the node's canonical answer, shared by every document the question is in. Only plain text crosses the link — styling, bold, position, fill and arrows never do.

DOC-021 — A document holds at most one section per question ([OM-021](object-model.md)). Adding a question that is already a member reveals its section (scroll + flash) instead of adding.

DOC-022 — Adding a question appends a new section marker at the document's end (or inserts it at the drop slot of [SPLIT-023](split-view.md)), reveals it (scroll + flash, 60ms after the change lands), and toasts `Added to "<name>"` where name is the document name passed through the 52-character truncation.

DOC-023 — Section numbering is uniform: every section carries its ordinal `01`, `02`, … in block order, and numbering closes gaps on add, remove and reorder.

DOC-024 — A document that loses its last section still exists, with `0 SECTIONS`; removing a section never deletes a document.

DOC-025 — Defensive guard: if an add-to-document ever targets a shape node, nothing is added and the toast `Shapes never compile — only question nodes become sections` shows.

### Opening and closing

DOC-030 — Opening a document (library row, compile, or launch and canvas-entry restore) sets the layout to the document's remembered layout when that is full-document, else split (a remembered full-map snaps back to split); collapses the library; clears the node and arrow selections, the tool (to Select), any in-place edit, menus and popovers; arms the member highlight ([SPLIT-030](split-view.md)). 140ms later the pane's scroll position is restored from the document's remembered scroll, and — only when the layout is split and the document has members on the map — the map is fitted to the member nodes' bounding box (90px padding, zoom capped at 115%). A canvas re-entry restore skips the fit ([WS-005](workspace.md)).

DOC-031 — Browse (closing) stores the current layout in the document's remembered state (a full-map layout is stored as split), closes the document, expands the library, cancels any section-chip drag, closes menus and the add popover, and freezes the member highlight ([SPLIT-034](split-view.md)).

DOC-032 — One document is open at a time; opening another replaces it. Deleting the open document closes it ([DEL-050](deletion.md)).

### Page chrome

DOC-040 — The title is a borderless, always-live input bound to the document's name; every keystroke renames live; an empty title is allowed (the library then shows "Untitled"). Beside it sits the save-status word in the `● SAVED` grammar ([ACCT-040](account-and-data.md)). Below: the meta line `N questions · compiled MMM D · autosaves` (`1 question` at one; MMM D is the compile date in the user's locale as short month and day, e.g. `Aug 18`). There is no save button anywhere. A viewer sees the title as text, not an input, and `○ VIEW ONLY` in place of the status word ([COLLAB-003](collaboration.md), [COLLAB-005](collaboration.md)).

DOC-041 — Everything on the page autosaves continuously ([ACCT-010](account-and-data.md)); closing the pane loses nothing.

### Outline rail

DOC-050 — The outline rail shows the eyebrow `OUTLINE` with a collapse chevron (tooltip `Collapse outline`), then one row per section: the two-digit ordinal and the question's text, italic muted `Untitled question` when empty. At an outline width of 230px or less, rows are single-line with ellipsis; above 230px they wrap in full.

DOC-051 — Clicking a row smooth-scrolls the page to that section (row top minus 10px). Double-clicking scrolls and focuses the header.

DOC-052 — Dragging a row reorders: dropping on another row moves the section's marker directly before that row's marker; dropping on the end zone (26px tall, below the last row) moves it to the end. The hovered target shows a 2px amber top border. The WHOLE section moves because the answer rides the marker; document-local blocks hold their positions. Dropping a row on itself changes nothing. Reordering is not undoable.

DOC-053 — Free blocks (paragraphs above the first section) appear above the section rows as non-draggable muted rows marked `¶`, labelled with the block's text or `Free block` when empty; clicking one scrolls to it. The outline never accepts add-drops from the map.

DOC-054 — Collapsed, the outline is a 26px vertical tab showing an outline glyph and the vertical text `OUTLINE · N` (N = member count); clicking it expands (tooltip `Open the outline — N sections`).

DOC-055 — A 7px drag rail right of the outline (tooltip `Drag to resize the outline`) resizes it: width = width at press + pointer travel, clamped to 120–320px; default 172px. The width is an account-wide preference. The collapsed state is remembered per document; a document with no stored choice is collapsed in split layout and expanded in full-document layout.

### The page: structure and typography

DOC-060 — The page renders, in order, the document's own blocks, with each section marker followed by the blocks of its question's canonical answer. Every row is capped at 570px: a 40px ordinal gutter, a 10px gap and a 520px text measure.

DOC-061 — A section header row shows its ordinal in the gutter; a free block shows `¶`; answer blocks and materialized local blocks show nothing. On row hover the gutter content yields to the hover controls ([EDIT-001](documents-editing.md)).

DOC-062 — Headers are auto-growing multi-line fields that wrap fully at the measure — no clamp, no ellipsis, no hidden text, ever. An empty header shows the italic muted placeholder `Untitled question` (presentation only, never saved, never compiled).

DOC-063 — Body blocks render in the thought face; free blocks (above the first header) render muted; answer blocks and document-local blocks below the first header render in normal ink, indistinguishable from each other on the page.

DOC-064 — Lists: depths 0–3, 22px indent per depth; markers right-aligned in a column before the text — bullets `•`, `◦`, `▪`, `–` by depth; numbered `1.`, `a.`, `i.` (lowercase roman), `1)` by depth. A numbered item's number counts the preceding contiguous items at the same depth and same list type within its owner's block list, stopping at a shallower item; a differing-type item at the same depth restarts numbering. Alphabetic markers continue `z` → `aa`. Markers renumber automatically on any change.

DOC-065 — Rhythm: 26px above every header row except the first rendered row of the page (0); 6px above every other row, regardless of header line count.

DOC-066 — A jumped-to or newly added section flashes soft yellow (`rgba(247, 215, 116, 0.45)` behind the header row), fading over 600ms and cleared after 1.5s.

DOC-067 — Placeholder discipline: ghost text exists in exactly one state — the document has no body content at all: no document-local paragraph or list anywhere AND every member question's canonical answer empty. Then, under the FIRST header only, the italic muted hint `Write the answer — or paste one back from your AI chat.` renders; clicking it seeds the first question's canonical answer with one empty paragraph and focuses it. Once any body content exists no placeholder appears anywhere; empty sections read as bare header plus whitespace; new empty lines never show hints.

DOC-068 — Clicking the page's whitespace (the scroll area itself, not a row): at or above the bottom of the last rendered row, focus the nearest row whose top is above the click; below the last row, focus the trailing block if it is an empty paragraph or list item, else create a new empty paragraph — as the first block of the last section's answer when the last rendered row is a header, appended to that answer when the last rendered row belongs to an answer, otherwise appended to the document's own blocks — and focus it. There is no trailing "add block" affordance.

DOC-069 — Hover controls appear in the gutter of the hovered row: `+` (tooltip `Insert block below`) and `⋮` (tooltip `Block actions`), see [EDIT-001](documents-editing.md).

DOC-070 — The page's scroll position is remembered per document 300ms after scrolling stops and restored on reopen.

## Edge cases

DOC-071 — A document whose first ordered question is empty is named `Untitled document` even if later questions have text.

DOC-072 — Compile with questions sharing a 140px band orders them left to right regardless of small y differences; two questions at the same rounded band and x keep their list order.

DOC-073 — A header row for a question whose text is being edited on the canvas in full-map layout updates on every keystroke.

DOC-074 — The initials tile for a one-word name shows one letter.

## Out of scope

Keystrokes, menus and minting ([documents-editing.md](documents-editing.md)); the read-only map and add gestures ([split-view.md](split-view.md)); exact styles ([components-document.md](../design/components-document.md)); deletion and removal ([deletion.md](deletion.md)).
