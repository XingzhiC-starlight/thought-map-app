# Document frames: the document on the map, dropping into it, merging

## Purpose

The frame every document draws on the map around its questions: how it is drawn, grows, moves, resizes and is renamed; taking a question out of a document by dragging it out of the frame; the rule that a question belongs to at most one document; adding a question to a document, or moving it from another, by dropping it into a frame; and merging two documents by dropping one frame onto another. Compile is in [documents.md](documents.md); the toolbar chip and the drag onto the page in [split-view.md](split-view.md); the dialogs for emptied documents in [deletion.md](deletion.md). IDs: `FRAME-`.

## Worked example

Mei compiles three questions about sleep. A thin frame appears around them, 24 units clear of each, with the tab "Why do we dream?" on its top-left corner. She drags one of the three down and out past the frame's bottom edge: while it is outside, the frame's outline turns dashed; she releases, the question leaves the document and stands alone, the frame stays as it was, and the toast says `Removed from "Why do we dream?"`. `⌘Z` puts it back in the document. She drags the frame's right edge outward to make room, without selecting the frame first. She drags a loose question from elsewhere on the map into the frame: as its center crosses the edge the frame's outline turns amber, she releases, the question stays where she dropped it, and the toast says `Added to "Why do we dream?"`. `⌘Z` puts it back where it was and takes its section away. Then she drags a question that belongs to "Memory notes" into this frame: it leaves "Memory notes" and joins this document, and the toast says `Moved to "Why do we dream?"`. Finally she presses the tab of "Memory notes" and drags the whole frame — its remaining question and a text label inside it moving along — onto "Why do we dream?". A dialog asks `Merge "Memory notes" into "Why do we dream?"?`; she confirms, the section of "Memory notes" joins the end of the other document, its frame vanishes, and the frame of "Why do we dream?" grows to take in everything she dropped.

## Behaviors

### One question, one document

FRAME-001 — A question belongs to at most one document of its canvas: across all of the canvas's documents there is at most one section marker per question ([OM-021](object-model.md)), and its canonical answer renders in that one document only.

FRAME-002 — Every act that puts a question into a document takes it out of the document it was in, in the same act: compile ([DOC-010](documents.md)), dropping it into a frame (FRAME-030), the toolbar's document chip and the drag onto the page ([SPLIT-016](split-view.md), [SPLIT-023](split-view.md)), and merging (FRAME-040). Its canonical answer goes with it, so the section arrives in the new document as it was. The old document's numbering closes the gap, and if that document is open its section leaves the page and the member highlight drops the node ([SPLIT-031](split-view.md)).

FRAME-003 — When such an act would leave the old document with no sections, it asks first, because an emptied document is deleted ([DEL-025](deletion.md)): the dialog of [DEL-029](deletion.md). Confirm completes the act and deletes the emptied documents; Cancel leaves everything as it was before the act — the nodes of a drop return to where the move began, and nothing is saved.

### The frame

FRAME-010 — Every document has exactly one frame: a rectangle on its canvas's map, stored with the document as `frame = {x, y, w, h}` in canvas units ([OM-017](object-model.md)) and saved as the document's frame field group ([ACCT-012](account-and-data.md)). A frame is not a node: it has no type, style, text or stacking key, never compiles, never takes arrows, is never copied or pasted ([CLIP-002](canvas-clipboard.md)) and never appears on a slide ([PRES-041](presentation.md)). It is created with its document and deleted with it.

FRAME-011 — Compile draws the frame: the bounding box of the new document's member nodes, padded by 24 canvas units on every side ([DOC-014](documents.md)).

FRAME-012 — Rendering ([COMP-054](../design/components.md)): a hairline rectangle over a faint paper wash, square-cornered, with a tab standing on the frame's top edge at its left end, outside the frame, carrying the document's name ("Untitled" when empty). The tab and the hairline are screen-fixed; the tab shows the whole name on one line at its usual size, never cut off, even where that makes it wider than the frame (NEW-79). Frames draw beneath arrows and nodes ([CANVAS-023](canvas.md)); among themselves an older document's frame draws beneath a newer one's (by `createdAt`, ties by id). Frames render wherever the canvas renders, the read-only map included.

FRAME-013 — The tab is live-linked to the document's name: a rename in the library, on the page's title or on the tab shows in all three as it lands.

### Growing

FRAME-014 — A frame grows only when a question joins its document. Adding the question by any path grows the frame on each side by exactly enough to hold the question at least 24 canvas units inside every edge, in the same act: a drop into the frame (FRAME-030), the document chip and the drop on the page — the frame reaches out to wherever the question stands ([SPLIT-016](split-view.md), [SPLIT-023](split-view.md)) — minting ([EDIT-041](documents-editing.md)), and merging (FRAME-041). The growth saves with the act and is undone with it. Moving or resizing a member never changes its frame: a member may stand partly outside its frame, and one whose center ends outside it on release leaves the document (FRAME-036). Joining questions never pull the frame toward a member that leaves it in the same move (NEW-79).

FRAME-015 — A frame never shrinks on its own: a member removed, deleted, converted, moved or dragged out leaves the frame as it was. Only a resize by hand changes its size outside a join (FRAME-022).

### Selecting, moving, resizing, renaming

FRAME-020 — A press on a frame's tab selects the frame, while the canvas is editable and Select is armed. Selecting a frame clears the node and arrow selections, and selecting a node or arrow clears it; at most one frame is selected at a time, and shift-press never adds one. The marquee and `⌘A` never select frames. A press anywhere else inside a frame is a press on the ground or on whatever node or arrow is there; a marquee starts there as on open ground. With a creation tool armed, a press on a tab creates a node there as on any other item ([CANVAS-017](canvas.md)). On the read-only map the tab takes no press: a left drag pans ([SPLIT-028](split-view.md)).

FRAME-021 — Moving: a press on the tab dragged past the 2-screen-px dead zone ([SEL-008](canvas-selection.md)) moves the frame and its contents together. The contents, fixed at the press, are every node whose box lies wholly inside the frame's rect, every member of the document (all inside, by FRAME-014), and every other frame lying wholly inside it, with that frame's own contents. Arrows follow their nodes. Release pushes one step on the canvas's undo stack covering the frame and every moved node. No snapping applies to a frame move, and nodes never snap to frames ([SNAP-001](canvas-snapping.md)).

FRAME-022 — Resizing: a frame's edges and corners take a press whether or not it is selected, while the canvas is editable and Select is armed, under the on-screen size test of [SEL-018](canvas-selection.md); the press selects the frame and starts the resize (NEW-79). An unselected frame's edges sit beneath arrows and nodes, so a node over an edge takes the press; a selected frame shows the corner handles and edge strips of a single selected node ([SEL-013](canvas-selection.md), [SEL-014](canvas-selection.md)) above everything, and no connection dots. Dragging one resizes as for a node, with no snapping. Enlarging is free. Shrinking stops where a member's box would come closer than 24 units to the edge, but never beyond where the edge already stands, so touching a handle never grows a frame a member pokes out of; the frame stays at least 120×80 canvas units. A resize never changes memberships (FRAME-035). Release pushes one undo step; a frame's size never folds into a working setup.

FRAME-023 — Double-clicking the tab renames the document in place, by the rules of the library rename ([DOC-004](documents.md)): the whole name selected first, Enter or blur commits, Esc cancels, the committed name trimmed, an empty one becoming "Untitled". While renaming, the tab grows to fit the text, in any script. A rename is not undoable, as in the library.

FRAME-024 — A selected frame wears the selection outline ([SEL-011](canvas-selection.md)) and shows the frame bar: the floating toolbar ([SEL-019](canvas-selection.md)) placed by the frame's extent, tab included ([SEL-020](canvas-selection.md)), holding one outlined chip, `Open document` (tooltip `Open document`), which opens the document as its library row does ([DOC-030](documents.md)). While that document is open the bar does not show.

FRAME-025 — `Delete` or `⌫` with a frame selected opens the document-delete dialog ([DEL-050](deletion.md)); confirming deletes the document with its frame, and every node that was inside stays where it is. Esc clears the frame selection ([KEY-010](keyboard.md)). While a frame is selected, `⌘C` copies nothing and the restack keys do nothing ([KEY-016](keyboard.md), [KEY-028](keyboard.md)).

### Dropping questions into a frame

FRAME-030 — When a move of nodes ([SEL-008](canvas-selection.md)) is released, each moved question is placed by the center of its box. A frame is a target for it when the center lies inside the frame's rect now but did not when the move began. If its center lies inside one or more targets, the question joins the document of the topmost one (FRAME-012), unless it already belongs to it; otherwise its membership is unchanged. A question joining a document is appended at the document's end as a new section, the questions of one drop in reading order ([DOC-011](documents.md)); one that belonged to another document leaves it (FRAME-002). The nodes stay where they were dropped and the frame grows around them as needed (FRAME-014). Shapes and text nodes dropped into a frame only sit inside it: they never become sections ([INV-001](../index.md)), and they move with the frame (FRAME-021).

FRAME-031 — While a move is live, every frame that at least one moved question would join on release wears the drop outline ([COMP-055](../design/components.md)): a 2px transient-amber outline with a faint amber wash, cut in and out on the same frame as the targets change. Every other frame that a moved member would leave on release (FRAME-036) wears the leaving outline ([COMP-056](../design/components.md)); a frame that would both gain and lose a question wears the drop outline. The outlines show exactly what the release will do. Nothing else about a frame changes during the drag.

FRAME-032 — A drop or a drag-out is one step on the canvas's undo stack ([CANVAS-039](canvas.md)): the move, the sections it added and removed, and the frames' growth. `⌘Z` returns the questions to where the move began, takes their new sections out and puts back the sections they left, in their old places, skipping as every undo does what someone else has saved since ([CANVAS-040](canvas.md)). A move that deleted an emptied document (FRAME-003) undoes its move only: the document stays deleted, no section of it comes back, and the questions that came from it stay in the document they joined, or alone if they were dragged out. A drop whose undo would take the last section out of the document it joined — its other sections removed since — is dropped as a step and the next one undone instead ([DEL-023](deletion.md)).

FRAME-033 — Toast: `Added to "<name>"` when none of the dropped questions came from another document, `Moved to "<name>"` when any did, followed by ` — 1 emptied document deleted` / ` — E emptied documents deleted` when the move deleted documents (the name through the 52-character truncation). A move that joined no document but took questions out of documents (FRAME-036) toasts `Removed from "<name>"` for one document or `Removed from N documents` for several, with the same ending. When the target is the open document, the page scrolls to the first new section and flashes every new one ([DOC-022](documents.md)); the map stays the active side ([SPLIT-011](split-view.md)).

FRAME-034 — In split layout, a move of exactly one question that leaves the map for the page turns into the section-chip drag before any of this applies ([SPLIT-020](split-view.md)): its release is a page drop or a cancel, never a frame drop.

FRAME-035 — Only the release of a move puts a question into a document, or takes it out, by position. Creating a node inside a frame, pasting into one, a frame growing over a node, a frame moved onto loose questions, and a resize all leave memberships as they were. A question removed from its document stays where it stands, inside the frame or not ([DEL-020](deletion.md)).

### Dragging questions out of a frame

FRAME-036 — When a move of nodes is released, each moved member question that does not join a document (FRAME-030) and whose center lies outside its own document's frame leaves that document, by the rules of Remove from this document ([DEL-020](deletion.md)): its section goes, numbering closes the gap, and the node, its canonical answer and its arrows stay as they are. A member that did not move never leaves. The frame stays as it was (FRAME-015). When this would leave a document with no sections, the move asks first ([DEL-029](deletion.md)); Cancel returns the nodes to where the move began (FRAME-003). Shapes and text nodes never leave or join anything ([INV-001](../index.md)). A member of a frame nested inside another frame, dragged out of its own frame but not out of the outer one, leaves its document and joins none, because its center did not newly enter the outer frame (NEW-79).

### Merging documents

FRAME-040 — Releasing a frame move (FRAME-021) with the moved frame's center inside another frame — the topmost frame that was not moved by the same drag and did not already hold that center when the move began — asks to merge. While the drag is live that frame wears the drop outline (FRAME-031). The dialog ([DEL-001](deletion.md)): title `Merge "<B>" into "<A>"?`, where B is the moved frame's document and A the target's, both through the 52-character truncation; body `Its N sections join the end of "<A>", and "<B>" is deleted. There is no undo.` (`Its 1 section joins…` for one); actions `Cancel · Merge documents` (dark).

FRAME-041 — Confirm: B's sections join the end of A in B's order, each with its answer; B's free blocks (above its first section) join the end of A's free blocks, and any other document-local blocks of B keep their place among B's sections ([OM-023](object-model.md)); B and its frame are deleted; A's frame grows to contain the rect where B's frame was dropped, and its members (FRAME-014). Everything stays where it was dropped. The merge, the move that led to it included, is on no undo stack: `⌘Z` afterwards reaches the step before it. Toast `Merged into "<A>"`. If B was open, A opens in its place, in the same layout ([DOC-030](documents.md)); if A was open, the page scrolls to the first new section and flashes every new one.

FRAME-042 — Cancel returns the frame and everything that moved with it to where the move began; nothing is saved and no undo step is pushed.

## Edge cases

FRAME-050 — A document saved without a frame, from before this rule, gets one the first time an owner or editor enters its canvas: drawn around its members as at compile (FRAME-011) and saved as that document's frame group. Two people doing so at once draw the same frame, and the later save wins ([ACCT-014](account-and-data.md)). A question found in two documents, saved before FRAME-001, keeps both sections until an act puts it into a document; that act takes it out of both.

FRAME-051 — Another person's member move, frame move or resize lands live: a frame move is a live gesture like a node move, and its contents move with it on your map as they do ([COLLAB-044](collaboration.md)). A frame selection is not shown to anyone else; presence outlines are for nodes and arrows ([COLLAB-042](collaboration.md)). A frame drag of yours whose document someone deletes meanwhile ends at once with no effect, and its contents return to where the move began.

FRAME-052 — Two people dropping one question into two different frames at the same moment: the first save stands; the second is refused by the server's one-section-per-question rule ([ACCT-054](account-and-data.md)), and that device takes the server's state ([ACCT-016](account-and-data.md)). The question's position is a separate field group and may stand where the second person dropped it, outside its frame; the next act that saves that document's frame grows it around the question.

FRAME-053 — The canvas's zoom to fit takes frames, tabs included, into the bounding box ([CANVAS-032](canvas.md)), and the document fit frames the document's frame ([DOC-030](documents.md)).

FRAME-054 — A frame smaller than 32 screen px on either axis, when selected, shows its outline only ([SEL-018](canvas-selection.md)); its tab never narrows below 48 screen px, so it can always be pressed.

FRAME-055 — Dropping a question into the frame of the document it already belongs to changes nothing but its position and shows no toast; dropping it onto open ground outside its frame takes it out of the document (FRAME-036).

## Out of scope

Frames drawn by hand or around anything but a document's questions; a resize that adds or removes questions: shapes still never contain other nodes, and moving a shape never moves the nodes on top of it ([canvas.md](canvas.md)). Frame styles, a frame's own color, nesting rules beyond FRAME-021, shrinking a frame to fit, and adding a question to a document by creating it inside a frame. Exact styles ([components.md](../design/components.md)); the dialog shell ([components-dialogs.md](../design/components-dialogs.md)).
