# Canvas clipboard: copy and paste

## Purpose

`⌘C`/`⌘V` on the canvas: copying nodes to the system clipboard in three flavors, pasting a Thought Map payload as new nodes, pasting a Miro board copy as positioned notes with its connectors, and pasting any other text or HTML as note shapes. IDs: `CLIP-`.

## Worked example

Mei selects two questions and the arrow between them and presses `⌘C`. In a chat window `⌘V` pastes two lines of plain text. Back on the canvas, with the pointer over an empty area, `⌘V` drops two new yellow questions and an arrow between them, centered on the pointer, selected; they carry the same texts but belong to no document and have no answers. Pressing `⌘V` again without moving drops a second copy offset 16px down and right. Later she copies six sticky notes in Miro and pastes: six bordered square notes land at their true relative positions with the connectors between them as arrows, and a toast says `Pasted 6 notes, 3 arrows`. She marquees them and clicks `→ 6 questions`.

## Behaviors

### Copy

CLIP-001 — `⌘C` is intercepted only when: the app is inside a canvas (not on the workspace page), no text field or textarea is focused, no modal is open, no document text is selected (the page selection is collapsed), no block selection stands on the page, and at least one node is selected. Otherwise the native copy proceeds untouched.

CLIP-002 — The payload is `{kind: 'thought-map', nodes, edges}`: deep copies of the selected nodes and of the arrows whose BOTH ends are selected. Document frames are never copied ([FRAME-010](document-frames.md)), and pasting inside a frame never adds a question to its document ([FRAME-035](document-frames.md)).

CLIP-003 — `text/plain` receives the selected nodes' non-empty trimmed texts, newline-joined in compile reading order ([DOC-011](documents.md)), so pasting into other apps yields readable text.

CLIP-004 — `text/html` receives one wrapper element carrying the full payload JSON, URL-encoded, in the attribute `data-thought-map`, containing one block element per node with its escaped text in compile order. This is the portable carrier.

CLIP-005 — The custom type `application/x-thought-map` receives the payload JSON, set best-effort (a browser that refuses custom types loses nothing: readers check the custom type first, then the HTML attribute).

CLIP-006 — A copy resets the paste cascade (CLIP-009).

### Paste: guards and routing

CLIP-007 — `⌘V` is inert on the workspace page, while a text field or textarea is focused, while a modal is open, while a node's in-place editor is open, whenever the map is read-only ([SPLIT-001](split-view.md)), in split layout whenever the page is the active side ([SPLIT-012](split-view.md)), and while a block selection stands on the page, which takes the paste ([EDIT-071](documents-editing.md)). Inert means the native paste proceeds and the canvas does nothing.

CLIP-008 — Flavors are tried in order and the first that yields content wins: the custom-type payload; the payload in the `text/html` attribute; the Miro carrier in `text/html`; external HTML block runs; `text/plain` lines. Clipboard content that yields nothing is a silent no-op with no undo entry and no toast.

CLIP-009 — The paste point is the pointer's canvas position when the pointer is over the canvas, else the viewport center. If the paste point is within 8 canvas units on both axes of the previous paste point the cascade counter increments and the batch is offset by `+16 × counter` on both axes; otherwise the counter resets to 0.

### Paste: Thought Map payload

CLIP-010 — A payload materializes as NEW nodes: every pasted node and arrow gets a freshly minted id ([OM-035](object-model.md)) and never reuses its source's id — even when the source is still on this canvas, which is the common case; arrows are remapped onto the new ids; relative layout is preserved; the batch's bounding box is centered on the paste point (plus the cascade offset); positions are rounded to whole canvas units.

CLIP-011 — Payload validation: a node needs a string id, a `type` of question or shape, and numeric `x, y, w, h`; anything else is dropped. Text defaults to empty; width and height are floored to 60×36; missing style fields default (`shape: 'square'`, `bold: false`, `align: 'center'`, `opacity: 100`). An arrow needs both its ends among the surviving nodes; an arrow lacking anchors, routing or style gets nearest-side anchors (by center offset direction), `direction 'none'`, `headEnd 'b'`, `routing 'straight'`, and the default style; a missing `bend`, or one without numeric `u` and `v`, becomes `null`. A payload with no surviving node is not a payload (fall through).

CLIP-012 — A pasted question whose fill is outside the palette takes the working question color.

CLIP-013 — The pasted nodes become the selection (the arrow selection clears), the tool is Select, no text editor opens, the member highlight is dismissed, the paste is one undo step, and no toast is shown.

CLIP-014 — A pasted copy of a question is a new, unanswered question that belongs to no document: only its text and style are copied, and its text is a new string, not a live-linked alias. Nothing keyed by the source's id — its canonical answer, its section markers, its memberships — is copied, moved or re-pointed to the copy. The canvas clipboard never carries written material.

CLIP-015 — Pasted nodes never read or update the working setups.

### Paste: Miro structured content

CLIP-016 — With no Thought Map payload present, the `text/html` flavor is scanned for Miro's carrier: the marker `(miro-data-v1)` followed by a base64 run (whitespace tolerated; the closing marker optional; scanned raw and, failing that, after entity-decoding the HTML; HTML over 4 MB is not scanned; a run under 8 characters is ignored).

CLIP-017 — Decoding: base64 → bytes; every byte is shifted by one constant modulo 256 — the shift that turns byte 0 into `{` is tried first, then every other shift whose first 32 bytes decode to printable ASCII, tab, CR or LF — until the result parses as UTF-8 JSON of the shape `{isProtected?, data: {objects: [...]}}`. A copy-protected envelope (`isProtected` true) or an undecodable one is not Miro content (fall through).

CLIP-018 — Objects whose widget type is `shape`, `sticker` or `text` become shape nodes; frames, images, drawings, link cards, embeds, documents, groups and every other type are skipped, leaving surviving objects' original array indices intact (connectors reference objects by index).

CLIP-019 — Position: a widget's stored offset is its absolute center. A widget stored relative to a parent (`parentOffsetPx`) resolves through the parent chain: `center = parentCenter + offset × parentScale − parentSize × parentScale / 2`. A broken or cyclic chain, or one deeper than 16, skips that widget only.

CLIP-020 — Size: shapes and text use the stored width and height times the widget's scale; sticky notes use 199×228 times scale; a text widget with no stored height is `22 × lineCount + 14` tall. Sizes are rounded and floored to 60×36; the node's top-left is `center − size / 2`, rounded.

CLIP-021 — Kind: known Miro shape codes map 3 → square, 4 → circle, 8 → diamond, 10 → parallelogram, 24 → right brace; any other code, and every sticky note and text widget, is a square. Every imported node wears the factory arrival look — `fill 'none'`, 2px `#2D2D2D` solid border, text `#2D2D2D` size 14 centered, opacity 100; source-app colors are never mapped. Rich text flattens to plain lines (CLIP-025's HTML rule); rotation is dropped.

CLIP-022 — At most 100 widgets become nodes, taken in payload order; connectors are then filtered to the survivors.

CLIP-023 — A connector (widget type `line`) becomes an arrow when both of its ends name distinct imported widgets. Its style JSON: a non-zero `a_start` puts a head at A, a non-zero `a_end` at B → `direction` both / single / none, with `headEnd` B unless only A has a head; `lt` 0 → straight, 1 → elbow, anything else → curved. Arrow style is the creation default and the arrow is unbent (`bend: null`); a connector's own control points are not carried. A snapped end (its stored normalized point present and `positionType` ≠ 1) anchors on the side nearest that point (ties: left, right, top, bottom); an auto-attached end anchors on the side of its node nearest the other end's resolved anchor point when that end is snapped, else nearest the other node's center. Floating ends, self-loops and duplicates of an already-produced `{a, aAnchor, b, bAnchor}` pair (either orientation) are dropped.

CLIP-024 — Placement, cascade, selection and undo follow the payload rules (CLIP-010, CLIP-013). Toast `Pasted N notes, M arrows` with singulars `1 note` / `1 arrow` and the arrow clause omitted when no arrow arrived. A Miro envelope with nothing materializable falls through to the text rungs.

### Paste: external text

CLIP-025 — External HTML becomes entries: comments and `script`/`style` blocks removed; closing `p`, `div`, `li`, `td`, `tr`, `h1`–`h6`, `blockquote` tags and every `br` become line breaks; remaining tags are stripped; entities decoded (`&lt; &gt; &quot; &apos; &nbsp; &amp;` and numeric decimal/hex); whitespace runs collapse to one space; one entry per non-empty trimmed line. If HTML yields no entry, `text/plain` yields one entry per non-empty trimmed line (CRLF tolerated).

CLIP-026 — Each entry becomes a 210×88 shape node in the factory arrival look (CLIP-021) with the entry as its text. A single entry lands centered on the paste point; several lay out a grid of `ceil(√N)` columns with 24px gaps between cells, the whole grid centered on the paste point; positions rounded. At most 100 entries per paste.

CLIP-027 — The batch becomes the selection, is one undo step, and toasts `Pasted N notes` (`Pasted 1 note`). Promotion to questions is the Convert action ([SEL-033](canvas-selection.md)): paste a board, marquee, convert once.

## Edge cases

CLIP-028 — The node clipboard is the operating system's clipboard and is never persisted by the app.

CLIP-029 — Pasting with the pointer outside the canvas (over the library or a document pane) still pastes, at the viewport center.

CLIP-030 — Copying with the Shift key or other modifiers has no special meaning.

CLIP-031 — A payload copied from a different canvas or account pastes like any payload: ids are reminted, memberships and answers never travel.

CLIP-032 — A Thought Map payload is trusted to be the app's own: it carries no duplicate arrows, so the payload rung does not de-duplicate; only the Miro mapper does ([CLIP-023](canvas-clipboard.md)).

CLIP-033 — A paste never changes its source. Copy an answered question that is a section of a document and paste it on the same canvas: the copy appears on the map only, unanswered, with no section in any document and no member highlight; the source keeps its text, its answer and its section. Then edit the copy's text, add the copy to the source's document (it gets its own new, empty section beside the source's) and write an answer under it, and finally delete the copy: through every step the source's header, answer and section stay exactly as they were, and its document lists the same sections in the same order.
*Why:* the prototype pasted copies that shared the source's identity — the copy arrived pre-answered, and editing it emptied the source's section out of its document.

## Out of scope

Cut (`⌘X`) of canvas nodes and duplicate (`⌘D`) are not in the product; cutting text and blocks on the page is ([EDIT-070](documents-editing.md)). Mapping source-app colors is not in the product.
