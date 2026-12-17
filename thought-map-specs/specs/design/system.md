# Design system: Quiet Ink

## Purpose

Thought Map is a thinking canvas: you lay questions out on a map, connect them, compile them into a document, write the answers, and present the result. The design system exists so that the thinking stays in front and the tool stays behind it. This file states the principles, the three layers of color, the type system, and how elevation, shape and motion follow from them. The rules every surface obeys are in [grammar.md](grammar.md). The tokens are in [tokens.json](tokens.json), and `apps/web/globals.css` is their CSS form (a test keeps the two equal). IDs: `SYS-`.

## Worked example

A yellow question on the canvas: a 4px-radius card filled with `paint.fill.yellow #FBE6A2`, lifted by `shadow.node` (a 1px ring plus a soft 2px and 8px blur), its text Inter 500 14px in `paint.on-fill.ink`. A small ink disc with a white `?` sits on its corner. Selected, it gains a 2px Signal-blue `#3E63DD` outline, four 2px-radius white handles ringed in Signal, and four Signal connection dots. Its toolbar floats above: white, 10px radius, `shadow.pop`, 28px cells with 6px radius. At night the same node is dimmed paper, `#D6C58B`, on a `#1A1A19` board, its text still the dark `paint.on-fill.ink`, and the same Signal, lifted to `#7B93F5`, draws the same marks. Nothing else on screen is blue.

## Principles

SYS-001 — **The thought is the loudest thing on screen.** User content (question fills, shapes, arrows, prose) carries the only saturated color a resting screen shows. Chrome is neutral ink on paper, and it never competes with a node.

SYS-002 — **One signal.** A single accent, Signal blue, marks every state the system produces: selection, handles, connection dots, armed tools, guides, insertion lines, drop targets, focus rings, checked boxes. If it is blue, the system is telling you something; if it is not, it is yours. Transient marks are told apart from persistent ones by dash and strength (`accent-line`), not by a second hue.

SYS-003 — **Typography does the structure.** Hierarchy comes from size, weight and spacing in one family (Inter), not from boxes, borders or color. The document reads in a serif (Source Serif 4), so writing an answer feels like writing, not filling a form.

SYS-004 — **Elevation by ring and blur, never by border.** Floating things float: a 1px hairline ring and a soft shadow, in three steps (float, pop, modal). Panes sit flat and are divided by a single 1px line.

SYS-005 — **Soft, not round.** Chrome corners are small and consistent (4, 6, 8, 10, 12), so the canvas reads as precise. Circles are reserved for marks (dots, handles, the badge, avatars) and for the user's own circle and oval shapes.

SYS-006 — **Calm motion.** Feedback within 120ms, things that appear within 180ms, all on one easing curve, and nothing moves that the user did not cause. With reduced motion, nothing moves at all.

SYS-007 — **Two themes, day and night.** Day is the default. Its canvas and the pages behind it wear Miro's board color, `#F2F2F2`, a calm off-white that is easier on the eyes than paper white; floating chrome, panes and the document page stay white so they read above it ([NEW-74](../_extraction-notes.md)). Night is a night desk: the pages, panes, document and board turn one neutral charcoal, so the canvas blends with the document, and the notes keep their pastel as dimmed paper instead of turning into dark tints ([NEW-80](../_extraction-notes.md)). A moon button on the Canvases page header and in the canvas's presence strip turns the app to night; at night it shows a sun and turns it back ([WS-009](../product/workspace.md), [COLLAB-030](../product/collaboration.md)). The choice is kept per browser, not in the account, and starts at day whatever the operating system prefers. Slides and their exports stay day, because they leave the app (SYS-051).

SYS-008 — **Stored color is a name.** A node stores the hex of the swatch it was given; the paint table decides how that swatch looks in each theme ([tokens.json](tokens.json) `paint`, `lib/paint.ts`). So the design can change without touching anyone's data, and a hex outside the table still renders as itself. A node's text color has two roles. `paint.text` paints text on the bare board: free text, unfilled shapes, braces, and nodes whose fill is the ink swatch or below 50% opacity. `paint.on-fill` paints text on any other fill, a fill outside the table included. By day the two are equal; at night the board is dark while the fills stay pale, so `on-fill` keeps a dark ink and `text` turns light ([NEW-80](../_extraction-notes.md)).

SYS-009 — **Say it once.** Copy names a thing or states a consequence. It never explains how to use the app: no taglines, no how-to lines in empty states, no notes that restate a control, no explanation after a tooltip's name and shortcut. A dialog states what the act destroys and stops ([GRAM-009](grammar.md), [NEW-74](../_extraction-notes.md)).

## Behaviors

### Color layers

SYS-010 — Neutral layer: paper (`bg-app` and `canvas`, both the board color `#F2F2F2`; `bg-sidebar`, `surface`, `surface-raised`, `surface-sunken`), lines (`line`, `line-strong`), washes (`hover`, `active`), and four text steps (`text`, `text-2`, `text-3`, `text-4`). Ink (`ink`, `on-ink`) is the darkest neutral by day and the lightest at night, and is the only fill a primary action wears: dark buttons, the badge, the pill, the toast and the Share button. At night (SYS-007) the paper is charcoal: `bg-app` and `canvas` `#1A1A19`, `bg-sidebar` `#1F1F1E`, `surface` `#222221`, `surface-raised` `#2A2A29`, `surface-sunken` `#181817`; the text steps run from `#E6E4DF` to `#5A5955`, and `on-ink` is the charcoal.

SYS-011 — Signal layer: `accent`, `accent-text`, `accent-soft`, `accent-line`, plus the two state colors with one job each: `danger` (destructive rows and failure notes) and `success` (the Saved dot).

SYS-012 — Paint layer: the closed question palette (Yellow, Peach, Lilac, Sage), the extra shape fills (White, Mist, Coral, Teal, Mauve, Ink), the stroke colors for borders and arrows, and the text colors. Light fills are soft pastels that hold `paint.on-fill.ink` at better than 10:1. At night they keep their hue and only dim, like paper under a desk lamp, and still hold `paint.on-fill.ink` at better than 9:1; the ink fill stays dark.

SYS-013 — Collaborator inks (six, [GRAM-033](grammar.md)) sit outside all three layers: deep, distinct from Signal blue and from every palette fill, and used for presence only.

### Type

SYS-020 — One UI family, Inter (variable, optical sizes on), with CJK falling back to PingFang SC, Hiragino Sans GB, Noto Sans SC or Microsoft YaHei. Prose is Source Serif 4 (variable, optical sizes on), falling back to Songti SC or Noto Serif SC.

SYS-021 — The scale, in px: 12 labels and metas, 12.5 secondary lines, 13 menus, buttons and chips, 13.5 names, 14 the root, 16.5 prose, 20 a question header on the page, 26 the document title, 32 page headings, 44 the slide title. Weights: 400 prose, 500 body UI, 550 names and buttons, 600 labels and strong text, 650 titles, 700 display.

SYS-022 — Labels are sentence case at 12px 600 in `text-3`; nothing in the UI is set in letterspaced capitals. Numbers that line up (ordinals, zoom, opacity) use tabular figures.

SYS-023 — Large type tightens: −0.012em at 15px, −0.014em to −0.022em from 20 to 26px, −0.026em at 32px and up.

### Elevation and shape

SYS-030 — Three elevations: `shadow.float` (dock, zoom widget, segmented controls' thumb, the Share button), `shadow.pop` (toolbar, popovers, flyouts, menus, chips, toast), `shadow.modal` (dialogs). `shadow.node` lifts a filled node off the canvas; flat nodes carry none.

SYS-031 — The radius inventory is in [tokens.json](tokens.json) `radius` and [GRAM-002](grammar.md).

### The canvas

SYS-040 — The canvas is a dot grid, not a line grid: dots at 24 × 4^L canvas units, fading in by screen spacing, so the surface reads as paper with a faint registration, never as graph paper ([COMP-002](components.md)).

SYS-041 — Arrows default to a quiet warm gray (`paint.stroke.edge`) with round caps; a selected arrow turns Signal, with a soft Signal halo.

SYS-042 — Document frames are an 8px-radius wash with a 1px `line-strong` ring and a borderless 12.5px 600 name above them.

## Edge cases

SYS-050 — Where a token and a literal value in an older component file disagree, the token and [grammar.md](grammar.md) win. Component files keep their layout and behaviors. Their colors, faces, type sizes, radii, shadows and control sizes follow this file and the stylesheets that implement it.

SYS-051 — Slides, their thumbnails and their exports (PNG, PDF) render in day colors whatever the app's theme is ([CPRS-020](components-presentation.md), [NEW-80](../_extraction-notes.md)).

## Out of scope

Per-component dimensions ([components.md](components.md) and siblings) and exact strings ([motion-and-copy.md](motion-and-copy.md)).
