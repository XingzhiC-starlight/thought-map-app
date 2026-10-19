# Presentation: slides of the map, presenting and export

## Purpose

How a canvas shows its thinking one step at a time: the canvas's one presentation, an ordered list of slides, each slide a chosen set of nodes drawn beneath a title; adding a slide from a selection; the presentation view where slides are reordered, retitled and deleted; presenting full screen; and downloading one slide as a PNG or the whole presentation as a PDF. A slide owns no content of its own beyond its title: it names nodes and always shows them as they are now. Exact styles are in [components-presentation.md](../design/components-presentation.md). IDs: `PRES-`.

## Worked example

Mei wants to walk her seminar through "Human memory". She marquees the big "HUMAN MEMORY" circle and the yellow question "Why do we remember emotional events more vividly?" and clicks `Add slide` in the floating toolbar: the toast says `Added as slide 01`, and a `PRESENTATION` row reading `1 SLIDE` appears at the foot of the library. She shift-clicks two more questions into the selection and clicks `Add slide` again: `Added as slide 02`. She clicks the `PRESENTATION` row and the presentation view replaces the map. The sorter on the left shows two thumbnails and the stage shows slide 01; she clicks the second thumbnail and the stage shows slide 02, titled "Why do we remember emotional events more vividly?" at the top left with its four nodes and the arrows between them laid out below, as on the map. She clicks the title, types "Emotion and memory" and presses Enter. She drags slide 02 above 01, presses `Present`, and steps through with the arrow keys; Esc brings her back. `Download PDF` saves "Human memory — presentation.pdf" with two pages. Back on the map she retypes one question; when she reopens the view, the slide already shows the new wording.

## Behaviors

### Slides and what they show

PRES-001 — Every canvas holds exactly one presentation: its slides in order ([OM-043](object-model.md)). The presentation has no name and no record of its own; a fresh canvas has none. Slides are shared content: the same for everyone in the canvas, saved and delivered live like any item ([ACCT-012](account-and-data.md), [COLLAB-050](collaboration.md)).

PRES-002 — A slide shows its title (PRES-004) and, below it, its graph: every node it names that still exists, and every arrow whose two ends are both among those nodes. Shapes and text nodes appear like questions; arrows are never chosen directly.

PRES-003 — A slide is live: its nodes render as they are now — text, style, size and their positions relative to each other — so an edit on the map, by anyone, shows on every slide that names the node on the same frame it lands on the map. Nothing on a slide is ever a frozen copy.

PRES-004 — The title: the slide's typed title when it has one, else its default title. The default is the trimmed text of the first question, in compile reading order ([DOC-011](documents.md)), among the slide's existing nodes; `Untitled question` when that question's text is empty; `Untitled slide` when the slide holds no question. The default is live: it follows that question's text, and when the question is deleted or converted to a shape the next question in reading order gives the title.

PRES-005 — A typed title is one plain-text string and replaces the default for good. Committing an empty or whitespace-only title, or exactly the current default text, stores no typed title, and the slide follows its default again.

### Adding a slide

PRES-010 — The node bar shows the `Add slide` chip whenever at least one node is selected — questions, shapes or both ([SEL-022](canvas-selection.md)). Clicking it appends one new slide at the end of the presentation naming exactly the selected nodes, with no typed title, and toasts `Added as slide 0N` (N = its position, two digits). Arrows in the selection are ignored (PRES-002); an arrow-only selection shows the arrow bar and no chip.

PRES-011 — The selection, the map and the view are left exactly as they were, so the user can widen or change the selection and add the next slide at once. Adding never opens the presentation view.

PRES-012 — Adding a selection that matches an existing slide makes another slide; a presentation may show the same nodes twice.

PRES-013 — Adding a slide is never undoable ([CANVAS-039](canvas.md)); a slide leaves only by `Delete slide` (PRES-031).

### The presentation entry in the library

PRES-020 — The expanded library ends with the presentation section ([CDOC-009](../design/components-document.md)), below the document rows and always in view: the eyebrow `PRESENTATION`, then one row `Presentation` over the meta `N SLIDES` (`1 SLIDE`). With no slides the row is replaced by the line `No slides yet — select nodes on the map and press Add slide.` Clicking the row opens the presentation view (PRES-022) on its first slide.

PRES-021 — The collapsed rail shows, while the presentation has at least one slide, a divider and one presentation tile below the document tiles ([CDOC-012](../design/components-document.md)), tooltip `Presentation — N slides` (`1 slide`). Clicking the tile opens the presentation view; it is one of the rail's non-browsing places, with the compass and, in full-document layout, the expand chevron ([DOC-007](documents.md)): the open document stays open behind the view.

### The presentation view

PRES-022 — The presentation view replaces the whole canvas shell — library, document pane, map and their chrome — the way the Canvases page does, and closing it returns to the shell exactly as it was: the same document, layout, pan, zoom and selection. Opening it commits any in-place edit and closes menus, popovers and flyouts; it is never stored, so a reload or a canvas switch never lands in it.

PRES-023 — The view shows a top bar, the slide sorter at the left and the stage at the right ([CPRS-001](../design/components-presentation.md)). The top bar holds the back button `⟨` (tooltip `Back to the map — Esc`), the eyebrow `PRESENTATION` with the canvas's name, and at the right `Download PDF` and the dark `Present`. The sorter lists every slide in order: its two-digit ordinal, a thumbnail and its title. One slide is current: its sorter row is active and the stage shows it at the largest 16:9 size that fits.

PRES-024 — Clicking a sorter row makes it current. With no field focused, `↑` and `↓` step the current slide; at either end the key does nothing ([KEY-027](keyboard.md)).

PRES-025 — Esc closes the view after any open menu ([KEY-010](keyboard.md)); so does the back button.

### Editing slides

PRES-030 — The owner and editors retitle a slide by clicking the stage's title: it becomes an auto-growing input holding the current title, all of it selected. Enter, Esc and blur commit (PRES-005); the field holds one line of text, so Shift+Enter commits too. Retitling is not undoable.

PRES-031 — Each sorter row has a `⋮` (tooltip `Slide actions`) opening a menu: `Download PNG`, then `Delete slide` in the destructive ink. `Delete slide` removes the slide at once with no dialog — the nodes it named are untouched, and only the slide and its typed title go — and toasts `Slide deleted`. Not undoable. The next slide becomes current, or the previous one when the deleted slide was last; deleting the only slide closes the view.

PRES-032 — Dragging a sorter row reorders: dropping on another row moves the slide directly before it; dropping on the end zone below the last row moves it to the end; the target shows a 2px amber top border; dropping a row on itself changes nothing. Ordinals renumber at once. Reordering is not undoable.

PRES-033 — A viewer ([COLLAB-003](collaboration.md)) opens the view, steps through it, presents and downloads, but sees the title as text, drags nothing, and gets a `⋮` menu holding `Download PNG` alone.

### Rendering a slide

PRES-040 — A slide is a 16:9 page of 1280 × 720 slide units on a white ground, drawn the same way everywhere it appears — stage, thumbnail, presenting, PNG and PDF — only scaled ([CPRS-020](../design/components-presentation.md)). The title sits at the top left; the graph fills the area below it.

PRES-041 — The graph is drawn by the canvas renderer with editing disabled and every system mark off: no grid, no document frames ([FRAME-010](document-frames.md)), no selection, member, remote or arrival outlines, no handles, dots, guides, pointers or tags. Type badges follow the `Show type badge on questions` setting ([CANVAS-019](canvas.md)). Nodes keep their stacking order ([CANVAS-023](canvas.md)); arrows draw beneath them.

PRES-042 — Fit: the bounding box of the slide's existing nodes, padded by 24 canvas units on every side, is scaled to fit the graph area — `scale = min(areaW / boxW, areaH / boxH, 2)` — and centered in it. The type badge's size floor ([CANVAS-018](canvas.md)) uses this scale as its zoom. A slide whose nodes are all gone shows its title over an empty area.

### Presenting

PRES-050 — `Present` (tooltip `Present from this slide — full screen`) asks the browser for full screen and shows the current slide alone, as large as fits, centered on the dark action ink. Where full screen is refused, the same presentation fills the window instead.

PRES-051 — While presenting, `→`, `↓`, Space, PageDown, Enter and a click show the next slide; `←`, `↑` and PageUp the previous; Home and End the first and last ([KEY-027](keyboard.md)). At either end the key does nothing; there is no end screen. Slides change as same-frame cuts.

PRES-052 — Nothing but the slide is on screen: no counter, no controls, no hint. The pointer hides after 2s without movement and shows again when it moves.

PRES-053 — Esc, or the browser leaving full screen, ends presenting and returns to the presentation view with the slide last shown as the current one.

### Downloading

PRES-060 — `Download PNG` downloads one image of that slide: 1920 × 1080 pixels (the slide at 1.5×), exactly as it renders (PRES-040), named `<canvas name> — slide 0N.png`.

PRES-061 — `Download PDF` (tooltip `Download every slide as one PDF`) downloads one file: one landscape page of 960 × 540 points per slide, in presentation order, each page carrying its slide's 1920 × 1080 image edge to edge, named `<canvas name> — presentation.pdf`. While the file is being made the button reads `Preparing…` and is inert; then the browser's own download takes over. There is no toast.

PRES-062 — Both downloads are made on the device from what the device shows; nothing is sent anywhere. They wait for the product's fonts to load first. In a file name the canvas name is `Untitled canvas` when empty, and each character a file name cannot hold (`/ \ : * ? " < > |`) becomes `-`.

## Edge cases

PRES-070 — Deleting a node leaves its id on the slides that name it, drawing nothing; undoing the deletion ([CANVAS-040](canvas.md)) brings it back onto those slides. A pasted copy is a new node ([CLIP-010](canvas-clipboard.md)) and is on no slide.

PRES-071 — A question converted to a shape stays on its slides, drawn as the shape; if it gave the default title, the next question in reading order now does (PRES-004).

PRES-072 — Moving one of a slide's nodes far from the others shrinks that slide's graph to keep every node in the area; the slide follows the map's layout and has none of its own.

PRES-073 — Another person's slide changes land live in the view ([COLLAB-050](collaboration.md)): a slide they add appears in the sorter, a title they type shows on the stage, and a reorder renumbers the rows. A title field you are typing in keeps your text ([COLLAB-051](collaboration.md)). When someone else deletes the current slide, the next one becomes current as in PRES-031; when they delete the slide whose title you are editing, the edit is discarded and the toast `<name> deleted what you were editing` shows ([COLLAB-053](collaboration.md)); when the last slide goes, the view closes.

PRES-074 — Presenting while someone edits the map shows their edits as they land. When the slide on screen is deleted, the slide that takes its place shows; when none is left, presenting and the view both end.

PRES-075 — Deleting the canvas destroys its presentation with it ([DEL-043](deletion.md)); leaving a canvas leaves its presentation too.

## Out of scope

More than one presentation per canvas; changing which nodes a slide names after it is added (delete it and add a new one); slides showing anything other than a title over map nodes — free text, images, notes, other layouts; speaker notes, transitions, builds within a slide, timers; PowerPoint or editable-text PDF export; sharing or publishing a presentation outside its canvas. Exact styles ([components-presentation.md](../design/components-presentation.md)).
