# Components: presence and sharing

## Purpose

Exact styles for everything collaboration puts on screen: the presence strip with its initials squares and `Share` button, remote pointers and their name tags, remote selection outlines and halos, the editing tag, the document caret bar, the library row's initials, and the Share dialog's invite row, people list and role menu. Behavior is in [collaboration.md](../product/collaboration.md); the inks are `color.collab` in [tokens.json](tokens.json) under [GRAM-033](grammar.md). IDs: `CCOL-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

Top right of the map, left of the layout control, two 26px circles overlap slightly: a Violet `JU` and a Forest `AR`, each ringed in the canvas color. A sunken moon button and the ink `Share` button follow. Over the map a small Violet arrow with a Violet tag reading "jun" drifts toward a question. The question already wears a thin Violet outline, 3px outside its own edge, because Jun has it selected. On the page beside it, a 2px Forest bar runs down the left edge of the gutter next to the paragraph Ari is typing in.

## Behaviors

### Presence strip

CCOL-001 — Strip: absolute in the shell's main region at top 14 and right 14, or — while the layout control shows ([CDOC-060](components-document.md)) — 8px left of the leftmost of that control and the Full width switch ([CDOC-076](components-document.md)); flex, centered, height 26, z 40, pointer-events only on its squares and buttons. Order left to right: the initials squares, the `+N` square, the night switch (CCOL-005), the `Share` button with 8px before it.

CCOL-002 — Initials square: 24×24, background the person's ink, text `#FFFFFF` in the label face 8.5px, weight 700, letter-spacing 0.06em, centered, radius 0, `box-shadow: 0 0 0 1.5px #FFFFFF, 0 1px 3px rgba(58,42,20,0.18)`, cursor pointer when the click can act, default otherwise. Squares overlap by 4px (`margin-left: −4px` after the first); the leftmost sits on top.

CCOL-003 — `+N` square: the same footprint and ring, background white, `1px solid #9A7B4F`, ink `#5E452C`, label face 8.5px 700, cursor default.

CCOL-004 — `Share` button: height 26, padding 0 12px, white, `1px solid #9A7B4F`, the rest shadow, radius 0, heading face 800 11.5px `#3A2A14`, cursor pointer, hover background `--primary-50`; tooltip `Share`.

CCOL-005 — Night switch ([SYS-007](system.md)): 30×30, margin-left 10, radius 8, `surface-sunken` with an inset 1px `line` ring and no border, glyph `text-3` stepping to `text` on hover, cursor pointer; the moon and sun glyphs of [CWS-045](components-workspace.md). Tooltip `Night mode` by day, `Day mode` at night ([COPY-068](motion-and-copy.md)). Pressing it starts no gesture on the map.

### Canvas marks (screen-fixed: divide px by zoom)

CCOL-010 — Remote pointer: an SVG 14×18 drawn with its tip at the person's canvas point, path `M1 1 L1 15 L5 11.5 L8 17 L10.5 16 L7.6 10.4 L13 10.4 Z`, fill the person's ink, `1.2px` white stroke, `filter: drop-shadow(0 1px 2px rgba(0,0,0,0.25))`. Its name tag sits 12px right and 16px below the tip: background the ink, `#FFFFFF`, heading face 700 10.5px, padding 2px 6px, radius 0, single line, `max-width: 160px` with ellipsis. Pointer and tag move together with `transition: transform 80ms linear` ([MOTION-017](motion-and-copy.md)); pointer-events none; z 21 — above nodes and arrows, below the `VIEWING MAP` pill (z 22) and every popover.

CCOL-011 — Remote selection: a node another person has selected gets `outline: 2px solid <ink>; outline-offset: 3px` (both divided by zoom) around its bounding box, whatever its kind, coexisting with the selection or member box-shadow of [COMP-012](components.md). An arrow they have selected draws its halo path ([COMP-033](components.md)) in their ink at alpha 0.3 instead of transparent.

CCOL-012 — Editing tag: while another person edits a node's text, the name tag of CCOL-010 is drawn with its bottom-left corner 6px above the node's top-left corner (above the type badge), pointer-events none, z 21.

### Document marks

CCOL-013 — Caret bar: inside the gutter of the block holding another person's caret, absolute left 0, top 2, bottom 2, width 2, background the person's ink, pointer-events none. Several people in one block stack their bars 4px apart, left to right in order of arrival, at most three.

CCOL-014 — Library row initials: at the right end of the row's meta line, a row of 14×14 squares (2px gaps, no overlap, no ring), background the ink, `#FFFFFF` label face 6.5px 700, at most three followed by `+N` in the meta's own face and ink.

### Share dialog

CCOL-020 — The dialog uses the shell, title, body and actions of [CDLG-001](components-dialogs.md), [CDLG-002](components-dialogs.md) and [CDLG-005](components-dialogs.md). The invite row (owner only): flex, 6px gap, margin-top 12, items stretched to 33px: the email field of [CDLG-003](components-dialogs.md) with `flex: 1` and no top margin; the role toggle; the `Invite` button in the confirm style (inert at opacity 0.5).

CCOL-021 — Role toggle: flex, `1px solid #9A7B4F`, radius 0; two segments `Editor` and `Viewer`, padding 0 10px, heading face 700 11px, cursor pointer, the second with `border-left: 1px solid #9A7B4F`; active background `#3F3020`, ink `#FBF8F2`; inactive white, ink `#5E452C`.

CCOL-022 — Notes (`already has access`, `Couldn't send the invite…`): the note line of [CDLG-002](components-dialogs.md), margin-top 6, directly under the invite row.

CCOL-023 — People list: margin-top 14, a column, `max-height: 240px`, `overflow-y: auto`, `border-top: 1px solid #F6F1E7`. A row: flex, centered, 10px gap, padding 8px 0, `border-bottom: 1px solid #F6F1E7`: the initials square of CCOL-002 without cursor (a pending invite's square is white with `1px dashed #9A7B4F` and no text); a text block (`flex: 1`, min-width 0) with the name in the heading face 700 12px `#3F3020` over the email in 10.5px muted, each single line with ellipsis (a pending invite shows the address alone, in the name style); then the role.

CCOL-024 — Role, fixed: the label face 7.5px, letter-spacing 0.1em, `#9A7B4F`, uppercase (`OWNER`, `EDITOR`, `VIEWER`, `INVITED · EDITOR`). Role button (owner's view): the same text plus ` ▾`, height 22, padding 0 7px, `1px solid #EEE6D7`, white, cursor pointer, hover `--primary-50`, relative.

CCOL-025 — Role menu: absolute right 0, `top: calc(100% + 4px)`, width 150, white, `1px solid #9A7B4F`, hover shadow, radius 0, z 110 (above the dialog box). Rows padding 8px 12px, 11.5px `#3F3020`, hover `--primary-50`; the current role's row in weight 700; on a pending invite `Resend invite` as an ordinary row with `border-top: 1px solid #F6F1E7`; `Remove` in `#F4845F` with `border-top: 1px solid #F6F1E7`.

## Edge cases

CCOL-030 — A name tag whose pointer is near the canvas's right or bottom edge is not flipped; it may be clipped by the canvas bounds like any canvas content.

CCOL-031 — On the read-only map the remote outlines and pointers render exactly as on the editable map; they never take the member highlight's place, which stays on its own box-shadow.

CCOL-032 — With reduced motion preferred, pointers and live gestures jump to each update with no transition ([GRAM-021](grammar.md)).

## Out of scope

Behavior and copy of presence and sharing ([collaboration.md](../product/collaboration.md), [motion-and-copy.md](motion-and-copy.md)); the leave dialog, which is an ordinary dialog ([DEL-046](../product/deletion.md)).
