# Extraction notes

## Purpose

What the owner must triage before or while the new build starts: where the prototype's ratified documentation and its code disagreed (the specs state the documentation's behavior); every decision the online-only, account-required architecture forced that the prototype never made (NEW, for approval or change); what was dropped and why; and places where the brief itself looked mis-framed. Nothing here is a rule the build follows; the specs are. The FIX section records rules changed after prototype testing; those are decided, not open. IDs: `DIS-`, `NEW-`, `PREM-`, `DROP-`, `DETAIL-`, `FIX-`.

## Worked example

The documentation says one Esc press with a block menu open and a document in full-map layout closes the menu and nothing else; the code closes the menu AND steps the layout back to split in the same press. The spec ([KEY-010](product/keyboard.md)) states the documentation's rung-by-rung ladder, and DIS-01 below records that the code did otherwise so the owner can decide whether the documentation or the code was right.

## Behaviors

### Documentation / code disagreements

DIS-01 — Esc ladder. Documentation: an open popover or menu is dismissed by its own Esc press before any layout step. Code: with a document open only the add popover gets its own rung; a floating-toolbar popover, block menu, library menu, MAP SETTINGS or flyout closes together with the layout step or browse in one press, and MAP SETTINGS is never closed by Esc at all (only by an outside mousedown). Spec: the documentation ([KEY-010](product/keyboard.md), [CANVAS-036](product/canvas.md)).

DIS-02 — Shape → question conversion. Documentation lists the fields that snap to question form (kind, fill, border, opacity) and says the node keeps its text, position, arrows and size. Code additionally resets the text color to `#2D2D2D`. Spec: the documentation — text color kept ([SEL-034](product/canvas-selection.md)).

DIS-03 — Backspace on an empty document-local paragraph. Documentation: "the document's own local layer never empties itself to zero". Code: removes it whenever the document has any other block, section markers included, so the last free block above sections can be removed. Spec: the documentation — the last document-local paragraph or list item is never removed ([EDIT-022](product/documents-editing.md)).

DIS-04 — Fitting the map on open. Documentation: "Opening fits the map view to the document's member nodes." Code: fits only when the document opens into split layout (not when it reopens into full-document layout, where the map is hidden), and never on canvas re-entry. Spec: the code's reading, because fitting a hidden map has no observable effect and re-entry is governed by the "restore exactly" rule ([DOC-030](product/documents.md)). Settled by NEW-57: a document opened in full-document layout now owes its fit until the map is next shown.

DIS-05 — Marquee threshold. Documentation: a marquee selects every node intersecting the rect. Code: a rect of 4 canvas units or less on both axes selects nothing (the press is a click that deselects). Spec: the code ([SEL-003](product/canvas-selection.md)) — a documented ambiguity rather than a conflict.

DIS-06 — Deferred open. Documentation describes the 230ms delay for folders only. Code applies it to canvases as well (the double-click rename needs it on both). Spec: the code ([WS-015](product/workspace.md)).

DIS-07 — Paste cascade. Documentation: repeated pastes "at the same point" cascade. Code: within 8 canvas units on both axes of the previous paste point. Spec: the code ([CLIP-009](product/canvas-clipboard.md)).

DIS-08 — Convert chip for several shapes. Documentation names `→ Question`; code pluralizes to `→ N questions`. Spec: the code ([SEL-033](product/canvas-selection.md)), since the question-side chip is documented as pluralizing.

DIS-09 — Header Enter with Shift. Documentation is silent; code treats Shift+Enter in a header as Enter (headers hold one string). Spec: the code ([EDIT-012](product/documents-editing.md)).

DIS-10 — Mark scaling. Documentation specifies the arrow-target outline and mint flash as 2px/4px without saying screen-fixed; the code draws them in canvas units (they scale with zoom) while the selection and member outlines are screen-fixed. Spec: as built ([COMP-038](design/components.md)), flagged because the marks doctrine elsewhere says screen-fixed.

### NEW decisions (online-only, account-required)

NEW-01 — Signed-out state is a sign-in SCREEN: the bare sand frame, a brand header (compass, title, tagline) and the dialog shell without a scrim; nothing of the app renders ([ACCT-001](product/account-and-data.md), [CDLG-020](design/components-dialogs.md)). The prototype's sign-in was a dialog over a working signed-out app.

NEW-02 — Sign-in body copy rewritten: `Your canvases live in your account and open on every device signed into it.` The prototype's second sentence promised signed-out use and is gone ([ACCT-002](product/account-and-data.md)).

NEW-03 — The sign-in screen has no `Cancel`; the sent state's `Done` becomes `Back` (there is nothing to close into) ([ACCT-003](product/account-and-data.md)).

NEW-04 — Loading state: the bare sand frame with nothing on it, no spinner, no copy, for as long as the load takes ([ACCT-020](product/account-and-data.md)). Alternative the owner may prefer: a muted sentence after ~1.5s.

NEW-05 — Load failure: one sentence, `Thought Map couldn't reach your canvases. Reload to try again.`, in the prototype's boot-failure grammar; nothing written; cause on the console ([ACCT-021](product/account-and-data.md)).

NEW-06 — Save model: 350ms debounce (the prototype's local-save debounce), per-record unconditional upsert, writes serialized per record with one follow-up, two independently written column groups per canvas (content, view) ([ACCT-010](product/account-and-data.md) to [ACCT-013](product/account-and-data.md)). Superseded by NEW-28: the save unit is now the item's field group, not the canvas record.

NEW-07 — The status word is repurposed from sync status to SAVE status with three states `● SAVED` / `○ SAVING` / `○ OFFLINE`, in the same three places; the document header's previously static `● SAVED` label becomes this live word, so the title row carries one word, not two ([ACCT-040](product/account-and-data.md)).

NEW-08 — A failed save shows `○ OFFLINE`, retries silently with backoff 2→60s, lets editing continue, never toasts, and retries at once on the browser's `online` event ([ACCT-041](product/account-and-data.md)).

NEW-09 — On page hide the app moves the debounce window into the pending store and attempts a best-effort final save. The browser's native leave-page confirmation is armed only while a change is not yet in the pending store: in practice the 350ms debounce window, or every pending change when the store is unavailable ([ACCT-042](product/account-and-data.md)). This is the one place a native browser prompt appears. Revised after NEW-27: before it, the prompt was armed whenever any save was pending or failed.

NEW-10 — Session expiry or refusal returns the app to the sign-in screen and keeps the pending store; signing in again as the same user replays the unsaved changes. The note is one of three: `Your session expired. Sign in again to save your recent changes.` (changes held), `Your session expired — anything not yet saved was lost.` (the store was unavailable), `Your session expired.` (nothing pending) ([ACCT-043](product/account-and-data.md), [ACCT-073](product/account-and-data.md)). Revised after NEW-27: before it, unsaved edits were always lost because both sign-in methods navigate away.

NEW-11 — View posture and preferences live in the account and follow the user across devices: pan, zoom, open document, layout, library collapse, per-document states, last-opened canvas, workspace location, view mode, outline width, settings, working choices and setups ([ACCT-026](product/account-and-data.md), [OM-027](product/object-model.md), [OM-032](product/object-model.md)). The prototype kept all of these device-local; with no browser storage allowed they had to move or be lost on every reload. The owner has since allowed browser storage for uses other than the main store (NEW-27), which reopens PREM-04.

NEW-12 — Account rows: the email over `Sign out`, then a hairline and `Delete account…`; the workspace header `⋮` tooltip becomes `Account` (was `Export or import`) ([ACCT-030](product/account-and-data.md)).

NEW-13 — Sign out with unsaved or failed saves asks first: `Sign out?` / `Some changes haven't been saved yet. Signing out now loses them.` / `Cancel · Sign out anyway` ([ACCT-031](product/account-and-data.md)). Confirming also empties the pending store (NEW-27), so the warning stays true.

NEW-14 — Account deletion: `Delete account…` → dialog with world-wide counts → the server deletes every record and the account → sign-in screen with toast `Account deleted`; failure keeps the dialog with a note ([ACCT-032](product/account-and-data.md)). Assumption: "data deletion" means deleting the account with all its data; a data-only variant (keep the account, destroy the canvases) is the same dialog without removing the user, if wanted.

NEW-15 — Storage schema proposal: three tables (folders, canvases with `content` and `view` jsonb, preferences) with composite `(user_id, id)` keys, owner-only RLS, anon revoked, and one privileged `delete_account()` function ([ACCT-050](product/account-and-data.md) to [ACCT-055](product/account-and-data.md)). Marked PROPOSAL. Superseded by NEW-36: seven tables with membership-based RLS.

NEW-16 — No background fetching: another device sees a change on reload only; two devices editing the same canvas overwrite each other per save ([ACCT-014](product/account-and-data.md)). **Superseded** by the collaboration redesign (NEW-28 to NEW-31): saved changes reach everyone in the canvas live, and nothing is overwritten per canvas.

NEW-17 — Lenient load: a canvas naming a missing folder shows at the root (the FK uses `on delete set null`); missing fields default; a record whose content is not an object fails the load with the sentence ([ACCT-024](product/account-and-data.md), [ACCT-025](product/account-and-data.md), [ACCT-063](product/account-and-data.md)). The prototype's strictness rule (refuse on wrong-typed content) is dropped with its migrations.

NEW-18 — Browser storage keeps the authentication library's session token and the pending store of unconfirmed changes (NEW-27), and nothing else; the browser never holds a copy of the world ([ACCT-007](product/account-and-data.md)). Revised after NEW-27: before it, the token was the only thing kept.

NEW-19 — First sign-in to an empty account lands on the empty workspace page; there is no adoption question because there is no local world to adopt ([ACCT-022](product/account-and-data.md)).

NEW-20 — Auth redirects return to the app's own URL. The prototype's URL topology (`/app/`, `/` for a marketing page, `/s/:slug`) is a deployment concern and is not specified.

NEW-21 — Multi-tab in one browser: both tabs save, latest wins, no coordination ([ACCT-044](product/account-and-data.md)). **Superseded**: two tabs are two writers, each live and version-guarded against the other ([ACCT-044](product/account-and-data.md)).

NEW-22 — Deleting a record that was never saved is a no-op; deletes are retried like saves ([ACCT-013](product/account-and-data.md), [ACCT-062](product/account-and-data.md)).

NEW-23 — Sign out is this browser only (the prototype's local-scope sign-out), now stated as a rule ([ACCT-031](product/account-and-data.md)).

NEW-24 — Pasted payloads keep only the missing-field defaults of the prototype's sanitizer; the legacy palette (`#FDF3A8` → `#F7D774`, …) and shape-name (`rect`, `ellipse`, `pill`) maps are dropped with the migrations ([CLIP-011](product/canvas-clipboard.md)).

NEW-25 — A folder created through `New folder` gets a real `createdAt`; the prototype wrote 0 because only its legacy ordering read it ([WSO-019](product/workspace-organize.md)).

NEW-26 — Undo stacks stay in memory and are lost on reload, exactly as in the prototype; stated because nothing else survives a reload either ([CANVAS-041](product/canvas.md)).

NEW-27 — The pending store, added at the owner's direction: browser storage may hold the changes the account has not yet confirmed, but never serves as the main store. An IndexedDB holding area keeps, per record and column group, the latest state the account has not confirmed. It is written at each save's debounce tick and cleared when the account confirms the write. After every successful load it is laid over the loaded world and saved, so changes survive offline reloads, closed tabs and session expiry ([ACCT-070](product/account-and-data.md) to [ACCT-076](product/account-and-data.md)). Decisions inside it the owner should confirm: **(a) answered** by the version guard (NEW-29): a replayed change no longer beats a newer save from elsewhere; it is refused and counted in the discarded-edits toast ([ACCT-073](product/account-and-data.md)). (b)–(d) still stand for the owner.
- (b) Sign out, account deletion and a different account signing in all empty the store (ACCT-074), so `Sign out anyway` still loses changes and a shared computer keeps nothing of the previous user's. The alternative is to keep each user's entries until that user signs in again, which loses nothing but leaves content behind on shared machines.
- (c) A change to a canvas that another device deleted is dropped; the deletion stands (ACCT-073).
- (d) The app still cannot open offline: a reload without a network shows the load failure and keeps the store for later (ACCT-064).

### NEW decisions (multi-person collaboration)

The owner asked for the canvas to be redesigned for multi-person collaboration and editing, and chose: live (no reload), per-block last-save-wins for concurrent typing (no character-level merge), email invites with Editor and Viewer roles, and full presence including live pointers. Everything below follows from that; each is open to change.

NEW-28 — The save unit is the item's field group ([ACCT-010](product/account-and-data.md) to [ACCT-012](product/account-and-data.md)): nodes, arrows, documents and blocks are one row each, and e.g. a node's text, box, style, type and stacking order save independently. Different groups of one item never overwrite each other.

NEW-29 — The version guard ([ACCT-014](product/account-and-data.md), [ACCT-016](product/account-and-data.md), [ACCT-017](product/account-and-data.md)): PREM-03's cheap guard, generalized per field group. A write names the version it was based on; the server refuses it when another writer has saved that group since. Online it bites only in sub-second races; offline edits to groups someone else changed are discarded, with one toast `N offline edits discarded — someone changed those first`. A refused group whose field is still focused is re-sent and wins.

NEW-30 — Order by position keys, not array index ([OM-041](product/object-model.md)), so concurrent inserts into one document or answer both survive. Ids from ≥122 random bits ([OM-035](product/object-model.md)).

NEW-31 — Live delivery ([ACCT-018](product/account-and-data.md), [ACCT-055](product/account-and-data.md)) and the remote-change rules ([COLLAB-050](product/collaboration.md) to [COLLAB-056](product/collaboration.md)): never interrupt a gesture or the focused field (held until release or blur), dialogs freeze their counts, scroll anchored, deletion of what you are using ends it with a toast naming who. These reprise parts of the prototype's dropped remote-apply rules (DROP-05).

NEW-32 — Undo becomes per-person and per-group ([CANVAS-038](product/canvas.md), [CANVAS-040](product/canvas.md)): it reverts only your own steps, skips groups someone else has saved since, and keeps an item someone else edited when you undo its creation. Remote changes neither enter nor clear the stacks. The prototype's snapshot undo would have erased collaborators' work.

NEW-33 — Roles ([COLLAB-001](product/collaboration.md) to [COLLAB-005](product/collaboration.md)): one owner (creator, for life), editors who may do everything but share and delete the canvas, viewers who get the read-only map in every layout and text-only documents, with `○ VIEW ONLY` in place of the status word. Editors can destroy content for everyone through the ordinary dialogs, which do not name the other people (COLLAB-064).

NEW-34 — Sharing ([COLLAB-010](product/collaboration.md) to [COLLAB-020](product/collaboration.md)): one Share dialog from the presence strip and the owner's tile menu; invites by email with no acceptance step (an existing account joins at once, others on first sign-in with that verified email); the joined canvas lands in the root's first slot with a toast; role changes and removals apply live, unconfirmed. Members leave through a dialog; the owner cannot leave. Placement, folders, posture and preferences stay per person ([OM-027](product/object-model.md)), so each member files a shared canvas in their own folders.

NEW-35 — Presence ([COLLAB-030](product/collaboration.md) to [COLLAB-045](product/collaboration.md), [components-collab.md](design/components-collab.md)): the strip of initials plus `Share` at the top right; live pointers with name tags (≤20 updates a second, 80ms ease); remote selection outlines 3px outside the node; editing tags; live move/resize previews; caret bars in the document gutter and initials on library rows. Names come from Google's full name or the email's local part. Six reserved collaborator inks ([GRAM-033](design/grammar.md)) amend the grammar's "one persistent emphasis" rule ([GRAM-017](design/grammar.md)).

NEW-36 — Schema proposal ([ACCT-050](product/account-and-data.md) to [ACCT-056](product/account-and-data.md)): `canvases`, `members` (role, ink and the member's placement and posture), `invites`, one `items` table with per-group versions and writers, plus `folders` and `preferences`; two partial unique indexes enforce one section per question per canvas (revised by NEW-60; it was per document) and one arrow per pair across people; one `save_items` function applies the guard in one transaction per act; five privileged functions handle invites, roles, removal, claiming and account deletion. Marked PROPOSAL.

NEW-37 — Loading becomes two-level ([ACCT-020](product/account-and-data.md), [ACCT-027](product/account-and-data.md), [ACCT-028](product/account-and-data.md)): boot loads the workspace layer; a canvas's content loads on entry, with its own failure sentence `Thought Map couldn't reach this canvas. Reload to try again.`. Question counts refresh when the Canvases page shows.

NEW-38 — Account deletion destroys the canvases the user owns for everyone in them and leaves the ones shared with them; the dialog says so with two extra sentences ([ACCT-032](product/account-and-data.md)). Deleting a shared canvas adds ` It is also destroyed for the N people it is shared with.` ([DEL-041](product/deletion.md)).

### NEW decisions (canvas requests after prototype testing, 2026-10-18)

The owner asked for three canvas features: bring to front and send to back for every node, a blue highlight for selected words, and a presentation that shows the map's thinking one slide at a time, with each slide downloadable as a PNG and the whole presentation as a PDF. The owner confirmed four choices: the blue applies to selected text, not a new highlighter; each slide shows only the nodes chosen for it; the default title is the first question in reading order; slides are live, not snapshots. The rest below was proposed in the same exchange and is open to change.

NEW-39 — Bring to front and Send to back are two icon buttons in the node bar between Shape and Copy style, with `⇧⌘]` and `⇧⌘[` ([SEL-045](product/canvas-selection.md), [KEY-028](product/keyboard.md)). They reuse the node's existing stacking-order field group, so no new storage, and they are one undo step. Bring forward and send backward by one step were not asked for and are not specified.

NEW-40 — One presentation per canvas, with no name of its own, entered from a section at the foot of the library and a rail tile ([PRES-001](product/presentation.md), [PRES-020](product/presentation.md), [PRES-021](product/presentation.md)). Several named presentations per canvas, like documents, would be the alternative.

NEW-41 — A slide is added from the floating toolbar's `Add slide` chip with any node selection, shapes included, and holds exactly those nodes plus the arrows between them ([PRES-010](product/presentation.md), [OM-043](product/object-model.md)). A slide's node set cannot be changed after it is added; to change one, delete it and add another (Out of scope in presentation.md).

NEW-42 — The presentation view replaces the whole shell, like the Canvases page, and is never stored ([PRES-022](product/presentation.md)); slides are 16:9 at 1280 × 720 slide units on white, with a 40px title at the top left and the graph fitted below it, enlarged at most 2× ([PRES-040](product/presentation.md) to [PRES-042](product/presentation.md), [CPRS-020](design/components-presentation.md)).

NEW-43 — Adding, retitling, reordering and deleting slides are not undoable, matching documents; `Delete slide` has no dialog because a slide holds nothing written but its title ([PRES-013](product/presentation.md), [PRES-031](product/presentation.md)). Viewers can present and download but not edit ([PRES-033](product/presentation.md)).

NEW-44 — Downloads are images: a PNG at 1920 × 1080, and a PDF whose pages each carry that image, so PDF text cannot be selected or searched ([PRES-060](product/presentation.md), [PRES-061](product/presentation.md)). Both are made on the device. A vector PDF with real text is the upgrade path. This narrows the "export and import" exclusion (DROP-03) for slides only; canvases and the account still cannot be exported.

NEW-45 — Presenting uses the browser's full screen with no on-screen chrome, arrow keys, Space, Enter or a click to advance, and Esc to stop ([PRES-050](product/presentation.md) to [PRES-053](product/presentation.md)).

### NEW decisions (document requests after prototype testing, 2026-10-19)

The owner asked for two document changes: renaming a document in the library without a visible input box (the caret placement was later revised, NEW-46); and a full-document view that keeps the library beside the page, with drag to reorder the library. The owner approved the rewritten descriptions and took the recommendation on all three open choices: the library order is shared by everyone in the canvas; the document still closes by Esc (full document → split → closed) and the sidebar's collapse chevron folds the library to the rail without closing; only the expanded library drags, never the rail.

NEW-46 — Every rename edits the name in place, styled exactly as at rest, with no box, border, underline or focus ring: in the library ([DOC-004](product/documents.md), [CDOC-007](design/components-document.md)) and on the Canvases page — canvas tiles and rows, folder tiles, rows and title, and the rename armed by `New folder` ([WS-020](product/workspace.md), [WS-026](product/workspace.md), [CWS-020](design/components-workspace.md)), where the dashed underline is gone. Every rename starts with the whole name selected, so typing replaces it; the caret goes after the last character only when the user presses → ([GRAM-006](design/grammar.md)). The owner first asked for the caret to start at the end with nothing selected, then changed their mind the same day; the node editor and the slide title already started fully selected and now share the → rule. Both renames end the same way: Enter or clicking away saves, and Esc cancels, restoring the name. On the Canvases page clicking away used to cancel; in the library Esc had no rule ([WS-021](product/workspace.md), [DOC-004](product/documents.md), [KEY-023](product/keyboard.md)).

NEW-47 — Full-document layout shows the expanded library beside the page; split and full map keep the rail ([DOC-009](product/documents.md), [SPLIT-006](product/split-view.md)). This ends the rule that browsing the library and reading a document are mutually exclusive, but only in full-document layout: there, clicking another row switches documents and stays in full-document layout ([DOC-003](product/documents.md), [DOC-030](product/documents.md)). Collapsing the library there is remembered separately from the no-document choice, as `docLibCollapsed` in the person's view ([OM-027](product/object-model.md)); the rail's expand chevron then brings the library back without closing the document ([DOC-007](product/documents.md)).

NEW-48 — The library is ordered by position keys like blocks and slides, saved as the document's own field group, so one person's reorder shows for everyone and two people reordering never lose a move ([DOC-002](product/documents.md), [OM-041](product/object-model.md), [ACCT-012](product/account-and-data.md)). A compiled document still takes the first slot. The previous "most recent first" order is replaced; nothing needs migrating because no build has shipped data.

NEW-49 — The library drag uses the Canvases page's drag grammar — a chip after 5px, a 2px amber line between rows, snap-back on release elsewhere — rather than the outline's and slide sorter's drop-on-row grammar, because the owner described it that way ([DOC-075](product/documents.md) to [DOC-081](product/documents.md), [CDOC-013](design/components-document.md), [CDOC-014](design/components-document.md)). Not undoable and no toast, matching slide reorders (section reorders became page-undoable with NEW-56).

NEW-50 — The room below and caret clearance ([DOC-083](product/documents.md), [DOC-084](product/documents.md), [CDOC-071](design/components-document.md)). The owner asked for more space to appear below the last line once typing reaches the bottom. Specified as a fixed half-pane of room that is always there, plus a 120px caret clearance, the way Notion pads its pages, rather than room that appears only when typing reaches the edge.

NEW-51 — Full-document width ([DOC-085](product/documents.md), [DOC-086](product/documents.md), [CDOC-072](design/components-document.md), [CDOC-076](design/components-document.md)): a centered 700px column by default, with a per-document Full width switch. The owner chose this over a column that always fills the pane and over a draggable edge. The switch is per person, kept in their view of the canvas ([OM-027](product/object-model.md)), where Notion shares it with everyone; owner to confirm. The outline keeps a separate full-document width, default 240px ([DOC-055](product/documents.md), [OM-032](product/object-model.md)).

NEW-52 — Selection across rows and block selection ([EDIT-050](product/documents-editing.md) to [EDIT-060](product/documents-editing.md)). The page becomes one editing surface ([CDOC-070](design/components-document.md)), which rules out one textarea per row. Headers can be selected and copied, but no act on a selection touches them, so memberships still change only through the outline, the `⋮` menus, the add gestures and the dialogs.

NEW-53 — Deleting a selection that spans rows joins its first and last blocks, as Notion does; the owner chose this ([EDIT-057](product/documents-editing.md)). EDIT-023's rule now covers only keystrokes at a block's edge: they never merge two blocks. Two questions' answers never join.

NEW-54 — Bold and highlight are marks on body text: character ranges stored beside the block's text that save with it as one field group ([OM-044](product/object-model.md), [ACCT-012](product/account-and-data.md)), so a concurrent change to text and marks resolves like any text change. There is one highlighter color, `#FAE38C` ([GRAM-036](design/grammar.md)). Headers stay plain because a header is the node's text ([DOC-020](product/documents.md)).

NEW-55 — A paste on the page reads markdown and HTML into blocks ([EDIT-072](product/documents-editing.md) to [EDIT-074](product/documents-editing.md)). The owner chose that `#` headings arrive as bold paragraphs, not new questions, so pasting an AI answer never mints questions onto the map.

NEW-56 — Undo on the page, at the widest scope offered; the owner chose this ([EDIT-080](product/documents-editing.md) to [EDIT-085](product/documents-editing.md)). Everything done on a page, memberships and mints included, is undoable on a stack kept per document. This reverses INV-009's "document edits are never undoable" and the matching sentences in [CANVAS-039](product/canvas.md), [DEL-020](product/deletion.md), [DOC-052](product/documents.md), [EDIT-006](product/documents-editing.md) and [EDIT-040](product/documents-editing.md); mints leave the canvas's stack. `⌘Z` is routed by layout, not by focus ([KEY-014](product/keyboard.md)): the page's stack in full-document and split layouts, the canvas's in full map or with no document open. So in split layout `⌘Z` over the read-only map undoes the page. Still undoable nowhere: compiling, deleting a document, the library's order and renames made in the library, the end-of-question dialog, and slides. Two choices here are NEW and await the owner: a 1s pause ends a typing step ([EDIT-081](product/documents-editing.md)), and a document's stack survives closing it during a canvas visit ([EDIT-084](product/documents-editing.md)). Revised by NEW-58: in split layout `⌘Z` now follows the active side, since the map there is editable.

NEW-57 — The map always frames the open document ([DOC-030](product/documents.md), [DOC-033](product/documents.md), [SPLIT-006](product/split-view.md), [SPLIT-041](product/split-view.md)). In prototype testing, opening documents one after another in full-document layout and then switching to split left the map on the last document fitted in split, because only an open into split fitted the map. Now an open into full-document layout owes the fit, and the first switch that shows the map — split or full map — pays it once the pane settles; the owner confirmed both targets. The fit happens once per opening, so later switches never undo the person's own pan and zoom. The debt is a new field in the person's view, `fitPending` ([OM-027](product/object-model.md)), so it survives leaving the canvas and relaunching ([WS-005](product/workspace.md)).

NEW-58 — The map stays editable beside the document ([SPLIT-001](product/split-view.md), [SPLIT-007](product/split-view.md) to [SPLIT-029](product/split-view.md), [KEY-003](product/keyboard.md), [KEY-010](product/keyboard.md), [KEY-014](product/keyboard.md), [CANVAS-001](product/canvas.md), [SEL-022](product/canvas-selection.md), [COMP-051](design/components.md)). The owner asked to edit the map while using the document. In split layout the map now works exactly as in full map — dock, tools, selection, toolbar, in-place editing, arrows, paste, deletion, undo — and the `VIEWING MAP` pill shows only on a viewer's read-only map, which is unchanged. Three choices the owner confirmed: (1) adding to the document moves to the floating toolbar — `Add to document` / `Add N to document`, or `Section 0N ▾` opening Jump and Remove for a member — and dragging a single question off the map onto the page abandons the move and lifts the section chip as before; the add popover is gone. (2) `⌘Z` and the other keys follow the active side, the map or the page, whichever was last pressed in or typed in; acts that land on the page's stack (the document chip, Remove, a chip drop) make the page active. This revises NEW-56's routing by layout. (3) Esc in split first clears a map selection or an armed tool, then closes the document. Still NEW and open to change: `Add N to document` for several questions at once; `Jump` from full map switching to split; a press in the document pane clearing the map's selection and tool (SPLIT-013). Choices (2) and (3) extended to full map by NEW-62 and NEW-63.

NEW-59 — Emptied documents are deleted, and "Keep in documents" is gone ([DEL-002](product/deletion.md), [DEL-012](product/deletion.md) to [DEL-015](product/deletion.md), [DEL-020](product/deletion.md) to [DEL-028](product/deletion.md), [DEL-030](product/deletion.md) to [DEL-034](product/deletion.md), [DOC-024](product/documents.md), [OM-023](product/object-model.md), [OM-039](product/object-model.md), INV-006). The owner asked that deleting all of a compiled document's questions on the map delete the document too. This reverses DOC-024 and OM-039, which kept a document alive with `0 SECTIONS`. Four choices the owner confirmed: (1) any act that removes a document's last section deletes it, whether the questions go at once or one by one: Delete everywhere, converting to shapes, and Remove from this document; (2) the document's own text goes with it, and the dialog row says so with `OWN TEXT · DOCUMENT DELETED`; (3) "Keep in documents" leaves both the delete and the convert dialogs, so a question's sections and answer never outlive it; (4) removing the last section on the page asks first with `Delete "<name>"?`, since it is no longer undoable. The owner also asked for a warning on every conversion, so a pristine question now gets the convert dialog too (DEL-030); the body's added clause `a shape can never be added to a document` is NEW wording, open to change. Also NEW: page undo skips a step that would empty a document (DEL-023), and a document saved with zero sections before this rule is left as it is (DEL-028).

NEW-60 — Document frames and one document per question ([document-frames.md](product/document-frames.md), [OM-017](product/object-model.md), [OM-021](product/object-model.md), [OM-040](product/object-model.md), [DOC-010](product/documents.md) to [DOC-033](product/documents.md), [SPLIT-014](product/split-view.md) to [SPLIT-023](product/split-view.md), [SEL-008](product/canvas-selection.md), [CANVAS-039](product/canvas.md), [DEL-029](product/deletion.md), [ACCT-050](product/account-and-data.md), [ACCT-054](product/account-and-data.md), [COMP-054](design/components.md), INV-002, INV-009, INV-021). The owner asked for a shape on the map that shows each compiled document's title, and for merging by dragging onto it: a question onto a document, and a document onto a document. Specified as a frame around the document's questions with the name on a tab, the way Figma names its frames. It reverses three rules: OM-040, which let one question sit in several documents with one shared answer; the out-of-scope line of [canvas.md](product/canvas.md) and FIX-04, which ruled out containment (it still holds for shapes); and INV-009's rule that memberships change only on the page's undo stack. Six choices the owner confirmed: (1) the frame grows to keep its questions inside and never shrinks on its own, only by hand; (2) a member dragged out past the edge stretches the frame after it, so moving never removes a section; (3) dragging the frame by its tab moves everything wholly inside it, shapes and text included; (4) a question belongs to one document at a time, and every act that adds it elsewhere moves it, asking first when that empties the old document; (5) Compile takes selected questions out of their documents; (6) dropping frame B onto frame A asks, then appends B's sections to A and deletes B, with no undo. Recommended and accepted: a dropped question stays where it was dropped, and a drop is one step on the canvas's undo stack, memberships included. Still NEW and open to change: the 24-unit padding and the 120×80 minimum; selecting a frame by its tab only, so a press inside a frame stays a press on the ground; a drop counting when a question's center newly enters a frame, so nudging a question inside a frame never adds it; frames drawn beneath arrows, older beneath newer; the frame bar holding only `Open document`; the merge and the move that led to it being on no undo stack; B's free blocks joining A's; the `Move and delete` dialog (DEL-029) and the compile toast's `M taken from other documents`; fitting the map to the frame instead of the members; frame selections not shown to others; creating or pasting a question inside a frame not adding it; frames never shown on slides; frames for documents saved without one (FRAME-050).

### NEW decisions (contradiction review, 2026-10-19)

A review of the whole set found rules that contradicted each other. Those that an existing rule already settled were fixed directly; the four below needed the owner's choice. Candidate solutions were laid out for each, and the owner took the recommendation on all four.

NEW-61 — Devices delete a document left with no sections ([DEL-027](product/deletion.md), [ACCT-013](product/account-and-data.md)). DEL-027 promised that two people removing a document's last two sections at the same moment still delete it, but neither device sees the document empty when it saves, and the server runs no document rules ([ACCT-054](product/account-and-data.md)). Now every owner or editor device that receives a change leaving a document with no sections deletes it; extra deletions of the same document are refused silently. Rejected: the server deleting it (a third server rule, against ACCT-054), and accepting an empty document after a race.

NEW-62 — In full map, `⌘Z` right after the document chip or `Remove from this document` undoes that act ([SPLIT-011](product/split-view.md), [SPLIT-042](product/split-view.md), [KEY-014](product/keyboard.md), INV-009). Those acts land on the page's undo stack, while `⌘Z` in full map reached only the canvas's, so it reversed an earlier map step instead. Now `⌘Z` and `⇧⌘Z` reach the hidden page's stack until the next pointer-down on the map or the next step on the canvas's stack; every other key still acts on the map. This extends NEW-58 (2) to full map. Rejected: chip acts going on the canvas's stack in full map (the chip and the page drop would then undo differently), removing the chip from full map, and leaving the trap documented.

NEW-63 — Esc in full map clears a map selection or an armed tool before it steps the layout to split ([KEY-010](product/keyboard.md), [KEY-012](product/keyboard.md)), as in split layout and with no document open. This extends NEW-58 (3) to full map. Rejected: Esc always leaving full map at once.

NEW-64 — A toast that already holds an em dash joins the emptied-document ending with a comma: `Compiled N questions — M taken from other documents, 1 emptied document deleted` ([DOC-014](product/documents.md), [COPY-010](design/motion-and-copy.md)), as the convert toast already did ([DEL-034](product/deletion.md)). Toasts without a dash keep ` — 1 emptied document deleted`. Rejected: the middle dot, which the grammar keeps for labels and metas ([GRAM-024](design/grammar.md)), and the middle dot everywhere.

### NEW decisions (contradiction review, second pass, 2026-10-19)

A second review of the whole set found further rules that contradicted each other. Those an existing rule already settled were fixed directly: Enter at the start of a header and inserts beside a document-local block no longer create the frozen blocks OM-023 says nothing creates (EDIT-003, EDIT-012, DOC-068); SPLIT-031 and SPLIT-042 no longer describe a member outline that SPLIT-032 had already dismissed; undoing a chip add or page drop that emptied a document follows FRAME-032 (SPLIT-016, SPLIT-023); SEL-005, KEY-012 and SPLIT-040 now cite the one-rung Esc ladder of KEY-010; and the wording of CANVAS-011, CANVAS-013, SNAP-003, DEL-045, PRES-021, DOC-007, OM-010, KEY-001, INV-012 and ACCT-054 was brought in line with the rule each cited. No existing rule settled the five below; the owner decided them one by one and took the recommendation on each.

NEW-65 — The split pane cannot hold its page (decided). [DOC-060](product/documents.md), [DOC-085](product/documents.md) and [CDOC-051](design/components-document.md) fix the split row at a 40px gutter, a 10px gap and a 520px measure that never narrows, while [SPLIT-005](product/split-view.md) and [CDOC-020](design/components-document.md) bound the pane at 420–680px with 44px of padding and give the outline 172px by default. The row needs 759px with the outline open and 604px with it collapsed; the pane offers 376px at its minimum and 636px at its maximum, so the row overflows at every width with the outline open and at the minimum even with it closed. Candidates: (a) let the split measure narrow like the full-document column, keeping at least 24px on each side (recommended); (b) raise the pane's minimum and maximum; (c) collapse the outline automatically when the measure would not fit. Decided: (a) — the split measure narrows ([DOC-060](product/documents.md), [DOC-085](product/documents.md), [SPLIT-021](product/split-view.md), [CDOC-051](design/components-document.md), [CDOC-072](design/components-document.md)).

NEW-66 — Re-inviting a pending address (decided). [COLLAB-013](product/collaboration.md) says an address that is already pending shows `<address> already has access.` and sends nothing; [COLLAB-017](product/collaboration.md) says re-inviting a pending address sends the email again, and the pending row's menu ([COLLAB-012](product/collaboration.md)) has no resend entry, so no path can send it. Candidates: (a) add `Resend invite` to the pending row's menu and keep COLLAB-013's refusal (recommended); (b) let the invite row resend when the address is pending, dropping the note for that case; (c) drop COLLAB-017's sentence and never resend. Decided: (a) — `Resend invite` on the pending row's menu ([COLLAB-012](product/collaboration.md), [COLLAB-014](product/collaboration.md), [COLLAB-017](product/collaboration.md), [COPY-033](design/motion-and-copy.md), [CCOL-025](design/components-collab.md)).

NEW-67 — A canvas undo that empties a document (decided). [FRAME-032](product/document-frames.md) undoes a drop by taking the questions' new sections out; when the target's other sections have been removed since, that leaves it with none. [DEL-023](product/deletion.md) guards only the page's stack, so [DEL-027](product/deletion.md) would then delete the document with no dialog, though the forward act asks first ([DEL-029](product/deletion.md)). Candidates: (a) extend DEL-023 to the canvas's stack — a step whose write-back would remove a document's last section is dropped and the next step undone in the same press (recommended); (b) state that DEL-027 applies and the document is deleted silently; (c) ask with DEL-022's dialog before the undo. Decided: (a) — DEL-023's guard now covers the canvas's stack ([DEL-023](product/deletion.md), [CANVAS-040](product/canvas.md), [FRAME-032](product/document-frames.md)).

NEW-68 — Esc in a field: two conventions (decided). Esc commits in the node editor ([CANVAS-025](product/canvas.md)) and the slide title ([PRES-030](product/presentation.md)) but cancels every rename ([KEY-023](product/keyboard.md)), though [GRAM-006](design/grammar.md) treats them as one family of edits that open on existing text. Each rule is explicit, so a builder can follow them; the question is whether the difference is wanted. Candidates: (a) keep both, and say in GRAM-006 that Esc commits where the field edits content and cancels where it edits a name (recommended); (b) Esc cancels everywhere; (c) Esc commits everywhere. Decided: (a) — both conventions kept and stated in [GRAM-006](design/grammar.md).

NEW-69 — Undo of a document's name depends on where it was typed (decided). Typing in the page's title is on the page's undo stack ([EDIT-080](product/documents-editing.md), [EDIT-082](product/documents-editing.md)); the same rename in the library or on the frame's tab is undoable nowhere ([EDIT-085](product/documents-editing.md), [FRAME-023](product/document-frames.md), [CANVAS-039](product/canvas.md)), though [FRAME-013](product/document-frames.md) makes the three one field. Candidates: (a) keep it: the title is part of the page and its typing coalesces like any field, while a rename is one committed act like a slide title (recommended); (b) take the title off the page's stack too; (c) put library and tab renames on the page's stack. Decided: (a) — kept; the reason is stated beside [EDIT-085](product/documents-editing.md).

### NEW decisions (canvas request, 2026-10-19)

NEW-70 — Arrows bend like Miro connectors (decided) ([ARROW-007](product/canvas-arrows.md), [ARROW-008](product/canvas-arrows.md), [ARROW-031](product/canvas-arrows.md) to [ARROW-035](product/canvas-arrows.md), [OM-011](product/object-model.md), [COMP-039](design/components.md)). The owner asked to edit an arrow's curvature the way a Miro arrow is edited. A selected curved arrow now shows a white handle at its middle; dragging it pulls the curve through the pointer, double-clicking it resets the curve, and the bend is stored relative to the two ends so it stretches when nodes move. Decided: (1) one bend point per arrow, not Miro's chain of waypoints, each of which adds further handles — the owner chose this; proposed alongside it and open to change: (2) only curved arrows bend — straight and elbow arrows get no handle, though routing changes keep the stored bend; (3) the handle snaps back to the default curve within 8 screen px; (4) Insert shape and Miro import produce unbent arrows.

### NEW decisions (hosting, 2026-10-19)

NEW-71 — The app is hosted on Vercel (decided). The owner chose Vercel to serve the web app. Supabase stays the only store (INV-011); Vercel serves the app and holds no user data. `save_items` runs in Supabase's Postgres (decided, 2026-10-19): a database function with the caller's rights, which the browser calls directly over Supabase's RPC endpoint with the signed-in user's token ([ACCT-052](product/account-and-data.md)). A database function gets ACCT-052's two requirements without extra work: the whole call is one transaction, and row-level security applies because the function runs as the caller. A Vercel function would add a network hop to every save and would need its own Postgres connection that impersonates the user to keep row-level security. In the bake-off, stack B's Vercel functions with their own Postgres connections ran out of the plan's 15-connection pool at 40 clients (NEW-72). Still not decided: where `delete_account()`, the sharing functions and the invitation email sender run.

### NEW decisions (stack, 2026-10-19)

NEW-72 — The app is a Vite single-page app on Supabase (decided, revised 2026-10-19; first recorded as Next.js on Supabase). The web app is a Vite, React and TypeScript single-page app that Vercel serves as static files. In the browser, supabase-js talks to Supabase for authentication (the implicit flow, [ACCT-005](product/account-and-data.md)), data, `save_items` and live delivery over Realtime. Vercel functions run only work that Supabase cannot do. The bake-off built one canvas twice against one Supabase project in us-east-1: A is Next.js with supabase-js; B is a Vite app with Vercel functions that use Supabase as plain Postgres. Two headless browsers measured both deployed apps; medians in milliseconds, 90th percentile in brackets, from 10 to 11 saves and about 110 pointer moves per run, three deployed runs per row:

| | Save round trip | Other window sees the save | Pointer and drag stream |
|---|---|---|---|
| A, Supabase's default change feed | 58–84 | 282–419 (500–617) | 27–29 |
| A, broadcast from a database trigger | 64–75 | 61–73 (109–175) | 27–30 |
| B, Postgres notify over a streaming function | 55–64 | 60–63 (90–134) | 52–58 |

The bake-off changed two things at once, the framework and the path to the data, so it compares the two paths, not the two frameworks. Every win came from supabase-js in the browser. (1) B could not hold its clients. With 40 live streams opened at once, 7 connected and 33 failed with HTTP 500, because each stream holds a Postgres connection and the plan's pool holds 15. Connections from closed tabs stayed open for 57 seconds to 3 minutes, and during that time a fresh two-window run on B lost every live update. (2) A's pointer stream is about twice as fast as B's, and pointers, selections and carets travel on it ([ACCT-055](product/account-and-data.md)). (3) A's authentication and row-level security come from the same client the sign-in screen uses; B bypasses both and would need its own authorization layer for every sharing rule. Saves were a wash. A's slow default change feed is a configuration, not a limit: switching only the delivery to a trigger broadcast brought it from 282–419 to 61–73 on the same deployment, so ACCT-055 should move from the default change feed to trigger broadcasts when live delivery is built (proposed, not decided). Not tested: A beyond two clients, and cost.

Vite replaces Next.js because Next.js added nothing the app uses. The bake-off's Next.js build was a fully static page, so its server layer went unused. Server rendering cannot help the signed-in app later either. The implicit flow keeps the session in the browser's localStorage, so the server never knows who the user is. Next.js also costs page weight. A comparison that built the same code both ways shipped 120.9 KiB of gzip JavaScript with Vite against 233.5 KiB with Next.js. On the walking skeleton, measured as the gzip level 9 size of the scripts the page loads, the browser fetches 121.1 KiB with Vite against 195.3 KiB with Next.js. Next.js's page also lists a 38.6 KiB legacy polyfill that modern browsers skip, which brings its total to 233.9 KiB. React and supabase-js make up 118.6 KiB of the Vite build.

### Dropped, and why

DROP-01 — Local-first storage: IndexedDB primary, the localStorage mirror, the `seq` envelope, the load rule, the pagehide flush, `storage.persist()`. Replaced by the account as the only store. NEW-27 brings back a narrower piece: an IndexedDB holding area for unconfirmed changes only, never a copy of the world.

DROP-02 — The PWA: manifest, service worker, precache, offline shell, install surfaces, icons. Online only.

DROP-03 — Export and import: the file format, the `Import "file"?` dialog, both affordances, the `Imported — N canvases` and `Couldn't import — not a Thought Map file` toasts. Owner's instruction; see PREM-01.

DROP-04 — Legacy migrations: v7 adoption into "Untitled canvas", v8 recency `ord` seeding, the canonical-answer lift, palette and shape-name maps, the strictness rule and its `CorruptWorldError` paths, the boot-failure sentence `Thought Map couldn't use its storage…`, "first run writes nothing". No old data exists in the new store.

DROP-05 — The sync engine: hybrid logical clocks, device ids, outbox and shadow, per-item last-writer-wins, tombstones, the merge table, pull paging, the adoption choice `Keep which canvases?` with `Keep the account's` / `Keep this device's`, the `Synced — N canvases from/to your account` toasts, the `○ SYNCING` / `○ SYNC PAUSED` states, the remote-apply rules (never interrupt a gesture, reset undo on remote change), the `thought-map-sync` record. Replaced by latest-save-wins. Partly reversed by the collaboration redesign: per-item saving, live delivery and remote-apply rules return in a smaller form (server versions instead of hybrid clocks, no outbox or shadow beyond the pending store, no merge table, no adoption choice).

DROP-06 — The "build with no backend" mode: every account surface always renders.

DROP-07 — The design-system package and its Claude Design sync; the design files here are the only design artifact.

DROP-08 — Every process, test and tooling rule: change specs, blind tests, push gates, integration runs, the `data-screen-label` coverage test, env files. The new team picks its own.

DROP-09 — The `fresh` flag on section markers (set by minting, read by nothing).

### Premise questions

PREM-01 — Dropping export/import while adopting latest-save-wins leaves the user with no recovery from an overwrite, a lost save, or a mistaken account deletion. The prototype's adoption copy even said "Export first if you want both". A one-click JSON export is cheap and would be the only backup path; consider keeping export alone.

PREM-02 — "Latest save wins" per canvas record makes the prototype's per-item guarantees impossible: two devices editing DIFFERENT answers in one canvas no longer both survive; the later saver replaces the whole canvas. The specs state this honestly ([ACCT-014](product/account-and-data.md)); the owner should confirm it is the intended contract, since the per-canvas record is what keeps the schema simple. **Resolved**: the owner chose multi-person collaboration; per-canvas latest-save-wins is replaced by per-group saves (NEW-28).

PREM-03 — "Another device sees it on reload" means a device left open overwrites newer edits on its next save without knowing. A cheap mitigation outside this brief: send the record's `updated_at` with each write and refuse the write when the server's is newer, then offer a reload. Not specified; raised for the owner. **Resolved**: specified as the version guard (NEW-29), and the open-device case is also covered by live delivery (NEW-31).

PREM-04 — "No localStorage for user data" forced the view posture into the account (NEW-11). If the owner considers pan/zoom/open-document "device posture, not user data", a sessionStorage/localStorage posture cache would restore the prototype's per-device behavior and halve the save traffic.

PREM-05 — Account deletion needs one privileged server function (NEW-15); "Supabase is the only store" is compatible with this, but it is server code and must be written and deployed.

PREM-06 — Dropping the boot-failure rules created gaps the brief asked to fill (NEW-04, NEW-05, NEW-10); none is a mis-framing, but they are judgment calls in copy and shape.

PREM-07 — The Miro clipboard import ([CLIP-016](product/canvas-clipboard.md) to [CLIP-024](product/canvas-clipboard.md)) is a large surface bound to an undocumented third-party format. It was kept because the brief did not drop it; it is the most fragile feature in the set.

PREM-08 — The requested file split puts dimensions and behavior for the same control in two files (product vs design). Each rule still lives once; the pair cite each other by ID. If the owner would rather read a control in one place, the design files could be folded in — but the files would pass the ~300-line limit.

PREM-09 — Collaboration needs server code beyond `delete_account()`: `save_items` (the guard), four sharing functions, and an email sender for invitations, which Supabase's built-in auth emails cannot customize. "Supabase is the only store" still holds; "almost no server code" no longer does.

PREM-10 — Ownership is for life and cannot be transferred (COLLAB-060), so an owner deleting their account destroys shared canvases for everyone in them (NEW-38). A transfer step, or handing ownership to the longest-standing editor on deletion, would avoid that.

PREM-11 — Editors can delete questions, documents and answers for everyone with no extra warning (NEW-33), and there is no version history to recover from. Consider restricting destructive acts to the owner, naming the affected people in the dialogs, or reopening PREM-01's export as the backup path.

PREM-12 — Per-block last-save-wins loses a block's text when two people type in the same block at the same moment (COLLAB-063). The caret bars make this visible but do not prevent it. If it bites in practice, a character-level merge for block and node text alone (ACCT-056) is the upgrade path, and leaves everything else unchanged.

### Details from the code worth a look

DETAIL-01 — The library row meta reads `N SECTIONS` for every N, so a one-section document shows `1 SECTIONS`. Neither the documentation nor the code singularizes; specified as is ([DOC-002](product/documents.md)); likely a copy bug to fix.

DETAIL-02 — The `Paste` style chip renders disabled but remains clickable as a no-op until a style is copied ([SEL-032](product/canvas-selection.md)).

DETAIL-03 — Inserting a shape on an arrow anchors the two new arrows at the shape's sides nearest the ORIGINAL endpoints, not nearest the other nodes ([ARROW-020](product/canvas-arrows.md)).

DETAIL-04 — The floating toolbar's horizontal clamp uses an estimated bar width ([COMP-080](design/components.md)); a different estimate changes only the clamp, never the 48px clearance.

DETAIL-05 — The compile reading order uses `round(y/140)`, so questions straddling a band boundary can order unexpectedly; this is the ratified rule, recorded for awareness ([DOC-011](product/documents.md)).

DETAIL-06 — The outline's free-block rows label an empty free block `Free block`; nothing in the documentation names this string ([DOC-053](product/documents.md)).

### Fixes from prototype testing (2026-10-18)

FIX-01 — Copy style with several nodes selected silently copied the first-selected node's style. Now Copy style needs exactly one selected node and is disabled otherwise; Paste still works on any selection ([SEL-032](product/canvas-selection.md), [SEL-044](product/canvas-selection.md)).

FIX-02 — Below 40% zoom every selection mark hid, so a very large shape could not be resized or connected when zoomed out. Marks now follow the item's on-screen size: a node at least 32×32 screen px, and an arrow whose ends are at least 28 screen px apart, keep their marks at any zoom ([SEL-012](product/canvas-selection.md), [SEL-018](product/canvas-selection.md), [ARROW-023](product/canvas-arrows.md)).

FIX-03 — Arming a creation tool or picking in a dock flyout left the selection standing, which read as if the dock would restyle the selected node. Those acts now clear the selection ([CANVAS-048](product/canvas.md)).

FIX-04 — With a creation tool armed, a press on an existing node selected it instead of creating, so no node could be placed inside a large shape used as a border. The press now creates on top; the node underneath is untouched. Containment stays out of the product for shapes; document frames (NEW-60) are the one container ([CANVAS-017](product/canvas.md), [CANVAS-049](product/canvas.md)).

FIX-05 — A pasted copy of an answered question arrived with the source's answer, and editing the copy removed the source's section from its document: the build let the copy share the source's identity. The specs already forbade this; the rules now say so explicitly and carry a step-by-step check ([CLIP-010](product/canvas-clipboard.md), [CLIP-014](product/canvas-clipboard.md), [CLIP-033](product/canvas-clipboard.md), [OM-035](product/object-model.md)). Decided (2026-10-18), a server-side backstop as well: `save_items` used to refuse a stale group only when its writer differed, so a create that reused an existing id from the same person would have overwritten the original row. Every create now carries a one-time create key; a create for an existing id with a different key is refused as `id taken` and the original stands, while a re-send of a create that already landed (same key) applies only the groups no one has saved since ([ACCT-050](product/account-and-data.md), [ACCT-052](product/account-and-data.md), [ACCT-071](product/account-and-data.md), [ACCT-073](product/account-and-data.md)). The key, not the writer id, identifies the re-send, because writer ids are per tab and a reload starts a new one.

FIX-06 — Selected text was highlighted in the palette yellow, which vanished inside yellow questions and against the yellow section flash. It is now pale blue `#CFE3F7` everywhere text can be selected, kept apart from the collaborator Blue `#2F6690` ([GRAM-035](design/grammar.md), [tokens.json](design/tokens.json) `color.mark.text-selection`).

## Edge cases

Counts in the final report were computed by scanning the ID pattern `^[A-Z]+-[0-9]{3} —` across the files.

## Out of scope

Fixing any of the above: the owner triages, the specs change only after that.
