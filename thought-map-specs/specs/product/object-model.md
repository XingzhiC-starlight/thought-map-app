# Object model

## Purpose

The data every other spec file talks about: the account's world of canvases and folders, the nodes and arrows inside a canvas, the documents compiled from its questions and the frame each draws on the map, the one canonical answer each question owns, and the canvas's presentation of slides. Every rule here is a structural invariant; the files that follow describe how the user changes these objects. IDs: `OM-`.

## Worked example

Mei signs in and opens her canvas "Human memory". On it sit a large circle shape labelled "HUMAN MEMORY", a yellow question "Why do we remember emotional events more vividly?", a sage question "Can a memory be edited after the fact?", and an arrow from the circle to the first question. She selects the two questions and presses Compile: a document "Why do we remember emotional events more vividly?" appears with two sections, and a frame named after it wraps the two questions on the map. Under the second section she writes "The reconsolidation literature says yes, within limits." That paragraph is now the canonical answer of the node "Can a memory be edited after the fact?": if she compiles a second document containing that question, the question leaves the first document for the second and the same paragraph comes with it. The circle shape never appears in any document.

## Behaviors

### Node

OM-001 — A node is `{id, type: 'question' | 'shape', text, x, y, w, h, style}` with `style = {shape, fill, textColor, borderColor, borderStyle, textSize, bold, align, opacity}`. `x, y` is the top-left corner in canvas units (unscaled pixels), `w, h` the size in canvas units. A question made by an import also carries `origin = {source, ref, rev, applied, place, grouped, was}`: which connector and card it came from, the card revision last applied, a fingerprint of the text and answer that import wrote (NEW-77), the card's list whose color the import last gave it (NEW-78), whether the import has applied the card's stay in Archive to the question's membership (NEW-81), and the list the card was in before it last went into Archive, empty while it is out (NEW-86); an origin saved without `grouped` reads as not grouped, and one without `was` as empty. Nothing made on the map has one, and paste does not copy it.

OM-002 — `type` is set by the creating tool and changes only through the explicit Convert action ([SEL-033](canvas-selection.md), [DEL-030](deletion.md)); no styling operation ever changes a node's type.
*Why:* fill = the user's; the system attaches no meaning to colors, except that an imported question starts in its card's list color (NEW-78).

OM-003 — Only question nodes compile into document sections; shape nodes never produce anything in a document.

OM-004 — `style.shape` is one of 12 kinds: `square`, `rounded`, `circle`, `triangle`, `diamond`, `hexagon`, `speech`, `arrow` (block arrow), `brace` (left brace), `braceR` (right brace), `oval`, `para` (parallelogram). A question always has `shape: 'square'`.

OM-005 — `style.fill` is a hex color or the literal `none` (transparent). A question's fill is always one of the four palette colors `#F7D774`, `#FCE7DA`, `#EBE3F0`, `#DDEFE7` — palette-constrained for life; no operation may give a question any other fill.

OM-006 — `style.borderColor` is a hex color or `none`; `style.borderStyle` is `solid | dashed | none`. A question always has `borderColor: 'none'` (questions are borderless for life).

OM-007 — `style.textSize` is one of 12, 14, 18, 24 for tool-created nodes (the factory text node uses 16); `style.bold` is a boolean; `style.align` is `left | center | right`.

OM-008 — `style.opacity` is an integer percent 0–100 (default 100) applied to the fill only; border and text never fade. A question always carries 100.

OM-009 — Empty `text` is a legal state for any node, questions included. The node renders without text; document surfaces show the placeholder "Untitled question" for a question with empty text (presentation only, never stored).

OM-010 — A question owns at most one canonical answer, keyed by the node's id and stored beside the canvas's documents, never on the node object. No canvas operation reads or writes it — the canvas's undo included — except the end-of-question dialog, which destroys it (OM-025, [DEL-014](deletion.md), [DEL-033](deletion.md)); the page's undo can ([EDIT-082](documents-editing.md)).

### Edge (arrow)

OM-011 — An edge is `{id, a, b, aAnchor, bAnchor, direction: 'none' | 'single' | 'both', headEnd: 'a' | 'b', routing: 'straight' | 'curved' | 'elbow', bend: {u, v} | null, style: {color, thickness, dash: 'solid' | 'dashed' | 'dotted'}}`. `bend` is the point a curved arrow is dragged through, measured against its two anchor points ([ARROW-007](canvas-arrows.md)); `null` is the default curve.

OM-012 — End identity is stable for the life of the edge: `a` is the node the creating drag started from, `b` the node it dropped on. No operation swaps `a` and `b`; Reverse ([ARROW-015](canvas-arrows.md)) changes `headEnd` only.

OM-013 — Each end binds to one anchor of its node, `left | right | top | bottom`, set at creation or by re-anchoring ([ARROW-026](canvas-arrows.md)); the system never reassigns an anchor as nodes move.

OM-014 — Creation defaults: `routing: 'curved'`, `bend: null`, `direction: 'single'`, `headEnd: 'b'`, `style: {color: '#9A7B4F', thickness: 2, dash: 'solid'}`.

OM-015 — `thickness` is one of 1, 1.5, 2, 3, 4.5.

OM-016 — No two edges share the same `{a, aAnchor, b, bAnchor}` pair in either orientation; every path that could create such a duplicate refuses it silently ([ARROW-004](canvas-arrows.md), [ARROW-027](canvas-arrows.md), [CLIP-023](canvas-clipboard.md)); a pasted Thought Map payload is the app's own and never carries one ([CLIP-032](canvas-clipboard.md)).

### Document and blocks

OM-017 — A document is `{id, name, createdAt, frame: {x, y, w, h}, role, blocks: Block[]}`. `createdAt` is a Unix millisecond timestamp. `frame` is the document's rectangle on the map in canvas units ([FRAME-010](document-frames.md)). `role` is `'archive'` on the canvas's archive ([FRAME-060](document-frames.md)) and absent on every other document; it is written once, when the archive is made, and a role this build does not know reads as absent (NEW-81).

OM-018 — A block is one of: `{id, kind: 'h1', nodeId}` (a section marker), `{id, kind: 'p', text, marks}` (a paragraph), `{id, kind: 'li', list: 'ul' | 'ol', depth: 0..3, text, marks}` (a list item).

OM-044 — `marks` is an array of `{start, end, kind: 'bold' | 'highlight'}`: half-open character ranges into the block's `text` (0 ≤ start < end ≤ text length), sorted by start; ranges of one kind never overlap or touch (adjacent runs merge), while a bold range and a highlight range may overlap. An absent or empty array means plain text. Marks are part of the block's text and save and win with it as one field group ([ACCT-012](account-and-data.md)). Section markers, nodes and documents' names carry no marks ([EDIT-065](documents-editing.md)).

OM-019 — An `h1` block is a pure membership marker: it stores only the id of a question node and contributes the section's position. It stores no text. H1 is the only heading level in the product.

OM-020 — A section renders as the node's `text` (the header) followed by the node's canonical answer, in place. Editing the header edits the node's text; editing the body edits the canonical answer. One node, one header string, one answer, everywhere.

OM-021 — Membership rule: across all of a canvas's documents there is at most ONE `h1` block per `nodeId` — a question belongs to at most one document ([FRAME-001](document-frames.md)). Every add-to-document operation is idempotent: adding a question that is already a member jumps to its section and never creates a second one; adding a question that belongs to another document moves its section there ([FRAME-002](document-frames.md)).

OM-022 — The canonical answer store is `answers: {[nodeId]: Block[]}` holding `p`/`li` blocks only. An absent key, and an empty array, both mean "unanswered".

OM-023 — `p`/`li` blocks inside `doc.blocks` are document-local. Above the first `h1` they are the document's free blocks (rendered muted). Below the first `h1` they are frozen materializations left by the retired "Keep in documents" ([DEL-015](deletion.md)), found only in documents saved before it was removed: ordinary text owned by this document alone, rendered in normal ink, immune to every other question's operations. No act creates them any more.

OM-024 — Ownership of a body block is explicit, never positional: a document-local block sitting directly below a section marker is never absorbed into that section's canonical answer.

OM-025 — A question removed from its document keeps its canonical answer as latent data with no warning; the map shows it read-only as the question's note (NEW-76), and adding the question to any document surfaces it again intact, editable. Emptying an answer (removing its last block) leaves the question unanswered. The latent answer is destroyed only by the end-of-question dialog ([DEL-010](deletion.md)) or by deleting its canvas.

OM-026 — A question's answer counts as "written" when any of its blocks holds non-whitespace text. Whitespace-only blocks never count.

### Canvas, folder, world

OM-027 — A canvas is shared content plus one placement per person in it. The shared part is `{id, name, ownerId, content}` where `content = {nodes, edges, docs, answers, slides}`; it is the same for everyone in the canvas. Each person's placement is `{role: 'owner' | 'editor' | 'viewer', ink, folderId: string | null, ord, lastOpened, view}` where `view = {pan: {x, y}, zoom, openDocId, layout: 'doc' | 'split' | 'map', libCollapsed, fitPending, docStates: {[docId]: {layout?, scroll?, fullWidth?}}}`; it is that person's alone ([COLLAB-016](collaboration.md), [ACCT-026](account-and-data.md)).

OM-028 — Canvas sealing: a canvas is a closed world. Its nodes, arrows, documents and canonical answers exist only within it; no act on one canvas reads or writes another; no surface aggregates content across canvases. Membership, compile, the live link and the split map are all canvas-local.
*Why:* the compile gradient assumes a map whose questions belong together; one unbounded map would erode that as the tool is used for more than one thing.

OM-029 — A folder is `{id, name, createdAt, ord}`. Folders are one level deep: a folder contains canvases only, never folders, and a canvas is in exactly one folder or at the root.

OM-030 — Ordering is manual, never recency. Items carry an integer `ord`; the root is ONE interleaved sequence of root canvases and folders sorted by `ord`; inside a folder, its canvases sort by `ord`. Opening a canvas never re-sorts; `lastOpened` exists for launch restore only ([WS-001](workspace.md)).

OM-031 — A created or moved item takes the FIRST slot of its container: `min(ord) − 10` over the container's remaining items (both root canvases and folders count at the root; an empty container seeds at 0). A reorder drop rewrites the whole container's `ord`s as multiples of ten (0, 10, 20, …).

OM-032 — A user's world is `{canvases, folders, preferences}` — the canvases they own or are a member of, each seen through their own placement, and their own folders and preferences — where preferences = `{atHome, curCanvasId, homeView: 'grid' | 'list', homeLoc: folderId | null, settings: {grid}, qColor, shapeKind, shapeColor, qSetup, shapeSetup}`. Preferences are tool and posture state, not map content; sealing governs content only.

OM-033 — The Ideator tool's working setup is `qSetup = {textColor, textSize, bold, align, w, h}` (factory `#2D2D2D`, 14, false, center, 210, 88); its working color is `qColor` (factory `#F7D774`).

OM-034 — The Shape tool's working setup is `shapeSetup = {textColor, textSize, bold, align, borderColor, borderStyle, opacity, w: number | null, h: number | null}` (factory `#2D2D2D`, 14, false, center, `#2D2D2D`, solid, 100, null, null); its working choice is `shapeKind` (factory `square`) and `shapeColor` (factory `none`).

OM-035 — Ids are opaque strings minted by the client from at least 122 random bits, so two people creating items at the same moment never collide; they must be unique within their scope (nodes, edges, docs, blocks and slides within a canvas; folders within the account). No create path — tool, paste, mint, insert shape, compile, import — reuses an id its scope already holds; an import's question and its first answer take ids derived from the canvas, the source and the card instead of random ones (NEW-77), so every device that imports one card names the same items and the server's refusal keeps them single; the only path that brings an id back is undoing that same item's deletion ([CANVAS-040](canvas.md)). The server refuses a create that reuses an id ([ACCT-052](account-and-data.md)). Canvas ids are minted the same way and are unique across all accounts.

OM-041 — Order is carried by position keys, not by array index: the documents of the library ([DOC-002](documents.md)), the blocks of a document, the blocks of each canonical answer, the nodes' stacking order and the slides of the presentation each sort by a position key chosen between the keys of the item's neighbors at the moment it is placed (ties broken by id). Inserting, moving or removing one item never rewrites another's key, so two people inserting at the same spot both keep their item. The canvas's `docs` and the arrays of OM-017, OM-022, OM-043 and CANVAS-023 are these sorted orders; a compiled document takes a key before the first ([DOC-014](documents.md)); Bring to front and Send to back ([SEL-045](canvas-selection.md)) give a node a key beyond either end.

OM-042 — Every canvas has exactly one owner, its creator, for its whole life; its other people are editors or viewers ([COLLAB-001](collaboration.md)). Roles govern who may change the shared part; nobody's placement can be changed by anyone else.

### Presentation

OM-043 — A canvas's presentation is its ordered `slides` ([PRES-001](presentation.md)); it has no record of its own. A slide is `{id, title: string | null, nodeIds: string[]}`: `title` is the typed title, `null` while the slide follows its default ([PRES-004](presentation.md)); `nodeIds` names the nodes it shows, of either type. A slide stores no text, style or position of any node — it renders them as they are — and arrows are never named, only derived from the nodes. Ids of deleted nodes stay in `nodeIds` and render nothing, so undoing a deletion returns the node to its slides. No canvas operation, compile or document edit ever changes a slide.

### Factory sizes

OM-036 — Factory default sizes, used when no remembered working-setup size overrides them: question 210×88; square and rounded square 130×110; circle 130×130; triangle 160×120; diamond 170×120; hexagon 180×110; speech bubble 190×120; block arrow 190×90; left and right brace 150×120; oval 175×105; parallelogram 180×100; text node 180×44.

OM-037 — The minimum node size is 60×36 in canvas units; every path that sets a size (resize, paste, external paste) clamps to it.

## Edge cases

OM-038 — A fresh canvas is born empty: no nodes, edges, docs, answers or slides; `pan {60, 60}`, `zoom 0.8`, `openDocId null`, `layout 'split'`, `libCollapsed false`, `fitPending false`, `docStates {}`.

OM-039 — A document always has at least one section: the act that removes its last section deletes the document with it ([DEL-025](deletion.md)). Only a document saved before that rule may still hold zero sections ([DEL-028](deletion.md)).

OM-040 — No two documents hold sections for the same question. A canvas saved before this rule may still hold such a pair; the next act that puts the question into a document takes it out of both ([FRAME-050](document-frames.md)).

## Out of scope

Styles for how these objects render (design files); the transport and storage of the world ([account-and-data.md](account-and-data.md)); clipboard payload shapes ([canvas-clipboard.md](canvas-clipboard.md)).
