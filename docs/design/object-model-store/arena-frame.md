# Arena frame: object model and store layer

The architect skill's Phase B runs the arena skill. This file is the arena's Phase A: the artifact every runner produces, the rubric the picker grades with, and the runners.

## Artifact

One candidate design package for Thought Map's client object model and store layer, in four files under the runner's own folder:

- `usage.md`: the caller's view, written first. A README-style quickstart and the four call sites the owner named, as real code a feature author would write.
- `types.ts`: the type sketch. Types, function signatures and module shapes with `not implemented` bodies and `// TODO` pseudocode. It must compile under `tsc --strict --noEmit` on its own, with no runtime behavior.
- `module-map.md`: the files the design adds, keeps, extends or replaces under `apps/web/` and `supabase/migrations/`, with one line per file on what it owns.
- `rationale.md`: one page per `references/rationale-template.md`, with "Synthesis decision" left as "Filled in by arena."

The four call sites, each citing the rule IDs it satisfies:

1. A feature saves one field group of one item (ACCT-010 to ACCT-016, ACCT-052).
2. The app loads a canvas on entry (ACCT-020, ACCT-027).
3. A remote change arrives and is applied without touching the local undo stacks (INV-018, ACCT-018).
4. After a successful load, the pending store is replayed (ACCT-070 to ACCT-076).

## Rubric

The picker scores each candidate on every criterion, 0 to 3, and compares with the cross-judge. Candidates see the task, not this rubric.

1. **Usage first.** The four call sites read as code a feature author would write, and the type sketch is derived from them. Where usage and types disagree, the candidate fixed the types. Score 0 when the usage is a paraphrase of the types.
2. **Spec coverage.** Every rule in ACCT-010 to ACCT-018, ACCT-020, ACCT-027, ACCT-052, ACCT-070 to ACCT-076, INV-010, INV-011, INV-018, CANVAS-040, CANVAS-041, COLLAB-051 to COLLAB-053 and OM-041 maps to a type, a signature, or a named invariant that cites it. A rule the design cannot honor is named as an open question, never dropped silently.
3. **Interface depth.** The surface a feature or a React component touches is small, and the debounce, the one-write-in-flight rule, the base versions, the pending-store writes, refusal handling, the retry backoff and the undo-stack isolation sit behind it. Score 0 when a caller must coordinate several calls to save one change, or must know a base version.
4. **Invariants in types.** Illegal states are unrepresentable where TypeScript can do it: ids branded per scope, item kinds and their field groups as discriminated unions derived from one source, the `save_items` wire shape private to one module, remote changes and local edits as distinct inputs so a remote change cannot reach an undo stack by type. Score 0 when `Record<string, unknown>` carries domain data through the public surface.
5. **Grounded in the skeleton.** The module map says, file by file, what the design keeps, extends or replaces in `apps/web/lib/items.ts`, `apps/web/lib/world.ts`, `apps/web/lib/supabase.ts`, `apps/web/components/App.tsx`, `apps/web/tests/db/` and the migration, and whether `save_items` and its db tests stand unchanged. Score 0 when the skeleton is not mentioned.
6. **Red flags.** The candidate passes `references/design-red-flags.md`: one owner per piece of state, one way to save, no hand-synced list (the field groups live in one place), no temporal decomposition (load, validate, save as separate stages), no importable internals. Each flag found costs a point.

## Runners

From the `architect runners` line of `~/.claude/rules/pstack-models.md`: `opus xhigh`, `fable xhigh`, `sonnet xhigh`. Three runners, one each, at standard speed. The job is a cross-cutting design, so each stays at xhigh.

| Label | Model | Output folder |
|---|---|---|
| Candidate A | opus, xhigh | `candidates/a/` |
| Candidate B | fable, xhigh | `candidates/b/` |
| Candidate C | sonnet, xhigh | `candidates/c/` |

The cross-judge sees the labels, not the models. Each runner writes only inside its own folder, so no two actors share a write target.

Cross-judge: one readonly judge from the `arena cross-judge pool` line (`opus xhigh`, `fable xhigh`, `sonnet xhigh`). All three are one family, and the parent runs on fable, so the judge runs on opus xhigh.
