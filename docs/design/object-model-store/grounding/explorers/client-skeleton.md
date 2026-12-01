# How explorer: the client skeleton (apps/web/)

Explorer on sonnet xhigh, read-only. Nothing was edited. `node_modules` was not installed when it ran, so versions come from package.json and package-lock.json.

## Summary
The client is 747 lines across 12 TS/TSX files. The only data path in production code is `App.tsx` -> `loadWorld()`, a read-only load of three queries. `saveItems()` (the `save_items` RPC wrapper) exists but nothing in the app imports it. Only the DB test does.

There is no store, no object model, no pending store, no realtime subscription and no canvas. State is React `useState` only. Greps confirmed all of this.

## Components Found

**Boot and state**
- `components/App.tsx` (`default App`): owns the only app-level state, `useState<Screen>`. `Screen` is a discriminated union: `loading | signedOut | failed | {workspace, email, world: World}`. It runs session read, `loadWorld`, the auth listener, sign-in and sign-out.
- `main.tsx`: mounts `<App/>` inside `<StrictMode>`. Imports `@fontsource` CSS and `globals.css`.
- `lib/supabase.ts` exports `supabase`. It is one module-level `createClient(url, key, { auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: true } })`. It throws at import time if `VITE_SUPABASE_URL` or `VITE_SUPABASE_PUBLISHABLE_KEY` is missing.
  - The client is untyped: no generated `Database` generic, and no realtime config.
  - Importer: `App.tsx` only.

**`lib/world.ts`**
- `Role = "owner"|"editor"|"viewer"`.
- `CanvasEntry {id, name, role, folderId: string|null, ord}`.
- `Folder {id, name, ord}`.
- `Preferences {atHome, curCanvasId, homeView: "grid"|"list", homeLoc}`.
- `World {canvases, folders, preferences}`.
- `FACTORY_PREFERENCES` is a module-private const, not exported: `atHome true, curCanvasId null, homeView "grid", homeLoc null`.
- `loadWorld(client, userId): Promise<World>`.
- Importers: `App.tsx` (`loadWorld`, `type World`) and `tests/db/save-items.test.ts` (`loadWorld`). `Role`, `CanvasEntry`, `Folder` and `Preferences` are exported but imported nowhere.

**`lib/items.ts`**
- `FIELD_GROUPS` (`as const`):
  - node: text, box, style, type, order
  - edge: ends, heads, look
  - doc: name, place, frame
  - block: text, form, place
  - slide: title, nodes, place
- Types: `ItemKind`, `FieldGroup<K>`, `Version = number`.
- `ItemWrite<K>` is a union of four ops:
  - `create {id, kind, createKey, groups: {g: {fields}}}`
  - `update {id, kind, groups: {g: {base: Version|null, fields}}}`
  - `restore`, with the same shape as update
  - `delete {id, kind}`
- `ItemRow {id, kind, data, vers, writers, ver, deleted}`.
- `WriteResult {id, accepted: Record<string,Version>, refused: string[], reason: RefusalReason|null, row: ItemRow|null}`.
- `RefusalReason = "conflict"|"id taken"|"deleted"|"missing"|"forbidden"|"invalid"|(string & {})`. The open-ended tail carries uniqueness constraint names such as `"one_section_per_question"`.
- `saveItems(client, canvasId, writerId, writes[])`:
  - calls `client.rpc("save_items", {p_canvas, p_writer, p_writes})`
  - throws on an RPC error
  - throws `"save_items returned a malformed result"` unless `data` is an array of the same length as `writes`
  - returns `data as WriteResult[]` (an unchecked cast)
- `newId = () => crypto.randomUUID()`. It is used for both item ids and create keys.
- Importers: only `tests/db/save-items.test.ts` (`newId`, `saveItems`, `type ItemWrite`). `FIELD_GROUPS`, `ItemRow`, `WriteResult`, `RefusalReason` and `Version` have no importer outside `items.ts`.

**UI**
- `components/Workspace.tsx` exports `Workspace({email, signOut})`.
  - It renders the empty Canvases page: header, brand, a `create-tile` div with no handler, and the `AccountMenu` (⋮ with email and Sign out).
  - It does not receive `world`. The only local state is `AccountMenu`'s `open` flag.
- `components/SignIn.tsx` exports `SignIn({sendLink, continueWithGoogle})` with local `useState`.
- `components/Toast.tsx` exports `useToast()` and `Toast`. One toast at a time, 2.6s.
- `components/Brand.tsx` exports `Compass` and `Brand`.

**Config and tests**
- `vite.config.ts`: `defineConfig` from `vitest/config`.
  - Plugin `react()`; alias `@` -> `import.meta.dirname`; dev server port 3000, `strictPort`.
  - Vitest project `unit`: jsdom, `include: ["components/**/*.test.tsx"]`.
  - Vitest project `db`: node, `include: ["tests/db/**/*.test.ts"]`, `testTimeout: 20000`.
- `tests/db/harness.ts` exports:
  - `target`
  - `TestUser {id,email,client}`
  - `signedInUser()`
  - `newCanvas(owner)`
  - `addMember(canvasId,user,"editor"|"viewer")`
  - `deleteTestUsers()`
- `tests/db/save-items.test.ts` has 12 tests in two describes, "loading the world" and "save_items".
- `components/SignIn.test.tsx` has 5 tests that render `SignIn` with `vi.fn` props.

## Flow

**Boot (`App.tsx` `useEffect`, deps `[showToast]`)**
1. Initial state is `{kind:"loading"}`. It renders nothing: no `SignIn`, no `failure` div, no `Workspace`, only `<Toast state={null}/>`. This matches the spec's "bare frame, no spinner".
2. At effect start, `arrived = window.location.hash.includes("access_token=")` (ACCT-006). It is read synchronously, before `getSession` resolves. `let live = true` guards against unmount and StrictMode double-invoke.
3. An async IIFE calls `supabase.auth.getSession()`. On `error || !session` it sets `{kind:"signedOut"}`. There is no claim-invites step (ACCT-020) and no `claim_invites()` in the migration.
4. It calls `loadWorld(supabase, session.user.id)` (`lib/world.ts`). That runs `Promise.all` over three queries:
   - `members.select("role, folder_id, ord, canvases (id, name)").eq("user_id", userId)`
   - `folders.select("id, name, ord")`
   - `preferences.select("data").maybeSingle()`
5. `loadWorld` throws the first error from any of the three queries.
6. `loadWorld` maps members to `CanvasEntry[]`:
   - It handles `m.canvases` being an array or an object.
   - It drops members whose embedded canvas is null.
   - It casts `m.role as Role`.
7. `loadWorld` validates that `preferences.data.data`, if present, is a plain object, and throws otherwise. It returns `{canvases, folders: folders.data ?? [], preferences: {...FACTORY_PREFERENCES, ...stored}}`. This is a shallow spread with no per-field validation.
8. Back in `App`, if `!live` it returns. Otherwise it sets `{kind:"workspace", email: session.user.email ?? "", world}` and, if `arrived`, calls `showToast("Signed in as <email>")`.
9. If `loadWorld` throws, it does `console.error(...)` and sets `{kind:"failed"}`. That renders the ACCT-021 sentence.
10. `supabase.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") setScreen({kind:"signedOut"}) })`. All other events are ignored: INITIAL_SESSION, SIGNED_IN, TOKEN_REFRESHED, USER_UPDATED. Cleanup sets `live=false` and unsubscribes.

**Render:** `signedOut` -> `<SignIn>` with props:
- `sendLink`, which calls `signInWithOtp({email, options:{emailRedirectTo: window.location.origin}})` and returns `{ok: !error}`
- `continueWithGoogle`, which calls `signInWithOAuth({provider:"google", redirectTo: origin})`

`failed` -> the `.failure` div. `workspace` -> `<Workspace email signOut>`; `screen.world` is stored but never passed.

**Sign out:** `signOut()` calls `supabase.auth.signOut({scope:"local"})` (ACCT-031), then `setScreen(signedOut)` and `showToast("Signed out")`. The `SIGNED_OUT` listener also fires.

**Sign in:** this is not an in-page transition. The magic link or OAuth return is a full page load with `#access_token=...`, so it re-runs the boot flow. `detectSessionInUrl` consumes the hash.

**Save path (exists, but only the DB test calls it)**
1. A test builds an `ItemWrite[]`, for example `createNode()` with groups `text:{fields:{text}}` and `box:{fields:{x,y,w,h}}`.
2. `saveItems(client, canvas, "tab-a", writes)` calls `rpc("save_items")`. The server (`supabase/migrations/20261019120000_core.sql`) runs `public.save_items` as security invoker, one transaction per call.
3. Per write, the server selects the row `for update` and then branches:
   - create, no row: insert, stamp every group with a fresh `nextval('item_version')`, set `create_ver`.
   - create, row exists, `create_key` differs: `id taken`.
   - create, row exists, `create_key` matches: a re-sent create. A group is refused when `vers[g] <> create_ver`.
   - update or restore: a group is stale when `vers[g] > coalesce(base, 0) AND writers[g] <> p_writer`.
   - delete: stamps `vers.deleted` and `writers.deleted`, and sets `deleted=true`.
   - restore: only allowed on a deleted row when `writers.deleted == p_writer`.
4. Results are returned per write as `{id, accepted, refused[], reason, row}`.
   - `row` is non-null only when `reason` is non-null and the row exists, so a fully accepted write returns `row: null`.
   - `forbidden` and `invalid` return `row: null`.
5. `data` is flat. Groups only partition which keys get stamped. The server never maps field names to groups. The client must own that mapping (for example `box` -> `x,y,w,h`), and `FIELD_GROUPS` lists group names only.

## Files Read
- `apps/web/main.tsx`, `index.html`, `vercel.json`, `.gitignore`, `package.json`, `package-lock.json` (excerpts), `tsconfig.json`, `vite.config.ts`, `eslint.config.mjs`, `scripts/local-env.mjs`, `globals.css` (grep only)
- `apps/web/components/App.tsx`, `Workspace.tsx`, `SignIn.tsx`, `SignIn.test.tsx`, `Toast.tsx`, `Brand.tsx`
- `apps/web/lib/world.ts`, `items.ts`, `supabase.ts`
- `apps/web/tests/db/harness.ts`, `save-items.test.ts`
- `supabase/migrations/20261019120000_core.sql` (all 289 lines, for the server contract), `supabase/config.toml` (grep and head)
- `.github/workflows/ci.yml`, `README.md`
- `thought-map-specs/specs/product/account-and-data.md` (lines 23-125 and 195-205), `object-model.md` (OM-031 to OM-035), `collaboration.md` (COLLAB-050 to 056), `canvas.md` (CANVAS-040), `_extraction-notes.md` (NEW-27, NEW-71, NEW-72, DROP-01 via grep)

## Config facts
- **supabase-js:** exactly `2.118.0`, pinned with no caret. auth-js, postgrest-js, realtime-js, functions-js and storage-js are all 2.118.0, and `@supabase/phoenix` is 0.4.5. realtime-js is already installed transitively, but no code uses it.
- **Other pinned deps:** react and react-dom 19.3.0; vite 8.3.4; vitest 5.0.5; jsdom 30.1.3; @vitejs/plugin-react 6.1.2; eslint ^9; typescript ^5; typescript-eslint 8.72.0; eslint-plugin-react-hooks 7.1.1; supabase CLI 2.121.0; @testing-library/react 16.3.3 and user-event 14.6.8. Node >=24.
- **IndexedDB:** none. The lockfile has no `idb`, `dexie`, `zustand`, `immer` or `@tanstack`. There is no `fake-indexeddb` for tests. jsdom has no IndexedDB. The only browser storage is supabase-js's own auth session (localStorage, via `persistSession`).
- **Scripts:** `dev`, `build`, `preview`, `lint` (`eslint`), `typecheck` (`tsc --noEmit`), `test` (`vitest run --project unit`), `test:db` (`vitest run --project db`), `db:start|stop|reset` (`supabase ... --workdir ../..`), `db:env` (writes `.env.local`).
- **CI:** two jobs. `checks` runs lint, typecheck and `npm test`. `database` runs `db:start` then `test:db`.
- **tsconfig:**
  - target ES2017; lib dom/dom.iterable/esnext; `strict`; `isolatedModules`; `moduleResolution: bundler`; `jsx: react-jsx`; `noEmit`; `incremental`.
  - `types: ["vite/client","node"]`, which is why `import.meta.env` is typed without a `vite-env.d.ts`.
  - `paths {"@/*": ["./*"]}` with no `baseUrl`. `@` maps to the apps/web root, so the alias is `@/lib/...`, `@/components/...`.
  - The alias is duplicated in `vite.config.ts` (`resolve.alias`).
  - No `noUncheckedIndexedAccess`.
- **ESLint:** flat config with `tseslint.configs.recommended`, `reactHooks.configs.flat.recommended` and `globalIgnores(["dist/**"])`. There is no import resolver, no `files` scoping, and nothing enforcing module boundaries.

## Spec IDs cited by code comments
- **`App.tsx`:** ACCT-020, ACCT-021 (Screen states), ACCT-006 (toast only on arrival via link or Google), ACCT-031 (sign out is local scope).
- **`world.ts`:** OM-032 and ACCT-023 (Preferences and factory defaults); ACCT-020 (`loadWorld`).
- **`items.ts`:** ACCT-012 (`FIELD_GROUPS`), ACCT-014 (conflict), ACCT-050 (uniqueness-rule reasons), ACCT-011 (one call is one act), OM-035 (`newId`, 122 random bits).
- **`supabase.ts`:** ACCT-005 (implicit flow).
- **`SignIn.tsx`:** ACCT-001 to ACCT-004, CDLG-020, CDLG-021.
- **`Toast.tsx`:** CDLG-032.
- **`Workspace.tsx`:** WS-002, WS-009, ACCT-030, CWS-005.
- **`Brand.tsx`:** COMP-060.
- **`harness.ts`:** ACCT-053.
- **SQL header:** ACCT-050, ACCT-052, ACCT-053, ACCT-055. The migration comment says live delivery (ACCT-055) "arrives with the canvas".
- **`globals.css`:** CWS-001 to CWS-010, CDLG-001 to CDLG-005, CDLG-020, CDLG-031, CDLG-032.

## Boundaries
- **Inbound:** `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, from `.env.local` locally and Vercel env vars in production. The browser holds the user's JWT in supabase-js's localStorage session.
- **Outbound to Supabase:**
  - auth: `getSession`, `onAuthStateChange`, `signInWithOtp`, `signInWithOAuth`, `signOut`
  - PostgREST reads on `members`, `folders` and `preferences`
  - `rpc("save_items")`, which is test-only
- **Not yet wired to the app:**
  - no write to `canvases`, `members` (placement columns), `folders` or `preferences`
  - no `items` read; the only direct `items` reads are in the test
  - no `claim_invites`
  - no realtime channel or publication
- **Server side as it stands:**
  - `public.items` has `vers`, `writers`, `ver`, `create_key`, `create_ver`, `deleted`. Only `items` and `canvases.name` (`name_ver`, `name_writer`) carry versions.
  - There is no realtime publication in the migration, and `config.toml` has `[realtime] enabled = false`.
  - There is no `seed.sql`, although `config.toml` references `./seed.sql`.
  - `items` has no client delete (delete is revoked; deletion is `deleted=true` via `save_items`). `canvases` UPDATE is revoked from `authenticated`, so no client can write `name` or `name_ver` yet.
  - `members` UPDATE is column-granted for `folder_id, ord, last_opened, view` only.
  - `items_catch_up (canvas_id, ver)` exists as the cursor index for reconnect fetches.

## Non-Obvious Things
1. **`world` is loaded but unused.** `Screen.workspace` carries `world`, but `Workspace` takes only `{email, signOut}`. The world is held once in `useState` and never read, mutated, or exposed through a setter. There is no store to replace. The new layer would be a new owner of World, not a rewrite of an existing one.
2. **`saveItems` has no production caller and no queueing.** It is a thin RPC wrapper that throws on any transport error, so the all-or-nothing throw semantics are yours to wrap. There is no debounce (ACCT-010), no per-item single-in-flight queue (ACCT-011), no backoff (ACCT-041) and no pending store. It takes one `canvasId` per call. Folder, placement, preferences and canvas-name writes are not `save_items` operations, per ACCT-052 ("plain upserts" and `name_ver`).
3. **Group-to-field mapping is not in code.** `FIELD_GROUPS` is only names. The DB test puts `x,y,w,h` under `box`, and puts `kind` and `nodeId` under a block's `form`. `ends` must carry `pairKey` for `one_arrow_per_pair`. Nothing in the client checks that fields sit in the right group.
4. **Writer id is per tab, and the client has no mint.** The server's stale test is `vers[g] > base AND writers[g] != p_writer`. So the same writer id may overwrite its own newer version, and two tabs with the same id would stop guarding each other. The tests use literal strings ("tab-a"). The spec (ACCT-050) says one writer id per tab. The app has no tab-writer-id generator yet. `newId()` exists but isn't wired.
5. **`base: null` coerces to 0.** An update with `base: null` is treated as base 0, which always loses to any prior writer unless the same writer saved last.
6. **`accepted` may contain a pseudo-group.** `"deleted"` appears in `accepted`, `vers` and `writers` on delete and restore. Typed as `Record<string, Version>`, it is not a member of any `FieldGroup`. Deletion version tracking is a separate stamp, not a group.
7. **`row` in `WriteResult` is only the refused-case row.** It is null on full success, so the client must build the new local row from its own write plus `accepted` versions. After a conflict, `row` carries the server's current data, vers and writers, which ACCT-016 says to take.
8. **`Version = number` against `bigint` versions.** Fine given the global sequence and JSON numbers, but note the precision limit past 2^53.
9. **Only items and canvas names are version-guarded.** `preferences` has only `data jsonb`. `folders` and `members` placement have no version column. The spec says these are plain upserts.
10. **Test discovery gap.** The `unit` project only includes `components/**/*.test.tsx`, and `db` only `tests/db/**/*.test.ts`. A new `lib/**/*.test.ts` for a pure store, version-merge logic or a pending-store replayer matches neither project. Using IndexedDB-backed code in `unit` would also need a shim (`fake-indexeddb`), since jsdom lacks it. `vite.config.ts` would need a new project or an include change.
11. **`db` harness assumptions.** It resolves `node_modules/.bin/supabase` and `../..` against `process.cwd()`, so it must be run from `apps/web`. `target` runs `execFileSync` at import time, so importing `harness.ts` without a running stack throws. `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` override it for hosted runs. Test users are created through the admin API with passwords and cleaned up in `afterAll`. Clients use `persistSession:false, autoRefreshToken:false`. Sharing is simulated by inserting `members` with the secret key because the sharing functions don't exist (ACCT-053).
12. **Auth listener is minimal.**
    - It handles only `SIGNED_OUT`.
    - There is no handling of session expiry with a pending store (ACCT-043 notes), and no sign-out dialog for pending changes (ACCT-031).
    - There is no pending-store clearing (ACCT-074) and no "different account signs in" purge.
    - `signOut()` and the listener both set `signedOut`, so the transition is idempotent.
13. **StrictMode runs the boot effect twice in dev.** `loadWorld` runs twice, and the first run is dropped via `live=false`. A store started inside this effect would see an init, a teardown and an init again.
14. **`loadWorld` details.**
    - It filters `members` by `user_id`. This is necessary because the "members read members" policy shows every member of your canvases. `folders` and `preferences` rely on RLS alone.
    - It does not select `ink`, `last_opened`, `view`, `name_ver` or `name_writer`, so CanvasEntry has no name version for a name save.
    - It does not fetch a shared flag or question count (ACCT-020).
    - `folders` has `created_at bigint not null` with no default, so a folder insert needs a client clock value, and `Folder` has no `createdAt` field.
    - `Preferences` is a 4-field subset of the 12-plus-field OM-032 shape, and the unit/db test asserts that exact 4-field equality.
15. **Typing.** The client is not given a `Database` type, so query results and the `m.canvases` embed are loosely typed. `saveItems` returns `data as WriteResult[]` after only a length check.
16. **Empty-state quirk.** An authenticated account with a missing preferences row is normal and yields factory preferences.
17. **Dead code and stale comments.** `CanvasEntry`, `Role`, `Folder`, `Preferences` and all `items.ts` types are exported but unconsumed by any non-test module. The `Workspace` comment says the tiles and create flow "arrive with the canvas".
18. **Git history.** The app was Next.js until commit 595e865 ("Build the web app with Vite instead of Next.js"). The only `apps/web` commit after that is dc852fc, which adds `vercel.json`. Nothing else in the app depends on SSR.

## Absent, confirmed by grep
- **Realtime:** no matches for `realtime`, `.channel(`, `postgres_changes` or `publication` in `apps/web` or in the migration. The only hit is `config.toml`'s `[realtime]` section, which has `enabled = false`.
- **State and storage libraries:** no `idb`, `indexeddb`, `dexie`, `localforage`, `zustand`, `redux`, `jotai`, `valtio`, `useSyncExternalStore`, `createContext`, `useReducer`, `localStorage`, `sessionStorage`, `BroadcastChannel` or `navigator.locks` anywhere in `apps/web` source.
- **Undo, pending, history:** no `undo`, `redo`, `pending` or `history` in `apps/web` source.
- **Canvas and object model:** no canvas component. The word "canvas" appears only in `CanvasEntry`/`canvases` data names and comments.
- **Object-model entities:** no node, edge, doc, block or slide classes or types beyond `ItemKind` strings and `Fields = Record<string, unknown>`.
- **Writer id:** no tab writer-id generation, debounce, retry or backoff code.
- **Network state:** no online/offline handling and no `pagehide` handler.
- **Save-status word:** no `● SAVED` indicator.

## What a store layer would have to keep, extend or replace
- **Keep:**
  - `saveItems`'s RPC contract and the `ItemWrite`, `WriteResult` and `RefusalReason` types.
  - `newId` for item ids and create keys.
  - `loadWorld` as the "one round of requests" for the workspace layer.
  - The `Screen` union and the `live` guard.
  - The `supabase` singleton and the implicit flow.
  - `FIELD_GROUPS` as the group vocabulary.
- **Extend:**
  - `World` to carry what ACCT-020 lists and OM-032 defines (ink, lastOpened, view, shared, question count, the full preferences set).
  - `CanvasEntry` with the name version and writer for `name_ver` comparison.
  - `loadWorld` to trigger the pending replay after load (ACCT-073) and to claim invites (ACCT-020).
  - A field-to-group mapping per kind.
  - A per-tab writer id.
  - `onAuthStateChange` to handle session loss (ACCT-043), and `signOut` to empty the pending store (ACCT-074).
  - `vite.config.ts` test projects, and a pending-store IndexedDB test shim.
  - A realtime publication migration and `config.toml` `[realtime] enabled`.
- **Replace or add:**
  - Something to own World outside the `Screen` union, since `Workspace` and the later canvas need to read it.
  - A save scheduler (debounce, single in-flight per item, one follow-up, backoff).
  - The pending store (IndexedDB, keyed by user, canvas, item and group, with base version and create key).
  - A realtime subscription path that applies rows without touching undo stacks (COLLAB-052).
  - An undo layer. None exists, and CANVAS-040's rule needs per-step recorded group versions, which `WriteResult.accepted` supplies.

## Open Questions
- I did not read the `globals.css` body beyond spec-ID lines. It is presentation only.
- I have not run the tests, lint or typecheck, since `node_modules` is absent and Docker/Supabase is needed for `test:db`. Nothing here is confirmed by execution.
- Hosted vs local realtime: `config.toml` has realtime disabled locally and I did not check the hosted project's publication state. The migration has no publication, so hosted would have had to be configured by hand or a later migration is expected.
- The spec says `claim_invites`, `invite`, `set_role`, `remove_member` and `delete_account` exist as server functions. None are in the single migration, so I could not trace their client call shapes.
- The final section of the `save_items` spec text (placement, posture, folder and preference "plain upserts") has no client or server counterpart yet, so the intended client write path for those is inferred from the spec only.
