# Deletion and conversion

## Purpose

Every act that destroys or detaches content: the end-of-question dialog shared by deleting a question and converting a question to a shape, removing a section from one document, the rule that a document left with no sections is deleted with them, the dialog for an act that moves a document's last questions to another, deleting a document, a canvas, or a folder, and leaving a shared canvas. Account deletion is in [account-and-data.md](account-and-data.md). IDs: `DEL-`.

## Worked example

Mei selects "Can a memory be edited after the fact?" on the map and presses Delete. A dialog opens: `Delete this question?` — "The question node and 2 arrows are removed from the map. Its section is removed from the 1 document named below, and its written answer is destroyed — there is no undo across documents. The 1 document left with no sections, marked below, is deleted too." One bordered row lists "Retrieval notes · 1 SECTION · WRITTEN · DOCUMENT DELETED". She presses `Delete everywhere`: the node and its arrows vanish, and "Retrieval notes", whose only question this was, leaves the library and its frame leaves the map. The toast says `Deleted everywhere — 1 emptied document deleted`. Later, from a section's `⋮` she picks `Remove from this document` on another question: the section leaves that document silently, the node and its answer untouched. When she tries the same on a document's one remaining section, a dialog asks first: `Delete "Sleep and recall"?` — removing the last section deletes the document.

## Behaviors

### The shared dialog shell

DEL-001 — Every confirmation uses one modal shell ([CDLG-001](../design/components-dialogs.md)): 430px wide, hairline border, over a scrim. Esc, a mousedown on the scrim, and `Cancel` all dismiss it with no effect. Equal-weight actions render white with a hairline; the confirming act renders dark.

DEL-002 — Affected documents render as bordered rows: the document name, then `N SECTION` / `N SECTIONS` counting the sections at stake in that document, with ` · WRITTEN` appended when any of those questions' canonical answers holds non-whitespace text. When the act leaves that document with no sections, so that it is deleted too (DEL-025), the note ends with ` · DOCUMENT DELETED`, preceded by ` · OWN TEXT` when the document's own blocks — free blocks and any other document-local text ([OM-023](object-model.md)) — hold non-whitespace text.

### The end-of-question dialog: deleting questions

DEL-010 — Triggers: `Delete` or `⌫` on a canvas selection containing at least one question; a section header's `⋮ → Delete question…`; Backspace at the start of an emptied header ([EDIT-014](documents-editing.md)). The dialog concerns the questions in the selection; shapes in the same selection are deleted along with them on confirm.

DEL-011 — Title: `Delete this question?` for one question, `Delete N questions?` for several.

DEL-012 — Body, assembled from these fragments in order. First sentence: `The question node` (one) or `All N question nodes` (several), then ` and N arrow` / ` and N arrows` when N arrows touch the questions (omitted when none), then ` is` (one question, no arrows) or ` are` (otherwise), then ` removed from the map.` Then, when no document contains any of them: ` No document contains it.` / ` No document contains them.` — or, when a written answer exists: ` No document contains it, but it holds a written answer — deleting destroys the answer too.` / ` No document contains them, but W hold written answers — deleting destroys those too.` (W = how many have written answers). When documents contain them: ` Its section is` / ` Their sections are`, then ` removed from the 1 document named below` / ` removed from all D documents named below`, then — when any answer is written — `, and its written answer is destroyed — there is no undo across documents.` / `, and their written answers are destroyed — there is no undo across documents.`, else `.`; then, when the act leaves E ≥ 1 of those documents with no sections (DEL-025): ` The 1 document left with no sections, marked below, is deleted too.` / ` The E documents left with no sections, marked below, are deleted too.`

DEL-013 — Actions: with memberships `Cancel · Delete everywhere` (dark); with no memberships `Cancel · Delete question` / `Delete questions` (dark). There is no choice to keep the written material: a question's sections and answer never outlive it. The invisible latent answer's destruction is always named in the body.

DEL-014 — Delete everywhere: the nodes, every arrow touching them, their section markers, and their canonical answers are destroyed, and every document left with no sections is deleted (DEL-025). The canvas change (nodes and arrows) is one undo step; the document and answer changes are not undoable. Numbering closes the gaps. Toast `Deleted everywhere`, or, when documents were deleted, `Deleted everywhere — 1 emptied document deleted` / `Deleted everywhere — E emptied documents deleted`.

DEL-015 — Retired with "Keep in documents" ([NEW-59](../_extraction-notes.md)). No act leaves a question's section behind as document-local text any more.

DEL-016 — Shapes and arrows delete without confirmation ([SEL-036](canvas-selection.md), [ARROW-021](canvas-arrows.md)). Deleting any node also stops it showing on the slides that name it, which is never named in a dialog: a slide holds nothing written but its title ([PRES-070](presentation.md)). A slide itself deletes without confirmation ([PRES-031](presentation.md)).

### Removing a section from one document

DEL-020 — "Remove from this document" on any section but the document's last is non-destructive by construction and therefore never confirmed: the section marker leaves this document only; the node, its canonical answer and its arrows are untouched, and the node stays where it stands, inside the document's frame or not, which keeps its size ([FRAME-015](document-frames.md), [FRAME-035](document-frames.md)); numbering closes the gap. It is one step on the page's undo stack ([EDIT-080](documents-editing.md)). Toast `Removed from "<name>"` (the document name through the 52-character truncation). Exactly two affordances, identical in effect: the section header's `⋮` entry ([EDIT-005](documents-editing.md)) and the section popover of the floating toolbar's `Section 0N ▾` chip ([SPLIT-017](split-view.md)). The outline rail is not one.

DEL-021 — A question removed from its document keeps its canonical answer latent ([OM-025](object-model.md)).

DEL-022 — "Remove from this document" on the document's last section, from either affordance of DEL-020, asks first, because it deletes the document (DEL-025). It opens the dialog `Delete "<name>"?` (the name through the 52-character truncation) with the body `This is its last section, so removing it deletes the document. The question and its written answer stay on the map, untouched.`, then ` Its own text is destroyed with it.` when the document's own blocks hold non-whitespace text, then ` There is no undo.`, and the actions `Cancel · Delete document` (dark). Confirm deletes the document as DEL-051, toast `Document deleted`; the question keeps its answer latent (DEL-021). Cancel leaves the section and the document as they were. The act is on no undo stack.

DEL-023 — Undo and redo never empty a document, on the page's stack and the canvas's alike: a step whose write-back would remove a document's last section — undoing the add or the mint of the one section left, or a drop into a frame whose other sections have since been removed ([FRAME-032](document-frames.md)), say — is dropped like a step with nothing left to apply, and the next step is undone in the same press ([EDIT-082](documents-editing.md), [CANVAS-040](canvas.md)).

### Documents left with no sections

DEL-025 — A document never has zero sections. Every act that removes a document's last section deletes the document with it: Delete everywhere (DEL-014), converting to shapes (DEL-033), removing its last section from the page (DEL-022), and moving its last questions into another document (DEL-029); deleting a canvas deletes all of its documents anyway (DEL-043). It holds whether the sections go in one act or over several: the act that takes the last one deletes the document. The document's own blocks go with it.

DEL-026 — A document deleted this way is gone exactly as in DEL-051: its row leaves the library; if it was open it closes, the library expands and the member highlight freezes ([SPLIT-034](split-view.md)); anyone else with it open sees it close ([COLLAB-053](collaboration.md)). Nothing brings it back — `⌘Z` after the act restores only what the canvas's stack holds (DEL-063).

DEL-027 — Which documents go is decided when the act lands, not when its dialog opened (DEL-061): a document that gained a section in the meantime survives, and one that lost its other sections in the meantime goes. The devices also check what they receive: every owner or editor device in the canvas that receives a change leaving a document with no sections deletes that document. So two people who each remove one of a document's last two sections at the same moment still delete it, though neither device saw the document empty when it saved. When several devices delete the same document, the first deletion stands and the others are refused as writes to a deleted item ([ACCT-013](account-and-data.md)), silently and with no effect.

DEL-028 — A document that already holds zero sections, saved before this rule existed, is left as it is: its row shows `0 SECTIONS`, and it is deleted from the library like any other (DEL-050).

DEL-029 — An act that puts questions into a document — a drop into a frame, compile, the toolbar's document chip or a drop on the page ([FRAME-002](document-frames.md)) — and would leave one or more of their old documents with no sections asks first. Title: `Delete "<name>"?` for one emptied document (its name through the 52-character truncation), `Delete E documents?` for several. Body: `Moving its last question to "<target>" leaves it with no sections, so it is deleted.` / `Moving their last questions to "<target>" leaves them with no sections, so they are deleted.`, where target is the receiving document's name through the same truncation — for compile, the name the new document will take ([DOC-013](documents.md)); then ` Its own text is destroyed with it.` / ` Their own text is destroyed with them.` when any of them holds non-whitespace own text; then ` There is no undo.` Rows (DEL-002) list each emptied document. Actions `Cancel · Move and delete` (dark). Confirm completes the act and deletes the emptied documents as DEL-026 describes; Cancel leaves everything as it was before the act ([FRAME-003](document-frames.md)). The deletion is on no undo stack.

### Converting a question to a shape

DEL-030 — Requesting question → shape conversion ([SEL-033](canvas-selection.md)) always opens the convert variant of the end-of-question dialog, a pristine question included — one with no memberships and no written answer — so no question becomes a shape without a warning.

DEL-031 — Title: `Convert this question to a shape?` / `Convert N questions to shapes?`. Body: `The node keeps its look but loses its badge and stops compiling — a shape can never be added to a document.` / `The nodes keep their look but lose their badges and stop compiling — a shape can never be added to a document.` A pristine conversion says nothing more. With no memberships but a written answer: ` No document contains it, but it holds a written answer — converting destroys the answer. A shape carries no answer.` / ` No document contains them, but W hold written answers — converting destroys those. A shape carries no answer.` With memberships: ` It appears in ` / ` They appear in `, then `the 1 document named below — ` / `the D documents named below — `, then `converting removes its section` / `converting removes their sections`, then — when any answer is written — `, and destroys its written answer — there is no undo across documents.` / `, and destroys their written answers — there is no undo across documents.`, else `; numbering closes the gap.`; then the emptied-documents sentence of DEL-012 when the act leaves any document with no sections. Rows use DEL-002.

DEL-032 — Actions, every branch: `Cancel · Convert to shape` / `Convert to shapes` (dark).

DEL-033 — Effect, every branch: the node's `type` becomes `shape`, keeping its look (fill, text, text color, size, position, square kind), its arrows and its text; the badge goes and the node stops compiling. Its section leaves its document, and a document left with no sections is deleted (DEL-025). The canonical answer is ALWAYS destroyed — no answer ever rides latently on a shape. The type change is one undo step; the document and answer changes are not undoable.

DEL-034 — Toasts: with memberships `Converted — sections removed from N document` / `… from N documents`, with `, 1 emptied document deleted` / `, E emptied documents deleted` appended when documents were deleted; no memberships but a written answer `Now a shape — answer discarded`; pristine `Now a shape — badge off, no longer compiles` for one, `N questions are now shapes` for several.

### Deleting a document

DEL-050 — The library row's `⋮ → Delete…`, and `Delete` or `⌫` with the document's frame selected ([FRAME-025](document-frames.md)), open the dialog `Delete "<name>"?` (the name through the 52-character truncation) with the body `The document and its frame are destroyed. The questions and their written answers stay on the map, untouched.` and actions `Cancel · Delete document` (dark).

DEL-051 — Confirm destroys the document and its frame; canonical answers survive (a question losing its membership goes latent, silently). If the document was open it closes, the library expands and the member highlight freezes ([SPLIT-034](split-view.md)). Toast `Document deleted`. Not undoable.

### Deleting a canvas

DEL-040 — A canvas's `⋮ → Delete…` on the workspace page — offered to its owner only ([WS-024](workspace.md)) — always opens the dialog, an empty canvas included. Title `Delete "<name>"?` (name through the 52-character truncation; "Untitled canvas" when empty).

DEL-041 — Body: let parts be the non-zero items among `N question` / `N questions`, `N shape` / `N shapes`, `N arrow` / `N arrows` joined by `, `, and D the document count. Empty map and no documents: `The canvas is empty — nothing is on its map and no documents were compiled from it.` Map content and no documents: `Its map — <parts> — is destroyed. No documents were compiled from it.` Documents present: `Its map — <parts> — is destroyed, and the 1 document compiled from it, named below, is destroyed with every write-up. There is no undo.` / `… and all D documents compiled from it, named below, are destroyed with every write-up. There is no undo.` (with an empty map the dashes and parts are replaced by a single space: `Its map is destroyed, and …`). When the canvas is shared, one more sentence goes before the closing `There is no undo.` (or at the end when there is none): ` It is also destroyed for the 1 person it is shared with.` / ` It is also destroyed for the N people it is shared with.`, counting members and pending invites; with documents present the order is the documents clause, this sentence, then ` There is no undo.`

DEL-042 — Rows (DEL-002) list every document of the canvas with its total section count and ` · WRITTEN` when any of its member questions' answers holds text. Actions `Cancel · Delete canvas` (dark).

DEL-043 — Confirm destroys the canvas record and everything inside it — map, documents, canonical answers and the presentation's slides (the canvas is sealed, so nothing can go latent). If it was the last-open canvas the launch target clears ([WS-031](workspace.md)). Toast `Canvas deleted`. Not undoable. In a shared canvas it is destroyed for everyone, live ([COLLAB-020](collaboration.md)), and pending invites are withdrawn.

### Deleting a folder

DEL-045 — A folder's `⋮ → Delete…`: when the folder holds canvases, the dialog `Delete "<name>"?` with body `Its 1 canvas moves back to Canvases. No maps or documents are touched.` / `Its N canvases move back to Canvases. No maps or documents are touched.` and actions `Cancel · Delete folder` (dark). Confirm releases the canvases to the root ([WSO-021](workspace-organize.md)) and toasts `Folder deleted — N canvases back at Canvases` (`1 canvas`). An EMPTY folder deletes with no dialog, like shapes, arrows, blocks and slides (DEL-016), and still leaves a trace: toast `Folder deleted`.

### Leaving a shared canvas

DEL-046 — `Leave…` on a canvas the user is an editor or viewer of (the tile or row menu, [WS-024](workspace.md)), and `Leave canvas…` in the Share dialog ([COLLAB-018](collaboration.md)), open the dialog `Leave "<name>"?` with the body `You lose access to its map and documents. Nothing in it changes for anyone else, and <owner name> can invite you again.` and the actions `Cancel · Leave canvas` (dark).

DEL-047 — Confirm removes the user's membership and placement: the canvas leaves their Canvases page, the people in it see them leave, and nothing of its content changes. If the user was inside it, they return to the Canvases page at the root. Toast `Left "<name>"`. Not undoable; only a new invite brings it back.

## Edge cases

DEL-060 — Backspace on an emptied header opens the dialog; Cancel leaves the empty header in place.

DEL-061 — A dialog whose subject someone else changes while it is open keeps the counts and rows it opened with; its confirm acts on what exists at that moment, and a subject deleted entirely by someone else closes the dialog with no effect ([COLLAB-051](collaboration.md), [COLLAB-053](collaboration.md)). Dialogs are never persisted.

DEL-062 — Deleting questions whose arrows connect to each other counts each arrow once.

DEL-063 — `⌘Z` after Delete everywhere or a conversion restores the nodes and arrows on the canvas (or the question type) but not their memberships, their answers or any document deleted with them; the restored questions are unanswered non-members.

DEL-064 — In a shared canvas an editor's deletions and conversions destroy for everyone, through the same dialogs; the dialogs name the documents at stake, not the people ([COLLAB-064](collaboration.md)).

## Out of scope

Styles of the shell, rows and buttons ([components-dialogs.md](../design/components-dialogs.md)); account deletion ([account-and-data.md](account-and-data.md)).
