# Cross-judge report: object model and store layer, candidates A, B and C

Judge on opus xhigh, read-only, seeing candidates by label. It was told that candidate A's runner reported opening the rubric before writing.

## Method
I read the arena frame, the runner brief, how.md, why.md, design-red-flags.md and runner-prompt.md. I read the skeleton files: items.ts, world.ts, supabase.ts, App.tsx, harness.ts, save-items.test.ts, the core migration, tsconfig.json and vite.config.ts. I read the cited spec rules and all four files of each candidate in full.

I ran the brief's tsc command from each candidate folder. All three `types.ts` files exit 0 under `--strict --noEmit`.

## Fairness check on A
A does not read as tuned to the rubric.
- Its rubric-like phrases also appear in C, which did not open the rubric. "Where they disagreed, the types were changed" comes from runner-prompt.md. "Branded ids per scope" and "isolation of the undo stacks" also appear in C.
- A package tuned to the rubric would map every rule in the rubric's list. A never cites INV-011. It cites INV-018, CANVAS-041 and COLLAB-052 only in prose, never in types.ts.
- Its compiled `usageChecks()` with `@ts-expect-error` negatives answers the brief's own demand that the remote path and the undo path be distinguishable. B and C answer the same demand.

I scored what is on the page.

## Scores

### Candidate A: 17 of 18

**1. Usage first: 3.** The call sites are real feature code: `FillSwatches`, `SectionHeader`, `useResize`, the App boot and `useUndoKeys`. Each cites its rules. types.ts ends with `usageChecks()` (types.ts:1435-1467), which compiles the call sites, including negatives. No feature-side call disagrees with the types. Only the internal store pseudocode names undeclared members (`this.locks`, `this.drains`).

**2. Spec coverage: 3.** Every listed rule maps to a symbol: ACCT-010 to ACCT-017 are the slot rules (types.ts:1009-1025); ACCT-070 to ACCT-076 are `PendingEntry`, `SentMark` and `durable`; ACCT-073 for every canvas at boot is `openWorld` then `replay` (usage.md:284-313); COLLAB-051 to COLLAB-053 are `focus`, `grip`, `Loss` and `Removal.fromYou`; OM-041 is position.ts. INV-011 is never cited, but its three clauses are ACCT-010, ACCT-014 and ACCT-018, which A cites throughout. B and C share the same gap. The CANVAS-038 reinterpretation (`basedOn` instead of the saved version) is argued in rationale decision 2. It is not posed to the owner as a question.

**3. Interface depth: 3.** A feature saves with one call: `canvas.act(stack, [set(id, group, value)])`. It never sees a version, a writer or a create key. `startSync` wires `pagehide`, `beforeunload`, `online` and auth itself (types.ts:933-941), so the App cannot forget them. `Field` binds the hold, the ACCT-016 re-send and EDIT-081 coalescing into one object.

**4. Invariants in types: 3.** `ItemGroups` (types.ts:202) is the single source. `ItemOf`, `Change`, `FIELD_GROUPS`, the `Schema` codec table and the wire key sets all derive from it. Compile-time asserts reject overlapping keys and a group named `deleted` (types.ts:323-325). `Inbound` carries a unique-symbol brand only items.ts can mint (types.ts:684-696). `Change`, `Restoration` and `Inbound` are distinct types, so a received row cannot reach `act` or a stack. The save_items wire shape lives only in items.ts. `sendAct` encodes and classifies there.

**5. Grounded in the skeleton: 3.** The module map covers every named file, with keep, extend or new for each. It states that the ten save_items tests stand because items.ts keeps `saveItems`, `newId` and `ItemWrite`. It states that the two loadWorld tests change on purpose. It keeps `loadWorld(client, userId: string)` explicitly so the db tests still type-check. It names the correct `eslint.config.mjs`. One defect, listed below: items.ts and world.ts now import supabase.ts.

**6. Red flags: 2.** One flag: two ways to save. `focus` and `grip` sit beside `act`. A feature that types through bare `act` silently loses the hold and the ACCT-016 re-send. A names this itself (rationale.md:70). Ownership is clean otherwise. `role()` reads the world entry and never copies it. Each of the three layers has one writer. The internals are lint-gated and `#private`.

### Candidate B: 8 of 18

**1. Usage first: 2.** The call sites are real code: `beginMove`/`endMove`, `onBodyInput`, `placeQuestion`, `enterCanvas`, `onUndo` and two store tests. Call site 2 types `leaveCanvas(..., view: View)`. `View` lives in `@/lib/world`, which B's own lint forbids components to import, and index.ts does not re-export it. Call sites 3 and 4 use `this.deps`, which `CanvasStore` does not declare. B says usage wins but did not fix the types.

**2. Spec coverage: 1.** ACCT-073 is narrowed silently: `WorldStore.load` replays only world-scoped and placement entries (types.ts:1209-1210); `CanvasStore.sync` replays only entries whose scope is that canvas (types.ts:1101). So item entries for canvases not opened this visit are never sent at boot, against ACCT-020. The status word can read SAVED while the store is non-empty, against ACCT-072. Sign out (ACCT-031) can then skip its warning. INV-010 and INV-011 are never cited. ACCT-070's per item-and-group key becomes one record per item. B names this as a tradeoff but not as an owner question.

**3. Interface depth: 2.** Features save in one call without a base. The public `CanvasStore` exposes sixteen methods, including `receive(rows: ItemRow[])`, `resync`, `setRole` and `unsafeToLeave`. The App constructs stores with `writer`, `pending` and `feed` deps and wires `online`, `visibilitychange`, `beforeunload` and auth itself. `WorldStore` adds about twenty methods.

**4. Invariants in types: 1.** `CanvasStore.receive` (types.ts:1180) is public on the feature's object. It takes the wire `ItemRow`, whose `data` is `Fields = Record<string, unknown>` (types.ts:40). A literal reading of the rubric's floor gives 0 here. The rest is strong. `GroupState` is a tagged union (`clean | dirty | held`), item ids are branded per kind, and three group lists are cross-checked at compile time (types.ts:226-255). The wire shape is known in items.ts, cells.ts (`writeFor` returns `ItemWrite`), saver.ts and the public facade.

**5. Grounded in the skeleton: 2.** The map covers every file and says save_items and its ten tests stand. It claims the moved loadWorld tests "change only in the expected literal". But `loadWorld` now takes a branded `UserId` (types.ts:507). `TestUser.id` is a plain string (harness.ts:34), and tsconfig includes tests, so `npm run typecheck` fails. It names `eslint.config.js`; the file is `eslint.config.mjs`. It drops the members `user_id` filter that how.md lists as Keep. It flags the posture-column risk only in its last bullet.

**6. Red flags: 0.** Three flags. **Split ownership:** the role is copied into `CanvasStore` through `StoreDeps.role` and `setRole` while `WorldStore` owns it. **Importable internals:** the remote-apply entry `receive` is public "for the feed and the tests" (rationale.md:38). The feed only needs a closure. **Information leakage:** `WorldStore` re-implements the debounce, pending and status lane beside `Saver`: it imports only `Clock` and `SaveStatus`. `wouldRefuse` mirrors the SQL staleness test (core.sql:227-228) in a second place.

### Candidate C: 14 of 18

**1. Usage first: 2.** The call sites are real and well cited: `NodeTextEditor`, drag, `addQuestion`, `CanvasRoute`, the boot and the keyboard. `bootAccount` returns a `landing` that already holds an opened `CanvasSession` (types.ts:1227). Call site 2's `CanvasRoute` always calls `account.open(canvasId)`, which supersedes and closes that session and loads again. usage.md:229 says a write from the user's other tab is "never an effect". The types cannot express that (see criterion 2).

**2. Spec coverage: 2.** Coverage is otherwise thorough. INV-010 and INV-018 are cited in types.ts. ACCT-073 boot replay goes through `resync`. The parsed row type `DecodedItem` (types.ts:591-600) does not carry `updated_by`. `RemoteDeletion.by` and `HoldEnded.by` are only `WriterId`s (types.ts:667, 1078). So COLLAB-053's `<name>` cannot be resolved for an absent deleter. The user's own other tab cannot be told apart from another person, which COLLAB-056 needs. C hands name resolution to presence (types.ts:1172), which is out of scope, and asks no owner question. INV-011 is uncited.

**3. Interface depth: 3.** `session.act(opts, tx => tx.set(...))` hides debounce, flight, bases, create keys, pending writes, refusals, backoff and undo isolation. `Tx.get` lets an act read its own writes and `Tx.slot` picks position keys. `bootAccount` is one call for load, landing and replay. Minor leaks: the App must wire `online`, `pagehide` and `beforeunload` to account methods (usage.md:302-309); typing needs `hold`, a `coalesce.idleMs` value, `closeStep` and `release` from the feature.

**4. Invariants in types: 2.** These are strong: `RemoteBatch` and `FeedSink` carry brands; `LocalAct` is a union on `origin`, so a `restore` is reachable only from undo or redo; `CreateInit` requires every group, and `BlockInit` drops text for an h1; `Node` is a discriminated union on `type`. Two group tables exist, `GroupValues` and `WIRE_GROUP_OF`. The asserts (types.ts:567-576) check group names but not that each value key has a wire key. C admits that only a round-trip test catches a missing key (rationale.md:91). The wire is known in items.ts, codec.ts, outbox.ts (`settle` on `WriteResult`) and pending.ts.

**5. Grounded in the skeleton: 3.** The map covers every file, keeps `loadWorld(client, userId: string)` and the `user_id` filter, and shows the migration SQL. It notes correctly that the canvases insert policy checks only `owner_id`, so client-minted canvas ids need no migration. Two factual slips: it says "nine save_items tests"; there are ten (save-items.test.ts:63-184). It says the loadWorld tests' "own comment predicts" their rewrite; the test file has no such comment.

**6. Red flags: 2.** One flag: a hand-synced list. `WIRE_GROUP_OF` key coverage against the group value types is not build-checked. Clean otherwise: there is one outbox for items and records, so there is one way to save; the session reads the role as a `Readable` from the world; the pass-through `flushForPageHide` is named and justified.

## Totals
- A: 17.
- C: 14.
- B: 8.

## Recommended base: Candidate A
A future maintainer can extend A most easily without breaking the spec's invariants. One `ItemGroups` interface drives the item types, the change constructors, the codecs, the wire key sets and the pending keys. The wire shape is confined to items.ts. The engine owns its own lifecycle events. The remote path is a distinct branded type behind a `#private` method.

### Flaws in A that a graft or a redesign must fix
1. **An act can need two writers.** Slots inherit the writer of the item's first unconfirmed change (types.ts:1011, 1049), and adopted orphan entries keep their old writer. `save_items` takes one `p_writer` per call (core.sql:147), and `sendAct` takes one writer. So an act touching an adopted item and a fresh item cannot go out as one call. Rationale.md:43 says "it never needs two calls", which is wrong. A fix: drain adopted slots under their own writer first, then rebase later changes under this tab's writer.
2. **The db tests now import supabase.ts.** items.ts and world.ts import `failureOf` from supabase.ts (module-map.md:58-59). supabase.ts throws at import when `VITE_SUPABASE_URL` is unset (supabase.ts:6-10). The db suite would then need env vars it does not need today, and the harness's hosted path sets only `SUPABASE_URL`. Move `failureOf` to a module with no side effects.
3. **Two ways to save.** Close the `focus`/`grip` versus bare `act` gap with a lint or runtime guard, or with a single entry.
4. **One doc comment contradicts the design.** `WriterId`'s comment says "never reused by a new tab" (types.ts:45-50), yet replay sends adopted entries under the dead tab's id.
5. **One reinterpretation needs an owner decision.** Pose the CANVAS-038 change (record `basedOn` instead of the saved version) as an owner question.
6. **The create path needs two clarifications.** A create omits groups equal to their fallback. ACCT-071 and ACCT-052 say the item is stored whole. Separately, A must say which wire group carries a doc's born `createdAt`.

### Grafts from C
1. **Supersede inside the store.** C's `account.open` keeps one open canvas per tab, and a newer open rejects the older with `SupersededError`/`isSuperseded`. This replaces A's App-held `AbortController` in `enter()` and handles StrictMode inside the store.
2. **A `canvas_stats` view and an index-name test.** C's `security_invoker` view answers A's open question 9 on the question count and the shared flag. Add C's db test that asserts both unique-index names still exist.

### Grafts from B
1. **An injected `Clock`.** B's `Clock` (types.ts:946) belongs in A's `SyncDeps`, so the debounce, the backoff and the DEL-027 settle window are testable without real timers.
2. **The INV-018 acceptance test.** B's store test, "a received row never enters or clears the undo stacks" (usage.md:149-160), plus its held-group release test.

Do not graft the overlay-time drop of doomed pending entries (B's `wouldRefuse`, C's `overlayPending`). It mirrors server policy in a second place. A's choice to let the server decide is the cleaner boundary.

## Where usage.md and types.ts disagree
- **A.** No feature-side disagreement. The internal pseudocode names undeclared engine members. The `WriterId` comment conflicts with orphan adoption.
- **B.** `View` is used in call site 2, but lint forbids importing it and it is not re-exported. `this.deps` does not exist on `CanvasStore`. usage.md:19 says the file that owns the stacks is not imported by the file that applies rows. But `CanvasStore.receive` in index.ts is the entry for rows and holds `this.stacks`. Only cells.ts is stack-free.
- **C.** `Booted.landing` carries an opened session that `CanvasRoute` re-opens. usage.md:229's "never an effect" for the user's own other tab cannot be decided from `WriterId`-only types.

## Rules dropped silently
- **All three:** INV-011 is never cited.
- **B:** INV-010 is never cited. ACCT-073 and ACCT-020's boot send are narrowed to the open canvas, with knock-on effects on ACCT-072 and ACCT-031.
- **C:** COLLAB-053's deleter name and COLLAB-056's no toast for your own acts are not representable, and no owner question is asked.
- **A:** None beyond INV-011.

## Rationale claims contradicted by the skeleton or the specs
- **A.** "Each item keeps one writer, so it never needs two calls" fails because `save_items` takes one writer per call (core.sql:147). The db tests "stand unchanged" in their text, but now import supabase.ts, which throws without env vars (supabase.ts:6-10).
- **B.** `fetchCanvasRows` pages "order by ver, .range". Every accepted write raises `ver` (core.sql:246), so offset pages shift mid-read. An unchanged row can be skipped, and the live feed will not redeliver it. This contradicts "no cursor can skip a row". "Assertions change only in the expected literal" is false under the branded `UserId` (harness.ts:34, tsconfig includes tests). `eslint.config.js` should be `eslint.config.mjs`.
- **C.** "Nine save_items tests" should be ten. The loadWorld tests have no comment that predicts their rewrite.
- **All three** store the writer id in pending entries. That runs against why.md's Preserve line, and each names it as an owner question.
