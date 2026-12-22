# Workspace page ("Canvases")

## Purpose

The level above the canvas: the page where the account's canvases and one-level folders live, how the app launches into it or past it, how the user enters and leaves a canvas, creates, renames and drills into folders, and the per-item menus. Reordering and moving items by drag is in [workspace-organize.md](workspace-organize.md). User-facing copy calls this page **"Canvases"**; the word "homepage" never appears in product copy. IDs: `WS-`.

## Worked example

Mei opens the app on a new laptop. She lands directly inside "Human memory", the canvas she last had open on her desktop, with the same document open and the same zoom. She clicks the compass mark in the library sidebar and arrives on the Canvases page: a dashed create tile first, then "Human memory" (showing `13 QUESTIONS`), then a folder "Thesis" (`2 CANVASES`). She clicks the create tile: a canvas named "Untitled canvas" appears in the first slot and opens immediately, blank. Back on the page she double-clicks the new tile's name, types "Sleep", presses Enter. She clicks "Thesis"; after a short pause the page slides to show the folder's two canvases and its own create tile. Esc steps her back to the root.

## Behaviors

### Launch and leaving

WS-001 — After the account's world has loaded ([ACCT-020](account-and-data.md)), the app lands on the workspace page when `preferences.atHome` is true or `curCanvasId` names no existing canvas; otherwise it opens straight into the canvas `curCanvasId`, restoring that canvas's full view state (open document, layout, pan, zoom, library collapse, per-document states). The page an account opens after it has taken in a guest's canvases ([ACCT-036](account-and-data.md)) is the workspace page, whatever it had open last, so what arrived is in view.
*Why:* the workspace page is not the returning user's landing surface; the last-open canvas is.

WS-002 — An account with no canvases and no folders lands on the workspace page showing only the create tile. No demo or seed content is ever created.

WS-003 — Entering a canvas sets `atHome: false`, `curCanvasId` to it and stamps its `lastOpened`; it never changes any item's `ord`. `lastOpened` belongs to the user's own placement ([OM-027](object-model.md)); entering a shared canvas changes nothing for anyone else.

WS-004 — The compass is the only way out of a canvas: the compass mark and the "Thought Map" title in the expanded library sidebar, and the compass tile at the top of the collapsed rail ([COMP-060](../design/components.md)). It is live in every shell state, split layout included; leaving mid-document is allowed. Its tooltip is `Canvases — "Name" keeps its state` where Name is the current canvas's name.

WS-005 — Leaving a canvas snapshots its full view state into the person's placement ([OM-027](object-model.md)) (open document, layout, pan, zoom, library collapse, per-document states) and re-entering restores it exactly, including the open document's scroll position; re-entry does NOT re-fit the map to the document's members. A fit still owed when the person left (`fitPending`, [DOC-033](documents.md)) is part of the snapshot and stays owed: the first switch to split or full map after re-entry or relaunch pays it. The view state is the user's own: in a shared canvas, each person re-enters their own view ([ACCT-026](account-and-data.md)).

WS-006 — The undo and redo stacks reset on every canvas switch (enter or leave); they are canvas-scoped and never follow the user to another canvas.

WS-007 — Leaving a canvas returns to the last workspace-page location: the root, or the folder the page was drilled into when the canvas was entered. Clicking the compass or the title while already on the page resets the page to the root.

WS-008 — The Esc ladder never exits a canvas ([KEY-010](keyboard.md)); leaving costs the deliberate compass click.

### The page

WS-009 — The page header shows the compass mark and the title "Thought Map" (both click to reset to root), the save-status word when it has something to say ([ACCT-040](account-and-data.md)), the view toggle, the night switch ([SYS-007](../design/system.md)), and the account `⋮` button ([ACCT-030](account-and-data.md)), which every user has. At the root, a guest sees one quiet line under the page heading ([ACCT-009](account-and-data.md)), 13px in `text-3` with its text button underlined in `text-2`.

WS-010 — The view toggle has two segments, Rows (list) first and Tiles (grid) second; the choice persists as `preferences.homeView` and governs the root and every folder view alike.

WS-011 — The content area lists the current container's items in `ord` order: at the root, canvases and folders interleaved in one sequence; inside a folder, its canvases. The create tile (grid) or create row (list) is always the first cell.

WS-012 — A canvas tile or row shows the canvas's name and the meta `N QUESTIONS` (`1 QUESTION` at one) — the count of question nodes in the canvas and nothing else — followed, for a shared canvas ([COLLAB-001](collaboration.md)), by ` · SHARED`, or by ` · VIEW ONLY` when the user is its viewer; a folder shows its name and `N CANVASES` (`1 CANVAS` at one). Every canvas tile carries the identical mini-map motif ([CWS-012](../design/components-workspace.md)); it is deliberately not a live thumbnail.
*Why:* content parity — a tile shows a name and a question count, nothing that ranks or previews one canvas over another.

WS-013 — An empty name renders as "Untitled canvas" / "Untitled folder".

WS-014 — Clicking the create tile or row creates a canvas named "Untitled canvas" in the FIRST slot of the current container (the root, or the drilled-into folder), with the empty canvas data of [OM-038](object-model.md), and enters it immediately — no name prompt, no delay. The user is the new canvas's owner; it is private until they share it.

WS-015 — A press on a tile or row that releases within 5px of travel is a click; the item opens after a 230ms delay — a canvas is entered, a folder is drilled into. A double-click on the name text within that window cancels the pending open and starts a rename instead (WS-020).
*Why:* the delay disambiguates a click from the double-click that renames.

WS-016 — Opening a `⋮` menu or the account menu also cancels a pending delayed open.

WS-017 — Drilling into a folder shows its canvases in the same presentation, with its own create tile or row, under a folder header: a back chevron, the folder name (double-click renames), and the meta `N CANVASES`. The back chevron, and Esc, step back to the root. The transition is a 180ms in-plane slide in both directions ([MOTION-010](../design/motion-and-copy.md)).

WS-018 — An empty folder shows only the create tile or row — no copy, no illustration.

WS-019 — The page fades in over 180ms when it appears ([MOTION-009](../design/motion-and-copy.md)).

### In-place rename

WS-020 — Double-clicking the NAME TEXT of a tile, a row, or the folder-view title — never the tile face or the motif — starts an in-place rename, which works like the library's ([DOC-004](documents.md)): the name stays where it is, in its own face, size and ink, with no box, border, underline or focus ring ([CWS-020](../design/components-workspace.md)); the rename starts with the whole name selected — the double-click selects the whole name, not the word under the pointer — so typing replaces it, and → puts the caret after the last character ([GRAM-006](../design/grammar.md)). A name shown on one line with an ellipsis is edited on that one line, scrolled to its start while all of it is selected and then so the caret stays in view; its ellipsis returns when the rename ends. `⋮ → Rename` starts the same rename.

WS-021 — While renaming: Enter commits; a click anywhere else (blur) commits; Esc cancels, restoring the name as it was. The same three ways end a library rename ([DOC-004](documents.md)).

WS-022 — An empty commit (whitespace only) falls back to "Untitled canvas" or "Untitled folder". Committed names are trimmed.

WS-023 — While an item is renaming, a press on that item does not start a drag or an open; the press belongs to the input.

### Menus

WS-024 — Every tile and row has a `⋮` button opening its menu ([CWS-030](../design/components-workspace.md)). A canvas menu depends on the user's role in it: owner — `Rename` · `Share…` · `Move to folder ▸` · a hairline · `Download as Markdown` · `Download backup` · `Earlier versions…` · a hairline · `Delete…`; editor — `Rename` · `Move to folder ▸` · a hairline · `Download as Markdown` · `Download backup` · a hairline · `Leave…`; viewer — the editor's without `Rename`. The downloads are [ACCT-094](account-and-data.md), and `Earlier versions…` opens the canvas's backups ([ACCT-092](account-and-data.md)). `Share…` opens the Share dialog ([COLLAB-010](collaboration.md)). A folder menu holds `Rename` · a hairline · `Delete…`; folders have no Move because they are one level deep. Folders are the user's own and never shared.

WS-025 — `Move to folder ▸` opens a submenu to the right listing `Canvases` (only when the canvas is inside a folder), then every OTHER folder by name in the folders' current order, then a hairline and `New folder`. Picking an entry moves the canvas to the FIRST slot of the target ([WSO-020](workspace-organize.md)) and toasts `Moved to "X"` (X the folder's name) or `Moved to Canvases`. Picking the canvas's current container is a no-op that closes the menu.

WS-026 — `New folder` creates a folder named "Untitled folder" in the root's first slot containing only this canvas (the canvas gets `ord 0` inside it), toasts `Moved to "Untitled folder"`, and — only when the page is at the root — arms the new folder's in-place rename with its name selected (WS-020).
*Why:* inside a folder the new tile is out of view, so a rename there would have nothing to show.

WS-027 — One menu is open at a time: opening a tile menu closes the account menu and any other tile menu, and vice versa. Menus dismiss on any outside mousedown or Esc.

WS-028 — `Delete…` on a canvas always opens the canvas-delete dialog ([DEL-040](deletion.md)); `Delete…` on a folder opens the folder-delete dialog when the folder holds canvases, and deletes an empty folder at once with the toast `Folder deleted` ([DEL-045](deletion.md)). `Leave…` on a canvas opens the leave dialog ([DEL-046](deletion.md)).

## Edge cases

WS-029 — If `curCanvasId` names a canvas that no longer exists or the user can no longer open (deleted elsewhere, removed by its owner), launch lands on the workspace page at the root.

WS-030 — If `homeLoc` names a folder that no longer exists, the page shows the root.

WS-031 — Deleting the canvas the user last had open clears `curCanvasId`; the next launch lands on the workspace page.

WS-032 — Deleting the folder the page is drilled into steps the page back to the root.

WS-033 — A canvas whose `folderId` names no existing folder is shown at the root ([ACCT-025](account-and-data.md)).

WS-034 — A viewer's double-click on a canvas name does nothing; the name is not theirs to change. Renames by other people show on tiles and rows live ([ACCT-018](account-and-data.md)); a rename in progress keeps the user's text ([COLLAB-051](collaboration.md)).

## Out of scope

Reorder and move-by-drag ([workspace-organize.md](workspace-organize.md)); the exact styles ([components-workspace.md](../design/components-workspace.md)); account rows and status word ([account-and-data.md](account-and-data.md)); canvas and folder deletion dialogs ([deletion.md](deletion.md)).
