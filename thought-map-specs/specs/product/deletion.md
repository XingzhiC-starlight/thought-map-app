# Deletion and conversion

## Purpose

Every act that destroys or detaches content: the end-of-question dialog shared by deleting a question and converting a question to a shape (with its "Keep in documents" choice over the written material), removing a section from one document, deleting a document, a canvas, or a folder, and leaving a shared canvas. Account deletion is in [account-and-data.md](account-and-data.md). IDs: `DEL-`.

## Worked example

Mei selects "Can a memory be edited after the fact?" on the map and presses Delete. A dialog opens: `Delete this question?` — "The question node and 2 arrows are removed from the map. Its section is removed from all 2 documents named below, and its written answer is destroyed — there is no undo across documents. “Keep in documents” removes the node from the map but leaves each section behind as plain text…" Two bordered rows list "Retrieval notes · 1 SECTION · WRITTEN" and "Why do we remember…· 1 SECTION · WRITTEN". She chooses `Keep in documents`: the node and its arrows vanish, and in both documents the header becomes an ordinary paragraph followed by her written paragraphs, now independent copies. Later, from a section's `⋮` she picks `Remove from this document` on another question: the section leaves that document silently, the node and its answer untouched.

## Behaviors

### The shared dialog shell

DEL-001 — Every confirmation uses one modal shell ([CDLG-001](../design/components-dialogs.md)): 430px wide, hairline border, over a scrim. Esc, a mousedown on the scrim, and `Cancel` all dismiss it with no effect. Equal-weight actions render white with a hairline; the confirming act renders dark.

DEL-002 — Affected documents render as bordered rows: the document name, then `N SECTION` / `N SECTIONS` counting the sections at stake in that document, with ` · WRITTEN` appended when any of those questions' canonical answers holds non-whitespace text.

### The end-of-question dialog: deleting questions

DEL-010 — Triggers: `Delete` or `⌫` on a canvas selection containing at least one question; a section header's `⋮ → Delete question…`; Backspace at the start of an emptied header ([EDIT-014](documents-editing.md)). The dialog concerns the questions in the selection; shapes in the same selection are deleted along with them on confirm.

DEL-011 — Title: `Delete this question?` for one question, `Delete N questions?` for several.

DEL-012 — Body, assembled from these fragments in order. First sentence: `The question node` (one) or `All N question nodes` (several), then ` and N arrow` / ` and N arrows` when N arrows touch the questions (omitted when none), then ` is` (one question, no arrows) or ` are` (otherwise), then ` removed from the map.` Then, when no document contains any of them: ` No document contains it.` / ` No document contains them.` — or, when a written answer exists: ` No document contains it, but it holds a written answer — deleting destroys the answer too.` / ` No document contains them, but W hold written answers — deleting destroys those too.` (W = how many have written answers). When documents contain them: ` Its section is` / ` Their sections are`, then ` removed from the 1 document named below` / ` removed from all D documents named below`, then — when any answer is written — `, and its written answer is destroyed — there is no undo across documents.` / `, and their written answers are destroyed — there is no undo across documents.`, else `.`; then ` “Keep in documents” removes the node from the map but leaves each section behind as plain text — header and answer become ordinary text blocks, independent in each document from then on.` (`the nodes` for several).

DEL-013 — Actions: with memberships `Cancel · Keep in documents · Delete everywhere` (Delete everywhere dark); with no memberships `Cancel · Delete question` / `Delete questions` (dark). The invisible latent answer's destruction is always named in the body.

DEL-014 — Delete everywhere: the nodes, every arrow touching them, their section markers in every document, and their canonical answers are destroyed. The canvas change (nodes and arrows) is one undo step; the document and answer changes are not undoable. Numbering closes the gaps. Toast `Deleted everywhere`.

DEL-015 — Keep in documents: the nodes and their arrows go; in every member document each section marker becomes a paragraph holding the question's text (`Untitled question` when empty), keeping the marker's block id, followed by fresh-id copies of the canonical answer's blocks — document-local text, independent in each document from then on; the canonical answer is destroyed. Toast `Question deleted — write-ups kept as plain text`.

DEL-016 — Shapes and arrows delete without confirmation ([SEL-036](canvas-selection.md), [ARROW-021](canvas-arrows.md)). Deleting any node also takes it off the slides that show it, which is never named in a dialog: a slide holds nothing written but its title ([PRES-070](presentation.md)). A slide itself deletes without confirmation ([PRES-031](presentation.md)).

### Removing a section from one document

DEL-020 — "Remove from this document" is non-destructive by construction and therefore never confirmed: the section marker leaves this document only; the node, its canonical answer and its arrows are untouched; numbering closes the gap. It is one step on the page's undo stack ([EDIT-080](documents-editing.md)). Toast `Removed from "<name>"` (the document name through the 52-character truncation). Exactly two affordances, identical in effect: the section header's `⋮` entry ([EDIT-005](documents-editing.md)) and the section popover of the floating toolbar's `Section 0N ▾` chip ([SPLIT-017](split-view.md)). The outline rail is not one.

DEL-021 — A question removed from its last document keeps its canonical answer latent ([OM-025](object-model.md)).

### Converting a question to a shape

DEL-030 — Requesting question → shape conversion ([SEL-033](canvas-selection.md)) opens the end-of-question dialog when any of the questions has at least one membership OR a written canonical answer; a pristine question — no memberships, no written answer — converts directly (DEL-033) with no dialog.

DEL-031 — Title: `Convert this question to a shape?` / `Convert N questions to shapes?`. Body: `The node keeps its look but loses its badge and stops compiling.` / `The nodes keep their look but lose their badges and stop compiling.` Then, with no memberships (so a written answer exists): ` No document contains it, but it holds a written answer — converting destroys the answer. A shape carries no answer.` / ` No document contains them, but W hold written answers — converting destroys those. A shape carries no answer.` With memberships: ` It appears in ` / ` They appear in `, then `the 1 document named below — ` / `the D documents named below — `, then `“Convert to shape” removes its section` / `“Convert to shapes” removes their sections`, then — when any answer is written — `, and destroys its written answer — there is no undo across documents.` / `, and destroys their written answers — there is no undo across documents.`, else `; numbering closes the gap.`; then ` “Keep in documents” converts the node but leaves each section behind as plain text — header and answer become ordinary text blocks, independent in each document from then on.` (`the nodes` for several). Rows use DEL-002.

DEL-032 — Actions: with memberships `Cancel · Keep in documents · Convert to shape` / `Convert to shapes` (dark); with no memberships `Cancel · Convert to shape` / `Convert to shapes` (dark).

DEL-033 — Effect, every branch: the node's `type` becomes `shape`, keeping its look (fill, text, text color, size, position, square kind), its arrows and its text; the badge goes and the node stops compiling. Keep in documents materializes frozen copies per document exactly as DEL-015; the confirming act strips its sections from every document. The canonical answer is ALWAYS destroyed — no answer ever rides latently on a shape. The type change is one undo step; the document and answer changes are not undoable.

DEL-034 — Toasts: Keep with memberships `Converted — write-ups kept as plain text in N document` / `… in N documents`; destroy with memberships `Converted — sections removed from N document` / `… from N documents`; no memberships but a written answer `Now a shape — answer discarded`; the direct pristine path `Now a shape — badge off, no longer compiles` for one, `N questions are now shapes` for several.

### Deleting a document

DEL-050 — The library row's `⋮ → Delete…` opens the dialog `Delete "<name>"?` (the name through the 52-character truncation) with the body `The document is destroyed. The questions and their written answers stay on the map, untouched.` and actions `Cancel · Delete document` (dark).

DEL-051 — Confirm destroys the document; canonical answers survive (a question losing its last membership goes latent, silently). If the document was open it closes, the library expands and the member highlight freezes ([SPLIT-034](split-view.md)). Toast `Document deleted`. Not undoable.

### Deleting a canvas

DEL-040 — A canvas's `⋮ → Delete…` on the workspace page — offered to its owner only ([WS-024](workspace.md)) — always opens the dialog, an empty canvas included. Title `Delete "<name>"?` (name through the 52-character truncation; "Untitled canvas" when empty).

DEL-041 — Body: let parts be the non-zero items among `N question` / `N questions`, `N shape` / `N shapes`, `N arrow` / `N arrows` joined by `, `, and D the document count. Empty map and no documents: `The canvas is empty — nothing is on its map and no documents were compiled from it.` Map content and no documents: `Its map — <parts> — is destroyed. No documents were compiled from it.` Documents present: `Its map — <parts> — is destroyed, and the 1 document compiled from it, named below, is destroyed with every write-up. There is no undo.` / `… and all D documents compiled from it, named below, are destroyed with every write-up. There is no undo.` (with an empty map the dashes and parts are replaced by a single space: `Its map is destroyed, and …`). When the canvas is shared, one more sentence goes before the closing `There is no undo.` (or at the end when there is none): ` It is also destroyed for the 1 person it is shared with.` / ` It is also destroyed for the N people it is shared with.`, counting members and pending invites; with documents present the order is the documents clause, this sentence, then ` There is no undo.`

DEL-042 — Rows (DEL-002) list every document of the canvas with its total section count and ` · WRITTEN` when any of its member questions' answers holds text. Actions `Cancel · Delete canvas` (dark).

DEL-043 — Confirm destroys the canvas record and everything inside it — map, documents, canonical answers and the presentation's slides (the canvas is sealed, so nothing can go latent). If it was the last-open canvas the launch target clears ([WS-031](workspace.md)). Toast `Canvas deleted`. Not undoable. In a shared canvas it is destroyed for everyone, live ([COLLAB-020](collaboration.md)), and pending invites are withdrawn.

### Deleting a folder

DEL-045 — A folder's `⋮ → Delete…`: when the folder holds canvases, the dialog `Delete "<name>"?` with body `Its 1 canvas moves back to Canvases. No maps or documents are touched.` / `Its N canvases move back to Canvases. No maps or documents are touched.` and actions `Cancel · Delete folder` (dark). Confirm releases the canvases to the root ([WSO-021](workspace-organize.md)) and toasts `Folder deleted — N canvases back at Canvases` (`1 canvas`). An EMPTY folder deletes with no dialog and, as the one deletion without one, still leaves a trace: toast `Folder deleted`.

### Leaving a shared canvas

DEL-046 — `Leave…` on a canvas the user is an editor or viewer of (the tile or row menu, [WS-024](workspace.md)), and `Leave canvas…` in the Share dialog ([COLLAB-018](collaboration.md)), open the dialog `Leave "<name>"?` with the body `You lose access to its map and documents. Nothing in it changes for anyone else, and <owner name> can invite you again.` and the actions `Cancel · Leave canvas` (dark).

DEL-047 — Confirm removes the user's membership and placement: the canvas leaves their Canvases page, the people in it see them leave, and nothing of its content changes. If the user was inside it, they return to the Canvases page at the root. Toast `Left "<name>"`. Not undoable; only a new invite brings it back.

## Edge cases

DEL-060 — Backspace on an emptied header opens the dialog even when the question is a member of only this document; Cancel leaves the empty header in place.

DEL-061 — A dialog whose subject someone else changes while it is open keeps the counts and rows it opened with; its confirm acts on what exists at that moment, and a subject deleted entirely by someone else closes the dialog with no effect ([COLLAB-051](collaboration.md), [COLLAB-053](collaboration.md)). Dialogs are never persisted.

DEL-062 — Deleting questions whose arrows connect to each other counts each arrow once.

DEL-063 — `⌘Z` after Delete everywhere or Keep in documents restores the nodes and arrows on the canvas but not their memberships or answers; the restored questions are unanswered non-members.

DEL-064 — In a shared canvas an editor's deletions and conversions destroy for everyone, through the same dialogs; the dialogs name the documents at stake, not the people ([COLLAB-064](collaboration.md)).

## Out of scope

Styles of the shell, rows and buttons ([components-dialogs.md](../design/components-dialogs.md)); account deletion ([account-and-data.md](account-and-data.md)).
