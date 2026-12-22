# Components: dialogs, sign-in screen, toast, status word

## Purpose

Exact styles for the one modal shell every dialog uses, its title, body, note, email field, document rows and buttons; the sign-in screen built from it; the save-status word; the failure sentence; and the toast. Behavior is in [deletion.md](../product/deletion.md) and [account-and-data.md](../product/account-and-data.md). IDs: `CDLG-`.

The visual layer follows the Quiet Ink system in [system.md](system.md), [grammar.md](grammar.md) and [tokens.json](tokens.json): colors, faces, type sizes and weights, radii, shadows, and the size of chrome controls. Where a literal value below disagrees, those files and the stylesheets that implement them win ([SYS-050](system.md)). Layout and behavior here stand: positions, offsets, hit areas, slide units, and every rule about what happens.

## Worked example

Over a canvas dimmed by `scrim`, a 430px `surface-raised` box with 12px corners and `shadow.modal` asks `Delete this question?` in Inter 650 16px. The body is 13.5px in `text-2`. Two `surface-sunken` rows with 6px corners list the affected documents, each with the meta `1 section · written`. Two buttons sit at the right: `Cancel` on `surface` with a 1px `line-strong` ring, and `Delete everywhere` in ink. At the bottom of the screen an ink toast with 8px corners slides up: `Deleted everywhere`.

## Behaviors

### The modal shell

CDLG-001 — Scrim: fixed, inset 0, `rgba(63,48,32,0.38)`, flex centered, z 100; a mousedown on it dismisses. Box: width 430, never wider than the window less 16px on each side, white, hover shadow, padding 22px 24px, `1px solid #9A7B4F`, radius 0, `box-sizing: border-box`; mousedowns inside do not dismiss.

CDLG-002 — Title: heading face 800 17px `#3F3020`, margin-bottom 8. Body: 12.5px, line-height 1.6, muted. Note line (failures): 12.5px, line-height 1.6, `#F4845F`, margin-top 4, directly under the body.

CDLG-003 — Email field: block, width 100%, margin-top 12, padding 8px 10px, `1px solid #D6C8AE` (focus `#9A7B4F`), radius 0, no outline, white, body face 12.5px `#2D2D2D`, placeholder `#BFA37A`, `type="email"`, `autocomplete="email"`, autofocused on open.

CDLG-004 — Document rows: a column with 5px gaps, margin-top 12. Each row: flex, baseline, 8px gap, heading face 700 12px `#5E452C`, background `--primary-50`, `1px solid #EEE6D7`, padding 7px 10px; the name `flex: 1`; the note in the label face 7.5px, 0.08em, `#9A7B4F`.

CDLG-005 — Actions: flex, `justify-content: flex-end`, 8px gap, margin-top 18, wrapping. Button: padding 9px 14px, heading face 800 12px, cursor pointer, `user-select: none`, radius 0. Equal-weight: white, ink `#3A2A14`, `1px solid #9A7B4F`. Confirm (dark): background `#3A2A14`, ink `#FFFFFF`, `1px solid #3A2A14`. Inert (`Send code` without an `@`, `Continue` without a code): the confirm style at opacity 0.5, cursor default.

### The sign-in screen

CDLG-020 — The signed-out page is the bare `--bg` frame with no scrim. Centered vertically and horizontally: a brand header — the compass at 19×19 in a 24×24 box (`#3F3020`) beside "Thought Map" in the heading face 800 19px `#3F3020` (letter-spacing −0.01em) — with 18px below it, then the dialog box of CDLG-001 (without scrim) holding the sign-in content of [ACCT-002](../product/account-and-data.md): title `Sign in`, the optional note line (session expired), the email field, and the actions.

CDLG-021 — The code step ([ACCT-003](../product/account-and-data.md)) keeps the title, replaces the body text and the field, and shows `Back` · `Send again` (equal-weight) · `Continue` (dark). `Sent another code…` is a second body line in the body's ink; a failure is the note line under the body. The code field is the email field of CDLG-003 without a placeholder. A long address wraps inside the box.

CDLG-022 — A guest's account dialog ([ACCT-034](../product/account-and-data.md)) is the shell of CDLG-001 over whatever page is open, with the body text of its opener above the same two steps. `Cancel`, Esc and a mousedown on the scrim close it, at either step. Keys pressed in it never reach the canvas or the page behind it.

### Status word

CDLG-030 — The save-status word: label face 8px, letter-spacing 0.12em, `white-space: nowrap`, `user-select: none`, no hover, not interactive. `● SAVED` in `#4E9B84`; `○ SAVING` and `○ OFFLINE` in `var(--text-muted) #8A8A8A`. Placements: the workspace header slot ([CWS-003](components-workspace.md)); the sidebar canvas-name line, right-aligned ([CDOC-003](components-document.md)); the document meta line after the compile date ([CDOC-022](components-document.md)). `○ VIEW ONLY` ([COLLAB-005](../product/collaboration.md)) uses the muted ink like `○ SAVING`.

### Failure sentence

CDLG-031 — A load failure renders one element filling the frame: flex centered, body face 12.5px `#8A8A8A`, `user-select: none`, on the bare `--bg`, containing only the sentence of [ACCT-021](../product/account-and-data.md). Nothing else is on the page.

### Toast

CDLG-032 — A single toast: fixed bottom 24, horizontally centered (`left: 50%; translateX(−50%)`), background `#3F3020`, color `#FBF8F2`, padding 10px 18px, 12.5px body face, hover shadow, radius 0, as wide as its text but never wider than the window less 16px on each side, z 90; it enters with `animation: 180ms ease` from opacity 0 and `translate(−50%, 8px)` to opacity 1. It shows for 2.6s; a new toast replaces the current one and restarts the timer. Toasts render over every screen, the sign-in screen included.

### Account rows

CDLG-033 — The account rows share one grammar on both surfaces: for a guest, `Save to an account…`; for an account, a non-interactive email line (10.5px muted, single line, ellipsis) over `Sign out`, then a hairline and `Delete account…` in `#F4845F`; for both, a hairline and the backup rows last ([ACCT-030](../product/account-and-data.md)); row metrics follow their host — the popover's row grammar in MAP SETTINGS ([COMP-052](components.md)) and the menu row grammar in the header menu ([CWS-005](components-workspace.md)).

## Edge cases

CDLG-034 — Dialog buttons wrap to a second line when three do not fit at 430px minus padding; the order is preserved.

CDLG-035 — The toast's text wraps only when the window is narrower than it; a very long name in it has already been truncated at 52 characters.

CDLG-036 — The backups dialog ([ACCT-091](../product/account-and-data.md) to [ACCT-093](../product/account-and-data.md)): title and body as any dialog, then the list, margin-top 14, its rows and gaps those of CDLG-004. A canvas's row is a button: the name on one line with ellipsis, the time as the note, hover on the active tint. A version's row holds its time and question count over the plain button `Restore`. Group headings are eyebrows. The list scrolls inside the dialog once the dialog would outgrow the window, and focus rings sit inside the rows so that the scroll edge doesn't cut them. Its sentences are 13.5px in the muted ink. Actions: `All backups` on a canvas's page, then `Close` (dark). The dialog takes the focus when it opens and on each step.

## Out of scope

Dialog copy ([deletion.md](../product/deletion.md), [account-and-data.md](../product/account-and-data.md), [motion-and-copy.md](motion-and-copy.md)).
