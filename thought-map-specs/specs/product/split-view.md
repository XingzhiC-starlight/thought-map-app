# Split view: layouts, the editable map beside the document, add-to-document, member highlight

## Purpose

The three layout states while a document is open; the map beside the document in split layout, editable exactly as with no document open, and the active side that decides which of the two the keys reach; the two entry points for adding a question to the open document (the toolbar's document chip and dragging a question onto the page); the read-only map a viewer sees; and the member highlight that dresses a document's questions on the map. IDs: `SPLIT-`.

## Worked example

With "Retrieval notes" open beside the map, Mei sees the document's three member questions outlined on the map and the dock at the map's left edge. She drags one of them a little to the right to tidy the map; it moves exactly as with no document open, and its header on the page stays where it is. She clicks a non-member question: the floating toolbar carries an `Add to document` chip; she clicks it, a fourth section appends, scrolls into view and flashes, and the chip becomes `Section 04 ▾`. She presses `Q`, clicks the ground, types a new question and presses Enter, then presses `⌘Z` twice: the text goes, then the new node, because the map is the side she last worked on. She presses on another question and drags it toward the page: the moment the pointer leaves the map the node springs back to where it was and a white chip with an amber `05` follows her cursor; a 2px amber line snaps between sections as she moves, and the ordinal reads `03`. She releases between sections 02 and 03 and the question lands there. She clicks into an answer and types a sentence; `⌘Z` now undoes the typing, because the page is the side she last used. She clicks a question on the map and presses Esc: the selection clears. Esc again closes the document and the library expands.

## Behaviors

### Layout states

SPLIT-001 — While a document is open the shell is in one of three layouts: full document (`doc`), split, full map (`map`). For the canvas's owner and editors the canvas is EDITABLE wherever it shows: with no document open, in split layout and in full map; in full document the canvas is not shown. For a viewer the canvas is the READ-ONLY map in every layout (SPLIT-028).

SPLIT-002 — A 3-segment control at the top-right (visible only while a document is open) switches layouts: Full document (tooltip `Full document — [`) · Split (`Split — document beside the map`) · Full map (`Full map — ]`). The keys `[` and `]` step left and right through doc → split → map ([KEY-020](keyboard.md)).

SPLIT-003 — Compile and document-open land in split; reopening restores the document's remembered layout except full map, which snaps back to split; and a document opened from the library while another is open in full-document layout stays in full-document layout ([DOC-030](documents.md)).

SPLIT-004 — Layout transitions are in-plane pane resizes over 180ms; the page's scroll position and every state survive each transition.

SPLIT-005 — Pane geometry: split = 46% of the shell width, min 420px, max 680px; full document = 100% of the space right of the library ([DOC-009](documents.md)); full map = 0 (the pane collapses, its border hidden). The pane's inner padding is 18px 22px 0.

SPLIT-006 — Switching layout clears the node and arrow selections, resets the tool to Select, closes an in-place edit, menus, the toolbar popover, the flyout and any pending drop target, sets the active side the new layout calls for (SPLIT-011), shows the library the new layout calls for ([DOC-009](documents.md)) — expanded on entering full document unless collapsed there, the rail on leaving it — stores the new layout in the document's remembered state, and — when the new layout shows the map and a fit is owed — fits the map to the open document's members once the transition settles ([DOC-033](documents.md)).

SPLIT-007 — In split layout and in full map the canvas is fully editable with the document still open: the dock, tools, selection and its marks, the floating toolbar, in-place editing, undo, arrows, paste, restacking and deletion all work exactly as with no document open; header edits and canvas text edits stay live-linked. The two layouts differ only in the room the map gets and in whether the page shows beside it.
*Why:* the owner asked to edit the map while using the document; a read-only map in split forced a switch to full map for every small fix to the map.

### The map beside the document

SPLIT-010 — In split layout the map and the page are both live. Nothing marks the split state for an owner or editor: the `VIEWING MAP` pill belongs to the viewer's read-only map alone (SPLIT-029).

SPLIT-011 — The active side. In split layout exactly one side is active, the map or the page: the side you last worked on. A pointer-down anywhere on the map — ground, node, arrow, handle, the dock, its flyouts, the floating toolbar and its popovers, the zoom widget, MAP SETTINGS — makes the map active; a pointer-down anywhere in the document pane — title row, outline rail, page — or focus entering one of the page's fields makes the page active. An act that lands on the page's undo stack makes the page active wherever it was started: the toolbar's document chip, the section popover's `Remove from this document`, and a section-chip drop (SPLIT-016, SPLIT-017, SPLIT-023). Wheel pan and zoom, hovering, the layout control and the library rail change nothing. Opening a document, compiling, and entering split from full document make the page active; entering split from full map makes the map active. In full-document layout the page is always the active side; with no document open, the map. In full map the map is the active side for every key except `⌘Z` and `⇧⌘Z`: right after the document chip or the section popover's `Remove from this document`, those two reach the page's undo stack, though the page is hidden, until the next pointer-down on the map or the next act that pushes a step on the canvas's stack. The active side is never stored and never drawn.

SPLIT-012 — Keys follow the active side ([KEY-003](keyboard.md), [KEY-014](keyboard.md)). With the map active, `⌘Z` and `⇧⌘Z` reach the canvas's undo stack, and the tool keys, `⌘A`, `⌘C`, `⌘V`, `Delete`/`⌫` and the restack keys act on the map exactly as with no document open. With the page active, `⌘Z` and `⇧⌘Z` reach the open document's page stack ([EDIT-080](documents-editing.md)), `⌘A`, `⌘C`, `⌘X`, `⌘V`, `Delete`/`⌫` do what the page does with them ([KEY-015](keyboard.md) to [KEY-017](keyboard.md)) or nothing, and the tool keys and restack keys are ignored; none of them ever touches the map.

SPLIT-013 — One selection at a time across the two sides. A pointer-down in the document pane clears the map's node and arrow selections (the floating toolbar and its popover close with them), returns the tool to Select and commits an open in-place node edit; a pointer-down on the map ends a block selection on the page ([EDIT-052](documents-editing.md)) and takes focus from the page's fields. The member highlight follows its own rules (SPLIT-032).

### Adding a question to the open document

SPLIT-014 — Adding a question to the open document is ONE action with two entry points — the toolbar's document chip (SPLIT-015) and dragging the question onto the page (SPLIT-020). They differ only in how position is answered (the chip appends; the drag inserts at the drop slot) and never diverge in effect. Shapes are never added ([DOC-025](documents.md)). A third way, dropping a question into the document's frame on the map, works for any document, open or not ([FRAME-030](document-frames.md)). Adding a question that belongs to another document moves it: its section leaves that document, and when that empties it the act asks first ([FRAME-002](document-frames.md), [FRAME-003](document-frames.md)). The open document's frame grows to reach the added question where it stands ([FRAME-014](document-frames.md)).

SPLIT-015 — The document chip. While a document is open and the map is editable — split or full map — the node bar ([SEL-022](canvas-selection.md)) carries one document chip whenever the selection holds a question: with at least one selected question not in the open document, `Add to document` (`Add N to document` for N such questions); with exactly one question selected and it a member, `Section 0N ▾` (SPLIT-017); with several questions selected and all of them members, no chip.

SPLIT-016 — `Add to document` appends every selected question not yet in the open document as a section at the document's end, in reading order ([DOC-011](documents.md)), skipping members and shapes, taking each from any other document it was in, as one step on the page's undo stack — undoing it puts those sections back in their old documents too, except into a document the add emptied and deleted ([DEL-029](deletion.md)): that deletion is on no stack ([EDIT-085](documents-editing.md)), so the document stays deleted and those questions stay here, as [FRAME-032](document-frames.md) says for a drop. The page scrolls to the first new section and flashes every new one (in full map the scroll waits on the hidden page for when it shows again), and the toast `Added to "<name>"` or `Moved to "<name>"` shows ([DOC-022](documents.md)). The selection stands and the bar re-derives: a single question's chip becomes `Section 0N ▾`; several questions, now all members, show no chip.

SPLIT-017 — `Section 0N ▾` opens a toolbar popover ([SEL-021](canvas-selection.md)), the section popover ([COMP-051](../design/components.md)): the title `IN THIS DOCUMENT · SECTION 0N`, then two outlined actions. `Jump to section 0N` closes the popover and scrolls to the section and flashes it; in full map it first switches the layout to split. `Remove from this document` ([DEL-020](deletion.md)) closes the popover; the selection stands and the chip becomes `Add to document`. On the document's last section it opens the dialog of [DEL-022](deletion.md) instead; confirming deletes the document, which closes. There is no add action — a duplicate is impossible by construction.

SPLIT-018 — The section popover closes as every toolbar popover does: its trigger again, another trigger, an outside mousedown, Esc ([KEY-010](keyboard.md)), or the selection changing.

### Drag path: the section chip

SPLIT-020 — Dragging a question onto the page. In split layout, a move ([SEL-008](canvas-selection.md)) of exactly one node that is a question turns into a section-chip drag the moment the pointer leaves the map for the document pane. On that frame the node returns to where the move began — the move is abandoned: nothing saves and no undo step is pushed — the snapping guides clear, and the section chip ([COMP-053](../design/components.md)) lifts at the pointer: a 232px white card offset +14px/+12px from the cursor, carrying an amber two-digit ordinal and the question's text (3-line clamp; italic muted `Untitled question` when empty). From then on the gesture is a chip drag until release, wherever the pointer goes, back over the map included; the node never moves or dims again. A move of several nodes, or of a shape, never turns: it stays a move, and nodes dragged past the map's edge are clipped by it. In full map there is no page to drop on and every drag is a move.

SPLIT-021 — Non-member drag: while the pointer is over the page, a 2px amber insertion line with a square 6px cap at its left end, spanning the measure ([DOC-085](documents.md)), snaps to the nearest section boundary: the candidates are each section header row's top minus 14px (floored at 2px) and the document's end (the last rendered row's bottom plus 12px; 10px when the page is empty). The nearest candidate to the pointer's position in page coordinates wins. One cannot drop mid-body. "Over the page" means the pointer is within the page's scroll area, extended 4px above and below.

SPLIT-022 — The chip's ordinal live-updates to the prospective position: over the page, one more than the number of section markers before the insertion slot; elsewhere, one more than the member count.

SPLIT-023 — Release over the page inserts the section exactly at the slot (membership is re-checked at release: a question that became a member meanwhile jumps instead), taking it from any other document it was in ([FRAME-002](document-frames.md)), scrolls to it, flashes it and toasts `Added to "<name>"` or `Moved to "<name>"` ([DOC-022](documents.md)); the node stays where the move began, the document's frame grows to reach it ([FRAME-014](document-frames.md)), and the page becomes the active side (SPLIT-011). When the drop would empty the question's old document, the dialog of [DEL-029](deletion.md) opens first; Cancel changes nothing, and after Confirm an undo of the drop leaves the question here (SPLIT-016).

SPLIT-024 — Member drag: the chip shows the existing ordinal with the note `ALREADY IN THIS DOCUMENT`, extended to `ALREADY IN THIS DOCUMENT · RELEASE TO JUMP` while over the page; instead of an insertion line, the existing section's header row shows a 2px amber outline (4px outside the row) and a faint amber wash. Release over the page jumps to the section (scroll + flash).

SPLIT-025 — The page is the sole drop target. While the drag hovers within 56px of the page's top or bottom edge the page auto-scrolls, velocity ramping linearly from 0 at the 56px line to 14px per frame at the edge; the insertion target recomputes every frame.

SPLIT-026 — Cancel = snap-back: release anywhere else (outline rail, map, chrome) animates the chip back to the node's screen position over 190ms while fading, removes it after 210ms, and changes nothing — the node stays where the move began, and there is no section, no dialog, no toast. The outline rail never accepts add-drops; outline dragging means exactly one thing, reorder.

SPLIT-027 — Esc during a chip drag does nothing to the drag; the drag ends only on release.

### The viewer's read-only map

SPLIT-028 — A viewer's map ([COLLAB-003](collaboration.md)) is READ-ONLY in every layout: the same renderer with editing disabled — the same settings (badge, grid), full pan and zoom; a left drag anywhere on it, ground or node, pans; the pointer shows `grab` / `grabbing`. No selection, no selection marks, no toolbar, no dock, no tools, no canvas undo, no paste, no in-place editing and no way to add to the document. The one system exception is the member highlight (SPLIT-030). This is the map the specs mean wherever they say "the read-only map".

SPLIT-029 — Its sole state marker is the `VIEWING MAP` pill at the top center of the canvas ([COMP-050](../design/components.md)); it is non-interactive. No other chrome marks the state.

### Member highlight

SPLIT-030 — Opening a document dresses its member question nodes in the selection outline — `0 0 0 2px #5E452C`, screen-fixed, at every zoom and in every layout where the canvas renders — and nothing else: no handles, strips, dots, toolbar or selection semantics. It is a highlight, not a selection.
*Why:* amber was rejected because the highlight persists and nothing persistent is ever amber; fill was unavailable because fill belongs to the user.

SPLIT-031 — The set is LIVE while the document is open: a removed section drops its outline on the same frame; a minted question joins after its arrival flash ([EDIT-042](documents-editing.md)); re-adding a question re-outlines it while the highlight is standing — by a mint, or by someone else's add ([COLLAB-055](collaboration.md)); your own add from the map began with a press that dismissed it (SPLIT-032).

SPLIT-032 — Any pointer-down on the map — ground, node, arrow, handle, the start of a pan — dismisses the highlight on the same frame, and so does any selection coming into being (`⌘A`, `⌘V`, a marquee result). Every route to a selection dismisses it first, so the highlight and a real selection never coexist. Wheel pan and zoom, the zoom widget, the layout control and every chrome click never dismiss it.

SPLIT-033 — The highlight survives layout switches.

SPLIT-034 — Closing the document (browse, or deleting the open document) freezes the set as the document's last member set; it lingers until the next map pointer-down or selection. Opening another document replaces the set with the new document's live set.

SPLIT-035 — The highlight is never stored; it re-arms whenever a canvas is entered or the app launches with a document open. There is deliberately no way to load into a dismissed state.

SPLIT-036 — Highlight changes are same-frame cuts: no fade in or out (the node's shadow transition is suppressed while it is highlighted or was highlighted in the previous frame).

## Edge cases

SPLIT-037 — Clicking `Jump to section 0N` while the section is already in view still flashes it.

SPLIT-038 — Dragging a question onto the page of a document it already belongs to, released outside the page, snaps back without jumping.

SPLIT-039 — A member highlight on a node that is deleted on the map, in split or full map, simply disappears with the node.

SPLIT-040 — The `[`/`]` keys are inert while a text field has focus ([KEY-001](keyboard.md)); Esc there does only the field's own work — a rename cancels, a page field's caret becomes a block selection, an open dialog closes ([KEY-023](keyboard.md), [KEY-030](keyboard.md), [KEY-002](keyboard.md)) — and never steps the layout or closes the document.

SPLIT-041 — Document A open in split, the map fitted to A; `[` to full document; open document B from the library (it stays in full document); `]` to split: once the pane has settled, the map fits to B's frame, not A's. Pan away, `[` and `]` again: the map stays where it was panned ([DOC-033](documents.md)).

SPLIT-042 — Adding a question with the toolbar chip and then pressing `⌘Z` undoes the add, though the chip sits on the map: the add is the page's step and makes the page the active side (SPLIT-011). In full map the same `⌘Z` undoes the add on the hidden page (the member highlight was already dismissed by the press that selected the question, SPLIT-032); the tool keys still act on the map, and the next press on the map hands `⌘Z` back to the canvas's stack.

SPLIT-043 — A question dragged onto the page and dropped there is not moved on the map: a move that turns into a chip drag never saves, so the map has nothing to undo for it.

## Out of scope

Exact pill, section popover, document chip and section chip styles ([components.md](../design/components.md)); the rest of the node bar ([canvas-selection.md](canvas-selection.md)); the section's rendering ([documents.md](documents.md)); removal semantics ([deletion.md](deletion.md)).
