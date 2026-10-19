# Split view: layouts, the read-only map, add-to-document, member highlight

## Purpose

The three layout states while a document is open, the read-only map in split layout, the two entry points for adding a question to the open document (the add popover and the section-chip drag), and the member highlight that dresses a document's questions on the map. IDs: `SPLIT-`.

## Worked example

With "Retrieval notes" open beside the map, Mei sees a dark `VIEWING MAP` pill at the top of the canvas and the document's three member questions outlined on the map. She clicks a non-member question: a white popover under it offers `Add to document`; she clicks it, a fourth section appends, scrolls into view and flashes, and the question gains its outline. She presses on another question and drags toward the page: a white chip with an amber `03` follows her cursor, and a 2px amber line snaps between sections as she moves; the chip's ordinal reads `03` then `02`. She releases between sections 01 and 02 and the question lands there. Pressing `]` flips to the full map where she can edit; `[` twice brings the full document, with the library open beside it; Esc returns to split and the library folds back to its rail; Esc again closes the document.

## Behaviors

### Layout states

SPLIT-001 — While a document is open the shell is in one of three layouts: full document (`doc`), split, full map (`map`). The canvas is EDITABLE when no document is open or the layout is full map; the canvas is READ-ONLY when a document is open in split layout; in full document the canvas is not shown.

SPLIT-002 — A 3-segment control at the top-right (visible only while a document is open) switches layouts: Full document (tooltip `Full document — [`) · Split (`Split — document beside the map`) · Full map (`Full map — ]`). The keys `[` and `]` step left and right through doc → split → map ([KEY-020](keyboard.md)).

SPLIT-003 — Compile and document-open land in split; reopening restores the document's remembered layout except full map, which snaps back to split ([DOC-030](documents.md)).

SPLIT-004 — Layout transitions are in-plane pane resizes over 180ms; the page's scroll position and every state survive each transition.

SPLIT-005 — Pane geometry: split = 46% of the shell width, min 420px, max 680px; full document = 100% of the space right of the library ([DOC-009](documents.md)); full map = 0 (the pane collapses, its border hidden). The pane's inner padding is 18px 22px 0.

SPLIT-006 — Switching layout clears the node and arrow selections, resets the tool to Select, closes an in-place edit, menus, the toolbar popover, the flyout, the add popover and any pending drop target, shows the library the new layout calls for ([DOC-009](documents.md)) — expanded on entering full document unless collapsed there, the rail on leaving it — stores the new layout in the document's remembered state, and — when the new layout shows the map and a fit is owed — fits the map to the open document's members once the transition settles ([DOC-033](documents.md)).

SPLIT-007 — In full map the canvas is fully editable with the document still open: tools, selection, undo, arrows, paste all work; header edits and canvas text edits stay live-linked.

### The read-only map

SPLIT-010 — In split layout the canvas is the same renderer with editing disabled: same settings (badge, grid), full pan and zoom; a left drag on the ground pans; the pointer shows `grab` / `grabbing`. No selection, no selection marks, no toolbar, no tools, no canvas undo (`⌘Z` there undoes the open document's page, [KEY-014](keyboard.md)), no paste, no in-place editing. The one system exception is the member highlight (SPLIT-030). A viewer's map is this read-only map in every layout, without the add popover and the section-chip drag ([COLLAB-003](collaboration.md)).

SPLIT-011 — The sole state marker is the `VIEWING MAP` pill at the top center of the canvas ([COMP-050](../design/components.md)); it is non-interactive. No other chrome marks the state.

SPLIT-012 — Adding a question to the open document is ONE action with two entry points — the click path (SPLIT-013) and the drag path (SPLIT-020). They differ only in how position is answered (click appends; drag inserts at the drop position) and never diverge in effect.

SPLIT-013 — A press on a shape node, in read-only mode, just pans (and closes any add popover); shapes respond to neither gesture.

### Click path: the add popover

SPLIT-014 — A left press on a question begins a potential lift; release with less than 5px of travel is a click and opens the add popover ([COMP-051](../design/components.md)) for that question.

SPLIT-015 — The popover is anchored horizontally on the node's center and sits 10 screen px below the node's bottom; when that would place its estimated height (132px non-member, 212px member) below the canvas bottom minus 10px it flips to 10px above the node's top (never above 8px from the canvas top); horizontally it clamps 8px inside the canvas edges. It shows the node's text at the top (italic muted `Untitled question` when empty).

SPLIT-016 — Add state (non-member): one full-width dark action `Add to document`. Clicking it closes the popover, appends a section at the document's end, smooth-scrolls to it, flashes it, and toasts `Added to "<name>"` ([DOC-022](documents.md)).

SPLIT-017 — Member state: a hairline divider, the eyebrow `IN THIS DOCUMENT · SECTION 0N`, an outlined action `Jump to section 0N` (closes the popover, scrolls to the section and flashes it), and beneath it a second outlined action `Remove from this document` ([DEL-020](deletion.md)), which closes the popover. There is no add action — a duplicate is impossible by construction.

SPLIT-018 — The popover dismisses on any outside mousedown (including the start of a pan or a press on another node) and on Esc.

### Drag path: the section chip

SPLIT-020 — Lift threshold 5px Euclidean from the press point. Crossing it closes any add popover and lifts the section chip ([COMP-053](../design/components.md)): a 232px white card offset +14px/+12px from the cursor, carrying an amber two-digit ordinal and the question's text (3-line clamp; italic muted `Untitled question` when empty). The node itself never moves or dims.

SPLIT-021 — Non-member drag: while the pointer is over the page, a 2px amber insertion line with a square 6px cap at its left end, spanning the 520px measure, snaps to the nearest section boundary: the candidates are each section header row's top minus 14px (floored at 2px) and the document's end (the last rendered row's bottom plus 12px; 10px when the page is empty). The nearest candidate to the pointer's position in page coordinates wins. One cannot drop mid-body. "Over the page" means the pointer is within the page's scroll area, extended 4px above and below.

SPLIT-022 — The chip's ordinal live-updates to the prospective position: over the page, one more than the number of section markers before the insertion slot; elsewhere, one more than the member count.

SPLIT-023 — Release over the page inserts the section exactly at the slot (membership is re-checked at release: a question that became a member meanwhile jumps instead), scrolls to it, flashes it and toasts `Added to "<name>"`.

SPLIT-024 — Member drag: the chip shows the existing ordinal with the note `ALREADY IN THIS DOCUMENT`, extended to `ALREADY IN THIS DOCUMENT · RELEASE TO JUMP` while over the page; instead of an insertion line, the existing section's header row shows a 2px amber outline (4px outside the row) and a faint amber wash. Release over the page jumps to the section (scroll + flash).

SPLIT-025 — The page is the sole drop target. While the drag hovers within 56px of the page's top or bottom edge the page auto-scrolls, velocity ramping linearly from 0 at the 56px line to 14px per frame at the edge; the insertion target recomputes every frame.

SPLIT-026 — Cancel = snap-back: release anywhere else (outline rail, map, chrome) animates the chip back to the node's screen position over 190ms while fading, removes it after 210ms, and changes nothing — no section, no dialog, no toast. The outline rail never accepts add-drops; outline dragging means exactly one thing, reorder.

SPLIT-027 — Esc during a chip drag does nothing to the drag; the drag ends only on release.

### Member highlight

SPLIT-030 — Opening a document dresses its member question nodes in the selection outline — `0 0 0 2px #5E452C`, screen-fixed, at every zoom and in every layout where the canvas renders — and nothing else: no handles, strips, dots, toolbar or selection semantics. It is a highlight, not a selection.
*Why:* amber was rejected because the highlight persists and nothing persistent is ever amber; fill was unavailable because fill belongs to the user.

SPLIT-031 — The set is LIVE while the document is open: a removed section drops its outline on the same frame; a minted question joins after its arrival flash ([EDIT-042](documents-editing.md)); re-adding a question re-outlines it.

SPLIT-032 — Any pointer-down on the map — ground, node, arrow, handle, the start of a pan — dismisses the highlight on the same frame, and so does any selection coming into being (`⌘A`, `⌘V`, a marquee result). Every route to a selection dismisses it first, so the highlight and a real selection never coexist. Wheel pan and zoom, the zoom widget, the layout control and every chrome click never dismiss it.

SPLIT-033 — The highlight survives layout switches.

SPLIT-034 — Closing the document (browse, or deleting the open document) freezes the set as the document's last member set; it lingers until the next map pointer-down or selection. Opening another document replaces the set with the new document's live set.

SPLIT-035 — The highlight is never stored; it re-arms whenever a canvas is entered or the app launches with a document open. There is deliberately no way to load into a dismissed state.

SPLIT-036 — Highlight changes are same-frame cuts: no fade in or out (the node's shadow transition is suppressed while it is highlighted or was highlighted in the previous frame).

## Edge cases

SPLIT-037 — Clicking a member question's popover `Jump` while the section is already in view still flashes it.

SPLIT-038 — Dragging a question onto the page of a document it already belongs to, released outside the page, snaps back without jumping.

SPLIT-039 — A member highlight on a node that is deleted in full map simply disappears with the node.

SPLIT-040 — The `[`/`]` keys and Esc are inert while a text field has focus ([KEY-001](keyboard.md)).

SPLIT-041 — Document A open in split, the map fitted to A; `[` to full document; open document B from the library (it stays in full document); `]` to split: once the pane has settled, the map fits to B's members, not A's. Pan away, `[` and `]` again: the map stays where it was panned ([DOC-033](documents.md)).

## Out of scope

Exact pill, popover and chip styles ([components.md](../design/components.md)); the section's rendering ([documents.md](documents.md)); removal semantics ([deletion.md](deletion.md)).
