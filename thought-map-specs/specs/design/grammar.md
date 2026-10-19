# Visual grammar

## Purpose

The global rules every surface obeys: what may be rounded, how floating chrome floats, which colors are reserved, what chrome is banned, and the copy conventions. Components cite these rules instead of restating them. Tokens are in [tokens.json](tokens.json). IDs: `GRAM-`.

## Worked example

A new popover for the arrow color: white, radius 0, a 1px `#9A7B4F` hairline, the hover shadow, an eyebrow title in Lexend Exa 8px letterspaced muted, five 22px swatches with square corners. It opens below its trigger and never shows a pointer arrow, a scrim, or a line of instructions. Its one native tooltip reads `Arrow color`. Had it been a dock flyout it would instead have a 1px `--primary-200` border and 6px corners, because flyouts are icon strips.

## Behaviors

### Sharp, flat, continuous

GRAM-001 — Structural surfaces — panes, panels, nodes, pages, menus, modals, popovers, buttons, toasts — have border-radius 0.

GRAM-002 — The radius inventory is exhaustive: the `VIEWING MAP` pill (999px); the dock flyouts, the floating toolbar and the page's selection bar containers (6px); icon buttons inside icon strips — dock buttons, toolbar and selection-bar buttons, zoom and gear buttons, flyout cells (4px). The dock's own container is square. Shape kinds "rounded square" (10px), circle and oval (50%) are user content. Connection dots, endpoint handles and anchor previews are circles (50%) — system marks, not chrome. Nothing else is rounded; the opacity slider's track, stops and thumb are all square.

GRAM-003 — Two chrome families. Icon strips (dock, flyouts, floating toolbar, the page's selection bar): 1px border in `--primary-100` (dock) or `--primary-200` (flyouts, toolbar, selection bar), the rest shadow (dock) or hover shadow, and the radii GRAM-002 grants them. Floating panels (popovers, menus, modals, the section popover, the drag chips): radius 0, a 1px `#9A7B4F` hairline, the hover shadow. No cards, sheets or bubble metaphors; floating chrome floats by hairline and elevation only.

GRAM-004 — No scrim anywhere except behind a modal dialog (`rgba(63,48,32,0.38)`).

GRAM-005 — Sections on the page are typography, not containers: one continuous page separated by headings, indentation and whitespace; no per-section borders, backgrounds or cards.

GRAM-006 — Double-click renames everywhere a name is shown as text (library rows, canvas nodes, outline rows, document frame tabs, workspace tiles and folder titles). The document title is a permanently live inline input instead. Every rename — and every edit that opens on existing text in its own field: the node editor ([CANVAS-024](../product/canvas.md)) and the slide title ([PRES-030](../product/presentation.md)) — starts with the whole text selected, never with the caret moved to the end. The caret goes to the end only when the user presses →, which collapses the selection after the last character (← collapses it before the first); from then on the field behaves as any text field. Esc ends these edits by what the field holds: where it edits content — the node editor ([CANVAS-025](../product/canvas.md)), the slide title ([PRES-030](../product/presentation.md)) — Esc commits like Enter; where it edits a name — every rename — Esc cancels and restores the name ([KEY-023](../product/keyboard.md)).

GRAM-007 — Actions live in one overflow (`⋮`) menu per item, not in icon rows; destructive actions sit last in the menu, in the destructive ink, behind their confirmation dialog when the act destroys content.

### Chrome doctrine

GRAM-008 — Banned: banners, overlays, onboarding tours, tooltip tours, persistent legends, loading spinners, update or install prompts, empty-state illustrations, and any always-visible instruction. The read-only map is marked by the `VIEWING MAP` pill alone; gestures teach themselves.

GRAM-009 — Quiet hints are an exhaustive list and live only inside opened popovers and menus or in the browser's native tooltip layer: the insert menu footer `Type #, -, 1. + space · Tab indents lists`; the MAP SETTINGS footer `Question colors live on the Question tool in the dock.`; the `Rename` menu rows' small suffix `or double-click`; the empty-library copy `No documents yet — select questions on the map and press Compile.`; the empty-presentation copy `No slides yet — select nodes on the map and press Add slide.` ([PRES-020](../product/presentation.md)); the empty-document hint `Write the answer — or paste one back from your AI chat.`; and native `title` tooltips throughout, including shortcut mentions. Do not add more.

GRAM-010 — Loading states show the bare sand frame and nothing on it; a failed load shows one centered sentence in the body face, 12.5px, muted, and nothing else ([CDLG-031](components-dialogs.md)).

GRAM-011 — Empty states show the create affordance (workspace), the one empty-library line (library) or the one empty-presentation line (the library's presentation section); no copy beyond that, no illustration.

GRAM-012 — Tiles show content parity: a canvas tile carries its name, its question count, the identical mini-map motif, and — when shared — the ` · SHARED` or ` · VIEW ONLY` suffix on its meta ([WS-012](../product/workspace.md)); nothing previews or ranks one canvas over another.

### Color reservations

GRAM-013 — Transient amber `#A97415` is reserved for marks that live only inside a gesture: the live arrow preview, the landing-anchor dot, insertion lines and outlines, drag-chip ordinals and labels, outline reorder indicators, folder drop highlights, frame drop outlines, and — at 50% opacity — alignment guides and dimension tick runs. Nothing persistent is ever amber.

GRAM-014 — Teal `#7BC8B2` marks connection dots and the minted-node arrival flash; it also appears as one option in the shape-fill and arrow-color lists.

GRAM-015 — The question palette is a closed set of four — Yellow `#F7D774` (factory default), Peach `#FCE7DA`, Lilac `#EBE3F0`, Sage `#DDEFE7`; no UI offers a question any other fill.

GRAM-016 — Badge = type, fill = the user's: the system draws the "?" badge on every question and attaches no meaning to any fill or opacity, ever. Nothing on the canvas ever indicates "answered".

GRAM-017 — The selection outline treatment (`0 0 0 2px #5E452C`, screen-fixed) is the only persistent system emphasis on a node that the user's own state produces; the member highlight reuses it exactly. The one other emphasis a node can wear is a presence outline in a collaborator ink (GRAM-033), which lasts only while that person is present and selecting it.

GRAM-018 — The dark action ink `#3A2A14` (hover `#5E452C`) is for primary acts: dark buttons, the badge, the pill, checked boxes. The hairline ink `#9A7B4F` borders floating panels and outlines secondary actions. The destructive ink `#F4845F` colors destructive menu rows and failure notes only; destructive confirm buttons are dark, not red.

GRAM-033 — Collaborator inks are a closed set of six — Blue `#2F6690`, Plum `#8C3D6B`, Moss `#4F7A28`, Indigo `#5A4FA3`, Crimson `#A3324B`, Slate `#22707A` ([tokens.json](tokens.json) `color.collab`) — used only for presence marks: initials squares, remote pointers and their name tags, remote selection outlines and halos, editing tags, and document caret bars ([COLLAB-040](../product/collaboration.md)). They are deep enough to carry white text and stay apart from the question palette, transient amber, teal, the saved green and the destructive ink; no other UI uses them, and no user may pick them.

GRAM-034 — Presence marks live only while their person is present; they are never stored, never animated in or out (same-frame cuts), and never take a pointer event except the initials squares in the presence strip. They follow the chrome families: initials squares, name tags and the `Share` button are square (radius 0); the remote pointer is a glyph, not chrome.

GRAM-035 — Selected text — the highlight behind words selected with the pointer or the keyboard — is pale blue `#CFE3F7` everywhere text can be selected: the node editor, document headers, paragraphs and list items, the document title, every rename input, the slide title, the email and invite fields. The same pale blue fills the rows of a block selection on the page ([CDOC-073](components-document.md)). The text keeps its own color on it. The pale blue is used for nothing else, and it is distinct from the collaborator Blue `#2F6690` (GRAM-033), which stays reserved for presence.

GRAM-036 — Highlighter yellow `#FAE38C` ([tokens.json](tokens.json) `color.mark.highlight`) is the user's own mark on body text ([EDIT-066](../product/documents-editing.md)) and nothing else: no system state wears it, no UI offers it as a fill, and it is the only highlighter color. It is distinct from the palette Yellow `#F7D774` and from the transient section flash.
*Why:* the earlier yellow selection vanished inside yellow questions and against the yellow section flash, so the user could not see what they had selected.

### Marks and motion

GRAM-019 — Canvas marks are screen-fixed: outlines, handles, dots, guide strokes and dash patterns are specified in screen px and divided by the zoom when drawn inside the scaled canvas. The type badge is the exception: it scales with the node down to an 11px floor.

GRAM-020 — Mark state changes are same-frame cuts; nothing about selection marks or the member highlight animates. The only animated node treatment is the arrival flash's fade.

GRAM-021 — Every in-plane transition uses the house tempo, 180ms with the easing `cubic-bezier(0.2, 0, 0, 1)`; snap-backs take 190ms. When the user prefers reduced motion, every transition and animation is disabled.

GRAM-022 — Hover states are quiet: ink darkens to `#3F3020`, or a wash appears (`--primary-50` on menu rows, `--primary-200` on workspace rows and the create tile, `rgba(154,123,79,0.15)` on `⋮` buttons); a tile face's border darkens to the hairline ink; dark actions deepen to `#5E452C`. No hover ever reveals marks on a node.

### Typography roles

GRAM-023 — Manrope (heading face) at 700–800 for titles, headers, buttons, names and chips; Lexend Deca (body face) for UI copy and node text; Lexend Exa (label face) for uppercase letterspaced eyebrows, metas, ordinals and status words; Lexend Deca with tabular numerals (metric face) for numbers; Libre Baskerville (thought face) for document body prose only.

GRAM-024 — Eyebrows and metas are uppercase in the label face at 7.5–9px with letter-spacing 0.08–0.14em; they never carry sentence punctuation except the middle dot `·` as a separator.

GRAM-025 — Placeholders render in `#BFA37A` and, in question headers, italic.

### Copy conventions

GRAM-026 — The workspace page is "Canvases" in every string; "homepage" never appears in product copy.

GRAM-027 — Counts follow the N-grammar: `1 question` / `N questions`, `1 canvas` / `N canvases`, `1 SECTION` / `N SECTIONS` in dialog rows and `N QUESTIONS`, `N CANVASES` in metas — except the library row meta, which is `N SECTIONS` for every N.

GRAM-028 — Names are truncated for display in dialogs, toasts and auto-naming at 52 characters plus `…`; empty names fall back to `Untitled`, `Untitled canvas`, `Untitled folder`, `Untitled document` or `Untitled question` as the context dictates.

GRAM-029 — Dialog bodies are plain sentences in the body face, muted, naming exactly what the act destroys; the em dash ` — ` joins clauses; straight double quotes wrap names (`Delete "Name"?`) and typographic quotes wrap button names inside bodies (`“Delete everywhere”`).

GRAM-030 — Toasts are one sentence or fragment, no period, often with an em-dash clause; see the catalogue in [motion-and-copy.md](motion-and-copy.md).

## Edge cases

GRAM-031 — A control that needs a visible disabled state uses opacity (0.3 for dock undo/redo and Reverse, 0.4 for Paste style, 0.5 for Send sign-in link) and `cursor: default`; it never greys its ink.

GRAM-032 — Where a user's own content is translucent (fill opacity) the chrome around it never follows: badge, border and text stay opaque.

## Out of scope

Per-component dimensions ([components.md](components.md) and siblings); exact strings ([motion-and-copy.md](motion-and-copy.md)).
