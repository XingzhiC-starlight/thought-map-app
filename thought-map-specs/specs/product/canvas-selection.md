# Canvas selection, marks and the floating toolbar

## Purpose

How nodes and arrows are selected, moved and resized (frames: [document-frames.md](document-frames.md)); the marks a selection shows; and the floating contextual toolbar with its style popovers, style copy/paste, the Convert control and the Compile chip. IDs: `SEL-`.

## Worked example

Mei drags a marquee across three yellow questions. Each gets a thin dark outline and a white toolbar floats 48px above the group: Fill, Text, Bold, Align, a dark `Compile 3 questions` chip and `⋮`, whose menu holds Copy style (dimmed, since three are selected), Paste style, `Convert 3 to shapes` and `Archive 3`. She clicks Fill: the popover titled `QUESTION FILL — THE FOUR PALETTE COLORS` shows four swatches; she picks Sage and all three turn sage, and the card on the dock's Ideator button turns sage too. She clicks one question alone: corner handles, invisible edge strips and four teal connection dots appear. She drags its right edge strip; the width snaps to a neighbor's width and a thin amber tick run appears above both; on release the Question tool remembers the new size.

## Behaviors

### Selecting

SEL-001 — Selection acts only while the canvas is editable ([SPLIT-001](split-view.md)). A press on a document frame's tab selects the frame alone ([FRAME-020](document-frames.md)); so does a press on its empty inside, unless Shift, ⌘ or Ctrl is held; a press on a node or arrow inside a frame is a press on that item. A left press on a node selects it alone (replacing the selection) unless it is already selected, in which case the selection is kept. Shift-press toggles the node in or out of the selection without starting a move. Any node selection clears the edge selection and the frame selection, and vice versa.

SEL-002 — A press on a node while a creation tool is armed never selects or moves that node: it creates a new node on top of it ([CANVAS-017](canvas.md)).

SEL-003 — A left press on empty canvas with Select armed clears both selections, closes any toolbar popover, and starts a marquee from the press point. Inside a frame the press needs Shift, ⌘ or Ctrl held to start one; without them it selects and moves the frame ([FRAME-020](document-frames.md)). The marquee rect spans press point to pointer. On release, if the rect exceeds 4 canvas units in width or height, every node whose box intersects the rect becomes the selection; otherwise the selection stays empty.

SEL-004 — `⌘A` selects every node, clears the edge selection and dismisses the member highlight ([SPLIT-032](split-view.md)).

SEL-005 — Esc on the plain canvas climbs the ladder of [KEY-010](keyboard.md) one rung per press: an open toolbar popover or flyout closes first; the next press returns the tool to Select and clears both selections ([KEY-012](keyboard.md)).

SEL-006 — Any pointer-down on the map (ground, node, edge, handle) dismisses the member highlight first ([SPLIT-032](split-view.md)); every route to a selection dismisses it, so a highlight and a selection never coexist.

SEL-007 — Opening a document, changing layout, switching canvas, undo/redo, and arming a creation tool or picking in a dock flyout ([CANVAS-048](canvas.md)) all clear the selection.

### Moving

SEL-008 — A press on a selected node (or an unselected one, which selects it) starts a potential group move of every selected node; a pre-gesture snapshot is captured at the press. Below `2 / zoom` canvas units of travel (|dx| + |dy|, i.e. 2 screen px) nothing moves and release adds no undo entry. Crossing it starts the move; the nodes follow the pointer with snapping applied ([SNAP-001](canvas-snapping.md)); release pushes the pre-gesture snapshot as one undo step. On release, a moved question whose center has newly entered a document's frame joins that document, whose frame grows to hold it, and a moved member whose center ends outside its own frame leaves its document; all of it is part of the same step ([FRAME-014](document-frames.md), [FRAME-030](document-frames.md), [FRAME-036](document-frames.md)).

SEL-009 — While a move is live the floating toolbar hides and the guide marks of [canvas-snapping.md](canvas-snapping.md) may draw; on release both resolve on the same frame.

### Marks on a single selected node

SEL-010 — A resting node shows nothing: no handles, no dots, no hover response; there is no hover-to-connect. The one exception is the member highlight ([SPLIT-030](split-view.md)), a highlight without selection semantics.

SEL-011 — A selected node shows the selection outline, `0 0 0 2px #5E452C`, screen-fixed (2 / zoom canvas units). A multi-node selection shows outlines only.

SEL-012 — The further marks appear only for exactly ONE selected node, with the Select tool armed, no drag in progress, the canvas editable, and the node's on-screen box at least 32 × 32 screen px (`w × zoom ≥ 32` and `h × zoom ≥ 32`), at any zoom (SEL-018). Every mark dimension is screen-fixed (divided by zoom). The marks: four corner handles ([COMP-030](../design/components.md)), four edge resize strips, four connection dots.

SEL-013 — Corner handles sit centered on the bounding-box corners with 14×14 screen-px hit areas stacked above the edge strips; cursors `nwse-resize` for nw/se and `nesw-resize` for ne/sw. Dragging one resizes both axes with the opposite corner fixed.

SEL-014 — Edge strips are invisible hit strips along each edge: 10 screen px wide — 4 inside and 6 outside the border — running the edge's length minus the 14px corner zones at each end; cursors `ns-resize` (top, bottom) and `ew-resize` (left, right), held for the whole drag. Dragging one resizes that axis only, with the opposite edge fixed. A resize counts as committed once the pointer has moved at all; release pushes the pre-gesture snapshot as one undo step and folds the size into the working setup ([CANVAS-011](canvas.md)).

SEL-015 — Resize clamps to the 60×36 minimum; when a west or north edge drives the size into the floor, the node's x or y adjusts so the anchored edge stays fixed. Dimension snapping applies while the drag is live ([SNAP-010](canvas-snapping.md)).

SEL-016 — Connection dots sit centered 14 screen px outside each edge's midpoint along the outward normal, with an 18px circular hit disc above the edge strip and cursor `crosshair`; mousedown on one starts arrow creation ([ARROW-001](canvas-arrows.md)). There are no dots at corners.

SEL-017 — Non-rectangular kinds measure every mark from the node's bounding box, not its silhouette; anchors are box constructs, so dots mark the true landing points even where they float off the drawn shape.

SEL-018 — Marks follow the item's on-screen size, never the zoom level alone. A single selected node whose on-screen box is under 32 screen px on either axis hides every mark — handles, strips, dots — and keeps only its outline; a single selected arrow whose two bound anchor points are under 28 screen px apart hides its endpoint handles and bend handle and keeps only its halo ([ARROW-023](canvas-arrows.md)). A node large enough on screen keeps all its marks at every zoom down to the 5% floor, so a large shape can be resized and connected while zoomed far out. The test is re-run whenever the zoom or the item's geometry changes; mark state changes are same-frame cuts; nothing animates.
*Why:* a 3000-unit shape at 8% is 240 screen px wide — ample room for handles — and a fixed zoom cut-off left no way to resize or connect it without zooming in first.

### The floating toolbar

SEL-019 — The toolbar shows whenever the canvas is editable and at least one node (node bar), at least one arrow (arrow bar, [ARROW-011](canvas-arrows.md)) or a frame (frame bar, [FRAME-024](document-frames.md)) is selected, and no drag, marquee or in-place text edit is in progress.

SEL-020 — Placement: the bar's bottom sits 48 screen px above the top of the selection's extent (nodes: the union bounding box; arrows: the endpoints plus a curved path's sampled apex or an elbow's stubs); when `extentTop − 48 − 38 < 8` (38 is the estimated bar height) it flips to sit 48px below the extent's bottom, its top clamped to `viewportHeight − 46`. Horizontally it centers on the bounding box's center x (nodes) or the midpoint x between the endpoints (arrows) and clamps inside the viewport with an 8px margin. Multi-selections use the union of their items' extents.

SEL-021 — The bar's popovers open below the bar (6px gap) and flip above it when `barTop + 38 + 230 > viewportHeight`. One popover is open at a time; clicking its trigger again closes it; clicking another trigger replaces it; outside mousedown and Esc close it.

SEL-022 — Node bar contents, in order: Fill · Border (pure-shape selections only) · Text · Bold · Align · Shape (pure-shape only) · divider · whenever at least one question is selected, `Compile N questions` (`Compile 1 question`), a dark primary chip · with a document open, the document chip — `Add to document`, `Add N to document` (outline chips) or the `Section 0N ▾` trigger ([SPLIT-015](split-view.md)) · a divider when the selection holds a question · the `⋮` trigger of the More menu (SEL-047, NEW-84). There is no type label.

SEL-023 — The first selected node is the reference node: its fill shows in the Fill swatch (white when `none`), its border in the Border preview (a dashed grey outline when none), its text color colors the `A` glyph (grey when the text color is white), its bold state lights the `B`, its alignment picks the Align glyph, its kind the Shape glyph.

SEL-024 — Fill popover, any question in the selection: title `QUESTION FILL — THE FOUR PALETTE COLORS`, the four palette swatches (tooltips Yellow, Peach, Lilac, Sage), applied as the fill of EVERY selected node, shapes included; no opacity control. Pure shapes: title `FILL`, 11 swatches in 6 columns — `#F7D774 #FCE7DA #EBE3F0 #DDEFE7 #FFFFFF #F6F1E7 #F4845F #7BC8B2 #B8A9C9 #3F3020 none` — then the `OPACITY` row. The reference node's current value wears the active border.

SEL-025 — The opacity slider: continuous 0–100, step 1, 162px wide, with five stop markers at 10, 25, 50, 75, 100. Pointer input (drag or track click) snaps to a stop when within ±3 of it, so clicking a marker lands exactly on its value; keyboard arrow steps never snap. The value shown is the reference node's; applying sets every selected shape's opacity. Live preview during the gesture; one pointer gesture is one undo step, pushed on the first actual change; each keyboard step is one undo step; the slider blurs on pointer release so `⌘Z` works immediately after a drag. Readout `N%`.

SEL-026 — Border popover (pure shapes): title `BORDER`, 6 swatches `none #2D2D2D #D6C8AE #9A7B4F #F4845F #7BC8B2`, then chips `SOLID`, `DASHED`, `NONE` setting the border style.

SEL-027 — Text popover: title `TEXT`, 5 swatches `#2D2D2D #8A8A8A #7B5E3B #FFFFFF #F4845F`, then size chips `S`, `M`, `L`, `XL` = 12, 14, 18, 24.

SEL-028 — Bold toggles the whole node: every selected node takes `bold = !reference.bold`.

SEL-029 — Align is one button cycling the reference node's alignment left → center → right → left and applying the result to every selected node.

SEL-030 — Shape popover (pure shapes): title `SHAPE`, the 12-glyph grid; picking a kind sets it on every selected node, keeping sizes.

SEL-031 — Every style application from the bar or a popover is one undo step (the slider follows SEL-025) and folds into the working setups ([CANVAS-010](canvas.md)).

SEL-032 — Copy style is enabled only when exactly one node is selected: it copies that node's full style into a session-only style clipboard (never persisted, lost on reload) and toasts `Style copied`. With two or more nodes selected its row renders disabled (SEL-047), does nothing when clicked, shows no toast and leaves the style clipboard as it was. Paste style renders disabled and does nothing until a style has been copied; afterwards it works on a selection of any size, applying the copied style to every selected shape in full, and to every selected question only `textColor`, `textSize`, `bold`, `align` plus the fill only when the copied fill is one of the four palette colors. One undo step. The style rows never touch the node clipboard of [canvas-clipboard.md](canvas-clipboard.md).
*Why:* the nodes of a multi-selection may differ in style, and copying from whichever was selected first is a guess the user cannot see; pasting one known style onto many is the useful direction.

### Stacking

SEL-045 — Bring to front and Send to back — two rows of the node bar's More menu (SEL-047), and the keys `⇧⌘]` and `⇧⌘[` ([KEY-028](keyboard.md)) — restack every selected node, questions, shapes and text nodes alike: Bring to front draws them above every other node, Send to back beneath every other node, keeping the selected nodes' order among themselves. Each moved node takes a new stacking key above the highest (or below the lowest) key of the nodes not selected ([OM-041](object-model.md)), so no other node's key changes. Arrows stay beneath all nodes ([CANVAS-023](canvas.md)). One undo step; when the selected nodes already sit at that end, in that order, nothing changes and no undo step is pushed. The change saves as each node's stacking order ([ACCT-012](account-and-data.md)) and reaches everyone in the canvas live. It never changes the selection, a node's box or its style, and never folds into a working setup.
*Why:* creation always stacks on top ([CANVAS-017](canvas.md)), so a shape drawn later as a backdrop covers the questions it was meant to frame until it can be sent behind them.

### Convert and compile

SEL-047 — The More menu (NEW-84). The node bar's `⋮` trigger opens it as a toolbar popover (SEL-021) whose right edge lines up with the trigger's. It holds the node bar's rarely used acts as rows, in four groups split by hairlines: `Bring to front` and `Send to back`, each with its key at the right (`⇧⌘]`, `⇧⌘[`, SEL-045); `Copy style` and `Paste style` (SEL-032); the Convert rows (SEL-033); then, whenever at least one selected question is not already in the archive, `Archive` for one such question or `Archive N` for several ([FRAME-063](document-frames.md), NEW-81), and `Add slide` ([PRES-010](presentation.md)). Clicking a row closes the menu, then acts. A disabled row renders at 0.4 opacity, does nothing and leaves the menu open.

SEL-033 — The Convert rows of the More menu (SEL-047) depend on the selection: pure questions → `Convert to shape` (`Convert N to shapes` for several), which requests question-to-shape conversion ([DEL-030](deletion.md)); pure shapes → `Convert to question` (`Convert N to questions`), which converts at once (SEL-034); a mix → two rows, `Convert N shapes to questions` and `Convert N questions to shapes` (singular when N is 1), each acting on its matching subset.

SEL-034 — Shape → question snaps the node to question form: `type: 'question'`, `shape: 'square'`, `fill` = the working question color, `borderColor: 'none'`, `borderStyle: 'solid'`, `opacity: 100`, compilable and palette-constrained from then on — keeping its text, text color, position, size and arrows. No document content is created; the new question is born unanswered. One undo step. Toast `Now a question` for one, `N shapes are now questions` for several.

SEL-035 — Compile ([DOC-010](documents.md)) acts on the question nodes of the selection, members of other documents included; shapes and arrows in it are ignored.

### Deleting from the canvas

SEL-036 — `Delete` or `⌫` with a node selection: if the selection holds any question, the end-of-question dialog opens ([DEL-010](deletion.md)); a shapes-only selection is deleted at once with its arrows, one undo step, no confirmation, no toast. With an arrow selection the arrows are deleted silently ([ARROW-021](canvas-arrows.md)).

### Tooltips

SEL-037 — Node bar tooltips: Fill `Fill color` (or `Question fill — palette only` with a question selected); Border `Border`; Text `Text color & size`; Bold `Bold`; Align `Align: <left|center|right>`; Shape `Shape`; Compile `Compile`; `Add to document` and `Add N to document` `Add to document`; `Section 0N ▾` `In the open document`; `⋮` `More`. Opacity slider `Fill opacity`. Of the More menu's rows only Copy style has one, while disabled: `Copy style — select one node`.

## Edge cases

SEL-038 — A selection containing both questions and shapes shows Fill (palette mode), Text, Bold, Align, the Compile chip, the document chip with a document open, and `⋮`, whose menu holds both Convert rows and Archive; Border and Shape are absent.

SEL-039 — When the selected node is deleted or converted, the bar re-derives from the resulting selection (conversion keeps the selection; deletion clears it).

SEL-040 — A press on a connection dot or handle never changes the selection.

SEL-041 — If the viewport is narrower than the bar, the bar clamps to the viewport center and may overflow equally on both sides.

SEL-042 — At 8% zoom a selected 3000×2000 shape is 240×160 screen px: it shows four corner handles, four edge strips and four connection dots at their normal screen sizes; dragging an edge strip resizes it, and a press on a dot starts an arrow ([ARROW-001](canvas-arrows.md)). At the same zoom a default 210×88 question is about 17×7 screen px and shows its outline only.

SEL-043 — A node exactly 32 screen px on an axis passes the size test. A long thin node, e.g. 400×20 screen px, fails it and shows its outline only until zoomed in.

SEL-044 — Copy style with several nodes selected: select two questions, one yellow and one sage, and pick Copy style in the More menu — nothing is copied and no toast shows; a style copied earlier from a single node stays on the style clipboard and Paste style still applies it to both.

SEL-046 — Send to back on a large shape drawn over three questions: the questions now draw above it, and a press on one of them selects that question, because a press goes to the topmost node under the pointer. Bring to front on two overlapping questions selected together lifts both above the rest and keeps whichever was on top of the other on top.

## Out of scope

Exact mark and toolbar styles ([components.md](../design/components.md)); slides and the presentation ([presentation.md](presentation.md)); the arrow bar ([canvas-arrows.md](canvas-arrows.md)); question-to-shape conversion semantics ([deletion.md](deletion.md)); snapping math ([canvas-snapping.md](canvas-snapping.md)).
