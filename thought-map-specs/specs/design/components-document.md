# Components: library and document pane

## Purpose

Exact styles for the library sidebar and rail (with the presentation section and tile), the in-place rename, the library reorder chip and line, the document pane and its title row, the outline rail, block rows with their hover controls and menus, the insertion line, the page's editing surface, the room below, the full-document column, selected rows, the selection bar, bold and highlight, the Full width switch, and the layout control. Behavior is in [documents.md](../product/documents.md), [documents-editing.md](../product/documents-editing.md) and [split-view.md](../product/split-view.md). IDs: `CDOC-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

The open document "Retrieval notes" sits in a `surface` pane 46% of the shell wide, divided from the map by a 1px `line`. Its title is a borderless Inter 700 26px input. Beside it the status word reads `Saved` after a small green dot. The outline rail at the left lists rows such as `01  Can a memory be edited…` in Inter 13px `text-2`. In the page, the header "Can a memory be edited after the fact?" is Inter 650 20px, with its ordinal `01` in tabular figures in the gutter. The paragraph below it is Source Serif 4 16.5px/1.7 in `text`, and a bullet `•` sits right-aligned in the marker column before the next line.

## Behaviors

### Library sidebar

CDOC-001 — Sidebar container: width 230 (`flex: 0 0 230px`), background `--primary-100 #F6F1E7`, `border-right: 1px solid #EEE6D7`, a column with 6px gaps, padding 20px 14px, `box-sizing: border-box`. It is the same container whether or not a document is open; in full-document layout it sits left of the document pane ([DOC-009](../product/documents.md)).

CDOC-002 — Header row: flex, centered, 7px gap, padding 0 6px: the compass (sidebar variant, [COMP-060](components.md)); the title "Thought Map" in the heading face 800 19px `#3F3020`, letter-spacing −0.01em, `flex: 1`, cursor pointer; the collapse chevron `⟨` in a 20×20 box, `#9A7B4F`, 12px, hover ink `#3F3020`.

CDOC-003 — Canvas-name line: flex, baseline-aligned, 8px gap, padding 0 6px, margin-bottom 14: the canvas name in the body face 11px muted, line-height 1.5, `flex: 1`, single line, ellipsis; then the status word ([CDLG-030](components-dialogs.md)) `flex: 0 0 auto`, when it renders.

CDOC-004 — Eyebrow `LIBRARY`: label face 9px, letter-spacing 0.14em, `#9A7B4F`, padding 0 6px, margin-bottom 2.

CDOC-005 — Row list: a column with 5px gaps, `overflow-y: auto`, `flex: 1`, padding 2. A row: padding 10px 12px, cursor pointer, relative; active: background `#FFFFFF`, `border: 1px solid #EEE6D7`; inactive: transparent with a 1px transparent border. Inside: a flex row (align start, 8px gap) with the name (heading face 700 12.5px `#3F3020`, line-height 1.35) over the meta (label face 8px, 0.12em, muted, margin-top 5), and the `⋮` button 18×18, muted, 12px, hover ink `#3F3020` on `--primary-100`.

CDOC-006 — Row menu: absolute right 8 / top 30, width 150, white, `1px solid #9A7B4F`, hover shadow, z 60. Rows padding 8px 12px, 11.5px, `#3F3020`, hover `--primary-50`; `Rename` followed by a span `or double-click` in `#9A7B4F` 9px; `Delete…` in `#F4845F` with `border-top: 1px solid #F6F1E7`.

CDOC-007 — Rename field (library): the row's name made editable in place, styled exactly as the name at rest — heading face 700 12.5px `#3F3020`, line-height 1.35, wrapping, width 100% — with no border, no outline (the focus ring included), a transparent background and padding 0, so nothing in the row moves or resizes when the rename starts or ends. The caret is `caret-color: #3F3020` with the browser's native blink; selected text uses the selection blue ([GRAM-035](grammar.md)).

CDOC-008 — Empty state text: 11px muted, line-height 1.6, padding 6.

CDOC-009 — Presentation section ([PRES-020](../product/presentation.md)): after the row list, `flex: 0 0 auto`, `border-top: 1px solid #EEE6D7`, padding-top 12, a column with 6px gaps. The eyebrow `PRESENTATION` styled as CDOC-004; then one row styled as an inactive CDOC-005 row with the name `Presentation` over the meta `N SLIDES` and no `⋮`, hover `--primary-50`; or, with no slides, the empty line styled as CDOC-008.

### Library rail

CDOC-010 — Rail: width 56 (`flex: 0 0 56px`), background `--primary-100`, `border-right: 1px solid #EEE6D7`, a centered column with 8px gaps, padding 14px 0, cursor pointer (the whole rail browses, except as [DOC-007](../product/documents.md) says). Items top to bottom: the compass tile 28×28 (`#5E452C`, hover ink on `--primary-200`); a divider 24×1 `#EEE6D7` with 2px vertical margins; the expand chevron `⟩` in a 28×28 box, `#5E452C` 13px, hover `--primary-200`; a divider; the document tiles.

CDOC-011 — Document tile: 32×32, heading face 800 11px, centered, `box-sizing: border-box`; inactive: white, `#5E452C`, `1px solid #EEE6D7`; active: background `#3F3020`, color `#FBF8F2`, no border except `border-left: 2px solid #F7D774`.

CDOC-012 — Presentation tile ([PRES-021](../product/presentation.md)): after a divider below the document tiles, 32×32, white, `1px solid #EEE6D7`, `box-sizing: border-box`, the 16×16 presentation glyph ([COMP-079](components.md)) centered, stroke `#5E452C` 1.5, hover `--primary-200`. It has no active state.

### Library reorder

CDOC-013 — Library drag chip ([DOC-076](../product/documents.md)): styled exactly as the workspace chip ([CWS-040](components-workspace.md)) — fixed at `(pointerX + 14, pointerY + 12)`, width 232, white, `1px solid #9A7B4F`, hover shadow, padding 9px 11px, pointer-events none, z 95; the name in the heading face 700 12.5px, line-height 1.4, `#3F3020`, `max-height: 2.8em`, overflow hidden; the meta `N SECTIONS` in the label face 7.5px, 0.1em, `#A97415`, margin-top 7. The cursor is `grabbing` while the chip is up. Snap-back per [MOTION-008](motion-and-copy.md).

CDOC-014 — Library insertion line ([DOC-077](../product/documents.md)): absolute in the row list, left 2, right 2, height 0, `border-top: 2px solid #A97415`, z 5, pointer-events none; its top is centered in the 5px gap above the row it precedes (the row's top minus 3.5px, floored at 0), or 2.5px below the last row's bottom.

### Document pane

CDOC-020 — Pane: `flex: 0 0 auto`; width 46% (split), 100% (full document: the main region, which is the shell minus the library or rail beside it), 0 (full map); max-width 680 (100% in full document); min-width 420 (0 in full map); white; `border-right: 1px solid #EEE6D7` (none in full map); a column; relative; z 2; overflow hidden; padding-bottom 12; `transition: width 180ms cubic-bezier(0.2,0,0,1), min-width 180ms cubic-bezier(0.2,0,0,1)`. Inner column: height 100%, min-width 420, padding 18px 22px 0.

CDOC-021 — Title row: flex, centered, 10px gap: the title input `flex: 1`, no border, transparent, heading face 800 21px `#3F3020`, padding 0, min-width 0; then the status word ([CDLG-030](components-dialogs.md)).

CDOC-022 — Meta line: 10.5px muted, margin 4px 0 14px.

CDOC-023 — Body row: flex, `flex: 1`, min-height 0, holding the outline rail (or its collapsed tab), the resize rail, and the scroll area.

### Outline rail

CDOC-030 — Outline container: width = outline width (`flex: 0 0 <w>px`), a column with 1px gaps, padding-right 4, `overflow-y: auto`. Header: flex, centered, margin-bottom 6: the eyebrow `OUTLINE` (label face 8.5px, 0.14em, `#9A7B4F`, `flex: 1`) and the collapse chevron `⟨` 16×16, `#9A7B4F`, 10px, hover ink.

CDOC-031 — Section row: flex, 6px gap, baseline-aligned, padding 5px 7px, body face 10.5px `#3F3020`, cursor grab, hover `--primary-50`, `border-top: 2px solid transparent` (amber `#A97415` while it is the drop target). The ordinal span: metric face 9px, `#BFA37A`, weight 600. The label: `flex: 1`, overflow hidden, ellipsis, `white-space: nowrap` at width ≤ 230 else normal, line-height 1.4; untitled: italic `#BFA37A`. Free-block row: padding 4px 7px, 10px muted, cursor pointer, the `¶` span in the same metric style, label single-line ellipsis. End drop zone: height 26, the same transparent/amber top border.

CDOC-032 — Resize rail: width 7 (`flex: 0 0 7px`), cursor `col-resize`, margin-right 6, `border-right: 1px solid #F6F1E7`; hover `border-right: 2px solid #9A7B4F`.

CDOC-033 — Collapsed tab: width 26, a centered column with 8px gaps, padding-top 4, cursor pointer, `border-right: 1px solid #F6F1E7`, margin-right 8, hover `--primary-50`: the outline glyph ([COMP-075](components.md)) then the vertical text (`writing-mode: vertical-rl`) `OUTLINE · N` in the label face 7.5px, 0.14em, `#9A7B4F`.

### Menus on rows

CDOC-040 — Insert menu: absolute left 0, `top: 100%`, margin-top 4, white, `1px solid #9A7B4F`, hover shadow, z 50, width 270. Question row: flex, centered, 8px gap, padding 9px 12px, background `--primary-25 #FEFCF8`, hover `--primary-50`: the word `Question` in the heading face 800 16px `#3F3020` and the badge `NEW QUESTION · ADDS TO MAP` (background `#F7D774`, `#3F3020`, label face 7.5px, 0.08em, 700, padding 3px 6px). Bullet list row: flex, 9px gap, baseline, padding 8px 12px 8px 14px, thought face 12.5px `#3F3020`, led by `•` in `#5E452C`. Numbered list row: the same, led by `1.` in the metric face 11px `#5E452C`. Text row: padding 8px 12px, thought face 12.5px `#5E452C`. Footer: `border-top: 1px solid #F6F1E7`, padding 6px 12px, metric face 9.5px `#9A7B4F`: `Type #, -, 1. + space · Tab indents lists`.

CDOC-041 — Action (`⋮`) menu: the same shell at width 170; rows padding 8px 12px, 11.5px, `#3F3020` (danger rows `#F4845F`), hover `--primary-50`; every row after the first has `border-top: 1px solid #F6F1E7`.

CDOC-042 — Insertion line (drag path): absolute in the scroll area, left 58, width 520, `max-width: calc(100% − 72px)`, top = the slot's y, height 0, `border-top: 2px solid #A97415`, z 8, pointer-events none; its cap: absolute left −1 / top −4, 6×6, `#A97415`.

### The page

CDOC-050 — Scroll area: `flex: 1`, `overflow-y: auto`, relative, padding 2px 6px 0 8px, cursor text; its content ends with the room below (CDOC-071).

CDOC-051 — Block row: flex, 10px gap, relative; `max-width: min(570px, calc(100% − 24px))` in split layout ([DOC-085](../product/documents.md)), and in full-document layout the full width of the centered column (CDOC-072). A header row has margin-top 26 (0 when it is the first rendered row); every other row margin-top 6. A header row's background is `rgba(247,215,116,0.45)` while flashing (`transition: background 600ms ease`), `rgba(169,116,21,0.08)` while it is a member-drag target (with `outline: 2px solid #A97415; outline-offset: 4px`), else transparent.

CDOC-052 — Gutter: width 40 (`flex: 0 0 40px`), right-aligned, padding-right 2, padding-top 8 for headers and 2 for body rows. Ordinal: label face 9px, `#BFA37A`, 0.08em. Free-block mark `¶`: label face 11px, `#BFA37A`. Hover controls replace the ordinal: a right-aligned flex with 3px gap — `+` 16×16, `1px solid #9A7B4F`, `#5E452C`, 11px, line-height 14px, centered, 700, white, hover `--primary-50`; `⋮` 16×16, `1px solid #EEE6D7`, `#9A7B4F`, 10px, line-height 14px, centered, white, hover ink.

CDOC-053 — Header field: a plain-text field of the page's editing surface (CDOC-070) with no border, transparent, heading face 800 19px `#3F3020`, width 100%, padding 0, line-height 1.35, `resize: none`, overflow hidden, one row, auto-grown to its content with a 26px minimum; placeholder `Untitled question` italic `#BFA37A`.

CDOC-054 — Body row content: `flex: 1`, min-width 0, relative, padding-left `depth × 22` for list items; inside, a flex row (8px gap, align start) of the marker span and the field. Marker span: `flex: 0 0 auto`, min-width 16, right-aligned, `#5E452C`, `user-select: none`; bullets in the thought face 13.5px line-height 1.75; numbers in the metric face 11px, padding-top 1. The field: a rich-text field of the page's editing surface (CDOC-070) carrying bold and highlight runs (CDOC-075), thought face 13.5px, line-height 1.75, `#3F3020` (free blocks `#8A8A8A`), no border, transparent, width 100%, `resize: none`, overflow hidden, padding 0, auto-grown with a 24px minimum.

CDOC-055 — Placeholder row: margin-top 6, the hint in the thought face italic 13px `#BFA37A`, cursor text, padding 2px 0.

CDOC-056 — Post-commit badge under a header: inline-block, background `#F7D774`, `#3F3020`, label face 7.5px, 0.08em, 700, padding 3px 7px, margin-top 4: `NEW QUESTION · ADDED TO THE MAP`.

### Selection, marks and width

CDOC-070 — Editing surface: the page's headers and body fields are parts of one editable surface, so a native text selection can run across rows ([EDIT-050](../product/documents-editing.md)); one textarea per row cannot do this and is not used. List markers, ordinals, the `¶` mark, the gutter and its hover controls, and the room below are `user-select: none`. Selected text uses `#CFE3F7` ([GRAM-035](grammar.md)).

CDOC-071 — Room below ([DOC-083](../product/documents.md)): the scroll area's content ends with an empty spacer whose height is 50% of the scroll area's client height, re-measured on resize and on every layout change; cursor text. It replaces the scroll area's former 120px bottom padding.

CDOC-072 — Full-document column ([DOC-085](../product/documents.md)): the rows sit in one column centered in the scroll area with `margin: 0 auto`: standard `width: min(750px, calc(100% − 48px))`; Full width `width: calc(100% − 96px)` with `max-width: calc(100% − 48px)`. Each row fills the column: the 40px gutter, the 10px gap and the field taking the rest. The caret bars ([CCOL-013](components-collab.md)) follow the column's left edge; the insertion line ([CDOC-042](components-document.md)) never shows here, since the section-chip drag exists only in split layout ([SPLIT-020](../product/split-view.md)). Switching width cuts on the same frame ([MOTION-019](motion-and-copy.md)). In split layout there is no column: rows sit at the scroll area's left at `max-width: min(570px, calc(100% − 24px))` (CDOC-051), so the measure is 520px where it fits and narrower where it does not.

CDOC-073 — Selected rows ([EDIT-051](../product/documents-editing.md)): `#CFE3F7` fills each selected row's content box from the gutter's right edge to the end of the measure, extended 3px above and below so consecutive selected rows read as one band; radius 0; the gutter stays clear; header rows the same. The text keeps its ink and its highlight on the band.

CDOC-074 — Selection bar ([EDIT-061](../product/documents-editing.md)): the icon-strip family of the floating toolbar ([COMP-043](components.md)) — absolute in the scroll area at the computed position, `translateX(−50%)`, z 45; the strip white, `1px solid #EEE6D7`, radius 6, hover shadow, padding 5px 6px, a row with 4px gaps, `white-space: nowrap`. Items: the Turn into chip, a ghost text chip ([COMP-045](components.md)) — padding 6px 10px, `--primary-50`, `1px solid #EEE6D7`, label in the heading face 700 11px `#5E452C` ending in ` ▾`, the open state `1px solid #3F3020`; a divider 1×20 `#F6F1E7` with 2px horizontal margins; Bold and Highlight as 26×26 icon buttons ([COMP-044](components.md)) with the glyphs of [COMP-082](components.md), the on state as COMP-044's active state. The Turn into menu takes the insert menu's shell ([CDOC-040](components-document.md)) at width 200, left 0, `top: 100%`, margin-top 4: its rows `Text`, `Bullet list`, `Numbered list` styled as CDOC-040's Text, Bullet list and Numbered list rows, the checked row ending in a right-aligned `✓` in `#5E452C` 11px.

CDOC-075 — Marks ([EDIT-066](../product/documents-editing.md)): bold is the thought face at weight 700; highlight is `background: #FAE38C` on the run ([GRAM-036](grammar.md)), no padding, no radius, `box-decoration-break: clone` across wrapped lines. The text keeps its ink under both — free blocks their muted `#8A8A8A`.

CDOC-076 — Full width switch ([DOC-086](../product/documents.md)): absolute top 14 / right 118 of the shell's main region — directly left of the layout control with a 6px gap — one 32×26 segment in the layout control's chrome: `1px solid #9A7B4F`, white, rest shadow, z 40, cursor pointer, glyph `#5E452C` ([COMP-082](components.md)); while on, background `#3F3020` and glyph `#FBF8F2`. Rendered only in full-document layout.

### Layout control

CDOC-060 — Absolute top 14 / right 14 of the shell's main region, flex, `1px solid #9A7B4F`, white, rest shadow, z 40. Three segments 32×26, centered, cursor pointer; active: background `#3F3020`, glyph `#FBF8F2`; inactive: white, glyph `#5E452C`; the middle (Split) segment carries `border-left` and `border-right` `1px solid #9A7B4F`. Glyphs per [COMP-076](components.md).

## Edge cases

CDOC-061 — The sidebar's canvas-name line keeps the status word visible by ellipsizing the name first.

CDOC-062 — A body field grows with its content; the scroll area keeps its scroll position while a field re-measures.

## Out of scope

Behavior ([documents.md](../product/documents.md), [documents-editing.md](../product/documents-editing.md)); canvas chrome ([components.md](components.md)).
