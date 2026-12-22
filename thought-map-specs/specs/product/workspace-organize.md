# Workspace organizing: reorder and move

## Purpose

The one drag system of the workspace page — reordering canvases and folders, moving a canvas into a folder — and the ordering math it shares with the menu path, so the two can never diverge. IDs: `WSO-`.

## Worked example

On the Canvases page Mei presses on the "Sleep" tile and moves the pointer. After 5px a white chip lifts under the cursor reading "Sleep" over `0 QUESTIONS` in amber. As she passes between two tiles a 2px amber line marks where it would land. She drags over the center of the "Thesis" folder tile instead: the line disappears, the folder's border turns amber with a thin ring, and the chip's label flips to `RELEASE — MOVES INTO "Thesis"`. She releases: "Sleep" is now the first canvas inside "Thesis" and a toast says `Moved to "Thesis"`. Had she released over empty page, the chip would have slid back to its tile and nothing would have changed.

## Behaviors

### Press and lift

WSO-001 — A left-button press on a tile or row arms a potential drag, recording the press point and the item's name and meta. Below 5px of Euclidean travel nothing is shown; release is a click ([WS-015](workspace.md)).

WSO-002 — Crossing 5px lifts the drag: the proxy chip appears offset +14px/+12px from the cursor ([CWS-040](../design/components-workspace.md)), any open menu closes, and the chip follows the cursor until release.

WSO-003 — The chip shows the item's name (2-line clamp) over its meta line in amber (`N QUESTIONS` / `N CANVASES`); while a folder is the drop target the meta line reads `RELEASE — MOVES INTO "X"` (X the folder's name, "Untitled folder" when empty).

WSO-004 — Both canvases and folders can be dragged to reorder; only canvases can be dropped into a folder. A folder can never be dropped into a folder.

### Drop targeting

WSO-005 — Folder center zone (canvases only): the pointer is over a folder tile or row's rect inset by 22% of its width on each side horizontally and by `min(14px, 15% of its height)` top and bottom. The first folder whose zone contains the pointer is the target; its edges outside the zone still mean "place beside".

WSO-006 — While a folder is targeted: the insertion line hides; a folder tile shows an amber border plus a 1px amber ring; a folder row shows an amber wash and a 2px amber outline ([CWS-041](../design/components-workspace.md)).

WSO-007 — Reorder targeting applies when no folder is targeted and the pointer is within the content area's rect expanded 12px left and right, 12px above and 48px below. The candidate sequence is the current container's items in order with the dragged item removed; the insertion index starts as "after the last".

WSO-008 — List view hit test: the insertion index is the first item whose row midline is below the pointer.

WSO-009 — Grid view hit test, walking items in order: an item whose tile top minus 12px is below the pointer wins (the pointer is on a row above it); otherwise an item whose tile bottom plus 12px is at or below the pointer and whose horizontal midline is right of the pointer wins (the pointer is left of its midline).

WSO-010 — The insertion mark is a 2px amber line: in grid, vertical, 105px tall (the face height), 9px outside the tile edge it precedes (after the last tile, 9px right of it); in list, horizontal across the row's top edge (after the last row, across its bottom edge).

WSO-011 — Outside both the folder zones and the expanded area, there is no target: no line, no highlight.

### Release

WSO-012 — Release over a folder target moves the canvas into that folder's FIRST slot by the same function the menu path uses ([WSO-020](workspace-organize.md)) and toasts `Moved to "X"`. The two paths are identical in effect by construction.

WSO-013 — Release at an insertion index reorders: the item is placed at that index in the container's sequence (with itself removed) and the whole container's `ord`s are rewritten as multiples of ten in sequence order. Only the target container's `ord`s change; a canvas dropped beside items in the current container adopts that container.

WSO-014 — Release with no target (over nothing) cancels: the chip animates back to the item's tile top-left (minus its +14/+12 offset) over 190ms, fading, and is removed after 210ms; nothing changes.

WSO-015 — Reorder drops, moves and snap-backs show no toast except the move's `Moved to "X"`.

### Ordering model

WSO-016 — The root container's sequence is root canvases AND folders together, sorted by `ord`; a folder's sequence is its canvases sorted by `ord`.

WSO-017 — First-slot placement is `min(ord) − 10` over the destination container's items excluding the moved item itself; an empty destination yields `ord 0`.

WSO-018 — Creating a canvas ([WS-014](workspace.md)) places it in the first slot of the current container.

WSO-019 — Creating a folder through `New folder` ([WS-026](workspace.md)) gives the folder the root's first slot (computed with the moved canvas excluded) and gives the canvas `ord 0` inside the new folder; the folder's `createdAt` is set to the creation time.

WSO-020 — Moving a canvas to a folder or to the root (menu or drag) sets its `folderId` and gives it the destination's first slot. It never touches the canvas's content or view.

WSO-021 — Deleting a folder releases its canvases to the root: they are spliced into the root sequence at the folder's own slot, in their in-folder order, and the root's `ord`s are rewritten as multiples of ten. No canvas content or document is touched ([DEL-045](deletion.md)).

WSO-022 — Deleting a canvas removes it and every placement of it, and changes no other item's `ord`. One that comes back, from a backup or a file, is filed anew: first at the root, or in its folder when a file names one ([ACCT-093](account-and-data.md), [ACCT-097](account-and-data.md)). Leaving a shared canvas removes only the user's placement ([DEL-047](deletion.md)); like deletion it changes no other item's `ord`. All `ord`s are the user's own: another person's reordering never moves anything on this user's page ([OM-027](object-model.md)).

## Edge cases

WSO-023 — Dropping an item at its own current position still rewrites the container's `ord`s as multiples of ten (a visible no-op).

WSO-024 — A drag in flight whose item disappears meanwhile — the canvas deleted by its owner, access removed, or the item deleted from the user's other tab — ends at once with no effect and the chip is removed, with no snap-back; a rename made elsewhere leaves the chip showing the name it lifted with. A drag is never persisted.

WSO-025 — While a drag is armed (pressed, not yet lifted) a press on another item is ignored until release.

## Out of scope

The chip's and marks' exact styles ([components-workspace.md](../design/components-workspace.md)); folder and canvas deletion dialogs ([deletion.md](deletion.md)).
