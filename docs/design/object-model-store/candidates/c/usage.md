# Usage: the object model and store layer (candidate C)

Written first. `types.ts` is derived from the code below; where they disagreed, the types were changed. Rule IDs are cited next to the line that honors them.

## Quickstart for a feature author

Import from one place: `@/lib/store`. Never from `@/lib/items` (the `save_items` wire contract) or `@/lib/store/*` internals. A lint rule (`no-restricted-imports`) fails the build on either.

There are four nouns.

| Noun | What it is | Lifetime |
|---|---|---|
| `Account` | The signed-in user's world (canvases, folders, preferences), the save status word, and the one outbox that sends every change. | From sign-in to sign-out. |
| `CanvasSession` | One open canvas: its content as immutable snapshots, `act`, `hold`, `undo`, `redo`. | From `account.open(id)` to `session.close()`. |
| `Tx` | What you get inside `session.act(...)`: `create`, `set`, `delete`, `get`. | One call. |
| `Readable<T>` | `{ get(), subscribe() }`. React reads it with `useReadable`. | Same as its owner. |

Five rules cover everything.

1. **Read from `session.content`, write inside `session.act`.** Content is an immutable snapshot with structural sharing. A dialog that keeps the snapshot it opened with has its counts frozen for free (COLLAB-051).
2. **A write names an item, a field group and a whole new value.** `tx.set(nodeId, "box", { x, y, w, h })`. The group names and their value types come from one table, so `tx.set(nodeId, "ends", ...)` does not compile (ACCT-012).
3. **You never see a version, a writer id, a create key, a base, a debounce or a pending entry.** The store owns all of them (ACCT-010, ACCT-011, ACCT-014, ACCT-071).
4. **Every `act` says where its undo step goes:** `"canvas"`, `{ page: docId }` or `"none"`. There is no default, because CANVAS-039 and EDIT-085 list acts on no stack (compile, merge, slides). `undo` and `redo` themselves are not acts; they are `session.undo(stack)`.
5. **Ids are minted by `tx.create` and nowhere else** (OM-035). It returns the branded id so the rest of the act can point at the new item (an `h1` block's `nodeId`, a slide's `nodeIds`).

`NodeId`, `EdgeId`, `DocId`, `BlockId`, `SlideId`, `CanvasId` and `FolderId` are distinct types. `tx.set(docId, "box", ...)` and passing a `FolderId` where a `CanvasId` goes are compile errors.

## Call site 1: save one field group of one item

Rules: ACCT-010 (350 ms per item), ACCT-011 (one in flight, one follow-up, one act per call), ACCT-012 (groups), ACCT-013 (creates and deletes are saves), ACCT-014 (base versions), ACCT-015 (undo saves like any edit), ACCT-016 (refusal), ACCT-052 (the `save_items` contract), ACCT-071 (pending entry before the send), CANVAS-038 (undo step records before-value and saved version).

A feature retypes a question on the canvas.

```tsx
// components/canvas/NodeTextEditor.tsx
import { useRef } from "react";
import { useReadable, type CanvasSession, type NodeId } from "@/lib/store"; // Release: also from "@/lib/store"

export function NodeTextEditor({ session, nodeId }: { session: CanvasSession; nodeId: NodeId }) {
  const text = useReadable(session.content, (c) => c.nodes.get(nodeId)?.text ?? "");
  const release = useRef<(() => void) | null>(null);

  return (
    <textarea
      value={text}
      onFocus={() => {
        // COLLAB-051: a remote retype of this text is held until blur; ACCT-016: a refusal while
        // this hold is open re-sends the text on top of the new version instead of discarding it.
        release.current = session.hold([{ item: nodeId, groups: ["text"] }], {
          reason: "focus",
          // COLLAB-053: someone else deleted the node while it was being edited.
          onEnded: ({ by }) => showToast(`${nameOf(by)} deleted what you were editing`),
        });
      }}
      onChange={(e) =>
        session.act(
          // CANVAS-039: "node text commit" is one canvas step however long the typing runs.
          { label: "node text", undo: "canvas", coalesce: { key: `text:${nodeId}`, idleMs: Infinity } },
          (tx) => tx.set(nodeId, "text", { text: e.target.value }),
        )
      }
      onBlur={() => {
        session.closeStep(); // EDIT-081 / CANVAS-039: leaving the field ends the step.
        release.current?.();
        release.current = null;
      }}
    />
  );
}
```

The same call moves many items in one act. One act is one `save_items` call in one transaction (ACCT-011).

```ts
// components/canvas/drag.ts: a move gesture holds its items, then saves once at release
export function beginMove(session: CanvasSession, ids: readonly NodeId[]): Release {
  // COLLAB-051: the gesture runs against the items as it found them; a remote change to them is parked.
  return session.hold(ids.map((item) => ({ item })), { reason: "gesture" });
}

export function releaseMove(session: CanvasSession, release: Release, moved: ReadonlyArray<{ id: NodeId; x: number; y: number }>) {
  // This save is based on the version the user last received, parked change included, so it lands
  // after the parked change and stands (COLLAB-051, ACCT-014).
  session.act({ label: "move", undo: "canvas" }, (tx) => {
    for (const m of moved) tx.set(m.id, "box", (box) => ({ ...box, x: m.x, y: m.y }));
  });
  release();
}
```

Creating and deleting use the same door. Neither takes an id.

```ts
export function addQuestion(session: CanvasSession, at: { x: number; y: number }): NodeId {
  let created!: NodeId;
  session.act({ label: "new question", undo: "canvas" }, (tx) => {
    created = tx.create("node", {
      text: { text: "" },                       // OM-009: empty text is legal
      box: { x: at.x, y: at.y, w: 210, h: 88 }, // OM-036
      style: { style: factoryQuestionStyle() },
      type: { type: "question" },
      order: { order: tx.slot({ of: "stack" }, "last") }, // OM-041: a key beyond the last node's, on top
    });
  });
  return created; // minted inside tx.create: >= 122 random bits, never reused (OM-035)
}
```

### What the one `act` call does behind that line

| Step | What happens | Rule |
|---|---|---|
| 1 | Validates the value against the group (`tx.set` throws `IllegalEdit` for a question style outside the palette, an h1 given a `text` group, a changed `createdAt`). The edit is a programmer error, not user input. | OM-005, OM-006, OM-008, OM-019 |
| 2 | Applies the value to what `session.content` shows at once. The status word reads `○ SAVING`. | ACCT-040 |
| 3 | Records the undo step: per cell, the before-value, the version the edit was based on, and (later) the version the save got. | CANVAS-038 |
| 4 | Restarts the item's 350 ms debounce. | ACCT-010 |
| 5 | At the tick, writes the changed groups to the pending store, keeping the first unconfirmed base, before any network call. A never-confirmed item is stored whole with its create key. | ACCT-071 |
| 6 | Sends one `save_items` call per batch. Items linked by a shared act go together and wait until none of them has a write in flight. Per item: one in flight, one follow-up carrying the latest state. | ACCT-011 |
| 7 | Accepted: the confirmed value and version advance from what was sent plus `accepted` (a clean write returns `row: null`). The saved version is stamped into the undo step. The pending entry goes unless a newer edit replaced it. | ACCT-072, CANVAS-038 |
| 8 | Refused group: the server's row for that group is adopted and the edit discarded, unless the user still holds focus on that field, then the text is re-sent on top. `id taken`, `deleted`, `forbidden` are silent and never counted. | ACCT-016, ACCT-013, ACCT-052, ACCT-045 |
| 9 | Network or server failure: silent retry at 2, 4, 8, 16, 32, then 60 s with the latest state and original bases. The word reads `○ OFFLINE`. An invalid session stops saving. | ACCT-041, ACCT-043 |

## Call site 2: load a canvas on entry

Rules: ACCT-020 (two-level load), ACCT-027 (content, then pending laid over it, live starts), ACCT-028 (failure sentence), ACCT-063 (a non-object `data` is a malformed load), ACCT-024 and OM-038 (defaults), OM-023, OM-040, DEL-028 (legacy data loads), WS-003, WS-005, WS-006 and CANVAS-041 (stacks reset because the session is new).

```tsx
// components/CanvasRoute.tsx
import { useEffect, useState } from "react";
import { isSuperseded, useReadable, type Account, type CanvasId, type CanvasSession } from "@/lib/store";

type Load = { kind: "loading" } | { kind: "ready"; session: CanvasSession } | { kind: "failed" };

export function CanvasRoute({ account, canvasId }: { account: Account; canvasId: CanvasId }) {
  const [load, setLoad] = useState<Load>({ kind: "loading" }); // ACCT-027: bare surface until content arrives

  useEffect(() => {
    let current = true;
    let opened: CanvasSession | undefined;
    account
      .open(canvasId)
      .then((session) => {
        if (!current) return session.close();
        opened = session;
        setLoad({ kind: "ready", session });
      })
      .catch((cause) => {
        if (isSuperseded(cause)) return; // StrictMode's second effect, or a quick canvas switch
        console.error("Thought Map couldn't load the canvas", cause);
        if (current) setLoad({ kind: "failed" }); // ACCT-028
      });
    return () => {
      current = false;
      opened?.close(); // ACCT-027: leaving stops loading and live changes
    };
  }, [account, canvasId]);

  if (load.kind === "failed") return <div className="failure">Thought Map couldn&apos;t reach this canvas. Reload to try again.</div>;
  if (load.kind === "loading") return <div className="canvas-surface" />;
  return <Canvas session={load.session} />;
}

function Canvas({ session }: { session: CanvasSession }) {
  const nodes = useReadable(session.content, (c) => c.stacking.map((id) => c.nodes.get(id)!));
  const canEdit = useReadable(session.canEdit); // COLLAB-003, COLLAB-019
  /* ... render ... */
}
```

`account.open` is one call. In order, behind it:

```ts
// store/account.ts, open(canvas), then store/session.ts, openSession(deps, canvas): pseudocode, not code to copy
// 1. A newer open() supersedes this one; the older promise rejects with Superseded.   (WS-006)
// 2. Close the previous session, so the undo stacks and holds of the old canvas die with it.
// 3. Subscribe to the live feed and BUFFER its batches; do not apply yet.             (ACCT-027)
// 4. fetchItemRows: page the canvas's items (keyset on id, 1000 per page: max_rows).    (ACCT-020)
// 5. decodeRow each: non-object data -> MalformedItemError -> CanvasLoadError.         (ACCT-063)
//    Missing fields take defaults; legacy blocks, duplicate sections, zero-section docs load. (ACCT-024, OM-023, OM-040, DEL-028)
// 6. Build the Replica: every group of every item becomes a Cell.
// 7. outbox.overlayPending: reconcile this canvas's pending entries against the loaded rows, then lay
//    the survivors over the content as drafts before the first snapshot is published.  (ACCT-027, ACCT-073)
//    A pending entry the server would refuse (its group saved by another writer since its base)
//    is dropped here and counted; one for a deleted item or a canvas the user can no longer edit
//    is dropped silently.                                                              (ACCT-013, ACCT-065, ACCT-073)
// 8. Drain the buffered live batches through the same applyRows used for every server row.
// 9. Back in Account.open: stamp atHome=false, curCanvasId and lastOpened through account.edit
//    (plain upserts), then resolve. The view posture is read from account.world.       (WS-003, WS-005)
```

## Call site 3: apply a remote change without touching the local undo stacks

Rules: INV-018, COLLAB-050 to COLLAB-053, COLLAB-056, ACCT-018, CANVAS-041, CANVAS-047, DEL-027 and NEW-61.

Nothing in a feature applies a remote change. The live transport hands typed rows to a sink the session gave it. The sink has one method for content, and it takes a `RemoteBatch`, a type only `parseRemote` produces and that no undo API accepts.

```ts
// store/live.ts: the only caller of FeedSink.receive. One transport today (postgres_changes);
// NEW-72's trigger broadcast would replace the body of subscribe() and nothing else.
export function realtimeFeed(client: SupabaseClient): LiveFeed {
  return {
    subscribe(canvas, sink) {
      const channel = client
        .channel(`items:${canvas}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "items", filter: `canvas_id=eq.${canvas}` },
          (payload) => sink.receive(parseRemote(canvas, [payload.new])), // boundary: wire row -> domain
        )
        .subscribe((status) => sink.connection(status === "SUBSCRIBED" ? "up" : "down")); // ACCT-040: live feed down reads OFFLINE
      return () => void client.removeChannel(channel);
    },
  };
}
```

What `receive` does, all inside `store/replica.ts` (the single place where a server row meets local state, whether it came from a load, a live event, a catch-up or a refusal):

```ts
// store/replica.ts, applyRows(rows, source): pseudocode
// for each item row, for each group g:
//   known = cell.incoming?.version ?? cell.confirmed?.version
//   if row.vers[g] <= known:                  already have it (own echo, duplicate event). No-op.  (COLLAB-056)
//   else if row.writers[g] is this tab:       an echo that beat the RPC reply: confirmed, never parked.
//   else if the cell is held:                 park it in cell.incoming; the version counts as
//                                             received but the display does not change.            (COLLAB-051)
//   else:                                     cell.confirmed = row's value, version, writer.        (COLLAB-050)
// deleted row: the item leaves content; if it was held or open, emit remote-deleted.              (COLLAB-053)
// A write from this user's other tab has a different writer id: applied like anyone's, never an effect. (COLLAB-056)
// The undo stacks are not parameters, not imports and not fields of anything this function can reach.
// afterwards: rules.docsEmptiedBy(before, after) -> act({ undo: "none" }) deletes them.            (DEL-027, NEW-61)
```

The consumer side is a stream of effects, not a callback into the stacks.

```tsx
useEffect(() => session.effects.subscribe((fx) => {
  if (fx.kind === "remote-deleted" && fx.wasHeld) toast(`${nameOf(fx.by)} deleted what you were editing`); // COLLAB-053
  if (fx.kind === "remote-deleted" && fx.item === openDocId) closeDocument(`${nameOf(fx.by)} deleted "${docName}"`);
}), [session]);
```

The test that pins the rule (it runs against the store with an in-memory `LiveFeed`, no network):

```ts
// lib/store/session.test.ts
it("a remote edit lands, and neither enters nor clears either undo stack (INV-018, COLLAB-052)", async () => {
  const { session, feed } = await openFixtureCanvas({ nodes: [{ id: n, text: "Why?", x: 0, y: 0 }] });

  session.act({ label: "move", undo: "canvas" }, (tx) => tx.set(n, "box", (b) => ({ ...b, x: 40 })));
  const before = session.undoState("canvas").get(); // { undoDepth: 1, redoDepth: 0 }

  feed.push(row(n, { text: { value: { text: "Jun's title" }, version: 900, writer: "tab-jun" } }));

  expect(session.content.get().nodes.get(n)?.text).toBe("Jun's title"); // COLLAB-050
  expect(session.undoState("canvas").get()).toEqual(before);             // untouched, not cleared

  session.undo("canvas");                                                // CANVAS-047
  const node = session.content.get().nodes.get(n)!;
  expect(node.x).toBe(0);                                                // only my move reverted
  expect(node.text).toBe("Jun's title");                                 // Jun's retype stands
});
```

## Call site 4: replay the pending store after a load

Rules: ACCT-020 (boot order), ACCT-017 (catch up before sending), ACCT-070 to ACCT-076, ACCT-041, ACCT-042, ACCT-043, ACCT-061, ACCT-062, ACCT-064, NEW-27.

`App.tsx` calls one function in place of `loadWorld`. Everything in ACCT-020 after "read the session" happens inside it, in the order the spec gives.

```tsx
// components/App.tsx (extended). `abort` is the effect's AbortController, aborted in the cleanup.
const booted = await bootAccount({
  client: supabase,
  user: { id: session.user.id as UserId, email },
  signal: abort.signal, // StrictMode's first effect run is abandoned before anything is sent
});
setScreen({ kind: "workspace", email, account: booted.account, landing: booted.landing }); // WS-001
// catch (cause): isSuperseded(cause) -> ignore; otherwise AccountLoadError -> the ACCT-021 sentence
```

```ts
// store/account.ts, bootAccount(deps): pseudocode
// 1. pending.open(user.id): purge every entry of any OTHER user (ACCT-061, ACCT-074).
//    The same user's entries are not touched yet, so a failed load leaves them alone (ACCT-075).
// 2. claim_invites() seam (COLLAB-015), then loadWorld: one round of requests (ACCT-020).
//    On any failure throw AccountLoadError: App shows the ACCT-021 sentence, nothing is written.
// 3. landing = decideLanding(world)   // WS-001, pure
//    session = landing is a canvas ? await account.open(canvas) : null     // the catch-up for the open canvas (ACCT-017)
//    (An aborted signal rejects with Superseded here, before anything is sent.)
// 4. account.resync(): send every entry of this user, grouped by the writer id it was made under:
//      new item   -> create with its stored create key           (ACCT-071, ACCT-073)
//      deletion   -> delete                                      (ACCT-062)
//      groups     -> update with the first unconfirmed base      (ACCT-071)
//    The status word reads SAVING until all are answered. Not awaited: the page renders now.
// 5. Return { account, landing }.
```

The pieces that run later in the same account:

```ts
// reconnect: the browser says it is online, or a backoff timer fires        (ACCT-017, ACCT-041)
window.addEventListener("online", () => void account.resync()); // catch up the open canvas, then send queued writes

// page hide / leave                                                          (ACCT-042)
window.addEventListener("pagehide", () => account.flushForPageHide());
window.addEventListener("beforeunload", (e) => {
  if (account.unprotected.get()) e.preventDefault(); // only changes the pending store does not hold
});

// the discarded-edits toast                                                  (ACCT-017, ACCT-073)
account.events.subscribe((ev) => {
  if (ev.kind === "edits-discarded") toast(editsDiscardedCopy(ev.count)); // COPY: N offline edits discarded — someone changed those first
  if (ev.kind === "session-lost") showSignIn(sessionLostSentence(ev.pending)); // ACCT-043: kept / lost / none
});

// leaving an account                                                         (ACCT-031, ACCT-032, ACCT-043, ACCT-074)
await account.endSession("sign-out");       // empties this user's pending store
await account.endSession("account-deleted");// empties it
account.endSession("lost");                 // expiry or revocation: pending store kept. First reason wins; later calls are no-ops.
```

What replay guarantees, in the types rather than in the caller:

- **A reload cannot make an edit refuse itself.** Each pending entry records the writer id it was made under (`madeAs`). Replay sends it under that id, so the server's same-writer exemption covers a write that landed before its reply was lost (the lost-edit risk in `why.md`). An entry whose author tab is still alive (Web Locks) is left to that tab.
- **Replay is idempotent.** A create is re-sent with its stored key; the second landing of identical data that comes back as a `conflict` is not counted, because the server's value equals the entry's value.
- **A doomed entry never flashes.** The canvas load reconciles entries against the loaded rows before the first snapshot (call site 2, step 7).
- **The store is unavailable?** `pending.available` is false, the outbox keeps everything in memory, and `account.unprotected` is true for every pending change, so the leave prompt arms (ACCT-076). Nothing else changes.

## Undo: recording a step and writing it back

Rules: CANVAS-038, CANVAS-039, CANVAS-040, CANVAS-041, EDIT-080 to EDIT-082, DEL-023, NEW-67, ACCT-015, COLLAB-052.

**Recording is not a call.** Passing `undo:` to `act` is the whole feature-side contract. The session reads the before-value of every cell the act touches, stamps the base version it was edited from, and, when the outbox later reports `accepted`, fills in the version the save got. A typing step that spans several saves keeps updating that version while it is open.

```ts
// components/keyboard.ts
export function onUndoKey(session: CanvasSession, stack: UndoStackRef, redo: boolean) {
  // Routing "canvas or page" is KEY-014's job (layout, active side, chip act); the store only runs a stack.
  const result = redo ? session.redo(stack) : session.undo(stack);
  if (result.kind === "inert") return;              // CANVAS-038: read-only map
  if (result.kind === "empty") return;
  clearSelectionAndEdit();                          // CANVAS-040: undo and redo clear selection, edit, popovers
  restoreCaretAndScroll(result.touched);            // EDIT-083
}
```

**Writing back is the store's `undo` and nothing else.**

```ts
// store/undo.ts, planUndo(step, content): pure; session.undo applies the plan as an act with origin "undo"
// for each entry in the step, newest cell first:
//   set entry:      apply if the cell's received version (confirmed or parked) equals entry.saved
//                   (entry.basedOn while the save is still unconfirmed); otherwise skip.         (CANVAS-040, CANVAS-047)
//   create entry:   delete the item only if EVERY group's received version still equals the version
//                   the create got; otherwise leave the item.                                    (CANVAS-040)
//   delete entry:   restore. Refused (unique index, e.g. a section created since)? the step is spent.  (ACCT-013)
// a step with nothing left to apply is dropped and the next one is tried in the same press.     (CANVAS-040)
// a step whose write-back would leave a document with no section is dropped too.                (DEL-023, NEW-67)
// the inverse step goes on the OTHER stack; its entries are re-pointed at the versions the undo saved:
//   after undoing S2, S1's saved version becomes the undo's version only if S2 was based on S1's.
//   If someone else saved between S1 and S2, S2.basedOn !== S1.saved and S1 stays stale, so it is skipped.
```

Remote and undo paths differ by type, not by discipline.

| | Local edit | Undo / redo | Remote batch |
|---|---|---|---|
| Entry point | `session.act(opts, fn)` | `session.undo(stack)`, `session.redo(stack)` | `FeedSink.receive(batch)` (transport only) |
| Input type | `ActOptions` with a required `undo` target | `UndoStackRef` | `RemoteBatch`, produced only by `parseRemote` |
| Saves | yes, through the outbox | yes, through the same outbox (ACCT-015) | never |
| Reaches the undo stack | records a step; clears redo | pops one stack, pushes the other | cannot: `replica.ts` imports neither `undo.ts` nor the session |
| Can write the reserved `restore` op | no | yes, only `undo.ts` can build one | no |

Sentence for a code reviewer: **if `replica.ts` ever imports `undo.ts`, the design is broken.** The dependency direction in `module-map.md` makes that the thing to look for.

## What a feature must never do

- Read `item.vers`, hold a version, or pass `base`. The store owns it.
- Mint an id or a create key. `tx.create` does.
- Import `@/lib/items` or call `saveItems`. Only the store and the database tests import it; only `store/outbox.ts` calls `saveItems`.
- Write to IndexedDB. Only `store/pending.ts` does.
- Apply a remote change by calling `act`. Remote rows come in through `FeedSink`.
- Put `Record<string, unknown>` anywhere. Every group value is a named type.
