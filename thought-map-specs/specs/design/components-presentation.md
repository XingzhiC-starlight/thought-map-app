# Components: presentation view, slides and export

## Purpose

Exact styles for the presentation view (top bar, slide sorter, stage), the slide page itself in slide units, the title field, presenting full screen, and the downloaded PNG and PDF. The library's presentation section and rail tile are in [components-document.md](components-document.md) ([CDOC-009](components-document.md), [CDOC-012](components-document.md)). Behavior is in [presentation.md](../product/presentation.md). IDs: `CPRS-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

The view fills the frame. A 52px `surface` top bar holds `⟨`, the label `Presentation`, the canvas name "Human memory" in `text-3`, a ringed `Download PDF` and an ink `Present`. Below it, a 248px sorter on `bg-sidebar` lists `01` and `02`, each over a 192 × 108 thumbnail and a two-line title in Inter 550 13px. `02` is the active row, washed in `active`. The stage is `canvas`, with the slide centered on it with 8px corners and `shadow.float`. The slide is always light. On it, at 1280 × 720 slide units, the title "Emotion and memory" sits 64 units in and 56 down in Inter 700 44px, and the four nodes fill the area below at 1.4×.

## Behaviors

### The view

CPRS-001 — View container: fills the app frame (`100vw × 100vh`) in place of the canvas shell, background `--bg #E5DCC8`, a column. It appears and leaves as a same-frame cut ([MOTION-016](motion-and-copy.md)).

CPRS-002 — Top bar: height 52, `flex: 0 0 52px`, white, `border-bottom: 1px solid #EEE6D7`, padding 0 18px, a centered flex row with 10px gaps. Back button: 28×28, `⟨` in the heading face 800 13px `#5E452C`, hover ink `#3F3020` on a `--primary-200` wash. Eyebrow `PRESENTATION`: label face 9px, letter-spacing 0.14em, `#9A7B4F`. Canvas name: body face 11px muted, `flex: 1`, single line, ellipsis. `Download PDF`: padding 7px 12px, white, `1px solid #9A7B4F`, heading face 700 11.5px `#3F3020`, hover `--primary-50`; while preparing, the label `Preparing…` at opacity 0.5, `cursor: default`. `Present`: padding 7px 14px, background and border `#3A2A14` (hover `#5E452C`), heading face 800 11.5px `#FBF8F2`. The two buttons sit 8px apart.

CPRS-003 — Body: a flex row, `flex: 1`, min-height 0, holding the sorter and the stage.

### Slide sorter

CPRS-010 — Sorter: width 232 (`flex: 0 0 232px`), background `--primary-100 #F6F1E7`, `border-right: 1px solid #EEE6D7`, a column with 6px gaps, padding 14px 12px, `overflow-y: auto`, `box-sizing: border-box`.

CPRS-011 — Sorter row: padding 8px, relative, cursor pointer (grab for the owner and editors), `border: 1px solid transparent`, `border-top: 2px solid transparent` (amber `#A97415` while it is the drop target); active: background `#FFFFFF`, `border-color: #EEE6D7`. Inside, top to bottom: a flex row with the ordinal (label face 8.5px, 0.08em, 700, `#BFA37A`, `flex: 1`) and the `⋮` button (18×18, muted, 12px, hover ink `#3F3020` on `--primary-100`); the thumbnail, margin-top 6 — the slide (CPRS-020) at 0.15× scale, 192 × 108, `1px solid #EEE6D7`; the title, margin-top 6, heading face 700 11.5px `#3F3020`, line-height 1.35, two-line clamp (fallback titles `#BFA37A` italic). End drop zone: height 26 with the same transparent/amber top border.

CPRS-012 — Row menu: absolute right 8 / top 28, width 150, white, `1px solid #9A7B4F`, hover shadow, z 60. Rows padding 8px 12px, body face 11.5px `#3F3020`, hover `--primary-50`; `Delete slide` in `#F4845F` with `border-top: 1px solid #F6F1E7`.

### Stage

CPRS-013 — Stage: `flex: 1`, min-width 0, background `--canvas #EEE6D7`, padding 32, `box-sizing: border-box`, the slide centered. The slide renders at `s = min((W − 64) / 1280, (H − 64) / 720)` where W × H is the stage's size, with `1px solid #EEE6D7` and the resting shadow `0 2px 10px rgba(58,42,20,0.10)`.

CPRS-014 — Title field (owner and editors, on click): a textarea over the title box at the same scale, the title's font settings, transparent, no border except `border-bottom: 1px dashed #9A7B4F`, padding 0, `resize: none`, overflow hidden, auto-grown to its content with no line clamp while focused, caret `#3F3020`.

### The slide page (slide units)

CPRS-020 — Page: 1280 × 720 slide units, background `#FFFFFF`, overflow hidden. The page and everything on it render in day colors in either theme ([SYS-051](system.md)). Title box: left 64, top 56, width 1152; heading face 800 40px, line-height 1.25, letter-spacing −0.01em, `#3F3020`, `overflow-wrap: anywhere`, clamped to two lines with an ellipsis; the fallback titles `Untitled question` and `Untitled slide` in `#BFA37A` italic. Graph area: left 64, width 1152, top = the title box's bottom + 32, bottom at 664 (56 above the page's foot).

CPRS-021 — Graph: nodes exactly as [COMP-010](components.md) to [COMP-022](components.md) — fills, borders, silhouettes, text, badge, resting shadows — and arrows as [COMP-033](components.md) without the halo or hit path, all inside one layer translated and scaled by the fit of [PRES-042](../product/presentation.md). No mark of COMP-030 to COMP-038 and no presence mark of [components-collab.md](components-collab.md) ever renders on a slide.

### Presenting

CPRS-030 — The full-screen surface: background `#3A2A14`, the slide (CPRS-020) centered at `min(W / 1280, H / 720)` of the screen's W × H, with no border and no shadow. `cursor: none` after 2s without pointer movement, `default` while it moves.

### Downloads

CPRS-031 — PNG: the page (CPRS-020) drawn at 1.5× into a 1920 × 1080 image, white, with no border and no shadow. PDF: a landscape page of 960 × 540 pt per slide, each carrying that slide's 1920 × 1080 image edge to edge with no margin, the document title set to the canvas name.

## Edge cases

CPRS-040 — A stage narrower than 16:9 letterboxes the slide vertically; one wider than 16:9 pillarboxes it. The stage never scrolls.

CPRS-041 — A title too long for two lines ellipsizes on the slide, the thumbnail and every export; the full text shows only while the title field is focused.

## Out of scope

Behavior ([presentation.md](../product/presentation.md)); the library section and rail tile ([components-document.md](components-document.md)); the node and arrow styles reused here ([components.md](components.md)).
