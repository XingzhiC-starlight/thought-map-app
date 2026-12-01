# Orchestrator's Phase D scoring (written before the cross-judge returned)

Scores 0 to 3 per rubric criterion.

| Criterion | A (opus) | B (fable) | C (sonnet) |
|---|---|---|---|
| 1 Usage first | 3: four sites plus undo, usage checks compiled with @ts-expect-error negatives | 3: four sites, test-shaped examples | 3: four sites, Tx callback style, scratch compile of usage |
| 2 Spec coverage | 3: every rule mapped; all 18 open questions answered in rationale | 3: every rule mapped; open questions shorter | 3: every rule mapped; 18-question table |
| 3 Interface depth | 3: act/focus/grip/undo; feature never sees a version; `offStack` for mixed acts | 2: 16 methods on CanvasStore incl. public `receive`, `setRole`, `flush`, `resync` | 3: Tx hides ids AND position keys (`tx.slot`); Account/AccountTx |
| 4 Invariants in types | 3: ItemGroups single source, disjointness asserts, Inbound branded, Restoration not a Change, #receive private | 2: GroupValues + GROUP_FIELDS asserts; GroupState union; but `receive(ItemRow[])` public, QuestionStyle not typed, textSize: number | 3: WIRE_GROUP_OF key->group, Node union on type, CreateInit whole, RemoteBatch and FeedSink branded, undo target required |
| 5 Grounded | 3: file-by-file map; FIELD_GROUPS derived; 10 save_items tests stand | 3: every items.ts export unchanged; model imports items for vocabulary | 3: file-by-file; says "nine" save_items tests (there are ten) |
| 6 Red flags | 2: focus/grip beside act is a named "two ways"; large Session class | 2: domain (model.ts) depends on wire (items.ts); `receive` public | 2: AccountTx/AccountChange hand-synced pair (self-flagged); undo needs feedback from saves (stamp/prune/repoint) |
| Total | 17 | 15 | 17 |

Load-bearing differences:

- Undo check. A and B: the step records the version it was based on (fence); undo skips a group when the highest version by ANOTHER writer exceeds it. Steps are never touched when saves land. C: the step records `basedOn` and `saved`, is stamped when the outbox reports, pruned on partial refusal, and `repoint`ed after the user's own undo. C's is the one mechanism I would rip out: it reintroduces the clock mismatch (1 s typing step vs 350 ms save) and a feedback path from the outbox into the stacks.
- Doomed pending entries at load. B and C drop an entry whose base the loaded `vers`/`writers` would refuse, before the first render, using a mirror of the server test (B names it `wouldRefuse`). A lays everything over and lets the server decide, accepting a flash. ACCT-073 says such an entry "is dropped"; ACCT-027 says entries are laid over before render. B/C's reading avoids the flash with the same test the server runs. Graft into A.
- Position keys. C's `tx.slot(list, at)` keeps keys out of features. A and B make the feature call `keyBetween`/`positionBetween` and read the neighbours itself. Graft C's slot into A.
- Ids. A mints inside `create()` and the feature reads it off the change. C mints inside `tx.create` and returns it. B makes the feature mint. A and C fine.
- pairKey. A and C derive it in the codec from the four ends. B stores it as an EdgeEnds field the feature must compute. A/C right.
- Writer adoption at replay. A: Web Lock per writer, orphans adopted, each item keeps one writer so one call per canvas. C: `madeAs` per entry, replay one act per writer, liveWriters via Web Locks. B: module-constant writer, replay everything, accept a harmless double send under the stored writer. A's is cleanest.
- Outbox lifetime. A: per-canvas outboxes owned by the per-tab engine, outliving the session. C: one account outbox. B: saver inside the store, `detach()` lets batches drain. A and C make "leave the canvas, writes keep draining" structural.
- Catch-up. All three: full keyset re-read, no cursor. Convergence.
- Remote/undo separation. A: types plus a private method. B: module graph plus lint. C: both. All adequate; A plus C's import-graph lint rule is the strongest.
- Role. A derives from the world (one owner). C: Readable from the world. B: `setRole` copy.
- Clock injection for tests. B and C inject a Clock; A does not. Graft.

Pick: A as base. Reasons: the undo model is right and shared with B; the three-layer separation (received/unconfirmed/held) gives each piece of state one writer and the outbox outlives the session; replay adoption is the cleanest; the fewest hand-synced lists. C ties on points but its undo bookkeeping is the one piece that would be rebuilt, and that is the piece most likely to produce the Phase E "same workaround repeatedly" signal.

Fairness: A's runner reported reading the rubric before writing. Its usage and types do not read as rubric-shaped (the runner prompt already asks for interface depth and a red-flag screen); the scores above are on the page. The cross-judge was told.
