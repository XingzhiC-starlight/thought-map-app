# Why investigator: source control

Investigator on sonnet xhigh. Source: git history of this worktree plus GitHub PR #1 (gh, authenticated as XingzhiC-starlight). All commits are by XingzhiC-starlight with a "Co-Authored-By: Claude Opus 5.5" trailer (two spec commits, 71e5e15 and cd64bc0, say "Claude Fable 5.1"). Nothing was written or edited; the main checkout was not opened.

### What I Searched
- `git branch -a`; `git remote -v`; `git log --oneline -60`; `git log --all --format='%h %ad %D | %s'`; `git worktree list`; `git reflog -60 feat/walking-skeleton`; `git reflog show main-worktree/HEAD`; `git stash list` (empty).
- Per-file history: `git log --follow` for items.ts, world.ts, supabase.ts, App.tsx, the migration, save-items.test.ts and README.md.
- Full messages and stats for 0c63063, c87a269, 945b228, ff17ca2, 935bcf5, 8b1bdbd, 22ec390, 3b62bc5, 595e865, 5436a43, dc852fc, 880e23b, 9b34d0c, 6a14c5f, and the orphaned reflog commits ac556bf, b59f30f, b2efe7c.
- Spec history: `git log main -- account-and-data.md _extraction-notes.md` (19 commits), `git diff c48929f HEAD -- account-and-data.md`, and `git show c48929f:<spec file>` for the initial-commit state.
- Pickaxe: `git log -S` for `ACCT-056`, `one_section_per_question`, `create_key`, `FIELD_GROUPS`, `implicit flow`, `one row per canvas`, `one round of requests`, and each ACCT-012 group phrase.
- `git log --all -i --grep` for `bake`, `prototype`, `Next`, `Vite`, `one row`.
- `git log --all --name-only | grep -i prototype`; `git ls-tree -r --name-only <ref>` for every local and remote ref (no `prototypes/` in any); `git check-ignore -v prototypes/x`; `git grep -i "walking skeleton"` and `"bake-off"` at HEAD.
- `gh pr list --state all`, `gh pr view 1 --json ...`, `gh api repos/XingzhiC-starlight/thought-map-app/pulls/1/comments`, `.../issues/1/comments`, `gh issue list --state all`.
- The code comments in the target files that cite spec IDs.

### Direct Evidence Found

**A. How the code landed (it did not evolve)**
- `save_items`, `FIELD_GROUPS`, `ItemWrite`, `WriteResult`, `loadWorld` and the whole migration all landed whole in c87a269 (Mon 2026-10-19 19:38:12 -0500).
  - items.ts and the migration were never edited for design reasons after that.
  - items.ts changed once, in 595e865, where `newId = () => crypto.randomUUID()` became `newId = (): string => ...`.
  - The migration, world.ts and save-items.test.ts have exactly one commit each.
- `git log -S'FIELD_GROUPS'` returns only c87a269. `git log -S'create_key'` returns c87a269 and 9b34d0c. `git log -S'one_section_per_question'` returns c87a269 and c48929f.
- c87a269 message (full): "apps/web is a Next.js app that signs in through Supabase with the implicit flow (ACCT-005) and lands an empty account on the Canvases page (WS-002). supabase/ holds the ACCT-050 schema without invites, the ACCT-051 policies, and save_items (ACCT-052), tested against the local stack."
- The migration header (migrations/20261019120000_core.sql:1-2): "Storage schema of ACCT-050 to ACCT-052. Invites and the sharing functions of ACCT-053 arrive with sharing; live delivery (ACCT-055) arrives with the canvas."
- Migration line 142: "ACCT-052. Runs as the caller, so the policies above decide who may write." Lines 143-146 document `p_writes` and add: "'deleted' is reserved in vers and writers for the deletion stamp." That last sentence appears nowhere in the specs.
- Code comments citing the specs:
  - items.ts:3 "ACCT-012: the field groups that save, and win, independently."
  - items.ts:36-37 "`conflict`: some groups were refused under the version guard (ACCT-014). Any other string is the name of the uniqueness rule the write broke (ACCT-050)."
  - items.ts:55 "One call is one act (ACCT-011): the server applies it in one transaction."
  - items.ts:74 "OM-035: ids and create keys carry at least 122 random bits."
  - world.ts:15 "OM-032. A missing record yields factory preferences (ACCT-023); the fields that only the canvas reads arrive with the canvas."
  - world.ts:37 "ACCT-020: the workspace layer in one round of requests. Row-level security limits each query to what the signed-in user may read."
  - supabase.ts:12 "ACCT-005: the implicit flow, so a sign-in link works in whichever browser opens it."
- Circumstantial: the 5 `FIELD_GROUPS` entries match ACCT-012 as of HEAD. ACCT-012 gained its parts across spec commits: slide groups in a04e6fe, doc "place in the library" in 8261aef, doc "frame" in 48d5052, edge "bend" in a284c99. `FIELD_GROUPS` was written after all four.

**B. Why a Postgres function called from the browser (NEW-71)**
- _extraction-notes.md:204 at HEAD (the "save_items runs in Supabase's Postgres" sentence was added in 0c63063, 2026-10-19 19:26:12 -0500): "`save_items` runs in Supabase's Postgres (decided, 2026-10-19): a database function with the caller's rights, which the browser calls directly over Supabase's RPC endpoint with the signed-in user's token ([ACCT-052]). A database function gets ACCT-052's two requirements without extra work: the whole call is one transaction, and row-level security applies because the function runs as the caller. A Vercel function would add a network hop to every save and would need its own Postgres connection that impersonates the user to keep row-level security. In the bake-off, stack B's Vercel functions with their own Postgres connections ran out of the plan's 15-connection pool at 40 clients (NEW-72). Still not decided: where `delete_account()`, the sharing functions and the invitation email sender run."
- The version of NEW-71 before 0c63063, from 6a14c5f (2026-10-19 17:02:24): "Not yet decided: whether the server functions PREM-05 and PREM-09 call for (`delete_account()`, `save_items`, the sharing functions, the invitation email sender) run on Supabase or as Vercel functions."
- The same justification is in PR #1's body under "Tradeoffs": "`save_items` is a database function called over Supabase's RPC endpoint, not a Vercel function. That gives one transaction per act and row-level security as the caller, with no extra network hop."
- README.md:59 (Hosting): "`save_items` is a Postgres function in that project. The browser calls it directly with the signed-in user's token. NEW-71 in the extraction notes says why."
- ACCT-052 (account-and-data.md:197, present since c48929f): "Item writes go through one function, `save_items(canvas_id, writer_id, writes)`, running with the caller's rights so RLS applies, in one transaction per call (one act, ACCT-011)."
- PREM-09 (_extraction-notes.md:258, in c48929f): "Collaboration needs server code beyond `delete_account()`: `save_items` (the guard), four sharing functions, and an email sender for invitations... 'Supabase is the only store' still holds; 'almost no server code' no longer does."
- Precision point: the pool exhaustion measured in the bake-off concerned live streams, not saves. NEW-72 says: "With 40 live streams opened at once, 7 connected and 33 failed with HTTP 500, because each stream holds a Postgres connection and the plan's pool holds 15." The same paragraph says "Saves were a wash." NEW-71 cites the pool result as support for where `save_items` runs.

**C. Why Vercel functions with their own Postgres connections were rejected (bake-off, NEW-72)**
- _extraction-notes.md:208-216 at HEAD (the Vite revision, 5436a43, 2026-10-19 20:45:15): "The bake-off built one canvas twice against one Supabase project in us-east-1: A is Next.js with supabase-js; B is a Vite app with Vercel functions that use Supabase as plain Postgres..."
- Reasons: "(1) B could not hold its clients... Connections from closed tabs stayed open for 57 seconds to 3 minutes, and during that time a fresh two-window run on B lost every live update. (2) A's pointer stream is about twice as fast as B's... (3) A's authentication and row-level security come from the same client the sign-in screen uses; B bypasses both and would need its own authorization layer for every sharing rule. Saves were a wash."
- Caveats stated there: "Not tested: A beyond two clients, and cost." and "The bake-off changed two things at once, the framework and the path to the data, so it compares the two paths, not the two frameworks. Every win came from supabase-js in the browser."
- 5436a43 message: "The bake-off changed the framework and the path to the data at once. Every win came from supabase-js in the browser, not from Next.js, so NEW-72 now records a Vite single-page app and keeps the bake-off table."
- An earlier recording of the same bake-off is in 880e23b (see Contradictions, item 1). In it, B is "a Vite app with Vercel functions on raw Postgres (`LISTEN`/`NOTIFY` over server-sent events)". "Supabase won: the raw-Postgres stack ran out of the 15-session pool, because each open tab holds a session for its `LISTEN`, and those sessions stayed open after their tabs had gone."

**D. Why Next.js was chosen, then replaced by Vite (all on 2026-10-19)**
- 0c63063 (19:26:12) recorded NEW-72 as "The app is built with Next.js on Supabase (decided). The owner chose stack A of the bake-off". It ended: "The bake-off also found that Next.js built a fully static page, so its server layer went unused; Next.js was chosen anyway, which keeps server rendering and routes available later at the price of a larger framework."
- c87a269 (19:38:12) built the skeleton as a Next.js app.
- 595e865 (20:45:15) message: "Next.js built a fully static page, and the implicit flow keeps the session in localStorage, so its server layer could never know the user. The app is now a Vite single-page app... First-load JavaScript, gzip level 9: 121.1 KiB, down from 195.3 KiB (233.9 KiB counting a polyfill that modern browsers skip)."
  - Code changes in that commit: App.tsx loses `"use client";`; supabase.ts goes from `process.env.NEXT_PUBLIC_SUPABASE_URL` to `import.meta.env.VITE_SUPABASE_URL`; `newId` gets an explicit `: string` return type ("Without Next's global types, crypto.randomUUID() returns a narrower UUID type that leaked into the test helpers' parameters").
- NEW-72 at HEAD: "The app is a Vite single-page app on Supabase (decided, revised 2026-10-19; first recorded as Next.js on Supabase)... In the browser, supabase-js talks to Supabase for authentication (the implicit flow, [ACCT-005]), data, `save_items` and live delivery over Realtime. Vercel functions run only work that Supabase cannot do." and "Vite replaces Next.js because Next.js added nothing the app uses... The implicit flow keeps the session in the browser's localStorage, so the server never knows who the user is."
- PR #1 body: "Vite, not Next.js. The implicit flow keeps the session in localStorage, so server rendering can never know the user." and "Auth runs in the browser with supabase-js and the implicit flow, not `@supabase/ssr`. ACCT-005 needs links that work in any browser, and the code-exchange flow breaks when a mail app opens the link."
- ACCT-005 *Why* (present since c48929f): "a code-exchange flow needs the storage that requested the link, so a link opened in a mail app would fail with no recovery."
- dc852fc (20:48:59): adds apps/web/vercel.json with `Cache-Control: public, max-age=31536000, immutable` on `/assets/(.*)`.
- Reflog: the Vite switch was first committed as ac556bf and b59f30f (20:43:01), plus b2efe7c "Mark the web app's package as ES modules", then reset and recommitted as 595e865 and 5436a43.

**E. Why Vercel hosts the app (NEW-71 first half)**
- 6a14c5f (2026-10-19 17:02:24), message only "Specs: record Vercel as the app's host". It added NEW-71: "The app is hosted on Vercel (decided). The owner chose Vercel to serve the web app. Supabase stays the only store (INV-011); Vercel serves the app and holds no user data." No reason for choosing Vercel is recorded.
- README.md:55-58 at HEAD: "Vercel builds it with the Vite framework preset and serves `dist/` as static files, with no server code." and "Supabase's Vercel integration does not fit this app... Look at it again when Supabase preview branches are turned on."

**F. Why per-field-group versions and writers, and the create key (spec history, all before any code)**
- The per-group model already existed in the very first commit c48929f (2026-10-18 20:58:25), described as "the multi-person collaboration redesign (collaboration.md, components-collab.md, the per-field-group save model in account-and-data.md)".
- The collaboration premise (_extraction-notes.md:96): "The owner asked for the canvas to be redesigned for multi-person collaboration and editing, and chose: live (no reload), per-block last-save-wins for concurrent typing (no character-level merge), email invites with Editor and Viewer roles, and full presence including live pointers. Everything below follows from that; each is open to change."
- NEW-28: "The save unit is the item's field group... Different groups of one item never overwrite each other."
- NEW-29: "The version guard... PREM-03's cheap guard, generalized per field group."
- ACCT-014 *Why*: "a device that never saw a newer edit must not overwrite it — the stale-device overwrite that a whole-canvas 'latest save wins' allowed."
- The "writer" is per tab. ACCT-044: "Two tabs of the same browser are two writers, like two devices". The ACCT-050 SQL comment says "writer id (one per tab) of the last name save". FIX-05: "The key, not the writer id, identifies the re-send, because writer ids are per tab and a reload starts a new one."
- The rejected one-row-per-canvas `content` column:
  - NEW-15 (c48929f): "Storage schema proposal: three tables (folders, canvases with `content` and `view` jsonb, preferences)... Superseded by NEW-36: seven tables with membership-based RLS."
  - NEW-06: "per-record unconditional upsert... Superseded by NEW-28".
  - PREM-02: "'Latest save wins' per canvas record makes the prototype's per-item guarantees impossible... **Resolved**: the owner chose multi-person collaboration; per-canvas latest-save-wins is replaced by per-group saves (NEW-28)."
  - ACCT-056: "Alternatives considered. One row per canvas holding all its content (the earlier proposal): two people editing different answers overwrite each other, so collaboration is impossible. One table per item kind: the same guard four times and four live subscriptions per canvas, for no behavioral gain. A character-level merge (a CRDT per text field)... the owner chose per-block saves instead."
- The create key and `create_ver`:
  - 9b34d0c (2026-10-18 21:20:59), message: "Every create now carries a one-time create key (ACCT-071). save_items inserts a new id, applies a same-key re-send only to groups nobody has saved since the insert, and refuses a different-key create for an existing id as `id taken`, leaving the original row untouched (ACCT-050, ACCT-052, ACCT-073). Marks FIX-05 decided."
  - ACCT-052 *Why*: "the version guard alone lets a writer overwrite a row whose groups it saved last; a create that wrongly reused an existing id would then replace the original item, and answers have no undo or history to recover it from."
  - Before 9b34d0c, FIX-05 had listed this as an "Owner to consider a server-side backstop". It grew out of a prototype-testing bug: a pasted copy of an answered question shared the source's identity (fe6a672).
- The two partial unique indexes, `items_catch_up` and the global sequence are in the ACCT-050 SQL from c48929f. In c48929f the section index was `(canvas_id, (data->>'ownerId'), (data->>'nodeId'))`. NEW-60 / 48d5052 (2026-10-19 12:41) changed it to `(canvas_id, (data->>'nodeId'))`. The migration copies the post-NEW-60 form.
- `loadWorld`: ACCT-020 (in c48929f) "one round of requests"; NEW-37 two-level loading; c87a269's World carries only the 4 preferences fields that exist at this stage, and world.ts's comment says "the fields that only the canvas reads arrive with the canvas". App.tsx loads the world, but `Workspace` receives only `email`.

**G. Fixed versus open, as recorded**
- Recorded "decided": NEW-71 hosting on Vercel; NEW-71 `save_items` as a Postgres function called from the browser; NEW-72 Vite single-page app on Supabase, with supabase-js in the browser; FIX-05 create key (decided 2026-10-18); the collaboration premises behind NEW-28 and NEW-29 ("the owner chose..."); PREM-02 "Resolved".
- Recorded "open", "proposal" or "not decided":
  - ACCT-050 to ACCT-056 sit under "### Storage schema — PROPOSAL": "a proposal for the owner to approve or change; the behaviors above do not depend on its exact shape, only on: canvases with one owner and role-bearing members, per-member placement and posture, items saved per field group with versions, two structural uniqueness rules enforced by the server, and live delivery of saved changes to members." No commit marks the schema approved.
  - The preamble to NEW-28 to NEW-38 says "each is open to change".
  - NEW-71: where `delete_account()`, the sharing functions and the invitation email sender run is "Still not decided".
  - NEW-72: "ACCT-055 should move from the default change feed to trigger broadcasts when live delivery is built (proposed, not decided)". "Not tested: A beyond two clients, and cost."
- The `base` and `writer` model and the field-group names are written into spec rules (ACCT-012, ACCT-014), not into the "PROPOSAL" section.

**H. PR and review record**
- Only one PR exists: #1 "feat(web): add the walking skeleton on Vite and Supabase" (head feat/walking-skeleton, base main, created 2026-10-20T00:46:23Z, OPEN, no reviews, no review comments). The only comment is the Vercel bot's deployment notice. No issues.
- PR body opens: "The stack is decided. The app is a Vite single-page app on Supabase, served by Vercel as static files." Scope: "Out: the canvas, creating a canvas..., the view toggle, the save-status word, the pending store, sharing, live delivery, and `Delete account…`." It says 12 db tests passed locally and against the hosted project.

### Indirect / Circumstantial Evidence
- `prototypes/` exists in the main checkout only. 0c63063 message: "Ignore prototypes/: the bake-off is throwaway, holds a live database password in an env file, and its result now lives in the notes." No ref tracks any `prototypes/` file. The bake-off code and raw data are not in git.
- The migration is a near-verbatim implementation of the ACCT-050/051/052 text, plus additions not in the spec text: the `private` schema; `is_member`/`can_edit` as security-definer helpers so the members policy cannot recurse; the `canvases_add_owner` trigger; column-level grants on `members`; `revoke delete on public.items`; per-write sub-transactions via `begin ... exception ... end`. Only code comments explain these.
- The migration has 5 tables. ACCT-050 says "Seven tables" but its SQL lists 6. The migration omits `invites`, per c87a269 "ACCT-050 schema without invites".
- The test harness signs real users in and uses the secret key only to add members (harness.ts:58). CI runs `npm run test:db` against the local Supabase stack.
- Timeline of 2026-10-19 (-0500): 17:02 NEW-71 Vercel; 17:55 880e23b (separate branch); 19:26 NEW-72 as Next.js; 19:38 skeleton in Next.js; 20:28 env var README; 20:45 Vite switch; 20:48 vercel.json cache headers.

### Contradictions
1. Two sibling versions of NEW-72 exist and were never merged. 880e23b (2026-10-19 17:55:54) is on branch `claude/realtime-broadcast-from-db` (worktree `frosty-tu-ebac60`), not on origin, not in PR #1. Its parent is 6a14c5f, the same parent as 0c63063. It states: "NEW-72 — The client is a Vite single-page app, and saved rows travel as broadcasts from the database (proposed, awaiting the owner's confirmation)". 0c63063, 91 minutes later on another branch, recorded "Next.js on Supabase (decided)". HEAD's NEW-72 is Vite again and still says the trigger broadcast is "proposed, not decided". 880e23b also rewrote ACCT-055/ACCT-056 and index.md; those rewrites are not in HEAD. HEAD's ACCT-055 still says the tables are "in the realtime publication".
2. At HEAD, NEW-72 says the web app is a Vite SPA and ACCT-055 describes postgres_changes publication delivery. NEW-72 itself says ACCT-055 "should move" to trigger broadcasts.
3. NEW-72's claim that the owner chose Next.js appears only in 0c63063's version. HEAD's revised text and the 595e865/5436a43 messages never say whether the owner approved the reversal. They give only technical reasons.
4. NEW-71 cites the connection-pool exhaustion as a reason against Vercel save functions. NEW-72 attributes that exhaustion to long-lived live streams and says saves were "a wash" on latency.
5. ACCT-050 says "Seven tables" but lists six, and the migration has five.
6. README.md and NEW-72 call the current app "the walking skeleton", but the spec set never defines the term.

### Gaps
- No record of why Vercel was chosen as the host.
- No record of the owner's approval of the ACCT-050 schema, or of the reversal from Next.js to Vite.
- The bake-off data, prototype code and the 120.9 vs 233.5 KiB comparison are only in the untracked `prototypes/` of the main checkout, not opened.
- No PR review thread, issue or comment records any discussion. PR #1 is open and unreviewed.
- git does not show how the sub-hour Next.js to Vite reversal was decided.
- The earlier one-row-per-canvas design (NEW-15, "the earlier proposal" in ACCT-056) exists only as prose.
- No bake-off measurement was verified against a primary source.

### Additional Leads
- The `claude/realtime-broadcast-from-db` worktree at `/Users/xingzhicheng/Desktop/System Map/.claude/worktrees/frosty-tu-ebac60` (commit 880e23b): the earliest recording of the bake-off conclusion.
- Session transcripts for 2026-10-19 around 17:55, 19:26 and 20:43.
- The untracked `prototypes/` folder in the main checkout (holds a live DB password).
- The owner's brief (quoted in PREM-05/PREM-09) is outside git.
- PR #1: https://github.com/XingzhiC-starlight/thought-map-app/pull/1.
