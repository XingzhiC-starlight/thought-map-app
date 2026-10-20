# Rationale (candidate C)

## Problem

Thought Map needs a client object model (nodes, edges, documents, blocks, canonical answers, slides, canvases, placements, folders, preferences, the world) and a store layer that saves, loads, receives and replays them, with live multi-person collaboration. The skeleton owns none of it: `loadWorld` fills a `useState` nobody reads, `saveItems` is called only by tests, and there is no canvas, no pending store, no live feed and no undo. What exists, and must be modelled exactly, is the server contract: per-item, per-field-group, version-guarded writes in one transaction; a writer id the client supplies; a one-time create key; partial acceptance by write and by group; a clean write that returns `row: null`; and a flat `data` object that the server shallow-merges and never interprets (ACCT-054).

Phase A (`how.md`, `why.md`) set constraints this design honors: saves are per field group with a base version (ACCT-012, ACCT-014); one act is one `saveItems` call (ACCT-011); ids and create keys come from 122 random bits and a create key, not the writer id, identifies a re-send (OM-035, FIX-05); the browser keeps no copy of the world, only unconfirmed changes (INV-010); loading is two-level (NEW-37); the remote-apply interface must not depend on the live transport (ACCT-055 against NEW-72); no whole-canvas rows, per-kind stores, CRDTs or Vercel data path (ACCT-056, NEW-72); schema changes only by new migration. It also flags eighteen decisions the design must make (`how.md`, "Open questions"). The table in Shape answers each.

## Usage (caller's view)

The full quickstart and the four call sites, with real TypeScript and rule IDs, are in `usage.md`. `types.ts` was derived from it, and a scratch compile of the usage code against `types.ts` (including `@ts-expect-error` negatives) passes. The shape a feature author learns:

```ts
// 1. save one field group of one item (ACCT-010..016, ACCT-052): no version, no id, no base
session.act({ label: "node text", undo: "canvas", coalesce: { key, idleMs: Infinity } },
  (tx) => tx.set(nodeId, "text", { text }));
// 2. load a canvas (ACCT-020, ACCT-027)
const session = await account.open(canvasId);          // rejects: CanvasLoadError | SupersededError
// 3. a remote change (INV-018, ACCT-018): the transport, not a feature, calls this
sink.receive(parseRemote(canvas, [payload.new]));     // RemoteBatch has no undo target and no origin
// 4. replay the pending store after a load (ACCT-070..076): App calls one function
const { account, landing } = await bootAccount({ client: supabase, user, signal });
```

Undo is `session.undo(stack)` and is recorded by passing `undo:` to `act`; nothing else in a feature touches a stack.

## Shape

### The core data structure: the cell, owned in three places

The spec makes one thing the unit of everything: one field group of one item. It is what saves and wins (ACCT-012), what carries a base version (ACCT-014), what a pending entry is keyed by (ACCT-070), what an undo step records (CANVAS-038) and what a remote hold parks (COLLAB-051). So the store is cells, held in three places, each with one owner:

| Owner | Holds, per cell | Lives |
|---|---|---|
| `Replica` (`replica.ts`) | `confirmed` (what the server last told us, with version and writer) and `incoming` (a newer remote value parked while the cell is held; its version already counts as received) | one open canvas |
| `Outbox` (`outbox.ts`) | the draft: the unconfirmed value, the version it was edited from, the version of the first unconfirmed edit | the account |
| `UndoStack` (`undo.ts`) | the before-value, after-value, `basedOn` and `saved` versions of this person's steps | one open canvas |

The screen shows `draft ?? confirmed`, derived by `assembleContent` into an immutable `CanvasContent`. Nothing is synced between the three. Received version and displayed value are therefore separate fields, which `how.md` says the held-change rule needs (COLLAB-051).

Traced against the dominant accesses, with nothing "added later":

- **Render by id, stacking, library, section lookup, answers.** `CanvasContent` has a `Map` per item family plus sorted id arrays and a `sections` index (OM-021, OM-040, OM-041, CANVAS-023, DOC-002). Structural sharing keeps an unchanged item's identity, so a React selector is a `Map.get`.
- **Edit.** `tx.set` finds the cell by `kind/id/group`, reads the shown value, records the undo entry, puts a draft in the outbox. O(1) per cell.
- **Remote row.** `applyRows` looks the item up by id and compares `row.vers[g]` with the cell's received version. A version we already know (an echo, a duplicate) is a no-op. A different writer's newer version is applied or parked. Own echoes and the user's other tabs differ only in `writer` (COLLAB-056).
- **Save.** The outbox keys by item for the one-in-flight rule and by cell for drafts and pending entries. An act links its items so the batch goes in one call (ACCT-011).
- **Undo.** Entries are keyed by cell; applicability is a version comparison against the replica.

### The four flows through the signatures

1. **Save.** `CanvasSession.act(ActOptions, fn)` builds a `LocalAct` of `WriteChange`s (`create` with every group, `set` with each group's `basedOn`, `delete`) and hands it to the account's `Outbox.submit`. The outbox owns debounce, one in flight, batching by act, the pending-entry write at the tick, `settle()` (one pure table for ACCT-013, ACCT-016, ACCT-045, ACCT-052), backoff and the status word. A version, a base, a create key and a writer id never appear on the feature side.
2. **Load.** `Account.open` supersedes the previous session, then `openSession` subscribes and buffers the feed, pages the rows with `fetchItemRows`, decodes (defaults, legacy data, ACCT-063), builds the `Replica`, lets the outbox reconcile and overlay the canvas's pending entries, and drains the buffer. The undo stacks and holds reset because they are fields of the session that just died (WS-006, CANVAS-041).
3. **Remote.** The transport calls `FeedSink.receive(RemoteBatch)`. `applyRows` is the one place a server row meets local state: load, feed, catch-up and a refusal's adopted row all go through it. A held cell parks the value in `incoming`. Deletion of a held item emits `remote-deleted` and ends the hold (COLLAB-053). `docsEmptiedBy` runs once per batch and deletes through `act({ undo: "none" })` with origin `rule` (DEL-027, NEW-61).
4. **Replay.** `bootAccount` runs ACCT-020 in order and calls `account.resync()`, the same function the `online` event and every backoff retry call: catch up the open canvas, then send queued writes (ACCT-017, ACCT-073).

### How remote and undo are kept apart, by structure

- `LocalAct` is a discriminated union on `origin`. A remote row is not an act and has no origin.
- `RestoreChange` can appear only in an act whose origin is `undo` or `redo`; `Tx` has no `restore`. A feature cannot send one (ACCT-013).
- `RemoteBatch` is branded and only `parseRemote` makes one; no function in `undo.ts` accepts one.
- `replica.ts`, `outbox.ts`, `codec.ts`, `content.ts`, `pending.ts` and `live.ts` never import `undo.ts` or `session.ts`; the import graph is lint-enforced (module-map, rule 2). INV-018 is a property of the graph.
- Undo applicability is decided at undo time from versions (CANVAS-040): `set` entries compare the replica's received version with `saved` (or `basedOn` while the save is unconfirmed); a `create` entry deletes only if every group still has the version the create got; a `delete` entry restores. After this tab's own undo, `repoint` moves the neighbouring step's `saved` only when the two steps were adjacent (`next.saved === undone.basedOn`), so an older step is not wrongly skipped by this person's own undo, and not wrongly applied over someone else's save.

### Answers to the open questions of `how.md`

| # | Decision | Where |
|---|---|---|
| 1 | The writer id is fresh per load. Each pending entry records the writer id it was made under (`madeAs`); replay sends under it, so a write that landed before its reply was lost cannot refuse itself. Entries of a tab that is still alive (Web Locks) are left to it. **This stores a writer id, which `why.md` listed under Preserve; flagged below.** | `PendingEntry`, `PendingStore.liveWriters` |
| 2 | A draft's base is the version the edit was made from. The same-writer exemption makes a follow-up after an accepted in-flight write safe; the pending entry keeps `firstBase` (ACCT-071). | `Draft` |
| 3 | While a create is in flight, edits fold into the whole item. After the answer they go out as an update based on the versions the create got. A lost reply re-sends the create with the same key and the latest values. Deleting an in-flight create sets `thenDelete`. | `ItemOutbox` |
| 4 | `WIRE_GROUP_OF` maps every data key to one group. `nodeId` rides in `form` with `kind` (the unique index reads both). `pairKey` is derived from the edge's ends at encode and travels in `ends`. `createdAt` is write-once and rides in `place`. A block's `place` writes owner and position together. Moving a section is an update of the h1's `place`, not a delete and a create. | `codec.ts`, `doc.ts` |
| 5 | Position keys are fractional-index strings with random trailing characters; inserting never rewrites another key (OM-041). They grow; see the risks. | `poskey.ts` |
| 6 | Each undo entry stores `basedOn` and `saved`; `repoint` keeps adjacent steps valid; an unconfirmed save is judged by `basedOn`; a refused write-back spends the step. | `undo.ts` |
| 7 | An act is sent as one call, and waits until none of its items has a write in flight. Items linked by shared acts form one batch. | `Outbox.submit` |
| 8 | Writes of an act land independently. A refused create returns no row; its draft is dropped and `duplicate-refused` tells the UI to jump (COLLAB-054). `prune` removes the refused cells from the undo step. | `Settlement`, `undo.prune` |
| 9 | A pending entry the server would refuse (stale base, deleted item, viewer now) is dropped before the first snapshot, so a doomed value never flashes; stale-base drops are counted. | `Outbox.overlayPending` |
| 10 | Only edits made offline or replayed count toward the toast; an online sub-second refusal does not. A refusal whose server value already equals ours does not count. | `Settlement.countsAsDiscard` |
| 11 | Web Locks tell replay which writers are alive; a tab skips their entries. Without Web Locks, every other writer is treated as dead; a double send is harmless because the same writer id is exempt. | `PendingStore.liveWriters` |
| 12 | Account records are pending entries keyed `user/account/<record>`. Folders, placement, posture and preferences are plain upserts of the merged record, so two devices can clobber unversioned fields (risk below). The canvas name is guarded on `name_ver`. | `AccountChange`, migration |
| 13 | Catch-up is the load path again: `fetchItemRows` and `applyRows(..., "catch-up")`, idempotent by version. No cursor, so no skipped late commit. | `Outbox.resync`, `FeedSink.gap` |
| 14 | `LiveFeed` is the seam; the rest of the store sees `FeedSink` only. A batch is applied as one frame. A demoted or removed member stops receiving by RLS; `access-lost` and `role-changed` come from an `AccountFeed` that plugs in beside it. | `live.ts` |
| 15 | DEL-027's check runs once per received batch and only for documents that lost a section in that batch, so a new doc awaiting its blocks and a legacy zero-section doc are never deleted. | `rules.docsEmptiedBy` |
| 16 | An edge with a missing or deleted end is hidden by the read model. The device that deletes a node deletes its arrows in the same act. A remote create racing that is left hidden (risk below). | `assembleContent` |
| 17 | The client supplies `canvases.id` at insert (`newId`). The insert policy checks only `owner_id`, so no migration is needed. | `AccountTx.createCanvas` |
| 18 | `save_canvas_name`, a new `security definer` function with the same guard on `name_ver`. | migration |

### Invariants in types

- Ids are branded per scope; `ItemId<K>` carries its kind, so `tx.set(docId, "box", ...)` and passing a `FolderId` for a `CanvasId` do not compile.
- The groups of each kind, and each group's value type, are one interface (`GroupValues`). `Tx.set`, `Tx.create`, `Draft`, `UndoEntry`, `Cell` and `DecodedItem` are mapped over it. `CreateInit<K>` requires every group, so an item is stored whole (ACCT-071); `BlockInit` drops `text` for an h1 (OM-019).
- `WIRE_GROUP_OF` (in `codec.ts`, so no wire key leaks into the model) puts each data key in exactly one group. Assertions fail the build if the kind lists or the group names disagree with `GroupValues`, or a group has no wire key. `encodeGroup` must return every key its group owns, so a shallow merge never leaves a stale key. A data key left out of the table is not a type error; the round-trip test `decode(encode(v)) == v` catches it, and the next implementation step writes it first.
- `QuestionStyle` fixes palette fill, no border and opacity 100 (OM-005, OM-006, OM-008); `Node` is a union on `type`. Because `type` and `style` win independently, the read model coerces a raced pair and never stores the repair.
- `ActOptions.undo` is required; there is no default. `RestoreChange` is reachable only from undo. `FeedSink` carries no act and no origin. `Record<string, unknown>` appears only inside `codec.ts`, `outbox.ts` and `pending.ts` as `WireFields`, and in the wire module the db tests use.

### Validation and boundaries

Wire in, domain out, at three boundaries: `decodeRow` (load and refusals; ACCT-063, defaults per ACCT-024, CLIP-011, OM-023, OM-040), `parseRemote` (the live feed; undecodable rows are logged and skipped), and `Tx` (programmer errors become `IllegalEdit`: an out-of-palette question style, a text group on an h1, a changed `createdAt`). Inside, the code trusts its types. The pure cores (`applyRows`, `applyAccepted`, `settle`, the undo functions, `assembleContent`, `docsEmptiedBy`) take values and return values; the session, outbox and account are the thin shell that holds the mutable references and the timers.

### Server

`save_items` stands unchanged. Every behavior the store needs is already there: the create key, the per-group guard with the same-writer exemption, partial acceptance, restore by the deleter, the two unique indexes. `core.sql` stands unchanged. The nine `save_items` tests and `harness.ts` stand byte for byte. The two "loading the world" tests assert the old four-preference shape and are rewritten, as their own comment predicts.

One additive migration, `20261020120000_canvas_name_and_stats.sql`, which I did not run:

```sql
-- ACCT-052: canvas-name writes use the same comparison on name_ver. UPDATE on canvases is revoked, so a
-- security definer function that checks the caller first (ACCT-053's pattern) is the only path.
create function public.save_canvas_name(p_canvas uuid, p_writer text, p_base bigint, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.canvases; v bigint;
begin
  if coalesce(p_writer, '') = '' then raise exception 'save_canvas_name needs a writer id'; end if;
  if not private.can_edit(p_canvas) then return jsonb_build_object('accepted','{}'::jsonb,'refused','[]'::jsonb,'reason','forbidden','row',null); end if;
  select * into r from public.canvases where id = p_canvas for update;
  if not found then return jsonb_build_object('accepted','{}'::jsonb,'refused','[]'::jsonb,'reason','missing','row',null); end if;
  if r.name_ver > coalesce(p_base, 0) and r.name_writer is distinct from p_writer then
    return jsonb_build_object('accepted','{}'::jsonb,'refused','["name"]'::jsonb,'reason','conflict',
      'row', jsonb_build_object('name', r.name, 'nameVer', r.name_ver, 'nameWriter', r.name_writer));
  end if;
  v := nextval('public.item_version');
  update public.canvases set name = p_name, name_ver = v, name_writer = p_writer where id = p_canvas;
  return jsonb_build_object('accepted', jsonb_build_object('name', v), 'refused','[]'::jsonb,'reason',null,'row',null);
end $$;
revoke execute on function public.save_canvas_name(uuid, text, bigint, text) from public, anon;
grant execute on function public.save_canvas_name(uuid, text, bigint, text) to authenticated;

-- ACCT-020: question count and shared flag. security_invoker keeps RLS in force.
create view public.canvas_stats with (security_invoker = true) as
select c.id as canvas_id,
  (select count(*) from public.items i where i.canvas_id = c.id and i.kind = 'node' and not i.deleted and i.data->>'type' = 'question')::int as questions,
  (select count(*) from public.members m where m.canvas_id = c.id)::int as members
from public.canvases c;
revoke all on public.canvas_stats from anon;
grant select on public.canvas_stats to authenticated;
```

It adds a function and a view and touches nothing the existing tests read, so the existing db tests still pass. The `shared` flag will also have to look at pending invites when the `invites` table exists. Live delivery (ACCT-055's publication or NEW-72's trigger broadcast) is not in this migration: `config.toml` has realtime off and no publication exists, so `live.ts` is a seam until open question 10 is answered.

### Interface depth

The surface a feature touches is `Account` (ten members), `CanvasSession` (twelve, five of them readables or ids), `Tx` (five), the ten `AccountTx` methods and `useReadable`. Hidden behind it: the debounce, one in flight and one follow-up, act batching, base versions, create keys, writer ids, the pending-store write order, refusal handling with the still-typing exception, retry backoff, echo detection, remote holds, undo version bookkeeping and the isolation of the undo stacks, the load order and the replay order. A feature coordinates one call to save a change and never needs to know a version. The cost is that `session.ts` and `outbox.ts` are large. Their size is the complexity pulled out of every caller.

### Red-flag screen (found, then fixed)

- **Information leakage.** The first sketch put the wire-key table in the model. Moved to `codec.ts`; the model has no wire key.
- **Hand-synced list.** Three kind lists (`GroupValues`, `ItemViews`, `WIRE_GROUP_OF`) and the group-to-key tables could disagree. Added compile-time assertions; negative-tested by breaking each. `FIELD_GROUPS` is deleted. The `AccountTx` methods and `AccountChange` variants are two lists of the same operations; they are bound by an exhaustive switch in the outbox, not derived. Left as is and named in the risks.
- **Importable internals.** TypeScript cannot hide a module. The barrel plus `no-restricted-imports` overrides (module-map rules 1 to 6) make an import of `items.ts`, a store file, or an upward import in the graph fail the lint step CI already runs.
- **Two ways to do one task.** One way to save (`act`), one way to apply server rows (`applyRows`), one replay function (`resync`, called by boot, `online` and retries), one place that mints ids (`Tx.create`, `AccountTx`). `Tx.set` takes a value or an updater, one method.
- **Split ownership.** Drafts only in the outbox, confirmed values only in the replica, holds only in the session, posture only in the world. The pending store mirrors the outbox's drafts, and the outbox is its only writer.
- **Pass-through.** `Account.flushForPageHide` forwards to `Outbox.flushForPageHide`. Kept so the outbox stays private. `Account.open` adds supersede bookkeeping and the WS-003 stamp over `openSession`.
- **Temporal decomposition.** No load, validate, transform, save stages. Wire knowledge is in `codec.ts` for both directions; server-state knowledge in `replica.ts`; outgoing state in `outbox.ts`; the canvas's lifetime in `session.ts`, where the load sequence belongs.
- **Shallow module.** `AccountTx` has ten methods, one per workspace operation, each doing real work (minting, ord arithmetic, patch merging). That is the surface the workspace features need, not a stage of the implementation.

## Synthesis decision

Filled in by arena.

## Tradeoffs accepted

- We accept storing a writer id inside pending entries (`madeAs`), against `why.md`'s Preserve line "minted fresh on each load and never stored", in exchange for closing the reload lost-edit risk without a second code path. It is not the tab's identity; it is the author of that edit.
- We accept a dependency on Web Locks for "is that writer's tab alive", with a fallback that treats others as dead, in exchange for replay that does not double-send under normal use.
- We accept a full refetch on every catch-up in exchange for having no cursor that can skip a late-committing low `ver` (`how.md`, Gotchas). Cost grows with canvas size.
- We accept two group tables (domain `GroupValues` and wire `WIRE_GROUP_OF`) tied by assertions, in exchange for a model that knows no wire key.
- We accept that an act waits until all its items are idle, in exchange for ACCT-011's "land together" in the busy case. A busy item delays its act's other items by one round trip.
- We accept that the read model coerces a raced question style rather than repairing it on the server, in exchange for no server rule (ACCT-054). The coercion is never written back.
- We accept `Map` copies of O(n) per change in `assembleContent` in exchange for plain immutable snapshots. It is not a missing optimization: the canvases the spec describes are hundreds to a few thousand items, and drags are held in the UI and saved at release.
- We accept that leaving a canvas drops its replica (INV-010) and re-entering refetches, in exchange for undo stacks that reset by lifetime instead of by a call someone must remember.
- We accept `createdAt` riding in the `place` group of a document, because ACCT-012 gives it none; `Tx.set` rejects a change to it.
- We accept that a refused undo write-back spends the step instead of retrying, which keeps undo from fighting a concurrent edit.
- We accept no new runtime dependency for IndexedDB (a small wrapper) in exchange for owning about a hundred lines.

## Alternatives considered

1. **A reducer with a public event bus** (`dispatch(LocalEdit | RemoteBatch | SaveResult | Tick)` over one state tree, effects interpreted outside). Remote and local would be different event types, which is attractive. It lost on interface depth: callers learn the event vocabulary, the stages of saving become public events, and one reducer couples debounce, pending, undo and holds in a single switch. This design keeps the best part, pure cores returning values (`applyRows`, `settle`, the undo functions), behind an imperative facade whose public methods are the domain's verbs.
2. **Entity objects with autosave** (`node.text = "..."`, each object owning its timer). Familiar, and shallow in the wrong place: an act across items (ACCT-011) has no owner; "one write in flight per item" and batching split across objects; undo recorded by property setters is implicit; remote writes land on the same objects, so isolation from undo is discipline. Rejected.
3. **Item-level state with the flat `data` blob and projecting groups on demand.** Fewer types, but base version, pending key and undo record all work per group, so every module would re-derive the group partition from keys. That is the information leakage the red flags name. The cell makes the partition happen once, in `codec.ts`.
4. **A saver inside each session, or one module-level singleton store.** A saver per session needs a handoff of unsent edits when the user leaves a canvas, and the world, folders and preferences need a saver anyway, giving two ways to save. A singleton makes "undo resets on canvas switch" a call someone must remember. The account-level outbox with session-level replica and stacks gives both rules by lifetime.
5. **A server that returns the full row on every write**, so the client never builds confirmed state from "sent plus accepted". It would change `save_items` and grow every reply. Not needed: `applyAccepted` builds the state from what was sent.

## Open questions and risks

1. Does the owner accept storing the writer id inside a pending entry (`madeAs`)? It reverses a line of `why.md`'s Preserve list. The alternative is to drop an entry whose group was saved by its own earlier landed write, which loses the user's newer edit and counts it as discarded.
2. Should the reload lost-edit case get its own test before building on any of this? The sequence is: the write lands, the reply is lost, the tab reloads with a newer edit pending under the old base, replay runs. I believe `madeAs` closes it but have not run it.
3. Is a full refetch on reconnect acceptable for the largest canvas you expect, or do you want a cursor with an overlap window? What is the largest canvas, in items?
4. Position keys only grow. What is the longest key you will tolerate, and may one owner act rewrite a single container's keys when a threshold is crossed, given OM-041 says an insert never rewrites another's key?
5. Folders, placement, posture and preferences are whole-record upserts, so two devices can overwrite each other's unversioned fields. Should a follow-up migration add a merging function for `view` and `preferences`, or is clobbering between your own devices acceptable?
6. `type` and `style` win independently, so Convert racing a restyle can leave a question outside the palette. The read model coerces and never repairs. Do you want one repairing write by the device that notices, or is the coercion enough?
7. ACCT-012 gives no group to `createdAt`, an edge's `pairKey` or a section's `nodeId`. This design puts `createdAt` in `place`, `pairKey` (derived) in `ends` and `nodeId` in `form`. Does ACCT-012's prose change to say so?
8. A remote create can leave an arrow whose node another person has just deleted. The read model hides it and nobody deletes it. Is garbage rows acceptable, or should the node's deleter's device sweep arrows it receives?
9. `canvas_stats` counts items per canvas on every world load and Canvases-page show. Is that acceptable at your expected canvas count, or do you want a maintained counter?
10. Which live transport wins, ACCT-055's change feed or NEW-72's trigger broadcast? The store does not care. The cost is whether a batch arrives as one frame (broadcast) or as separate events (change feed), which only changes how often DEL-027's check runs.
11. NEW-71 and NEW-72 are unmerged and unreviewed. If the schema is replaced, what stays? `GroupValues`, `Cell`, `Draft`, `UndoEntry` and the session API do not mention a column; `items.ts`, `codec.ts` and the migration do.
12. One `Account` per tab, one writer id per `Account`. Should a second tab refuse to replay at all and leave the pending store to the first, or is the Web Locks arrangement enough?

## Next implementation step

Write `lib/store/codec.ts` with `WIRE_GROUP_OF`, `encodeGroup`, `decodeGroup` and `decodeRow` plus the round-trip property test `decode(encode(v)) == v` for every group of every kind, because every other module depends on that table being right.
