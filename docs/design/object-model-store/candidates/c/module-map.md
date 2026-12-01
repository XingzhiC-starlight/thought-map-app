# Module map (candidate C)

Paths are under `apps/web/` unless they start with `supabase/`. "Imported by" lists the real importers; a feature means any file under `components/` other than the store's own barrel consumers listed.

## Table

| Path | Status | Owns | Imported by |
|---|---|---|---|
| **Skeleton files** | | | |
| `lib/items.ts` | extend (stays at this path, becomes private) | The wire contract of the `items` table: `ItemWrite`, `ItemRow`, `WriteResult`, `RefusalReason`, `saveItems`, `newId`. Three edits: the hand-written `FIELD_GROUPS` is deleted (group names now derive from `GroupValues` in `model/schema.ts`, so `FieldGroup<K>` becomes `GroupName<K>`), `saveItems` checks the reply shape at runtime instead of casting it, and `fetchItemRows` (keyset paging) is added beside it as the table's one read. All wire types stay as they are. | `store/outbox.ts` (`saveItems`), `store/session.ts` (`fetchItemRows`, `newId` inside `Tx.create`), `store/codec.ts` (types), `store/account.ts` (`newId` inside `AccountTx`), `tests/db/*`. A lint rule forbids every other importer. |
| `lib/world.ts` | extend | `loadWorld`, completed to ACCT-020 and OM-032: name, `name_ver`, role, ink, shared flag, question count and the user's placement and posture per canvas; folders with `createdAt`; all preference keys; keyset paging past `max_rows`. The `World`, `CanvasEntry`, `Folder`, `Preferences` types move out to `model/world.ts`. Keeps the `user_id` filter on `members` and the throw-on-first-error. | `store/account.ts` (`bootAccount`), `tests/db/*`. `App.tsx` stops importing it. |
| `lib/supabase.ts` | keep, unchanged | The browser's one `createClient` with the implicit flow (ACCT-005). The store takes the client as an argument, as `saveItems` and `loadWorld` already do, so tests inject signed-in clients. | `components/App.tsx` (passes it to `bootAccount`). |
| `components/App.tsx` | extend | Boot and the `Screen` union, now `workspace {email, account, landing}`. Calls `bootAccount` in place of `loadWorld`, with an `AbortController` instead of the `live` flag. Wires `online` to `account.resync()`, `pagehide` to `flushForPageHide()`, `beforeunload` to `account.unprotected`, `account.events` to toasts and the sign-in note, and the auth listener and Sign out to `account.endSession`. Keeps the arrived-from-link toast (ACCT-006) and the sign-in wiring. | `main.tsx` |
| `components/Workspace.tsx` | extend | Receives `account` instead of two props; reads `account.world` and `account.status`; edits through `account.edit`. | `components/App.tsx` |
| `tests/db/` | keep, with two rewrites | `harness.ts` stands unchanged. In `save-items.test.ts` the nine `save_items` tests stand byte for byte. The two "loading the world" tests assert the old four-preference shape and are rewritten in the same change, which their own comment predicts. | `vitest` project `db` |
| `supabase/migrations/20261019120000_core.sql` | keep, unchanged | The schema and `save_items`. `save_items` needs no change: every behavior the store needs (create key, per-group guard, partial acceptance, restore by deleter) is already there. | applied by `supabase db reset` |
| **Server, new** | | | |
| `supabase/migrations/20261020120000_canvas_name_and_stats.sql` | new | Two additions and nothing else. `save_canvas_name(p_canvas, p_writer, p_base, p_name)` is a `security definer` function that checks `private.can_edit`, applies the ACCT-052 guard on `name_ver`/`name_writer`, and returns the `WriteResult` shape; the core migration revoked `UPDATE` on `canvases`, so no rename path exists today. A `canvas_stats` view with `security_invoker = true` gives `loadWorld` the question count and member count (ACCT-020). Additive: the existing db tests still pass. | applied by `supabase db reset` |
| `tests/db/canvas-name.test.ts`, `tests/db/load-canvas.test.ts` | new | The rename guard (stale base refused, same writer allowed, viewer forbidden); canvas paging past 1000 items; a non-object `data` is rejected by `decodeRow`; the two `SERVER_UNIQUE_RULES` index names still exist. | `vitest` project `db` |
| **Model: pure, no I/O, no store imports** | | | |
| `lib/model/ids.ts` | new | Branded ids per scope, `ItemKind`, `ItemId<K>`, `Version`, `Readable`, `Stream`. Types only. | everything below |
| `lib/model/schema.ts` | new | Which groups each kind has and the value type of each (`GroupValues`), `GroupName`, `GroupValue`, `CellAddress`, `CellValueOf`, `CreateInit`, `ItemViews`. Domain only; no wire key appears here. Replaces `FIELD_GROUPS` as the list of group names. | `items.ts` (types), `store/*`, `model/rules.ts` |
| `lib/model/node.ts`, `edge.ts`, `doc.ts`, `slide.ts` | new | OM-001 to OM-026, OM-033 to OM-037, OM-043, OM-044 as types, plus the palette and factory style. One file per item family. | `model/schema.ts`, `model/canvas.ts`, `store/codec.ts`, `store/content.ts`, features through the barrel |
| `lib/model/canvas.ts` | new | `CanvasContent`: the immutable snapshot a feature reads. | `store/content.ts`, `store/undo.ts`, `store/session.ts`, `model/rules.ts`, features |
| `lib/model/world.ts` | new | `World`, `CanvasEntry`, `Placement`, `ViewPosture`, `Folder`, `Preferences`, the factory defaults, `firstSlot`, `renumber`, `decideLanding`. | `lib/world.ts`, `store/account.ts`, `store/changes.ts`, features |
| `lib/model/poskey.ts` | new | `between`, `byPos` (OM-041). | `store/session.ts` (`Tx.slot`), `store/content.ts` |
| `lib/model/rules.ts` | new | Structural rules the server does not run, as pure functions: `docsEmptiedBy` (DEL-027), `wouldEmptyADoc` (DEL-023), `coerceQuestionStyle`, `pairKeyOf`. | `store/session.ts`, `store/undo.ts`, `store/content.ts`, `store/codec.ts` |
| **Store** | | | |
| `lib/store/index.ts` | new | The one import path for features: model types and pure functions, `bootAccount`, `Account`, `AccountTx`, `CanvasSession`, `Tx`, `ActOptions`, `HoldTarget`, `useReadable`, `isSuperseded`, two load errors. Nothing from `items.ts`, `codec`, `replica`, `outbox`, `pending`, `undo` or `FeedSink`. | `components/*` |
| `lib/store/account.ts` | new | `bootAccount`, `Account`, `AccountTx`: the world, the one outbox, the pending store, the tab's writer id, `open` (supersede bookkeeping, then `openSession`), `resync`, `endSession`, account events. | `store/index.ts` |
| `lib/store/session.ts` | new | `openSession` (the canvas load) and `CanvasSession`, `Tx`, `act`, `hold`, `undo`/`redo`: one open canvas. Owns its replica, holds, undo stacks and live subscription. Implements `FeedSink`. Mints ids and create keys. The only file that calls `undo.ts` and the only one that routes a refusal's row back into the replica. | `store/account.ts` |
| `lib/store/replica.ts` | new | `applyRows`, `releaseHold`, `receivedVersion`: the single place a server row meets local state. Pure and immutable. | `store/session.ts`, `store/content.ts` |
| `lib/store/content.ts` | new | `assembleContent`: replica plus drafts to `CanvasContent`. The read model, derived. | `store/session.ts` |
| `lib/store/outbox.ts` | new | Debounce, one in flight per item, batching by act, backoff, the status word, `settle`, pending-store writes, `overlayPending`, `resync`. Owns the drafts. | `store/account.ts`, `store/session.ts` |
| `lib/store/changes.ts` | new | `WriteChange`, `RestoreChange`, `LocalAct`, `AccountChange`: the vocabulary of a local write. Types only. | `store/outbox.ts`, `store/undo.ts`, `store/session.ts` |
| `lib/store/pending.ts` | new | The IndexedDB pending store and its in-memory fallback (ACCT-070 to ACCT-076). No new runtime dependency: a small wrapper over IndexedDB. | `store/outbox.ts`, `store/account.ts` (lifecycle: `open`, `clear`) |
| `lib/store/undo.ts` | new | `UndoStack` and its pure transitions: `record`, `stamp`, `prune`, `planUndo`, `repoint`. | `store/session.ts` only |
| `lib/store/codec.ts` | new | The one place that knows the wire: `WIRE_GROUP_OF` (every data key to exactly one group) and the assertions that it agrees with `GroupValues`; group value to flat fields and back; row decoding with defaults; `parseRemote`; the `RemoteBatch` type. | `store/replica.ts`, `store/outbox.ts`, `store/pending.ts`, `store/live.ts`, `store/session.ts` |
| `lib/store/live.ts` | new | The `LiveFeed` and `FeedSink` ports and the Realtime adapter. The only caller of `FeedSink.receive`. A seam for NEW-72's trigger broadcast; an `AccountFeed` and presence plug in beside it. | `store/account.ts`, `store/session.ts` (the `FeedSink` type) |
| `lib/store/errors.ts` | new | `AccountLoadError`, `CanvasLoadError`, `SupersededError`, `MalformedItemError`, `IllegalEdit`, `ReadOnlyError`. | `store/*` |
| `lib/store/react.ts` | new | `useReadable` over `useSyncExternalStore`. | `store/index.ts` |
| `lib/**/*.test.ts` | new | Unit tests for the pure cores (`applyRows`, `settle`, `undo`, `assembleContent`, `rules`, `codec` round trip) and for the session with a fake client, in-memory `LiveFeed` and `fake-indexeddb`. | `vitest` project `store` |
| `vite.config.ts` | extend | A third test project, `store` (`environment: node`, `include: lib/**/*.test.ts`, `fake-indexeddb/auto`). A test file under `lib/` matches no project today. | `vitest` |
| `package.json`, `eslint.config.mjs` | extend | `fake-indexeddb` as a dev dependency; `npm test` runs `unit` and `store`. The lint rules below. | CI |

## Dependency direction

```
components/*  ->  lib/store/index.ts  ->  account.ts  ->  session.ts  ->  undo.ts      (pure)
                                              |               |        ->  content.ts -> replica.ts -> codec.ts
                                              |               |        ->  outbox.ts  -> pending.ts, changes.ts, items.ts (wire)
                                              |               |        ->  items.ts   (fetchItemRows, newId)
                                              |               +-------->   live.ts     (FeedSink type; live.ts -> codec.ts)
                                              +-> outbox.ts, pending.ts, live.ts, world.ts (loader)   errors.ts, react.ts
every store file  ->  lib/model/*  (pure; imports nothing from store/)
```

Rules that make the graph a fact rather than a habit (all enforced by `no-restricted-imports` overrides in `eslint.config.mjs`, so the build fails):

1. Nothing outside `lib/store/` imports `@/lib/items` except `tests/db/`. Nothing outside `lib/store/` imports `@/lib/store/<file>`; only `@/lib/store`.
2. `replica.ts`, `content.ts`, `codec.ts`, `outbox.ts`, `pending.ts` and `live.ts` never import `undo.ts` or `session.ts` (types included). This is INV-018: no server row and no save result has a path to an undo stack.
3. `undo.ts` imports no I/O module (not `outbox.ts`, `pending.ts`, `items.ts`, `codec.ts`). It is data in, plan out.
4. `lib/model/*` imports nothing from `lib/store/*` or `lib/items.ts` or supabase-js.
5. `FeedSink` is defined in `live.ts` and constructed in `session.ts`; nothing else builds one, and its brand makes a literal fail to compile.
6. `newId` is called in exactly three places: `Tx.create` (item ids and create keys), `AccountTx` (canvas and folder ids) and the `Outbox` constructor (the tab's writer id). A grep test in `lib/store/` fails the build on a fourth.
