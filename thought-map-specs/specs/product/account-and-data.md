# Account and data

## Purpose

The online-only posture: the guest every visitor can start as, the account a guest becomes or joins, the sign-in screen and its codes, loading the person's canvases, the save model (item by item, the later save wins, guarded by versions), how other people's saves arrive, the save-status word, what happens when a save fails, the network drops, or the session expires, the browser's holding store for changes the account has not yet confirmed, signing out, deleting the account, the automatic backups of canvases, downloading and restoring them, and the proposed storage schema. Who may change what in a shared canvas, and how other people show on screen, is in [collaboration.md](collaboration.md). Every behavior here that the prototype never had is listed as NEW in `_extraction-notes.md`. IDs: `ACCT-`.

## Worked example

Mei opens the app in a fresh browser and is on the Canvases page at once, as a guest; a quiet line under the heading asks `Already have an account?`. She makes a canvas and writes an answer, and back on the page the line reads `These canvases are only in this browser.` She presses `Save to an account…` beside it, types her address, and types the code from the email that arrives. The dialog closes, a toast says `Saved to mei@example.com`, and nothing else on the page changes. On her laptop, where she had once started a canvas as a guest too, she does the same. Her address has an account by now, so the page loads again as that account: the laptop's canvas stands beside the others, under the toast `Signed in as mei@example.com`. She writes an answer; the word after the document's compile date flips from `● SAVED` to `○ SAVING` and back within a second, and Jun, who is in the same canvas on his laptop, sees her sentence appear. On the train her connection drops: the word reads `○ OFFLINE` and she keeps writing. Meanwhile Jun retitles a question she had also retitled offline. When her connection returns, her other edits save and the word returns to `● SAVED`; her retitle of that one question is discarded, because Jun had saved it after the version she had seen, and a toast says `1 offline edit discarded — someone changed it first`.

## Behaviors

### Guests, accounts and signing in

ACCT-001 — No account is needed to start: a visitor without a session becomes a guest (ACCT-008) and is on the Canvases page at once. The app renders the sign-in screen instead, and nothing else, when there is no session and one of these holds: an account has been signed in in this browser before; the browser still holds a guest's ticket (ACCT-036); the page is in the Mac app's web view; or the deployment requires an account (`VITE_REQUIRE_SIGN_IN`). The sign-in screen is the brand header (compass mark, the title "Thought Map") above the dialog shell on the bare sand frame, with no scrim ([CDLG-020](../design/components-dialogs.md)).
*Why:* in those places an empty guest would look like lost canvases. The web view keeps storage of its own, so it never has the canvases of the person's browser.

ACCT-002 — The sign-in dialog: title `Sign in`; no body; an email field (placeholder `you@example.com`, focused on open, type email); the action `Send code` (dark, inert at 50% opacity until the field holds an `@`), and before it `Continue with Google` (equal-weight) where Google sign-in is switched on (`VITE_GOOGLE_SIGN_IN`), never in the web view, where Google refuses to sign anyone in. Enter in the field sends when enabled.

ACCT-003 — Send code emails a one-time code, with a link that does the same (ACCT-005), to the typed address (trimmed). Once it is accepted the dialog asks for the code: the body `We sent an email to <address>. Open its link in this browser, or enter its code here.` (in the web view, where no link opens, `We sent an email to <address>. Enter its code, or copy its link and paste it here.`); a code field (`autocomplete="one-time-code"`, numeric keyboard, focused); and `Back` · `Send again` · `Continue` (dark, inert until the field holds 6 to 10 digits, or in the web view a pasted link with its token; spaces are ignored). Enter in the field continues. `Back` returns to the address, still filled in. `Send again` sends another code to the same address, empties the field and adds the line `Sent another code. Only the newest one works.` While the server answers, the field and buttons wait. A right code signs in, and the page moves on by itself (ACCT-037).

ACCT-004 — A failure is a second body line in the destructive ink; the step, and what was typed in it, stay. The server refuses to send (a rate limit, no network): `Couldn't send the code — try again in a minute.` It refuses the address: `Couldn't send a code to that address. Check it for typos.` A code or a pasted link that is wrong, old or used: `That code didn't work. Check the newest email, or send another.` No answer to a code: `Couldn't check the code — try again in a minute.` After a `Send again` that failed, the code sent before still works.

ACCT-005 — The link in the email uses the implicit flow: it signs in whichever browser opens it (a mail app's in-app browser included) and returns to the app's own URL; a guest's browser follows only its own (ACCT-038). `Continue with Google` leaves for Google's consent screen and returns the same way. A new address or Google identity creates the account on first sign-in; there is no separate sign-up. The invitation email's link ([COLLAB-017](collaboration.md)) signs in the same way.
*Why:* a code-exchange flow needs the storage that requested the link, so a link opened in a mail app would fail with no recovery.

ACCT-006 — A page that comes up signed in by a code, a link or Google toasts `Signed in as <email>` once the app has rendered, and a guest that becomes an account toasts `Saved to <email>` (ACCT-035); a reload with a stored session toasts nothing. A link that has expired or was already used changes nothing and says `That link has expired or was already used.`, as a toast, or as the note on the sign-in screen. When canvases were shared with the account since its last load, the shared-with-you toast ([COLLAB-016](collaboration.md)) follows it.

ACCT-007 — The server is the only store of the user's world, a guest's included. The browser keeps, between visits, the auth session token, managed by the authentication library; the pending store of changes the server has not yet confirmed (ACCT-070); and three marks about who uses it: that an account has been signed in here (ACCT-001), a guest's ticket (ACCT-036), and which guest's canvases moved to which account (ACCT-037). The browser never holds a copy of the world: nothing is loaded from browser storage except those pending changes, and each one leaves the browser once the server confirms it.

ACCT-008 — A guest is a real user of the server, without an address: its canvases are stored there and save, load and are guarded exactly as an account's are, but this browser's session is the only way in to them. A guest is made only when the server has said that there is no session; when it can't be reached the page shows the load failure (ACCT-021), so a guest or an account that is merely offline is never replaced by an empty new guest. A guest is never offered `Sign out`, and nothing in the app ends a guest's session except an account taking its place (ACCT-036).
*Why:* a guest that signed out could never come back to its canvases.

ACCT-009 — A guest is told where its canvases are, and offered an account, in two places. At the root of the Canvases page, one quiet line under the heading: with canvases, `These canvases are only in this browser.` and the text button `Save to an account…`; with none, `Already have an account?` and the text button `Sign in`. In the account rows, `Save to an account…` (ACCT-030). Each opens the dialog of ACCT-034. Nothing else reminds or interrupts.

### Loading

ACCT-020 — Boot: follow a sign-in link the page was opened with (ACCT-005, ACCT-038) and read the stored session. No session → a new guest or the sign-in screen (ACCT-001). An account, in a browser that holds a guest's ticket → first move that guest's canvases into it (ACCT-036). Then turn any pending invites for the session's verified email into memberships ([COLLAB-015](collaboration.md)), load the user's workspace layer in one round of requests — every canvas the user owns or is a member of (its name, the user's role, whether it is shared, its question count, and the user's own placement and posture in it), every folder, the preferences record — send this user's pending changes (ACCT-073), then render per [WS-001](workspace.md). While loading, the page is the bare sand frame with nothing on it — no spinner, no copy.

ACCT-021 — If the load fails (network error, server error, malformed data), or the server gives no answer about who is signed in or about a guest's ticket, the page shows the single sentence `Thought Map couldn't reach your canvases. Reload to try again.` centered on the bare frame and nothing else; nothing is written; the cause goes to the browser console. Reloading retries.

ACCT-022 — An account with no canvases and no folders loads as the empty world: the workspace page with the create tile ([WS-002](workspace.md)); nothing is written until the user's first act.

ACCT-023 — A missing preferences record yields factory preferences: `atHome true`, `curCanvasId null`, `homeView 'grid'`, `homeLoc null`, the grid on, the factory working choices and setups ([OM-033](object-model.md), [OM-034](object-model.md)).

ACCT-024 — Missing fields default: a placement without a view opens at the fresh-canvas posture ([OM-038](object-model.md)); missing style fields on a node default as in [CLIP-011](canvas-clipboard.md); an edge missing anchors, routing, bend or style takes the defaults of [CLIP-011](canvas-clipboard.md).

ACCT-025 — A placement whose folder names no folder of the user's is shown at the root. A placement in a folder just made is sent once that folder is saved, since the server refuses one in a folder it doesn't know.

ACCT-026 — Posture — the user's own view of each canvas (pan, zoom, open document, layout, library collapse, per-document states, `lastOpened`) and the preferences (workspace location, last-open canvas, view mode, settings, working choices and setups) — belongs to the user's account, follows them to every device, and is never seen by anyone else, in a shared canvas too. The one exception is day or night ([SYS-007](../design/system.md)), which belongs to the browser, not the account.

ACCT-027 — Entering a canvas loads its content — nodes, arrows, documents, blocks — and starts receiving its live changes (ACCT-018); leaving stops both. Until the content arrives, the canvas region is the bare canvas surface with nothing on it, and the pending changes for that canvas are laid over it before it renders (ACCT-073).

ACCT-028 — If a canvas's content fails to load, the canvas region shows the single sentence `Thought Map couldn't reach this canvas. Reload to try again.` in the failure grammar ([CDLG-031](../design/components-dialogs.md)) and nothing else; the compass still leads back to the Canvases page.

### Saving: item by item, the later save wins

ACCT-010 — Every change saves automatically, item by item: 350ms after the last change to an item, that item's changed field groups (ACCT-012) are written. An item is a node, an arrow, a document, a block, a slide, a canvas's name, a folder, the user's placement and posture of a canvas, or the preferences record. There is no save button anywhere.

ACCT-011 — Per item, at most one write is in flight at a time; a change landing mid-write queues exactly one follow-up carrying the latest state, so an item's writes never land out of order. Different items write concurrently, except that the items of a canvas whose own creation has not been confirmed wait for it: the server would refuse them for good. The writes of one act — a compile, a paste, a Delete everywhere with the documents it empties, a mint that splits an answer, a reorder, a page paste or cut, a selection delete, a Turn into, an undo or redo step — are sent together and land together.

ACCT-012 — An item's fields fall into groups that save, and win, independently: a node's text; its box (position and size); its style; its type; its stacking order; its origin (an import's, NEW-77). An arrow's ends (nodes and anchors); its heads (direction and head end); its look (routing, bend and style). A block's text (its marks included, [OM-044](object-model.md)); its form (kind, list type, depth); its place (owner and position). A slide's title; its nodes; its place in the presentation. A document's name; its place in the library; its frame ([FRAME-010](document-frames.md)). A canvas's name. Two people changing different groups of one item both keep their change: if one moves a question while the other retypes it, it ends up moved and retyped.

ACCT-013 — Creations and deletions are saves too. A deleted item stays deleted: a write to it is refused, except the restore its deleter's own undo makes ([CANVAS-040](canvas.md)). Deleting a canvas (its owner only) deletes it for everyone, and only its owner can bring it back (ACCT-093); leaving a canvas removes only your membership and placement; deleting a folder updates your placements and deletes the folder. Deleting an item that was never saved is a no-op, and deleting one someone else has already deleted is refused silently, never counting toward the discarded-edits toast (ACCT-017).

ACCT-014 — Which save wins: within one field group, the later save wins, but only over versions its device had already received. Every write carries the version of each group it was based on, and the server refuses a group when another writer (another person, or your own other tab or device) has saved it since that version. Online, a device receives every change within about a second (ACCT-018), so a refusal happens only when two writers change the same group in the same moment; offline, it happens to every group someone else changed meanwhile.
*Why:* a device that never saw a newer edit must not overwrite it — the stale-device overwrite that a whole-canvas "latest save wins" allowed.

ACCT-015 — Undo and redo save like any edit; what they may touch is in [CANVAS-040](canvas.md).

ACCT-016 — A refused group: the device takes the server's version, and the user's change to that group is discarded — unless the user is still typing in that very field ([COLLAB-051](collaboration.md)), in which case their text is sent again on top of the new version and stands.

ACCT-017 — Reconnecting after being offline first fetches every change saved meanwhile to the canvas that is open, then sends the queued writes. Refused writes are discarded (ACCT-016), and once all are answered the toast `N offline edits discarded — someone changed those first` (`1 offline edit discarded — someone changed it first`) shows, counting one edit per item; with none discarded there is no toast.

ACCT-018 — Live changes: while inside a canvas the device receives every change saved to it, as it is saved, and applies it under the rules of [COLLAB-050](collaboration.md) to [COLLAB-056](collaboration.md). Anywhere in the app it receives live changes to the names, sharing and memberships of the user's canvases. Question counts on the Canvases page refresh each time the page shows. There is no polling.

ACCT-019 — The server never writes a user's posture or preferences on their behalf, and no one else's act changes them, except that losing access to a canvas removes its placement ([COLLAB-020](collaboration.md)) and a deleted folder's placements move to the root ([WSO-021](workspace-organize.md)). When an account takes in a guest's canvases, its next page opens on Canvases ([WS-001](workspace.md)).

### The save-status word

ACCT-040 — One status word, in the `● SAVED` grammar ([CDLG-030](../design/components-dialogs.md)), lives in three places, one per level: the workspace header row (left of the view toggle), the expanded library sidebar's canvas-name line (right-aligned), and the document's meta line, after the compile date. Never on the collapsed rail. It is not interactive and has no hover. Inside a canvas the user only views, the canvas-level places show `○ VIEW ONLY` instead ([COLLAB-005](collaboration.md)).

| State | Word | Ink |
|---|---|---|
| nothing pending and the last write succeeded (also right after a load) | `● SAVED` | saved green |
| a change is waiting in the debounce window or a write is in flight | `○ SAVING` | muted |
| the browser reports offline, the last write failed and a retry is scheduled, or the live connection to the open canvas is down and reconnecting | `○ OFFLINE` | muted |

ACCT-041 — A failed write (network, server error) schedules a silent retry with backoff 2, 4, 8, 16, 32 then 60 seconds (capped), reset by any success; the retry carries the latest state and its original base versions. Editing continues meanwhile; no failure toast ever shows. The browser's `online` event triggers an immediate reconnect (ACCT-017).

ACCT-042 — On page hide the app moves any change still in the debounce window into the pending store and attempts one final best-effort save. The browser's native leave-page confirmation is armed only while a change exists that the pending store does not hold: a change inside the debounce window, or any pending change while the pending store is unavailable (ACCT-076). Changes the pending store holds survive closing the tab, so leaving with them asks nothing.

ACCT-043 — If a write is refused because the session is invalid (expired, revoked, signed out elsewhere) — or the authentication library reports the session gone without the user signing out — the app stops saving and returns to the sign-in screen. The pending store is kept. A note in the destructive ink under the body says what happened to unsaved work: `Your session expired. Sign in again to save your recent changes.` when the pending store holds changes; `Your session expired — anything not yet saved was lost.` when changes were pending but the pending store was unavailable; `Your session expired.` when nothing was pending. Signing in again loads the account's world and sends the pending changes (ACCT-073). A guest has no way to sign in again, so its page shows the load failure (ACCT-021) instead.

ACCT-044 — Two tabs of the same browser are two writers, like two devices: each receives the other's saves live, and each is guarded against the other (ACCT-014). They share one pending store, where an item's entry is replaced by whichever tab changed it last. They never show each other as a person ([COLLAB-056](collaboration.md)).

ACCT-045 — A write refused because the user's role no longer allows it (made a viewer, removed, the canvas deleted) is discarded silently; the role or access change itself explains it ([COLLAB-019](collaboration.md), [COLLAB-020](collaboration.md)).

### Unsaved changes on this device: the pending store

ACCT-070 — The pending store is the browser's holding area for changes the account has not yet confirmed. It is not a database of the world and the app never renders from it alone. It lives in IndexedDB, one entry per item and field group, keyed by user id, canvas, item id and group, so it holds the latest unconfirmed state of each changed group, together with the version that state was based on (ACCT-014), and never a history.
*Why:* without it, every change made while offline, or pending when the session ended, was lost at the next reload or sign-in.

ACCT-071 — Writing: at the same debounce tick that starts a save (ACCT-010), and before the network write is sent, the changed groups' latest states go into the pending store, replacing any older entry for the same item and group but keeping the base version of the first unconfirmed change, together with the writer id the change was made under (NEW-73). A deletion is stored as a deletion entry. An item the account has never confirmed (created on this device and not yet saved) is stored whole, with every group, and is marked as new, together with its create key: a random one-time key minted with the item (at least 122 random bits, like ids, [OM-035](object-model.md)) and sent unchanged with every send of that create, first send, retries and replays alike.

ACCT-072 — Clearing: when the account confirms or refuses a write, the entry that write carried is removed, unless a newer change has replaced it meanwhile, in which case the newer entry stays for its own save. An empty pending store means `● SAVED` is true on this device.

ACCT-073 — Replay: after a successful load (ACCT-020) every entry belonging to the signed-in user is sent like any queued write, with its base version, after the catch-up of ACCT-017; the entries for a canvas are laid over its content when it loads (ACCT-027), so the user sees their own unconfirmed work at once. The status word reads `○ SAVING` until all are answered. A new-item entry is sent as a create with its stored create key: it inserts the item whole, or, when an earlier send of that create had already landed before its reply was lost, applies only the groups no one has saved since (ACCT-052). A deletion entry deletes the item. An entry is dropped, and the server's state stands, when its item was deleted by someone else, when its canvas is gone or no longer the user's to edit, or when someone else saved its group after its base version (ACCT-014) — the last case counts toward the discarded-edits toast (ACCT-017).

ACCT-074 — The pending store is emptied for a user when that user signs out (ACCT-031, so `Sign out anyway` still loses the changes it warns about), when the account is deleted (ACCT-032), and when a different user is signed in on this browser, which also discards every entry belonging to any other user (ACCT-061), except those of a guest whose canvases moved into that account, which become the account's (ACCT-037). A session that expires or is revoked (ACCT-043) does not empty it.
*Why:* signing out is how a person leaves a shared computer, and no one else's content may wait in that browser for the next user.

ACCT-075 — A failed load (ACCT-021) leaves the pending store untouched; the next successful load replays it.

ACCT-076 — If the pending store is unavailable (storage blocked, private browsing that refuses IndexedDB, quota exceeded), the app saves exactly as without it: changes wait in memory, ACCT-042 arms the leave-page confirmation for every pending change, and a session expiry loses them (ACCT-043). Nothing tells the user that the store is unavailable.

### Account rows

ACCT-030 — Both account surfaces carry the same rows by one shared behavior: the MAP SETTINGS popover ([CANVAS-034](canvas.md)) below its footer note past a hairline, and the workspace header `⋮` menu (tooltip `Account`). An account's rows: the account email (non-interactive, single line, ellipsized) over `Sign out`, then past a hairline `Delete account…` in the destructive ink (specified in ACCT-032, not built yet). A guest's rows: `Save to an account…` (ACCT-009). Then, past a hairline, the rows every user has: `Backups…` (ACCT-091), `Download everything` (ACCT-094) and `Restore from a file…` (ACCT-097). The header `⋮` menu closes any open tile menu and vice versa; both dismiss on outside mousedown or Esc.

ACCT-031 — Sign out, with nothing pending (`● SAVED`), signs out this browser only — other devices stay signed in — empties this user's pending store (ACCT-074), and shows the sign-in screen with the toast `Signed out` over it; the next visit shows it too (ACCT-001). With a save pending or failed, Sign out first opens the dialog `Sign out?` / `Some changes haven't been saved yet. Signing out now loses them.` / `Cancel · Sign out anyway` (dark); confirming signs out as above.

ACCT-032 — `Delete account…` opens the dialog `Delete your account?`. Let N be the canvases the user owns, S how many of those are shared, and M the canvases others share with the user. The body: `Your N canvases, their maps, and their documents are destroyed, and your account is removed.` (`Your 1 canvas, its map, and its documents are destroyed, …` at one; `You have no canvases. Your account is removed.` at zero); then, when S > 0, ` S of them are shared — they are destroyed for everyone in them.` (` It is shared — it is destroyed for everyone in it.` when N = 1; ` 1 of them is shared — it is destroyed for everyone in it.` when S = 1 < N); then, when M > 0, ` You leave the M canvases others share with you.` (` You leave the 1 canvas another person shares with you.`); then ` There is no undo.` Actions `Cancel · Delete account` (dark). Confirm asks the server to delete every canvas the user owns, every membership, folder, placement and preference of the user, and the account itself; signs this browser out; shows the sign-in screen and the toast `Account deleted`. Other people lose those canvases live ([COLLAB-020](collaboration.md)) and see the user leave the canvases they share. If the server refuses (network, error) the dialog stays with the note `Couldn't delete your account — try again in a moment.` in the destructive ink.

ACCT-033 — The account email shown in the rows is the session's email; a Google identity shows its Google email. A guest has none.

### From guest to account

ACCT-034 — A guest's dialog asks for an address and then for the code sent to it, with the fields, steps, notes and buttons of ACCT-002 to ACCT-004, and `Cancel` beside `Send code` on the address step. Opened by `Save to an account…`, its title is `Save to an account` and its body `Your canvases are only in this browser. Add your email to open them anywhere and keep them safe. If that address already has an account, they join it.` Opened by `Sign in`, its title is `Sign in` and its body `We'll email you a code. If the address is new, it gets an account.` The two do the same thing: the server says whether the address is new. `Send code` first saves everything this tab has not saved yet; when it can't, no code is sent, and the note is `Some changes haven't been saved yet. Check your connection, then try again.`

ACCT-035 — A new address: the guest's own user gets it once the code is right and is an account from then on. The user id stays, so every canvas, folder, placement, preference and pending change stays where it is and nothing reloads: the dialog closes, the rows become an account's, the quiet line goes, and the toast is `Saved to <email>`.

ACCT-036 — An address that already has an account: the guest's canvases move into it. Before the code is sent the guest takes a **ticket** from the server, a secret that only this browser holds, and the browser stores it. A right code replaces the guest's session with the account's; the next page hands in the ticket before it loads anything, and forgets it only once the server has answered. The server then gives the account every canvas the guest owns with its items unchanged, their backups, its placements, and its folders; the account keeps its own folders and preferences, and takes the guest's preferences only when it has none. Then the guest's user is removed. All of that lands together or not at all, a ticket handed in twice moves nothing the second time, a ticket never expires, and it moves nothing when its guest has become an account of its own (ACCT-035).
*Why:* once the account's session is in the browser, the ticket is the only way back to the guest's canvases. So a claim that failed, lost its answer or was cut off by closing the browser is made again at the next visit, however much later. The guest is removed so that a save sent as the guest that arrives late is refused, where it could have made a canvas that nobody can open; the tab that sent it still holds the change (ACCT-037).

ACCT-037 — One rule covers a code, a link and a sign-in in another tab, and every open tab follows it. When the browser's session turns the page's guest into an account, the page updates in place (ACCT-035). When the session becomes another user's, the page puts what it has not saved into the pending store and reloads as that user. After a guest's canvases have moved, its entries in the pending store become the account's at every load in that browser, before other users' entries are discarded (ACCT-061): where the account already has an entry for the same item and group, one from the same tab gives way to the newer and any other stands, and the guest's preferences entry is dropped. An answer to a load or a save counts only while the browser's session is still the page's own user; otherwise the change stays pending.
*Why:* every request carries the session the browser holds at that moment. A tab that has not yet noticed the change would otherwise take "not yours" for an answer and drop the change, or read an empty world and discard what was waiting for it.

ACCT-038 — A link for someone else, opened in a guest's browser, is not followed: the guest stays signed in and the dialog of ACCT-034 opens, titled `Sign in`, with the link's address filled in and the body `You opened a sign-in link for <address>. Send a code from here instead, so the canvases in this browser come along.` The links a guest's browser does follow are the one that gives this guest its address (ACCT-035) and one for the address it last asked a code for (ACCT-036).
*Why:* following it would end the guest's session with no ticket for its canvases. And anyone can send a person a link to an account of the sender's.

### Backups, downloads and restoring

ACCT-090 — Backups are automatic. Every hour the server backs up each canvas that changed since its last backup, its name included; deleting a canvas backs it up first. A backup is the whole canvas as it stood: its name and every item not deleted. A canvas with nothing in it is not backed up, so emptying one never pushes out its last full backup. What is kept: every backup of the last day, then the last one of each day (UTC) for 30 days; a canvas that still exists also keeps its newest, however old. A backup belongs to the canvas's owner, who alone can see or restore it; nobody can change one. Deleting the account deletes its backups.

ACCT-091 — `Backups…` opens the backups dialog ([CDLG-036](../design/components-dialogs.md)) over either page: `Backups`, then the canvases that have backups, each with the time of its newest, newest first. Deleted canvases stand first, under `Recently deleted`, and the others under `Canvases`; with no deleted ones there is no heading. A canvas that still exists shows its name of today, a deleted one the name it was deleted under. The list is read anew each time the dialog opens, after this tab's changes are saved, so a canvas deleted a moment ago is in it. While it loads the list is empty; with nothing to show it says `No backups yet.`; when it can't be read, `Thought Map couldn't reach your backups. Close this and try again.`

ACCT-092 — A press on a canvas shows its versions, newest first, and `Earlier versions…` in its menu ([WS-024](workspace.md)) opens the dialog there: `Earlier versions of "<name>"`, then a row per backup with its time and question count (`Today, 3:07 PM · 42 questions`; `Yesterday, …`; else `Dec 20, 3:07 PM`, with the year when it isn't this one), in the user's locale and time zone, and `Restore`. `All backups` leads back to the list. A canvas with none says `No backups of this canvas yet.` Esc, a press outside or `Close` closes the dialog, and while it is open no key reaches the page or the map behind it.

ACCT-093 — Restoring never overwrites. A deleted canvas comes back as itself, with the same items, and the toast says `"<name>" is back`; the people it was shared with don't come back with it. While the canvas still exists, the backup comes back beside it as a new canvas named `<name> (Dec 22, 3:07 PM)` after the backup's time, with the toast `Restored as "<name> (Dec 22, 3:07 PM)"`. Either way it is filed first at the root of the Canvases page, can be opened at once in the same tab, and the dialog closes. While a restore runs every `Restore` is disabled. A failure keeps the dialog open with the note `Couldn't restore it — try again in a moment.` in the destructive ink, or toasts it when the dialog was closed meanwhile. When the canvas came back but this tab couldn't load it, the toast ends in ` — reload to see it`.

ACCT-094 — Three downloads, all made on the device. `Download as Markdown` in a canvas's menu is for reading: `# <name>`; each document in library order as `## <name>`, with its free blocks in place and its sections in order, the question as `###` and its answer under it; then, when there are any, `## Questions not in a document`, in the map's reading order ([DOC-011](documents.md)). Bold, highlight (`<mark>`), lists with their depths and line breaks are kept, and text that Markdown would read as markup is escaped. Shapes, arrows and slides have no reading order and are not in it. `Download backup` there, and `Download everything` in the account rows, make the backup file of ACCT-096, of that canvas or of every canvas on the user's page, those shared with them included, with their folders. The files are named `<canvas> 2026-12-22.md`, `<canvas> 2026-12-22.thought-map.json` and `Thought Map 2026-12-22.thought-map.json`, by the user's own date and the file-name rule of [PRES-062](presentation.md).

ACCT-095 — A download is whole or it is nothing. It first sends this tab's unsaved changes, then reads the canvases from the account as they are now, one that another device just made included. If a change can't be saved, a canvas is gone, or a read fails, no file is made and the toast says `Couldn't download — check your connection and try again.`

ACCT-096 — The backup file is JSON: `{"app": "thought-map", "format": 1, "exportedAt", "folders": [{"id", "name"}], "canvases": [{"name", "folderId", "items"}]}`, each item `{"id", "kind", "groups", "data"}` with the field groups it had saved (ACCT-012), the same shape as in a backup. It holds content only: no posture, no members, no versions.

ACCT-097 — `Restore from a file…` picks a backup file and adds each canvas in it as a new canvas of the user's own, first at the root in the file's order, or in the user's folder of the same name as its folder in the file, made when there is none. Nothing that exists is changed, and no canvas is opened. Toast `Restored N canvases` / `Restored 1 canvas`. The whole file is checked first, by the rules a canvas must pass to open (ACCT-028), and a bad one restores nothing and says why: `That file isn't a Thought Map backup.`, `That backup was made by a newer version of Thought Map.` or `That backup is damaged, so nothing was restored.` A canvas that then fails doesn't stop the others: `Restored M of N canvases`, or, when none came back, `Couldn't restore — check your connection and try again.` When this tab can't load what came back, the toast ends in ` — reload to see it` / ` — reload to see them`. A file the browser can't read toasts `Couldn't read that file.`

### Storage schema — PROPOSAL

The following is a proposal for the owner to approve or change; the behaviors above do not depend on its exact shape, only on: canvases with one owner and role-bearing members, per-member placement and posture, items saved per field group with versions, two structural uniqueness rules enforced by the server, and live delivery of saved changes to members.

ACCT-050 — Eight tables. Canvas content is one row per item; every item row is reached only through membership of its canvas.

```sql
create sequence item_version;              -- one global, ever-rising version counter

create table canvases (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null default 'Untitled canvas',
  name_ver    bigint not null default nextval('item_version'),
  name_writer text,                         -- writer id (one per tab) of the last name save
  created_at  timestamptz not null default now()
);
create table members (                      -- the owner has a row too, role 'owner'
  canvas_id   uuid not null references canvases(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('owner','editor','viewer')),
  ink         smallint not null check (ink between 0 and 5),   -- COLLAB-040
  folder_id   text,                         -- this member's placement (OM-027)
  ord         integer not null default 0,
  last_opened bigint not null default 0,
  view        jsonb not null default '{}',  -- this member's posture
  joined_at   timestamptz not null default now(),
  primary key (canvas_id, user_id),
  foreign key (user_id, folder_id) references folders(user_id, id) on delete set null (folder_id)
);
create table invites (
  canvas_id  uuid not null references canvases(id) on delete cascade,
  email      text not null,                 -- lower-cased
  role       text not null check (role in ('editor','viewer')),
  invited_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (canvas_id, email)
);
create table items (
  canvas_id  uuid not null references canvases(id) on delete cascade,
  id         text not null,
  kind       text not null check (kind in ('node','edge','doc','block','slide')),
  data       jsonb not null,                -- the item's fields (OM-001, OM-011, OM-017, OM-018, OM-041, OM-043)
  vers       jsonb not null,                -- {group: version} per field group (ACCT-012)
  writers    jsonb not null,                -- {group: writer id}
  ver        bigint not null,               -- greatest of vers; the catch-up cursor (ACCT-017)
  create_key text not null,                -- one-time key minted with the item (ACCT-071); tells a re-sent create from a reused id (ACCT-052)
  create_ver bigint not null,              -- the version stamped when the row was inserted
  deleted    boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  primary key (canvas_id, id)
);
create unique index one_section_per_question on items
  (canvas_id, (data->>'nodeId'))
  where kind = 'block' and data->>'kind' = 'h1' and not deleted;     -- OM-021: one document per question, across people
create unique index one_arrow_per_pair on items (canvas_id, (data->>'pairKey'))
  where kind = 'edge' and not deleted;                                -- OM-016 across people
create index items_catch_up on items (canvas_id, ver);
create table folders (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  name       text not null default 'Untitled folder',
  ord        integer not null default 0,
  created_at bigint not null,               -- client clock, ms
  primary key (user_id, id)
);
create table preferences (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'    -- the preferences object of OM-032
);
create table canvas_backups (               -- ACCT-090; its main use is after the canvas is gone, so no foreign key to it
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users(id) on delete cascade,
  canvas_id      uuid not null,
  name           text not null,
  taken_at       timestamptz not null default now(),
  ver            bigint not null,           -- the canvas's newest version then; the hourly run compares it
  question_count integer not null,
  items          jsonb not null             -- [{id, kind, groups, data}], as in the backup file (ACCT-096)
);
```

(`folders` must be created before `members`; it is listed last only to keep the shared tables together.) An arrow's `pairKey` is its two `{node, anchor}` ends written in sorted order, so both orientations of one pair collide.

ACCT-051 — Row-level security is the whole privacy boundary, on every table: a canvas, its members list and its items are readable by its members only; items are writable by the owner and editors only; a member row's placement and posture columns (`folder_id`, `ord`, `last_opened`, `view`) are writable by that member only, by column grant; roles, invites and membership changes go only through the functions of ACCT-053; folders and preferences stay owner-only (`user_id = auth.uid()`); a backup is readable by its owner only and writable by no client. Revoke every privilege from the anonymous role. The publishable client key is safe to ship; no secret key appears in the client.

ACCT-052 — Item writes go through one function, `save_items(canvas_id, writer_id, writes)`, running with the caller's rights so RLS applies, in one transaction per call (one act, ACCT-011). Per write and per field group it compares the stored version with the write's base version and refuses the group when the stored one is newer and its writer differs (ACCT-014); it refuses every group of a deleted item except an explicit restore by the writer who deleted it; it treats a create — a new-item write carrying the item whole and its create key (ACCT-071) — as a write based on no version: with no row of that id in the canvas it inserts the row and stamps `create_ver`; with a row whose `create_key` matches, the write is a re-send of a create that already landed (a retry or a replay, ACCT-041, ACCT-073), and each group applies only while no one has saved it since the insert (its version still equals `create_ver`), otherwise that group is refused as in ACCT-014; with a row whose `create_key` differs, the whole write is refused with the reason `id taken` and the stored row is untouched, whoever sent it, that row's own creator included; it stamps each accepted group with `nextval('item_version')` and the writer id; and it returns, per write, the accepted versions and, for refused groups, the current row. A uniqueness violation (ACCT-050) refuses that write alone with its reason. On `id taken` the device takes the stored row like any refused group (ACCT-016): the reused id shows the original item again, the refused item is gone, and the refusal never counts toward the discarded-edits toast (ACCT-017). Ids are never reused ([OM-035](object-model.md)), so `id taken` only ever means a client bug, and it fails without harming the original. Canvas-name writes use the same comparison on `name_ver`. Placement, posture, folders and preferences are plain upserts.
*Why:* the version guard alone lets a writer overwrite a row whose groups it saved last; a create that wrongly reused an existing id would then replace the original item, and answers have no undo or history to recover it from.

ACCT-053 — Five server functions run with elevated rights, each checking the caller first: `invite(canvas_id, email, role)` (owner only; makes an existing account a member at once with the first free ink, otherwise records the invite; then sends the invitation email of [COLLAB-017](collaboration.md) — this one runs where it can send mail, e.g. an edge function); `set_role(canvas_id, user_id, role)` and `remove_member(canvas_id, user_id_or_email)` (owner only); `claim_invites()` (turns the caller's pending invites, matched by their verified email, into memberships); `delete_account()` (deletes the canvases the caller owns, which cascades to their items, members and invites, then the caller's `auth.users` row, which cascades to their memberships, folders and preferences). Leaving is a plain delete of the caller's own non-owner member row. Backups add two: `restore_backup(backup_id, copy_name)` (the backup's owner only; ACCT-093), and `import_canvas(name, items)`, which makes one canvas of a file and needs no elevated rights (ACCT-097). The hourly run is a scheduled job in the database, and a trigger backs up a canvas before it is deleted; clients can call neither.

ACCT-057 — Two more functions run with elevated rights, for guests (ACCT-036). `offer_guest_canvases()` gives the calling guest a new ticket: it returns the secret and stores only the secret's hash, so a guest may hold several and the newest does not cancel the others. `claim_guest_canvases(secret)`, called by an account, locks the ticket's guest so that a save under way finishes first, moves everything ACCT-036 lists, sets the account's `atHome`, deletes the guest's `auth.users` row, and returns how many canvases moved: 0 for a ticket that is unknown, used, or of a guest that has become an account. A guest can't claim, an account can't offer, and no client can read the tickets.

ACCT-054 — The server never interprets text, styles, positions or posture; compile, membership, deletion and conversion are the client's. It enforces exactly two structural rules — one section per question per canvas ([FRAME-001](document-frames.md)), one arrow per anchor pair — plus the version guard — under which a create is a write based on no version, and a create that reuses an id is refused by its create key (ACCT-052) — and the roles.

ACCT-055 — Live delivery: the `items`, `canvases`, `members` and `invites` tables are in the realtime publication, so each member receives saved rows their RLS lets them read (ACCT-018); deletions of items are updates of `deleted`, so they arrive like any change. Pointers, selections, document carets and live gestures ([COLLAB-041](collaboration.md) to [COLLAB-045](collaboration.md)) travel on one private broadcast-and-presence channel per canvas, authorized by membership, and are never stored.

ACCT-056 — Alternatives considered. One row per canvas holding all its content (the earlier proposal): two people editing different answers overwrite each other, so collaboration is impossible. One table per item kind: the same guard four times and four live subscriptions per canvas, for no behavioral gain. A character-level merge (a CRDT per text field): no lost keystrokes even inside one block, but a merge library on the client and opaque merge state on the server; the owner chose per-block saves instead.

## Edge cases

ACCT-060 — A sign-in link opened in a different browser signs that browser in; the browser that requested it stays on the code step. When the link gave a guest its address, both browsers now hold that account: the first one says so when the used code is typed there, or by itself once its session is next refreshed.

ACCT-061 — Signing in with a different account than before loads that account's world; nothing from the previous user remains in memory or in the pending store (ACCT-074), except a guest's changes that moved into the account (ACCT-037).

ACCT-062 — Deleting a canvas while offline deletes it locally at once; the deletion goes into the pending store and is sent like any save; if someone else changed the canvas meanwhile, the deletion still stands (a deletion is not a field group).

ACCT-064 — Reloading or closing the tab while offline keeps the changes in the pending store, but the reload itself shows the load failure (ACCT-021) until the network returns; the app does not open offline. The next successful load replays them (ACCT-073).

ACCT-063 — A load that returns an item whose `data` is not an object is a malformed load (ACCT-021, or ACCT-028 for one canvas).

ACCT-065 — A write that arrives after the user's access to its canvas ended is refused and discarded (ACCT-045), from the pending store too.

ACCT-066 — The version counter is global, so versions only order saves; nothing reads a meaning into the gap between two numbers.

## Out of scope

Character-level merging of concurrent typing in one block, opening or working in the app without a network after a reload, any browser copy of the world beyond the pending store (ACCT-070), telemetry (none, anywhere), restoring one item or document out of a backup, backing up on demand, reading a Markdown file back in, billing, public or link sharing.
