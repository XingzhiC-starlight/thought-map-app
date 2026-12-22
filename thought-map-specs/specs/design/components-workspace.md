# Components: workspace page

## Purpose

Exact styles for the Canvases page: the header with compass, title, status word, view toggle and account `⋮`; the folder drill-in header; the grid and list; the create tile and row; canvas and folder tiles and rows; the item menus; the in-place rename field; and the drag chip with its marks. Behavior is in [workspace.md](../product/workspace.md) and [workspace-organize.md](../product/workspace-organize.md). IDs: `CWS-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

The page fades in on the white `bg-app`. Top left sit the compass (22px, `text`) and "Thought Map" in Inter 650 15px over the tagline at 12.5px in `text-3`. Top right sit the status word `Saved` with its green dot, a two-segment toggle in a sunken 8px trough whose active segment is raised on `shadow.float`, a moon, and a `⋮`. Below the 32px heading `Canvases`, tiles fill a grid of columns at least 200px wide. First comes a create tile with a 1px `line-strong` ring that reads `+ New canvas`. Then comes "Human memory": a 120px dot-grid face with 8px corners holding four small paint-filled rectangles joined by thin lines, with its name in Inter 550 14px and `13 questions` at 12.5px in `text-3` beneath. On hover the face lifts 1px and its `⋮` appears.

## Behaviors

### Page and header

CWS-001 — Page: `flex: 1`, a column, min-width 0, background `--bg #E5DCC8`, `animation: fade 180ms ease` on appearance ([MOTION-009](motion-and-copy.md)).

CWS-002 — Header row: flex, `align-items: flex-start`, 10px gap, padding 30px 46px 0. The compass in a 24×24 box, margin-top 1 ([COMP-060](components.md) header variant). The title block (`flex: 1`, min-width 0): "Thought Map" in the heading face 800 19px `#3F3020`, letter-spacing −0.01em, line-height 1.3, inline-block, cursor pointer, tooltip `Canvases`.

CWS-003 — Status word slot: height 24, margin-top 3, flex centered vertically, left of the view toggle at the row's 10px gap ([CDLG-030](components-dialogs.md)); absent when the word is off.

CWS-004 — View toggle: flex, `1px solid #9A7B4F`, white, rest shadow, margin-top 2, radius 0. Two segments 30×24, centered, cursor pointer: Rows first (tooltip `Rows`), Tiles second (tooltip `Tiles`, with `border-left: 1px solid #9A7B4F` as the divider). Active: background `#3F3020`, glyph `#FBF8F2`; inactive: white, glyph `#5E452C`. Glyphs per [COMP-077](components.md).

CWS-045 — Night switch ([SYS-007](system.md)): between the view toggle and the account `⋮`, at the row's gap; the 28×28 icon button of the header, radius 6, transparent, glyph `text-2` stepping to `text` on a `hover` wash. Its glyph, 14×14 in viewBox `0 0 18 18`, stroked 1.5 in the glyph color with no fill: by day a moon, `M14.4 10.4 A6 6 0 1 1 7.6 3.6 A5 5 0 0 0 14.4 10.4 Z`; at night a sun, a circle of radius 3.2 at (9, 9) with eight round-capped rays from 5.6 to 7.4 out. Tooltip `Night mode` by day, `Day mode` at night ([COPY-065](motion-and-copy.md)); a click switches the theme.

CWS-005 — Account `⋮`: a relative wrapper with margin-top 6 holding an 18×18 button, `#3F3020`, 12px glyph, cursor pointer, hover ink on `rgba(154,123,79,0.15)`, tooltip `Account`. Its menu: absolute right 0 / top 22, width 170, white, `1px solid #9A7B4F`, hover shadow, z 60: the email row (padding 8px 12px 2px, 10.5px muted, single line, ellipsis, `user-select: none`), `Sign out` (padding 8px 12px, 11.5px `#3F3020`, hover `--primary-50`), then `Delete account…` in `#F4845F` with `border-top: 1px solid #F6F1E7`, then the backup rows ([ACCT-030](../product/account-and-data.md)) as ordinary rows past the same border.

CWS-006 — Folder header: flex, baseline, 9px gap, padding 30px 46px 0 51px: the back chevron `⟨` in a 20×20 box (`#9A7B4F`, 12px, `align-self: center`, hover ink on `--primary-200`, tooltip `Back to Canvases`); the folder name in the heading face 800 15px `#3F3020` (tooltip `Double-click to rename`), or, while renaming, the same name made editable (CWS-020); the meta `N CANVASES` in the label face 8px, 0.12em, muted.

### Content area

CWS-007 — Content area: `flex: 1`, `overflow-y: auto`, padding 24px 46px 60px 80px, min-height 0 — the 80px left edge aligns the grid and list with the title text, not the compass.

CWS-008 — Grid: `display: grid; grid-template-columns: repeat(5, 17%); justify-content: space-between; row-gap: 20px; align-content: start`, with the drill animation ([MOTION-010](motion-and-copy.md)) on each drill or reset.

CWS-009 — List: max-width 620, a column with 2px gaps, the same drill animation.

CWS-010 — Create tile: cursor pointer, `user-select: none`, tooltip `New canvas`; its face height 105, margin-top 8, `1.5px dashed #9A7B4F`, transparent, centered 15×15 plus ([COMP-078](components.md)), hover `--primary-200`; no label. Create row: flex, centered, 11px gap, padding 9px 12px, `1.5px dashed #9A7B4F`, margin-bottom 10, hover `--primary-200`: an 18px icon column with the 13×13 plus, then `New canvas` in the heading face 700 12.5px `#7B5E3B`.

CWS-011 — Canvas tile: a relative wrapper, cursor pointer, min-width 0, `user-select: none`. Face: relative, height 105, margin-top 8, background `#EEE6D7`, `1px solid #D6C8AE` (hover `#9A7B4F`), a 24px line grid — two 1px `rgba(154,123,79,0.14)` gradients, `background-size: 24px 24px; background-position: 1px 1px` — the motif (CWS-012), and the `⋮` at right 3 / top 3, 18×18, `#3F3020`, 12px, hover ink on `rgba(154,123,79,0.15)` (tooltip `Canvas actions`). Below the face: the name in the heading face 700 12.5px `#3F3020`, line-height 1.35, margin-top 8, `max-height: 2.7em`, overflow hidden (tooltip `Double-click to rename`); the meta in the label face 8px, 0.12em, muted, margin-top 4.

CWS-012 — Mini-map motif: an SVG filling the face (viewBox `0 0 200 82`, `preserveAspectRatio: xMidYMid meet`, absolute inset 0, pointer-events none): a connector path `M 71 23 L 130 31.5 M 71 23 L 79 54.5 M 130 31.5 L 141 60` stroked `#BFA37A` 1.2 with no fill, then four rects stroked `rgba(58,42,20,0.28)` 0.8: (52, 15, 38×16) fill `#F7D774`; (112, 24, 36×15) `#FCE7DA`; (62, 47, 34×15) `#DDEFE7`; (122, 52, 38×16) `#F7D774`. Identical on every canvas tile.

CWS-013 — Folder tile: the same footprint; face background `--primary-100`, `1px solid #D6C8AE`, no grid, no motif; a tab absolute top −8 / left −1, 56×8, background `--primary-100`, `1px solid` top, left and right in the face's border ink; the same `⋮` (tooltip `Folder actions`); meta `N CANVASES`.

CWS-014 — List row: flex, centered, 11px gap, padding 9px 12px, cursor pointer, relative, `user-select: none`, hover `--primary-200`: an 18px icon column (`#9A7B4F`, `align-self: flex-start`, margin-top 2) with the folder or canvas icon ([COMP-078](components.md)); the text block (`flex: 1`, min-width 0) with the name in the heading face 700 12.5px `#3F3020`, line-height 1.35, single line, ellipsis, inline-block, max-width 100%, over the meta; the `⋮` 18×18 at the right.

### Rename field

CWS-020 — In-place rename field (tiles, rows, folder title): the name made editable in place, styled exactly as the name at rest — the same face, weight, size, line-height, ink and box (700 12.5px, line-height 1.35, `#3F3020` on tiles and rows; 800 15px, line-height normal on the folder title) — with no border, underline or outline (the focus ring included), a transparent background and padding 0, so nothing on the tile, row or header moves or resizes when the rename starts or ends. The field allows text selection despite the item's `user-select: none`. The caret is `caret-color: #3F3020` with the browser's native blink; selected text uses the selection blue ([GRAM-035](grammar.md)). Same treatment as the library's rename ([CDOC-007](components-document.md)).

### Item menus

CWS-030 — Tile/row menu: absolute right 6 / top 26 in the grid, right 10 / top 36 in the list; width 170, white, `1px solid #9A7B4F`, hover shadow, z 60. Rows: padding 8px 12px, 11.5px `#3F3020`, cursor pointer, hover `--primary-50`. `Rename`; `Move to folder` as a flex row with `▸` in `#9A7B4F` 10px at the right (background `--primary-50` while its submenu is open); `Delete…` in `#F4845F` with `border-top: 1px solid #F6F1E7`. `Share…` is an ordinary row between `Rename` and `Move to folder`; `Leave…` takes `Delete…`'s place and style, in `#F4845F` past the same border ([WS-024](../product/workspace.md)). The download rows and `Earlier versions…` are ordinary rows, past the same border after `Move to folder`. A tile with an open menu lies above the other tiles, so the menu and its submenu cover them. The meta suffixes ` · SHARED` and ` · VIEW ONLY` continue the meta in the same face and ink ([CWS-011](components-workspace.md)).

CWS-031 — Move submenu: absolute `left: 100%`, top 24, margin-left 2, width 170, the same shell, z 61; rows as CWS-030, single line with ellipsis; `New folder` in `#7B5E3B` with `border-top: 1px solid #F6F1E7`.

### Drag chip and marks

CWS-040 — Chip: fixed at `(pointerX + 14, pointerY + 12)`, width 232, white, `1px solid #9A7B4F`, hover shadow, padding 9px 11px, pointer-events none, z 95: the name in the heading face 700 12.5px, line-height 1.4, `#3F3020`, `max-height: 2.8em`, overflow hidden; the meta line in the label face 7.5px, 0.1em, `#A97415`, margin-top 7. Snap-back: `left`/`top` move to the tile's top-left over 190ms with the house easing while opacity fades to 0.15 (`opacity 190ms ease`), then the chip unmounts.

CWS-041 — Drop-target highlight: a folder tile's face and tab borders turn `#A97415` and the face gains `box-shadow: 0 0 0 1px #A97415` (its hover rule is suspended); a folder row gets background `rgba(169,116,21,0.08)` and `outline: 2px solid #A97415; outline-offset: −2px`.

CWS-042 — Insertion lines: in the grid, absolute 2×105 `#A97415` at top 8, left −9 before the tile or right −9 after the last; in the list, absolute left 0 / right 0, height 2, `#A97415`, top −2 before the row or bottom −2 after the last. Pointer-events none, z 5.

## Edge cases

CWS-043 — A folder tile's tab shares the face's border ink, so it turns amber together with the face while targeted.

CWS-044 — Names longer than two lines are cut by the tile's `max-height` with no ellipsis; the list row ellipsizes on one line.

## Out of scope

Dialogs the page opens ([components-dialogs.md](components-dialogs.md)); behavior ([workspace.md](../product/workspace.md)).
