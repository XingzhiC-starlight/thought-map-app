# Components: canvas and canvas chrome

## Purpose

Every surface that renders on or over the canvas, with exact dimensions and styles: the frame and grid, nodes and their silhouettes, selection marks, arrows and previews, guide marks, the tool dock and flyouts, the floating toolbar and its popovers, the zoom widget and MAP SETTINGS, the `VIEWING MAP` pill, the section popover, the section chip, document frames and their tabs, the compass, and every icon path. Document-pane and library surfaces are in [components-document.md](components-document.md); the workspace page in [components-workspace.md](components-workspace.md); dialogs, toast and status word in [components-dialogs.md](components-dialogs.md). Colors and sizes reference [tokens.json](tokens.json) by name where useful; literal values are given so nothing needs lookup. IDs: `COMP-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

At 80% zoom a selected 210×88 yellow question renders as a card with 4px corners, filled with `paint.fill.yellow` and lifted by `shadow.node`. Its text is Inter 500 14px, centered, in `paint.text.ink`. A 2px Signal outline (2.5 canvas units at this zoom) traces its edge. Four 10×10 screen-px handles sit on its corners, white with a 1.5px Signal ring and 2px corners, and four 7px Signal dots sit 14 screen px outside each edge midpoint. The toolbar floats 48px above it on `surface-raised`, with 10px corners, `shadow.pop`, 4px padding, and 28×28 cells with 6px corners.

## Behaviors

### Frame and canvas surface

COMP-001 — The app frame fills the viewport (`100vw × 100vh`, overflow hidden), background `--bg #E5DCC8`, body face, ink `#2D2D2D`, root font-size 15px, line-height 1.55, antialiased; `::selection` background `#CFE3F7` ([GRAM-035](grammar.md)) for every selectable text in the app. The body has no margin; the page never scrolls.

COMP-002 — The canvas surface fills its region, background `--primary-200 #EEE6D7`, overflow hidden. With Grid on it draws the hierarchical line grid: levels L = 0, 1, 2, … with canvas spacing `24 × 4^L`; a level renders while its screen spacing `s = 24 × 4^L × zoom` is at most 3072px, as full-viewport 1px vertical and horizontal screen-fixed lines colored `rgba(154, 123, 79, α)` with `α = 0.18 × clamp((s − 12) / 36, 0, 1)` (levels with α = 0 are skipped — no level renders below 12px spacing); the lines are offset by the pan; coarser levels paint over finer ones and coincident lines stack alpha — that stacking is the only major-line emphasis. Implementation: one `linear-gradient` pair per level in the background image, coarsest first, `background-size s×s`, `background-position panX panY`.

COMP-003 — The world layer is translated by the pan and scaled by the zoom (`transform-origin 0 0`); during a pan nudge it transitions `transform 180ms cubic-bezier(0.2,0,0,1)`, otherwise none. Document frames render in their own layer beneath the arrows ([FRAME-012](../product/document-frames.md)); arrows render in one SVG layer beneath the node layer; marks and guides render above nodes.

### Nodes

COMP-010 — A rectangular-kind node (square, rounded, circle, oval) is a box at (x, y) of w × h, `box-sizing: border-box`, background = fill at the fill opacity (transparent for `none`), border `2px <borderStyle> <borderColor>` when it has a border, else `2px solid transparent` (so geometry is identical), radius 0 / 10px / 50% / 50% by kind, content centered (flex), padding per COMP-022, text per COMP-011. A silhouette-kind node is the same box with transparent background, no border and radius 0, holding an SVG of w × h (viewBox `0 0 w h`, pointer-events none) whose path (COMP-020) has fill = the fill color (none when `none`; braces never fill) at `fill-opacity = opacity/100`, stroke = the border color when bordered else none, stroke width 2, dash `7 5` when the border style is dashed.

COMP-011 — Node text: body face, weight 500 (700 bold), size = textSize (12/14/16/18/24), line-height 1.35, color = textColor through the paint table in the role [SYS-008](system.md) picks (`on-fill` on a fill, `text` on the bare board), `text-align` = align, `white-space: pre-wrap`, `overflow-wrap: anywhere`, width 100%, max-height 100%, overflow hidden, above the silhouette (z 1). `user-select: none`.

COMP-012 — Resting shadow for a filled rectangular node: `0 2px 10px rgba(58,42,20,0.10)`. Flat nodes (fill `none` or silhouette kinds): none. Box-shadow carries the node's emphasis states in this precedence: selected → `0 0 0 (2/zoom)px #5E452C`; minted → `0 0 0 2px #FFFFFF, 0 0 0 4px #7BC8B2`; arrow target → `0 0 0 2px #A97415`; member-highlighted → `0 0 0 (2/zoom)px #5E452C`; else the resting shadow or none. The transition is `box-shadow 1.2s ease` except while minted or highlighted (then none), so the flash fades and highlight changes cut.

COMP-013 — Withdrawn by [NEW-82](../_extraction-notes.md).

COMP-014 — The in-place node editor: a textarea over the node at (x, y), width w, min-height h, padding 10px 12px, the node's font settings (face, weight, size, line-height 1.35, align, color), transparent background, no border, no resize handle, overflow hidden, z 5, auto-grown to its content on every input.

### Shape silhouettes

COMP-020 — Silhouette paths for a node of w × h, with inset `i = 1.25` (half the stroke): triangle `M w/2 i L w−i h−i L i h−i Z`; diamond `M w/2 i L w−i h/2 L w/2 h−i L i h/2 Z`; hexagon with `k = min(0.24w, 0.6h)`: `M i+k i L w−i−k i L w−i h/2 L w−i−k h−i L i+k h−i L i h/2 Z`; speech bubble with `t = min(18, 0.22h)`, `b = h − i − t`: `M i i L w−i i L w−i b L 0.32w b L 0.17w h−i L 0.22w b L i b Z`; block arrow with `hd = min(0.38w, 56)`, `sh = 0.26h`: `M i sh L w−hd sh L w−hd i L w−i h/2 L w−hd h−i L w−hd h−sh L i h−sh Z`; parallelogram with `k = min(0.2w, 42)`: `M i+k i L w−i i L w−i−k h−i L i h−i Z`; left brace (open path): `M 22 i Q 12 i 12 0.16h L 12 0.42h Q 12 0.5h 4 0.5h Q 12 0.5h 12 0.58h L 12 0.84h Q 12 h−i 22 h−i`; right brace: the mirror — `M w−22 i Q w−12 i w−12 0.16h L w−12 0.42h Q w−12 0.5h w−4 0.5h Q w−12 0.5h w−12 0.58h L w−12 0.84h Q w−12 h−i w−22 h−i`.

COMP-021 — Rectangular kinds have no path: square radius 0; rounded square 10px; circle 50%; oval 50% (an ellipse at the box's aspect).

COMP-022 — Text padding by kind (top right bottom left): square, rounded, circle: `8px 12px`; triangle: `0.32h 0.15w 10px`; diamond: `0.2h 0.2w`; hexagon: `8px min(0.22w, 44)`; speech: `8px 12px (min(18, 0.22h) + 6)`; block arrow: `8px (min(0.38w, 56) + 4) 8px 10px`; left brace: `8px 10px 8px 34px`; right brace: `8px 34px 8px 10px`; oval: `10px 0.16w`; parallelogram: `8px min(0.2w, 42)`.

### Selection and gesture marks (all screen-fixed: divide px by zoom)

COMP-030 — Corner handles: 10×10 white squares, `1.5px solid #9A7B4F`, radius 0, centered on the bbox corners, pointer-events none, z 4; their 14×14 transparent hit squares (z 4) are centered on the same corners.

COMP-031 — Edge resize strips: transparent, z 3; top strip at `(x + 7, y − 6)` sized `(w − 14) × 10`; bottom at `(x + 7, y + h − 4)` same size; left at `(x − 6, y + 7)` sized `10 × (h − 14)`; right at `(x + w − 4, y + 7)` same size (all in screen px before the 1/zoom division).

COMP-032 — Connection dots: a 7×7 circle, background `#7BC8B2`, `1px solid #FFFFFF`, shadow `0 1px 3px rgba(0,0,0,0.25)`, pointer-events none, z 5, centered 14px outside each edge midpoint along the normal; an 18×18 transparent circular hit disc (z 5, cursor crosshair) centered on the same point.

COMP-033 — Arrow strokes: halo path beneath, stroke `rgba(94,69,44,0.25)` when selected (transparent otherwise), width `t + 7`, round caps; the arrow path, stroke = color, width t, dash per [ARROW-009](../product/canvas-arrows.md); the head path filled with the color, no stroke; the hit path transparent, width `max(14, t + 10)`, cursor pointer when editable. During a re-anchor drag the arrow and head render at opacity 0.35 and the halo is transparent; during a bend drag both stay as selected.

COMP-034 — Arrow creation preview: a path with stroke `#A97415`, width 2.5, dash `6 5`, no fill. Anchor previews on the target: four circles, 11×11 white with `1.5px solid #9A7B4F` (z 5), the landing one 16×16 `#A97415` with a `2px solid #FFFFFF` ring and shadow `0 1px 4px rgba(0,0,0,0.3)`. The source anchor shows a 7×7 teal dot (creation) or a 12×12 `#5E452C` disc with a 1.5px white ring (re-anchor) while the drag is live.

COMP-035 — Endpoint handles: 12×12 circle, background `#5E452C`, `1.5px solid #FFFFFF`, shadow `0 1px 4px rgba(0,0,0,0.3)`, pointer-events none, z 6, centered on the anchor point; a 16×16 transparent hit circle (z 6, cursor grab) on the same point.

COMP-036 — Marquee: an absolute box over the drag rect, `1.5px dashed #9A7B4F`, fill `rgba(191,163,122,0.12)`, pointer-events none.

COMP-037 — Guide marks (z 6, pointer-events none), color `rgba(169,116,21,0.5)`, 1px thick: vertical alignment lines are repeating gradients at 180° with 5px dash and 4px gap; horizontal ones at 90°; equal-gap runs are solid 1px spines with 8px solid caps at each end (caps perpendicular to the spine, centered on it); dimension runs are solid spines 6px outside the measured edge with 8px end caps and, on a half match, a center cap.

COMP-038 — The arrow-target outline and the mint flash outline of COMP-012 are drawn in canvas units (they scale with zoom); the selection and member outlines are screen-fixed.

### Tool dock and flyouts

COMP-039 — Bend handle: 12×12 circle, background `#FFFFFF`, `1.5px solid #5E452C`, shadow `0 1px 4px rgba(0,0,0,0.3)`, pointer-events none, z 6, centered on the curved arrow's midpoint ([ARROW-031](../product/canvas-arrows.md)); a 16×16 transparent hit circle (z 6, cursor grab, `grabbing` while dragged) on the same point. White against the endpoint handles' dark fill, so the two kinds read apart.

COMP-040 — Dock: absolute, left 14px, vertically centered (`top 50%; translateY(−50%)`), white, `1px solid #F6F1E7`, radius 0, rest shadow, padding 8px 6px, a column with 4px gaps, items centered, z 30. Buttons 36×36, radius 4, heading face 800 15px, color `#5E452C` on transparent; active: background `#5E452C`, color `#FBF8F2`; disabled: opacity 0.3, cursor default. The divider is 26×1 `#F6F1E7` with 3px vertical margins. Glyphs: Select is the 15×15 arrow icon (COMP-070); Ideator is the 18×18 card glyph (COMP-084), its card filled with the working question color; Shape is the 17×17 kind glyph (stroke currentColor 1.7, no fill) plus, when a color is set, an 8×8 swatch of it at right 5 / bottom 5 bordered `1px solid rgba(58,42,20,0.45)`; Text is the letter `T`; Undo `↺`; Redo `↻`.

COMP-041 — Ideator flyout: absolute, left `calc(100% + 10px)` of the dock, top 42px, white, `1px solid #EEE6D7`, radius 6, hover shadow, padding 7px, a row with 6px gaps, z 36. Swatches 22×22, background = color, `1px solid rgba(63,48,32,0.2)`, active `2px solid #3A2A14`, cursor pointer, radius 0.

COMP-042 — Shape flyout: same container at top 56px, padding 8px. A grid `repeat(4, 30px)` with 4px gaps of 30×30 cells, radius 4, centered 18×18 glyph (COMP-071, stroke `#3F3020` 1.5, no fill), border `1px solid transparent`, active cell `1.5px solid #3A2A14` on `--primary-50`, hover `--primary-50`. Below: a 1px `#F6F1E7` divider with margins `8px 0 7px`, then a row of 22×22 swatches with 6px gaps: `none` as the diagonal-slash swatch `linear-gradient(135deg, #FFFFFF 44%, #F4845F 44%, #F4845F 56%, #FFFFFF 56%)`, then the four palette colors; borders as COMP-041.

### Floating toolbar

COMP-043 — Bar container: absolute at the computed position ([SEL-020](../product/canvas-selection.md)), `translateX(−50%)`, z 31; the strip is white, `1px solid #EEE6D7`, radius 6, hover shadow, padding 5px 6px, a row with 4px gaps, `white-space: nowrap`. Dividers are 1×20 `#F6F1E7` with 2px horizontal margins.

COMP-044 — Icon buttons: 26×26, radius 4, white, `1px solid #EEE6D7`; while their popover is open: `1px solid #3F3020` on `--primary-50`; active (Bold on): background `#5E452C`, border `#5E452C`, glyph light. Glyph SVGs are 16×16 at viewBox `0 0 18 18`, stroke `#5E452C` (light when active) width 1.6, no fill. The Fill swatch is 15×15 bordered `1px solid rgba(63,48,32,0.25)`; the Border preview is 15×11 transparent with the node's border (`2px dashed rgba(63,48,32,0.25)` when none); the Text button is the heading-face letter `A` at 800 13px in the text color; Bold is `B` at 900 13px. The end buttons of the arrow bar are height 26 with padding 0 5px, holding the 16px glyph plus a label `A ▾` / `B ▾` in the label face 7.5px, letter-spacing 0.04em, `#9A7B4F`, margin-left 2; the Type button likewise holds its glyph plus `▾` at 8px.

COMP-045 — Text chips: radius 4, `box-sizing: border-box`, label in the heading face 11px `white-space: nowrap`. Variants: outline (`Add to document`) — white, `1px solid #9A7B4F`, label 700 `#5E452C`; primary (Compile) — padding 7px 12px, background and border `#5E452C`, label 800 `#FBF8F2`; danger (Delete) — white, `1px solid #EEE6D7`, label 700 `#F4845F`. The `Section 0N ▾` trigger: padding 6px 10px, white, `1px solid #9A7B4F` (open: `#3F3020` on `--primary-50`), label 700 11px `#5E452C`.

COMP-046 — Toolbar popover: absolute, left 0 of the bar, `top 100%` with margin-top 6 (flipped: `bottom 100%`, margin-bottom 6), white, `1px solid #9A7B4F`, radius 0, hover shadow, padding 10px, width max-content, z 32. Title: label face 8px, letter-spacing 0.12em, muted, margin-bottom 7.

COMP-047 — Popover contents. Swatch grid: `repeat(N, 22px)` with 6px gaps (N = 4 for the question palette, 6 for shape fills and borders, 5 for text and arrow colors); swatches 22×22 bordered `1px solid rgba(63,48,32,0.18)`, current value `2px solid #3F3020`, `none` as the slash swatch. Shape grid: as COMP-042's grid, current kind active. Chips row (border styles, text sizes): flex, 5px gaps, margin-top 8, wrapping; chip padding 4px 8px, label face 8.5px letter-spacing 0.06em, `--primary-50` background, `1px solid #EEE6D7`, ink `#5E452C`; active chip background `#5E452C` ink `#FBF8F2`. Icon rows (arrow popovers): a 56px label column in the label face 7.5px letter-spacing 0.1em muted, then 26×26 icon buttons styled as COMP-044 with 5px gaps; the second row of the Type popover has margin-top 6. Note text (Insert shape): 9px muted, line-height 1.5, max-width 180, margin-top 8.

COMP-048 — Opacity slider block: margin-top 8, width 162; a header row (space-between, baseline) with the label `OPACITY` (label face 7.5px, 0.1em, muted) and the readout (metric face 10.5px `#3F3020`, tabular numerals); a 162×14 track wrap (margin-top 4) holding five 5×5 stop markers (`#FBF8F2`, `1px solid #5E452C`, top 4.5, left `6 + 150 × stop/100 − 2.5`, z 2, pointer-events none) in front of the native range input (width 162, height 14, z 1): track 2px `#5E452C`; thumb 12×12 white, `1.5px solid #9A7B4F`, radius 0 (the corner-handle mark).

COMP-085 — More menu ([SEL-047](../product/canvas-selection.md)). The `⋮` trigger is an icon button (COMP-044) holding three filled dots in currentColor, viewBox `0 0 16 16` at 16×16, circles of radius 1.4 at (8, 3.5), (8, 8) and (8, 12.5). Its popover is COMP-046's with no title, its right edge on the trigger's right edge, padding 4, min-width 200. Rows are the app's menu rows: full width, the label at the left and the key hint at the right (12px `text-3`, 16px gap), padding 6px 8px, radius `r-xs`, 13px `text`, hover wash `hover`; a disabled row is at opacity 0.4 with no hover. A 1px `line` hairline with 4px above and below splits the groups.

### Zoom widget, pill, section popover, settings, chip

COMP-049 — Zoom widget: absolute right 14 / bottom 14, white, `1px solid #F6F1E7`, radius 0, rest shadow, padding 5px 8px, a row with 4px gaps, z 30. `−` and `+` are 22×22 buttons, radius 4, heading face 800 13px `#5E452C`; the percent is metric face 10.5px `#5E452C`, min-width 38, centered; a 1×16 `#F6F1E7` divider with 2px margins; the gear is 22×22 radius 4 with the 13×13 gear icon (COMP-074), `#5E452C`, and while MAP SETTINGS is open `#3A2A14` on `--primary-50`.

COMP-050 — `VIEWING MAP` pill: absolute top 14, horizontally centered, background `#3A2A14`, color `#FBF8F2`, padding 6px 13px, radius 999, label face 8.5px letter-spacing 0.14em, rest shadow, a row with 7px gap holding the 11×11 eye glyph (COMP-073) and the text `VIEWING MAP`, pointer-events none, z 22.

COMP-051 — Section popover ([SPLIT-017](../product/split-view.md)): the toolbar popover of COMP-046, width 236. The title `IN THIS DOCUMENT · SECTION 0N` in COMP-046's title style; then `Jump to section 0N` and, margin-top 6, `Remove from this document`, each full width, padding 8px 10px, `1px solid #9A7B4F`, white, `#3F3020`, heading face 700 11.5px, centered, hover `--primary-50`.

COMP-052 — MAP SETTINGS popover: absolute right 14 / bottom 52, width 216, white, `1px solid #9A7B4F`, radius 0, hover shadow, padding 14px, z 45. Eyebrow `MAP SETTINGS` (label face 8px, 0.12em, `#9A7B4F`, margin-bottom 10). Rows: flex, 8px gap, padding 5px 0; a 14×14 box — checked: background and border `#3A2A14` with a white `✓` at 9px 800; unchecked: white with `1px solid #9A7B4F` — then the label in the body face 11px `#3F3020`. Footer note: 9.5px muted, line-height 1.5, margin-top 10, padding-top 10, border-top `1px solid #F6F1E7`. Account rows: a block with the same hairline separator; rows in the row grammar (padding 5px 0, body face 11px `#3F3020`); the email line 10.5px muted ellipsized; `Delete account…` in `#F4845F`.

COMP-053 — Section chip (drag proxy): fixed at `(pointerX + 14, pointerY + 12)`, width 232, white, `1px solid #9A7B4F`, radius 0, hover shadow, padding 9px 11px, pointer-events none, z 95. A row with 9px gap: the ordinal (label face 8px, 0.08em, 700, `#A97415`, padding-top 3) and the text (heading face 700 12.5px, line-height 1.4, `#3F3020`, 3-line clamp; untitled: `#BFA37A` italic). The note (member drags): margin-top 8, padding-top 7, border-top `1px solid #F6F1E7`, label face 7.5px, 0.1em, `#A97415`. Snap-back: the chip moves to the node's screen top-left over 190ms (`left`/`top` with the house easing) while fading to opacity 0.2 (`opacity 190ms ease`), then unmounts.

### Document frames

COMP-054 — Document frame ([FRAME-012](../product/document-frames.md)): an absolute box at the frame's (x, y), w × h, in the frame layer (COMP-003), `box-sizing: border-box`, background `rgba(251, 248, 242, 0.45)`, a 1px screen-fixed border `#9A7B4F` (1 / zoom canvas units), radius 0, no shadow, pointer-events none. Its tab is screen-fixed (scaled by 1 / zoom from the frame's top-left, its bottom edge on the frame's top border): height 20, padding 0 8px, background `#FBF8F2`, `1px solid #9A7B4F` with no bottom border, radius 0, the heading face 600 at 11px, color `#3F3020`, `white-space: nowrap`, min-width 48, no max-width and no ellipsis, so it shows the whole name and may be wider than the frame; `Untitled` in `#BFA37A` italic. Cursor on the tab: `move` when editable with Select armed, `crosshair` with a creation tool armed, the ground's `grab` on the read-only map. Selected: the frame wears `0 0 0 2px #5E452C` screen-fixed and the tab's border turns `#5E452C`. Renaming: the tab holds an input in the same face, size and color, growing with its text, with no box or focus ring ([CDOC-007](components-document.md)). Edge hit areas ([FRAME-022](../product/document-frames.md)): an unselected frame carries the strips and corners of SEL-013 and SEL-014 as transparent children with pointer events, before its tab, so arrows and nodes drawn later and the tab take a press over them. Inside hit areas ([FRAME-020](../product/document-frames.md)): on the editable map each frame has a transparent box at its rect with pointer events, all in one layer just beneath the frame layer, largest area first, ties in frame order, so the smallest frame under the pointer is on top and every tab and edge hit area lies above every inside. Cursor on the inside: `move` with Select armed, `crosshair` with a creation tool armed, and during any other gesture than a frame move the ground's cursor; the read-only map draws none, so the ground's `grab` shows.

COMP-055 — Frame drop outline ([FRAME-031](../product/document-frames.md)): the frame's outline becomes `0 0 0 2px #A97415` screen-fixed and its background `rgba(169, 116, 21, 0.08)`; same-frame cuts in and out.

COMP-056 — Frame leaving outline ([FRAME-031](../product/document-frames.md), NEW-79): a 2px screen-fixed dashed outline in `accent`, no wash; same-frame cuts in and out.

### Compass

COMP-060 — The compass mark is an SVG at viewBox `0 0 18 18`: a circle `cx 9 cy 9 r 6.6` stroked 1.5 with no fill, and a filled needle `M12.7 5.3 L10.7 10.7 L5.3 12.7 L7.3 7.3 Z`, both in `currentColor`. In the library sidebar it renders at 17×17 inside a 22×22 hit box (ink `#5E452C`, hover ink `#3F3020` on a `--primary-200` wash, margin-left −4); on the collapsed rail at 17×17 inside a 28×28 tile (same inks); on the workspace header at 19×19 inside a 24×24 box, ink `#3F3020`, hover wash `--primary-200`.

### Icon paths

COMP-070 — Select tool arrow, viewBox `0 0 16 16`, filled currentColor, drawn at 15×15: `M3.5 1.5 L3.5 13.8 L6.8 10.6 L8.7 15 L10.9 14.05 L9 9.7 L13.6 9.4 Z`.

COMP-084 — Ideator glyph (the dock's Ideator button), viewBox `0 0 18 18` at 18×18, after Ideator's app logo: a card, `rect x 2.7 y 4.35 width 9.9 height 12.1 rx 1.7` turned −6° about (7.65, 10.4), filled with the working question color and stroked currentColor 1.5; and a four-point spark at its top-right corner, `M12.4 1.05 Q12.83 4.12 15.9 4.55 Q12.83 4.98 12.4 8.05 Q11.97 4.98 8.9 4.55 Q11.97 4.12 12.4 1.05 Z`, filled currentColor. The spark is cut out of the card: a user-space mask on the unturned card group hides it under the spark path stroked 2.4 with round joins, leaving a 1.2 gap.

COMP-071 — Shape kind glyphs, viewBox `0 0 18 18`, no fill, stroked: square `M3 3 H15 V15 H3 Z`; rounded `M6.5 3 H11.5 Q15 3 15 6.5 V11.5 Q15 15 11.5 15 H6.5 Q3 15 3 11.5 V6.5 Q3 3 6.5 3 Z`; circle `M9 3 A6 6 0 1 0 9 15 A6 6 0 1 0 9 3 Z`; triangle `M9 3 L16 15 H2 Z`; diamond `M9 2 L16 9 L9 16 L2 9 Z`; hexagon `M5.5 3.5 H12.5 L16 9 L12.5 14.5 H5.5 L2 9 Z`; speech `M2 3 H16 V11 H8 L4 15.5 L5.2 11 H2 Z`; block arrow `M2 6.5 H10 V3.5 L16 9 L10 14.5 V11.5 H2 Z`; left brace `M11.5 2 Q7.5 2 7.5 5 L7.5 7 Q7.5 9 5 9 Q7.5 9 7.5 11 L7.5 13 Q7.5 16 11.5 16`; right brace `M6.5 2 Q10.5 2 10.5 5 L10.5 7 Q10.5 9 13 9 Q10.5 9 10.5 11 L10.5 13 Q10.5 16 6.5 16`; oval `M9 4.5 A7 4.5 0 1 0 9 13.5 A7 4.5 0 1 0 9 4.5 Z`; parallelogram `M5.5 4 H16 L12.5 14 H2 Z`. Kind names for tooltips: Square, Rounded square, Circle, Triangle, Diamond, Hexagon, Speech bubble, Block arrow, Left brace, Right brace, Oval, Parallelogram.

COMP-072 — Toolbar glyphs, viewBox `0 0 18 18`, stroked, no fill: align left `M3 4.5 H15 M3 9 H10 M3 13.5 H13`; center `M3 4.5 H15 M5.5 9 H12.5 M4 13.5 H14`; right `M3 4.5 H15 M8 9 H15 M5 13.5 H15`; routing straight `M3.5 14.5 L14.5 3.5`; elbow `M3.5 14.5 V9 H14.5 V3.5`; curved `M3 13.5 C7 4 11 14 15 4.5`; insert shape `M3 7 H10 V14 H3 Z M13.5 3.5 V9.5 M10.5 6.5 H16.5`; reverse `M14 9 A5 5 0 1 1 9 4 M9 4 L6.4 2.4 M9 4 L6.4 5.6`; end A with head `M4 9 H15 M4 9 L7.5 6.2 M4 9 L7.5 11.8`; end B with head `M3 9 H14 M14 9 L10.5 6.2 M14 9 L10.5 11.8`; plain end `M3 9 H15`; thickness and dash samples `M3 9 H15` (stroke width = the sample's thickness, capped 1–5; dashed sample dasharray `3.5 2.5`; dotted `0.1 3.4` with round caps, width 2).

COMP-073 — Eye glyph (the pill), viewBox `0 0 14 14` at 11×11: path `M1.2 7 Q7 1.8 12.8 7 Q7 12.2 1.2 7 Z` stroked 1.3 no fill, plus a filled circle `cx 7 cy 7 r 1.7`.

COMP-074 — Gear (map settings), viewBox `0 0 14 14` at 13×13: paths `M1.5 4.2 H12.5 M1.5 9.8 H12.5` stroked 1.4; circles `cx 9.2 cy 4.2 r 2.1` and `cx 4.8 cy 9.8 r 2.1` filled white, stroked 1.4.

COMP-076 — Layout control glyphs are CSS boxes in currentColor: full document — an 11×9 filled box; split — a 5×9 filled box and a 5×9 outlined box (1px) with a 2px gap; full map — an 11×9 outlined box containing a centered 3×3 filled square.

COMP-077 — View toggle glyphs, viewBox `0 0 12 12` at 11×11: rows `M1 2.2 H11 M1 6 H11 M1 9.8 H11` stroked 1.7; tiles `M1 1 H5.2 V5.2 H1 Z M6.8 1 H11 V5.2 H6.8 Z M1 6.8 H5.2 V11 H1 Z M6.8 6.8 H11 V11 H6.8 Z` filled.

COMP-078 — Workspace list icons, viewBox `0 0 16 16` at 15×15, stroke `#9A7B4F`: folder `M2 13 V3.5 H6.8 L8.4 5.6 H14 V13 Z` stroked 1.3; canvas `M2 3.5 H14 V12.5 H2 Z` stroked 1.3 plus faint cross-lines `M7 3.5 V12.5 M2 8.4 H14` stroked 0.8 at opacity 0.5. The create plus, viewBox `0 0 14 14`: `M7 1 V13 M1 7 H13` stroked `#9A7B4F` 1.5 (15×15 in the tile, 13×13 in the row).

COMP-079 — Slide glyph, viewBox `0 0 18 18`, stroked, no fill. Presentation (the rail tile): `M2.5 3.5 H15.5 V12 H2.5 Z M9 12 V14.5 M6 15 H12`.

COMP-083 — Library glyph (the rail's Library tile, [CDOC-015](components-document.md)), viewBox `0 0 18 18` at 18×18, stroked `currentColor` 1.5 with round joins, no fill: two upright books and one leaning, `M2.5 3 H5.5 V15 H2.5 Z M7 3 H10 V15 H7 Z M11.4 4.6 L14.2 3.9 L16.6 14.4 L13.8 15.1 Z`.

COMP-082 — Document glyphs, viewBox `0 0 18 18` at 16×16, stroked `#5E452C` (light when on), no fill. Bold (the selection bar): `M5.5 3.5 H10 A2.75 2.75 0 0 1 10 9 H5.5 Z M5.5 9 H10.75 A3.25 3.25 0 0 1 10.75 15.5 H5.5 Z` at 1.7. Highlight (the selection bar): `M11 3.5 L14.5 7 L8.5 13 L5 9.5 Z M5 9.5 L3.5 14 L8.5 13 M3 16 H15` at 1.4. Full width (the switch, at 14×14): `M2 3 V15 M16 3 V15 M5 9 H13 M7 7 L5 9 L7 11 M11 7 L13 9 L11 11` at 1.5.

## Edge cases

COMP-080 — When a bar has only the arrow controls, its estimated width for clamping is 330px (single arrow) or 290px (several); a node bar's estimate sums its items (30px per icon button, `⋮` included, `6.6 × label length + 26` for Compile and for the document chip — `Add to document`, `Add N to document` or `Section 0N ▾` —, 5 per divider); the frame bar's estimate is `6.6 × label length + 26` for its one chip, `Open document`.

COMP-081 — A node narrower than 14 screen px has zero-length edge strips; its corner handles still render.

## Out of scope

Document pane and library ([components-document.md](components-document.md)); workspace page ([components-workspace.md](components-workspace.md)); dialogs, toast, status word ([components-dialogs.md](components-dialogs.md)).
