# Documents: library, compile, membership, page structure

## Purpose

The library sidebar and rail, library order and reorder, compiling selected questions into a new document and its frame, the membership and live-link rules, opening and closing a document, the page's chrome, outline rail, block rendering and typography rules, and the page's width and the room below its last row. Editing keystrokes, menus and minting are in [documents-editing.md](documents-editing.md); the map beside the document and add-to-document in [split-view.md](split-view.md). IDs: `DOC-`.

## Worked example

Mei marquees four questions and presses `Compile 4 questions`. A document named "Why do we remember emotional events more vividly?" (the first question in reading order) prepends to the library, a frame bearing that name wraps the four questions on the map, the library collapses to a rail of initials tiles, the document opens beside the map, the map zooms to fit the four members, and a toast says `Compiled 4 questions — saved to the library`. The page shows four numbered headers, the first followed by the italic hint "Write the answer — or paste one back from your AI chat." She clicks the hint and writes. In the outline rail she drags section 04 above 02; the whole section moves and the ordinals renumber. She double-clicks a header, edits a word, and watches the node on the map change too. She presses `[` for the full document: the library opens beside the page with this document's row highlighted, and she drags it to the top of the list. She double-clicks another row to rename it: the name stays where it was, all of it selected in pale blue; she presses → and the caret jumps after the last letter, and she types on from there. Back on the page she switches Full width on and the text stretches across the pane; writing the last answer, she never types against the pane's bottom edge — the page keeps half a pane of room below her last line and scrolls to keep the caret clear of the edge.

## Behaviors

### Library sidebar and rail

DOC-001 — The library sidebar is expanded (230px) or collapsed to a rail (56px); which one shows is decided by DOC-009. The expanded sidebar shows: the compass mark and the title "Thought Map" (both leave for the workspace page, [WS-004](workspace.md)) with a collapse chevron (tooltip `Collapse library`); a line with the current canvas's name (ellipsized) and the save-status word right-aligned ([ACCT-040](account-and-data.md)); the eyebrow `LIBRARY`; the document rows, or the empty state; and, at the foot, the presentation section ([PRES-020](presentation.md)).

DOC-002 — Rows list the canvas's documents in library order: one order for everyone in the canvas, carried by each document's position key ([OM-041](object-model.md)). A new document takes the first slot (DOC-014); dragging a row moves it (DOC-075). A row shows the name ("Untitled" when empty) over the meta `N SECTIONS`, where N is the count of section markers (the string is `N SECTIONS` for every N; no singular form); no date. The open document's row renders as the active card. In a shared canvas, a row also carries the initials of the other people who have that document open ([COLLAB-045](collaboration.md)).

DOC-003 — Clicking a row opens the document ([DOC-030](documents.md)) unless that row is renaming; clicking the open document's row changes nothing. With a document open in full-document layout, clicking another row switches to that document and stays in full-document layout (DOC-030). Each row has an always-visible `⋮` (tooltip `Document actions`) opening a 150px menu: `Rename` with the small hint "or double-click", and `Delete…` (destructive) which opens the document-delete dialog ([DEL-050](deletion.md)). Double-clicking the row starts a rename.

DOC-004 — Renaming edits the name in place. The name keeps its face, size, ink, wrapping and position in the row, with no box, border, fill or focus ring ([CDOC-007](../design/components-document.md)); the signs of editing are the selection and the caret. The rename starts with the whole name selected, whether from the menu or by double-click (the double-click selects the whole name, not the word under the pointer), so typing replaces it. The caret never moves to the end by itself: pressing → collapses the selection and puts the caret after the last character, ← puts it before the first, and from then on the caret moves and text is selected as in any field ([GRAM-006](../design/grammar.md)). While the name is empty only the blinking caret shows. Enter (which never inserts a line break) or blur commits; Esc cancels, restoring the name as it was — the same three ways end a rename on the Canvases page ([WS-021](workspace.md)). The committed name is trimmed and an empty commit becomes "Untitled". Opening the menu or another row closes any open menu.

DOC-005 — Empty state (no documents): `No documents yet — select questions on the map and press Compile.`

DOC-006 — Collapsed (DOC-009), the library is a rail showing: the compass as the top tile (leaves for the workspace page), a divider, the expand chevron `⟩`, a divider, then one 32×32 tile per document carrying its initials — the uppercase first letters of the first two words of its name ("U" when the name is empty) — in library order, each with the document name as tooltip. The open document's tile is active. While the canvas has slides, a divider and the presentation tile follow ([PRES-021](presentation.md)).

DOC-007 — With a document open, clicking anywhere on the rail except the compass, the presentation tile ([PRES-021](presentation.md)) and, in full-document layout, the expand chevron is **browse**: the library expands AND the open document closes ([DOC-031](documents.md)). The rail's ground and, outside full-document layout, its expand chevron carry the tooltip `Open the library (closes the document)`; document tiles keep the document name as their tooltip (DOC-006). In full-document layout the expand chevron instead expands the library beside the document, which stays open (tooltip `Show the library beside the document`).

DOC-008 — The collapse chevron collapses the library to the rail. With no document open, the rail then shows the compass, chevron and tiles, and a click anywhere on it but the compass and the presentation tile expands it. In full-document layout the document stays open and the rail behaves as DOC-007.

DOC-009 — Which library shows: with no document open, the expanded library or the rail, as the user last left it; with a document open in split or full-map layout, always the rail; with a document open in full-document layout, the expanded library beside the page, with the open document's row as the active card, unless the user collapsed it there with the chevron. The two choices — collapsed with no document open, collapsed in full-document layout (default: not collapsed) — are part of the person's view of the canvas and persist with it ([OM-027](object-model.md)).

### Library reorder

DOC-075 — Owners and editors reorder documents by dragging rows in the expanded library, with or without a document open; the rail's tiles follow the same order and never drag; a viewer's rows never lift ([COLLAB-003](collaboration.md)). A left press on a row — not on its `⋮`, and not inside a name being renamed — arms a drag. Below 5px of Euclidean travel nothing is shown and release is a click (DOC-003); a double-click still renames.

DOC-076 — Crossing 5px lifts the drag: any open row menu closes and a chip appears offset +14px/+12px from the cursor ([CDOC-013](../design/components-document.md)), showing the document's name (2-line clamp; "Untitled" when empty) over its `N SECTIONS` meta in amber. The row itself stays in place, unchanged. The chip follows the cursor until release, over the document page and the map as well.

DOC-077 — Targeting applies while the pointer is within the row list's rect expanded 12px left and right, 12px above and 48px below. The candidates are the rows in library order with the dragged row removed; the insertion index is the first row whose vertical midline is below the pointer, else after the last row. A 2px amber line marks the slot in the gap above the row it precedes, or below the last row ([CDOC-014](../design/components-document.md)). Outside that area there is no target and no line.

DOC-078 — While the pointer is within 40px of the row list's top or bottom edge and the list can scroll that way, the list auto-scrolls, its speed ramping linearly from 0 at the 40px line to 10px per frame at the edge; the target recomputes every frame.

DOC-079 — Release at a slot moves the document there: it gets a position key between its new neighbors' keys ([OM-041](object-model.md)), saved as the document's place in the library ([ACCT-012](account-and-data.md)); no other document's key changes, and everyone in the canvas sees the new order live ([COLLAB-050](collaboration.md)). The rail's tiles follow at once. No toast. Release at the document's own slot changes nothing. Reordering is not undoable.

DOC-080 — Release with no target cancels: the chip slides back to the row's top-left (minus its +14/+12 offset) while fading and is removed ([MOTION-008](../design/motion-and-copy.md)); nothing changes. Esc does nothing to the drag; it ends only on release ([KEY-026](keyboard.md)).

### Compile

DOC-010 — Compile (the toolbar chip, [SEL-035](canvas-selection.md)) takes the question nodes of the selection and creates a NEW document every time; shapes and arrows in the selection are ignored; existing documents are never merged into. Selected questions that belong to other documents leave them for the new one, each with its answer ([FRAME-002](document-frames.md)); when that would leave a document with no sections, Compile asks first ([DEL-029](deletion.md)), and Cancel compiles nothing.

DOC-011 — Section order is spatial reading order: sort the questions by `round(y / 140)` (140px row bands) ascending, then by `x` ascending.

DOC-012 — The document gets one section marker per question in that order and no other blocks. Each section surfaces the question's existing canonical answer immediately — answered questions, those taken from other documents included, arrive with their answers; unanswered questions render as a bare header.

DOC-013 — The name is the first ordered question's trimmed text, truncated to its first 52 characters (trimmed) plus `…` when longer; an empty first question yields `Untitled document`. Any document can be renamed at any time.

DOC-014 — The document's `createdAt` is the compile time; its frame wraps its member nodes with 24 canvas units of padding ([FRAME-011](document-frames.md)); it takes the library's first slot (a position key before the first document's), opens in split layout with the map fitted to its frame (DOC-030), and toasts `Compiled N questions — saved to the library` (`Compiled 1 question — …`), or, when M of them came from other documents, `Compiled N questions — M taken from other documents` (`1 taken from another document`), with `, 1 emptied document deleted` / `, E emptied documents deleted` appended when documents were deleted. Compile is on no undo stack.

### Membership and the live link

DOC-020 — A section header IS the node's text: editing the header edits the node, and editing the node (in-place on the canvas) updates its header, live. A section body IS the node's canonical answer, rendered in the one document the question belongs to ([FRAME-001](document-frames.md)). Only plain text crosses the link — the node's styling (its bold included), position, fill and arrows never reach a header, and a header never carries the bold and highlight marks of body text ([EDIT-065](documents-editing.md)). Marks inside a canonical answer are part of the answer and travel with it when the question moves to another document.

DOC-021 — A question has at most one section in its canvas ([OM-021](object-model.md)). Adding a question that is already a member reveals its section (scroll + flash) instead of adding; adding one that belongs to another document moves its section here ([FRAME-002](document-frames.md)).

DOC-022 — Adding a question appends a new section marker at the document's end (or inserts it at the drop slot of [SPLIT-023](split-view.md)), grows the document's frame to reach the question where it stands ([FRAME-014](document-frames.md)), reveals it (scroll + flash, 60ms after the change lands), and toasts `Added to "<name>"` where name is the document name passed through the 52-character truncation — `Moved to "<name>"` when the question came from another document, followed by ` — 1 emptied document deleted` / ` — E emptied documents deleted` when the move deleted documents ([DEL-029](deletion.md), [FRAME-033](document-frames.md)).

DOC-023 — Section numbering is uniform: every section carries its ordinal `01`, `02`, … in block order, and numbering closes gaps on add, remove and reorder.

DOC-024 — A document never has zero sections. The act that removes its last section deletes the document with it — deleting or converting its last questions on the map, or removing its last section on the page, which asks first ([DEL-025](deletion.md), [DEL-022](deletion.md)). Removing any other section never deletes a document.

DOC-025 — Defensive guard: if an add-to-document ever targets a shape node, nothing is added and the toast `Shapes never compile — only question nodes become sections` shows.

### Opening and closing

DOC-030 — Opening a document (library row, compile, or launch and canvas-entry restore) sets the layout to the document's remembered layout when that is full-document, else split (a remembered full-map snaps back to split) — except that a document opened from the library while another is open in full-document layout opens in full-document layout, whatever it remembers; shows the library the layout calls for (DOC-009); clears the node and arrow selections, the tool (to Select), any in-place edit, menus and popovers; arms the member highlight ([SPLIT-030](split-view.md)). 140ms later the pane's scroll position is restored from the document's remembered scroll, and — when the layout is split — the map is fitted to the document's frame, its tab included (90px padding, zoom capped at 115%). When the document opens in full-document layout the map is hidden, so the fit is owed instead: the view's `fitPending` is set (DOC-033). A launch or canvas re-entry restore skips the fit and leaves `fitPending` as it was stored ([WS-001](workspace.md), [WS-005](workspace.md)).

DOC-031 — Browse (closing) stores the current layout in the document's remembered state (a full-map layout is stored as split), closes the document, expands the library (DOC-009), cancels any section-chip drag, closes menus and popovers, clears `fitPending` (DOC-033), and freezes the member highlight ([SPLIT-034](split-view.md)).

DOC-032 — One document is open at a time; opening another replaces it. Deleting the open document closes it ([DEL-050](deletion.md)).

DOC-033 — The owed fit: whatever document is open, the map frames that document's members the first time the map is shown for it. While `fitPending` is set, the next layout switch that shows the map — to split, or straight to full map — fits the map to the open document's frame, with the same fit as DOC-030, once the 180ms pane transition has settled (so the fit measures the canvas at its final size), and clears `fitPending`. The fit uses the frame at that moment, so questions minted while in full-document layout, which grow it, are included. A layout switch while `fitPending` is clear never moves the map: the fit happens once per opening, and a map the person panned or zoomed after it stays where they left it through any number of switches. Opening another document replaces the debt (DOC-030); closing the document (DOC-031) clears it.
*Why:* opening documents one after another in full-document layout used to leave the map on the last document fitted in split, so switching to split showed the wrong document's questions.

### Page chrome

DOC-040 — The title is a borderless, always-live input bound to the document's name; every keystroke renames live; an empty title is allowed (the library then shows "Untitled"). Beside it sits the save-status word in the `● SAVED` grammar ([ACCT-040](account-and-data.md)). Below: the meta line `N questions · compiled MMM D · autosaves` (`1 question` at one; MMM D is the compile date in the user's locale as short month and day, e.g. `Aug 18`). There is no save button anywhere. A viewer sees the title as text, not an input, and `○ VIEW ONLY` in place of the status word ([COLLAB-003](collaboration.md), [COLLAB-005](collaboration.md)).

DOC-041 — Everything on the page autosaves continuously ([ACCT-010](account-and-data.md)); closing the pane loses nothing.

### Outline rail

DOC-050 — The outline rail shows the eyebrow `OUTLINE` with a collapse chevron (tooltip `Collapse outline`), then one row per section: the two-digit ordinal and the question's text, italic muted `Untitled question` when empty. At an outline width of 230px or less, rows are single-line with ellipsis; above 230px they wrap in full.

DOC-051 — Clicking a row smooth-scrolls the page to that section (row top minus 10px). Double-clicking scrolls and focuses the header.

DOC-052 — Dragging a row reorders: dropping on another row moves the section's marker directly before that row's marker; dropping on the end zone (26px tall, below the last row) moves it to the end. The hovered target shows a 2px amber top border. The WHOLE section moves because the answer rides the marker; document-local blocks hold their positions. Dropping a row on itself changes nothing. A reorder is one step on the page's undo stack ([EDIT-080](documents-editing.md)).

DOC-053 — Free blocks (paragraphs above the first section) appear above the section rows as non-draggable muted rows marked `¶`, labelled with the block's text or `Free block` when empty; clicking one scrolls to it. The outline never accepts add-drops from the map.

DOC-054 — Collapsed, the outline is a 26px vertical tab showing an outline glyph and the vertical text `OUTLINE · N` (N = member count); clicking it expands (tooltip `Open the outline — N sections`).

DOC-055 — A 7px drag rail right of the outline (tooltip `Drag to resize the outline`) resizes it: width = width at press + pointer travel, clamped to 120–320px. Split and full-document layouts each keep their own width — default 172px in split, 240px in full document — and each is an account-wide preference changed only by dragging in its own layout ([OM-032](object-model.md)). The collapsed state is remembered per document; a document with no stored choice is collapsed in split layout and expanded in full-document layout.

### The page: structure and typography

DOC-060 — The page renders, in order, the document's own blocks, with each section marker followed by the blocks of its question's canonical answer. Every row is a 40px ordinal gutter, a 10px gap and the text measure: in split layout 520px, narrowed when the scroll area is smaller (DOC-085), with the rows at the scroll area's left; in full-document layout 700px, or wider with Full width, in a column centered in the scroll area ([DOC-085](documents.md)).

DOC-061 — A section header row shows its ordinal in the gutter; a free block shows `¶`; answer blocks and materialized local blocks show nothing. On row hover the gutter content yields to the hover controls ([EDIT-001](documents-editing.md)).

DOC-062 — Headers are auto-growing multi-line fields that wrap fully at the measure — no clamp, no ellipsis, no hidden text, ever. An empty header shows the italic muted placeholder `Untitled question` (presentation only, never saved, never compiled).

DOC-063 — Body blocks render in the thought face; free blocks (above the first header) render muted; answer blocks and document-local blocks below the first header render in normal ink, indistinguishable from each other on the page.

DOC-064 — Lists: depths 0–3, 22px indent per depth; markers right-aligned in a column before the text — bullets `•`, `◦`, `▪`, `–` by depth; numbered `1.`, `a.`, `i.` (lowercase roman), `1)` by depth. A numbered item's number counts the preceding contiguous items at the same depth and same list type within its owner's block list, stopping at a shallower item; a differing-type item at the same depth restarts numbering. Alphabetic markers continue `z` → `aa`. Markers renumber automatically on any change.

DOC-065 — Rhythm: 26px above every header row except the first rendered row of the page (0); 6px above every other row, regardless of header line count.

DOC-066 — A jumped-to or newly added section flashes soft yellow (`rgba(247, 215, 116, 0.45)` behind the header row), fading over 600ms and cleared after 1.5s.

DOC-067 — Placeholder discipline: ghost text exists in exactly one state — the document has no body content at all: no document-local paragraph or list anywhere AND every member question's canonical answer empty. Then, under the FIRST header only, the italic muted hint `Write the answer — or paste one back from your AI chat.` renders; clicking it seeds the first question's canonical answer with one empty paragraph and focuses it. Once any body content exists no placeholder appears anywhere; empty sections read as bare header plus whitespace; new empty lines never show hints.

DOC-068 — Clicking the page's whitespace (the scroll area itself, not a row): at or above the bottom of the last rendered row, focus the nearest row whose top is above the click; below the last row, focus the trailing block if it is an empty paragraph or list item, else create a new empty paragraph — as the first block of the last section's answer when the last rendered row is a header, appended to that answer when the last rendered row belongs to an answer, appended to the last section's answer when the last rendered row is a document-local block that follows a section ([OM-023](object-model.md)), and appended to the document's own blocks only in a document saved with no sections ([DEL-028](deletion.md)) — and focus it. There is no trailing "add block" affordance.

DOC-069 — Hover controls appear in the gutter of the hovered row: `+` (tooltip `Insert block below`) and `⋮` (tooltip `Block actions`), see [EDIT-001](documents-editing.md).

DOC-070 — The page's scroll position is remembered per document 300ms after scrolling stops and restored on reopen.

### Page width and the room below

DOC-083 — The room below: the page always ends with empty space below its last rendered row, as tall as half the scroll area's visible height, so the last row can always scroll up to the middle of the pane. It holds in every layout that shows the page and at every length, the empty page included. It is the scroll area's whitespace: a click in it follows DOC-068.

DOC-084 — Caret clearance: whenever typing, Enter, a paste or an undo puts the caret — or the moving end of a selection — within 120px of the scroll area's visible bottom edge, or below it, the page scrolls at once, without animation, until that line's bottom sits 120px above the edge. It never scrolls the other way by itself, and scrolling by hand is never resisted.

DOC-085 — Width in full-document layout: the rows stand in one column centered in the scroll area (the space right of the outline). The standard column is the 50px gutter-and-gap plus a 700px measure; with the document's Full width on, the column is the scroll area's width less 48px on each side. Either column narrows to keep at least 24px on each side when the scroll area is smaller. The title row and meta line stay where they are, above the outline and the page. Split layout keeps the rows at the scroll area's left with a 520px measure; when the scroll area is narrower than the 50px gutter-and-gap plus 520px plus 24px of right margin, the measure narrows to what is left, so a row never overflows the pane at any pane width or outline width ([SPLIT-005](split-view.md), DOC-055).

DOC-086 — The Full width switch is a single button left of the layout control, shown only in full-document layout, with the tooltip `Full width` while off and `Standard width` while on ([CDOC-076](../design/components-document.md)). Clicking it toggles the open document between the standard column and full width at once, keeping the row at the top of the viewport where it was. The choice is per document and per person — part of that person's view of the canvas ([OM-027](object-model.md)), default off — so it is the same for viewers and never changes anyone else's page.

## Edge cases

DOC-071 — A document whose first ordered question is empty is named `Untitled document` even if later questions have text.

DOC-072 — Compile with questions sharing a 140px band orders them left to right regardless of small y differences; two questions at the same rounded band and x keep their list order.

DOC-073 — A header row for a question whose text is being edited on the canvas in split or full-map layout updates on every keystroke.

DOC-074 — The initials tile for a one-word name shows one letter.

DOC-081 — Another person's reorder during your library drag moves the rows beneath it, and the target recomputes against the new order on the next frame. A drag whose document is deleted meanwhile ends at once with no effect and no snap-back; a rename made elsewhere leaves the chip showing the name it lifted with. Being made a viewer mid-drag ends the drag with no effect ([COLLAB-019](collaboration.md)). A drag is never stored.

DOC-082 — A remote rename of a document you are renaming is held until your field loses focus ([COLLAB-051](collaboration.md)); deleting the document you are renaming discards the rename ([COLLAB-053](collaboration.md)).

DOC-087 — In a scroll area shorter than 360px the caret clearance of DOC-084 is a third of its visible height instead of 120px.

DOC-088 — The outline scrolls on its own and keeps no room below; the room below and the caret clearance belong to the page's scroll area alone.

## Out of scope

Keystrokes, menus and minting ([documents-editing.md](documents-editing.md)); the map beside the document and add-to-document ([split-view.md](split-view.md)); exact styles ([components-document.md](../design/components-document.md)); deletion and removal ([deletion.md](deletion.md)).
