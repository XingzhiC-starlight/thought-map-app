# Canvas: tools, nodes, viewport, undo

## Purpose

The editable infinite canvas inside one canvas record: the tool dock and its flyouts, the working choices and setups that new nodes are born from, node creation and in-place text editing, how nodes render, panning and zooming, map settings, and the undo model. Selection and the floating toolbar are in [canvas-selection.md](canvas-selection.md); arrows in [canvas-arrows.md](canvas-arrows.md); copy and paste in [canvas-clipboard.md](canvas-clipboard.md); drag-time snapping in [canvas-snapping.md](canvas-snapping.md). IDs: `CANVAS-`.

## Worked example

Mei presses `Q`. The Question tool arms with its working color, yellow. She clicks on empty canvas: a 210×88 yellow square appears centered on the click, wearing a small dark "?" badge at its top-left corner, and a text editor opens inside it. She types "Why do we remember emotional events more vividly?" and presses Enter. The tool is already back to Select. She picks the Shape tool, chooses the circle and the sage color in its flyout, and clicks: a 130×130 sage circle appears. She resizes it to 240×96; from now on every new shape she places is 240×96 until she resizes again. She scrolls to pan, holds ⌘ and scrolls to zoom around the cursor, and presses ⌘Z twice to undo the resize and the circle's creation.

## Behaviors

### Tool dock

CANVAS-001 — The tool dock renders whenever the canvas is editable: no document open, or the document in split or full-map layout ([SPLIT-001](split-view.md)), and never for a viewer ([COLLAB-003](collaboration.md)). In full-document layout the canvas, dock included, is not shown.

CANVAS-002 — The dock holds, top to bottom: Select (`V`), Question (`Q`), Shape (`S`), Text (`T`), a divider, Undo (`⌘Z`), Redo (`⇧⌘Z`). The armed tool's button renders in the active state; Undo and Redo render at 0.3 opacity when their stack is empty and do nothing when clicked then.

CANVAS-003 — The Question button shows an 8×8 swatch of the working question color at its bottom-right. The Shape button shows the working shape kind's glyph and, when the working shape color is not `none`, the same 8×8 swatch in that color.

CANVAS-004 — Clicking Question or Shape arms that tool and toggles its flyout open or closed. Clicking Select or Text arms it and closes any open flyout. Pressing a tool's shortcut key arms it instantly with its current working choice and closes any flyout, never opening one.

CANVAS-048 — Arming Question, Shape or Text — by its dock button or its key ([KEY-013](keyboard.md)) — and every pick in a dock flyout (a color or a shape kind) first commits any open in-place text edit ([CANVAS-026](canvas.md)), then clears the node selection and the edge selection, closes any floating-toolbar popover and so hides the floating toolbar ([SEL-019](canvas-selection.md)). Arming Select keeps the selection as it is; Undo and Redo clear it by their own rule ([CANVAS-040](canvas.md)).
*Why:* the dock and its flyouts only choose what the next node is born as (CANVAS-007); a selection left standing beside them reads as if a pick would restyle the selected node.

CANVAS-005 — The Question flyout shows the four palette swatches in order Yellow `#F7D774`, Peach `#FCE7DA`, Lilac `#EBE3F0`, Sage `#DDEFE7`; the working color's swatch wears the active border. Picking a swatch sets the working color, arms the Question tool and closes the flyout.

CANVAS-006 — The Shape flyout shows the 12 shape kinds in a 4-column × 3-row grid in this order: square, rounded square, circle, triangle / diamond, hexagon, speech bubble, block arrow / oval, parallelogram, left brace, right brace. Below a divider sits a color row: `none` (the diagonal-slash swatch, the default) followed by the four palette colors. Picking a shape sets the working kind, arms the Shape tool and closes the flyout; picking a color sets the working shape color, arms the tool and keeps the flyout open.

CANVAS-007 — The working choices (question color; shape kind and color) persist until changed, are stored in the account's preferences ([OM-032](object-model.md)), and never restyle existing nodes.

CANVAS-008 — Tooltips: Select `Select — V`; Question `Question — Q · places one in <color name>, then back to Select · click for colors` (color name lowercase: yellow, peach, lilac, sage); Shape `Shape — S · places one <kind name>, then back to Select · click for the library` (kind name lowercase, e.g. `rounded square`); Text `Text — T`; Undo `Undo — ⌘Z`; Redo `Redo — ⇧⌘Z`. Flyout swatches: the color name, with ` — factory default` appended to Yellow; the shape flyout's `none` swatch `No fill (default)`; shape cells their kind name.

### Working setups

CANVAS-009 — Each creation tool carries a working setup ([OM-033](object-model.md), [OM-034](object-model.md)) beside its working choice. A new tool-created question is born with `shape: 'square'`, `fill: qColor`, `borderColor: 'none'`, `borderStyle: 'solid'`, `opacity: 100`, and the question setup's text color, size, bold, align, width and height. A new tool-created shape is born with `shape: shapeKind`, `fill: shapeColor` and the shape setup's text color, size, bold, align, border color, border style and opacity, sized by the remembered setup size when both width and height are set, else by the kind's factory size ([OM-036](object-model.md)).

CANVAS-010 — Every style change applied through the floating toolbar (Paste style included) merges its applicable fields into the working setup of each node type present in the styled selection: for questions the keys textColor, textSize, bold, align, and a palette fill sets the working question color; for shapes the keys textColor, textSize, bold, align, borderColor, borderStyle, opacity, a fill sets the working shape color, and a kind change sets the working shape kind. Between a flyout pick and a toolbar edit, the last write wins.
*Why:* creation defaults follow your styling — set one note small and the next note is small.

CANVAS-011 — Every committed resize (one in which the pointer moved at all, [SEL-014](canvas-selection.md)), snapped or not, merges the resized node's width and height into its type's working setup. Moves never do. Once any shape has been resized the remembered size overrides every kind's factory size for tool-created shapes and survives kind switches, since a kind change only changes geometry; an inserted shape keeps its own size rule ([ARROW-020](canvas-arrows.md)).

CANVAS-012 — The Text tool always creates the factory text node — a shape-type node of 180×44 with `shape: 'square'`, `fill: 'none'`, `borderColor: 'none'`, `borderStyle: 'none'`, text `#2D2D2D` at size 16, centered, opacity 100 — regardless of the setups; later style edits to such a node fold into the Shape tool's setup like any shape.

CANVAS-013 — Document-minted questions ([EDIT-040](documents-editing.md)) and arrow-inserted shapes ([ARROW-020](canvas-arrows.md)) are born from the setups — an inserted shape takes the setup's style and the working color but its own size, `round(0.8 × factory default)` ([ARROW-020](canvas-arrows.md)) — but never update them; pasted nodes ([CLIP-010](canvas-clipboard.md)) neither read nor update them.

CANVAS-014 — Undoing a style edit or a resize reverts the node, never the working setup.

### Creating nodes

CANVAS-015 — Question, Shape and Text are one-shot: a left-button press anywhere on the canvas with one armed — empty ground, an existing node or an arrow (CANVAS-017) — creates exactly one node centered on the press point, selects it alone, opens in-place text editing with empty text, closes any flyout, returns the tool to Select, and pushes one undo step. There is no sticky mode; a run of questions is `Q`, type, `Q`, type.

CANVAS-016 — Esc while a creation tool is armed (before placing) returns to Select ([KEY-012](keyboard.md)).

CANVAS-017 — A press on an existing node or arrow while a creation tool is armed creates the new node there exactly as on empty ground (CANVAS-015). The new node is appended on top of the stacking order (CANVAS-023), so it renders above the node under the press. The node or arrow underneath is not selected, moved or changed in any way ([SEL-002](canvas-selection.md)). To select or move it, return to Select first (`V`, Esc or the Select button).
*Why:* a large shape is often drawn as a border around smaller ones; it must not swallow the press that places them.

### Nodes

CANVAS-018 — Every question renders a "?" type badge at its top-left corner, offset (−7, −7) canvas units, 16×16 canvas units, scaling with the node but with a screen-size floor: it is scaled up by `max(1, 11 / (16 × zoom))` so it never renders smaller than about 11 screen px (below 68.75% zoom it stops shrinking). The badge renders wherever the canvas renders, including the read-only map, and never in any document surface. It is system-drawn and no styling operation can override it; conversion moves it instantly. Tooltip `Question node — compiles into documents`.

CANVAS-019 — The badge is hidden when the `Show type badge on questions` setting is off (default on).

CANVAS-020 — Node text renders in the body face, weight 500 (700 when bold), at the node's text size, line-height 1.35, aligned by `align`, wrapping within the node (including inside long words), and clipped at the node's bounds. Rectangular kinds (square, rounded square, circle, oval) render as boxes; the other eight kinds render as the kind's silhouette with per-kind text padding ([COMP-022](../design/components.md)).

CANVAS-021 — A node is "flat" when its fill is `none` or its kind draws as a silhouette; flat nodes have no shadow. A filled rectangular-kind node carries the soft resting shadow. The rule is keyed on fill presence and unchanged by fill opacity.

CANVAS-022 — Fill opacity applies to the fill color's alpha only (`opacity / 100`); border, text and badge render at full opacity.

CANVAS-023 — Nodes render in stacking order (later nodes on top); creation and paste append on top; Bring to front and Send to back move the selected nodes to either end ([SEL-045](canvas-selection.md)). Arrows render beneath all nodes, and document frames beneath all arrows ([FRAME-012](document-frames.md)).

### In-place text editing

CANVAS-024 — Double-clicking a node while the canvas is editable opens an in-place auto-growing text editor over the node with the node's text pre-selected; the node's own text is hidden meanwhile. The editor uses the node's font settings. Double-click does nothing on the read-only map.

CANVAS-025 — While editing: Enter commits; Shift+Enter inserts a newline; Esc commits; blur commits. A commit whose text differs from the node's text writes the text and pushes one undo step; a commit with unchanged text pushes none.

CANVAS-026 — Any canvas gesture that starts while an edit is open (press on ground, node, edge, handle) commits the edit first, so the gesture's own undo entry is separate from the edit's.

CANVAS-027 — Editing a node while a document is open in split or full-map layout updates that node's section header live ([DOC-020](documents.md)).

### Pan and zoom

CANVAS-028 — A plain wheel pans by the wheel delta (both axes). `⌘`/`Ctrl` + wheel zooms about the cursor: the wheel deltas of one animation frame are summed and applied as one zoom step with factor `exp(−Σdy × 0.005)`. Middle-button drag pans. On the read-only map, a left drag anywhere pans ([SPLIT-028](split-view.md)).

CANVAS-029 — Zoom is clamped to 5%–250%. A fresh canvas opens at 80% with pan (60, 60).

CANVAS-030 — Zooming about a point keeps the canvas point under that screen point fixed: `pan' = p − (p − pan) × z' / z`.

CANVAS-031 — The zoom widget (bottom-right) shows `−`, the zoom percent (rounded), `+`, a divider and the gear. `−` and `+` zoom by ÷1.25 and ×1.25 about the viewport center.

CANVAS-032 — Clicking the percent zooms to fit all nodes and document frames, tabs included ([FRAME-053](document-frames.md)): zoom = `clamp(min((W − 180) / bboxW, (H − 180) / bboxH), 5%, 115%)` (90px padding on each side) with the bounding box centered in the viewport; with no nodes it does nothing. Tooltip `Zoom to fit`.

CANVAS-033 — Pan and zoom changes are never undoable and never dismiss the member highlight.

### Map settings

CANVAS-034 — The gear (tooltip `Map settings`) toggles the MAP SETTINGS popover above the widget ([COMP-052](../design/components.md)): the eyebrow `MAP SETTINGS`, two checkbox rows `Show type badge on questions` and `Grid` (both default on), the footer note `Question colors live on the Question tool in the dock.`, and past a hairline the account rows ([ACCT-030](account-and-data.md)). Clicking a row toggles its setting. These two checkboxes are the only settings in the product.

CANVAS-035 — Both settings are account-wide preferences and apply to every canvas and to the read-only map alike.

CANVAS-036 — Opening MAP SETTINGS closes any floating-toolbar popover, block menu, library menu and flyout. It dismisses on any outside mousedown or Esc ([KEY-010](keyboard.md)).

CANVAS-037 — With `Grid` on, the canvas draws the hierarchical line grid of [COMP-002](../design/components.md); off, the canvas surface is plain.

### Undo and redo

CANVAS-038 — The canvas's undo is yours alone and covers the canvas only; each document's page has its own stack ([EDIT-080](documents-editing.md)), and `⌘Z` reaches one or the other by [KEY-014](keyboard.md): each entry records, for every item and field group ([ACCT-012](account-and-data.md)) your action changed, the value before and the version your action was based on (NEW-73). The stack holds 80 steps; a new undoable action clears the redo stack. `⌘Z` undoes, `⇧⌘Z` redoes; on this stack both are inert while the map is read-only.

CANVAS-039 — Undoable (one step each): node create; move, a drop into a frame included with the memberships it changes and the frames it grows ([FRAME-032](document-frames.md)); resize; delete; style change; restack (Bring to front, Send to back, [SEL-045](canvas-selection.md)); convert; arrow create, edit, re-anchor and delete; node text commit; paste; frame move and frame resize ([FRAME-021](document-frames.md), [FRAME-022](document-frames.md)). Never on this stack: document edits, header text typed on the page, mints, canonical answers and memberships changed on the page or by its chip — those are the page's ([EDIT-080](documents-editing.md)). On no stack at all: compiling; merging documents ([FRAME-041](document-frames.md)); renaming a document in the library or on its frame's tab; slides — adding, retitling, reordering, deleting ([PRES-013](presentation.md)) — pan and zoom, working-choice and working-setup changes, and the document and answer changes of the end-of-question dialog: `⌘Z` after an end-of-question act ([DEL-010](deletion.md)) restores the node but neither its memberships nor its answer.

CANVAS-040 — Undo writes back the recorded values of the step's groups that still hold the version the step saved; a group someone else — another person, or your own other tab or device — has saved since is skipped, and their newer change stands. Undoing a creation deletes the item only when none of its groups has been saved by anyone else since; otherwise the item stays. Undoing a deletion restores the item (the one write a deleted item accepts, [ACCT-013](account-and-data.md)). A step with nothing left to apply is dropped and the next one is undone in the same press; so is a step whose write-back would leave a document with no sections ([DEL-023](deletion.md)). Redo is the same in reverse. Undo and redo clear the node selection, the edge selection, any in-place edit and any open toolbar popover.

CANVAS-041 — The stacks live in memory only: they reset on canvas switch ([WS-006](workspace.md)) and are lost on reload. Other people's changes never enter them and never clear them ([COLLAB-052](collaboration.md)).

### Cursors

CANVAS-042 — Canvas ground cursor: `default` with Select armed; `crosshair` with a creation tool armed or during an arrow drag; `grabbing` during an endpoint re-anchor drag; the resize cursor of the handle during a resize; on the read-only map `grab`, `grabbing` while panning. Node cursor: `move` when editable with Select armed, `crosshair` when a creation tool is armed (CANVAS-017), `grab` on the read-only map.

## Edge cases

CANVAS-043 — Wheel events are consumed by the canvas (the page never scrolls).

CANVAS-044 — Zoom-to-fit on a single tiny node is capped at 115%; fit on a huge map may land at the 5% floor.

CANVAS-045 — Creating a node while a floating-toolbar popover is open closes the popover (the selection changes).

CANVAS-046 — Undo past a node's creation while its text editor is open: the editor closes with the selection ([CANVAS-040](canvas.md)).

CANVAS-047 — Undoing your move of a node that someone else has since retyped reverts the move and keeps their text: the box and the text are different groups ([ACCT-012](account-and-data.md)).

CANVAS-049 — Placing nodes inside a large shape: with a 1200×800 shape on the canvas, `Q` then a click inside the shape creates a question centered on the click, drawn above the shape, selected alone with its editor open; the shape is not selected and has not moved. Moving the shape later moves only the shape — a node drawn on top of a shape is not inside it.

CANVAS-050 — With a yellow question selected and the floating toolbar showing, opening the Question flyout and picking Sage clears the selection and hides the toolbar; the selected question stays yellow, and the next question placed is sage.

## Out of scope

Containment outside document frames: no node is ever inside another, and moving a shape never moves the nodes drawn on top of it; a document's frame is the one container, and it is not a node ([document-frames.md](document-frames.md)). Styles and exact dimensions of the dock, flyouts, badge, grid and widgets ([components.md](../design/components.md)); selection, marks and the floating toolbar ([canvas-selection.md](canvas-selection.md)); arrows ([canvas-arrows.md](canvas-arrows.md)); clipboard ([canvas-clipboard.md](canvas-clipboard.md)); snapping ([canvas-snapping.md](canvas-snapping.md)); the read-only map ([split-view.md](split-view.md)).
