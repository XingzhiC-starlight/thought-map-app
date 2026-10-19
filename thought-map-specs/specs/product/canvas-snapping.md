# Canvas snapping: alignment guides and dimension matching

## Purpose

Drag-time help placing and sizing nodes: magnetic snapping to neighbors' edges, centers and equal spacing while moving, and to neighbors' full or half dimensions while resizing, with transient amber marks. It assists and never instructs. IDs: `SNAP-`.

## Worked example

Mei drags a question toward a column of three others spaced 40px apart. When its left edge comes within 8 screen px of their left edges it jumps onto the line and a dashed amber line runs from her node down to the farthest aligned one. As she lowers it under the column, it snaps so that the gap to the node above equals 40px, and short amber tick runs appear in her gap and in the two reference gaps. She holds ⌘ and the node moves freely again. Later she drags a shape's right edge: its width snaps to exactly half the width of a wide shape nearby, and a tick run above the wide shape gains a center cap, showing two halves.

## Behaviors

### Scope and switches

SNAP-001 — Snapping runs during move drags that have crossed the dead zone ([SEL-008](canvas-selection.md)) and during resize drags ([SEL-013](canvas-selection.md), [SEL-014](canvas-selection.md)). Holding `⌘` or `Ctrl` at any moment of the drag bypasses all snapping and marks for as long as held; releasing it re-enables snapping on the next pointer move.

SNAP-002 — Snapping works at every zoom; its tolerance is screen-fixed and its marks are non-interactive. It is unreachable on the read-only map because node drags cannot start there.

SNAP-003 — Snapping never changes undo: a snapped move or resize is one step like any other; a move that stays inside its dead zone ([SEL-008](canvas-selection.md)) snaps nothing and adds no entry; a resize has no dead zone ([SEL-014](canvas-selection.md)). Snap state is never stored.

SNAP-004 — Candidates are the nodes that are not part of the dragged selection (or not the resized node) and whose box intersects the viewport expanded by the tolerance on every side. The tolerance is 8 screen px, i.e. `8 / zoom` canvas units, inclusive.

### Move snapping

SNAP-005 — The moving box is the union bounding box of the whole selection at its raw drag position: a multi-selection snaps as one box and its members are never candidates. Per axis, the box's three values (low edge, center, high edge) are compared against each candidate's three values; the nearest difference within tolerance is the alignment correction. Exact ties resolve in favor of the moving low edge, then center, then high edge, then by candidate order.

SNAP-006 — Equal spacing, per axis: the band is the set of candidates whose cross-axis extent overlaps the moving box's. `L` is the band box ending nearest before the moving box (its high edge ≤ the box's low edge), `R` the band box starting nearest after it. Reference gaps are the gaps between adjacent band pairs (two band boxes overlapping each other on the cross axis with no third band box wholly between them, both overlapping each). Candidate corrections: centering the box between `L` and `R` when the space between them is at least the box's size; and placing the box so its gap to `L` or to `R` duplicates a reference gap. The nearest within tolerance is the gap correction.

SNAP-007 — Per axis the smaller correction (alignment vs. gap) wins; an exact tie goes to alignment. The axes are independent: x may snap to one node while y snaps to another. The drag delta is corrected so the snapped values coincide exactly.

SNAP-008 — Guide marks are computed at the landed (snapped) position, never the raw pointer position. For a snapped axis, every moving value that coincides with a candidate value draws one dashed line at that value, spanning the cross axis from the moving box to the farthest coincident candidate, with collinear matches merged into one line.

SNAP-009 — Equal-spacing marks: the box's own gaps are the gap to `L` and the gap to `R` (when positive). The box is "centered" when both exist and are equal. For each own gap that equals a reference gap, and for both own gaps when centered, a solid tick run is drawn across that gap and across every matching reference gap: a 1px spine spanning the gap along the axis, placed at the cross-axis center of the two boxes' overlap, with 8px end caps.

### Resize dimension matching

SNAP-010 — While a resize drag is live, the changing width snaps to a candidate's full or half width and the changing height to a candidate's full or half height — same dimension only, no doubles, no position or edge alignment. An edge strip snaps its axis only; a corner snaps both axes independently; the anchored edge stays fixed (x or y adjust for west/north handles).

SNAP-011 — Targets below the 60×36 minimum are never offered. Nearest wins; an exact tie prefers a full match over a half match, then candidate order. The 60×36 clamp still applies after snapping.

SNAP-012 — Dimension marks are solid tick runs — a 1px spine with 8px end caps — floating 6 screen px outside the measured edge: above the top edge for a width, left of the left edge for a height. One run along the resized node and one along every candidate whose full or half dimension equals the landed size. On a half match the candidate's run gains a center cap, splitting it into two segments each equal to the resized dimension.

SNAP-013 — On release a snapped size folds into the working setup like any committed resize ([CANVAS-011](canvas.md)).

### Marks

SNAP-014 — All marks are transient amber at 50% opacity, `rgba(169, 116, 21, 0.5)`, 1 screen px thick; alignment lines are dashed 5px on / 4px off (screen-fixed); tick runs are solid. They draw only while the drag is live and vanish on release.

## Edge cases

SNAP-015 — A candidate overlapping the moving box on the axis is never `L` or `R` and defines no gap with it; alignment still applies.

SNAP-016 — When no candidate is within tolerance on an axis, that axis moves freely and draws nothing.

SNAP-017 — Candidates fully off-screen (beyond the expanded viewport) are ignored even when within tolerance on one axis.

## Out of scope

Snapping to a grid (the line grid is purely visual); rotation; smart routing of arrows around nodes.
