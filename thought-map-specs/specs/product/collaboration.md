# Collaboration

## Purpose

How several people work in one canvas at the same time: who may do what (owner, editor, viewer), how a canvas is shared, joined and left, how other people's saved changes arrive while you work and what they never disturb, and how you see who is there — their initials, their pointers on the map, what they have selected, and the block they are writing in. How a change is saved, and which of two saves wins, is in [account-and-data.md](account-and-data.md) ([ACCT-010](account-and-data.md) to [ACCT-019](account-and-data.md)). The look of every mark here is in [components-collab.md](../design/components-collab.md). IDs: `COLLAB-`.

## Worked example

Mei opens "Human memory" and presses `Share` at the top right of the map. In the dialog she types jun@example.com, leaves the role on Editor and presses `Invite`; Jun's row appears under hers reading `INVITED · EDITOR`. Jun signs in that afternoon: a toast says `"Human memory" shared with you`, and the canvas sits first on his Canvases page with the meta `13 QUESTIONS · SHARED`. When he enters it, a plum square `JU` appears beside Mei's `Share` button and a plum pointer labelled "jun" glides across her map. Jun selects a question — it gains a thin plum outline on Mei's screen — and drags it; she watches it move. Both open "Retrieval notes". Mei writes under section 02 while Jun writes under 03; a plum bar sits in the gutter beside the paragraph Jun is in, and each sees the other's sentences arrive about a third of a second after they are typed. Mei had moved a shape earlier; she clicks the empty map beside the page, presses ⌘Z, and only her own move reverts — Jun's question stays where he dragged it.

## Behaviors

### Roles

COLLAB-001 — Every canvas has exactly one owner — the person who created it — and any number of members, each an editor or a viewer. A canvas is **shared** while it has at least one member or pending invite besides its owner, and **private** otherwise.

COLLAB-002 — The owner and editors may do everything the product allows inside the canvas: edit the map, compile, write, rename and delete documents, delete and convert questions, reorder the library ([DOC-075](documents.md)), add, retitle, reorder and delete slides ([presentation.md](presentation.md)), and rename the canvas. Only the owner may invite, change roles, remove members, and delete the canvas ([DEL-040](deletion.md)).

COLLAB-003 — A viewer sees everything live and changes nothing shared. Their map is the read-only map of [SPLIT-028](split-view.md) in every layout — a press anywhere on it pans, and nothing on it adds to a document — and the `VIEWING MAP` pill shows wherever their map renders. The dock and the floating toolbar never render. Document fields are not editable: the title, headers and blocks render as text, with no hover controls ([EDIT-001](documents-editing.md)), no library `⋮`, no rename, no whitespace click ([DOC-068](documents.md)), no library reordering. Every mutating shortcut is inert ([KEY-003](keyboard.md)).

COLLAB-004 — A viewer may still pan, zoom, open and close documents (browse), switch layouts, collapse the library, scroll, open the presentation view, present it and download its slides ([PRES-033](presentation.md)), and leave. Their posture saves like anyone's ([ACCT-026](account-and-data.md)).

COLLAB-005 — Inside a canvas they view, a viewer sees `○ VIEW ONLY` in place of the save-status word in the sidebar's canvas-name line and the document title row ([ACCT-040](account-and-data.md)); the workspace header keeps the save word.

### Sharing

COLLAB-010 — The Share dialog opens from the `Share` button of the presence strip (COLLAB-030) for everyone, and from the owner's tile or row `⋮ → Share…` on the Canvases page ([WS-024](workspace.md)). It uses the modal shell ([DEL-001](deletion.md)) with the title `Share "<name>"` (the canvas name through the 52-character truncation; `Untitled canvas` when empty).

COLLAB-011 — The owner's dialog: the body `People you invite see this canvas on their Canvases page and work in it with you, live.`; the invite row — an email field (placeholder `name@example.com`, focused on open), the two-segment role toggle `Editor` · `Viewer` (Editor selected on open) and the dark `Invite` (inert at 50% until the field holds an `@`; Enter in the field invites when enabled); then the people list; then the action `Done` (equal-weight).

COLLAB-012 — The people list, top to bottom: the owner (`You` when it is you), then members in the order they joined, then pending invites in the order sent. A row shows the person's initials square in their collaborator color (COLLAB-040; a pending invite's square is outlined, with no color), their name over their email (a pending invite shows its address alone), and at the right their role: `OWNER` as fixed text for the owner; for the owner's view of anyone else a role button `EDITOR ▾` / `VIEWER ▾` (pending invites `INVITED · EDITOR ▾` / `INVITED · VIEWER ▾`) opening a menu `Editor` · `Viewer` · a hairline · `Remove` in the destructive ink; a pending invite's menu carries `Resend invite` between the hairline and `Remove`.

COLLAB-013 — `Invite` sends the trimmed, lower-cased address with the chosen role. On success the field clears, the toggle keeps its choice, and the row appears in the list — as a member when the address already belongs to an account (COLLAB-015), otherwise as a pending invite — and the server emails the invitation (COLLAB-017). An address that is already the owner's, a member's or pending shows the note `<address> already has access.` under the body in the destructive ink and sends nothing; a refusal (network, server) shows `Couldn't send the invite — try again in a moment.`. Inviting is never confirmed and never undoable.

COLLAB-014 — Picking a role applies at once and reaches the member live (COLLAB-019). `Remove` takes a member's access away at once, unconfirmed — nothing is destroyed, and they can be invited again; on a pending invite it withdraws the invite. `Resend invite`, on a pending invite only, sends the invitation email (COLLAB-017) again at once, unconfirmed, and changes nothing else; a refusal shows COLLAB-013's `Couldn't send the invite` note. Picking the current role is a no-op.

COLLAB-015 — Joining needs no acceptance step. An invite to an address that already has an account makes that account a member at once; any other invite waits, and becomes a membership the first time an account with that verified email signs in, by code, link or Google.

COLLAB-016 — A canvas you join lands in the root's first slot of your Canvases page ([WSO-017](workspace-organize.md)) — live if you are signed in, otherwise at your next load — with the toast `"<name>" shared with you`, or `N canvases shared with you` when several arrive in one load. Where you file it (folder, order) and how you look at it (posture) are yours alone ([OM-027](object-model.md)); filing it changes nothing for anyone else.

COLLAB-017 — The invitation email, sent by the server, has the subject `<inviter name> shared "<canvas name>" with you` and the body `<inviter name> invited you to edit "<canvas name>" in Thought Map.` (`to view` for a viewer) above one link, `Open Thought Map`, which signs the invitee in like the sign-in link ([ACCT-005](account-and-data.md)). The one way to send it again is `Resend invite` on the pending row's menu (COLLAB-014); the invite row refuses a pending address (COLLAB-013).

COLLAB-018 — A member's dialog (editor or viewer): the body `<owner name> shares this canvas with you. You can edit it.` / `… You can view it.`; the same people list with every role as fixed text and no invite row; the actions `Leave canvas…` (equal-weight) · `Done`. `Leave canvas…` closes this dialog and opens the leave dialog ([DEL-046](deletion.md)).

COLLAB-019 — A role change reaches the member live. Made a viewer, an editor's gesture or in-place edit in progress ends and is discarded — including unsaved text in a focused field — their selection clears, the dock, toolbar and editing affordances go (COLLAB-003), and the toast `You can now only view "<name>"` shows. Made an editor, a viewer's canvas becomes editable under the ordinary layout rules ([SPLIT-001](split-view.md)) with the toast `You can now edit "<name>"`.

COLLAB-020 — Losing access — removed by the owner, or the canvas deleted by its owner — takes the canvas off your Canvases page live. If you are inside it, the app returns you to the Canvases page at the root and toasts `You no longer have access to "<name>"` or `"<name>" was deleted by its owner`; any unsent edits to it are discarded and nothing about it is kept.

### Presence

COLLAB-030 — The presence strip sits at the top right of the shell's main region in every layout ([CCOL-001](../design/components-collab.md)): one initials square for each other person currently inside this canvas — one per person however many tabs or devices they use, the most recent arrival leftmost, at most four followed by a `+N` square — then the night switch ([SYS-007](../design/system.md)) and the `Share` button. Your own initials never appear. With nobody else inside, the strip is the night switch and the `Share` button alone.

COLLAB-031 — A person is "inside" a canvas while it is open in a visible tab of theirs. They leave the strip — and their pointer, outlines and bars leave with them — when they leave the canvas or close the tab (within a few seconds), when their tab has been hidden for 60s, or when their connection drops (within 30s).

COLLAB-032 — An initials square's tooltip is `<name> — editing` or `<name> — viewing` (by role), followed by ` · in "<document name>"` while they have a document open, and ` · click to go there` while their pointer is on their map. Clicking it, when your map is visible and their pointer is on their map, pans your map — never zooms it — so their pointer's canvas point sits at your viewport's center; otherwise the click does nothing. The `+N` square's tooltip lists the hidden names separated by `, `; clicking it does nothing.

COLLAB-033 — A person's name is the full name their Google identity provides, else the part of their email before the `@`. Their initials are the first letters of the first two words of the name, else its first two letters, uppercased.

### Collaborator colors and marks

COLLAB-040 — Every person in a canvas holds one of the six collaborator inks ([GRAM-033](../design/grammar.md)), assigned when they join: the first ink, in token order, that no other current member holds; the owner holds the first. Everyone sees the same person in the same ink within one canvas; the same person may hold a different ink in another canvas. With more than six people the inks repeat in order. Your own marks never use your ink — your selection stays the selection outline.

COLLAB-041 — Pointers: while another person's pointer is over their map of this canvas, your map draws it at the same canvas point — a screen-fixed arrow in their ink with their name in a tag beside it ([CCOL-010](../design/components-collab.md)). Positions arrive at most 20 times a second and each is eased in over 80ms ([MOTION-017](../design/motion-and-copy.md)). The pointer disappears when theirs leaves their map, when their map is hidden (full-document layout), when they leave (COLLAB-031), or after 60s without movement. Pointers render on the read-only map too, never on the document page, and never take a pointer event.

COLLAB-042 — Remote selection: nodes another person has selected wear a 2px outline in their ink, screen-fixed, 3px outside the node — outside your own selection outline and the member highlight, which keep their places ([CCOL-011](../design/components-collab.md)). Arrows they have selected show their halo in their ink at 30% alpha. When several people select one node, the most recent selection's ink shows. A remote selection is a highlight: it selects nothing for you, blocks nothing, and never dismisses your member highlight.

COLLAB-043 — While another person edits a node's text in place, the node also wears their name tag above its top-left corner, and its text updates as each of their saves lands ([ACCT-010](account-and-data.md)).

COLLAB-044 — Live gestures: while another person moves or resizes nodes, or moves or resizes a document's frame with its contents ([FRAME-051](document-frames.md)), those nodes and frames move and resize on your map as they do, streamed like pointers (COLLAB-041), and settle where they release. Nothing else of their gestures is shown — no marquee, arrow preview, guide, snap mark, drop outline or chip.

COLLAB-045 — Document presence: on a document page, the block another person's caret is in — a header, a paragraph or a list item; while they hold a selection, the row its moving end is in — shows a 2px bar in their ink at the left edge of its gutter for as long as their caret stays there ([CCOL-013](../design/components-collab.md)); hovering the row still shows your hover controls beside it. In the expanded library, a document's row carries the initials squares of the other people who have it open, at the right of its meta line; the collapsed rail shows none.

### Remote changes

COLLAB-050 — Changes other people save appear without a reload, normally within a second of being saved: nodes, arrows, documents, sections, answers, blocks, slides, the canvas name, roles and the people list. A remote change lands as a same-frame cut ([MOTION-016](../design/motion-and-copy.md)); only live gestures (COLLAB-044) and pointers move smoothly.

COLLAB-051 — A remote change never interrupts what you are doing:
- A gesture in progress — move, resize, marquee, arrow drag or re-anchor, section-chip drag, workspace drag — continues against the items as you found them. A change to an item you are moving or resizing is held until you release; your release then saves after it and stands ([ACCT-014](account-and-data.md)).
- The text field you are typing in — node editor, header, body block, document title, a rename input — keeps your text. A remote change to that same text is held until the field loses focus: if you typed after it arrived, your save came later and stands; if you did not, the held text shows when the field loses focus.
- Open menus, popovers, the toolbar and dialogs stay open. A dialog's counts and rows are fixed when it opens; its confirm acts on what exists at the moment of confirming.
- Your scroll position on a document holds: blocks added or removed above the viewport leave the block at its top where it was.
- Your selection — on the map, or a text or block selection on the page — keeps everything that still exists.

COLLAB-052 — Remote changes never enter your undo stacks — the canvas's or any page's — and never clear them; your undo reverts only your own steps and skips anything someone else has changed since ([CANVAS-040](canvas.md), [EDIT-082](documents-editing.md)).

COLLAB-053 — When something you are using is deleted by someone else: a node you are moving, resizing or editing, or a block you are typing in, disappears; your gesture or edit ends and is discarded; and the toast `<name> deleted what you were editing` shows. Deleted items leave your selection silently. A popover or menu whose subject is gone closes. An open document deleted by someone else closes as in [DEL-051](deletion.md), with the toast `<name> deleted "<document name>"` instead of `Document deleted`.

COLLAB-054 — The structural rules hold across people. Two people adding the same question to the same document at once produce one section, and the second add becomes a jump to it ([DOC-021](documents.md)); two people drawing the same arrow at once produce one arrow ([OM-016](object-model.md)). The second person sees their own attempt resolve that way within a second, with no toast beyond the one the jump or refusal already has.

COLLAB-055 — The member highlight follows remote membership changes live ([SPLIT-031](split-view.md)): a section another person adds or removes gains or drops its outline on the frame the change lands.

COLLAB-056 — Your own other tabs and devices are collaborators like anyone else for saving and receiving changes, but never appear in your presence strip, never draw a pointer, outline, tag or bar on your screen, and never cause a toast about your own acts.

## Edge cases

COLLAB-060 — The owner cannot leave a canvas; the owner's menus carry `Delete…` where members' carry `Leave…`. Transferring ownership is out of scope.

COLLAB-061 — An invite whose address later signs in with a different identity provider still joins, as long as the provider reports the same verified email.

COLLAB-062 — Two people renaming the canvas, or the same document, at once: the later save wins ([ACCT-014](account-and-data.md)); tiles and rows show the winner live.

COLLAB-063 — Two people typing in the same block at the same moment: one block, one text — the later save stands and the earlier typist sees it when their field loses focus (COLLAB-051). Concurrent typing in different blocks never loses a character.

COLLAB-064 — An editor's end-of-question, document and canvas-content deletions destroy for everyone, with the same dialogs as in a private canvas ([deletion.md](deletion.md)); the dialogs do not name the other people affected.

COLLAB-065 — A pointer whose person pans their own map far away simply leaves your viewport; nothing points to off-screen people except their initials square.

COLLAB-066 — Esc with the Share dialog's role menu open closes the menu only; the next Esc closes the dialog ([KEY-002](keyboard.md)).

## Out of scope

Ownership transfer; public or link sharing and publishing; comments, mentions and notifications other than the invitation email; per-document or per-node permissions; activity history and version history; character-level merging of two people typing in the same block; presence on the Canvases page; following another person's view continuously.
