# How explorer: the contract the specification sets for the client object model and store layer

Explorer on sonnet xhigh, read-only. Flow letters: (a) saving one field group, (b) loading a canvas, (c) applying a remote change without touching undo, (d) replaying the pending store after a load. "u" marks a rule that also touches the undo stacks. "-" means the rule is structural or derived and needs no store behaviour of its own.

Paths are relative to the worktree root. Spec files are under `thought-map-specs/specs/`.

## Components Found

### Domain objects, with exact field lists

| Object | Exact fields | Rules |
|---|---|---|
| Node | `{id, type:'question'\|'shape', text, x, y, w, h, style}`. `style = {shape, fill, textColor, borderColor, borderStyle, textSize, bold, align, opacity}`. `x,y` is the top-left corner and `w,h` the size, in canvas units. Stacking order is an extra position key (OM-041) that OM-001's literal list omits. | OM-001 to OM-009 |
| Edge | `{id, a, b, aAnchor, bAnchor, direction:'none'\|'single'\|'both', headEnd:'a'\|'b', routing:'straight'\|'curved'\|'elbow', bend:{u,v}\|null, style:{color, thickness, dash:'solid'\|'dashed'\|'dotted'}}`. Defaults: curved, bend null, single, headEnd 'b', style `{#9A7B4F, 2, solid}`. Thickness is one of 1, 1.5, 2, 3, 4.5. | OM-011 to OM-016 |
| Document | `{id, name, createdAt (unix ms), frame:{x,y,w,h}, blocks: Block[]}`. `blocks` is the sorted view of block items whose owner is this document. | OM-017, OM-023 |
| Block | `{id, kind:'h1', nodeId}`, `{id, kind:'p', text, marks}` or `{id, kind:'li', list:'ul'\|'ol', depth:0..3, text, marks}`. `marks` is `[{start,end,kind:'bold'\|'highlight'}]`: half-open, sorted by start, no overlap within one kind, and absent or empty means plain text. | OM-018, OM-019, OM-044 |
| Answers | `answers: {[nodeId]: Block[]}`, `p`/`li` only. An absent key and an empty array both mean unanswered. | OM-022, OM-025 |
| Canvas | Shared part `{id, name, ownerId, content:{nodes, edges, docs, answers, slides}}`. Placement per person `{role, ink, folderId\|null, ord, lastOpened, view}`. `view = {pan:{x,y}, zoom, openDocId, layout:'doc'\|'split'\|'map', libCollapsed, docLibCollapsed, fitPending, docStates:{[docId]:{layout?, outlineCollapsed?, scroll?, fullWidth?}}}`. | OM-027, OM-038, OM-042 |
| Fresh-canvas posture | pan {60,60}, zoom 0.8, openDocId null, layout 'split', libCollapsed false, docLibCollapsed false, fitPending false, docStates {}. | OM-038, ACCT-024 |
| Folder | `{id, name, createdAt, ord}`. One level deep. A canvas is in exactly one folder or at the root. | OM-029, OM-030, OM-031 |
| World | `{canvases, folders, preferences}`. | OM-032 |
| Preferences | `{atHome, curCanvasId, homeView:'grid'\|'list', homeLoc:folderId\|null, outlineWidth, outlineWidthDoc, settings:{showTypeBadge, grid}, qColor, shapeKind, shapeColor, qSetup, shapeSetup}`. | OM-032 |
| qSetup | `{textColor, textSize, bold, align, w, h}`, factory `#2D2D2D, 14, false, center, 210, 88`. qColor factory `#F7D774`. | OM-033 |
| shapeSetup | `{textColor, textSize, bold, align, borderColor, borderStyle, opacity, w\|null, h\|null}`, factory `#2D2D2D, 14, false, center, #2D2D2D, solid, 100, null, null`. shapeKind factory `square`, shapeColor factory `none`. | OM-034 |
| Slide | `{id, title:string\|null, nodeIds:string[]}`. A slide stores no node text, style or position. Ids of deleted nodes stay in `nodeIds`. | OM-043 |
| Ids | Opaque strings minted by the client from at least 122 random bits. Unique per scope: nodes, edges, docs, blocks and slides within a canvas; folders within the account; canvases across all accounts. | OM-035 |
| Position key | The sort key for library docs, blocks of a doc, blocks of each answer, node stacking and slides. It is chosen between the neighbours' keys, ties go to id, and no other item's key is rewritten. | OM-041 |
| Factory sizes and minimum | Factory sizes by kind (OM-036). Minimum node size 60×36, and every size path clamps to it. | OM-036, OM-037 |

### Store concepts the spec names

| Concept | Defining rules |
|---|---|
| Field group (unit that saves and wins) | ACCT-012, glossary |
| Version, version guard, base version | ACCT-014, ACCT-052, glossary |
| Writer id (one per tab) | ACCT-050, ACCT-052, FIX-05 |
| Debounce, one write in flight, one queued follow-up, act batching | ACCT-010, ACCT-011 |
| Refused group handling | ACCT-016 |
| Catch-up (`ver` cursor) | ACCT-017, ACCT-050 (`items_catch_up`) |
| Save-status word | ACCT-040 |
| Retry with backoff | ACCT-041 |
| Page hide and leave-page prompt | ACCT-042 |
| Session expiry | ACCT-043 |
| Pending store (IndexedDB) | ACCT-070 to ACCT-076, NEW-27 |
| Create key | ACCT-071, ACCT-052 |
| Remote-change hold rules | COLLAB-051 |
| Canvas undo stack, page undo stack | CANVAS-038 to CANVAS-041, EDIT-080 to EDIT-085 |
| Device-side emptied-document deletion | DEL-027, NEW-61 |
| Two-level loading | ACCT-020, ACCT-027, ACCT-028, NEW-37 |

## Rule catalogue

### product/object-model.md

| ID | The store must | Flows |
|---|---|---|
| OM-001 | Hold nodes in the OM-001 shape. Partition the fields into the groups text, box (x,y,w,h), style, type and order. Validate and default on load. | a b c |
| OM-002 | Write the `type` group only through Convert (SEL-033, DEL-030). No styling operation writes it. | a |
| OM-003 | Compile reads only question nodes. | - |
| OM-004 | `style.shape` is one of 12 kinds. A question is always `square`. | a b |
| OM-005 | `fill` is a hex value or `none`. A question's fill is always one of the four palette colors. | a b c |
| OM-006 | `borderColor` is a hex value or `none`. `borderStyle` is solid, dashed or none. A question's `borderColor` is always `none`. | a b c |
| OM-007 | `textSize` is 12, 14, 18 or 24 for tool-created nodes (the factory text node uses 16). `bold` is a boolean. `align` is left, center or right. | a b |
| OM-008 | `opacity` is an integer 0 to 100, default 100, and a question is always 100. | a b |
| OM-009 | Empty text is legal. "Untitled question" is presentation only and never stored. | a b |
| OM-010 | An answer is keyed by node id and stored beside the docs, never on the node. No canvas operation reads or writes it, undo included. Only the end-of-question dialog destroys it. The page undo can write it (EDIT-082). | a u |
| OM-011 | Hold edges in the OM-011 shape, partitioned into ends, heads and look. | a b c |
| OM-012 | `a` and `b` are never swapped. Reverse writes `headEnd` only (the heads group). | a |
| OM-013 | Anchors are left, right, top or bottom, and are never reassigned when nodes move. | a |
| OM-014 | Creation defaults as listed above. | a b |
| OM-015 | Thickness is one of 1, 1.5, 2, 3, 4.5. | a b |
| OM-016 | No two edges share the same `{a,aAnchor,b,bAnchor}` pair in either orientation. The client refuses silently. The server backstop is the `pairKey` unique index. | a c |
| OM-017 | Document shape as above. `frame` is its own group. | a b c |
| OM-018 | Three block kinds: h1, p and li (list 'ul'\|'ol', depth 0 to 3). | a b c |
| OM-044 | Marks are part of the block's text and save with it as one group. Section markers, nodes and doc names carry no marks. | a c |
| OM-019 | An h1 stores only a `nodeId`, no text. | a |
| OM-020 | Live link: the header is the node's text and the body is the canonical answer. Derived at render. | c |
| OM-021 | At most one non-deleted h1 per `nodeId` across the canvas. Add-to-document is idempotent, and adding a question that belongs elsewhere moves its section. The server backstop is `one_section_per_question`. | a c |
| OM-022 | `answers` hold p/li blocks only, so on the wire they are block items owned by a node id. Empty or absent means unanswered. | a b |
| OM-023 | Document-local blocks: free blocks above the first h1. Frozen blocks below the first h1 (from the retired "Keep in documents") are found only in old data and must load. | b |
| OM-024 | Ownership of a body block is explicit and never positional. | a |
| OM-025 | A removed question keeps its answer as latent data. Only the end-of-question dialog or canvas deletion destroys it. | a |
| OM-026 | An answer is "written" when any block holds non-whitespace text. | derived |
| OM-027 | A canvas is shared content plus one placement per person. Placement and `view` are the person's alone. | a b c |
| OM-028 | Canvas sealing: nothing reads or writes across canvases. | b |
| OM-029 | A folder is `{id, name, createdAt, ord}`. | a b |
| OM-030 | Integer `ord`. The root is one interleaved sequence of canvases and folders. Opening never re-sorts, and `lastOpened` is for launch restore only. | a b |
| OM-031 | A created or moved item takes `min(ord) − 10` of its container, seeding at 0 when empty. A reorder rewrites the whole container as 0, 10, 20, and so on. | a (multi-item act) |
| OM-032 | The world and the full 13-key preferences record. | a b |
| OM-033 | qSetup and qColor with the factory values above. | a b |
| OM-034 | shapeSetup, shapeKind and shapeColor with the factory values above. | a b |
| OM-035 | Mint ids from at least 122 bits and never reuse one. Only undoing that item's deletion brings an id back. The server refuses `id taken`. | a d |
| OM-036 | Factory sizes by kind. | - |
| OM-037 | Minimum node size is 60×36, and every size path clamps to it. | a |
| OM-038 | A fresh canvas is born empty with the view defaults above. | b |
| OM-039 | A document has at least one section. The act removing the last section deletes the document (DEL-025). | a c |
| OM-040 | Legacy duplicate sections must load. The next act that puts the question into a document takes it out of both. | b |
| OM-041 | Order is carried by position keys. `docs`, `blocks`, `answers[n]`, `slides` and node stacking are sorted views. Compile takes a key before the first (DOC-014). Bring to front and Send to back take a key beyond either end. | a b c |
| OM-042 | Exactly one owner for life. Nobody's placement can be changed by anyone else. | a c |
| OM-043 | Slide shape as above. No other operation changes a slide. | a b c |

### product/account-and-data.md

| ID | The store must | Flows |
|---|---|---|
| ACCT-007 | The account is the only store. The browser keeps the auth token and the pending store, and nothing else. | b d |
| ACCT-010 | Debounce 350 ms after the last change to an item, then write that item's changed groups. The "items" are node, edge, doc, block, slide, canvas name, folder, placement and posture, and preferences. | a |
| ACCT-011 | One write in flight per item, with exactly one follow-up carrying the latest state. Different items run concurrently. One act's writes are sent together and land together. | a |
| ACCT-012 | The group lists per kind. Groups save and win independently. | a c |
| ACCT-013 | Creates and deletes are saves. A deleted item refuses writes except the restore made by its deleter's own undo. Deleting an unsaved item is a no-op. Deleting an item someone else deleted is refused silently and does not count toward the toast. | a d u |
| ACCT-014 | Every write carries the base version per group. The server refuses a group when another writer saved it after that base. | a c d |
| ACCT-015 | Undo and redo save like any edit. | a u |
| ACCT-016 | A refused group takes the server's row and the user's change is discarded. If that very field is focused, the text is re-sent on top of the new version and stands. | a c |
| ACCT-017 | On reconnect: first fetch every change saved meanwhile to the open canvas, then send the queued writes. Refused writes are discarded. The toast `N offline edits discarded — someone changed those first` (singular for 1) counts one edit per item, and there is no toast when the count is zero. | a c d |
| ACCT-018 | Inside a canvas, receive every change as it is saved and apply it under COLLAB-050 to COLLAB-056. Anywhere in the app, receive live names, sharing and memberships. There is no polling. | c |
| ACCT-019 | The server never writes posture or preferences. Only access loss removes a placement, and a folder deletion moves placements to the root. | a c |
| ACCT-020 | Boot: read the session, claim invites, load the workspace layer in one round, send pending changes, then render per WS-001. The loading page is bare sand with no spinner. | b d |
| ACCT-021 | A failed load shows one sentence, writes nothing, and logs the cause to the console. | b |
| ACCT-022 | An empty account loads as the empty world, and nothing is written until the user's first act. | b |
| ACCT-023 | A missing preferences record yields factory preferences: atHome true, curCanvasId null, homeView grid, homeLoc null, outlineWidth 172, outlineWidthDoc 240, both settings on, factory choices and setups. | b |
| ACCT-024 | Missing fields default (CLIP-011 for nodes and edges). A placement without a view gets the fresh posture. | b |
| ACCT-025 | A placement whose folder is unknown shows at the root. | b |
| ACCT-026 | Posture and preferences belong to the account and are never seen by anyone else. | a b |
| ACCT-027 | On entry: load content and start live changes. On leave: stop both. The canvas region is bare until content arrives, and the pending changes for the canvas are laid over it before it renders. | b d |
| ACCT-028 | A failed canvas load shows the one canvas-level sentence. | b |
| ACCT-040 | The status word is SAVED, SAVING or OFFLINE. SAVING covers the debounce window or a write in flight. OFFLINE covers browser-offline, failed-with-retry, or the live connection to the open canvas being down. | a c d |
| ACCT-041 | Retry silently with backoff 2, 4, 8, 16, 32, then 60 seconds, reset on any success. The retry carries the latest state and the original base versions. The `online` event triggers an immediate reconnect. | a d |
| ACCT-042 | On page hide, move debounce-window changes into the pending store and attempt one final best-effort save. Arm the native leave prompt only for a change the pending store does not hold. | a d |
| ACCT-043 | Session invalid: stop saving, return to sign-in, and keep the pending store. The note has three variants. | a d |
| ACCT-044 | Two tabs are two writers sharing one pending store. An entry is replaced by whichever tab changed it last. | a c d |
| ACCT-045 | A write refused for role is discarded silently. | a d |
| ACCT-070 | Pending store in IndexedDB, one entry per `user / canvas / item / group`: latest unconfirmed state plus its base version, never a history. | a d |
| ACCT-071 | At the debounce tick, before the network write, store the changed groups. Replace older entries but keep the first unconfirmed base version. A deletion is stored as a deletion entry. A never-confirmed item is stored whole, with every group, marked new, with its create key. | a d |
| ACCT-072 | When the account confirms or refuses, remove the entry that write carried, unless a newer change replaced it. Empty means SAVED. | a d |
| ACCT-073 | Replay after load, after the catch-up. Lay the entries over canvas content. A new-item entry is sent as a create with its key, and a deletion entry deletes. Drop an entry when its item was deleted by someone else, when its canvas is gone or no longer editable, or when someone else saved the group after its base. Only the last case counts toward the toast. | b c d |
| ACCT-074 | Empty the pending store on sign-out, on account deletion, and when a different account signs in (which also discards every other user's entries). Expiry does not empty it. | d |
| ACCT-075 | A failed load leaves the pending store untouched. | b d |
| ACCT-076 | With the store unavailable, save as usual from memory and arm the leave prompt for every pending change. | a d |
| ACCT-050 to ACCT-056 | Schema, RLS, `save_items`, sharing functions, live delivery, alternatives (see Boundaries). | a b c d |
| ACCT-061 | A different account signing in leaves nothing of the previous account in memory or the pending store. | b d |
| ACCT-062 | Deleting a canvas offline goes into the pending store as a deletion, and it stands even if someone else changed the canvas. | a d |
| ACCT-063 | An item whose `data` is not an object makes the load malformed (ACCT-021, or ACCT-028 for one canvas). | b |
| ACCT-064 | A reload offline shows the load failure and keeps the pending store. The app does not open offline. | b d |
| ACCT-065 | A write arriving after access ended is refused and discarded, from the pending store too. | c d |
| ACCT-066 | The version counter is global. Versions only order saves, and nothing reads meaning into gaps. | - |

### product/collaboration.md

| ID | The store must | Flows |
|---|---|---|
| COLLAB-050 | Remote changes to nodes, arrows, docs, sections, answers, blocks, slides, the canvas name, roles and the people list appear without reload as a same-frame cut. | c |
| COLLAB-051 | A remote change never interrupts a gesture, a focused field, an open menu or dialog, a scroll position or a selection. A change to an item you are moving or resizing is held until release, and then your save stands. A change to the focused text is held until blur: if you typed after it arrived your save stands, otherwise the held text shows on blur. Dialog counts are fixed at open and confirm acts on what exists at confirm. | a c |
| COLLAB-052 | Remote changes never enter or clear any undo stack. Undo reverts only your own steps and skips anything someone else changed since. | c u |
| COLLAB-053 | If something you are using is deleted by someone else, the gesture or edit ends and is discarded, with the toast `<name> deleted what you were editing`. The item leaves the selection silently, and an open doc is closed with a toast. | c |
| COLLAB-054 | The structural rules hold across people: two people adding the same question produce one section, and the second add becomes a jump. Two people drawing the same arrow produce one arrow. The loser resolves within a second. | a c |
| COLLAB-055 | The member highlight follows remote section adds and removes live. | c |
| COLLAB-056 | Your own other tabs and devices are writers for saving and receiving, but never presence and never a toast. | c |
| COLLAB-019, COLLAB-020 | A role change applies live, and an in-progress edit by a demoted editor ends and is discarded. Loss of access discards unsent edits for that canvas and keeps nothing. | c d |
| COLLAB-063 | Two people typing in one block: the later save stands, and the earlier typist sees it on blur. | a c |
| COLLAB-004 | A viewer's posture still saves. | a |

### product/canvas.md (undo)

| ID | The store must | Flows |
|---|---|---|
| CANVAS-038 | Each step records, per item and per group, the value before and the version the step saved. The stack holds 80 steps and a new action clears the redo stack. Both are inert while the map is read-only. | a u |
| CANVAS-039 | Lists what is and is not undoable. Compile, merge, doc rename in the library, slides, pan, zoom, working choices and the end-of-question dialog's doc and answer changes are on no stack. | u |
| CANVAS-040 | Write back only the groups that still hold the version the step saved. Skip a group someone else, or your own other tab, saved since. Undoing a creation deletes the item only if no group was saved by anyone else since. Undoing a deletion issues the restore. A step with nothing left to apply is dropped, and the next one is undone in the same press, as is a step that would leave a doc with no sections. Redo is the same in reverse. | a c u |
| CANVAS-041 | Stacks are in memory only, reset on canvas switch, lost on reload, and never fed or cleared by remote changes. | b c u |
| CANVAS-047 | Undoing your move keeps someone else's retype, because box and text are different groups. | u |

### product/documents-editing.md (page undo)

| ID | The store must | Flows |
|---|---|---|
| EDIT-080 | One stack per document, 80 steps, covering everything done on its page. | u |
| EDIT-081 | Typing coalesces into one step, ended by a 1 s pause, a caret move, leaving the field or another act. A mint is one step. | u |
| EDIT-082 | Same write-back rules as CANVAS-040. Restoring a section is skipped if the question is a member again. A step that would remove the last section is dropped. | a c u |
| EDIT-083 | After undo or redo, caret or selection and scroll are restored. | u |
| EDIT-084 | The stack survives closing and reopening the doc during the visit and resets on canvas switch and reload. | u |
| EDIT-085 | Compile, doc delete, library renames and order, the end-of-question dialog, layout and slides are on no page stack. | u |
| EDIT-060 | Every act on a selection is one act (ACCT-011) and one step. | a u |
| EDIT-089 | Selected rows another person deletes leave the selection silently. | c |

### product/deletion.md and product/workspace.md

| ID | The store must | Flows |
|---|---|---|
| DEL-023 | Undo and redo never empty a doc. A step whose write-back would remove the last section is dropped, on the page stack and the canvas stack alike. | a u |
| DEL-027 | Which docs go is decided when the act lands. Every owner or editor device that receives a change leaving a doc with no sections deletes that doc. Duplicate deletions are refused silently as writes to a deleted item. | a c |
| DEL-025, DEL-028 | The act that takes a doc's last section deletes the doc. A legacy doc with zero sections is left alone and shows `0 SECTIONS`. | a b |
| WS-001 | After load, land on the workspace if `atHome` is true or `curCanvasId` names no existing canvas. Otherwise open that canvas and restore its full view. | b |
| WS-003 | Entering a canvas sets `atHome` false and `curCanvasId`, and stamps `lastOpened`. It never changes `ord`. | a |
| WS-005 | Leaving snapshots the view into the placement. `fitPending` stays owed. | a |
| WS-006 | Undo and redo stacks reset on every canvas switch, entering or leaving. | b u |

### index.md invariants

| ID | The store must | Flows |
|---|---|---|
| INV-009 | Undo is per person and in memory. Neither stack reverts a change someone else saved. | u c |
| INV-010 | The browser holds only unconfirmed changes, each leaving once confirmed. | d |
| INV-011 | Saves are item by item and group by group. Later save wins, but never over a version the device had not received. Every saved change reaches everyone live. | a c |
| INV-012 | The server enforces roles, the version guard with create key, one section per question, and one arrow per pair. Nothing else. | a |
| INV-018 | A remote change never interrupts the typist or gesture, never enters or clears undo, and their undo never reverts anyone else. | c u |
| INV-019 | Shared content is the same for everyone. Placement, posture, folders and preferences are private. | a b c |
| INV-021 | Every doc has exactly one frame holding its members. | a b |

### _extraction-notes.md

| ID | What it settles | Flows |
|---|---|---|
| NEW-27 | The pending store is IndexedDB, written at each debounce tick, cleared on confirmation, laid over the world and saved after every load. | d |
| NEW-28 | The save unit is the field group. | a |
| NEW-29 | The version guard. A focused refused group is re-sent and wins. | a c d |
| NEW-30 | Position keys, and ids from at least 122 bits. | a |
| NEW-31 | Live delivery and the remote-apply rules. | c |
| NEW-32 | Undo is per person and per group. | u |
| NEW-36 | Seven-table schema proposal. | all |
| NEW-37 | Two-level load: workspace on boot, canvas content on entry. | b |
| NEW-61 | Devices delete a document left with no sections. | c |
| NEW-67 | The DEL-023 guard extends to the canvas stack. | u |
| NEW-71 | `save_items` is a Postgres function the browser calls over RPC. Where `delete_account`, the sharing functions and the invite email run is not decided. | a |
| NEW-72 | Vite SPA plus supabase-js. Trigger broadcast is proposed for live delivery, not decided. | c |

## Flow

### (a) Saving one field group

1. A local edit applies to the replica at once. The status word reads SAVING (ACCT-040).
2. An undo step is recorded: the before-value per group now, and the saved version once known (CANVAS-038, EDIT-081 for coalescing). If the item's id is new, it is minted from at least 122 bits (OM-035).
3. A 350 ms per-item debounce runs from the last change (ACCT-010).
4. At the tick, before the network write, the changed groups' latest states go to the pending store (ACCT-071). Older entries are replaced but the first unconfirmed base is kept. A deletion is stored as a deletion entry. A never-confirmed item is stored whole, marked new, with its create key.
5. The send obeys one write in flight per item and one follow-up (ACCT-011). One act's writes go in one `save_items` call (ACCT-011, ACCT-052).
6. On the server, each group's stored version is compared with the base, and a group is refused when it is newer and its writer differs (ACCT-014). A deleted item refuses everything except a restore by its deleter (ACCT-013). A unique-index violation refuses that write alone (ACCT-052). A create with a different key returns `id taken`. The server stamps accepted groups and returns accepted versions, or the current row for refused groups (ACCT-052).
7. On accept, the known versions advance. The version is stamped into the undo step (CANVAS-038) and the pending entry is removed unless replaced (ACCT-072).
8. On refusal, the device takes the server's row. The user's change is discarded, unless that field is focused, in which case it is re-sent on top and stands (ACCT-016, COLLAB-051). `id taken` and a deleted-by-another refusal never count toward the toast (ACCT-013, ACCT-052).
9. On a network or server failure, retry silently with backoff, with editing continuing and the word reading OFFLINE (ACCT-041). The browser `online` event triggers an immediate reconnect, with the catch-up first (ACCT-017).
10. On an invalid session, stop saving and go to sign-in with the pending store kept (ACCT-043). On a role refusal, discard silently (ACCT-045, ACCT-065).
11. On page hide, move the debounce-window changes to the pending store and attempt one final best-effort save. The leave prompt is armed only for a change the store does not hold (ACCT-042, ACCT-076).

### (b) Loading a canvas

1. Boot loads the workspace layer in one round: canvases with the user's role, shared flag, question count and placement; folders; preferences (ACCT-020, NEW-37). Then WS-001 decides the landing.
2. Entering a canvas resets the undo stacks (WS-006, CANVAS-041), writes `atHome`, `curCanvasId` and `lastOpened` (WS-003), shows a bare canvas surface (ACCT-027), loads the items, and starts live changes (ACCT-027, ACCT-018).
3. Content is validated and defaulted: a non-object `data` fails the load (ACCT-063), missing fields default (ACCT-024, OM-038), and legacy data is tolerated (OM-023, OM-040, DEL-028).
4. The pending entries for this canvas are laid over the loaded content before the first render (ACCT-027, ACCT-073).
5. The view is restored from the user's placement (WS-001, WS-005).
6. A failed canvas load shows the single canvas sentence, and the compass still leads out (ACCT-028).

### (c) Applying a remote change without touching undo

1. A row arrives from the live feed (ACCT-018, ACCT-055, NEW-72) or from the reconnect catch-up (ACCT-017).
2. Echoes of the device's own writes are recognised. A write from the user's other tab is applied like any remote change but produces no presence or toast (COLLAB-056).
3. The known group versions advance. A change that is held (step 4) still counts as received for the next base version (ACCT-014, COLLAB-051).
4. Hold rules: a gesture on the item holds the change until release, and a focused field holds it until blur. Menus, dialogs, scroll and selection are left alone (COLLAB-051).
5. The undo stacks are not written, and nothing is cleared (COLLAB-052, INV-018). The "skip if someone else saved since" decision is made lazily at undo time by comparing versions (CANVAS-040).
6. Deleted items: a gesture or edit on the item ends with a toast (COLLAB-053). Selection loss is silent (COLLAB-053, EDIT-089).
7. The device then checks the received change against DEL-027: an owner or editor device deletes a doc that the change left with no sections (NEW-61).
8. Roles and access: a role change applies live (COLLAB-019). Loss of access leaves the canvas and discards its pending entries (COLLAB-020, ACCT-065).
9. The result renders as a same-frame cut (COLLAB-050).

### (d) Replaying the pending store after a load

1. After a successful load (and after claiming invites), read the entries belonging to the signed-in user. Entries of any other user are discarded (ACCT-020, ACCT-073, ACCT-074).
2. The open canvas is caught up first, then every entry is sent as a queued write with its base version (ACCT-017, ACCT-073). The word reads SAVING until all are answered.
3. A new-item entry is sent as a create with its stored key. It inserts the item whole, or if an earlier send already landed it applies only the groups no one saved since (ACCT-052, ACCT-073). A deletion entry deletes the item (ACCT-062, ACCT-073).
4. An entry is dropped, with the server's state standing, when its item was deleted by someone else, its canvas is gone or no longer editable, or its group was saved by someone else after its base. Only the last case counts toward the toast (ACCT-073, ACCT-017).
5. Each answer removes the entry unless replaced (ACCT-072).
6. A failed load leaves the store untouched (ACCT-075). Session expiry keeps it (ACCT-043, ACCT-074). If the store is unavailable, nothing is replayed and expiry loses the changes (ACCT-076).

## FIELD_GROUPS (`apps/web/lib/items.ts`) against ACCT-012

- **Names match the spec's words for every kind.** node: `text, box, style, type, order`; edge: `ends, heads, look`; doc: `name, place, frame`; block: `text, form, place`; slide: `title, nodes, place`.
- `order` is shorthand for "stacking order". `place` is used with three meanings: for a block it is owner plus position, for a doc it is the place in the library, and for a slide it is the place in the presentation.
- **Items ACCT-010 or ACCT-012 treat as saveable with no group in the constant:** a canvas's name (a `canvases.name` column with `name_ver` and `name_writer`; `save_items` cannot write it, and the migration revokes UPDATE on `canvases` from `authenticated`, so there is no rename path yet); a folder; the user's placement and posture (`members.folder_id, ord, last_opened, view`); the preferences record. ACCT-052 says placement, posture, folders and preferences are plain upserts, so they have no per-group guard.
- **Fields in no group:** an h1 block's `nodeId` (the test file puts it in the `form` group, but ACCT-012's prose for `form` is "kind, list type, depth"); an edge's `pairKey`; a doc's `createdAt`.
- **The constant is names only.** It gives no map from a data key to its group, and the server merges group `fields` into flat `data`. The object model has to supply that partition.
- **`world.ts` is behind OM-032.** `Preferences` has 4 of the 13 preference keys.

## Files Read

Under `thought-map-specs/specs/`: `product/object-model.md`, `product/account-and-data.md`, `product/collaboration.md`, `product/canvas.md`, `index.md`, `_extraction-notes.md`, `product/deletion.md` (DEL-020 to DEL-029), `product/workspace.md` (WS-001 to WS-008), `product/documents-editing.md` (EDIT-075 to EDIT-091). In the repo: `apps/web/lib/items.ts`, `apps/web/lib/world.ts`, `apps/web/lib/supabase.ts`, `supabase/migrations/20261019120000_core.sql`, `apps/web/tests/db/save-items.test.ts` (test titles and a few `groups:` lines).

## Boundaries

**Server (ACCT-052, ACCT-054, ACCT-051, ACCT-053):** RLS by membership and role; the per-group version guard with writer exemption; the create-key check (`id taken`); refusal of writes to deleted items and the restore by the deleter; the two unique indexes (via `data->>'nodeId'`, `data->>'kind'` and `data->>'pairKey'`); version stamping from a global sequence; the `ver` catch-up index; one transaction per call; sharing functions and `delete_account` (not yet in the migration); realtime delivery. It never interprets text, styles, positions or posture.

**Client (everything else):** the group partition of fields; ids, create keys, position keys, and the writer id; debounce, serialisation and act batching; the pending store, the retry backoff, and the status word; undo stacks and their version bookkeeping; remote-apply hold rules; all structural business rules (compile, membership, deletion, conversion, device-side emptied-document deletion); normalising question invariants; defaults and legacy tolerance; placement, posture, folder and preference upserts, and the `ord` arithmetic.

**Left to the implementation, or undecided:** position-key format and growth; writer-id lifetime; the pending-store schema; the live-delivery transport (NEW-72 proposed, not decided); where `delete_account`, the sharing functions and the invite email run (NEW-71); the canvas rename function; how the "shared" flag and question count are computed; the presence channel's wiring.

## Non-Obvious Things

1. **A held remote change counts as received.** COLLAB-051 says your release saves after a held change and stands. So the base for that write is the held change's version, not the older displayed one. The store needs "received version" and "displayed value" as separate state.
2. **The server's guard is writer-id based, not purely version based.** A stale group is refused only if `r.writers->>g` differs from the sender. The same writer may overwrite its own newer version. Writer ids are per tab, and a reload starts a new one (FIX-05).
3. **Act atomicity is not all-or-nothing.** `save_items` runs one transaction, but each write has its own exception block. A unique violation refuses that write alone and "the rest of the act lands". ACCT-011's "land together" means "same transaction", not "all or none". A compile that loses one h1 to a race lands partly.
4. **The server reads specific `data` keys.** `data->>'nodeId'`, `data->>'kind'` and `data->>'pairKey'` feed the unique indexes. An edge's `pairKey` must be written inside its `ends` group, or the index goes stale.
5. **`data || fields` is a shallow merge.** Whole nested values (`style`, `bend`, `marks`, `frame`) must be sent complete.
6. **A group named `deleted` collides.** The server reserves `deleted` as a pseudo-group in `vers` and `writers`.
7. **Cross-group invariants are unprotected.** OM-005, OM-006 and OM-008 constrain `style` as a function of `type`. A convert racing a restyle can leave type=question with a non-palette fill, because the groups win independently and the server enforces nothing here (ACCT-054).
8. **The toast counts only some refusals.** It counts a reconnect refusal (ACCT-017) and a replay stale-base drop (ACCT-073). It never counts deleted-by-other (ACCT-013), `id taken` (ACCT-052) or role refusals (ACCT-045).
9. **ACCT-020's order and ACCT-073's order differ slightly.** ACCT-020 lists "send pending changes" before render. ACCT-073 says after the catch-up, with entries laid over content. The catch-up in ACCT-017 is only for "the canvas that is open", so entries for other canvases replay without one and rely on the server guard.
10. **Own echoes and a user's other tab look the same on the wire.** Only the writer id tells them apart, so the store must keep the tab's writer id and compare it to `writers[g]`.
11. **Posture and preferences are not live.** ACCT-018 delivers only names, sharing and memberships live. Posture and preferences from your own other device never arrive, yet ACCT-026 says they follow you across devices.
12. **The pending store is keyed by `canvas`.** Folders and preferences have no canvas, and the spec does not say what their key looks like.
13. **A viewer still writes.** Posture saves for a viewer (COLLAB-004), but item writes are refused with `forbidden`.
14. **Undo of a creation depends on all groups.** CANVAS-040 deletes only when none of the item's groups was saved by anyone else, so the step must record every group's version.
15. **Typing steps and saves have different clocks.** An undo step ends on a 1 s pause (EDIT-081). A save is a 350 ms debounce. One step can span several saves of one group, so the step's recorded version is the last accepted one and must update while the step is open.

## Open Questions

1. **Create in flight versus a new edit or delete.** ACCT-071 stores a never-confirmed item whole with every group. ACCT-011 allows one in-flight write per item and one follow-up. What is the follow-up's form while the create is in flight: a merged resend of the whole create, or an update with base set to the create's accepted versions? And ACCT-013 says deleting an unsaved item is a no-op, but what about an item whose create is in flight, with the reply possibly lost?
2. **Base version after an accepted in-flight write.** ACCT-071 keeps the first unconfirmed change's base in the pending entry, and ACCT-041 retries with original bases. After the first write is accepted, is the queued follow-up's base the accepted version, and is the pending entry's base updated to it? If not, a replay after reload (new writer id) conflicts with the device's own earlier save.
3. **Own earlier send, new writer id.** If a send landed and its reply was lost, a replay after reload carries the old base and a new writer id, so the server refuses it as stale and ACCT-073 counts it toward the toast. Is a stable per-browser writer id wanted, or should the client drop such an entry silently?
4. **Undo version bookkeeping across your own steps.** After you undo step N+1, the group holds the undo's new version, so step N's recorded version no longer matches. Two steps coalesced into one 350 ms save record the same version. Does each undo or redo update the remaining steps' recorded versions, or does the check become "last writer is me"? And what is the check when the step's write is still unconfirmed?
5. **A refused undo.** If an undo's write-back is refused (ACCT-016), is the step consumed, kept, or re-tried? Does a refused undo count in the toast?
6. **Atomic act versus per-item debounce.** When item X has a write in flight and an act touches X and Y, does Y wait for X, or does the act go out in two calls?
7. **Partial landing of an act.** When one write in a compile or move is refused, what does the client do with the writes that landed? A refused create returns no row, so the client learns of the conflicting h1 only from the feed or catch-up.
8. **Overlay versus a newer server version.** ACCT-073 and ACCT-027 lay a pending entry over loaded content before first render, but the entry may be doomed. Does the client decide that locally by comparing base against the loaded `vers` and `writers`, or show the doomed value until the refusal arrives?
9. **Online refusals and the toast.** Do online sub-second refusals (ACCT-014) ever count, or are they silent by omission?
10. **Two tabs and replay.** A second tab loading while the first is live will replay entries the first is still sending. Is there cross-tab coordination (a lock, or an owner-tab field)?
11. **Group of an h1's `nodeId` and of a section move.** Which group does `nodeId` belong to? Is a section move an update of the existing h1's `place` (owner) or a delete plus create?
12. **Position keys.** OM-041 gives no key format, no growth bound and no rebalancing. Does `place` for blocks write owner and position atomically as one group?
13. **Cross-group invariants.** Who repairs a node whose `type` and `style` groups disagree after a race?
14. **Posture and preferences concurrency.** Plain upserts of one jsonb column: do two devices clobber each other's fields?
15. **Group shape for non-item things.** What is the pending-store key and the "group" for a canvas name, a folder, a placement and the preferences record?
16. **Catch-up cursor correctness (inference).** `nextval` values are assigned inside the transaction, not at commit. A row committed late can carry a lower `ver` than one already seen, so a plain `ver > max seen` cursor can skip it. Is an overlap window or a full refetch needed on reconnect?
17. **Live delivery choice (ACCT-018 against NEW-72).** Who delivers canvas names, memberships and invites for "anywhere in the app"? How does a removed or demoted member stop receiving? Each row arrives as its own event, so how does the client apply "an act's rows together" as one frame? Every resubscribe needs the catch-up whichever transport wins.
18. **Device-side emptied-document deletion (DEL-027, NEW-61).** It must fire only when a received change leaves a doc without sections, not on a legacy zero-section doc (DEL-028), and not when a doc row is seen before its h1 rows in a compile. What is the evaluation boundary: per event, per animation frame, or per act?
19. **Dangling references.** What happens to an edge whose node another person deleted? Who deletes the edge?
20. **Pending entries and canvases the user cannot reach.** Is the drop decided by the server's refusal or by the loaded workspace layer?
21. **Canvas ids.** OM-035 says canvas ids are minted client-side. The skeleton's `canvases.id` has `default gen_random_uuid()`. Is the client expected to supply the id?
