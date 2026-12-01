# Synthesis note: object model and store layer

The arena skill's output note for the architect run. The design package is `usage.md`, `types.ts`, `module-map.md` and `rationale.md` in this folder; the candidates are under `candidates/`, the grounding under `grounding/`.

## Base: candidate A (opus xhigh)

Two independent scorings against the rubric in `arena-frame.md`:

| | A | B | C |
|---|---|---|---|
| Orchestrator (fable, read every file) | 17 | 15 | 17 |
| Cross-judge (opus xhigh, blind to authorship) | 17 | 8 | 14 |

Both picked A. The judge's report is `grounding/cross-judge.md`; the orchestrator's pre-judge scoring is `grounding/orchestrator-scoring.md`. The disagreement on B and C came from defects the judge found and the orchestrator had missed: B narrows ACCT-073's boot replay to the open canvas and exposes `receive(ItemRow[])` on the feature's object; C's parsed row drops `updated_by`, so COLLAB-053's deleter name and COLLAB-056's own-tab distinction cannot be expressed. Neither affected the base.

Why A: the undo check is one number per group (the highest version another writer saved, against the version the step was based on), so steps are never updated when saves land; three layers (received, unconfirmed, held) each with one writer; an outbox that outlives the canvas session; orphan adoption at replay through Web Locks; the fewest hand-synced lists.

## Fixes to the base, from the cross-judge

1. An act could have needed two writers (adopted entries keep a dead tab's writer, `save_items` takes one `p_writer` per call). Adopted slots now go out on their own under their writer; a later local change waits for that flight and goes under this tab's writer. The rationale's claim "it never needs two calls" was wrong and is gone.
2. `failureOf` moved out of `supabase.ts` (which throws at import without `VITE_SUPABASE_URL`) into a side-effect-free `lib/failure.ts`, so `items.ts`, `world.ts` and the db tests do not pull the client in.
3. The focus/grip versus bare `act` gap is closed by a runtime guard: `act` on a held group or item throws `HeldElsewhere`.
4. The `WriterId` doc comment no longer says a writer id is never reused by a new tab.
5. The CANVAS-038 reinterpretation is an owner question (rationale, open question 2).
6. The create path is stated in three rules on `GroupCodec.fallback`, and a document's `createdAt` rides in its `place` group. The `ItemBorn` concept is gone.

## Grafts

From C (sonnet xhigh):
- Supersede inside the store: one open canvas per tab; a newer `openCanvas` closes the older session and rejects its promise with `CanvasSuperseded`. Replaces the app-held `AbortController` and absorbs StrictMode's double effect.
- `CanvasView.slot(list, at)` and `slots`, so a feature never computes a position key.
- `CanvasNode` as a union on `type` (`Question | Shape`).
- The `canvas_stats` view (security invoker) for ACCT-020's question count and shared flag, in the same additive migration as `rename_canvas`.
- The db test that asserts both unique-index names still exist.

From B (fable xhigh):
- An injected `Clock` on `SyncDeps` (with an optional `feed`), so the debounce, the backoff and the DEL-027 settle window run under test without real timers.
- The two INV-018 acceptance tests, rewritten against this API in `usage.md`.

## Rejected

- C's `Tx` callback write API: ids and keys are already hidden by `create` and `view.slot`, and it would be a second write style beside `act`.
- C's undo bookkeeping (`stamp`, `prune`, `repoint`): replaced by the fence check, which needs no feedback from saves.
- B's module-constant writer id with replay-everything: a harmless double send, but it loses dead-tab adoption.
- B's feature-minted ids and feature-supplied `pairKey` (the codec derives `pairKey`).
- B's `setRole` copy of the role: the session reads it from the world.
- B's and C's overlay-time drop of doomed pending entries through a client mirror of the server's staleness test. The judge called it a second home for server policy; two runners called it the way to avoid a flash. The base keeps "the server decides" and the choice is open question 9.

## Convergence and dropouts

All three: a full keyset re-read for catch-up instead of a `ver` cursor; the field groups derived from one typed table; `save_items` and its ten db tests unchanged; an additive `rename_canvas` function because `UPDATE` on `canvases` is revoked; the writer id stored inside pending entries (against why.md's Preserve line; open question 1). No dropouts: all three candidates delivered four files and passed strict tsc.

## Fairness

Candidate A's runner reported opening `arena-frame.md`, which holds the rubric, before writing. The judge was told and checked; it found A's wording comes from the runner prompt and that A never cites INV-011, which a rubric-tuned package would. Both scorings were on the page.

## Verification (arena Phase F)

```bash
cd docs/design/object-model-store && ../../../apps/web/node_modules/.bin/tsc --strict --noEmit --target es2022 --module esnext --moduleResolution bundler --lib dom,esnext --skipLibCheck types.ts
```

Exit 0, TypeScript 5.9.3, with the usage checks and the `@ts-expect-error` negatives of `usage.md` compiled in (`usageChecks()` at the end of `types.ts`). Each candidate's `types.ts` passed the same command. No implementation was written; the db suite was not run, because nothing under `apps/web` changed.
