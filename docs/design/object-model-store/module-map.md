# Module map

The synthesized design (base: candidate A, with the grafts synthesis.md lists).

Paths are relative to the repository root. "Store-internal" means lint (`no-restricted-imports` in `apps/web/eslint.config.mjs`) fails any import of the file from outside `apps/web/lib/store/`, except from that file's own tests. `apps/web/lib/items.ts`, and the functions `loadWorld` and `sendWorldChange` of `apps/web/lib/world.ts`, may be imported only from `lib/store/**` and `tests/db/**`.

## Files

| Path | Status | What it owns | Imported by |
|---|---|---|---|
| `apps/web/lib/model/ids.ts` | new | Branded ids per scope (`NodeId`, `DocId`, `CanvasId`, …), `Version`, `WriterId`, `CreateKey`, and the one id source (`newId`, `mint`, `newCreateKey`, …), OM-035. `newId` moves here from `items.ts`. | every `lib/model/*`, `lib/items.ts`, `lib/world.ts`, `lib/store/*`, components |
| `apps/web/lib/model/position.ts` | new | Position keys and `keyBetween` (OM-041, NEW-30). Features do not call it: `CanvasView.slot` and `slots` (content.ts) pick keys for them (graft from C). | `lib/model/schema.ts`, `lib/model/content.ts` |
| `apps/web/lib/model/schema.ts` | new | `ItemGroups`, the single list of kinds, groups and fields (ACCT-012), with the derived types (`ItemKind`, `GroupOf`, `ItemOf`), the `SCHEMA` codec table, the derived `FIELD_GROUPS`, and compile-time checks that groups do not overlap and that none is named `deleted`. | `lib/model/content.ts`, `lib/items.ts`, `lib/store/pending.ts`, `lib/store/sync.ts`, `lib/store/canvas.ts` |
| `apps/web/lib/model/content.ts` | new | The item types (`CanvasNode` as a union on `type`, `Question`, `Shape`, `Edge`, `Doc`, `Block`, `Slide`), `Change` and its constructors (`set`, `create`, `remove`, `offStack`), `Edit`, `CanvasView` with `slot` and `slots` (`OrderedList`, `SlotAt`), and the pure rules `project` and `emptiedDocs` (DEL-023, DEL-027). A doc's `createdAt` rides in its `place` group, write-once. Domain operations (compile, convert, drop into a frame, mint) are added beside it later as pure functions from a view to `Change[]`. | `lib/store/history.ts`, `lib/store/canvas.ts`, components |
| `apps/web/lib/model/index.ts` | new | Re-exports the four model files: the import path for features (`@/lib/model`). | components |
| `apps/web/lib/items.ts` | extend | The `save_items` and `items`-row wire shapes, and nothing else. **Keeps** `ItemWrite`, `ItemRow`, `WriteResult`, `RefusalReason`, `saveItems` (same signature; the result is now checked at runtime instead of cast), and `newId` as a re-export. **Moves out** `FIELD_GROUPS` (now derived in `model/schema.ts`) and `Version` (now branded in `model/ids.ts`). **Adds** `parseItemRow`, `readCanvasItems` (keyset-paged), `OutgoingWrite`, `sendAct` (encodes, sorts by id, classifies), `Answer`, `Inbound`, `Collision`, and `COLLISION_INDEXES`, the only place the index names appear. | `lib/store/sync.ts`, `lib/store/canvas.ts`, `lib/store/live.ts`, `tests/db/*` |
| `apps/web/lib/world.ts` | extend | The workspace tables' shapes, read and written. **Keeps** `loadWorld(client, userId)`'s signature, its one round and its `user_id` filter. **Extends** `World`, `CanvasEntry` (name version, ink, shared flag, question count, the full placement and posture) and `Folder` (`createdAt`); `Preferences` grows to all twelve OM-032 keys, with `FACTORY_PREFERENCES` exported. **Adds** paging, `landingCanvas` (WS-001), `WorldChange` and `sendWorldChange` (plain upserts and the guarded rename). | `lib/store/sync.ts`, `lib/store/workspace.ts`, components (types only), `tests/db/*` |
| `apps/web/lib/supabase.ts` | keep | The singleton client, unchanged (implicit flow, ACCT-005). It throws at import without `VITE_SUPABASE_URL`, so nothing the db tests import may import it. | `components/App.tsx` |
| `apps/web/lib/failure.ts` | new | `Failure` and `failureOf`, the one classification of a failed request into `session` (ACCT-043) or `retry` (ACCT-041). Side-effect free, so `items.ts`, `world.ts` and the db tests can import it (cross-judge, flaw 2). | `lib/items.ts`, `lib/world.ts`, `lib/store/sync.ts` |
| `apps/web/lib/store/pending.ts` | new, store-internal | The IndexedDB pending store: entry layout and keys (ACCT-070), the writer and seq on each entry, single-transaction writes (ACCT-071), conditional clears (ACCT-072), purge (ACCT-074, ACCT-061), and the in-memory fallback (ACCT-076). | `lib/store/sync.ts` |
| `apps/web/lib/store/live.ts` | new, store-internal | The `LiveFeed` port, its two adapters (`postgresChangesFeed` for ACCT-055, `broadcastFeed` for NEW-72's proposal), and frame batching (COLLAB-050). | `lib/store/sync.ts` (chooses the adapter) |
| `apps/web/lib/store/sync.ts` | new | The per-tab engine. It owns the writer id and its Web Lock (ACCT-044), every outbox (one per canvas, plus one for workspace records), the slot rules (ACCT-010, ACCT-011, ACCT-071, ACCT-072; one writer per call, adopted slots sent on their own), the injected `Clock` (graft from B), backoff (ACCT-041), session halt (ACCT-043), drains and the discarded-edits toast (ACCT-017), replay and orphan adoption (ACCT-073), page hide and the leave guard (ACCT-042), and the derived status (ACCT-040). **Public:** `startSync`, `Sync`, `Notice`, `statusWord`. **Store-internal:** `internals`, `CanvasOutbox`, `RecordOutbox`, `OutboxSink`, `LocalWrite`, `Unconfirmed`. | `lib/store/canvas.ts`, `lib/store/workspace.ts`, `lib/store/react.ts`, `lib/store/index.ts` |
| `apps/web/lib/store/history.ts` | new, store-internal | Pure undo logic: `Step`, `recordStep`, `planStep` (the CANVAS-040 check: another writer's version above the step's base), `extendRun` (EDIT-081), and the stacks (80 deep). | `lib/store/canvas.ts` |
| `apps/web/lib/store/canvas.ts` | new | One open canvas. It owns the received layer and its one `merge`, the held layer (`focus`, `grip`), the `HeldElsewhere` guard on `act`, the view build, the undo stacks, removals (COLLAB-053), the emptied-document watch (DEL-027), and `openCanvas` with one-open-canvas-per-tab supersede (ACCT-027, ACCT-028, WS-003, WS-006; graft from C). **Public:** `CanvasSession`, `openCanvas`, `isSuperseded`, `CanvasSuperseded`, `HeldElsewhere`, `Field`, `Grip`, `Removal`, `Undone`. | `lib/store/react.ts`, `lib/store/index.ts` |
| `apps/web/lib/store/workspace.ts` | new | The world in memory: the loaded `World` with this tab's unconfirmed workspace changes laid over it, plus `openWorld` (load, then replay; ACCT-020, ACCT-073) and `enterCanvas` (WS-003). | `lib/store/canvas.ts`, `lib/store/react.ts`, `lib/store/index.ts` |
| `apps/web/lib/store/react.ts` | new | `StoreProvider` and the hooks (`useSync`, `useWorld`, `useCanvas`, `useCanvasView`, `useItem`, `useStatusWord`), each built on `useSyncExternalStore`. | `lib/store/index.ts` |
| `apps/web/lib/store/index.ts` | new | The store's public surface. The only path under `lib/store/` that code outside it may import (`@/lib/store`). | components |
| `apps/web/components/App.tsx` | extend | **Keeps** the `Screen` union, the `live` guard, the ACCT-006 arrival toast and the sign-in handlers. **Changes** boot to `startSync` then `openWorld`, with the `claim_invites` seam between them. **Adds** canvas screens (`loading`, the session itself, `failed`, ACCT-027, ACCT-028); a `note` on `signedOut`, from the `sessionLost` notice (ACCT-043); sign-out through the ACCT-031 dialog when `sync.state().unsaved`, then `sync.signOut()`, which replaces the direct `auth.signOut` call; `sync.stop()` in the effect's cleanup; notices shown as toasts; and `StoreProvider` around the tree. **Removes** its own `SIGNED_OUT` listener once signed in: the engine owns session loss. `world` stops being held unread. | `main.tsx` |
| `apps/web/components/Workspace.tsx` | extend | Reads the world with `useWorld` instead of receiving nothing, and shows the status word with `useStatusWord("workspace")`. Tiles, create and rename arrive with their own features. | `components/App.tsx` |
| `apps/web/tests/db/harness.ts` | keep | Real signed-in users against the local stack. | `tests/db/*` |
| `apps/web/tests/db/save-items.test.ts` | keep (`save_items` block); extend (`loading the world` block) | The ten `save_items` tests stand unchanged: they import `saveItems`, `newId` and `ItemWrite` from `@/lib/items`, which keeps all three. The two `loadWorld` tests assert the old exact shapes (four preference keys, five canvas fields). They change on purpose to the extended `World`. | test runner (`db` project) |
| `apps/web/tests/db/rename-canvas.test.ts` | new | Tests `rename_canvas`: accepted with a current base; refused with the stored name when another writer renamed since; the same writer exempt; a viewer refused. | test runner (`db` project) |
| `apps/web/tests/db/replay.test.ts` | new | Pins the server facts the store builds on. An old base sent again under the writer that saved since is accepted (the lost-reply replay). A re-sent create whose group its own writer has updated since is refused, and the store re-sends it as an update. A delete of a missing row answers `missing`. Both unique-index names still exist, `one_section_per_question` and `one_arrow_per_pair`, so a rename fails the db suite and not a user (graft from C and B). | test runner (`db` project) |
| `apps/web/lib/model/*.test.ts`, `apps/web/lib/store/*.test.ts` | new | Unit tests against a fake `Clock`, an in-memory `LiveFeed` and `fake-indexeddb`. The codecs round-trip and default. `merge` is idempotent and order-free. `planStep` skips on another writer's version. The slot rules hold, one writer per call included. Pending clears are conditional. The two INV-018 tests of usage.md (graft from B). | test runner (new `store` project) |
| `apps/web/vite.config.ts` | extend | A third test project, `store`: environment `node`, `include: ["lib/**/*.test.ts"]`, `setupFiles: ["fake-indexeddb/auto"]`, with a `navigator.locks` stub in the setup file. | Vitest |
| `apps/web/package.json` | extend | Adds the dev dependency `fake-indexeddb`. No runtime dependency is added. | npm |
| `apps/web/eslint.config.mjs` | extend | Adds `no-restricted-imports` for `@/lib/items`, for `@/lib/store/*` other than the index, and for the value imports `loadWorld` and `sendWorldChange` from `@/lib/world`, outside `lib/store/**` and `tests/db/**`. Features keep `world.ts`'s types, but cannot load the world without replaying it, or write a record without the outbox. That makes the store's internals unreachable. | ESLint, CI |
| `supabase/migrations/20261019120000_core.sql` | keep | Applied on the hosted project; never edited. `save_items` stands unchanged: the store needs nothing from it that it does not already do. | Supabase |
| `supabase/migrations/20261020120000_rename_canvas.sql` | new | `public.rename_canvas(p_canvas uuid, p_writer text, p_base bigint, p_name text) returns jsonb`. It is `security definer` with an explicit `private.can_edit` check, because `UPDATE` on `canvases` is revoked. It applies the ACCT-052 comparison to `name_ver` and `name_writer`, and returns the accepted version, or the stored name and version on a refusal. The same migration adds the view `public.canvas_stats` (`security_invoker = true`): question count and member count per canvas, which `loadWorld` reads for ACCT-020's count and shared flag (graft from C; the flag also reads pending invites once that table exists). Additive, so the existing db tests still pass. | `lib/world.ts` |
| `supabase/migrations/<later>_live_delivery.sql` | new, deferred | Live delivery. Either the `items`, `canvases` and `members` tables join the `supabase_realtime` publication (ACCT-055), or a trigger broadcasts each saved row on a private channel per canvas, with RLS on `realtime.messages` (NEW-72). The owner picks; `LiveFeed` has an adapter for each. Additive. | `lib/store/live.ts` |
| `supabase/config.toml` | extend, with live delivery | `[realtime] enabled = true`. | Supabase CLI |

## Dependency direction

Arrows point from importer to imported. Nothing points back up, and `lib/model` imports nothing of ours.

```
components (App, Workspace, canvas and document features)
   │            │
   ▼            ▼
@/lib/store   @/lib/model
 (index.ts)
   │
   ├─ react.ts ──► canvas.ts, workspace.ts, sync.ts
   ├─ canvas.ts ──► workspace.ts (WorldStore, enterCanvas), history.ts, sync.ts (outbox, internals), items.ts, model
   ├─ workspace.ts ──► sync.ts, world.ts, model
   ├─ sync.ts ──► pending.ts, live.ts, items.ts, world.ts, supabase.ts (via items, world), model
   ├─ history.ts ──► model
   ├─ live.ts ──► items.ts (parseItemRow), model
   └─ pending.ts ──► model (SCHEMA codecs)
items.ts ──► model, failure.ts, supabase-js (types)
world.ts ──► model, failure.ts, supabase-js (types)
failure.ts ──► nothing
model ──► nothing
supabase.ts ──► supabase-js (imported by App.tsx only)
```

Tracing one save crosses three files: the feature calls `canvas.act` in `store/canvas.ts`, which puts the act in the outbox in `store/sync.ts`, which calls `sendAct` in `items.ts`. Tracing one remote change crosses two files: `store/live.ts` parses the payload and hands the rows to `Session.receive` in `store/canvas.ts`.
