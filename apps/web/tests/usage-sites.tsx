// The call sites of docs/design/object-model-store/usage.md, compiled against the real modules.
// Nothing runs this file; `npm run typecheck` covers it. A change to the store that breaks a
// feature's view of it fails here first.
import { useEffect, useRef } from "react";
import { PALETTE, create, offStack, remove, sectionMarker, set, type DocId, type NodeId, type Question, type Rect } from "@/lib/model";
import { isSuperseded, openCanvas, useCanvas, useItem, type CanvasSession, type Field, type Stack, type WorldStore } from "@/lib/store";

// Call site 1: one field group of one item.
export function FillSwatches({ question }: { question: Question }) {
  const canvas = useCanvas();
  return (
    <div className="swatches">
      {PALETTE.map((fill) => (
        <button
          key={fill}
          aria-pressed={question.style.fill === fill}
          onClick={() => canvas.act("canvas", [set(question.id, "style", { style: { ...question.style, fill } })])}
        />
      ))}
    </div>
  );
}

declare const showLostToast: () => void;
declare const isCaretMove: (e: unknown) => boolean;

export function SectionHeader({ node, doc }: { node: NodeId; doc: DocId }) {
  const canvas = useCanvas();
  const field = useRef<Field<"node", "text"> | null>(null);
  return (
    <h1
      contentEditable
      onFocus={() => {
        field.current = canvas.focus(node, "text", { stack: { page: doc }, onLost: showLostToast });
      }}
      onInput={(e) => field.current?.edit({ text: e.currentTarget.textContent ?? "" })}
      onKeyDown={(e) => isCaretMove(e) && field.current?.seal()}
      onBlur={() => {
        field.current?.release();
        field.current = null;
      }}
    />
  );
}

declare const clampBox: (box: Rect) => Rect;
export function startResize(canvas: CanvasSession, id: NodeId) {
  const grip = canvas.grip([id], { onLost: showLostToast });
  return {
    end: (box: Rect) => grip.commit("canvas", [set(id, "box", clampBox(box))]),
    cancel: () => grip.cancel(),
  };
}

// Call site 2: load a canvas on entry.
declare const world: WorldStore;
declare const setScreen: (screen: unknown) => void;
export async function enter(id: Parameters<typeof openCanvas>[1]) {
  setScreen({ kind: "canvas", id, canvas: "loading" });
  try {
    const canvas = await openCanvas(world, id);
    setScreen({ kind: "canvas", id, canvas });
  } catch (cause) {
    if (isSuperseded(cause)) return;
    setScreen({ kind: "canvas", id, canvas: "failed" });
  }
}

// Call site 3: a feature that only draws.
export function NodeLabel({ id }: { id: NodeId }) {
  const node = useItem(id);
  return <span>{node?.text}</span>;
}
declare const openDocId: DocId;
declare const closeDocWithToast: (by: unknown) => void;
export function useDocRemoval(canvas: CanvasSession) {
  useEffect(
    () =>
      canvas.onRemoved((r) => {
        if (r.id === openDocId && !r.fromYou) closeDocWithToast(r.by);
      }),
    [canvas],
  );
}

// Call site 5: record a step, and undo it.
declare const canvas: CanvasSession;
declare const question: Question;
declare const activeStack: () => Stack;
declare const restoreCaret: (memo: unknown) => void;
export function examples() {
  const view = canvas.view();
  const created = create("doc", { name: "", createdAt: 0, frame: { x: 0, y: 0, w: 1, h: 1 }, pos: view.slot({ of: "library" }, "first") });
  canvas.act("none", [created, sectionMarker(question.id, created.id, view.slot({ of: "doc", doc: created.id }, "first"))]);
  void view.slot({ of: "stack" }, "last");
  canvas.act("canvas", [remove(question.id), offStack(remove(created.id))]);
  const result = canvas.undo(activeStack());
  if (result.applied) restoreCaret(result.memo);

  // @ts-expect-error: frame is a document group, not a node group.
  set(question.id, "frame", { frame: { x: 0, y: 0, w: 1, h: 1 } });
  // @ts-expect-error: a group's value is the group's whole field set.
  set(question.id, "style", { fill: "#FCE7DA" });
  // @ts-expect-error: receive is not on CanvasSession.
  canvas.receive([]);
}
