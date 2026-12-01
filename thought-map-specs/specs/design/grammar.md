# Visual grammar

## Purpose

These are the global rules every surface obeys: what may be rounded, how floating chrome floats, which colors are reserved, what chrome is banned, and the copy conventions. They put the Quiet Ink principles in [system.md](system.md) into practice. Components cite these rules instead of restating them. Tokens are in [tokens.json](tokens.json). IDs: `GRAM-`.

## Worked example

A new popover for the arrow color has a `surface-raised` fill, a 10px radius and `shadow.pop`, which is a 1px hairline ring plus a soft blur and no border. Its title is a sentence-case label, `Arrow color`, set at 12px 600 in `text-3`. Below the title sit five 22px swatches with 4px corners, each drawn through the paint table so it reads right in either theme. The current swatch wears a 2px Signal ring. The popover opens below its trigger and never shows a pointer arrow, a scrim, or a line of instructions. Its one native tooltip reads `Arrow color`. A dock flyout would look the same, because every floating strip and panel shares one family.

## Behaviors

### Soft, flat, continuous

GRAM-001 — Panes, pages and the canvas are flat and square: they meet the window edge and each other along a single 1px `line`. Everything that floats above them, along with buttons, rows and fields, takes a radius from the inventory (GRAM-002).

GRAM-002 — The radius inventory is exhaustive ([tokens.json](tokens.json) `radius`):

- 4px (`xs`): menu rows, swatches, checkboxes, small `⋮` buttons, outline and block rows, remote name tags, and the square node kind.
- 6px (`sm`): buttons, chips, inputs, dock and toolbar cells, segmented-control segments, library rows and rail tiles.
- 8px (`md`): menus, tile faces, document frames, segmented-control troughs, the toast, sorter rows and the slide on the stage.
- 10px (`strip`): the floating toolbar, popovers, flyouts, the page menu, the selection bar and the drag chips.
- 12px (`lg`): dialogs, the dock and Map settings.
- 999px (`pill`): the `Viewing map` pill.
- 2px: small marks, namely resize handles, the marquee, the dock's color dot, highlighter marks and the border preview.

Circles (50%) are reserved for marks: connection dots, endpoint handles, anchor previews, the type badge, the status dot, the opacity thumb and stops, and collaborator initials. The shape kinds rounded square (14px), circle and oval (50%) are user content. Nothing else is rounded.

GRAM-003 — There is one chrome family. Anything that floats (the dock, zoom widget, toolbar, flyouts, popovers, menus, chips, the toast and dialogs) floats by a 1px hairline ring and a soft blur, in three steps: `shadow.float`, `shadow.pop` and `shadow.modal` ([SYS-030](system.md)). Floating chrome never draws a CSS border. There are no cards, sheets or bubble metaphors, and no pointer arrows.

GRAM-004 — There is no scrim anywhere except behind a modal dialog (`scrim`).

GRAM-005 — Sections on the page are typography, not containers. The page is one continuous surface separated by headings, indentation and whitespace, with no per-section borders, backgrounds or cards.

GRAM-006 — Double-click renames everywhere a name is shown as text: library rows, canvas nodes, outline rows, document frame tabs, workspace tiles and folder titles. The document title is a permanently live inline input instead. Every rename starts with the whole text selected, never with the caret moved to the end. So does every edit that opens on existing text in its own field, such as the node editor ([CANVAS-024](../product/canvas.md)) and the slide title ([PRES-030](../product/presentation.md)). The caret goes to the end only when the user presses →, which collapses the selection after the last character (← collapses it before the first). From then on the field behaves as any text field. Esc ends these edits according to what the field holds. Where it edits content, as in the node editor ([CANVAS-025](../product/canvas.md)) and the slide title ([PRES-030](../product/presentation.md)), Esc commits like Enter. Where it edits a name, as in every rename, Esc cancels and restores the name ([KEY-023](../product/keyboard.md)).

GRAM-007 — Actions live in one overflow (`⋮`) menu per item, not in icon rows. Destructive actions sit last in the menu, below a 1px divider, in `danger`, and behind their confirmation dialog when the act destroys content.

### Chrome doctrine

GRAM-008 — Banned: banners, overlays, onboarding tours, tooltip tours, persistent legends, loading spinners, update or install prompts, empty-state illustrations, and any always-visible instruction. The read-only map is marked by the `Viewing map` pill alone. Gestures teach themselves.

GRAM-009 — Quiet hints are an exhaustive list. They live only inside opened popovers and menus or in the browser's native tooltip layer:

- the insert menu footer `Type #, -, 1. + space · Tab indents lists`
- the Map settings footer `Question colors live on the Question tool in the dock.`
- the `Rename` menu rows' small suffix `or double-click`
- the empty-library copy `No documents yet — select questions on the map and press Compile.`
- the empty-presentation copy `No slides yet — select nodes on the map and press Add slide.` ([PRES-020](../product/presentation.md))
- the empty-document hint `Write the answer — or paste one back from your AI chat.`
- native `title` tooltips throughout, including shortcut mentions

Do not add more.

GRAM-010 — Loading states show the bare canvas or paper and nothing on it. A failed load shows one centered sentence, 12.5px in `text-3`, and nothing else ([CDLG-031](components-dialogs.md)).

GRAM-011 — Empty states show only the create affordance (workspace), the one empty-library line (library) or the one empty-presentation line (the library's presentation section). There is no copy beyond that and no illustration.

GRAM-012 — Tiles show content parity. A canvas tile carries its name, its question count, the identical mini-map motif, and, when shared, the ` · Shared` or ` · View only` suffix on its meta ([WS-012](../product/workspace.md)). Nothing previews or ranks one canvas over another.

### Color reservations

GRAM-013 — Signal blue (`accent`) is the system's one voice ([SYS-002](system.md)). It marks every state the system draws for you: selection outlines, resize handles, connection dots, endpoint handles, the live arrow preview, the landing-anchor dot, insertion lines, folder and frame drop targets, outline reorder indicators, the armed dock tool, checked boxes and focus rings. The reduced strength `accent-line` draws alignment guides, dimension tick runs, the member highlight and the marquee's edge. `accent-soft` washes drop targets, armed tools and the marquee. Drag-chip metas and the selected frame's name use `accent-text`. A mark that lives only inside a gesture is told apart from a persistent one by dash and strength, never by a second hue. No user content may be Signal blue, and no chrome wears it at rest.

GRAM-014 — Teal is user paint only. It is one option in the shape-fill and arrow-color lists. The minted-node arrival flash is a Signal ring set off from the node by a 2px `canvas` gap.

GRAM-015 — The question palette is a closed set of four: Yellow (factory default), Peach, Lilac and Sage. A node stores the swatch's hex (`#F7D774`, `#FCE7DA`, `#EBE3F0`, `#DDEFE7`), and the paint table renders it per theme ([SYS-008](system.md), [tokens.json](tokens.json) `paint.fill`). No UI offers a question any other fill.

GRAM-016 — Badge = type, fill = the user's. The system draws the `?` badge on every question and attaches no meaning to any fill or opacity, ever. Nothing on the canvas ever indicates "answered".

GRAM-017 — The selection outline (`0 0 0 2px accent`, screen-fixed) is the only persistent system emphasis that the user's own state puts on a node. The member highlight uses the same outline at `accent-line`. The one other emphasis a node can wear is a presence outline in a collaborator ink (GRAM-033), which lasts only while that person is present and selecting it.

GRAM-018 — Ink (`ink`, hover `ink-hover`, text `on-ink`) is for primary acts: dark buttons, the badge, the pill, the toast, the `Share` button, the `Present` button and the current document tile. Secondary actions are a 1px `line-strong` ring on `surface`, or ghost text in `text-2`. The `danger` color is for destructive menu rows and failure notes only. Destructive confirm buttons are ink, not red. `success` is for the saved dot only.

GRAM-033 — Collaborator inks are a closed set of six ([tokens.json](tokens.json) `collab`): Rust `#C2570C`, Raspberry `#B8336A`, Forest `#2E7D32`, Lagoon `#0E7C86`, Violet `#7A4FC2` and Umber `#8A5A2B`. They are used only for presence marks: initials, remote pointers and their name tags, remote selection outlines and halos, editing tags, and document caret bars ([COLLAB-040](../product/collaboration.md)). They are deep enough to carry white text in both themes. They stay apart from Signal blue, from every paint fill, and from `danger` and `success`. No other UI uses them, and no user may pick them.

GRAM-034 — Presence marks live only while their person is present. They are never stored, never animated in or out (same-frame cuts), and never take a pointer event, except the initials in the presence strip. Initials are circles (a mark, GRAM-002), name tags take 4px corners, and the `Share` button is an ink button. The remote pointer is a glyph, not chrome.

GRAM-035 — Selected text, meaning the highlight behind words selected with the pointer or the keyboard, is `text-selection`, a pale Signal wash. It is the same everywhere text can be selected: the node editor, document headers, paragraphs and list items, the document title, every rename input, the slide title, and the email and invite fields. The same wash fills the rows of a block selection on the page ([CDOC-073](components-document.md)). The text keeps its own color on it. It is used for nothing else.

GRAM-036 — Highlighter yellow (`highlight`) is the user's own mark on body text ([EDIT-066](../product/documents-editing.md)) and nothing else. No system state wears it, no UI offers it as a fill, and it is the only highlighter color. It is distinct from the palette Yellow and from the transient section flash.
*Why:* a yellow selection vanished inside yellow questions and against the yellow section flash, so the user could not see what they had selected.

### Marks and motion

GRAM-019 — Canvas marks are screen-fixed. Outlines, handles, dots, guide strokes and dash patterns are specified in screen px and divided by the zoom when drawn inside the scaled canvas. The type badge is the exception: it scales with the node down to an 11px floor.

GRAM-020 — Mark state changes are same-frame cuts. Nothing about selection marks or the member highlight animates. The only animated node treatment is the arrival flash's fade.

GRAM-021 — Feedback (hover, press, toggles) takes `duration.fast`, 120ms. Things that appear or move take `duration.base`, 180ms. Both use the house easing `cubic-bezier(0.2, 0, 0, 1)`. Snap-backs take 190ms. When the user prefers reduced motion, every transition and animation is disabled.

GRAM-022 — Hover states are quiet. Text steps up one level (`text-3` to `text`), or a wash appears: `hover` on rows, menu rows and ghost buttons, and `active` on `⋮` buttons and while pressed. A tile face's ring steps to `line-strong` and the tile lifts 1px onto `shadow.float`. Ink actions deepen to `ink-hover`. No hover ever reveals marks on a node.

### Typography roles

GRAM-023 — Inter is the one UI face, used for titles, headers, buttons, names, chips, labels, metas, node text and slide text. Numbers that line up use its tabular figures. Source Serif 4 is the prose face, used for document body text, list items, the insert menu's block names and the empty-document hint. Weights and sizes follow [SYS-021](system.md).

GRAM-024 — Labels and metas are sentence case: labels at 12px 600 and metas at 12.5px, both in `text-3`. Nothing in the UI is set in letterspaced capitals. They never carry sentence punctuation except the middle dot `·` as a separator.

GRAM-025 — Placeholders render in `text-4` and, on the page (question headers, the empty-document hint), italic.

### Copy conventions

GRAM-026 — The workspace page is "Canvases" in every string. "Homepage" never appears in product copy.

GRAM-027 — Counts follow the N-grammar: `1 question` / `N questions`, `1 canvas` / `N canvases`, `1 section` / `N sections`, `1 slide` / `N slides`. The library row meta is the exception and reads `N sections` for every N.

GRAM-028 — Names are truncated for display in dialogs, toasts and auto-naming at 52 characters plus `…`. Empty names fall back to `Untitled`, `Untitled canvas`, `Untitled folder`, `Untitled document` or `Untitled question`, as the context dictates.

GRAM-029 — Dialog bodies are plain sentences in `text-2`, naming exactly what the act destroys. The em dash ` — ` joins clauses. Straight double quotes wrap names (`Delete "Name"?`), and typographic quotes wrap button names inside bodies (`“Delete everywhere”`).

GRAM-030 — Toasts are one sentence or fragment with no period, often with an em-dash clause. See the catalogue in [motion-and-copy.md](motion-and-copy.md).

## Edge cases

GRAM-031 — A control that needs a visible disabled state uses opacity and `cursor: default`, and it never greys its ink. The opacity is 0.3 for dock undo/redo and Reverse, 0.4 for Paste style, and 0.5 for Send sign-in link.

GRAM-032 — Where a user's own content is translucent (fill opacity), the chrome around it never follows: badge, border and text stay opaque.

## Out of scope

Per-component dimensions ([components.md](components.md) and siblings) and exact strings ([motion-and-copy.md](motion-and-copy.md)).
