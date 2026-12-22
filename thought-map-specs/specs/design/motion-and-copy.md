# Motion and copy

## Purpose

Every timing and easing in one table, and every user-facing string verbatim — toasts, dialog titles and bodies, menu rows, buttons, eyebrows, metas, placeholders, tooltips, status words, empty states — grouped by surface, with the behavior ID that uses each. Strings here are the single source for copy; the product files quote them. IDs: `MOTION-`, `COPY-`.

## Worked example

Mei adds a question from the map. 60ms after the section lands the page smooth-scrolls to it and its header turns pale yellow, fading over 600ms and clearing at 1.5s; at the same moment a toast slides up 8px over 180ms reading `Added to "Retrieval notes"` and stays 2.6s. Had she dragged the question and let go over the map instead, the chip would have slid back to the node over 190ms, fading to 20% opacity, and vanished at 210ms with no toast at all.

## Behaviors

### Timings

MOTION-001 — The house easing for every in-plane transition is `cubic-bezier(0.2, 0, 0, 1)`; plain fades use `ease`. When the user prefers reduced motion, every transition and animation is disabled.

MOTION-002 — Save debounce: 350ms after the last change ([ACCT-010](../product/account-and-data.md)). Scroll position save: 300ms after scrolling stops.

MOTION-003 — Toast: slides in over 180ms `ease` from 8px below and opacity 0; visible 2600ms; a new toast replaces the current one.

MOTION-004 — Pane layout transitions (width and min-width): 180ms, house easing. Mint pan nudge: `transform 180ms`, house easing, starting 40ms after the mint, with the nudge state cleared at 240ms.

MOTION-005 — Section flash: background `rgba(247,215,116,0.45)` with `transition: background 600ms ease`; cleared 1500ms after it starts. Reveal (scroll + flash) begins 60ms after the change lands.

MOTION-006 — Mint arrival flash: the white and teal double outline holds 1400ms; the node's `box-shadow` transitions 1.2s `ease`, so the outline fades out over that period as the state clears; suppressed (no transition) while the node is highlighted.

MOTION-007 — Post-commit badge `New question · added to the map`: 2600ms.

MOTION-008 — Snap-back (section chip, workspace chip and library chip): `left`, `top` 190ms house easing; `opacity` 190ms `ease` to 0.2 (section chip) or 0.15 (workspace and library chips); removal at 210ms.

MOTION-009 — Workspace page appearance: `opacity` 0 → 1 over 180ms `ease`.

MOTION-010 — Folder drill-in, drill-out and root reset: the content area animates from `translateX(12px)` and opacity 0 to rest over 180ms, house easing, restarting on every drill.

MOTION-011 — Deferred open on workspace tiles: 230ms after the click. Document open settle (scroll restore and map fit): 140ms after opening. An owed map fit ([DOC-033](../product/documents.md)): when the 180ms layout transition that shows the map ends; the fit is a cut, like the open fit.

MOTION-012 — Node shadow transition `box-shadow 1.2s ease` (the flash fade); none while selected-state changes should cut — the selection outline itself appears and disappears without animation because the transition only runs when neither minted nor highlighted and the shadow change is the flash's.

MOTION-013 — Smooth scroll for reveals: the browser's smooth scrolling to `rowTop − 10`.

MOTION-014 — Save retry backoff: 2s, 4s, 8s, 16s, 32s, then 60s between attempts; reset by any success.

MOTION-015 — Auto-scroll during a chip drag: linear ramp from 0 at 56px from the edge to 14px per frame at the edge.

MOTION-016 — Everything else cuts on the same frame: selection marks, the member highlight, a frame growing and the frame drop outline ([FRAME-014](../product/document-frames.md), [FRAME-031](../product/document-frames.md)), a cancelled merge's return ([FRAME-042](../product/document-frames.md)), menus, popovers, flyouts, the pill, hover states, remote changes landing, presence marks appearing or leaving ([COLLAB-050](../product/collaboration.md)), the presentation view opening and closing, and slides changing on the stage or while presenting ([PRES-051](../product/presentation.md)).

MOTION-017 — Remote pointers and live gestures: each person broadcasts at most one update per 50ms (20 a second) while their pointer moves or their drag runs; each update eases in over 80ms `linear` ([CCOL-010](components-collab.md)). A still pointer hides after 60s; a tab hidden for 60s leaves the presence strip ([COLLAB-031](../product/collaboration.md), [COLLAB-041](../product/collaboration.md)).

MOTION-018 — While presenting, the pointer hides 2000ms after it last moved ([PRES-052](../product/presentation.md)).

MOTION-019 — On the page these cut on the same frame, with no animation: the caret-clearance scroll ([DOC-084](../product/documents.md)), the scroll that shows an undone or redone change ([EDIT-083](../product/documents-editing.md)), the Full width switch ([DOC-086](../product/documents.md)), the selection bar appearing, moving and closing, and selected rows.

MOTION-020 — A run of typing is one page undo step until 1000ms pass without a keystroke ([EDIT-081](../product/documents-editing.md)).

### Copy: toasts

COPY-010 — `Compiled N questions` / `Compiled 1 question` ([DOC-014](../product/documents.md)) · `Compiled N questions — M taken from other documents` / `… — 1 taken from another document`, with `, 1 emptied document deleted` / `, E emptied documents deleted` appended when any ([DOC-014](../product/documents.md)) · `Added to "<name>"` · `Moved to "<name>"`, with ` — 1 emptied document deleted` / ` — E emptied documents deleted` appended when any ([DOC-022](../product/documents.md), [FRAME-033](../product/document-frames.md)) · `Archived N questions` / `Archived 1 question`, with ` — M taken from other documents` / ` — 1 taken from another document` and then `, 1 emptied document deleted` / `, E emptied documents deleted` appended when any, or ` — 1 emptied document deleted` / ` — E emptied documents deleted` when none was taken ([FRAME-063](../product/document-frames.md)) · `Merged into "<name>"` ([FRAME-041](../product/document-frames.md)) · `Removed from "<name>"` ([DEL-020](../product/deletion.md)) · `Deleted everywhere` · `Deleted everywhere — 1 emptied document deleted` / `… — E emptied documents deleted` ([DEL-014](../product/deletion.md)) · `Now a question` · `N shapes are now questions` ([SEL-034](../product/canvas-selection.md)) · `Now a shape` · `Now a shape — answer discarded` · `N questions are now shapes` · `Converted — sections removed from N document` / `… from N documents`, with `, 1 emptied document deleted` / `, E emptied documents deleted` appended when any ([DEL-034](../product/deletion.md)) · `Arrow split` ([ARROW-020](../product/canvas-arrows.md)) · `Document deleted` ([DEL-051](../product/deletion.md), [DEL-022](../product/deletion.md)) · `Style copied` ([SEL-032](../product/canvas-selection.md)) · `Pasted N notes` / `Pasted 1 note` · `Pasted N notes, M arrows` with singulars `1 note`, `1 arrow` ([CLIP-024](../product/canvas-clipboard.md), [CLIP-027](../product/canvas-clipboard.md)) · `Item deleted` · `Block deleted` ([EDIT-006](../product/documents-editing.md)) · `Moved to "<folder>"` · `Moved to Canvases` ([WS-025](../product/workspace.md)) · `Canvas deleted` ([DEL-043](../product/deletion.md)) · `"<name>" is back` · `Restored as "<name> (<time>)"` ([ACCT-093](../product/account-and-data.md)) · `Restored N canvases` / `Restored 1 canvas` · `Restored M of N canvases` · `Couldn't restore — check your connection and try again.` · `That file isn't a Thought Map backup.` · `That backup was made by a newer version of Thought Map.` · `That backup is damaged, so nothing was restored.` · `Couldn't read that file.` ([ACCT-097](../product/account-and-data.md)), each restore with ` — reload to see it` / ` — reload to see them` appended when this tab couldn't load what came back · `Couldn't download — check your connection and try again.` ([ACCT-095](../product/account-and-data.md)) · `Folder deleted` ([DEL-045](../product/deletion.md)) · `Signed in as <email>` ([ACCT-006](../product/account-and-data.md)) · `Signed out` ([ACCT-031](../product/account-and-data.md)) · `Account deleted` ([ACCT-032](../product/account-and-data.md)) · `Shapes never compile — only question nodes become sections` ([DOC-025](../product/documents.md)) · `N offline edits discarded — someone changed those first` / `1 offline edit discarded — someone changed it first` ([ACCT-017](../product/account-and-data.md)) · `"<name>" shared with you` / `N canvases shared with you` ([COLLAB-016](../product/collaboration.md)) · `You can now only view "<name>"` · `You can now edit "<name>"` ([COLLAB-019](../product/collaboration.md)) · `You no longer have access to "<name>"` · `"<name>" was deleted by its owner` ([COLLAB-020](../product/collaboration.md)) · `<person> deleted what you were editing` · `<person> deleted "<document>"` ([COLLAB-053](../product/collaboration.md)) · `Left "<name>"` ([DEL-047](../product/deletion.md)) · `Added as slide 0N` ([PRES-010](../product/presentation.md)) · `Slide deleted` ([PRES-031](../product/presentation.md)).

### Copy: dialogs

COPY-020 — The end-of-question dialog's titles, body fragments and buttons are specified verbatim in [DEL-011](../product/deletion.md) through [DEL-013](../product/deletion.md); the convert variant in [DEL-031](../product/deletion.md) and [DEL-032](../product/deletion.md); document deletion in [DEL-050](../product/deletion.md), and by removing its last section in [DEL-022](../product/deletion.md); a move that empties a document in [DEL-029](../product/deletion.md); merging documents in [FRAME-040](../product/document-frames.md); canvas deletion in [DEL-040](../product/deletion.md) through [DEL-042](../product/deletion.md); folder deletion in [DEL-045](../product/deletion.md); sign-out with unsaved changes and account deletion in [ACCT-031](../product/account-and-data.md) and [ACCT-032](../product/account-and-data.md). Button labels in use: `Cancel`, `Delete everywhere`, `Delete question`, `Delete questions`, `Convert to shape`, `Convert to shapes`, `Delete document`, `Move and delete`, `Merge documents`, `Delete canvas`, `Delete folder`, `Sign out anyway`, `Delete account`, `Continue with Google`, `Send sign-in link`, `Back`, `Invite`, `Done`, `Leave canvas…`, `Leave canvas`. The backups dialog is in COPY-034. The canvas-delete dialog's shared ending is in [DEL-041](../product/deletion.md); the leave dialog in [DEL-046](../product/deletion.md); the account-deletion sentences for shared canvases in [ACCT-032](../product/account-and-data.md).

COPY-021 — Dialog row notes: `N section` / `N sections`, with ` · written`, ` · own text` and ` · document deleted` appended when applicable ([DEL-002](../product/deletion.md)).

### Copy: sign-in and account

COPY-030 — Title `Sign in`, no body. Placeholder `you@example.com`. Buttons `Continue with Google`, `Send code`, `Back`, `Send again`, `Continue`. Code body `We sent an email to <address>. Open its link in this browser, or enter its code here.`, or in the web view `We sent an email to <address>. Enter its code, or copy its link and paste it here.` After another `Sent another code. Only the newest one works.` Failed notes `Couldn't send the code — try again in a minute.` / `Couldn't send a code to that address. Check it for typos.` / `Some changes haven't been saved yet. Check your connection, then try again.` / `That code didn't work. Check the newest email, or send another.` / `Couldn't check the code — try again in a minute.` Dead link `That link has expired or was already used.` Toasts `Saved to <email>`, `Signed in as <email>`. A guest's line `These canvases are only in this browser.` with `Save to an account…`, or `Already have an account?` with `Sign in`; the bodies of its dialog are verbatim in [ACCT-034](../product/account-and-data.md) and [ACCT-038](../product/account-and-data.md). Expired-session notes, one of three: `Your session expired. Sign in again to save your recent changes.` / `Your session expired — anything not yet saved was lost.` / `Your session expired.` ([ACCT-002](../product/account-and-data.md) to [ACCT-009](../product/account-and-data.md), [ACCT-043](../product/account-and-data.md)). Account rows: `Save to an account…`, `Sign out`, `Delete account…`. Account-deletion failure note `Couldn't delete your account — try again in a moment.`

COPY-031 — Load failure sentences: `Thought Map couldn't reach your canvases. Reload to try again.` ([ACCT-021](../product/account-and-data.md)); one canvas: `Thought Map couldn't reach this canvas. Reload to try again.` ([ACCT-028](../product/account-and-data.md)).

COPY-032 — Status words: `Saved`, `Saving…`, `Offline`, each after the status dot ([CDLG-030](components-dialogs.md)) ([ACCT-040](../product/account-and-data.md)); `View only` ([COLLAB-005](../product/collaboration.md)).

COPY-033 — Sharing ([COLLAB-011](../product/collaboration.md) to [COLLAB-018](../product/collaboration.md)): title `Share "<name>"`. Owner body `People you invite see this canvas on their Canvases page and work in it with you, live.` Member body `<owner> shares this canvas with you. You can edit it.` / `… You can view it.` Placeholder `name@example.com`. Toggle `Editor` · `Viewer`. Roles `OWNER`, `EDITOR`, `VIEWER`, `INVITED · EDITOR`, `INVITED · VIEWER`, with ` ▾` on role buttons; the owner's own name row reads `You`. Role menu `Editor`, `Viewer`, `Remove`, and on a pending invite `Resend invite`. Notes `<address> already has access.` and `Couldn't send the invite — try again in a moment.` Invitation email: subject `<inviter> shared "<canvas>" with you`; body `<inviter> invited you to edit "<canvas>" in Thought Map.` (`to view`); link `Open Thought Map`. Leave dialog: title `Leave "<name>"?`, body `You lose access to its map and documents.`

COPY-034 — Backups ([ACCT-091](../product/account-and-data.md) to [ACCT-093](../product/account-and-data.md)). Account rows `Backups…`, `Download everything`, `Restore from a file…`. Dialog title `Backups` or `Earlier versions of "<name>"`; body `Changed canvases are backed up every hour, and backups are kept for 30 days.`, with ` Restoring one adds a new canvas and leaves this one as it is.` on the page of a canvas that still exists. Group headings `Recently deleted`, `Canvases`. Buttons `Restore`, `All backups`, `Close`. `No backups yet.` · `No backups of this canvas yet.` · `Thought Map couldn't reach your backups. Close this and try again.` · `Couldn't restore it — try again in a moment.`

### Copy: menus, buttons, chips

COPY-040 — Library row menu: `Rename`, `Delete…`. Workspace canvas menu: `Rename`, `Share…`, `Move to folder`, `Download as Markdown`, `Download backup`, `Earlier versions…`, `Delete…` or `Leave…` by role ([WS-024](../product/workspace.md)); submenu: `Canvases`, folder names, `New folder`. Folder menu: `Rename`, `Delete…`. Section `⋮` menu: `Remove from this document`, `Delete question…`. Body `⋮` menu: `Delete block` / `Delete item`. Slide `⋮` menu: `Download PNG`, `Delete slide` ([PRES-031](../product/presentation.md)). Presentation view buttons: `Download PDF` (`Preparing…` while the file is made), `Present`. Insert menu: `Question`, `Bullet list`, `Numbered list`, `Text`.

COPY-041 — Floating toolbar chips: `Compile N questions` / `Compile 1 question`, `Add to document`, `Add N to document`, `Section 0N ▾`, `Open document` (the frame bar, [FRAME-024](../product/document-frames.md)), `Delete` / `Delete N`. More menu rows ([SEL-047](../product/canvas-selection.md)): `Bring to front` `⇧⌘]`, `Send to back` `⇧⌘[`, `Copy style`, `Paste style`, `Convert to shape` / `Convert N to shapes`, `Convert to question` / `Convert N to questions`, `Convert N shapes to questions` / `Convert N questions to shapes` (singular when N is 1), `Archive` / `Archive N`, `Add slide`. Popover titles: `Question fill · the four palette colors`, `Fill`, `Border`, `Text`, `Shape`, `End A · where the drag started`, `End B · where the drag dropped`, `Type`, `Thickness`, `Arrow color`, `Insert shape · splits the arrow`. Popover chips and labels: `Solid`, `Dashed`, `None`, `S`, `M`, `L`, `XL`, `Opacity`, `N%`, row labels `End A`, `End B`, `Routing`, `Dash`, `Weight`.

COPY-042 — Section popover: title `In this document · Section 0N`, `Jump to section 0N`, `Remove from this document`. Section chip note: `Already in this document`. Workspace chip label: `Release to move into "<folder>"`.

COPY-043 — MAP SETTINGS: eyebrow `Map settings`; row `Grid`. Workspace: title `Thought Map`, page heading `Canvases`, create tile and row `New canvas`. Pill `Viewing map`. Eyebrows `Library`, `Presentation`. The rail's Library tile reads `Library`.

COPY-044 — Selection bar ([EDIT-063](../product/documents-editing.md)): the Turn into chip `Text ▾`, `Bullet list ▾`, `Numbered list ▾`, or `Turn into ▾` when the selected blocks differ; its menu rows `Text`, `Bullet list`, `Numbered list`.

### Copy: metas, names, placeholders

COPY-050 — Metas: `N sections` (library, every N); `N questions` / `1 question` and `N canvases` / `1 canvas` (workspace), with the canvas suffixes ` · Shared` and ` · View only` ([WS-012](../product/workspace.md)); document meta `N questions · compiled MMM D` / `1 question · …`; presentation row `Presentation` over `N slides` / `1 slide` ([PRES-020](../product/presentation.md)).

COPY-051 — Fallback names: `Untitled` (document name in the library, on a frame's tab and on rename), `Untitled document` (compile of an empty first question), `Untitled canvas`, `Untitled folder`, `Untitled question` (headers, popover, chip), `Untitled slide` (the title of a slide with no question). Auto-names are not truncated ([DOC-013](../product/documents.md)); names in dialogs and toasts are, to 52 characters plus `…`. Download names: `<canvas name> — slide 0N.png`, `<canvas name> — presentation.pdf` ([PRES-062](../product/presentation.md)).

COPY-052 — Placeholders and empty states: `Untitled question` (header placeholder, italic); `Write the answer…`; `No documents yet`; `No slides yet`.

### Copy: tooltips (native `title`)

COPY-060 — Dock: `Select — V`; `Ideator — Q`; `Shape — S`; `Text — T`; `Undo — ⌘Z`; `Redo — ⇧⌘Z`. Flyouts: `Yellow`, `Peach`, `Lilac`, `Sage`, `No fill (default)`, and the kind names `Square`, `Rounded square`, `Circle`, `Triangle`, `Diamond`, `Hexagon`, `Speech bubble`, `Block arrow`, `Left brace`, `Right brace`, `Oval`, `Parallelogram`.

COPY-061 — Toolbar: `Fill color`, `Question fill — palette only`, `Border`, `Text color & size`, `Bold`, `Align: <left|center|right>`, `Shape`, `Copy style — select one node` ([SEL-032](../product/canvas-selection.md)), `Compile`, `Add to document`, `In the open document`, `More`, `Fill opacity`. Swatches: the color name for palette swatches, the hex for others, `None` for `none`.

COPY-062 — Arrow bar: `End A — where the drag started: <arrowhead|no head|mixed>`, `End B — where the drag dropped: <…>` (each with ` — applies to all N selected arrows` for multi-selections); `Reverse` / `Reverse — only for single-head arrows`; `Line type`; `Thickness`; `Arrow color`; `Insert shape`; `Delete arrow — ⌫` / `Delete arrows — ⌫`. Popover buttons: `Arrowhead`, `No head`, `Straight`, `Rectangular — elbow`, `Curved (default)`, `Solid (default)`, `Dashed`, `Dotted`, `1 px`, `1.5 px`, `2 px`, `3 px`, `4.5 px`.

COPY-063 — Canvas and overlays: the document's full name (frame tab); `Open document` (frame bar chip); `Zoom to fit`; `Map settings`; `Full document — [`; `Split`; `Full map — ]`.

COPY-064 — Library and document: `Canvases — "<canvas name>" keeps its state` (compass and title); `Collapse library`; `Open the library (closes the document)`; `Expand library` (the Library tile with no document open); `Document actions`; `Insert block below`; `Block actions`; `Full width` / `Standard width` (the Full width switch); `Turn into`, `Bold — ⌘B`, `Highlight — ⇧⌘H` (the selection bar); the presentation tile `Presentation — N slides` / `Presentation — 1 slide`.

COPY-065 — Workspace: `Canvases` (compass and title); `Rows`; `Tiles`; `Night mode` / `Day mode` (the night switch, by day and at night); `Account`; `New canvas`; `Canvas actions`; `Folder actions`; `Double-click to rename`; `Back to Canvases`.

COPY-068 — Presence: `Night mode` / `Day mode` (the night switch, by day and at night); `Share` (the `Share` button); initials squares `<name> — editing` / `<name> — viewing`, then ` · in "<document>"`, then ` · click to go there` ([COLLAB-032](../product/collaboration.md)); `+N` lists names joined by `, `.

COPY-069 — Presentation view: `Back to the map — Esc`; `Present`; `Download PDF`; `Slide actions` ([PRES-023](../product/presentation.md) to [PRES-061](../product/presentation.md)).

## Edge cases

COPY-066 — Every `N` follows the N-grammar of [GRAM-027](grammar.md) unless the entry above shows a single form.

COPY-067 — Apostrophes: toasts and bodies use the straight `'` in `Couldn't`; tooltips use the typographic `’` in `node’s` and `arrow’s`, as written above.

## Out of scope

Rationale for the copy (the product files); layout of the surfaces that carry it (the components files).
