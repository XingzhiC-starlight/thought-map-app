# Thought Map — specification set

## Purpose

The complete, self-contained specification of Thought Map for a team that will build it from scratch, online-only, with an account needed only to open one's canvases elsewhere, on Supabase and hosted on Vercel, with live multi-person collaboration in shared canvases. This file maps the set, defines the vocabulary, and states the invariants that cut across files. Every other file follows one skeleton — purpose, worked example, behaviors, edge cases, out of scope — and every behavior is one ID'd, testable statement (`PREFIX-NNN — When…, the app…`), each rule living in exactly one file and cited by ID elsewhere. `tokens.json` is the one file that cannot carry the skeleton; its `$description` holds the same four parts. IDs: `INV-`.

## Worked example

Thought Map is a thinking tool. On an infinite canvas the user maps **questions** (yellow, peach, lilac or sage squares) beside free **shapes** and **arrows**. Selecting questions and pressing **Compile** creates a **document**: one numbered section per question, whose header IS the question's text and whose body IS the question's one **canonical answer**. On the map the document draws a **frame** around its questions; dropping a question into a frame adds it to that document, and a question belongs to one document at a time. The user writes answers under the headers (or pastes them back from an AI chat), adds more questions from the map by click or drag, or types `# ` on the page to mint a new question back onto the map. Many sealed **canvases** live in one-level **folders** on the **Canvases** page. Everything belongs to the user's account and saves as they work; a canvas can be shared with other people as editors or viewers, who then work in it together live, seeing each other's pointers and edits as they happen; the tagline is "Map the questions. Compile the answers."

## Map of files

| File | What it specifies | ID prefix |
|---|---|---|
| [product/object-model.md](product/object-model.md) | Nodes, edges, documents, blocks, canonical answers, canvases, folders, preferences; factory sizes | `OM-` |
| [product/workspace.md](product/workspace.md) | The Canvases page: launch, compass, tiles, create, drill-in, rename, menus | `WS-` |
| [product/workspace-organize.md](product/workspace-organize.md) | Reorder and move-to-folder by drag; the ordering math shared with menus | `WSO-` |
| [product/canvas.md](product/canvas.md) | Tool dock, flyouts, working setups, creation, node rendering rules, text editing, pan/zoom, settings, undo | `CANVAS-` |
| [product/canvas-selection.md](product/canvas-selection.md) | Selecting, moving, resizing, marks, the floating toolbar and style popovers, Convert and Compile entry | `SEL-` |
| [product/canvas-arrows.md](product/canvas-arrows.md) | Arrow creation, geometry, the arrow bar, insert shape, re-anchoring, bending | `ARROW-` |
| [product/canvas-clipboard.md](product/canvas-clipboard.md) | `⌘C`/`⌘V`: payload, Miro, external text | `CLIP-` |
| [product/canvas-snapping.md](product/canvas-snapping.md) | Alignment guides, equal spacing, dimension matching | `SNAP-` |
| [product/documents.md](product/documents.md) | Library and rail, library order and reorder, compile, membership and live link, open/close, page chrome, block rendering, page width and the room below | `DOC-` |
| [product/documents-editing.md](product/documents-editing.md) | Row menus, exact keyboard behavior, markdown triggers, minting, selecting across blocks, the selection bar, bold and highlight, page copy and paste, the page's undo | `EDIT-` |
| [product/document-frames.md](product/document-frames.md) | The frame each document draws on the map, one document per question, dropping questions into a frame and dragging them out, merging documents by dropping one frame onto another | `FRAME-` |
| [product/split-view.md](product/split-view.md) | Layout states, the editable map beside the document and the active side, add-to-document (toolbar chip, drag onto the page), the viewer's read-only map, member highlight | `SPLIT-` |
| [product/presentation.md](product/presentation.md) | The canvas's presentation: slides from a selection, default titles, the presentation view, presenting full screen, PNG and PDF download | `PRES-` |
| [product/deletion.md](product/deletion.md) | The end-of-question dialog (delete, convert), remove-from-document, emptied documents deleted with their last section, the dialog for a move that empties a document, document/canvas/folder deletion | `DEL-` |
| [product/keyboard.md](product/keyboard.md) | Every key, the complete Esc ladder, where shortcuts are inert | `KEY-` |
| [product/account-and-data.md](product/account-and-data.md) | Guests, sign-in and codes, moving a guest's canvases into an account, loading, the save model (per field group, version-guarded), live delivery, status word, failures, the pending store, sign-out, account deletion, schema proposal | `ACCT-` |
| [product/collaboration.md](product/collaboration.md) | Roles, the Share dialog, invites and joining, leaving and losing access, presence (strip, pointers, selections, caret bars), how remote changes land | `COLLAB-` |
| [design/system.md](design/system.md) | Quiet Ink: the design principles, the three color layers, type, elevation, the canvas | `SYS-` |
| [design/tokens.json](design/tokens.json) | Every color (day and night), paint swatch, collaborator ink, face, size, radius, shadow, duration, easing (W3C DTCG) | — |
| [design/grammar.md](design/grammar.md) | Radius inventory, the floating-chrome family, banned chrome, Signal and paint reservations, typography roles, copy conventions | `GRAM-` |
| [design/components.md](design/components.md) | Canvas and canvas chrome with exact styles; shape silhouettes; icon paths | `COMP-` |
| [design/components-document.md](design/components-document.md) | Library, rail, document pane, block rows, menus, selected rows, the selection bar, marks, the Full width switch, layout control | `CDOC-` |
| [design/components-workspace.md](design/components-workspace.md) | Workspace header, toggle, tiles, rows, menus, chip, marks | `CWS-` |
| [design/components-collab.md](design/components-collab.md) | Presence strip, initials, remote pointers and outlines, caret bars, the Share dialog's parts | `CCOL-` |
| [design/components-presentation.md](design/components-presentation.md) | Presentation view, sorter, stage, the slide page in slide units, presenting, downloads | `CPRS-` |
| [design/components-dialogs.md](design/components-dialogs.md) | Modal shell, sign-in screen, account dialog, status word, failure sentence, toast, account rows | `CDLG-` |
| [design/motion-and-copy.md](design/motion-and-copy.md) | Every timing and easing; every user-facing string verbatim | `MOTION-`, `COPY-` |
| [_extraction-notes.md](_extraction-notes.md) | Spec/code disagreements, NEW decisions for the owner, what was dropped, premise questions, fixes from prototype testing | `DIS-`, `NEW-`, `DROP-`, `PREM-`, `DETAIL-`, `FIX-` |

Suggested reading order for a builder: this file → object-model → account-and-data → collaboration → workspace → canvas → canvas-selection → canvas-arrows → documents → documents-editing → document-frames → split-view → presentation → deletion → keyboard → the design files alongside each product file → clipboard and snapping last.

## Glossary

- **Canvas** — one sealed workspace record: a map (nodes, arrows), its documents and canonical answers — the same for everyone in it — seen by each person through their own placement and view posture. **Canvases** is also the user-facing name of the workspace page.
- **Folder** — a one-level container of canvases on the workspace page.
- **World** — everything in the account: canvases, folders, preferences.
- **Node** — a canvas item; either a **question** (compiles) or a **shape** (never compiles). A **text node** is a shape born borderless and fill-less from the Text tool.
- **Ideator tool** — the dock tool, `Q`, that places a question; named for the Ideator app whose cards are imported as questions (NEW-77).
- **Palette** — the four question fills: Yellow, Peach, Lilac, Sage.
- **Working choice / working setup** — what the Ideator and Shape tools will create next: the color and kind (choice) and the remembered style and size (setup).
- **Edge / arrow** — a connection between two nodes bound to one **anchor** (left, right, top, bottom) at each end; **end A** is where the creating drag started, **end B** where it dropped.
- **Document** — a compiled page: free blocks and section markers in order.
- **Section** — a question's presence in a document: its **marker** (an `h1` block holding only the question's id) rendered as the question's text (the **header**) followed by its canonical answer.
- **Canonical answer** — the single body of paragraphs and list items a question owns, rendered in the one document it belongs to.
- **Document-local block** — a paragraph or list item owned by a document itself: a **free block** above the first section, or, in documents saved before NEW-59, a frozen copy left by the retired "Keep in documents" below it.
- **Membership** — a question's presence in a document; a question belongs to at most one document, with one section there.
- **Frame** — the rectangle a document draws on the map around its questions, named by its **tab**; it grows when a question joins, never follows a dragged member, and otherwise changes size only by hand.
- **Drop into a frame** — releasing a move with a question's center newly inside a frame, which puts the question into that frame's document.
- **Drag out of a frame** — releasing a move with a member question's center outside its own frame, which takes it out of that document.
- **Merge** — dropping one document's frame onto another's: its sections join the other document and it is deleted.
- **Archive** — the one document per canvas that archived questions are filed into, made by the first act that files one; otherwise an ordinary document.
- **Compile** — turn the selected questions into a new document in reading order, framed on the map, taking them out of any document they were in.
- **Mint** — create a question node from inside a document (`+ → Question` or `# `).
- **Live link** — header text = node text; section body = canonical answer; edits anywhere show everywhere.
- **Block selection** — whole rows of the page selected at once, tinted pale blue, acted on together ([EDIT-051](product/documents-editing.md)).
- **Selection bar** — the small strip above a selection on the page: Turn into, Bold, Highlight.
- **Marks** — bold and highlight on runs of body text, stored with the block's text; headers never carry them.
- **Page undo** — a document's own undo stack for everything done on its page, separate from the canvas's.
- **Room below** — the half-pane of empty space the page always keeps under its last row.
- **Full width** — a person's per-document switch that widens the full-document column to the pane.
- **Member highlight** — the selection-outline treatment on an open document's member questions; a highlight, not a selection.
- **Split layout** — an open document beside the map, both editable.
- **Active side** — in split layout, the map or the page, whichever you last worked on; undo and the other keys reach it.
- **Read-only map** — the map a viewer sees in every layout: pan and zoom only, marked by the `Viewing map` pill.
- **Presentation** — a canvas's one ordered list of slides, for showing its thinking step by step.
- **Slide** — one page of the presentation: a title over a chosen set of nodes and the arrows between them, always drawn as the map has them now.
- **Default title** — a slide's title while none is typed: its first question in reading order.
- **Presentation view** — the surface that replaces the canvas shell to sort, retitle, present and download slides.
- **Stacking order** — which node draws on top of which; changed by creation, paste, Bring to front and Send to back.
- **End-of-question dialog** — the one dialog for deleting a question or converting it to a shape; it names every section, answer and emptied document the act destroys.
- **Emptied document** — a document whose last section an act removes; it is deleted with that section ([DEL-025](product/deletion.md)).
- **Transient mark** — a mark that lives only inside a gesture. It is drawn in Signal blue (`accent` or `accent-line`) and told apart from persistent marks by dash and strength ([GRAM-013](design/grammar.md)). Older product files call it transient amber.
- **Screen-fixed** — a mark whose size is specified in screen pixels and divided by the zoom when drawn in the canvas.
- **Hairline** — the 1px ring inside every `shadow.*` step that edges floating chrome. It is never a CSS border.
- **Icon strip** — the dock, its flyouts, the floating toolbar and the page's selection bar. They share the one floating-chrome family ([GRAM-003](design/grammar.md)).
- **Status word** — `Saved` / `Saving…` / `Offline` (and `View only` for a viewer) after a small status dot, the only persistent trace of saving.
- **Owner / editor / viewer** — the three roles in a canvas: its one creator; a member who may change it; a member who may only look.
- **Shared / private** — a canvas with / without members or pending invites besides its owner.
- **Placement** — one person's own filing and view of a canvas: folder, order, last opened, posture. Never shared.
- **Presence** — the live, never-stored signs of other people in a canvas: initials, pointers, selection outlines, editing tags, caret bars.
- **Collaborator ink** — one of six reserved colors that marks one person's presence.
- **Field group** — the unit that saves and wins: e.g. a node's text, box, style, type or stacking order.
- **Version guard** — a write names the version it was based on; the server refuses it if another writer saved that group since.
- **Later save wins** — within one field group, the later save wins over every version its device had received; groups never block each other.

## Behaviors (global invariants)

INV-001 — Only question nodes compile; shapes and arrows never produce anything in a document ([OM-003](product/object-model.md)).

INV-002 — A question belongs to at most one document, with one section there; add-to-document is idempotent — member → jump, never duplicate — and adding a question that belongs to another document moves it ([OM-021](product/object-model.md), [FRAME-002](product/document-frames.md)).

INV-003 — One node, one header string, one answer, everywhere: the header IS the node's text and the body IS the canonical answer; only plain text crosses the link ([DOC-020](product/documents.md)).

INV-004 — Fill = the user's: the system attaches no meaning to any fill or opacity ([GRAM-016](design/grammar.md)).

INV-005 — A canvas is sealed: nothing crosses a canvas boundary and no surface aggregates across canvases ([OM-028](product/object-model.md)).

INV-006 — Ending a question's question-ness — deletion from either side, or question → shape conversion — is one act family behind one dialog that names what it destroys; a question's sections and answer never outlive it, a document never outlives its last section, and no answer ever rides latently on a shape ([DEL-010](product/deletion.md), [DEL-030](product/deletion.md)).

INV-007 — The map beside an open document is the same editable map as anywhere; its actions on the open document are Add to document and Remove from this document, each with entry points that never diverge in effect, and dropping a question into any document's frame works there as everywhere on the map ([FRAME-030](product/document-frames.md)). A viewer's map is the same renderer with editing disabled ([SPLIT-007](product/split-view.md), [SPLIT-014](product/split-view.md), [SPLIT-028](product/split-view.md)).

INV-008 — The member highlight dresses an open document's members in the selection outline and never coexists with a real selection ([SPLIT-030](product/split-view.md)).

INV-009 — Undo is per person and in memory, on two kinds of stack: the canvas's, for canvas acts — a drop into a frame included, with the memberships it changes — and each document's own, for everything done on its page — answers, memberships and mints included; `⌘Z` picks one by layout and, in split layout, by the side you last worked on; in full map it reaches the page's stack right after a document-chip act, so it always reverses what you just did. Neither reverts a change someone else saved since; the end-of-question dialog's node deletion or type change is one step on the canvas's stack, and the document and answer changes it makes are on neither ([CANVAS-038](product/canvas.md), [EDIT-080](product/documents-editing.md), [KEY-014](product/keyboard.md)).

INV-010 — No account is needed to start; a guest's canvases are never lost on the way to an account, whatever fails or closes in between; signed out of an account, only the sign-in screen renders; the browser never holds a copy of the user's world, only the changes the server has not yet confirmed, each leaving the browser once confirmed ([ACCT-001](product/account-and-data.md), [ACCT-007](product/account-and-data.md), [ACCT-036](product/account-and-data.md), [ACCT-037](product/account-and-data.md), [ACCT-070](product/account-and-data.md)).

INV-011 — Every change saves automatically, item by item and field group by field group; within a group the later save wins, but never over a version its device had not received; the account is the only store, and browser storage only holds changes on their way to it; every saved change reaches everyone in the canvas live ([ACCT-010](product/account-and-data.md), [ACCT-014](product/account-and-data.md), [ACCT-018](product/account-and-data.md)).

INV-012 — Row-level security, by canvas membership and role, is the privacy boundary; the server never interprets text or posture and enforces only roles, the version guard with its create key, one section per question per canvas, and one arrow per anchor pair; there is no telemetry anywhere ([ACCT-051](product/account-and-data.md), [ACCT-054](product/account-and-data.md)).

INV-013 — No instructional chrome, ever; the quiet hints are an exhaustive list; Signal blue marks system state only and never user content; nothing takes a radius outside the inventory ([GRAM-002](design/grammar.md), [GRAM-008](design/grammar.md), [GRAM-013](design/grammar.md)).

INV-014 — Every count, name and sentence the user sees is in [motion-and-copy.md](design/motion-and-copy.md) verbatim; "Canvases", never "homepage".

INV-015 — A new guest, and a first sign-in to an empty account, sees an empty workspace with only the create tile; a fresh canvas is born blank; no demo content ever ships ([WS-002](product/workspace.md), [OM-038](product/object-model.md)).

INV-018 — Collaboration never takes control from the person at the keyboard: a remote change never interrupts a gesture or the field being typed in, never enters or clears their undo stacks, and their undo never reverts anyone else's change ([COLLAB-051](product/collaboration.md), [COLLAB-052](product/collaboration.md), [CANVAS-040](product/canvas.md)).

INV-019 — Shared content is the same for everyone in a canvas; placement, posture, folders and preferences are each person's own and never seen by anyone else ([OM-027](product/object-model.md), [ACCT-026](product/account-and-data.md)).

INV-020 — A slide never owns map content: it names nodes and shows them as they are now; nothing done on a slide changes the map, and nothing done on the map changes which nodes a slide names ([OM-043](product/object-model.md), [PRES-003](product/presentation.md)).

INV-021 — Every document has exactly one frame on its canvas's map. It grows to hold a question that joins, and otherwise changes size only by hand; a member whose center leaves it on a move leaves the document. A frame is not a node: it never compiles, takes no arrows, is never copied and never shows on a slide ([FRAME-010](product/document-frames.md), [FRAME-014](product/document-frames.md)).

## Edge cases

INV-016 — Where two files could both claim a rule, the product file owns the behavior and the design file owns the pixels; the pair cite each other by ID.

INV-017 — Where the prototype's documentation and its code disagreed, these specs state the documentation's behavior and the disagreement is listed in [_extraction-notes.md](_extraction-notes.md) for triage.

## Out of scope

Export and import of canvases or the account (a presentation's slides download as PNG and PDF, [PRES-060](product/presentation.md)), offline use beyond the pending store, character-level merging of concurrent typing in one block, public or link sharing and publishing, comments and notifications beyond the invitation email, ownership transfer, images, search, mobile and touch input, billing, telemetry, the development process and test tooling of the prototype.
