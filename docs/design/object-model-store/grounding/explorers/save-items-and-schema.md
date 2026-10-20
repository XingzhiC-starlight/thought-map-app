# How explorer: the server side (`core.sql`, `save_items` and the db tests)

Explorer on sonnet xhigh, read-only. Line numbers refer to `supabase/migrations/20261019120000_core.sql` unless stated. Everything about `save_items` comes from reading the SQL and the tests; the db suite was not run. Read-only catalog queries (`pg_policies`, `information_schema` grants, `pg_indexes`) were run against the already-running local stack and match the migration.

### Components Found

- **`public.save_items(p_canvas uuid, p_writer text, p_writes jsonb) returns jsonb`** (147-286). A plpgsql, `security invoker`, `search_path=''` function. It applies an array of item writes with a per-group version guard and returns one result per write. Executable by `authenticated` only (288-289).
- **`private.can_edit(uuid)` and `private.is_member(uuid)`** (69-83). Stable, security-definer helpers that read `members` without RLS. Policies and `save_items` call them.
- **`private.add_owner_member()` plus trigger `canvases_add_owner`** (85-94). After every canvas insert it inserts the owner's `members` row (`role='owner'`, `ink=0`). It is the only way a member row is created for a non-service caller, because insert on `members` is revoked.
- **Table `public.items`** (42-55). Columns are `canvas_id, id` (PK), `kind` (node/edge/doc/block/slide), `data` jsonb (must be an object), `vers` jsonb, `writers` jsonb, `ver` bigint, `create_key`, `create_ver`, `deleted`, `updated_by`. `vers` is `{group: version}` and `writers` is `{group: writerId}`. Both also carry the reserved key `deleted` for the deletion stamp. There are no timestamps and no canvas-level row version.
- **Three indexes on `items`** (56-60): `one_section_per_question` unique on `(canvas_id, data->>'nodeId')` where `kind='block' and data->>'kind'='h1' and not deleted`; `one_arrow_per_pair` unique on `(canvas_id, data->>'pairKey')` where `kind='edge' and not deleted`; `items_catch_up` plain on `(canvas_id, ver)`.
- **`public.canvases`** (17-25). `id`, `owner_id` (default `auth.uid()`), `name`, `name_ver` (default `nextval('item_version')`), `name_writer` (null at insert), `created_at`.
- **`public.members`** (27-40). PK `(canvas_id, user_id)`. Columns: `role`, `ink` 0..5, `folder_id`, `ord`, `last_opened`, `view` jsonb, `joined_at`. Composite FK `(user_id, folder_id) -> folders(user_id, id) on delete set null (folder_id)`.
- **`public.folders`** (8-15). PK `(user_id, id)`; `id` is a client-minted text id; `created_at` is a client-clock bigint with no default.
- **`public.preferences`** (62-65). One row per user; `data jsonb default '{}'`.
- **`public.item_version`** (6). One global sequence. It stamps item groups, deletion stamps and `canvases.name_ver`.
- **Client wrappers**: `apps/web/lib/items.ts` (`saveItems()`, the hand-written wire types `ItemWrite`, `WriteResult`, `ItemRow`, `RefusalReason`, `FIELD_GROUPS`, `newId()`), `apps/web/lib/world.ts` (`loadWorld()`), `apps/web/lib/supabase.ts`. `App.tsx` is the only caller of `loadWorld`. Nothing outside the db tests calls `saveItems`.
- **Test harness** `apps/web/tests/db/harness.ts`. It creates real auth users via the admin API and signs them in with the publishable key. `addMember` inserts with the secret key because no sharing functions exist.

### Flow

#### A. Load today
`App.tsx` calls `supabase.auth.getSession()`, then `loadWorld(supabase, session.user.id)`. That runs three parallel PostgREST requests: `members?select=role,folder_id,ord,canvases(id,name)` filtered by `user_id`; `folders?select=id,name,ord`; `preferences?select=data` with `.maybeSingle()`. The `.eq("user_id")` filter is load-bearing because the members RLS policy returns every co-member's row too. `CanvasEntry` carries no `name_ver`, `ink`, `last_opened`, `view`, shared flag or question count. Nothing loads `items`. There is no canvas-content loader and no catch-up query yet.

#### B. `saveItems` wire shape
Request: `POST /rest/v1/rpc/save_items` with the user's JWT and body `{"p_canvas": uuid, "p_writer": text, "p_writes": [...]}`. The function reads only these keys of each element:
```json
{
  "id": "text",
  "kind": "node|edge|doc|block|slide",
  "op": "create|update|delete|restore",
  "createKey": "text",
  "groups": { "<groupName>": { "base": 123 | null, "fields": { "...": "..." } } }
}
```
- `kind` is read only when a create inserts. For an existing row the stored `kind` stands.
- `createKey` matters only for `create`. `groups` is ignored for `delete`. For `create`, only `fields` is read and `base` is ignored.
- Group names and field names are free strings, not validated against `FIELD_GROUPS`.
- Any `op` other than `create`, `delete` or `restore` is treated as `update` when the row exists, and as `missing` when it does not.

Response: a JSON array of the same length and order:
```json
{ "id": "text|null",
  "accepted": { "<group or 'deleted'>": <bigint as JSON number> },
  "refused": ["<group>", ...],
  "reason": null | "conflict" | "id taken" | "deleted" | "missing" | "forbidden" | "invalid" | "<constraint name>",
  "row": null | { "id", "kind", "data", "vers", "writers", "ver", "deleted" } }
```
- `row` is non-null only when `reason` is not null and a row exists for that id (277-280). A fully successful write returns no row, only `accepted`. `row` is returned for `conflict`, `id taken`, `deleted`, and uniqueness violations where the id already exists. `row` is null for `missing`, `forbidden` and `invalid`. `row` never carries `canvas_id`, `create_key`, `create_ver` or `updated_by`.
- On `conflict`, `row` is the post-write state: accepted groups are already merged in and refused groups show the server's values.
- A uniqueness refusal of a create returns `row: null`, because the insert was rolled back. A uniqueness refusal of an update or restore returns the stored, pre-write row.

#### C. `save_items`, branch by branch

**Before the loop.** A null or empty `p_writer` raises a generic exception (163-165); the whole RPC fails. A non-array `p_writes` raises 22023 and the whole call fails. A null `p_writes` returns `[]`.

**Per write** (168-281). Reset `accepted={}`, `refused={}`, `reason=null`, `r=null`. Everything runs in `BEGIN ... EXCEPTION`, so each write is its own subtransaction (172-270).

1. `private.can_edit(p_canvas)` is checked on every write. If false it raises `insufficient_privilege`, mapped to `reason='forbidden'`.
2. `select * into r ... for update; stored := found`. This takes a row lock held to the end of the whole call.
3. **Create, no row** (180-192). `v := nextval(...)` once, and `r := row(canvas, id, kind, {}, {}, {}, ver=v, createKey, create_ver=v, deleted=false, updated_by=auth.uid())`. For each group: merge `fields` into `data` with a shallow `||`, set `vers[g]=v` and `writers[g]=p_writer`, and `accepted[g]=v`. At insert every group shares one version, equal to `create_ver` and `ver`. Then `insert`. A create with no `groups` inserts an empty item.
4. **Not a create, no row** → `reason='missing'` (194-195). This covers delete, restore and update.
5. **Create, row exists, `create_key` differs** → `reason='id taken'` (197-198). Runs before the deleted check, so it applies to deleted rows too.
6. **Delete** (200-209). If `r.deleted` → `reason='deleted'` (no same-writer exception). Otherwise `v:=nextval`, `deleted:=true`, `vers.deleted=v`, `writers.deleted=p_writer`, `accepted={deleted:v}`. No stale test; `groups` ignored. `data` is left untouched.
7. **Row is deleted and the op is not a restore by the deleter** → `reason='deleted'` (211-212). The deleter is identified by `r.writers->>'deleted' = p_writer` (the writer id, not the user id). This also catches a re-sent create with a matching key against a deleted row.
8. **Else branch** (214-243). Reached by update, restore, a re-sent create with a matching key on a live row, and unknown ops. If `restore`: `v:=nextval`, `deleted:=false`, `vers.deleted=v`, `writers.deleted=p_writer`, `accepted={deleted:v}` (also runs on a non-deleted row, as a harmless version bump). Then per group, a staleness test:
   - **Re-sent create**: `stale := coalesce(vers[g], create_ver) <> create_ver`. The writer id is not consulted, so the creator's own later edit makes the group stale too.
   - **Update, restore, other**: `stale := vers[g] > coalesce(base,0) AND writers[g] IS DISTINCT FROM p_writer`. A null `base` counts as 0. An unsaved group (`vers[g]` NULL) is not stale. Strict `>`. The same writer is never stale.
   - If stale, append to `refused`. Otherwise `v:=nextval` per group, merge `fields`, set `vers[g]` and `writers[g]`, `accepted[g]=v`. Versions in a non-insert write are per group and distinct, assigned in jsonb key order.
   - If any group was refused, `reason:='conflict'`, even when other groups were accepted (partial success).
9. **Persist** (245-252). Only `if stored and accepted <> '{}'`: `ver := greatest(ver, max(accepted))`, `updated_by := auth.uid()`, `update items set data, vers, writers, ver, deleted, updated_by`. `kind`, `create_key` and `create_ver` are never rewritten. If everything was refused there is no update and no `ver` bump.
10. **Exception handlers** (253-270). `unique_violation` → `reason := constraint_name` (`one_section_per_question`, `one_arrow_per_pair`, or `items_pkey` if two concurrent creates of the same id race), then re-select the row by id. `check_violation` or `not_null_violation` → `'invalid'`, row null. `insufficient_privilege` → `'forbidden'`, row null (also catches RLS WITH CHECK failures and sequence permission errors).
11. Append the result element and continue. The function returns the whole array.

Errors that are not caught fail the whole RPC and roll back everything: an empty writer id; a non-array `p_writes`; a non-integer `base` (22P02); `groups` that is not an object; a deadlock; the 8s statement timeout; a lock wait over 8s. `saveItems` then throws, with no per-write results.

#### D. Tables and RLS as they stand

| Table | Policies | Effective authenticated privileges |
|---|---|---|
| `folders` | "own folders" (all, `user_id = auth.uid()`) | full |
| `preferences` | "own preferences" (all, `user_id = auth.uid()`) | full |
| `canvases` | select: owner or `is_member`; insert: `owner_id = auth.uid()`; delete: `owner_id = auth.uid()`; no update policy | `UPDATE` revoked (121), so the canvas name cannot change after creation |
| `members` | select: `is_member(canvas_id)`; update: own row; delete: own row and `role <> 'owner'`; no insert policy | `INSERT` and table `UPDATE` revoked (129); column `UPDATE` only on `folder_id, ord, last_opened, view` (130) |
| `items` | select: `is_member`; insert: `can_edit`; update: `can_edit`; no delete policy | `DELETE` revoked (138); `INSERT` and `UPDATE` on every column remain (confirmed via `information_schema.column_privileges`) |

`anon` has all privileges revoked on the five tables and the sequence, and execute revoked on `save_items` and the helpers. Canvas delete cascades to members and items. Deleting an auth user cascades to owned canvases, memberships, folders and preferences.

### Test pins (`apps/web/tests/db/save-items.test.ts`)

1. **"a new account loads as the empty world with factory preferences"**: empty canvases and folders, plus factory preferences `{atHome:true, curCanvasId:null, homeView:"grid", homeLoc:null}`.
2. **"each member's world shows a shared canvas once, with their own role"**: owner entry `{role:'owner', folderId:null, ord:0, name:'Untitled canvas'}`; the viewer sees the same canvas with `role:'viewer'`. Pins the owner-member trigger, the read policies, and the `user_id` filter.
3. **"a create inserts the item whole and stamps every group"**: `reason` null, `accepted` has `box` and `text`, `data` is the flat merge `{text,x,y,w,h}` with `deleted:false`.
4. **"a re-sent create with the same key applies only the groups no one has saved since"**: `accepted` contains `box`, `refused == ["text"]`, stored text stays "Edited". Does not assert `reason` (the code gives `'conflict'`).
5. **"a create that reuses an id with a different key is refused as id taken and the original stands"**: `reason` `'id taken'`, `row.data.text` is the original.
6. **"a write based on a stale version is refused when another writer saved the group since"**: `reason` `'conflict'`, `refused == ["text"]`, `accepted` still contains `box` (partial accept), `row.data` matches `{text:"Jun's title", x:40}` (pins the shallow merge and the post-write row).
7. **"the same writer may save over its own newer version"**: pins the `writers[g]` carve-out.
8. **"a deleted item refuses writes except a restore by the writer who deleted it"**: update and restore from a different writer return `'deleted'`; a restore from the deleting writer with `groups:{}` succeeds.
9. **"deleting an item someone else already deleted is refused"**: `'deleted'`.
10. **"a write that breaks a uniqueness rule is refused alone and the rest of the act lands"**: reasons `[null, "one_section_per_question", null]`. Pins per-write subtransaction isolation and the constraint name as the reason.
11. **"a viewer's write is refused as forbidden and stores nothing"**.
12. **"someone outside the canvas can neither write nor read its items"**: `'forbidden'`, and a stranger's `select` returns `[]`.

Not pinned by any test: the delete or restore success result; `missing` and `invalid`; `one_arrow_per_pair`; `ver` and `updated_by` values; `items_catch_up`; multi-write calls on the same item; a restore colliding with a uniqueness rule; the empty-writer exception; RLS beyond the two load tests; the revoked grants; anon access; direct table writes bypassing `save_items`.

### Proposal (ACCT-050..055) vs migration

**ACCT-050, schema.** The `invites` table is absent (arrives with sharing). The text says "Seven tables" but lists six; the migration has five plus the sequence. Columns, defaults, constraints, FKs and the three indexes otherwise match verbatim. Migration additions not in the proposal: `check (jsonb_typeof(data) = 'object')` on `items.data` (ACCT-063); indexes `canvases_owner_id` and `members_user_id`; the `private` schema with `is_member`, `can_edit`, `add_owner_member`; trigger `canvases_add_owner`.

**ACCT-051, RLS.** As proposed: members-only reads, editor-and-owner item writes, the column-limited member update, owner-only folders and preferences, anon revoked, leave as a delete of one's own non-owner row. Added: canvas insert and delete policies, `UPDATE` on canvases revoked, `DELETE` on items revoked. Shared gap: a member can read every co-member's `members` row, including `folder_id, ord, last_opened, view`, which conflicts with ACCT-026. "Item writes go through one function" is not enforced: because `save_items` is `security invoker`, `authenticated` keeps `INSERT` and `UPDATE` on all `items` columns, so an editor can write `vers`, `ver` and `deleted` directly and bypass the guard.

**ACCT-052, `save_items`.** Matches: invoker-rights; a create is a write based on no version; insert stamps `create_ver`; a matching-key resend applies only groups whose version still equals `create_ver`; a different key gives `id taken` with the row untouched; a deleted item refuses all but a restore by the deleter; each accepted group gets `nextval` and the writer id; a uniqueness violation refuses that write alone with its reason; the stored row comes back on refusal. Differences: **no name path** (`canvases` update is revoked and no function exists; `name_ver` and `name_writer` are only set at insert); **per-write isolation** (one refused write never blocks the rest of the call; "land together" holds only for uncaught errors); **insert versions** (all groups share one version at insert); **reasons vocabulary** (`conflict, deleted, missing, forbidden, invalid` and the raw constraint name are the migration's invention); **`row` rule** (returned whenever there is a non-null reason and the row exists); **`missing`** on delete of a nonexistent row (ACCT-013 says no-op, so the client must treat it so).

**ACCT-053, five elevated functions.** All absent: `invite`, `set_role`, `remove_member`, `claim_invites`, `delete_account`.

**ACCT-054, structural rules.** Matches: two partial unique indexes, the version guard, roles. The object check on `data` is extra. Group names, field names, ids and `kind` consistency are not validated.

**ACCT-055, live delivery.** Nothing is wired: `supabase_realtime` publishes zero tables; `config.toml` has `[realtime] enabled = false`. NEW-72 proposes trigger-based broadcast instead of the default change feed, "proposed, not decided".

### Boundaries
- **Client to server.** `supabase-js` sends `rpc('save_items')` and table operations to PostgREST with the user's JWT. Exposed API schemas are `public` and `graphql_public`; `private` is not exposed. An invalid or expired session surfaces as a thrown PostgREST error, which differs from a per-write `'forbidden'` result, so ACCT-043 (return to sign-in) and ACCT-045 (discard silently) need two different detection paths.
- **Per-call scope.** One call has one `p_canvas` and one `p_writer`. Writes for several canvases need several calls. Folders, preferences, placement and posture are direct table writes. Canvas creation is a direct insert on `canvases`.
- **Not present anywhere in `apps/web`:** a canvas-content loader or catch-up query; any realtime subscription; the pending store; field-to-group mapping; `pairKey` and `nodeId` computation; writer-id minting; generated DB types.

### Non-Obvious Things

1. **The writer id is the guard.** The stale test and restore authority use `p_writer`, a client-supplied string with no tie to the auth user. The same writer can overwrite its own newer version. A restore works only from the same writer id that deleted the item. A pending-store replay after a reload with a new writer id would be treated as "someone else" for any group the old writer id had since saved; a confirmed-but-unacknowledged update would come back `conflict`. Each pending entry would then need to remember the writer id that authored it, and replay would need one call per `(canvas, writer)`.
2. **A resent create is idempotent only once.** A matching-key resend re-stamps accepted groups with fresh versions that no longer equal `create_ver`. A second resend then finds every group "saved since" and returns `conflict` with all groups refused, though the data is identical. Counting that as a discarded edit would wrongly trigger the ACCT-017 toast.
3. **Success returns no row.** The client learns only `accepted` versions. The pseudo-group `deleted` appears in `accepted`, `vers` and `writers`, and the stale test never applies to it.
4. **`data` is flat and shallow-merged.** The server has no notion of which field belongs to which group. A refusal returns the whole row, so adopting "only the refused groups" needs a client-side field-to-group map. A key set to JSON null stays. A nested object field replaces wholesale. Field names must be unique across groups of a kind. `pairKey` must be written in the same group as the arrow's `ends`, and `nodeId` in the same group as the section marker's `kind`.
5. **Uniqueness and soft delete.** Soft delete frees the partial unique slot. A restore (an undo of a deletion) can collide with a newer section or arrow and be refused with the constraint name, leaving the item deleted.
6. **Concurrent creates of one id.** The loser fails on `items_pkey`, and the result's `reason` is the string `items_pkey`, not `id taken`.
7. **Partial acts are normal.** A call can partly succeed. Uncaught errors fail everything (deadlock between concurrent acts locking the same rows in different array order, a non-integer `base`, a missing writer id). `authenticated` has an 8s `statement_timeout` locally. Many writes per call means many subtransactions; Postgres degrades past about 64 subtransaction ids per transaction.
8. **Possible catch-up hazard.** Versions come from `nextval` inside the transaction, and the call commits at the end. Two overlapping calls can commit out of version order. A cursor query `ver > N` could miss a late-committing lower version. Inferred, not demonstrated.
9. **No canvas-name path.** The name can be set only at insert. `loadWorld` does not read `name_ver`.
10. **Pagination.** `[api] max_rows = 1000` caps any table `GET`. Item loads, catch-up and `loadWorld` need paging or they truncate silently.
11. **Migration history.** Never edit an applied migration; hosted project `sjzxdgwedkjoteggsqpy` has applied this one. Changing `save_items` means `create or replace function` in a new migration.
12. **Smaller details.** A restore of a live item is a silent version bump that overwrites `writers.deleted`. A delete of an already-deleted item is refused from any writer. Group versions within one non-insert write are assigned in jsonb key order. `ink` has no uniqueness per canvas. No purge of deleted rows, no timestamps on items. Nothing limits writes per call or the size of `data`.

### Open Questions
- Branches not covered by the 12 tests (second resend, restore of a live item, unknown ops, `items_pkey` race, malformed `base`) rest on code reading.
- The catch-up ordering hazard is inferred.
- Hosted-project settings (statement timeout, `max_rows`, grants) were not verified beyond the local stack.
- How the client should mint and persist writer ids is not decided anywhere in the repo.
- The mapping from fields to groups, the exact `pairKey` format and the `place` and `form` contents of blocks are not defined in code.
