# Rationale: object model and store layer

The synthesized design. Base: candidate A; the Synthesis decision section records what was grafted from B and C and what was rejected.

## Problem

The skeleton has a precise server contract and no client state at all. `save_items` guards each field group by a global version and a client-chosen writer id. It exempts the same writer, tells a re-sent create from a reused id by a create key, and answers per write: some groups accepted, some refused. It returns a row only on refusal, so on success the client must build the confirmed state from what it sent. Nothing in the browser owns state yet: `loadWorld`'s result sits unread in `App.tsx`, and only the db tests call `saveItems`. The new layer is therefore the first owner of client state. It must hold five item kinds and the world. It must save per item and group with a debounce, one write in flight, acts that land together, a pending store, a backoff, and every refusal path. It must load a canvas, apply remote rows without touching undo, and replay. Several facts make the shape non-obvious:

- Writer ids are the guard, yet a reload mints a new one. A lost reply can therefore make a replay refuse the user's own edit (why.md, Risk).
- `data` is flat and merged shallowly, so the client owns the map from fields to groups.
- An undo step and a save run on different clocks.
- The rows of one act arrive live as separate events.
- A `ver > cursor` catch-up can skip rows that commit late.
- `max_rows` truncates silently.
- Two tabs share one IndexedDB.

why.md's constraints hold throughout: saves per group with a base version, create keys, one act per call, no copy of the world, two-level loading, one list of groups, and no whole-canvas rows, per-kind stores, CRDTs or Vercel data path.

## Usage (caller's view)

`usage.md` came first, and the types were derived from it. A feature imports `@/lib/model` (ids, item types, change constructors, pure rules) and `@/lib/store` (sessions and hooks). It writes in one way:

```ts
canvas.act("canvas", [set(question.id, "style", { style: { ...question.style, fill } })]);
```

It reads with `useItem` and `useCanvasView`, holds with `focus` (typing) and `grip` (gestures), undoes with `canvas.undo(stack)`, and has three lifecycle calls: `startSync`, `openWorld` (which loads and then replays) and `openCanvas`. It never sees a version, writer, create key, pending entry or wire shape. The four call sites and the undo section in `usage.md` cite the rules each one satisfies.

## Shape

**The core data structure.** For every field group of every item of the open canvas, the store keeps three layers. Each has one writer, and they are merged at the read boundary (separate-before-serializing-shared-state):

| Layer | Holds | Only writer |
|---|---|---|
| received (`Session.#received`) | value, version, writer, and `foreignSince`, the highest version any other writer saved the group at | `#receive`, fed by the load, live rows, catch-ups and the answers to this tab's writes |
| unconfirmed (one outbox `Slot` per item) | the latest value per group, the base and writer of the item's first unconfirmed change, the create key, the deadline, the one flight | `#commit`, the single path for `act`, `Field.edit`, `Grip.commit`, undo and redo |
| held (`Session.#held`) | a snapshot of the groups being typed in or gripped | `focus` and `grip` |

What shows is unconfirmed, else held, else received. The pending store is derived from the slots at the debounce tick: one IndexedDB entry per user, scope, item and group, carrying the writer and a seq. It is never read back except at replay or when a canvas opens. An undo step entry holds the value to write back and the version its act was *based on*.

**Load-bearing decisions.**

1. **The received layer is a join.** Per group, the higher version wins, and `foreignSince` is a running maximum over other writers' versions. The merge is idempotent, commutative and associative. Versions on one row rise in commit order, because `save_items` locks the row before it calls `nextval`. So one function takes the load, live rows, catch-ups and acknowledgments, in any order and any number of times (make-operations-idempotent). That deletes three mechanisms: ordering between subscribing and reading (subscribe first, buffer, read, flush), a catch-up cursor (a catch-up is a full keyset-paged re-read, which never skips a late commit), and echo de-duplication.
2. **Undo checks one number per group.** "Someone else saved since" is decided by `foreignSince > basedOn`, not by "the group still holds the version the step saved". The two agree whenever another writer is involved. Only the first survives the user's own later undos, and its input is known when the act is made. Steps are therefore never updated when saves land, which settles how.md's open question 6 and the gotcha about different clocks (CANVAS-040, EDIT-081, EDIT-082). The server backs the check for updates. A delete has no server-side check, so undoing a creation is the one place the client decides alone.
3. **An unconfirmed change keeps the base of the item's first unconfirmed change, and each pending entry stores the writer that made it.** A tab holds a Web Lock named after its writer for its whole life. At replay, an entry whose lock is free belongs to a dead tab, and the replaying tab adopts it and sends it under the original writer. A send that landed but lost its reply is then that writer's own save, and the guard exempts it. That closes why.md's lost-edit risk. Entries of live tabs stay theirs (ACCT-044), which answers how.md's open question 11 without a coordination protocol. `save_items` takes one writer per call (core.sql:147), so an adopted slot is sent on its own under its writer and never joins this tab's acts; a change this tab then makes to that item waits for that flight, like any follow-up, and goes under this tab's writer based on the versions the adopted send got. Every call carries exactly one writer (the cross-judge caught the earlier claim that an item could keep an inherited writer inside an act).
4. **The client never predicts the guard.** It sends, and the server decides. Answers are classified once, in `items.ts`, into domain `Answer`s. A refused group whose stored writer is this tab's own (or an adopted one) was beaten by this tab's earlier save, so it is re-sent on top and never counts as discarded. A refusal counts toward the ACCT-017 toast only when it happens inside a drain (a reconnect or a replay) and the server's value differs from the value sent. This makes a re-sent create idempotent for the toast too.
5. **One source for the object model.** `ItemGroups` lists kinds, groups and fields. Everything else is derived from it: `ItemOf`, `Change`, `FIELD_GROUPS`, the `SCHEMA` codec table, the wire key sets and the pending-store keys. The compiler checks that no two groups of a kind share a `data` key and that no group is named `deleted`; a scratch run on the base confirmed each check fails the build. Codecs always write every key a group owns, so the server's shallow merge replaces a group whole. The edge `ends` codec writes `pairKey`. A document's `createdAt` rides in its `place` group, write-once, because ACCT-012 gives it no group and every wire key needs one (B and C made the same choice). The create path is stated in three rules on `GroupCodec.fallback`: the pending entry stores the item whole (ACCT-071), the wire create omits a group equal to its fallback so a section marker's row holds no text key (OM-019), and reading restores the fallback.
6. **The two paths differ in kind.** Ids are branded per kind, so `set(id, group, value)` checks group and value against the id. `Change` (made by features), `Restoration` (made only by undo) and `Inbound` (made only by `items.ts`, branded) are distinct types. `act` takes only `Change`, and `#receive` is private at runtime. A remote row cannot reach an undo stack, and a feature cannot restore an item, by type and not by convention (encode-lessons-in-structure, INV-018).
7. **Boundaries parse, the inside trusts.** Four modules own external shapes. `items.ts` owns the save_items JSON and item rows, `world.ts` the workspace tables, `pending.ts` the IndexedDB layout, and `failure.ts` the classification of failures into session or retry. `failure.ts` is side-effect free, so the db tests can import `items.ts` without `supabase.ts`, which throws at import when the Vite env vars are unset. The first three use the same codecs (boundary-discipline). The rule names of the indexes appear only in `COLLISION_INDEXES`. Lint makes `items.ts`, `loadWorld`, `sendWorldChange` and everything under `lib/store/` except its index unreachable from feature code. A symbol-keyed `internals` property and `#private` session methods do the same inside the store's public objects.
8. **The server.** `save_items`, `core.sql` and the ten `save_items` db tests stand unchanged. One additive migration adds `rename_canvas` (security definer, an explicit `can_edit` check, the ACCT-052 comparison on `name_ver`), because `UPDATE` on `canvases` is revoked and canvas names are versioned items (ACCT-010, ACCT-052), and the `canvas_stats` view for ACCT-020's question count and shared flag (graft from C). Live delivery needs a later additive migration whose form waits on the owner's choice of transport. `LiveFeed` has an adapter for each. The two `loadWorld` tests change on purpose, to the extended `World`.

**Interface depth.** A feature touches `CanvasSession` (`act`, `focus`, `grip`, `undo`, `redo`, `view`, `subscribe`, `onRemoved`, `role`, `close`), `CanvasView` (reads plus `slot` and `slots`, so no feature computes a position key; graft from C), `WorldStore` (`view`, `subscribe`, `act`), `Sync` (`state`, `subscribe`, `signOut`, `stop`), three openers, and four change constructors. Behind that surface sit the debounce, one write in flight with one follow-up, act batching and waiting, bases and writers, create keys and the create-in-flight rules, pending writes and conditional clears, orphan adoption, backoff, session halt, refusal classification, the toast count, holds and their snapshots, undo bookkeeping, the live transport, catch-up, paging, the emptied-document rule and the leave-page prompt. The engine wires `pagehide`, `beforeunload`, `online` and auth itself, so the app cannot forget them. `sync.signOut()` purges before it signs out, so a sign-out is never mistaken for a lost session.

**What it deliberately does not do.** It does not predict the version guard. It keeps no catch-up cursor and no copy of the world beyond unconfirmed changes (ACCT-007). It never rebalances position keys. It keeps no live posture or preferences. It does nothing for presence, sharing or account deletion beyond the named seams.

**Answers to Phase A's open questions** (how.md numbering). Q1: writers are fresh per tab, stored only in pending entries, and adopted through locks. Q2: the follow-up keeps the first base, which the writer exemption makes safe. Q3: if the create's answer was lost, the follow-up is a re-sent create; otherwise it is an update on the accepted versions. A delete of a never-sent create is dropped; a delete of a sent one is sent, and `missing` is the no-op. Q4: `nodeId` stays in `form`, and owner and position travel together in `place`; a section move updates `place`. Q5: base-62 fractional keys with no rebalancing. Q6: decision 2. Q7: the act waits for any item in flight. Q8: what landed stands; the outbox drops a refused create and reports a `Collision`; the emptied-document rule tidies up. Q9: entries are laid over, and the server decides. Q10: only drains count. Q11: decision 3. Q12: scope "world" with item keys per record; preferences are upserted whole (see open questions). Q13: a full re-read. Q14: adapters for both transports; the open question is the owner's. Q15: per received frame, with a settle window. Q16: the dangling arrow is hidden; see open questions. Q17: the client mints canvas ids. Q18: `rename_canvas`.

## Synthesis decision

**Base: candidate A.** The orchestrator read every candidate end to end and scored the rubric (A 17, B 15, C 17); the cross-judge, on a different model and blind to authorship, scored A 17, C 14, B 8 and recommended A. Agreement on the base confirmed the pick. The disagreement was on B and C: the judge found that B silently narrows ACCT-073's boot replay to the open canvas and makes `receive(ItemRow[])` public on the feature's object, and that C's `DecodedItem` drops `updated_by`, so COLLAB-053's deleter name and COLLAB-056's own-tab distinction are not representable. The orchestrator had scored those too leniently. A won on the simplest undo model (a step records the version it was based on and is never updated when a save lands, which B shares and C replaces with `stamp`, `prune` and `repoint` bookkeeping), on three layers with one writer each, on an outbox that outlives the session, and on orphan adoption at replay.

**Fixed in the base, from the cross-judge's findings.** (1) An act could have needed two writers: adopted slots now go out on their own under their writer, and a later local change waits and goes under this tab's. (2) `failureOf` moved from `supabase.ts` (which throws at import without env vars) to a side-effect-free `failure.ts`, so the db tests keep working. (3) The focus/grip versus bare `act` gap is closed by a runtime guard, `HeldElsewhere`. (4) The `WriterId` doc comment no longer contradicts adoption. (5) The CANVAS-038 reinterpretation is now an owner question (open question 2 below). (6) The create path is stated in three rules, and `createdAt`'s wire group is named.

**Grafted from C.** Supersede inside the store: one open canvas per tab, a newer `openCanvas` closes the older session and rejects its promise with `CanvasSuperseded`, which also absorbs StrictMode's double effect, so the app holds no `AbortController`. Position slots on the view: `view.slot(list, at)` and `slots`, so a feature asks for "last in the stack" or "after this block" and never computes a key. `CanvasNode` as a union on `type`, so a `Question` narrows without a predicate. The `canvas_stats` view for the question count and the shared flag. The db test that asserts both unique-index names still exist.

**Grafted from B.** An injected `Clock` on `SyncDeps`, so the debounce, the backoff and the DEL-027 settle window run under test without real timers. The two INV-018 acceptance tests, written against this API in usage.md.

**Rejected.** C's `Tx` callback API (ids and keys are already hidden by `create` and `view.slot`, and the callback would be a second write style beside `act`). C's undo bookkeeping (`stamp`, `prune`, `repoint`), replaced by the fence check. B's module-constant writer id with replay-everything (a harmless double send, but it loses the dead-tab adoption). B's feature-minted ids and feature-supplied `pairKey`. B and C's overlay-time drop of doomed pending entries through a client mirror of the server's staleness test: the cross-judge argued it mirrors server policy in a second place, and two candidates argued it avoids a flash of a doomed value; the base keeps "the server decides" and the choice is open question 9 below. B's `setRole` copy of the role (the base reads the role from the world).

**Convergence.** All three candidates chose a full keyset re-read for catch-up over a `ver` cursor, derived the field groups from one typed table, kept `save_items` and its ten tests unchanged, proposed an additive `rename_canvas` function because `UPDATE` on `canvases` is revoked, and stored the writer id inside pending entries against why.md's Preserve line. Each of those is strong agreement, and the last is open question 1.

**Fairness.** Candidate A's runner reported opening the rubric before writing. The judge checked whether the package reads as tuned to it and found it does not: its phrasing comes from the runner prompt, it never cites INV-011, and its distinctive moves answer the brief's demands. Both scorings were on the page.

**Verification.** The synthesized `types.ts` passes `tsc --strict --noEmit` (TypeScript 5.9.3) with the usage checks and `@ts-expect-error` negatives of usage.md compiled in. No implementation was written.

## Tradeoffs accepted

- We accept a full re-read of the open canvas on every catch-up (more bytes) in exchange for no cursor, no skipped late commits, and one read path for load and catch-up.
- We accept storing writer ids inside pending entries, against why.md's "never stored", in exchange for replays that a lost reply can never turn against the user's own edit.
- We accept a dependency on Web Locks (supported by every current browser) in exchange for orphan adoption with no ownership protocol. Without it, a tab replays everything and accepts a rare duplicate send.
- We accept that an act waits up to one round trip for any of its items already in flight, in exchange for its writes still landing in one transaction (ACCT-011).
- We accept that a doomed pending change shows for a moment at load and then flips to the server's value (ACCT-073 as written), in exchange for never predicting the guard on the client.
- We accept roughly a one-second window in which undoing a creation can delete an item someone else has just edited, because the server's delete has no staleness test.
- We accept a settle window of about a second before a device deletes a document that a remote act left empty (DEL-027), in exchange for never deleting a document mid-act when one act's live rows arrive in separate frames.
- We accept that a question whose style a race left outside the palette is repaired only when read, in exchange for no cross-group writes the user did not make.
- We accept that typing and gestures have their own entry points (`focus` and `grip`) beside `act`, in exchange for COLLAB-051, ACCT-016 and EDIT-081 each living in one object. An `act` on a held group or item throws `HeldElsewhere`, so a feature cannot bypass the hold by mistake. Every other second way is closed by lint, including loading the world without replaying it (`loadWorld` is restricted outside the store).
- We accept that an adopted pending entry is sent in its own call, under the dead tab's writer, before this tab's act may touch the item, in exchange for one writer per `save_items` call and no second code path.
- We accept a large `Session` class, deep rather than layered, in exchange for one place that owns everything about an open canvas.

## Alternatives considered

- **Operation log with optimistic rebase** (a Redux or Replicache-style reducer that replays pending mutations over each new server snapshot). It lost on interface depth. Every feature must add a command type to a central reducer, which grows one branch per feature (model-the-domain). The rebase it hides buys nothing here, because groups never merge: the server keeps the later save per group. Undo would need the per-group "another writer since" fact, which a log only yields by replaying.
- **Active-record item objects** (`node.setText(…)`, each object owning its save state). The surface grows by one setter per field, and each hides little. Acts that land together (ACCT-011) still need an outside coordinator. The remote path mutates the same objects that features mutate, so keeping remote changes off the undo stacks (INV-018) would rest on convention.
- **A thin store, with features calling an extended `saveItems`** (the skeleton's present direction). It has the smallest store and the shallowest interface. Every feature would have to know base versions, the debounce, pending writes and refusal handling, and ACCT-011 and ACCT-016 would be written again in each feature.
- **A local-first replica** (IndexedDB as the primary store, with a sync engine). ACCT-007, INV-010 and DROP-01 rule it out.

## Open questions and risks

Decided by the owner on 2026-10-20 (NEW-73): a pending entry stores the writer id that made it and replay sends under it; CANVAS-038 now reads "the version your action was based on"; a doomed pending entry is laid over and sent, and the server decides; catch-up is a full re-read with no cursor. Questions 1, 2, 4 and 9 below are closed and kept for the record.

1. Decided. A pending entry keeps the writer id of the tab that made it, and a replay after a reload goes out under that writer. All three candidates made the same call.
2. Decided. CANVAS-038 now says a step records the version the act was based on; undo skips a group when another writer's version exceeds it.
3. Is Web Locks acceptable as the signal that a tab is alive, with "replay everything" as the fallback where it is missing?
4. Decided. The catch-up is a full keyset re-read of the open canvas; deleted rows are read as stamps only. Still open: whether deleted items are ever purged once a canvas grows past tens of thousands of rows.
5. Should ACCT-012's prose put `nodeId` in the block's `form` group, as the db test already does, state owner and position as one `place` group, and give a document's `createdAt` to `place`?
6. Should online refusals ever count toward the discarded-edits toast? Here only refusals during a reconnect or a replay count.
7. Preferences are one jsonb column, so two devices that change different settings overwrite each other's. Is a whole-record upsert acceptable, or should a small `patch_preferences` function merge keys on the server? The same applies to `members.view`.
8. Do you approve the additive migration: `rename_canvas` (security definer with an explicit `can_edit` check) and the `canvas_stats` view (security invoker) for the question count and the shared flag?
9. Decided. A pending entry whose base the loaded `vers` and `writers` would refuse is laid over and sent anyway; the server decides and the value flashes for a moment. The client keeps no mirror of the staleness test.
10. Which live transport: the ACCT-055 publication, or NEW-72's trigger broadcast? A broadcast per statement could deliver one act's rows together and remove the DEL-027 settle window.
11. Should a race that leaves a question's style outside the palette be repaired on read only, as here, or written back too?
12. Should `save_items` gain a guarded delete, so that undoing a creation never deletes an item another person edited a moment ago?
13. When someone deletes a node that another person's new arrow points to, should the arrow only be hidden, as here, or should a device delete it?
14. supabase-js has no keepalive option for `rpc`, so the save attempted on page hide can be cut off. Is a best-effort save acceptable, or should page hide send through `fetch` with `keepalive` directly?
15. Repeated inserts at one spot make position keys grow without bound, and OM-041 forbids rewriting other items' keys. Is unbounded growth acceptable?
16. The version guard can be bypassed by direct table writes. `save_items` runs as security invoker, so editors keep `INSERT` and `UPDATE` on `items`. Should a later migration revoke those privileges and make `save_items` security definer with its own role check?
17. Any member can read every co-member's `members` row, posture columns included, against ACCT-026. Should a later migration split the posture columns out of `members`, or restrict them by a column-level policy?

## Next implementation step

Build `lib/model/schema.ts`'s `SCHEMA` codecs and `lib/items.ts`'s `parseItemRow`, with round-trip and default tests, and then `merge`, with idempotence and order-independence tests: every later piece stands on those two. Before any of it, the db test for the lost-reply replay (`tests/db/replay.test.ts`), because the writer-adoption decision rests on `save_items` behaving as read.
