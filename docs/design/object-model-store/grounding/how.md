# How the Thought Map skeleton loads, holds and saves data, and what a client store layer must add

Output of the pstack `how` skill: three explorers (sonnet xhigh, reports in `explorers/`) and one explainer (opus xhigh). The explanation below is the explainer's, lightly edited for layout.

## Overview

The walking skeleton is a Vite and React 19 single-page app (`apps/web/`). It talks to Supabase directly from the browser, using supabase-js 2.118.0 (pinned) and the signed-in user's JWT. None of our own servers sit in the data path. Row-level security (RLS) is the privacy boundary. The one write function, `public.save_items`, is a Postgres function the browser calls over RPC (NEW-71, NEW-72). The whole schema is one migration, `supabase/migrations/20261019120000_core.sql`. It builds the ACCT-050 to ACCT-052 storage proposal, minus invites, the sharing functions and live delivery.

The client side is thin:

- Boot reads the session and runs `loadWorld()`, which makes three parallel reads.
- The result sits in a `useState` that no component reads.
- `saveItems()` is the typed wrapper around `save_items`, and only the database tests call it.
- There is no object model, store, canvas, item loader, pending store, realtime subscription or undo.

So the new layer is not a refactor of an existing store. It will be the first owner of client state. The part that exists, and that the design has to model exactly, is the server contract:

- Saves are per item and per field group.
- Each save is checked against a global version counter and a client-supplied writer id.
- Create keys make re-sent creates idempotent.
- Results come back per write, and a write can be partly accepted.

## Key Concepts

- **Item.** A row in `public.items`, keyed by `(canvas_id, id)`. `kind` is one of node, edge, doc, block or slide. Content is one flat jsonb object, `data`. The server never interprets it (ACCT-054). Ids are client-minted from at least 122 random bits (OM-035, `newId()` = `crypto.randomUUID()`).
- **Field group.** The unit that saves and wins on its own (ACCT-012, NEW-28). `FIELD_GROUPS` in `lib/items.ts` lists the group names: node `text, box, style, type, order`; edge `ends, heads, look`; doc `name, place, frame`; block `text, form, place`; slide `title, nodes, place`. It lists names only. Nothing in code maps a `data` key to its group.
- **Version.** One global sequence, `public.item_version`, stamps everything that is versioned. `vers` is `{group: version}` and `writers` is `{group: writerId}`. `ver` is the highest version on the row and serves as the catch-up cursor (index `items_catch_up`). `create_ver` is the version stamped when the item was inserted. Gaps in the numbering mean nothing (ACCT-066).
- **Writer id.** A client string, `p_writer`, that should be one per tab (ACCT-044). The version guard exempts the same writer. Restoring a deleted item is allowed only for the writer id that deleted it. The client does not mint writer ids yet; the tests use literals such as `"tab-a"`.
- **Base version.** The version of a group that a write was based on (ACCT-014). A `null` base counts as 0.
- **Create key.** A one-time key minted with the item and re-sent unchanged on every send of its create (ACCT-071). It tells a re-sent create apart from a create that reuses an id (FIX-05). Writer ids cannot do this, because a reload starts a new one.
- **Act.** One `save_items` call, run in one transaction (ACCT-011). Each write inside it runs in its own subtransaction, so an act can land in part.
- **`deleted` pseudo-group.** Deleting or restoring an item stamps `vers.deleted` and `writers.deleted`, and `accepted.deleted` comes back. It is a reserved key, not a member of `FIELD_GROUPS`.
- **Two-level load.** The workspace layer (canvases, folders, preferences) loads at boot. Canvas content loads when the user enters a canvas (NEW-37, ACCT-020, ACCT-027).
- **Pending store.** IndexedDB, one entry per user, canvas, item and group. Each entry holds the latest unconfirmed state and its base version. It is never a copy of the world (ACCT-007, ACCT-070).
- **Plain upserts.** Folders, preferences, and each member's placement and posture have no version guard (ACCT-052). They are direct table writes.

## How It Works

### 1. Boot and `loadWorld` today

```mermaid
flowchart LR
  subgraph Browser
    App["App.tsx boot effect"] -->|getSession| Auth["supabase.auth (localStorage session)"]
    App -->|"loadWorld(supabase, userId)"| LW["lib/world.ts"]
    App -. "Screen.world held, never passed" .-> WS["Workspace.tsx (email, signOut only)"]
    Test["tests/db/save-items.test.ts"] -->|saveItems| SI["lib/items.ts"]
  end
  LW -->|"3 parallel GETs"| PG[("PostgREST + Postgres, RLS")]
  SI -->|"POST rpc/save_items"| PG
```

`App.tsx` owns the only app-level state, `useState<Screen>`, where `Screen` is `loading | signedOut | failed | workspace{email, world}`. The boot effect (App.tsx:19-48) runs in this order:

1. It reads `window.location.hash` for `access_token=`, so the "Signed in as" toast shows only on arrival from a link or Google (ACCT-006).
2. It calls `supabase.auth.getSession()`. If there is no session, it shows `signedOut`.
3. It runs `loadWorld()`, which issues three PostgREST requests through `Promise.all`:
   - `members.select("role, folder_id, ord, canvases (id, name)").eq("user_id", userId)`. The `user_id` filter is load-bearing, because the "members read members" policy also returns every co-member's row.
   - `folders.select("id, name, ord")`, which relies on RLS alone.
   - `preferences.select("data").maybeSingle()`.
4. `loadWorld` throws the first error from any of the three. It drops memberships whose embedded canvas is null. It throws if a stored preferences record is not a plain object. It shallow-spreads that record over a module-private `FACTORY_PREFERENCES`.
5. If loading fails, the app logs to the console and shows the one ACCT-021 sentence.

The auth listener reacts only to `SIGNED_OUT`. Sign-out is local scope (ACCT-031). A `live` flag guards against unmount and against StrictMode running the effect twice in development.

The result is narrower than ACCT-020 and OM-032 ask for:

| What the spec asks for | What `loadWorld` returns today |
|---|---|
| Claim pending invites first (ACCT-020) | Nothing; `claim_invites` does not exist |
| Each canvas's role, shared flag, question count, ink, `lastOpened`, `view` | `CanvasEntry {id, name, role, folderId, ord}` |
| `name_ver` and `name_writer`, needed for a guarded rename | Not selected |
| Folder `{id, name, createdAt, ord}` (OM-029) | `Folder` has no `createdAt` |
| The 12 top-level preference keys of OM-032 | 4 keys: `atHome, curCanvasId, homeView, homeLoc` |
| Send pending changes after the load (ACCT-073) | Nothing |
| Content of the open canvas | Nothing reads `items` outside the tests |

`Workspace` never receives `world`. The value is held once and never read, changed or exposed. The db test asserts that exact 4-key preferences shape, so extending `Preferences` breaks a test on purpose.

### 2. The `save_items` contract

**Request.** The client sends `POST /rest/v1/rpc/save_items` with the user's JWT and the body `{p_canvas: uuid, p_writer: text, p_writes: [...]}`. Each element of `p_writes` is:

```json
{ "id": "text", "kind": "node|edge|doc|block|slide", "op": "create|update|delete|restore",
  "createKey": "text (create only)", "groups": { "<group>": { "base": 123, "fields": { } } } }
```

How the server reads that shape:

- `kind` is read only when a create inserts. On an existing row, the stored kind stands.
- For a create, `base` is ignored. For a delete, `groups` is ignored.
- Group and field names are free strings. Nothing validates them against `FIELD_GROUPS`.
- An unknown `op` is treated as an update if the row exists, and as `missing` if it does not.
- One call carries exactly one canvas and one writer id.

**Response.** The response is an array with the same length and order as `p_writes`. Each element is:

```json
{ "id": "...", "accepted": { "<group or 'deleted'>": 123 }, "refused": ["<group>"],
  "reason": null, "row": null }
```

- `reason` is null or one of `conflict`, `id taken`, `deleted`, `missing`, `forbidden`, `invalid`, or a constraint name.
- When `row` is present it is `{id, kind, data, vers, writers, ver, deleted}`.

**What makes a whole call fail.** These errors are not caught, so the RPC fails, nothing lands, and `saveItems` throws: an empty or missing writer id (core.sql:163-165); `p_writes` that is not an array; a `base` that is not an integer; `groups` that is not an object; a deadlock; the 8-second statement or lock timeout (measured locally).

**Per write.** Each write runs in its own `BEGIN ... EXCEPTION` block (core.sql:172-270). The block first checks `private.can_edit(p_canvas)`. It then locks the row with `select ... for update` and takes the first matching branch below.

| # | Condition, tested in order | Effect | `reason` | `row` |
|---|---|---|---|---|
| 1 | Caller is not owner or editor | nothing | `forbidden` | null |
| 2 | `create`, no row | Insert. One `nextval` is shared by every group, `create_ver` and `ver`. `fields` are shallow-merged into `data`. | null | null |
| 3 | Any other op, no row | nothing | `missing` | null |
| 4 | `create`, row exists, key differs | nothing, even if the row is deleted | `id taken` | stored row |
| 5 | `delete`, row already deleted | nothing, whoever the writer is | `deleted` | stored row |
| 6 | `delete`, row live | `deleted=true`; stamps `vers.deleted` and `writers.deleted`; no staleness test; `data` untouched | null | null |
| 7 | Row deleted, and the op is not a restore by `writers.deleted` | nothing; this also catches a re-sent create against a deleted row | `deleted` | stored row |
| 8 | Everything else: update, restore, re-sent create with matching key, unknown op | A restore first un-deletes and stamps `deleted`. Then each group runs a staleness test (below). | `conflict` if any group was refused | post-write row if `conflict`, else null |
| ex | `unique_violation` | write rolled back | the constraint name, such as `one_section_per_question` or `one_arrow_per_pair` (or `items_pkey` when two creates of one id race) | row re-selected by id: null for a refused create, the stored row for an update or restore |
| ex | `check_violation` or `not_null_violation` | write rolled back | `invalid` | null |

The staleness test in branch 8 has two forms (core.sql:223-229):

- **Re-sent create:** a group is stale when `coalesce(vers[g], create_ver) <> create_ver`. The writer id is not consulted. A group that did not exist at insert is applied.
- **Update, restore or other:** a group is stale when `vers[g] > coalesce(base, 0)` and `writers[g] is distinct from p_writer`. The comparison is strict `>`. A group that was never saved is never stale. The same writer is never stale.

Each accepted group in branch 8 gets its own fresh version, assigned in jsonb key order.

**Persisting.** The row is written back only when it already existed and `accepted` is not empty. Then `ver := greatest(ver, max(accepted))`. `kind`, `create_key` and `create_ver` are never rewritten. A write whose groups were all refused changes nothing and does not bump `ver`.

**Three facts the store must build around:**

1. **A fully successful write returns `row: null`.** The client learns only the `accepted` versions. It has to build its confirmed state from what it sent plus `accepted`. `row` comes back only when there is a refusal and a row exists. On `conflict`, `row` is the state after the write: accepted groups are merged in and refused groups show the server's values. ACCT-016 says to adopt it, and ACCT-052 says to adopt it on `id taken` too.
2. **Partial acceptance is normal at two levels.** Within one write, some groups can be accepted and others refused; test 6 checks that `box` lands while `text` is refused. Within one act, writes succeed or fail independently; test 10 expects reasons `[null, "one_section_per_question", null]`. ACCT-011's "land together" therefore means "in the same transaction", not "all or none".
3. **`data` is flat and shallow-merged with `||`.** Groups only decide which keys of `vers` and `writers` get stamped. The client therefore has to own the group-to-field map: field keys must not overlap across the groups of one kind; nested values (`style`, `bend`, `marks`, `frame`) must be sent whole; top-level keys can be sent in part (test 6 sends `box: {x: 40}` alone); the server reads three keys for its unique indexes, `data->>'nodeId'`, `data->>'kind'` and `data->>'pairKey'`, so `pairKey` must travel in the same group as an edge's `ends`, or the index goes stale.

### 3. RLS: what the client may write directly

| Table | Direct client writes allowed | Versioned? |
|---|---|---|
| `folders` | All operations on own rows. `id` is client-minted text. `created_at` is a client-clock bigint with no default. | No |
| `preferences` | All operations on own row (`data jsonb`) | No |
| `canvases` | Insert with `owner_id = auth.uid()`; the id may be supplied or left to default. Delete by the owner. **`UPDATE` is revoked**, so there is no rename path. | `name_ver` and `name_writer`, set only at insert |
| `members` | Update of own row, limited by column grant to `folder_id, ord, last_opened, view`. Delete of own row unless owner (leaving). No insert; the trigger `canvases_add_owner` creates the owner's row. | No |
| `items` | Should go only through `save_items`. `DELETE` is revoked. | Yes, per group |

Deleting a folder sets the `folder_id` of the matching member rows to null through the foreign key. That is ACCT-019's "moves placements to the root".

Two RLS facts matter for the design:

- **The version guard can be bypassed.** `save_items` is `security invoker`, so `authenticated` keeps `INSERT` and `UPDATE` on every `items` column. An editor can write `vers`, `ver` or `deleted` directly. ACCT-051's "item writes go through one function" is a convention, not an enforcement.
- **Placement is not private.** Any member can read every co-member's `members` row, including `view`, which conflicts with ACCT-026.

### 4. The four flows the specification asks of the new layer

The new layer must keep the following state for each item group: the value and version last received or accepted, plus who wrote it; the displayed value, which can differ while a remote change is held (COLLAB-051) or a local edit is unsaved; the debounce timer, the write in flight and at most one queued follow-up (ACCT-011); the pending-store entry with its first unconfirmed base (ACCT-071). For each item it also keeps the deleted stamp, and for an item never confirmed, the create key and a "new" flag. Received version and displayed value must be separate fields, because a held change still counts as received: the release saves on top of it (COLLAB-051, ACCT-014).

```mermaid
sequenceDiagram
  participant UI
  participant OM as Object model and store
  participant PS as Pending store (IndexedDB)
  participant RPC as save_items
  participant Feed as Live feed or catch-up
  UI->>OM: edit node box (apply locally; undo step records before-value)
  OM->>OM: 350 ms per-item debounce (ACCT-010)
  OM->>PS: put user/canvas/item/box with fields and first base (ACCT-071)
  OM->>RPC: one act: update box with base = known version
  RPC-->>OM: accepted box = v2, row null
  OM->>OM: known box = v2; stamp v2 into the undo step (CANVAS-038)
  OM->>PS: remove entry unless replaced (ACCT-072)
  Feed-->>OM: own echo (writers.box = my writer, vers.box = v2), already known
```

**(a) Save one field group.**

What exists today: `saveItems` and its types. `saveItems` makes one RPC, throws on any transport error, and returns `data as WriteResult[]` after checking only the array length.

What the new layer must add, in order:

1. Apply the edit locally and record the undo step, holding the before-value per group now and the saved version once known (CANVAS-038, EDIT-081).
2. Debounce each item for 350 ms (ACCT-010).
3. At the debounce tick, write the changed groups to the pending store before the network send (ACCT-071).
4. Send with one write in flight per item and one follow-up carrying the latest state. Batch each act into one call per canvas and writer (ACCT-011).
5. Handle each result. **Accepted:** advance the known versions and stamp them into the undo step; clear the pending entry unless a newer change replaced it (ACCT-072). **Refused:** take `row` for the refused groups only, which needs the group-to-field map; if the user is still typing in that field, re-send the text on top of the new version (ACCT-016).
6. Classify outcomes into separate channels: `id taken` and `deleted` are silent and never count toward the toast (ACCT-013, ACCT-052); `forbidden` is discarded silently (ACCT-045, ACCT-065); `missing` on a delete is the ACCT-013 no-op; a thrown network error means silent retry with backoff 2, 4, 8, 16, 32, then 60 seconds, with the status word reading OFFLINE (ACCT-041, ACCT-040); a thrown auth error means stop saving and return to sign-in while keeping the pending store (ACCT-043).
7. On page hide, move debounce-window changes into the pending store and try one last save (ACCT-042).

Canvas names, folders, placement and preferences also count as "items" for debounce purposes (ACCT-010), but they are not `save_items` writes. They need their own upsert path. A guarded canvas-name write (ACCT-052, "the same comparison on `name_ver`") needs a new migration, because `UPDATE` on `canvases` is revoked and no function exists.

**(b) Load a canvas.**

What exists today: nothing. No loader reads `items`, and there is no catch-up query.

What the new layer must add:

1. On entry, reset the undo stacks (WS-006, CANVAS-041).
2. Upsert `atHome`, `curCanvasId` and `lastOpened` (WS-003).
3. Show the bare canvas surface, select the canvas's items, and start live delivery (ACCT-027, ACCT-018). PostgREST caps responses at `max_rows = 1000`, so this load needs paging.
4. Validate and default every row: `data` that is not an object fails the canvas load (ACCT-063, ACCT-028); missing fields take defaults (ACCT-024, OM-038); legacy shapes must load, meaning frozen blocks, duplicate sections and zero-section docs (OM-023, OM-040, DEL-028).
5. Split each row's flat `data` into groups and attach `vers` and `writers`.
6. Lay this canvas's pending entries over the content before the first render (ACCT-027, ACCT-073).
7. Restore the view from the user's placement (WS-001, WS-005).

The object model's typed shapes (OM-001 to OM-044) and the full World (OM-032) are all new code.

**(c) Apply a remote change without touching undo.**

What exists today: nothing. There is no publication, `config.toml` has `[realtime] enabled = false`, and no code uses `realtime-js`, although it is installed as a dependency of supabase-js. ACCT-055 specifies the realtime publication. NEW-72 proposes trigger-based broadcast instead, "proposed, not decided".

The remote-apply interface should not depend on which transport wins (why.md, Change). A received row arrives whole, so the client works out which groups changed by comparing `vers[g]` with its known versions. Echoes of its own writes, and changes from the user's other tabs, are told apart only by `writers[g]` against this tab's writer id (COLLAB-056).

Applying a change means: advance the known version; hold the displayed value while a gesture or focused field touches the item (COLLAB-051); never push to or clear any undo stack (COLLAB-052, CANVAS-041, INV-018).

The "skip what someone else saved since" rule of CANVAS-040 is checked lazily, at undo time, by comparing each group's known version with the version the step saved. The server cannot do that check for undoing a creation: its delete branch has no staleness test, so "delete only if no one else saved since" is a client-side decision based on received versions.

The remote path also carries the side rules: deletion of an item the user is editing ends the edit with a toast (COLLAB-053); device-side deletion of a doc left with no sections (DEL-027, NEW-61); role changes and loss of access (COLLAB-019, COLLAB-020).

**(d) Replay the pending store.**

What exists today: nothing. There is no IndexedDB library in the lockfile, and jsdom has none.

What the new layer must add:

1. After a successful load, read the signed-in user's entries and discard every other user's (ACCT-073, ACCT-074, ACCT-061).
2. Catch up the open canvas first (ACCT-017), for example with `ver > cursor` on `items_catch_up`.
3. Send every entry with its stored base. A "new" entry goes as a `create` with its stored key; branch 2 inserts it, or the matching-key path applies only the groups no one has saved since. A deletion entry deletes (ACCT-062).
4. Drop entries the server refuses. Only a stale-base `conflict` counts toward the toast (ACCT-073, ACCT-017).

Session expiry keeps the store and sign-out empties it (ACCT-043, ACCT-074). A failed load leaves it untouched (ACCT-075).

### 5. Keep, extend, replace

| Keep | Extend | Add new |
|---|---|---|
| `save_items` and the `ItemWrite`, `WriteResult`, `RefusalReason` and `ItemRow` wire types (ACCT-052) | `saveItems`: check results at runtime; sort thrown errors into session and network | A World owner outside `Screen`, readable by `Workspace` and the canvas |
| `FIELD_GROUPS` as the single group vocabulary (ACCT-012) | A per-kind map from group to fields | Typed object model with validation and defaults |
| `newId` for ids and create keys (OM-035, ACCT-071) | `World`, `CanvasEntry`, `Folder`, `Preferences` up to ACCT-020 and OM-032 | Canvas loader and catch-up |
| `loadWorld`'s one round and its `user_id` filter (ACCT-020) | `loadWorld`: claim invites before, replay pending after, paging | Save scheduler, status word, backoff, page-hide handling |
| supabase-js in the browser, implicit flow, RLS (ACCT-005, ACCT-051) | Auth listener for session loss and sign-out purge | Pending store; tab writer id |
| The `Screen` union and the `live` guard | `vite.config.ts` test projects; `fake-indexeddb` | Remote-apply path; canvas and page undo stacks; upserts for folders, placement and preferences |

## Where Things Live

- `apps/web/components/App.tsx`: boot, the `Screen` state and the auth listener. This is the only caller of `loadWorld`.
- `apps/web/lib/world.ts`: `World`, `CanvasEntry`, `Preferences`, `loadWorld`.
- `apps/web/lib/items.ts`: `FIELD_GROUPS`, the wire types, `saveItems`, `newId`.
- `apps/web/lib/supabase.ts`: the untyped singleton client (`flowType: "implicit"`, `persistSession`).
- `apps/web/components/Workspace.tsx`: the empty Canvases page. It does not receive the world.
- `apps/web/tests/db/save-items.test.ts` and `harness.ts`: 12 tests that pin the contract. They must run from `apps/web` with a local stack up.
- `apps/web/vite.config.ts`: the `unit` (jsdom, `components/**/*.test.tsx`) and `db` (`tests/db/**/*.test.ts`) test projects.
- `supabase/migrations/20261019120000_core.sql`: the schema (items 42-60), the helpers (69-94), RLS (100-140) and `save_items` (147-289).
- `supabase/config.toml`: realtime disabled and `max_rows = 1000`. It references a `seed.sql` that does not exist.
- `thought-map-specs/specs/product/account-and-data.md`: ACCT rules. `object-model.md`, `collaboration.md`, `canvas.md`, `documents-editing.md`: OM, COLLAB, CANVAS and EDIT rules. `_extraction-notes.md`: NEW and FIX records.
- `docs/design/object-model-store/grounding/why.md`: the Preserve, Change, Avoid and Risk constraints.

## Gotchas

- **The writer id is the guard, and the client supplies it.** The server never ties it to the auth user. The same writer may overwrite its own newer version (test 7). Two tabs sharing an id stop guarding each other. Only the deleting writer id can restore. A brand-new writer id finds a fresh `vers[g]` stale even with a correct base.
- **Losing edits after a reload is possible (why.md, Risk).** A write lands, but its reply is lost; the tab reloads; the pending entry, still holding the old base, replays under a new writer id; the server returns `conflict` and the toast counts the user's own edit as discarded. Test this before building on it. The writer-id exemption is probably what keeps a tab's own retries with original bases from refusing themselves (ACCT-041, ACCT-071; inferred in why.md).
- **A re-sent create is idempotent only once.** The first matching-key resend gives the accepted groups fresh versions. A second resend then finds every group "saved since" and refuses them all as `conflict` with identical data. It must not count toward the toast. The re-send test also ignores the writer, so the creator's own later edit makes that group stale.
- **`base: null` means 0.** Any group another writer has saved will refuse it.
- **Delete has no staleness test and ignores `groups`.** That is right for ACCT-062. It also means the CANVAS-040 rule for undoing a creation is enforced only on the client.
- **Delete of a missing row returns `missing`,** but ACCT-013 says that is a no-op. Two concurrent creates of one id give `items_pkey`, not `id taken`.
- **Restore can be surprising.** A restore of a live item silently bumps its version and overwrites `writers.deleted`. A restore, such as undoing a delete, can also collide with a section or arrow created since. It is then refused with the constraint name, and the item stays deleted.
- **Never name a group `deleted`.** It is reserved in `vers`, `writers` and `accepted`.
- **The client keys refusal handling on index names.** Renaming `one_section_per_question` or `one_arrow_per_pair` breaks it.
- **The test puts an h1's `nodeId` in `form`,** but ACCT-012's prose says `form` is "kind, list type, depth". `pairKey` and a doc's `createdAt` are in no group at all.
- **Acts can fail as a whole.** Uncaught errors roll back everything, including deadlocks between acts that lock the same rows in different orders. Postgres slows down past about 64 subtransactions in one transaction.
- **There are two error channels.** A thrown PostgREST error covers network failure (ACCT-041) and session loss (ACCT-043). A per-write `forbidden` covers role loss (ACCT-045). They need different detection.
- **The catch-up cursor may skip rows (inferred, not demonstrated).** Versions come from `nextval` inside the transaction, so a row can commit late with a lower `ver` than one already seen. A plain `ver > N` query could miss it.
- **`max_rows = 1000` truncates silently.** Item loads, catch-up and `loadWorld` all need paging.
- **Only items and canvas names carry versions.** No rename path exists, and `loadWorld` does not read `name_ver`. Folders, preferences and placement are unversioned upserts of whole rows or jsonb columns.
- **Cross-group invariants are unprotected.** OM-005, OM-006 and OM-008 tie `style` to `type`, but the two groups win independently. A Convert racing a restyle can leave a question with a fill outside the palette.
- **Posture and preferences are not delivered live (ACCT-018),** yet ACCT-026 says they follow the user across devices.
- **Undo steps and saves run on different clocks.** An undo step ends after a 1-second pause (EDIT-081), while saves debounce at 350 ms. One step can span several saves, so its recorded version must keep updating while the step is open.
- **`Version = number` against `bigint`.** This is fine below 2^53.
- **StrictMode runs the boot effect twice in development.** A store started there sees init, teardown and init again.
- **New store tests have no home.** A `lib/**/*.test.ts` file matches neither test project, and jsdom has no IndexedDB.
- **Schema changes need a new migration.** Never edit an applied one; the hosted project has applied it. The "decided" stack records (NEW-71, NEW-72) sit on unmerged, unreviewed PR #1, and ACCT-050 to ACCT-056 are still a proposal. Design against why.md's five invariants, not against the exact columns.

### Open questions the design must decide

1. How long does a writer id live? Fresh per load and never stored (why.md, Preserve), or stored with each pending entry so replay is not refused by the tab's own earlier save? And how is the reload lost-edit case resolved?
2. After an in-flight write is accepted, does the queued follow-up carry the accepted version as its base, and is the pending entry's "first unconfirmed base" (ACCT-071) moved forward to match?
3. While a create is in flight, is a new edit a merged resend of the create, or an update based on the create's accepted versions? What does deleting such an item do if the create's reply is lost?
4. What is the exact group-to-field map? Where do `nodeId` and `pairKey` go, and in what format? Does a block's `place` write owner and position key together? Is moving a section an update or a delete plus a create?
5. What format do position keys take, and how do they grow and rebalance (OM-041)?
6. How do undo steps stay valid after the user's own later undos and redos change a group's version? What does undo check while the step's write is still unconfirmed? What happens to a step whose write-back is refused?
7. When item X has a write in flight and an act touches X and Y, does Y wait for X, or does the act go out as two calls?
8. When one write of an act is refused (for example a compile losing an h1 race), what happens to the writes that landed? A refused create returns no row.
9. Should a pending entry whose base is already stale against the loaded `vers` be overlaid at load, or dropped before the server refuses it?
10. Do online refusals within the same second count toward the toast, or only reconnect and replay refusals?
11. How do two tabs coordinate replay of the shared pending store: with a lock, an owner field, or not at all?
12. What is the pending-store key and the "group" for a canvas name, a folder, a placement and the preferences record? Do two devices clobber each other's fields in the unversioned jsonb columns?
13. Does catch-up need an overlap window or a full refetch to cover rows that commit out of order?
14. Which live transport wins (ACCT-055 or NEW-72)? How are an act's rows applied as one frame, and how does a demoted or removed member stop receiving?
15. Where is DEL-027's emptied-doc check evaluated (per event, per frame or per act), so it never fires on legacy zero-section docs or mid-compile?
16. Who deletes an edge whose node another person deleted?
17. Does the client mint canvas ids (OM-035), given that `canvases.id` has a server default?
18. What server path performs a guarded canvas rename on `name_ver`?
