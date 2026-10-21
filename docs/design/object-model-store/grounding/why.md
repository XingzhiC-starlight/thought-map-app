# Why the skeleton's data layer has its shape

Output of the pstack `why` skill: one source-control investigator (sonnet xhigh, report in `explorers/why-source-control.md`), one synthesizer (opus xhigh). Confidence language is the synthesizer's and was not rewritten.

### The Question

Why does the walking skeleton's data layer look the way it does? That covers the browser-called `save_items` with per-group versions and writers, the create key, `FIELD_GROUPS`, `ItemWrite`/`WriteResult`, `loadWorld`, and the Vite SPA on Supabase. What forces shaped each one, what was rejected, and which choices are recorded as fixed and which as open?

### The Code in Question

- `apps/web/lib/items.ts` (FIELD_GROUPS, ItemWrite, WriteResult, RefusalReason, saveItems, newId), `apps/web/lib/world.ts` (loadWorld, World, Preferences), `apps/web/lib/supabase.ts`, `apps/web/components/App.tsx`.
- `supabase/migrations/20261019120000_core.sql` (items table at 42-60; save_items at 142-289), `apps/web/tests/db/save-items.test.ts`.
- Short names used below: "notes" is `thought-map-specs/specs/_extraction-notes.md` and "acct" is `thought-map-specs/specs/product/account-and-data.md`.

### What We Found

**How the code arrived**
- **[Direct]** All of it landed at once in c87a269 (2026-10-19 19:38) as a build of spec text that already existed. The commit message says it holds "the ACCT-050 schema without invites, the ACCT-051 policies, and save_items (ACCT-052)". The migration header (core.sql:1-2) says the same. The design reasons live in the specs, not in the code's history.

**Per-group versions and writers**
- **[Direct]** The owner asked for live multi-person editing and chose "per-block last-save-wins for concurrent typing (no character-level merge)" (notes:96). That section also says "each is open to change".
- **[Direct]** Because of that, the save unit is the item's field group (NEW-28, notes:98), checked by a per-group version guard (NEW-29, notes:100; ACCT-014, acct:60). The guard is PREM-03's fix for a device that sits open and overwrites newer edits (notes:246).
- **[Direct]** A writer is one tab. "Two tabs of the same browser are two writers" (ACCT-044, acct:89). A group is refused only when the stored version is newer *and* a different writer saved it (ACCT-052, acct:197).

**Create key**
- **[Direct]** The create key came from a bug: a pasted copy of a question shared the original's identity (FIX-05, notes:290; commit 9b34d0c, 2026-10-18).
- **[Direct]** The key, not the writer id, identifies a re-sent create, "because writer ids are per tab and a reload starts a new one" (FIX-05).

**The one-row-per-canvas design (rejected)**
- **[Direct]** Rejected because "two people editing different answers overwrite each other, so collaboration is impossible" (ACCT-056, acct:206).
- **[Direct]** The same entry also rejects one table per item kind ("the same guard four times and four live subscriptions") and a per-field CRDT, which the owner turned down.
- **[Direct]** The record of its replacement: NEW-15 (notes:65) and NEW-06 (notes:47) are marked superseded, and PREM-02 is "Resolved" (notes:244).

**save_items runs inside Postgres, called by the browser**
- **[Direct]** A database function meets ACCT-052's two needs "without extra work": one transaction per call, and row-level security because it runs as the caller (NEW-71, notes:204). A Vercel function would add a network hop and need its own connection that pretends to be the user. PR #1 "Tradeoffs" gives the same reasons.

**Vercel functions with their own Postgres connections (rejected)**
- **[Direct]** NEW-72 (notes:216) gives three reasons:
  1. B could not hold its clients. With 40 streams, 33 failed against a 15-connection pool, and connections from closed tabs stayed open for up to 3 minutes.
  2. A's pointer stream was about twice as fast.
  3. B bypasses auth and row-level security, so it would need its own authorization layer.
- **[Direct]** NEW-72 also says "Saves were a wash." It notes the test compared data paths, not frameworks, and that "A beyond two clients, and cost" were not tested.

**Next.js, then Vite**
- **[Direct]** 0c63063 (19:26) recorded "Next.js on Supabase (decided). The owner chose stack A".
- **[Direct]** 595e865 (20:45, 79 minutes later) replaced it with Vite. The reasons: the Next.js build was fully static; the implicit flow keeps the session in localStorage, "so its server layer could never know the user"; first-load JavaScript was 121.1 KiB instead of 195.3 KiB.
- **[Direct]** The implicit flow itself comes from ACCT-005: a code-exchange link fails when a mail app opens it (PR #1).

**FIELD_GROUPS, ItemWrite / WriteResult, loadWorld**
- **[Direct]** `FIELD_GROUPS` copies ACCT-012's group list (items.ts:3; acct:56).
- **[Direct]** `WriteResult` follows ACCT-052's reply contract: accepted versions per write and, for refused groups, the current row (acct:197).
- **[Direct]** ACCT-054 says the server "never interprets text, styles, positions or posture" (acct:202). So the meaning of each group lives in the client.
- **[Direct]** `loadWorld` puts ACCT-020's "one round of requests" (acct:32) inside NEW-37's two-level loading (notes:116). Fields that only the canvas reads are deferred on purpose (world.ts:15).
- **[Direct]** PR #1 lists as out of scope: the pending store, sharing, live delivery and the canvas.

**What is recorded as fixed and what as open**
- **[Direct]** Recorded as decided: Vercel as host (NEW-71); save_items inside Postgres (NEW-71); the Vite SPA with supabase-js in the browser (NEW-72); the create key (FIX-05); the per-group premise, chosen by the owner but "open to change".
- **[Direct]** The table layout is open. ACCT-050 to ACCT-056 sit under a "Storage schema PROPOSAL" heading "for the owner to approve or change" (acct:121-123). The behaviors depend only on five invariants:
  1. canvases with one owner and members who carry roles;
  2. each member's own placement and posture;
  3. items saved per field group with versions;
  4. two uniqueness rules enforced by the server;
  5. live delivery of saved changes to members.
- **[Direct]** Other open items: NEW-36 is "Marked PROPOSAL" (notes:114); moving live delivery to trigger broadcasts is "proposed, not decided" (notes:216); where the sharing functions and `delete_account()` run is "Still not decided" (notes:204).
- **[Direct]** The decided records exist only on PR #1's unmerged branch. `main` is still at 6a14c5f, where NEW-71 says where save_items runs is not yet decided. PR #1 is open and has no reviews.
- **[Direct]** The hosted project "hold[s] no user data" (PR #1). The README says "Never edit a migration that the hosted project has already applied."

### What We Can Reasonably Infer

- **[Inferred]** The exception that lets the same writer save over its own newer version likely exists so a tab's own retries and follow-ups are not refused by its earlier saves. Reasoning: ACCT-041 (acct:83) says retries carry "original base versions". ACCT-071 (acct:98) keeps "the base version of the first unconfirmed change". Without the exception, both would refuse themselves.
- **[Inferred]** The pool result looks like weak support for where save_items runs. Reasoning: NEW-72 ties the exhaustion to long-lived streams and calls saves "a wash". NEW-71's first reason, transaction plus row-level security, stands without it.
- **[Inferred]** The missing parts of `CanvasEntry` look like scope cuts, not design choices. The missing parts are the shared flag, the question count, `last_opened` and `view`, plus invite claiming and pending replay. Reasoning: ACCT-020 requires all of them, and PR #1's out-of-scope list covers sharing and the pending store.

### Competing Hypotheses

- **Hypothesis:** The owner approved the switch from Next.js to Vite.
  - **Evidence for:** PR #1 opens "The stack is decided."
  - **Evidence against or missing:** 0c63063 names the owner as the one who chose Next.js. The revised NEW-72, 595e865 and 5436a43 give only technical reasons and name no approval. The PR has no review.
- **Hypothesis:** The Vite switch is an agent revision that still waits for the owner's review.
  - **Evidence for:** Every commit is co-authored by Claude, the switch happened within 79 minutes, and the PR is unreviewed.
  - **Evidence against or missing:** No record contradicts "decided".

### What We Don't Know

- Why Vercel was chosen. 6a14c5f records the choice with no reason.
- Whether the owner approved the ACCT-050 schema or the Vite switch. We searched the commits, PR #1's comments and reviews, and GitHub Issues, and found nothing.
- Whether the bake-off numbers are right. The raw data sits only in the untracked `prototypes/` folder, which was not opened.
- Which `data` field belongs to which group. No code or spec table maps them; ACCT-012 gives only prose.
- How "land together" in ACCT-011 (acct:54) fits with "refuses that write alone" in ACCT-052. The test at save-items.test.ts:155 confirms that the rest of an act lands.
- Linear, Notion and Slack were not searched because they need authentication. No observability, error-tracking or analytics source exists here, and the specs say there is no telemetry (INV-012). Session transcripts from 2026-10-19 and the owner's brief were not read.
- Who would know: the repository owner (XingzhiC-starlight).

### Sources Consulted

- **Source control history**: per-file history of all target files; about 18 commits read in full, plus 19 spec commits and three orphaned reflog commits; pickaxe searches for `FIELD_GROUPS`, `create_key`, `one_section_per_question` and others; sibling branch 880e23b; PR #1 (body, reviews, comments) and GitHub Issues (none); code comments that cite spec IDs. Spot-checked c87a269, 0c63063, 595e865, 5436a43, 9b34d0c and 6a14c5f, the PR #1 body, all spec line references above, and that the skeleton is not on main.
- **Issue / ticket tracker**: Not searched. Linear needs authentication. GitHub Issues was empty.
- **Long-form documents**: Notion was not searched (needs authentication). The in-repo specs were read.
- **Real-time team chat**: Not searched. Slack needs authentication.
- **Infrastructure observability**: Not searched. No matching MCP available in this environment.
- **Error / exception tracking**: Not searched. No matching MCP available in this environment.
- **Product analytics warehouse**: Not searched. No matching MCP available in this environment, and the specs state there is no telemetry.

### Confidence Summary

The reasons behind per-group saves, the create key, the rejected per-canvas row, save_items inside Postgres and the rejected Vercel data path are recorded directly and agree with each other. Owner approval of the Vite switch and of the schema is not recorded. All the "decided" stack records sit on an unmerged, unreviewed branch. The bake-off numbers have not been checked against primary data.

---

### Constraints for the object model and store design

**Preserve**
- Saves per field group, with a base version per group, sent in each write (ACCT-012, ACCT-014). This is the owner's premise.
- One writer id per tab, minted fresh on each load (ACCT-044, FIX-05). Stored only inside pending entries, as the writer of each unconfirmed change (decided after this run, NEW-73).
- Create keys: minted with the item, kept in the pending entry, and re-sent unchanged. Creates carry no base (ACCT-071, ACCT-052).
- One act is one `saveItems` call, in one transaction (ACCT-011).
- Client-minted ids with at least 122 random bits, never reused. Restore is the only way an id comes back, and only by the writer that deleted it (OM-035).
- supabase-js in the browser with the user's token, and row-level security as the privacy boundary (ACCT-051, NEW-72).
- No local copy of the world. Only unconfirmed changes are kept (ACCT-007, ACCT-070).
- Two-level loading (NEW-37).
- `FIELD_GROUPS` as the single list of groups. The server knows no field meanings (ACCT-054).

**Change** (the record allows it)
- Extend `World` and `CanvasEntry` to cover what ACCT-020 and OM-032 require.
- Add a map from each group to its fields. The field keys must not overlap across groups, because save_items merges every group's fields into one flat `data` object (core.sql:187, 234).
- Add write paths for canvas names (`name_ver`), placement, folders and preferences. Today the migration revokes updates on canvases.
- Keep the remote-apply interface independent of how live delivery works (ACCT-055 versus trigger broadcasts).
- Change the schema only through a new migration. The column layout is a proposal and no user data exists yet.

**Avoid**
- Whole-canvas rows or saves, a separate store per item kind, and CRDTs (ACCT-056).
- Any data path through Vercel functions or server rendering (NEW-72).
- Using the writer id to identify re-sends (FIX-05).
- A group named `deleted`, which save_items reserves (core.sql:146).
- Citing the pool result as evidence about saves.

**Risk**
- NEW-71 and NEW-72 are unmerged and unreviewed, and the schema is still a proposal. Design against the five invariants, not the columns.
- An act can land in part, by write and by group. Undo and act grouping need a defined behavior for that.
- Possible lost edits after a reload (inferred from the code and ACCT-071/073; the specs we read do not cover it):
  1. A write lands, but its reply is lost.
  2. The tab reloads with a newer edit in the pending entry, which still holds the old base version.
  3. The new tab has a new writer id, so replaying that entry is refused as a conflict.
  4. The user's own newer edit is dropped and counted as "discarded".

  Test this before building on it.
- The client keys behavior on the index names `one_section_per_question` and `one_arrow_per_pair` through `RefusalReason`. Renaming either index breaks the client.
- The bake-off tested stack A with only two clients and did not measure cost.
