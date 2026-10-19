# Canvas arrows

## Purpose

Creating arrows from a selected node's connection dots, how arrows route and render, selecting and editing them with the arrow editor bar, splitting one through an inserted shape, deleting, re-anchoring an end by dragging its endpoint handle, and bending a curved arrow by dragging its middle. IDs: `ARROW-`.

## Worked example

Mei selects the circle "HUMAN MEMORY" and drags from its bottom connection dot. A dashed amber curve follows the pointer; as she passes over "Why do we remember emotional events more vividly?" its four anchor points appear and the top one grows amber. She releases: a curved brown arrow with a head at the question is created. Clicking the arrow shows a soft halo and the arrow bar: `A ▾ · ⇄ · B ▾ | Type ▾ · Thickness · Color | Insert shape | Delete`. She taps ⇄ and the head jumps to the circle end. She picks Insert shape → diamond: a small diamond lands at the arrow's midpoint and the arrow becomes two arrows through it. Later she drags the arrow's endpoint handle at the question to a different question; the arrow dims while she drags and rebinds on release. On another arrow she grabs the round white handle at its middle and pulls it out to one side: the curve swells to follow the pointer and stays that way, and when she moves either node the bulge stretches with it. A double-click on the handle springs the curve back to its default.

## Behaviors

### Creation

ARROW-001 — With exactly one node selected and its marks visible ([SEL-012](canvas-selection.md)), a left press on one of its connection dots starts arrow creation from that node and that anchor; the edge selection clears and any toolbar popover closes.

ARROW-002 — The live preview is a dashed amber cubic curve ([COMP-034](../design/components.md)) from the source anchor to the pointer: it leaves the source along the anchor's outward normal with control distance `clamp(0.4 × distance, 30, 150)`; the pointer end has no normal until a target anchor is landed, when the curve snaps to that anchor with the same control rule at both ends. The source anchor shows a teal dot while the drag is live.

ARROW-003 — Target detection: the topmost node whose box, padded by 4 canvas units, contains the pointer, excluding the source node. The landing anchor is the target's anchor point nearest the pointer (ties: left, right, top, bottom in that order). While over a target, all four of its anchors render as anchor previews with the landing one enlarged and amber, and the target node shows a 2px amber outline.

ARROW-004 — Release over a target creates one edge with `a` = source node, `aAnchor` = the dot's side, `b` = target, `bAnchor` = the landing anchor, and the creation defaults ([OM-014](object-model.md)); one undo step. If an edge already connects the same anchor pair in either orientation the release is a silent no-op with no undo entry. Release anywhere else creates nothing. The new edge is not selected.

ARROW-005 — Self-loops are impossible: the source node is never a target, not even as a preview.

### Geometry and rendering

ARROW-006 — Anchor points: left `(x, y + h/2)` normal (−1, 0); right `(x + w, y + h/2)` normal (1, 0); top `(x + w/2, y)` normal (0, −1); bottom `(x + w/2, y + h)` normal (0, 1), all on the node's bounding box.

ARROW-007 — Curved routing: a cubic Bézier from anchor A to anchor B with control points `C1 = A + nA × k` and `C2 = B + nB × k`, `k = clamp(0.4 × |B − A|, 30, 150)`. A bent curve (`bend` set, [OM-011](object-model.md)) passes through its bend point `P = A + u × (B − A) + v × perp(B − A)`, where `perp(x, y) = (−y, x)`: both control points shift by `d = 4/3 × (P − M)`, `M` being the unbent curve's point at parameter 0.5, so the bent curve's point at 0.5 is exactly P. Straight and elbow routings ignore `bend`. Straight routing: the segment A–B. Elbow routing: 24px stubs along each normal to `q1`, `q2`, then: both stubs horizontal → a vertical jog at `x = (q1.x + q2.x) / 2`; both vertical → a horizontal jog at `y = (q1.y + q2.y) / 2`; A horizontal and B vertical → corner at `(q2.x, q1.y)`; A vertical and B horizontal → corner at `(q1.x, q2.y)`.

ARROW-008 — Arrowheads are filled triangles pointing along the path's end tangent (curved: along `B − C2` at B and `A − C1` at A, which for an unbent curve is the anchor's inward normal, falling back to that normal when the vector is shorter than 1; elbow: along the anchor's inward normal; straight: along the segment), length `L = 9 + 2.2 × t` and half-width `W = 4.5 + 1.4 × t` for thickness `t`. A head renders at B when `direction` is `both` or `single` with `headEnd 'b'`; at A when `both` or `single` with `headEnd 'a'`.

ARROW-009 — Stroke rendering: color and thickness from the style; `dashed` uses dash `3.2t` gap `2.4t` with butt caps; `dotted` uses dash `0.1` gap `max(5, 2.8t)` with round caps; `solid` is continuous. The invisible hit path is `max(14, t + 10)` wide and is interactive only while the canvas is editable.

ARROW-010 — The midpoint (for Insert shape and the bend handle): curved — the Bézier point at parameter 0.5, which on a bent curve is its bend point; elbow — the midpoint of the middle segment; straight — the segment midpoint. The vertical extent used for toolbar placement: both endpoints, plus 11 sampled points along a cubic, plus every elbow vertex.

### Selecting and the arrow bar

ARROW-011 — Clicking an arrow's hit path while the canvas is editable selects that arrow alone and clears the node selection; shift-click toggles it in the arrow selection. A selected arrow shows a halo ([COMP-033](../design/components.md)); the arrow bar appears, placed by the toolbar rule ([SEL-020](canvas-selection.md)).

ARROW-012 — Arrow bar contents in order: `A ▾` · `⇄` · `B ▾` · divider · `Type ▾` · Thickness · Color · divider · Insert shape (single-arrow selections only, followed by a divider) · `Delete` (`Delete N` for several).

ARROW-013 — `A ▾` opens the popover `END A — THE END THE DRAG STARTED FROM` with one row labelled `END A` holding two buttons, `Arrowhead` and `No head — plain end`; `B ▾` opens `END B — THE END THE DRAG DROPPED ON` with row `END B` likewise. Each end toggles independently: with heads at both ends `direction` becomes `both`; at one end `single` with `headEnd` that end; at neither `none` (`headEnd` unchanged). One undo step per pick.

ARROW-014 — The end buttons' icons show the end's current state abstractly — A at the glyph's left, B at its right: an arrowhead glyph when that end has a head, a plain line otherwise. Tooltips: `End A — where the drag started: arrowhead` / `… : no head` / `… : mixed`, and `End B — where the drag dropped: …`, each with ` — applies to all N selected arrows` appended for multi-selections.

ARROW-015 — `⇄` Reverse is enabled only when the selection contains at least one single-head arrow (tooltip `Reverse — flip the head to the opposite end`); otherwise it renders at 0.3 opacity and does nothing (tooltip `Reverse — only for single-head arrows`). One tap flips `headEnd` of every selected single-head arrow and never changes `a`, `b` or the anchors. One undo step.

ARROW-016 — `Type ▾` (tooltip `Type — routing and dash`) shows an icon previewing the selection's routing when uniform (straight: a diagonal stroke; elbow: a step; curved: a squiggle) and opens the popover `TYPE — APPLIES LIVE` with two rows: `ROUTING` — `Straight`, `Rectangular — elbow`, `Curved (default)`; `DASH` — `Solid (default)`, `Dashed`, `Dotted`. Picks apply live, one undo step each; the popover stays open until an outside click or Esc.

ARROW-017 — Thickness (tooltip `Thickness`; its icon's stroke previews the current thickness, capped at 4.5) opens `THICKNESS` with the row `WEIGHT` offering `1 px`, `1.5 px`, `2 px`, `3 px`, `4.5 px`. Color (tooltip `Arrow color`; its swatch shows the current color) opens `ARROW COLOR` with `#9A7B4F #3F3020 #F4845F #7BC8B2 #8A8A8A`.

ARROW-018 — Multi-arrow selections: every control applies to all selected arrows; a value the arrows disagree on renders with no active state; the displayed swatch and thickness come from the first selected arrow.

ARROW-019 — Each arrow edit (end, reverse, routing, dash, thickness, color, bend) is one undo step.

### Insert shape

ARROW-020 — Insert shape (tooltip `Insert a shape — splits this arrow into A → shape → B`) opens `INSERT SHAPE — SPLITS THE ARROW`: the 12-glyph grid and the note `Drops at the midpoint as a real shape. Both halves keep this arrow’s style and direction.` Picking a kind: a new shape of that kind, sized `round(0.8 × factory default)`, centered on the arrow's midpoint, styled from the Shape tool's working setup and working shape color (the kind is the one picked, not the working kind), replaces the arrow with two arrows: A → shape (anchored at the shape's anchor nearest the original A point) and shape → B (nearest the original B point), each inheriting the original's routing, direction, head end and style, and each starting unbent (`bend: null`). The shape becomes the selection; one undo step; toast `Arrow split — two arrows through the new shape`. Deleting the shape later removes both arrows and never re-fuses them.

### Delete

ARROW-021 — `Delete` on the bar (tooltip `Delete arrow — ⌫` / `Delete arrows — ⌫`) or the `Delete`/`⌫` key with arrows selected removes the selected arrows: one undo step, no confirmation, no toast.

ARROW-022 — Deleting a node removes every arrow with that node at either end.

### Endpoint handles and re-anchoring

ARROW-023 — A single selected arrow with no nodes selected, whose two bound anchor points are at least 28 screen px apart (distance × zoom ≥ 28) at any zoom ([SEL-018](canvas-selection.md)), shows two endpoint handles ([COMP-035](../design/components.md)) on the node borders at its two bound anchors; cursor `grab`, `grabbing` during a drag. Only these two anchors are marked; multi-arrow selections show halos only.

ARROW-024 — Dragging a handle rebinds that end. During the drag the arrow's path and head dim to 35% opacity and the halo hides; the stationary end shows a dark handle at its anchor; the preview reuses the creation grammar from the stationary anchor (ARROW-002, ARROW-003).

ARROW-025 — Target detection excludes the stationary end's node: no self-loop is ever created or previewed.

ARROW-026 — Release over a landing anchor rebinds the dragged end's `{node, anchor}`; end identity (A or B) never changes, so the per-end dropdowns and Reverse are unaffected. One undo step.

ARROW-027 — Silent no-ops with no undo entry: release on empty canvas; release on the end's current binding; a rebind that would duplicate another arrow's `{a, aAnchor, b, bAnchor}` in either orientation; a rebind that would make both ends the same node.

### Bending

ARROW-031 — A single selected curved arrow with no nodes selected, under the same on-screen size test as its endpoint handles (ARROW-023), shows one bend handle ([COMP-039](../design/components.md)) at its midpoint (ARROW-010), alongside the endpoint handles; cursor `grab`, `grabbing` during a drag. Straight and elbow arrows show no bend handle; multi-arrow selections show halos only.

ARROW-032 — Dragging the bend handle reshapes the curve live so its midpoint follows the pointer, keeping the offset between the pointer and the handle at press so the curve never jumps. The ends and their anchors never move. The arrow keeps full opacity and its halo; the arrow bar hides while the drag is live and returns on release, placed by the new extent ([SEL-020](canvas-selection.md)). Within 8 screen px of the unbent midpoint `M` (ARROW-007) the handle snaps to `M` and the curve renders unbent.

ARROW-033 — Release stores the bend point as `{u, v}` measured against A and B (ARROW-007), or `bend: null` when the handle was snapped to `M`; one undo step. A release that leaves `bend` as it was (no movement, or snapped back on an unbent arrow) is a silent no-op with no undo entry.

ARROW-034 — Double-clicking the bend handle resets the curve to its default (`bend: null`); one undo step, or a silent no-op if the arrow is already unbent.

ARROW-035 — A bend is stored relative to the two anchor points, so moving or resizing either node, or re-anchoring an end (ARROW-026), stretches and turns the bend with the arrow instead of pinning it to the canvas. Reverse (ARROW-015) leaves `bend` alone, since `a` and `b` never swap. Changing routing keeps `bend`, so picking Straight or Rectangular and then Curved again restores the bent shape.

## Edge cases

ARROW-028 — Arrows always render beneath nodes; the halo renders beneath the arrow's own stroke.

ARROW-029 — An arrow whose nodes coincide in position still renders (a degenerate curve); the straight routing divides by a length floored at 1. When the two anchor points coincide a bend point collapses onto them, and the bend handle is hidden by the size test of ARROW-031.

ARROW-030 — Pasting nodes ([CLIP-010](canvas-clipboard.md)) carries only arrows whose both ends are in the pasted set; Miro import maps connectors per [CLIP-023](canvas-clipboard.md).

## Out of scope

Mark and bar styles ([components.md](../design/components.md)); the arrow clauses of the clipboard ([canvas-clipboard.md](canvas-clipboard.md)).
