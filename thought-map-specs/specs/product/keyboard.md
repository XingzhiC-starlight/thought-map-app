# Keyboard

## Purpose

Every keyboard behavior in one place: which keys do what, where they are inert, and the complete Esc ladder across the workspace page, the canvas, the document and dialogs. Other files refer to these IDs rather than restating keys. IDs: `KEY-`.

## Worked example

Mei has "Retrieval notes" open in full-map layout with a Fill popover open. She presses Esc: the popover closes. Esc again: the selection clears. Esc again: the layout steps to split. She clicks a question on the map beside the page and presses Esc: the selection clears. Esc again: the document closes and the library expands. She selects two nodes on the plain canvas; Esc clears them. On the workspace page, inside a folder with a tile menu open, Esc closes the menu, then Esc steps back to the root, then Esc does nothing at all.

## Behaviors

### Where shortcuts apply

KEY-001 — Every shortcut below is inert while a text field or textarea has focus (node editor, header, body block, title, rename inputs, the email field); the field handles its own keys. The exceptions are KEY-002 and the page keys: KEY-014 and KEY-016 in the page's headers, body blocks and title; KEY-015 and KEY-030 in its headers and body blocks; KEY-029 in its body blocks.

KEY-002 — While a dialog is open, Esc dismisses it (with the dialog's cancel semantics, [DEL-001](deletion.md)) even from a focused field, and every other shortcut is inert. With a menu open inside the dialog (the Share dialog's role menu), Esc closes that menu first ([COLLAB-066](collaboration.md)).

KEY-003 — Mutating shortcuts (tools, undo, redo, select all, delete, paste, restack) act on the map only while the canvas is editable ([SPLIT-001](split-view.md)) and, in split layout, the map is the active side ([SPLIT-011](split-view.md)); with the page active they do what the page does with them or nothing, and never touch the map ([SPLIT-012](split-view.md)). For a viewer ([COLLAB-003](collaboration.md)) the canvas is never editable: on the read-only map they are consumed without effect in every layout, the tool keys and `⌘A` simply ignored; `[`, `]`, Esc and the wheel still work.

### The Esc ladder

KEY-010 — Inside a canvas, one Esc press does exactly the first applicable rung and nothing more: (1) an open dialog closes (KEY-002); (2) an open floating-toolbar popover (the section popover included, [SPLIT-018](split-view.md)), block insert or action menu, the selection bar's Turn into menu, library menu, MAP SETTINGS popover, or dock flyout closes; (3) a block selection on the page clears, and the selection bar with it ([EDIT-052](documents-editing.md)); (4) with a document open in split or full-map layout and a node, arrow or frame selection on the map or a creation tool armed, the tool returns to Select and the node, arrow and frame selections clear; (5) with a document open in full-document or full-map layout, the layout returns to split; (6) with a document open in split layout, the document closes and the library expands (browse); (7) with no document open, the tool returns to Select and the node, arrow and frame selections clear. The ladder never exits the canvas. With the presentation view open ([PRES-022](presentation.md)) the ladder is its own: (1) an open slide menu closes; (2) the view closes, back to the shell exactly as it was. While presenting, Esc ends presenting and nothing more ([PRES-053](presentation.md)).

KEY-011 — On the workspace page, Esc closes an open dialog; with none it: (1) closes the account menu; else (2) closes an open tile menu; else (3) cancels an in-place rename (reverting); else (4) steps a folder view back to the root; at the root it is unbound. Every other shortcut is inert on the workspace page.

KEY-012 — Esc while a creation tool is armed: with its flyout open, the flyout closes and the tool stays armed (rung 2); otherwise the tool returns to Select (rung 4 in split or full-map layout, rung 7 with no document open).

### Tools and canvas

KEY-013 — `V`, `Q`, `S`, `T` (no modifier) arm Select, Ideator, Shape, Text with their current working choices and close any flyout, never opening one ([CANVAS-004](canvas.md)); `Q`, `S` and `T` also clear the selection, `V` keeps it ([CANVAS-048](canvas.md)).

KEY-014 — `⌘Z` undoes and `⇧⌘Z` redoes (`Ctrl` on non-Mac keyboards is accepted wherever `⌘` is written). With focus in the page's headers, body blocks or title, or in no field at all, they act on the active side's stack; in every other field — the node editor, every rename input, the slide title, the email and invite fields — they are the field's native undo (KEY-001). The active side's stack is: in full-document layout, the open document's page stack ([EDIT-080](documents-editing.md)); in split layout, the page's stack while the page is the active side and the canvas's ([CANVAS-038](canvas.md)) while the map is ([SPLIT-011](split-view.md)); in full map, the canvas's, except right after the document chip or `Remove from this document`, when they reach the hidden page's stack until the next pointer-down on the map or the next step on the canvas's stack (SPLIT-011); with no document open, the canvas's. For a viewer both are inert everywhere.

KEY-015 — `⌘A` selects all nodes ([SEL-004](canvas-selection.md)); with the caret in the page's headers or body blocks it selects the row's text, then every row ([EDIT-059](documents-editing.md)).

KEY-016 — `⌘C` copies the selected nodes and the arrows between them; `⌘V` pastes ([canvas-clipboard.md](canvas-clipboard.md)). With the caret or a selection on the page, `⌘C`, `⌘X` and `⌘V` copy, cut and paste text and blocks instead ([EDIT-070](documents-editing.md) to [EDIT-075](documents-editing.md)).

KEY-017 — `Delete` and `⌫`: with arrows selected, delete them silently; with nodes selected, request deletion ([SEL-036](canvas-selection.md)); with a document's frame selected, open the document-delete dialog ([FRAME-025](document-frames.md)); with nothing selected, a consumed no-op. With a block selection on the page, they remove its body blocks ([EDIT-056](documents-editing.md)).

KEY-018 — Holding `⌘` or `Ctrl` during a move or resize drag bypasses snapping while held ([SNAP-001](canvas-snapping.md)).

KEY-028 — `⇧⌘]` brings the selected nodes to the front and `⇧⌘[` sends them to the back ([SEL-045](canvas-selection.md)), matched on the physical bracket keys so the shifted characters (`}`, `{`) and keyboard layouts do not matter; with no node selected each is a consumed no-op. They never step the layout: the bare `[` and `]` alone do that (KEY-020).

KEY-019 — Shift-click toggles a node or arrow in its selection ([SEL-001](canvas-selection.md), [ARROW-011](canvas-arrows.md)). Middle-button drag pans; `⌘`/`Ctrl` + wheel zooms ([CANVAS-028](canvas.md)).

### Document

KEY-020 — With a document open and no field focused, `[` steps the layout one state toward full document and `]` one state toward full map (doc ↔ split ↔ map); at either end the key is consumed with no effect ([SPLIT-002](split-view.md)).

KEY-021 — In the node editor: Enter commits, Shift+Enter inserts a newline, Esc commits ([CANVAS-025](canvas.md)).

KEY-022 — On the page: Enter, Shift+Enter, Backspace, Tab and Shift+Tab follow [EDIT-012](documents-editing.md) through [EDIT-024](documents-editing.md); `# `, `- `, `1. ` at the start of a paragraph convert it ([EDIT-008](documents-editing.md)). With a selection spanning rows, Tab and Shift+Tab indent and outdent every selected list item ([EDIT-055](documents-editing.md)); with a block selection, ⇧-click, ⇧↑, ⇧↓, ↑, ↓ and Enter follow [EDIT-052](documents-editing.md).

KEY-029 — On the page, `⌘B` toggles bold and `⇧⌘H` toggles highlight on the selection or at the caret ([EDIT-067](documents-editing.md)); in headers, the title and everywhere else both are ignored.

KEY-030 — Esc with the caret or a text selection in the page's headers or body blocks: closes the selection bar's Turn into menu if it is open; otherwise it turns the caret or text selection into a block selection of the rows it touches ([EDIT-051](documents-editing.md)). The next Esc climbs the ladder from rung 3 (KEY-010).

### Presentation

KEY-027 — In the presentation view with no field focused, `↑` and `↓` step the current slide ([PRES-024](presentation.md)); every canvas and document shortcut is inert there. While presenting, `→`, `↓`, Space, PageDown and Enter show the next slide, `←`, `↑` and PageUp the previous, Home and End the first and last ([PRES-051](presentation.md)). In the slide title field, Enter and Esc commit ([PRES-030](presentation.md)).

### Workspace and dialogs

KEY-023 — In an in-place rename, on the workspace page, in the library or on a frame's tab, Enter commits (never inserting a line break) and Esc cancels, restoring the name ([WS-021](workspace.md), [DOC-004](documents.md), [FRAME-023](document-frames.md)). Esc in a rename does only that; it never climbs the ladder further.

KEY-024 — In an email field, Enter sends the code when the field holds an `@`; in a code field, it continues when the field holds a whole code ([ACCT-002](account-and-data.md), [ACCT-003](account-and-data.md)).

### Summary table

| Keys | Action |
|---|---|
| `V` / `Q` / `S` / `T` | Arm tool with its working choice; no flyout |
| `⌘Z` / `⇧⌘Z` | Undo / redo on the active side: the open document's page in full-document layout, with the page active in split, or right after a document-chip act in full map; else the canvas (inert for a viewer) |
| `⌘A` | Select all nodes |
| `⌘C` / `⌘V` | Copy selected nodes (+ arrows between them) / paste; on the page, copy / paste text and blocks |
| `⌘X` | Cut text and blocks on the page |
| `⌘B` / `⇧⌘H` | Bold / highlight on the page |
| `Delete` / `⌫` | Delete selected arrows silently, or request node deletion |
| `⇧⌘]` / `⇧⌘[` | Bring selected nodes to front / send to back |
| `⌘` / `Ctrl` held mid-drag | Bypass snapping |
| `[` / `]` | Step layout: full document ← split → full map |
| `↑` / `↓` | Step the current slide in the presentation view |
| `→` `←` Space Enter PageUp PageDown Home End | Step slides while presenting |
| `Esc` | The ladder of KEY-010 / KEY-011; in the page, selects the caret's rows (KEY-030); closes the presentation view; ends presenting |
| `Enter` / `⇧Enter` | Commit / newline in the node editor; split or continue blocks on the page; commit a rename; send or check the sign-in code |
| `Tab` / `⇧Tab` | List depth in / out (0–3), for every selected list item |
| `# ` `- ` `1. ` | Markdown conversion at the start of a paragraph |

## Edge cases

KEY-025 — A letter key pressed with `⌘` held (other than Z, A, C, V, and on the page X, B and ⇧H) is ignored, never treated as a tool key.

KEY-026 — Esc during a live drag (move, marquee, arrow, arrow bend, section chip, library row, a block-selection drag) does not cancel the drag; drags end on release only.

## Out of scope

Platform text-editing shortcuts inside fields (the browser's own).
