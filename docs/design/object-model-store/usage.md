# Store usage: the caller's view

The synthesized design. Base: candidate A. Written before the types; `types.ts` is derived from this file, and where they disagreed the types were changed. Grafts from the other candidates are marked.

## Quickstart for a feature author

The store is the only owner of canvas and workspace state in the browser. A feature reads what to draw from it and hands it acts. A feature never saves, never sees a version, a writer id or a create key, and never touches `save_items`, IndexedDB or the network.

```ts
import { set, create, remove, offStack, type NodeId, type DocId } from "@/lib/model";
import { useCanvas, useItem, useCanvasView } from "@/lib/store";
```

- **Read.** `useItem(id)` returns the item as it should show now. `useCanvasView(select)` gives the derived reads: stacking order, a document's blocks, a question's answer, membership, the arrows at a node.
- **Write.** `canvas.act(stack, changes)` is the only write. A change is `set(id, group, value)`, `create(kind, fields)` or `remove(id)`. The id is branded with its kind, so the compiler accepts only that kind's groups and each group's exact value. `stack` names the undo stack that records the act as one step: `"canvas"`, `{ page: docId }`, or `"none"` for acts on no stack (compile, slides, renames, CANVAS-039, EDIT-085). An act on a group a `Field` holds, or an item a `Grip` holds, throws `HeldElsewhere`: typing and gestures have their own entry (below), and the guard keeps them from being bypassed by mistake.
- **Order.** A feature never computes a position key. `view.slot({ of: "stack" }, "last")`, `view.slot({ of: "doc", doc }, { after: blockId })` and `view.slots(list, at, count)` pick keys between the neighbours now (OM-041; graft from candidate C).
- **Hold.** `canvas.focus(id, group, …)` while a text field is being typed in. `canvas.grip(ids, …)` for the length of a gesture. Both keep remote changes off what the person is working on (COLLAB-051). Both call `onLost` when someone else deletes it (COLLAB-053) or the person is made a viewer (COLLAB-019).
- **Undo.** `canvas.undo(stack)` and `canvas.redo(stack)`.
- **Lifecycle.** `startSync` once per signed-in tab, then `openWorld`. `openCanvas` on entering a canvas, `canvas.close()` on leaving it. `sync.signOut()` to sign out, `sync.stop()` on unmount.

How the screen value of one field group is chosen, in one line (ACCT-014, ACCT-027, COLLAB-051):

> shown = this tab's unconfirmed change, else the snapshot held while you work on the item, else the account's copy as this tab last received it.

Each of the three layers has one writer. Only `act` (and undo and redo, which are acts) writes the unconfirmed layer. Only `focus` and `grip` write the held layer. Only received rows write the account's copy: loads, live rows, catch-ups, and the server's answers to this tab's own writes. A received row is not a `Change`, so it has no way onto an undo stack.

What `act` does with every change, so the feature does not:

1. It shows the change at once. `useItem` re-renders from the unconfirmed layer.
2. It records one undo step on the named stack. For each item and group, the step holds the value before and the version this tab had received when the act was made (CANVAS-038).
3. It waits for 350 ms of quiet on the item (ACCT-010). All items of one act share one deadline, so the act goes out as one `save_items` call and lands in one transaction (ACCT-011).
4. At that tick, before sending, it writes one pending entry per changed group: user, canvas, item and group, with the value, the base version of the first unconfirmed change, and the writer that made it (ACCT-070, ACCT-071).
5. It keeps at most one write per item in flight. A change made meanwhile becomes the one queued follow-up carrying the latest state (ACCT-011).
6. It sends each group with its base version (ACCT-014). The server decides staleness (ACCT-052). The client never predicts the guard, with one exception: the undo check of CANVAS-040, which the server cannot make for a delete.
7. It reconciles the answer. Accepted: the account's copy takes the accepted version, and the pending entry goes unless a newer change replaced it (ACCT-072). Refused: the server's row replaces that group only, and the change is discarded (ACCT-016), unless the group is being typed in, in which case it is re-sent on top and stands. A group refused because this tab's own earlier save beat it (the stored writer is this tab's, or one it adopted) is re-sent on top and never counts as discarded. `id taken`, `deleted`, `missing`, `forbidden` and the two uniqueness rules each take their own silent path (ACCT-013, ACCT-045, ACCT-052, COLLAB-054).
8. When the network or the server fails, it retries silently after 2, 4, 8, 16, 32, then every 60 seconds, with the latest state and the original bases, and the status word reads `○ OFFLINE` (ACCT-040, ACCT-041). When the session is gone, saving stops and the pending store is kept (ACCT-043).

## 1. Save one field group of one item

A question's fill, from the floating toolbar. One act, one change, one field group: the node's `style` (ACCT-012).

```tsx
// apps/web/components/canvas/FillSwatches.tsx (feature code)
import { set, PALETTE, type Question } from "@/lib/model";
import { useCanvas } from "@/lib/store";

export function FillSwatches({ question }: { question: Question }) {
  const canvas = useCanvas();
  return (
    <div className="swatches">
      {PALETTE.map((fill) => (
        <button
          key={fill}
          aria-pressed={question.style.fill === fill}
          // CANVAS-039: a style change is one step on the canvas's stack.
          // ACCT-010 to ACCT-016 and ACCT-052 happen behind this one call (steps 1 to 8 above).
          onClick={() => canvas.act("canvas", [set(question.id, "style", { style: { ...question.style, fill } })])}
        />
      ))}
    </div>
  );
}
```

`set(question.id, "style", …)` compiles only because `question.id` is a `NodeId` and `style` is a node group whose value is `{ style: NodeStyle }`. `set(question.id, "frame", …)` and `set(question.id, "style", { fill })` are compile errors.

The same save while the field is being typed in. A section header IS the node's text (DOC-020, INV-003), typed on the page, so it lands on the page's stack and coalesces by EDIT-081:

```tsx
// apps/web/components/doc/SectionHeader.tsx (feature code)
import { useRef } from "react";
import type { DocId, NodeId } from "@/lib/model";
import { useCanvas, type Field } from "@/lib/store";

export function SectionHeader({ node, doc }: { node: NodeId; doc: DocId }) {
  const canvas = useCanvas();
  const field = useRef<Field<"node", "text"> | null>(null);
  return (
    <h1
      contentEditable
      onFocus={() => {
        // COLLAB-051: while focused, a remote change to this text is held off the screen.
        // COLLAB-053: if someone else deletes the node, onLost ends the edit.
        field.current = canvas.focus(node, "text", { stack: { page: doc }, onLost: showLostToast });
      }}
      // Applies at once and saves on the item's 350 ms debounce (ACCT-010). Edits coalesce into one
      // page step until a 1 s pause, seal() or release() (EDIT-081). If the server refuses the text
      // because someone saved it meanwhile, the store re-sends it on top while focused (ACCT-016).
      onInput={(e) => field.current?.edit({ text: e.currentTarget.textContent ?? "" })}
      onKeyDown={(e) => isCaretMove(e) && field.current?.seal()}
      // Ends the step and drops the hold, so a held remote text shows if you typed nothing after it (COLLAB-051).
      onBlur={() => {
        field.current?.release();
        field.current = null;
      }}
    />
  );
}
```

And during a gesture. A resize holds the node until release; the release saves on top of anything held meanwhile and stands (COLLAB-051, ACCT-014):

```ts
// apps/web/components/canvas/useResize.ts (feature code)
function startResize(canvas: CanvasSession, id: NodeId) {
  const grip = canvas.grip([id], { onLost: showLostToast }); // COLLAB-053: deletion ends the gesture
  return {
    // CANVAS-039: one step. OM-037: the feature clamps to 60x36 before it hands over the box.
    end: (box: Rect) => grip.commit("canvas", [set(id, "box", clampBox(box))]),
    cancel: () => grip.cancel(),
  };
}
```

## 2. Load a canvas on entry

The app's screen state does three things: show the bare canvas surface, open the canvas, and show the failure sentence if that fails. Everything else is inside `openCanvas`.

```tsx
// apps/web/components/App.tsx (feature code)
async function enter(id: CanvasId) {
  setScreen({ kind: "canvas", id, canvas: "loading" }); // ACCT-027: the bare canvas surface, nothing on it
  try {
    // One open canvas per tab: a newer enter() supersedes this one inside the store (graft from candidate C),
    // which also covers StrictMode's double effect. No AbortController in the app.
    const canvas = await openCanvas(world, id);
    setScreen({ kind: "canvas", id, canvas });
  } catch (cause) {
    if (isSuperseded(cause)) return;
    console.error("Thought Map couldn't load the canvas", cause);
    setScreen({ kind: "canvas", id, canvas: "failed" }); // ACCT-028
  }
}

function leave(canvas: CanvasSession) {
  canvas.close(); // ACCT-027: stops live changes; the undo stacks go with the session (WS-006)
  setScreen({ kind: "workspace" }); // its unconfirmed changes keep draining in the background
}
```

What `openCanvas` does, in order. It delegates to the session class's static `open`, the only code that can reach the session's private methods. This is store code, shown so the order of the rules is visible:

```ts
// apps/web/lib/store/canvas.ts, class Session (not exported)
static async open(world: WorldStore, id: CanvasId): Promise<CanvasSession> {
  const s = world.sync[internals];
  s.supersede(id); // closes the session that was open and rejects its unfinished open with CanvasSuperseded
  if (!world.view().canvases.some((c) => c.id === id)) throw new CanvasUnavailable(id);
  world.act(enterCanvas(id, Date.now())); // WS-003: atHome false, curCanvasId, lastOpened
  const session = new Session(id, world, s); // fresh canvas and page stacks: WS-006, CANVAS-041, EDIT-084
  const resume = s.outbox(id).holdSends(); // ACCT-017, ACCT-073: catch up before this canvas sends
  const live = session.#listen(); // ACCT-027, ACCT-018: live rows start now and wait in a buffer
  try {
    const rows = await readCanvasItems(s.client, id); // keyset-paged under max_rows; ACCT-063: malformed data throws
    s.assertCurrent(session); // a newer open superseded this one: throws CanvasSuperseded
    session.#receive(rows); // the same merge every live row takes; see call site 3
    await s.adoptFor(id); // ACCT-027, ACCT-073: this canvas's pending entries laid over before the first render
    live.flush(); // rows that arrived during the read; the merge ignores order and repeats
    return session;
  } catch (cause) {
    session.close();
    throw cause; // ACCT-028; the pending store is untouched
  } finally {
    resume(); // the backlog for this canvas goes now, after its catch-up (ACCT-073)
  }
}
```

The session never copies the role. `role()` reads this canvas's entry in the world, so a live demotion has one owner. The session watches the world: a drop to viewer ends every hold through `onLost` and discards unsent changes (COLLAB-019), and an entry that leaves the world closes the session (COLLAB-020).

Missing fields default inside `readCanvasItems` (ACCT-024, CLIP-011, OM-038), and legacy shapes load as they are: frozen blocks, duplicate sections and zero-section documents (OM-023, OM-040, DEL-028). The view the canvas restores comes from the user's placement, which the world already holds (WS-001, WS-005).

## 3. Apply a remote change without touching the undo stacks

A remote change has no caller in feature code, and that is the point. It enters through one adapter, which turns a transport payload into a parsed row, and through one private method of the session. A feature sees only the result: `useItem` re-renders with the new value unless the item is held.

The adapter. It is the one place a live payload is parsed. A second transport (NEW-72's trigger broadcast) is a second adapter with the same signature (ACCT-055):

```ts
// apps/web/lib/store/live.ts (store code)
export function postgresChangesFeed(client: SupabaseClient): LiveFeed {
  return {
    open(canvas, deliver, state) {
      const frame = frameBuffer(deliver); // flushes once per animation frame: COLLAB-050's same-frame cut
      const channel = client
        .channel(`items:${canvas}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "items", filter: `canvas_id=eq.${canvas}` },
          (payload) => {
            const row = parseItemRow(payload.new); // the boundary: wire row to Inbound
            if ("malformed" in row) return console.error("Ignored a malformed live row", row.malformed);
            frame.push(row);
          })
        .subscribe((status) => state(status === "SUBSCRIBED" ? "up" : "down")); // down: OFFLINE (ACCT-040)
      return () => void client.removeChannel(channel);
    },
  };
}
```

The session's private `#receive`. Rows from the load, from live delivery, from a catch-up and from the server's answers to this tab's own writes all take this one path:

```ts
// apps/web/lib/store/canvas.ts, class Session (not exported)
#receive(frame: readonly Inbound[]): void {
  const before = this.view();
  for (const row of frame) {
    // Per group, the higher version wins; the merge is idempotent and order-free, so a row seen
    // twice, or a live row that beats the load it overlaps, changes nothing (ACCT-066).
    this.#received.set(row.id, merge(this.#received.get(row.id), row, this.sync.mine));
  }
  const after = this.#rebuild(frame); // shown = unconfirmed, else held, else received (COLLAB-051)
  this.#reportRemovals(before, after, frame); // COLLAB-053: onLost for focus and grip, onRemoved listeners
  this.#watchEmptied(before, after); // DEL-027, NEW-61: a doc left with no sections is deleted after a settle window
  this.#emit();
  // INV-018, COLLAB-052, CANVAS-041: nothing here reaches this.#stacks. Steps are built only by
  // act, undo and redo, from Edits, and none of them accepts an Inbound.
}
```

The type system keeps the two paths apart:

```ts
// @ts-expect-error: a received row is not a Change. Nothing remote can be acted, so nothing remote can be undone.
canvas.act("canvas", [inboundRow]);
// @ts-expect-error: receive is not on CanvasSession, and #receive is private at runtime too.
canvas.receive([inboundRow]);
```

Echoes of this tab's own saves arrive here too. The merge tells them apart by writer id. A row whose writer is this tab's, or one this tab adopted, never counts as "someone else saved since". A row from the user's other tab counts like anyone else's (ACCT-044, COLLAB-056), but its deletions never toast.

A feature that only draws does nothing special:

```tsx
function NodeLabel({ id }: { id: NodeId }) {
  const node = useItem(id); // a remote retitle lands here within a second (COLLAB-050)
  return <span>{node?.text}</span>;
}
```

The open document watches for its own deletion through the one removal event:

```ts
useEffect(() => canvas.onRemoved((r) => {
  if (r.id === openDocId && !r.fromYou) closeDocWithToast(r.by); // COLLAB-053, DEL-051
}), [canvas, openDocId]);
```

## 4. Replay the pending store after a load

The app's boot. Replay has no call of its own: `openWorld` loads the workspace layer and then replays, so no boot path can load without replaying (ACCT-020, ACCT-073), and a failed load replays nothing (ACCT-075).

```tsx
// apps/web/components/App.tsx (feature code)
useEffect(() => {
  let live = true;
  let sync: Sync | null = null;
  (async () => {
    const { data } = await supabase.auth.getSession();
    if (!live) return;
    if (!data.session) return setScreen({ kind: "signedOut", note: null });
    // Mints this tab's writer id and holds its lock (ACCT-044), opens the pending store or falls back
    // to memory (ACCT-076), and discards every other user's entries (ACCT-061, ACCT-074).
    sync = await startSync({ client: supabase, session: data.session, notify: showNotice });
    // Seam: claim_invites() runs here once sharing exists (ACCT-020, COLLAB-015).
    try {
      const { world, landing } = await openWorld(sync); // load, then replay every canvas but `landing`
      if (!live) return;
      setScreen({ kind: "workspace", sync, world });
      if (landing) void enter(landing); // WS-001; its entries replay inside openCanvas, after its catch-up
    } catch (cause) {
      console.error("Thought Map couldn't load the account's world", cause);
      if (live) setScreen({ kind: "failed" }); // ACCT-021; ACCT-075: the pending store is untouched
    }
  })();
  return () => {
    live = false;
    void sync?.stop(); // StrictMode runs this effect twice; stop keeps the pending store and is idempotent
  };
}, []);
```

`showNotice` receives `{ kind: "discarded", items }` for the toast `N offline edits discarded — someone changed those first` (ACCT-017) and `{ kind: "sessionLost", pending }` for the sign-in note of ACCT-043.

What `openWorld` and `replay` do. Store code:

```ts
// apps/web/lib/store/workspace.ts (store code)
export async function openWorld(sync: Sync): Promise<{ world: WorldStore; landing: CanvasId | null }> {
  const s = sync[internals];
  const loaded = await loadWorld(s.client, s.user); // ACCT-020: one round; throws on malformed data
  const landing = landingCanvas(loaded); // WS-001
  await s.replay(loaded, landing); // ACCT-073
  return { world: new WorldHolder(loaded, s), landing };
}

// apps/web/lib/store/sync.ts, class Engine (not exported)
async replay(world: World, except: CanvasId | null): Promise<void> {
  const entries = await this.pending.load(this.user); // this user's only; others were purged at start
  // An entry belongs to the tab whose writer made it. A tab holds a Web Lock on its writer id for its
  // whole life, so an entry whose lock is free is an orphan of a closed or reloaded tab. This tab
  // adopts it and sends it under its original writer id, so an earlier send of it whose reply was
  // lost cannot refuse it (why.md, Risk). Entries of live tabs are theirs to send (ACCT-044).
  // save_items takes one writer per call, so an adopted slot goes out on its own under its writer,
  // and a change this tab makes to that item afterwards waits for it and goes under this tab's.
  const mine = await this.locks.adoptOrphans(entries);
  const drain = this.drains.open(); // ACCT-017: one toast once every replayed write is answered
  for (const [canvas, group] of byCanvas(mine)) {
    const entry = world.canvases.find((c) => c.id === canvas);
    if (!entry || entry.role === "viewer") {
      await this.pending.remove(group); // ACCT-073, ACCT-065: canvas gone or not editable, dropped silently
      continue;
    }
    if (canvas === except) continue; // openCanvas adopts these after its catch-up
    this.outbox(canvas).adopt(group, drain); // ACCT-071: each keeps its writer, base and create key
  }
  drain.seal();
}
```

Then, per write, the server decides (ACCT-073). A create entry is sent as a create with its stored key: it inserts the item whole, or, when an earlier send had landed, applies only the groups no one has saved since. A deletion entry deletes, and a `missing` answer to it is the ACCT-013 no-op. An entry whose item someone else deleted, or whose canvas is gone, is dropped silently. An entry refused as stale is dropped, and it counts toward the toast only when the server's value differs from the one sent, so a create whose earlier send had already landed never counts (ACCT-017).

The app never manages the store's lifetime beyond these calls. A lost session is the engine's to notice, whether from a 401 or from an auth event the user did not cause. It halts saving, keeps the store, and sends `sessionLost` (ACCT-043). `sync.signOut()` empties this user's entries and then signs the browser out, in that order, so the sign-out is never read as a lost session (ACCT-031, ACCT-074). `startSync` wires `pagehide` and `beforeunload` itself. The leave-page prompt is armed while a change sits in a debounce window, or while anything is unconfirmed and IndexedDB was refused (ACCT-042, ACCT-076).

## 5. Record an undo step, and undo it

**Recording.** A feature records a step by naming a stack in `act`. It never builds a step, never computes a before-value and never stores a version. One act is one step.

```ts
// A drop into a frame: the move, the sections it adds and removes, and the frames' growth are one canvas step (FRAME-032).
canvas.act("canvas", [...moves, ...membershipChanges, ...frameGrowth]);

// The end-of-question dialog's Delete everywhere: the node's deletion is one canvas step; the document
// and answer changes land in the same act but on no stack (INV-009, CANVAS-039, DEL-010).
canvas.act("canvas", [remove(node.id), ...answerAndDocChanges.map(offStack)]);

// Compile: on no stack at all (DOC-014, EDIT-085).
canvas.act("none", compilePlan(view, selection));
```

Typing coalesces through `focus` (call site 1). On `{ page }` a run ends at a 1 s pause, `seal()`, `release()` or any other act (EDIT-081). On `"canvas"`, the node editor's whole focus is one step, the "node text commit" of CANVAS-039.

**Undoing.** The keyboard layer picks the stack by KEY-014 and asks the store.

```ts
// apps/web/components/canvas/useUndoKeys.ts (feature code)
function onUndoChord(e: KeyboardEvent) {
  if (inNativeUndoField(e.target)) return; // KEY-014: the node editor and rename inputs keep native undo
  const stack: Stack = activeStack(layout, activeSide, openDocId, pageChipArmed); // KEY-014, NEW-62
  const result = e.shiftKey ? canvas.redo(stack) : canvas.undo(stack);
  if (!result.applied) return;
  clearSelectionAndPopovers(); // CANVAS-040, last sentence
  restoreCaret(result.memo); // EDIT-083: the memo the page passed to act
}
```

**How undo writes back**, inside the session:

```ts
// apps/web/lib/store/canvas.ts, class Session (not exported)
undo(stack: Stack): Undone {
  if (this.role() === "viewer") return { applied: false }; // CANVAS-038: inert while the map is read-only
  for (let step = this.#stacks.popUndo(stack); step; step = this.#stacks.popUndo(stack)) {
    // Per group: skip it when anyone else saved it after the version the step was based on; their
    // change stands. Undoing a creation deletes only when no group was saved by anyone else since.
    // Undoing a deletion restores (CANVAS-040, EDIT-082).
    const plan = planStep(step, this.#knowledge());
    if (!plan) continue; // nothing left to apply: dropped, and the next one is undone in the same press
    if (emptiedDocs(this.view(), project(this.view(), plan.edits)).length > 0) continue; // DEL-023, NEW-67
    void this.#commit(plan.edits); // the path act takes: one act that saves like any edit (ACCT-011, ACCT-015)
    this.#stacks.pushRedo(stack, plan.inverse); // moves to redo: no new step, and the redo stack is kept
    return { applied: true, memo: step.memo };
  }
  return { applied: false };
}
```

So the two paths differ in kind, not by a flag. **Undo** builds `Edit`s and commits them the way `act` does. They are saved, versioned and acknowledged like any edit, and the acknowledgment comes back through `#receive` carrying this tab's writer. **Remote** rows arrive only through `#receive`. They change the account's copy and the shown value, and they can make a later undo skip a group. They never push, pop or clear a step.

"Someone else saved since" is answered by one number per group, the highest version this tab has received from any other writer. It is not answered by "the group still holds the version the step saved". The two agree whenever another writer is involved. Only the first survives the user's own later steps: after undoing step N+1, the group holds a new version of this tab's, and step N must still apply. The step therefore records the version it was based on, which is known when the act is made. It never has to be updated when a save lands, so the 1 s typing clock and the 350 ms save clock never need to agree (EDIT-081, ACCT-010).

## The test that pins the rule (graft from candidate B)

```ts
// apps/web/lib/store/canvas.test.ts, against an in-memory LiveFeed and a fake Clock
it("a received row never enters or clears the undo stacks (INV-018, COLLAB-052, CANVAS-041)", () => {
  canvas.act("canvas", [set(id, "box", { x: 10, y: 0, w: 210, h: 88 })]);
  const before = depth(canvas, "canvas"); // one step, no redo
  feed.push(row(id, { text: { text: "Jun's title" } }, { text: 9 }, { text: "tab-b" }));
  expect(depth(canvas, "canvas")).toEqual(before);
  expect(canvas.view().item(id)?.text).toBe("Jun's title"); // COLLAB-050: a same-frame cut
  expect(canvas.undo("canvas").applied).toBe(true); // CANVAS-047: box and text are different groups
  expect(canvas.view().item(id)?.text).toBe("Jun's title"); // their text stands
});

it("a held group shows the remote value only on release (COLLAB-051)", () => {
  const field = canvas.focus(id, "text", { stack: "canvas", onLost: () => {} });
  feed.push(row(id, { text: { text: "Jun's title" } }, { text: 9 }, { text: "tab-b" }));
  expect(canvas.view().item(id)?.text).toBe("Why do we sleep?");
  field.release();
  expect(canvas.view().item(id)?.text).toBe("Jun's title");
});
```

## What a feature never does

- Never calls `saveItems`, `rpc`, `from(...)`, IndexedDB or `navigator.locks`. Lint blocks importing `@/lib/items` and `@/lib/store/*` from outside the store.
- Never computes a position key or mints an id. `view.slot` and `create` do.
- Never reads or writes a version, a writer id, a create key or a pending entry.
- Never pushes to or clears an undo stack, except by naming a stack in `act`.
- Never applies a received row. It cannot: `receive` is not on `CanvasSession`.
- Never restores a deleted item. Only undo restores (OM-035, ACCT-013).

## Seams, named and not designed here

- **Presence** (pointers, selections, carets, live gestures, COLLAB-041 to COLLAB-045) gets its own broadcast-and-presence channel per canvas (ACCT-055). It would hang off `CanvasSession` as a separate `presence` object and never touch the three layers.
- **Sharing** (`claim_invites`, `invite`, `set_role`, `remove_member`, ACCT-053). `claim_invites()` runs between `startSync` and `openWorld`. Live role changes, new memberships and loss of access arrive on a per-world feed that updates the world's canvas entries. Open sessions follow from the world (COLLAB-016, COLLAB-019, COLLAB-020, ACCT-018).
- **Account deletion** calls `delete_account()`, then `sync.signOut()`, which empties the pending store like any sign-out (ACCT-032, ACCT-074).
