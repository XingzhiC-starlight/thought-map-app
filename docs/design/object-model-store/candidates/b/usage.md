# Usage: the canvas store from a feature's seat

Candidate B. This is what a feature author reads before touching data. The types in `types.ts` are derived from the call sites below; where the two disagree, this file wins.

## Quickstart

**Two things a feature imports.** Domain types and the change constructors come from `@/lib/model`; the stores come from `@/lib/store`. Nothing under `components/` imports `@/lib/items`, `@/lib/world`, `@/lib/pending` or `@/lib/store/*` (the wire contract, the loader, the holding store and the store's internals). An ESLint `no-restricted-imports` rule makes such an import fail the lint step.

**What you read.** `store.snapshot()` returns a `CanvasContent`: five maps of live items (`nodes`, `edges`, `docs`, `blocks`, `slides`), each holding the *shown* value of every item, plus a lazily built `index` (sections per document, canonical answers per question, edges per node, the sorted orders of OM-041, the question count). Deleted items are not in the maps. You never see versions, writers, base versions or pending entries: those live inside the store and decide what the server is told, not what you render. React binds with one line, `useSyncExternalStore(store.subscribe, store.snapshot)`, wrapped once as `useCanvas()`; it is not designed here.

**What you write.** One method: `store.act(stack, changes, options?)`. A change is `set(id, group, value)`, `create(kind, item)` or `remove(id)`, built with the constructors from `@/lib/model`. The group names and value shapes are the field groups of ACCT-012, typed per kind, so `set(node.id, "form", …)` does not compile. The `stack` says which undo stack the act is one step on: `"canvas"`, `{ page: docId }` or `"none"` (INV-009, CANVAS-039, EDIT-080, EDIT-085). You never supply before-values: the store captures, for every group the act touches, the value before and the version it was based on (CANVAS-038). The store then applies the act to the snapshot at once, saves it 350 ms after the item's last change (ACCT-010) as one `save_items` call per act (ACCT-011), with every group carrying the version it was based on (ACCT-014).

**What you hold.** While a gesture is moving or resizing an item, or a text field of an item has focus, call `const release = store.hold(id, ["box"])` and call `release()` when it ends. A remote change to a held group is received (its version counts) but not shown until release; your release then saves after it and stands (COLLAB-051, ACCT-016).

**What you undo.** `store.undo("canvas")`, `store.undo({ page: docId })`, and `redo` the same. The routing of `⌘Z` by layout and active side (KEY-014) is the keyboard layer's; the store only takes the stack. Both return whether a step applied, so the caller clears the selection on `true` (CANVAS-040).

**What reaches you unasked.** `store.on(listener)` delivers reactions the UI must answer with a toast or a layout change: `deletedUnderYou` (COLLAB-053), `refusedUnique` (COLLAB-054, the second add becomes a jump), `discarded` (ACCT-017's toast), `sessionLost` (ACCT-043). `store.status()` is the save-status word, `"saved" | "saving" | "offline"` (ACCT-040).

**What you never touch.** Remote rows enter through `store.receive(rows)`, which only the live feed and the loader call. That path updates the shown and known values and never reaches the undo stacks, by module structure: the file that owns the stacks is not imported by the file that applies rows (INV-018, COLLAB-052).

Ids are minted by the feature with `mintId<"node">()` (OM-035); create keys are minted by the store (ACCT-071).

## Call site 1: save one field group of one item

The end of a move gesture on the map. One act, one canvas step.

```ts
import { set, type Box, type Node } from "@/lib/model";
import type { CanvasStore, Release } from "@/lib/store";

// SEL: the pointer went down on a node and a move began.
function beginMove(store: CanvasStore, node: Node): Release {
  // COLLAB-051: a remote change to the box is held until release.
  return store.hold(node.id, ["box"]);
}

// SEL: the pointer released. The box is the one group that changed (ACCT-012).
function endMove(store: CanvasStore, node: Node, to: Box, release: Release) {
  // CANVAS-038, CANVAS-039: one undo step on the canvas's stack, before-value captured by the store.
  // ACCT-010: the node saves 350 ms after this, as `box` only (ACCT-012), based on the box's
  // known version (ACCT-014). ACCT-011: one write in flight per item; a further move inside the
  // window joins this act's batch; a move while the write is in flight queues one follow-up.
  store.act("canvas", [set(node.id, "box", to)]);
  // COLLAB-051: a held remote box now shows unless our save came after it, which it did.
  release();
}
```

Typing is the same call with a coalescing key, so each keystroke saves (EDIT-007) while a run of typing is one page step (EDIT-081):

```ts
import { set, type Block, type DocId, type Mark } from "@/lib/model";

function onBodyInput(store: CanvasStore, docId: DocId, block: Block, text: string, marks: Mark[]) {
  // ACCT-012, OM-044: text and marks are one group and win together.
  // EDIT-080: the page's stack. EDIT-081: acts with the same coalesce key within 1 s are one step.
  store.act({ page: docId }, [set(block.id, "text", { text, marks })], { coalesce: `type:${block.id}` });
}
```

Creation is a save too (ACCT-013). The feature mints the id; the store mints the create key and sends the item whole as a `create` based on no version (ACCT-052, ACCT-071):

```ts
import { create, mintId, positionBetween, type Node, type NodeStyle } from "@/lib/model";

// CANVAS-015: Q then a click. The new node is appended on top (CANVAS-023).
function placeQuestion(store: CanvasStore, at: { x: number; y: number }, style: NodeStyle, w: number, h: number) {
  const top = store.snapshot().index.nodesByOrder.at(-1)?.order ?? null;
  const node: Node = {
    id: mintId<"node">(),
    type: "question",
    text: "",
    x: at.x - w / 2,
    y: at.y - h / 2,
    w,
    h,
    style,
    order: positionBetween(top, null),
  };
  store.act("canvas", [create("node", node)]);
  return node.id;
}
```

What the store does with the result, so the feature need not: an accepted group advances the group's known version and clears its pending entry unless a newer change replaced it (ACCT-072); a refused group takes the server's row for that group alone, unless the group is held, in which case the local value is re-sent on top of the new version (ACCT-016); `id taken` replaces the whole local item with the stored row, silently (ACCT-052); `deleted` and `forbidden` discard silently (ACCT-013, ACCT-045); a thrown network error retries with backoff 2, 4, 8, 16, 32, 60 s and the word reads OFFLINE (ACCT-041, ACCT-040); a thrown session error stops saving, keeps the pending store and emits `sessionLost` (ACCT-043).

## Call site 2: load a canvas on entry

The Workspace page enters a canvas. The canvas region shows the bare surface until `open()` resolves (ACCT-027).

```ts
import { CanvasStore, type AppDeps, type WorldStore } from "@/lib/store";
import type { CanvasId } from "@/lib/model";

async function enterCanvas(world: WorldStore, deps: AppDeps, canvasId: CanvasId): Promise<CanvasStore> {
  // WS-003: atHome false, curCanvasId, lastOpened. A placement upsert, debounced like any item (ACCT-010).
  world.enter(canvasId);

  // WS-006, CANVAS-041: a new store is fresh undo stacks. The stacks live in the instance.
  const store = new CanvasStore(canvasId, { ...deps, role: world.entry(canvasId).role });

  // ACCT-017: one toast once every replayed entry is answered; none when nothing was discarded.
  // The same reaction carries the count after a reconnect's catch-up, so the UI listens once.
  store.on((r) => {
    if (r.type === "discarded") toast(discardedEditsCopy(r.count));
  });

  // ACCT-027: subscribe to live changes first, then fetch every row of the canvas (paged past
  // PostgREST's 1000-row cap), parse and default each row (ACCT-024, ACCT-063), lay this
  // canvas's pending entries over the content (ACCT-073), then replay them (call site 4).
  // The promise resolves after the overlay, so the first render already shows unconfirmed work.
  // It rejects on a malformed row or a failed fetch: the caller shows ACCT-028's sentence.
  await store.open();

  // WS-001, WS-005: the view is the user's own placement, restored exactly. Not the store's.
  restoreView(world.placement(canvasId).view);
  return store;
}

// WS-004, WS-005: leaving snapshots the view into the placement and stops live delivery (ACCT-027).
function leaveCanvas(world: WorldStore, store: CanvasStore, view: View) {
  world.leave(store.canvasId, view);
  store.close(); // writes still in flight or in the window finish in the background and in the pending store
}
```

The world above it loads once at boot (ACCT-020): `await world.load()` claims pending invites (a seam, ACCT-053), reads canvases with roles, shared flags, question counts and placements, folders and preferences in one round, and replays the world-scoped pending entries. App.tsx then routes per WS-001.

## Call site 3: apply a remote change without touching the undo stacks

No feature calls this. It is the one entry for server rows, and `open()` wires it twice: once for the live feed and once for the fetch, so a reconnect is the same code as the first load (ACCT-017's catch-up is a re-fetch through the same path, idempotent by version).

```ts
// Inside CanvasStore.open(). The feed is an interface; ACCT-055's publication and NEW-72's
// trigger broadcast are two implementations of it.
this.unsubscribe = this.deps.feed.subscribe(
  this.canvasId,
  (rows) => this.receive(rows),          // ACCT-018: every saved change, as it is saved
  (state) => this.saver.liveState(state), // ACCT-040: OFFLINE while the live connection is down
);
this.receive(await fetchCanvasRows(this.deps.client, this.canvasId)); // ACCT-027
```

What `receive` does per row and group, where the incoming version is newer than the known one: it advances the known value, version and writer; if the writer is not this tab, it raises the group's *foreign* version, which is what undo later checks (CANVAS-040); if the group is held, the shown value stays and the group is marked held (COLLAB-051); if the group has an unsaved local edit and is not held, the edit is dropped, because its save would be refused (ACCT-016, with the same comparison the server makes); if the row is deleted and the item was held, the hold ends and `deletedUnderYou` is emitted (COLLAB-053). After a frame of rows, any document whose section count fell to zero in that frame is deleted by this device when it may edit (DEL-027, NEW-61; a document already at zero at load never qualifies, DEL-028).

The invariant, as the store's own test states it:

```ts
// apps/web/lib/store/store.test.ts — INV-018, COLLAB-052, CANVAS-041
it("a received row never enters or clears the undo stacks", () => {
  store.act("canvas", [set(id, "box", { x: 10, y: 0, w: 210, h: 88 })]);
  const before = store.undoDepth("canvas"); // { undo: 1, redo: 0 }

  store.receive([rowFrom(id, { text: "Jun's title" }, { text: 9 }, { text: "tab-b" })]);

  expect(store.undoDepth("canvas")).toEqual(before);
  expect(store.snapshot().nodes.get(id)?.text).toBe("Jun's title"); // COLLAB-050: a same-frame cut
  expect(store.undo("canvas")).toBe(true);                            // CANVAS-047: box and text are different groups
  expect(store.snapshot().nodes.get(id)?.text).toBe("Jun's title");  // their text stands
});

it("a held group shows the remote value only on release", () => {
  const release = store.hold(id, ["text"]);
  store.receive([rowFrom(id, { text: "Jun's title" }, { text: 9 }, { text: "tab-b" })]);
  expect(store.snapshot().nodes.get(id)?.text).toBe("Why do we sleep?"); // COLLAB-051
  release();
  expect(store.snapshot().nodes.get(id)?.text).toBe("Jun's title");
});
```

The structural guarantee behind the test: `store/cells.ts`, which applies rows, does not import `store/undo.ts`, which owns the stacks, and `receive` returns facts (which groups changed, which local edits were dropped) rather than reaching for anything.

## Call site 4: replay the pending store after a load

Also inside `open()`, after the fetch has been received (ACCT-017's order: catch up first, then send).

What is being replayed: the pending store is IndexedDB, one entry per item keyed by user, canvas, item and (inside the entry) group, holding the latest unconfirmed state of each changed group with the version it was based on, never a history and never rendered from alone (ACCT-070). A deps.pending whose `available` is false is the in-memory fallback, which saves exactly as without a store and arms the leave-page confirmation for every pending change (ACCT-076); the replay code below is the same either way. A failed `open()` never touches it (ACCT-075).

```ts
// ACCT-073, ACCT-074, ACCT-061: only the signed-in user's entries are read; another account's
// were purged when this one signed in.
const entries = (await this.deps.pending.read(this.deps.user)).filter(
  (e) => e.scope === this.canvasId && isItemEntry(e),
);

// ACCT-027, ACCT-073: lay each entry over the loaded content before the first render. Per group
// the store asks the server's own question (core.sql:227): would this base and writer be refused
// by what we just loaded? A refused group is dropped and counted; a kept group becomes a local
// edit with its stored base and its stored writer id. A create entry for an item that is
// present means an earlier send landed before its reply was lost: only the groups nobody
// saved since the insert stay (ACCT-052). A deletion entry for a live item marks it deleted.
const dropped = this.cells.overlay(entries);

// ACCT-073, ACCT-071: send what survived, one act per stored writer id, creates with their
// stored create keys, deletions as deletes (ACCT-062). Refusals here are the races the overlay
// could not see; conflicts count, `deleted`, `id taken` and `forbidden` do not (ACCT-013, ACCT-052, ACCT-045).
const refused = await this.saver.replay(entries.filter((e) => !dropped.has(e)));

// ACCT-017: one count, one toast, through the same reaction a reconnect uses.
if (dropped.size + refused > 0) this.emit({ type: "discarded", count: dropped.size + refused });
```

Why the writer id travels with the entry (ACCT-071 says what an entry holds; this adds one field): a write whose reply was lost has landed under the old tab's writer id. Replayed under the new tab's id it would be refused as a conflict by the tab's own save and counted as discarded. Replayed under the stored id, the guard's same-writer exemption applies (core.sql:228) and the latest state lands. New edits in this tab use this tab's id as before (ACCT-044).

## Recording an undo step and writing it back

Recording is a side effect of `act`: for every group of every item the act touches, the store stores the value before, the value after and a *fence*, the group's known version at that moment. Own saves never move the fence's counterpart, the group's foreign version, so the user's own later undos and redos never invalidate an older step. A create patch records the item; a delete patch records the id.

```ts
import type { CanvasStore, Stack } from "@/lib/store";

// KEY-014 decided which stack; CANVAS-040 says what happens to the selection.
function onUndo(store: CanvasStore, stack: Stack) {
  if (store.undo(stack)) clearSelectionAndPopovers();
}
```

What `undo` does, in the store: pop the step; for each `set` patch keep it only while the group's foreign version is not above the patch's fence, so a group someone else, or the user's own other tab, saved since is skipped and their change stands (CANVAS-040, EDIT-082); keep a create's undo (a delete) only while no group of the item has any foreign version (CANVAS-040); keep a delete's undo (a restore) always, since this tab is the deleter (ACCT-013). If nothing is left, or the write-back would leave a document with no sections, drop the step and take the next one in the same press (CANVAS-040, DEL-023, NEW-67). Otherwise apply the surviving patches as an act on no stack, which saves like any edit (ACCT-015), and push the step on the redo stack. A refused write-back adopts the server's row like any refusal.
