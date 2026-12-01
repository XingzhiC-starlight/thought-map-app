# Rationale: object model and store layer (candidate A)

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
3. **An unconfirmed change keeps the base and the writer of the item's first unconfirmed change, and each pending entry stores that writer.** A tab holds a Web Lock named after its writer for its whole life. At replay, an entry whose lock is free belongs to a dead tab, and the replaying tab adopts it and sends it under the original writer. A send that landed but lost its reply is then that writer's own save, and the guard exempts it. That closes why.md's lost-edit risk. Entries of live tabs stay theirs (ACCT-044), which answers how.md's open question 11 without a coordination protocol. Each item keeps one writer, so it never needs two calls.
4. **The client never predicts the guard.** It sends, and the server decides. Answers are classified once, in `items.ts`, into domain `Answer`s. A refused group whose stored writer is this tab's own (or an adopted one) was beaten by this tab's earlier save, so it is re-sent on top and never counts as discarded. A refusal counts toward the ACCT-017 toast only when it happens inside a drain (a reconnect or a replay) and the server's value differs from the value sent. This makes a re-sent create idempotent for the toast too.
5. **One source for the object model.** `ItemGroups` lists kinds, groups and fields. Everything else is derived from it: `ItemOf`, `Change`, `FIELD_GROUPS`, the `SCHEMA` codec table, the wire key sets and the pending-store keys. The compiler checks that no two groups of a kind share a `data` key, that born fields overlap no group, and that no group is named `deleted`; a scratch run confirmed each check fails the build. Codecs always write every key a group owns, so the server's shallow merge replaces a group whole. The edge `ends` codec writes `pairKey`. A create omits groups equal to their fallback, which is how a section marker stores no text with no special case.
6. **The two paths differ in kind.** Ids are branded per kind, so `set(id, group, value)` checks group and value against the id. `Change` (made by features), `Restoration` (made only by undo) and `Inbound` (made only by `items.ts`, branded) are distinct types. `act` takes only `Change`, and `#receive` is private at runtime. A remote row cannot reach an undo stack, and a feature cannot restore an item, by type and not by convention (encode-lessons-in-structure, INV-018).
7. **Boundaries parse, the inside trusts.** Four modules own external shapes. `items.ts` owns the save_items JSON and item rows, `world.ts` the workspace tables, `pending.ts` the IndexedDB layout, and `supabase.ts` the classification of failures into session or retry. The first three use the same codecs (boundary-discipline). The rule names of the indexes appear only in `COLLISION_INDEXES`. Lint makes `items.ts`, `loadWorld`, `sendWorldChange` and everything under `lib/store/` except its index unreachable from feature code. A symbol-keyed `internals` property and `#private` session methods do the same inside the store's public objects.
8. **The server.** `save_items`, `core.sql` and the ten `save_items` db tests stand unchanged. One additive migration adds `rename_canvas` (security definer, an explicit `can_edit` check, the ACCT-052 comparison on `name_ver`), because `UPDATE` on `canvases` is revoked and canvas names are versioned items (ACCT-010, ACCT-052). Live delivery needs a later additive migration whose form waits on the owner's choice of transport. `LiveFeed` has an adapter for each. The two `loadWorld` tests change on purpose, to the extended `World`.

**Interface depth.** A feature touches `CanvasSession` (`act`, `focus`, `grip`, `undo`, `redo`, `view`, `subscribe`, `onRemoved`, `role`, `close`), `WorldStore` (`view`, `subscribe`, `act`), `Sync` (`state`, `subscribe`, `signOut`, `stop`), three openers, and four change constructors. Behind that surface sit the debounce, one write in flight with one follow-up, act batching and waiting, bases and writers, create keys and the create-in-flight rules, pending writes and conditional clears, orphan adoption, backoff, session halt, refusal classification, the toast count, holds and their snapshots, undo bookkeeping, the live transport, catch-up, paging, the emptied-document rule and the leave-page prompt. The engine wires `pagehide`, `beforeunload`, `online` and auth itself, so the app cannot forget them. `sync.signOut()` purges before it signs out, so a sign-out is never mistaken for a lost session.

**What it deliberately does not do.** It does not predict the version guard. It keeps no catch-up cursor and no copy of the world beyond unconfirmed changes (ACCT-007). It never rebalances position keys. It keeps no live posture or preferences. It does nothing for presence, sharing or account deletion beyond the named seams.

**Answers to Phase A's open questions** (how.md numbering). Q1: writers are fresh per tab, stored only in pending entries, and adopted through locks. Q2: the follow-up keeps the first base, which the writer exemption makes safe. Q3: if the create's answer was lost, the follow-up is a re-sent create; otherwise it is an update on the accepted versions. A delete of a never-sent create is dropped; a delete of a sent one is sent, and `missing` is the no-op. Q4: `nodeId` stays in `form`, and owner and position travel together in `place`; a section move updates `place`. Q5: base-62 fractional keys with no rebalancing. Q6: decision 2. Q7: the act waits for any item in flight. Q8: what landed stands; the outbox drops a refused create and reports a `Collision`; the emptied-document rule tidies up. Q9: entries are laid over, and the server decides. Q10: only drains count. Q11: decision 3. Q12: scope "world" with item keys per record; preferences are upserted whole (see open questions). Q13: a full re-read. Q14: adapters for both transports; the open question is the owner's. Q15: per received frame, with a settle window. Q16: the dangling arrow is hidden; see open questions. Q17: the client mints canvas ids. Q18: `rename_canvas`.

## Synthesis decision

Filled in by arena.

## Tradeoffs accepted

- We accept a full re-read of the open canvas on every catch-up (more bytes) in exchange for no cursor, no skipped late commits, and one read path for load and catch-up.
- We accept storing writer ids inside pending entries, against why.md's "never stored", in exchange for replays that a lost reply can never turn against the user's own edit.
- We accept a dependency on Web Locks (supported by every current browser) in exchange for orphan adoption with no ownership protocol. Without it, a tab replays everything and accepts a rare duplicate send.
- We accept that an act waits up to one round trip for any of its items already in flight, in exchange for its writes still landing in one transaction (ACCT-011).
- We accept that a doomed pending change shows for a moment at load and then flips to the server's value (ACCT-073 as written), in exchange for never predicting the guard on the client.
- We accept roughly a one-second window in which undoing a creation can delete an item someone else has just edited, because the server's delete has no staleness test.
- We accept a settle window of about a second before a device deletes a document that a remote act left empty (DEL-027), in exchange for never deleting a document mid-act when one act's live rows arrive in separate frames.
- We accept that a question whose style a race left outside the palette is repaired only when read, in exchange for no cross-group writes the user did not make.
- We accept that typing and gestures have their own entry points (`focus` and `grip`) beside `act`, in exchange for COLLAB-051, ACCT-016 and EDIT-081 each living in one object. A feature that types or drags through bare `act` loses the hold, the re-send on top, and typing coalescing. That is the design's one "two ways" risk, and the doc comments name it. Every other second way is closed by lint, including loading the world without replaying it (`loadWorld` is restricted outside the store).
- We accept a large `Session` class, deep rather than layered, in exchange for one place that owns everything about an open canvas.

## Alternatives considered

- **Operation log with optimistic rebase** (a Redux or Replicache-style reducer that replays pending mutations over each new server snapshot). It lost on interface depth. Every feature must add a command type to a central reducer, which grows one branch per feature (model-the-domain). The rebase it hides buys nothing here, because groups never merge: the server keeps the later save per group. Undo would need the per-group "another writer since" fact, which a log only yields by replaying.
- **Active-record item objects** (`node.setText(…)`, each object owning its save state). The surface grows by one setter per field, and each hides little. Acts that land together (ACCT-011) still need an outside coordinator. The remote path mutates the same objects that features mutate, so keeping remote changes off the undo stacks (INV-018) would rest on convention.
- **A thin store, with features calling an extended `saveItems`** (the skeleton's present direction). It has the smallest store and the shallowest interface. Every feature would have to know base versions, the debounce, pending writes and refusal handling, and ACCT-011 and ACCT-016 would be written again in each feature.
- **A local-first replica** (IndexedDB as the primary store, with a sync engine). ACCT-007, INV-010 and DROP-01 rule it out.

## Open questions and risks

1. May a pending entry keep the writer id of the tab that made it, so a replay after a reload goes out under that writer? why.md records writer ids as "never stored". This design stores them only there.
2. Is Web Locks acceptable as the signal that a tab is alive, with "replay everything" as the fallback where it is missing?
3. Is a full re-read of the open canvas acceptable as the catch-up after every reconnect, given that deleted rows accumulate forever? This design reads deleted rows as stamps only. Should deleted items ever be purged?
4. Should ACCT-012's prose put `nodeId` in the block's `form` group, as the db test already does, and should owner and position be stated as one `place` group?
5. Should online refusals ever count toward the discarded-edits toast? Here only refusals during a reconnect or a replay count.
6. Preferences are one jsonb column, so two devices that change different settings overwrite each other's. Is a whole-record upsert acceptable, or should a small `patch_preferences` function merge keys on the server? The same applies to `members.view`.
7. Do you approve the additive `rename_canvas` migration, which is security definer with an explicit `can_edit` check?
8. Which live transport: the ACCT-055 publication, or NEW-72's trigger broadcast? A broadcast per statement could deliver one act's rows together and remove the DEL-027 settle window.
9. Are embedded counts in `loadWorld` acceptable for the shared flag and the question count, or should a view or function supply them? Until invites exist, "shared" means "has another member".
10. Should a race that leaves a question's style outside the palette be repaired on read only, as here, or written back too?
11. Should `save_items` gain a guarded delete, so that undoing a creation never deletes an item another person edited a moment ago?
12. When someone deletes a node that another person's new arrow points to, should the arrow only be hidden, as here, or should a device delete it?
13. supabase-js has no keepalive option for `rpc`, so the save attempted on page hide can be cut off. Is a best-effort save acceptable, or should page hide send through `fetch` with `keepalive` directly?
14. Repeated inserts at one spot make position keys grow without bound, and OM-041 forbids rewriting other items' keys. Is unbounded growth acceptable?
15. The version guard can be bypassed by direct table writes. `save_items` runs as security invoker, so editors keep `INSERT` and `UPDATE` on `items`. Should a later migration revoke those privileges and make `save_items` security definer with its own role check?

## Next implementation step

Build `lib/model/schema.ts`'s `SCHEMA` codecs and `lib/items.ts`'s `parseItemRow`, with round-trip and default tests, and then `merge`, with idempotence and order-independence tests: every later piece stands on those two.
