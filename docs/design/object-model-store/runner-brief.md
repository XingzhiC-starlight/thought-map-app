# Runner brief

The same brief goes to every candidate runner. The orchestrator fills in the one variable, the output folder.

---

You are one candidate runner in the architect skill's parallel design exploration (its Phase B, run through the arena skill). Read these first, in full, in this order:

1. `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/docs/harness/claude-code.md` (the Claude Code adapter for pstack skills).
2. `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/skills/architect/SKILL.md` (the workflow you are inside).
3. `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/skills/architect/references/runner-prompt.md` (your discipline; apply every bullet).
4. `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/skills/architect/references/design-red-flags.md` (screen your own design against it before you finish).
5. `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/skills/architect/references/rationale-template.md` (the shape of your rationale).
6. The principle leaf skills under `/Users/xingzhicheng/.claude/plugins/cache/cursor-plugins/pstack/0.15.27/skills/`: `principle-model-the-domain`, `principle-foundational-thinking`, `principle-type-system-discipline`, `principle-boundary-discipline`, `principle-separate-before-serializing-shared-state`, `principle-make-operations-idempotent`, `principle-laziness-protocol`, `principle-minimize-reader-load`, `principle-encode-lessons-in-structure`. Each is `<name>/SKILL.md`.

## Repository

`/Users/xingzhicheng/Desktop/System Map/.claude/worktrees/architect-object-model-e827c7`. It is a git worktree. Run every command from it and never cd into `/Users/xingzhicheng/Desktop/System Map` itself. Do not commit. Do not run `git stash`.

## Task

Design the client object model and store layer for Thought Map, a canvas app where questions mapped on a canvas compile into documents, with live multi-person collaboration. The app is a Vite, React 19, TypeScript single-page app on Supabase (supabase-js 2.118), hosted on Vercel as static files. The server side already exists as a walking skeleton: a Postgres function `save_items` that applies per-field-group, version-guarded writes in one transaction, with row-level security.

Design, as types, signatures and a module map only, with `not implemented` bodies:

- The object model: nodes, edges, documents, blocks, canonical answers, slides, canvases, placements and view posture, folders, preferences, and the world, per `thought-map-specs/specs/product/object-model.md`.
- The store layer: how a feature saves one field group of one item, how the app loads a canvas, how a remote change is applied without touching the local undo stacks, and how the pending store is replayed after a load. The owner named these four as the caller's usage to write first.

Ground the design in the existing skeleton and say, file by file, where it keeps, extends or replaces `apps/web/lib/items.ts`, `apps/web/lib/world.ts`, `apps/web/lib/supabase.ts`, `apps/web/components/App.tsx`, `apps/web/tests/db/` and `supabase/migrations/20261019120000_core.sql`. Say whether `save_items` and its db tests stand unchanged.

## Inputs

Read all of these. The specs are the contract; every rule has an ID, cite it where a type or signature honors it.

- Grounding from Phase A (read first, it is the mental model of what exists): `docs/design/object-model-store/grounding/how.md` and `docs/design/object-model-store/grounding/why.md`.
- Specs under `thought-map-specs/specs/`: `index.md` (the invariants and the glossary), `product/object-model.md`, `product/account-and-data.md` (ACCT-010 to ACCT-028, ACCT-040 to ACCT-045, ACCT-050 to ACCT-056, ACCT-060 to ACCT-076), `product/collaboration.md` (COLLAB-050 to COLLAB-056), `product/canvas.md` (CANVAS-038 to CANVAS-041), `product/documents-editing.md` (EDIT-080 to EDIT-085), `product/deletion.md` (DEL-023, DEL-027), `product/workspace.md` (WS-001, WS-006), and `_extraction-notes.md` (NEW-27 to NEW-32, NEW-36, NEW-37, NEW-61, NEW-67, NEW-71, NEW-72). The NEW and FIX entries are decided; honor them.
- The skeleton: `README.md`, `apps/web/lib/items.ts`, `apps/web/lib/world.ts`, `apps/web/lib/supabase.ts`, `apps/web/components/App.tsx`, `apps/web/components/Workspace.tsx`, `apps/web/tests/db/harness.ts`, `apps/web/tests/db/save-items.test.ts`, `apps/web/vite.config.ts`, `apps/web/tsconfig.json`, `apps/web/package.json`, `supabase/migrations/20261019120000_core.sql`.

## Scope boundaries

- Types, signatures, module map and rationale only. No implementation. Function bodies are `throw new Error("not implemented")` or `// TODO` pseudocode.
- No UI rendering, no presence (pointers, selections, carets), no sharing functions, no account deletion. Name where they would plug in if the design needs a seam, and stop there.
- The server stays as it is unless the design has a reason to change it. If you propose a migration change, say exactly what and why, and whether the existing db tests still pass.
- Do not edit anything outside your output folder.

## Output

Write exactly these four files into your output folder, `{OUTPUT_FOLDER}`:

1. `usage.md`. Written first. A README-style quickstart for a feature author, then the four call sites as real TypeScript a feature would contain, each citing the rule IDs it satisfies: (1) save one field group of one item (ACCT-010 to ACCT-016, ACCT-052); (2) load a canvas on entry (ACCT-020, ACCT-027); (3) apply a remote change without touching the local undo stacks (INV-018, ACCT-018); (4) replay the pending store after a load (ACCT-070 to ACCT-076). Also show how a feature records an undo step and how undo writes back (CANVAS-038, CANVAS-040), since the store must make the remote path and the undo path distinguishable.
2. `types.ts`. The type sketch derived from the usage. It must compile under `npx tsc --strict --noEmit --target es2022 --module esnext --moduleResolution bundler --lib dom,esnext --skipLibCheck types.ts` run from your output folder with `apps/web/node_modules` available (use `../../../../../apps/web/node_modules/.bin/tsc` if `npx` cannot find it; if neither exists yet, say so in your rationale and keep the file compilable by inspection). Doc comments state intent and invariants and cite rule IDs. Where the sketch spans several modules, use `// ---- file: apps/web/lib/<name>.ts ----` section markers inside this one file so it still compiles as one unit.
3. `module-map.md`. One table: path, status (new, keep, extend, replace, delete), what the file owns, who imports it. Cover the skeleton files named in the task and every file the design adds. Then the dependency direction between modules in one short list or diagram.
4. `rationale.md`. Per the rationale template. Leave "Synthesis decision" as the single line "Filled in by arena." In "Alternatives considered", name the whole-shape alternatives you weighed and why each lost, judged on interface depth. In "Open questions and risks", phrase each as a question for the owner.

Then screen your own package against `design-red-flags.md` and fix what it catches before you finish.

## Reply

When done, reply with: the output folder path, a ten-line summary of the shape (the core data structure, the public surface a feature touches, where the version guard and the pending store live, how remote changes are kept off the undo stacks), the alternatives you rejected and why, and the result of the tsc check (the exact command and its output, or that it could not run).

You are one of three runners, each on a different model. Produce the best design your model can make. Don't hedge against the others. Differences between candidates are the signal used to pick a base and graft. Converging on a safe-looking middle defeats the exploration.
