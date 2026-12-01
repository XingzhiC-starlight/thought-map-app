import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { remove, type BlockId, type DocId, type Mark } from "@/lib/model";
import { useCanvasView, type Field } from "@/lib/store";
import { useCtl } from "../controller";
import { useShell } from "../shell";
import { fieldHtml, fieldOf, offsetOf, readField, setCaret } from "./dom";
import {
  PAGE_TYPE,
  backspaceAtStart,
  bodyRanges,
  copySpan,
  deleteRows,
  deleteSpan,
  enterInBody,
  enterInHeader,
  formName,
  indent,
  insertBelow,
  listMarker,
  marked,
  marksAfterTyping,
  markdownTrigger,
  pageRows,
  pasteAt,
  readPagePaste,
  rowsSpan,
  toggleMarks,
  trailingBlock,
  turnInto,
  typedBold,
  type Caret,
  type Ctx,
  type Edit,
  type FormName,
  type MarkKind,
  type Point2,
  type Row,
  type Span,
} from "./model";

// The page (DOC-060 to DOC-088, EDIT-001 to EDIT-091): one editable surface whose rows are fields
// over the document's blocks. Typing within a row is native and read back on input; every edit at a
// row's edge, across rows or on a block selection goes through model.ts as one act on the page's stack.

type Held = { id: string; kind: "header" | "body"; field: Field<"node", "text"> | Field<"block", "text"> };
type BlockSel = { anchor: number; focus: number };
type Menu = { row: BlockId; which: "insert" | "actions" } | null;

const two = (n: number) => String(n).padStart(2, "0");

export function Page({ doc, editable }: { doc: DocId; editable: boolean }) {
  const ctl = useCtl();
  const view = useCanvasView((v) => v);
  const layout = useShell((s) => s.layout);
  const fullWidth = useShell((s) => !!s.docStates[doc]?.fullWidth);
  const flashing = useShell((s) => s.flashing);
  const reveal = useShell((s) => s.reveal);
  const gesture = useShell((s) => s.gesture);
  const rows = useMemo(() => pageRows(view, doc), [view, doc]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const held = useRef<Held | null>(null);
  const armed = useRef<{ bold?: boolean; highlight?: boolean } | null>(null);
  const pendingCaret = useRef<{ caret: Caret; then?: string } | null>(null);
  const lastSelectAll = useRef(0);
  const [blockSel, setBlockSel] = useState<BlockSel | null>(null);
  const blockSelRef = useRef(blockSel);
  blockSelRef.current = blockSel;
  const [menu, setMenu] = useState<Menu>(null);
  const [turnMenu, setTurnMenu] = useState(false);
  const [badge, setBadge] = useState<BlockId | null>(null);
  const [bar, setBar] = useState<{ x: number; y: number; span: Span } | null>(null);
  const [room, setRoom] = useState(200);
  const dragging = useRef(false);
  const lineTop = useRef<number | null>(null);

  const ctx = useCallback(
    (): Ctx => {
      const s = ctl.shell.get();
      return { view: ctl.view(), doc, prefs: ctl.prefs(), rows: pageRows(ctl.view(), doc), center: { x: (s.viewport.w / 2 - s.pan.x) / s.zoom, y: (s.viewport.h / 2 - s.pan.y) / s.zoom } };
    },
    [ctl, doc],
  );

  // ---- fields and the caret ----

  const release = useCallback(() => {
    held.current?.field.release();
    held.current = null;
  }, []);
  useEffect(() => release, [release]);

  const caretNow = useCallback((): Caret | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const f = fieldOf(sel.focusNode);
    if (!f || !root.current?.contains(f)) return null;
    return { block: f.dataset.field as BlockId, offset: offsetOf(f, sel.focusNode!, sel.focusOffset) };
  }, []);

  /** The selection as rows and offsets, start before end; null outside the page. */
  const spanNow = useCallback((): Span | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const a = fieldOf(sel.anchorNode);
    const f = fieldOf(sel.focusNode);
    if (!a || !f || !root.current?.contains(a) || !root.current.contains(f)) return null;
    const rs = rowsRef.current;
    const ai = rs.findIndex((r) => r.id === a.dataset.field);
    const fi = rs.findIndex((r) => r.id === f.dataset.field);
    if (ai < 0 || fi < 0) return null;
    const ap: Point2 = { row: ai, offset: offsetOf(a, sel.anchorNode!, sel.anchorOffset) };
    const fp: Point2 = { row: fi, offset: offsetOf(f, sel.focusNode!, sel.focusOffset) };
    const before = ap.row < fp.row || (ap.row === fp.row && ap.offset <= fp.offset);
    return before ? { start: ap, end: fp } : { start: fp, end: ap };
  }, []);

  const focusCaret = useCallback((c: Caret | null | undefined) => {
    if (!c) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-field="${c.block}"]`);
    if (!el) {
      pendingCaret.current = { caret: c };
      return;
    }
    el.focus({ preventScroll: true });
    setCaret(el, Math.min(c.offset, readField(el).text.length));
    clearance();
  }, []);

  /** One structural act on the page's stack; the caret lands where the edit says once its row exists. */
  const apply = useCallback(
    (edit: Edit | null, then?: string) => {
      if (!edit) return;
      const before = caretNow();
      release();
      if (edit.changes.length) ctl.act({ page: doc }, edit.changes, { caret: before });
      if (edit.minted) {
        ctl.arrived(edit.minted);
        if (edit.badge) {
          setBadge(edit.badge);
          setTimeout(() => setBadge((b) => (b === edit.badge ? null : b)), 2600);
        }
      }
      if (edit.toast) ctl.toast(edit.toast);
      if (edit.caret) pendingCaret.current = { caret: edit.caret, then };
      else if (edit.caret === null) {
        window.getSelection()?.removeAllRanges();
        root.current?.blur();
      }
    },
    [caretNow, ctl, doc, release],
  );

  useLayoutEffect(() => {
    const p = pendingCaret.current;
    if (!p) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-field="${p.caret.block}"]`);
    if (!el) return;
    pendingCaret.current = null;
    root.current!.focus({ preventScroll: true });
    setCaret(el, Math.min(p.caret.offset, readField(el).text.length));
    clearance();
    if (p.then) document.execCommand("insertText", false, p.then);
  });

  // EDIT-083: the caret returns to where it was before the undone step.
  useEffect(
    () =>
      ctl.onPage((e) => {
        if (e.kind === "undo") {
          const m = e.memo as { caret?: Caret | null } | undefined;
          release();
          if (m?.caret) pendingCaret.current = { caret: m.caret };
          requestAnimationFrame(() => {
            if (pendingCaret.current) focusCaret(pendingCaret.current.caret);
            pendingCaret.current = null;
          });
        } else focusCaret({ block: e.block, offset: e.at === "start" ? 0 : 1e9 });
      }),
    [ctl, focusCaret, release],
  );

  /** DOC-084, DOC-087: keep the caret clear of the visible bottom. */
  function clearance() {
    const sc = scroll.current;
    const sel = window.getSelection();
    if (!sc || !sel || sel.rangeCount === 0) return;
    const r = sel.getRangeAt(0).getBoundingClientRect();
    const rect = r.height ? r : (sel.focusNode?.nodeType === 1 ? (sel.focusNode as Element) : sel.focusNode?.parentElement)?.getBoundingClientRect();
    if (!rect) return;
    const box = sc.getBoundingClientRect();
    const gap = box.height < 360 ? box.height / 3 : 120;
    const over = rect.bottom - (box.bottom - gap);
    if (over > 0) sc.scrollTop += over;
  }

  /** Opens the Field for the row the caret types in (COLLAB-051), releasing any other. */
  const fieldFor = (row: Row): Held => {
    const h = held.current;
    if (h && h.id === row.id) return h;
    release();
    const opts = { stack: { page: doc }, onLost: ctl.onLost } as const;
    const field = row.kind === "header" ? ctl.session.focus(row.node, "text", opts) : ctl.session.focus(row.id, "text", opts);
    held.current = { id: row.id, kind: row.kind, field };
    return held.current;
  };

  // ---- input (EDIT-007, EDIT-008, EDIT-068, EDIT-069) ----

  const onInput = () => {
    if (!editable) return;
    const sel = window.getSelection();
    const f = fieldOf(sel?.focusNode ?? null);
    if (!f) return;
    const i = rowsRef.current.findIndex((r) => r.id === f.dataset.field);
    const row = rowsRef.current[i];
    if (!row) return;
    const { text: raw } = readField(f);
    const caret = offsetOf(f, sel!.focusNode!, sel!.focusOffset);
    setBar(null);
    if (row.kind === "header") {
      const text = raw.replace(/\n/g, " ");
      (fieldFor(row).field as Field<"node", "text">).edit({ text });
      clearance();
      return;
    }
    let text = raw;
    let marks = marksAfterTyping(row.text, row.marks, text, armed.current);
    const bold = typedBold(text, marks, caret);
    if (bold) {
      text = bold.text;
      marks = bold.marks;
    }
    if (row.block.kind === "p" && /^(# |- |1\. )/.test(text) && !/^(# |- |1\. )/.test(row.text)) {
      const c = ctx();
      const patched = { ...c, rows: c.rows.map((r) => (r.id === row.id && r.kind === "body" ? { ...r, text, marks } : r)) };
      const edit = markdownTrigger(patched, i, text);
      if (edit) {
        f.innerHTML = fieldHtml(row.text, row.marks);
        apply(edit);
        return;
      }
    }
    (fieldFor(row).field as Field<"block", "text">).edit({ text, marks });
    if (bold) {
      f.innerHTML = fieldHtml(text, marks);
      setCaret(f, bold.caret);
      armed.current = { ...armed.current, bold: false }; // EDIT-069: typing past the closing `**` is plain
    }
    clearance();
  };

  // ---- keys (EDIT-012 to EDIT-024, EDIT-052, EDIT-055 to EDIT-067, KEY-030) ----

  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key;
    if (mod && k.toLowerCase() === "z") {
      e.preventDefault();
      e.stopPropagation();
      release();
      ctl.undo(e.shiftKey);
      return;
    }
    if (!editable) return;
    const bs = blockSelRef.current;
    const rs = rowsRef.current;
    if (k === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (turnMenu) return setTurnMenu(false);
      if (menu) return setMenu(null);
      if (bs) {
        setBlockSel(null);
        root.current?.blur();
        return;
      }
      const sp = spanNow();
      if (sp) {
        release();
        window.getSelection()?.removeAllRanges();
        setBlockSel({ anchor: sp.start.row, focus: sp.end.row });
      }
      return;
    }
    if (bs) {
      const lo = Math.min(bs.anchor, bs.focus);
      const hi = Math.max(bs.anchor, bs.focus);
      if (k === "ArrowUp" || k === "ArrowDown") {
        e.preventDefault();
        const d = k === "ArrowUp" ? -1 : 1;
        const f = Math.max(0, Math.min(rs.length - 1, bs.focus + d));
        setBlockSel(e.shiftKey ? { anchor: bs.anchor, focus: f } : { anchor: f, focus: f });
        return;
      }
      if (k === "Enter") {
        e.preventDefault();
        setBlockSel(null);
        focusCaret({ block: rs[lo].id, offset: rs[lo].text.length });
        return;
      }
      if (k === "Backspace" || k === "Delete") {
        e.preventDefault();
        setBlockSel(null);
        apply(deleteRows(ctx(), lo, hi));
        return;
      }
      if (k === "Tab") {
        e.preventDefault();
        apply(
          indent(
            ctx(),
            rs.slice(lo, hi + 1).map((_, j) => lo + j),
            e.shiftKey ? -1 : 1,
          ),
        );
        return;
      }
      if (mod && k.toLowerCase() === "a") {
        e.preventDefault();
        setBlockSel({ anchor: 0, focus: rs.length - 1 });
        return;
      }
      if (mod && (k.toLowerCase() === "b" || (e.shiftKey && k.toLowerCase() === "h"))) {
        e.preventDefault();
        apply(toggleMarks(ctx(), rowsSpan(rs, lo, hi), k.toLowerCase() === "b" ? "bold" : "highlight"));
        return;
      }
      if (!mod && k.length === 1) e.preventDefault(); // EDIT-052
      return;
    }
    const sp = spanNow();
    if (!sp) return;
    const row = rs[sp.start.row];
    const collapsed = sp.start.row === sp.end.row && sp.start.offset === sp.end.offset;
    const multi = sp.start.row !== sp.end.row;
    if (mod && k.toLowerCase() === "a") {
      e.preventDefault();
      const now = Date.now();
      const whole = !multi && sp.start.offset === 0 && sp.end.offset === row.text.length;
      if (whole && now - lastSelectAll.current < 4000) {
        release();
        window.getSelection()?.removeAllRanges();
        setBlockSel({ anchor: 0, focus: rs.length - 1 });
      } else {
        const el = root.current!.querySelector<HTMLElement>(`[data-field="${row.id}"]`)!;
        setCaret(el, 0, row.text.length);
      }
      lastSelectAll.current = now;
      return;
    }
    if (mod && (k.toLowerCase() === "b" || (e.shiftKey && k.toLowerCase() === "h"))) {
      e.preventDefault();
      const kind: MarkKind = k.toLowerCase() === "b" ? "bold" : "highlight";
      if (row.kind === "header" && !multi) return;
      if (collapsed) {
        const on = row.kind === "body" && sp.start.offset > 0 && marked(rs, { start: { row: sp.start.row, offset: sp.start.offset - 1 }, end: sp.start }, kind);
        armed.current = { ...armed.current, [kind]: !on };
        return;
      }
      const c = caretNow();
      apply(toggleMarks(ctx(), sp, kind));
      if (c) pendingCaret.current = null;
      requestAnimationFrame(() => restoreSpan(sp));
      return;
    }
    if (mod && (k.toLowerCase() === "i" || k.toLowerCase() === "u")) return e.preventDefault();
    if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown" || k === "Home" || k === "End") {
      held.current?.field.seal();
      armed.current = null;
      if (k === "ArrowUp" || k === "ArrowDown") {
        if (e.shiftKey) return;
        // Vertical moves stay native inside a row; at a row's first or last line they hop rows.
        return;
      }
      return;
    }
    if (k === "Tab") {
      const items = multi ? bodyRanges(rs, sp).map((x) => rs.indexOf(x.row)) : row.kind === "body" && row.block.kind === "li" ? [sp.start.row] : [];
      if (items.length === 0 && !(multi || (row.kind === "body" && row.block.kind === "li"))) return;
      e.preventDefault();
      apply(indent(ctx(), items, e.shiftKey ? -1 : 1));
      if (multi) requestAnimationFrame(() => restoreSpan(sp));
      else pendingCaret.current = { caret: { block: row.id, offset: sp.start.offset } };
      return;
    }
    if (k === "Enter") {
      e.preventDefault();
      if (multi) return apply(deleteSpan(ctx(), sp));
      if (row.kind === "header") return apply(enterInHeader(ctx(), sp.start.row, collapsed && sp.start.offset === 0));
      if (e.shiftKey) {
        const text = row.text.slice(0, sp.start.offset) + "\n" + row.text.slice(sp.end.offset);
        const marks = marksAfterTyping(row.text, row.marks, text, null);
        const el = root.current!.querySelector<HTMLElement>(`[data-field="${row.id}"]`)!;
        (fieldFor(row).field as Field<"block", "text">).edit({ text, marks });
        el.innerHTML = fieldHtml(text, marks);
        setCaret(el, sp.start.offset + 1);
        clearance();
        return;
      }
      return apply(enterInBody(ctx(), sp.start.row, sp.start.offset, sp.end.offset));
    }
    if (k === "Backspace" || k === "Delete") {
      if (multi) {
        e.preventDefault();
        return apply(deleteSpan(ctx(), sp));
      }
      if (!collapsed) return;
      if (k === "Delete" && sp.start.offset >= row.text.length) return e.preventDefault(); // EDIT-023
      if (k === "Backspace" && sp.start.offset === 0) {
        e.preventDefault();
        if (row.kind === "header") {
          if (row.text === "") {
            release();
            ctl.requestDeleteQuestion(row.node);
          }
          return;
        }
        return apply(backspaceAtStart(ctx(), sp.start.row));
      }
      return;
    }
    if (multi && !mod && k.length === 1) {
      e.preventDefault();
      apply(deleteSpan(ctx(), sp), k);
    }
  };

  const restoreSpan = (sp: Span) => {
    const rs = rowsRef.current;
    const a = root.current?.querySelector<HTMLElement>(`[data-field="${rs[sp.start.row]?.id}"]`);
    const b = root.current?.querySelector<HTMLElement>(`[data-field="${rs[sp.end.row]?.id}"]`);
    if (!a || !b) return;
    const sel = window.getSelection()!;
    const { node: an, offset: ao } = pointIn(a, sp.start.offset);
    const { node: bn, offset: bo } = pointIn(b, sp.end.offset);
    sel.setBaseAndExtent(an, ao, bn, bo);
    updateBar();
  };

  // React's onBeforeInput only reports character insertion, so structural inputs are caught natively.
  const onBeforeInput = (ie: InputEvent) => {
    const e = ie;
    const t = ie.inputType ?? "";
    if (!editable) return e.preventDefault();
    if (t === "insertParagraph" || t === "insertLineBreak" || t.startsWith("history") || t.startsWith("format") || t === "insertFromDrop" || t === "deleteByDrag" || t === "insertFromPaste") {
      e.preventDefault();
      return;
    }
    const sp = spanNow();
    if (sp && sp.start.row !== sp.end.row) {
      e.preventDefault();
      apply(deleteSpan(ctx(), sp), t === "insertText" && ie.data ? ie.data : undefined);
    }
  };

  // ---- clipboard (EDIT-070 to EDIT-075) ----

  const selectedSpan = (): Span | null => {
    const bs = blockSelRef.current;
    if (bs) return rowsSpan(rowsRef.current, Math.min(bs.anchor, bs.focus), Math.max(bs.anchor, bs.focus));
    const sp = spanNow();
    if (!sp || (sp.start.row === sp.end.row && sp.start.offset === sp.end.offset)) return null;
    return sp;
  };
  const onCopy = (e: React.ClipboardEvent, cut = false) => {
    const sp = selectedSpan();
    if (!sp) return;
    e.preventDefault();
    e.stopPropagation();
    const out = copySpan(rowsRef.current, sp);
    e.clipboardData.setData("text/plain", out.plain);
    e.clipboardData.setData("text/html", out.html);
    try {
      e.clipboardData.setData(PAGE_TYPE, out.json);
    } catch {
      /* best effort */
    }
    if (cut && editable) removeSelection(sp);
  };
  const removeSelection = (sp: Span): Caret | null => {
    const bs = blockSelRef.current;
    if (bs) {
      setBlockSel(null);
      const lo = Math.min(bs.anchor, bs.focus);
      const edit = deleteRows(ctx(), lo, Math.max(bs.anchor, bs.focus));
      apply(edit);
      return edit?.caret ?? null;
    }
    if (sp.start.row !== sp.end.row) {
      const edit = deleteSpan(ctx(), sp);
      apply(edit);
      return edit.caret ?? null;
    }
    const row = rowsRef.current[sp.start.row];
    if (row.kind === "header") return { block: row.id, offset: sp.start.offset };
    const text = row.text.slice(0, sp.start.offset) + row.text.slice(sp.end.offset);
    apply({ changes: [{ op: "set", id: row.id, group: "text", value: { text, marks: marksAfterTyping(row.text, row.marks, text, null) } }], caret: { block: row.id, offset: sp.start.offset } });
    return { block: row.id, offset: sp.start.offset };
  };
  const onPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!editable) return;
    const d = e.clipboardData;
    const pasted = readPagePaste({ page: d.getData(PAGE_TYPE), html: d.getData("text/html"), plain: d.getData("text/plain") });
    if (pasted.length === 0) return;
    const sp = selectedSpan();
    let at: Caret | null = null;
    if (sp && (blockSelRef.current || sp.start.row !== sp.end.row || sp.start.offset !== sp.end.offset)) at = removeSelection(sp);
    else at = caretNow();
    if (!at) return;
    const c = ctx();
    const row = c.rows.findIndex((r) => r.id === at!.block);
    if (row < 0) return;
    apply(pasteAt(c, { row, offset: at.offset }, pasted));
  };

  // ---- selection bar (EDIT-061 to EDIT-064) ----

  const updateBar = useCallback(() => {
    const sc = scroll.current;
    if (!sc || dragging.current || !editable) return setBar(null);
    const bs = blockSelRef.current;
    const rs = rowsRef.current;
    let span: Span | null = null;
    let top: DOMRect | null = null;
    let bottom: DOMRect | null = null;
    if (bs) {
      const lo = Math.min(bs.anchor, bs.focus);
      const hi = Math.max(bs.anchor, bs.focus);
      span = rowsSpan(rs, lo, hi);
      top = root.current?.querySelector(`[data-field="${rs[lo].id}"]`)?.getBoundingClientRect() ?? null;
      bottom = root.current?.querySelector(`[data-field="${rs[hi].id}"]`)?.getBoundingClientRect() ?? null;
    } else {
      span = spanNow();
      const sel = window.getSelection();
      if (!span || !sel || sel.isCollapsed || sel.rangeCount === 0) return setBar(null);
      const rects = sel.getRangeAt(0).getClientRects();
      if (rects.length === 0) return setBar(null);
      top = rects[0];
      bottom = rects[rects.length - 1];
    }
    if (!span || !top || !bottom || bodyRanges(rs, span).length === 0) return setBar(null);
    const box = sc.getBoundingClientRect();
    let y = top.top - box.top + sc.scrollTop - 8;
    if (top.top - box.top - 8 - 40 < 8) y = bottom.bottom - box.top + sc.scrollTop + 8 + 40;
    setBar({ x: top.left - box.left + (bs ? 120 : top.width / 2), y, span });
  }, [editable, spanNow]);

  useEffect(() => {
    const onSel = () => {
      const sp = spanNow();
      const h = held.current;
      if (h && (!sp || sp.start.row !== sp.end.row || rowsRef.current[sp.start.row]?.id !== h.id)) release();
      if (!blockSelRef.current) updateBar();
    };
    document.addEventListener("selectionchange", onSel);
    return () => document.removeEventListener("selectionchange", onSel);
  }, [release, spanNow, updateBar]);
  useEffect(() => {
    if (blockSel) updateBar();
    else if (!spanNow()) updateBar();
  }, [blockSel, updateBar, spanNow]);

  // ---- pointer: margin drags, whitespace clicks (EDIT-051, DOC-068) ----

  const onScrollPointerDown = (e: React.PointerEvent) => {
    ctl.shell.set({ active: "page" });
    ctl.pageSide();
    const t = e.target as HTMLElement;
    if (t.closest("[data-field], .gutter-controls, .page-menu, .selection-bar, .placeholder-row")) {
      if (blockSelRef.current && !e.shiftKey) setBlockSel(null);
      if (blockSelRef.current && e.shiftKey) {
        const f = t.closest("[data-row]") as HTMLElement | null;
        const i = rowsRef.current.findIndex((r) => r.id === f?.dataset.row);
        if (i >= 0) {
          e.preventDefault();
          setBlockSel({ anchor: blockSelRef.current.anchor, focus: i });
        }
      }
      held.current?.field.seal();
      armed.current = null;
      dragging.current = true;
      const up = () => {
        dragging.current = false;
        window.removeEventListener("pointerup", up);
        setTimeout(updateBar, 0);
      };
      window.addEventListener("pointerup", up);
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX;
    const sy = e.clientY;
    const rowAt = (y: number) => {
      const els = [...(root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
      let idx = els.findIndex((el) => el.getBoundingClientRect().bottom >= y);
      if (idx < 0) idx = els.length - 1;
      return idx;
    };
    let moved = false;
    let raf = 0;
    let py = sy;
    const tick = () => {
      const sc = scroll.current;
      if (sc) {
        const r = sc.getBoundingClientRect();
        if (py < r.top + 40) sc.scrollTop -= Math.min(10, (10 * (r.top + 40 - py)) / 40);
        else if (py > r.bottom - 40) sc.scrollTop += Math.min(10, (10 * (py - (r.bottom - 40))) / 40);
      }
      if (moved) setBlockSel({ anchor: rowAt(sy), focus: rowAt(py) });
      raf = requestAnimationFrame(tick);
    };
    const move = (ev: PointerEvent) => {
      py = ev.clientY;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) >= 5 && rowsRef.current.length) {
        moved = true;
        release();
        window.getSelection()?.removeAllRanges();
        root.current?.focus({ preventScroll: true });
        dragging.current = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      cancelAnimationFrame(raf);
      dragging.current = false;
      if (moved) {
        updateBar();
        return;
      }
      setBlockSel(null);
      whitespaceClick(ev.clientY);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /** DOC-068. */
  const whitespaceClick = (y: number) => {
    const els = [...(root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? [])];
    const rs = rowsRef.current;
    const last = els[els.length - 1];
    if (last && y <= last.getBoundingClientRect().bottom) {
      let pick = 0;
      els.forEach((el, i) => {
        if (el.getBoundingClientRect().top <= y) pick = i;
      });
      return focusCaret({ block: rs[pick].id, offset: rs[pick].text.length });
    }
    if (!editable) return;
    apply(trailingBlock(ctx()));
  };

  // ---- the section chip's drop target (SPLIT-021 to SPLIT-025) ----

  useEffect(() => {
    ctl.pageDrop = {
      contains: (x, y) => {
        const r = scroll.current?.getBoundingClientRect();
        return !!r && x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 4;
      },
      slot: (_x, y) => {
        const sc = scroll.current;
        const rs = rowsRef.current;
        if (!sc || !root.current) return { before: "end", ordinal: 1 };
        const box = sc.getBoundingClientRect();
        const py = y - box.top + sc.scrollTop;
        const els = [...root.current.querySelectorAll<HTMLElement>("[data-row]")];
        const base = root.current.offsetTop;
        const cands: { at: number; before: BlockId | "end"; ordinal: number }[] = [];
        let ord = 0;
        els.forEach((el, i) => {
          const r = rs[i];
          if (r?.kind === "header") cands.push({ at: Math.max(2, base + el.offsetTop - 14), before: r.id, ordinal: ++ord });
        });
        const lastEl = els[els.length - 1];
        cands.push({ at: lastEl ? base + lastEl.offsetTop + lastEl.offsetHeight + 12 : 10, before: "end", ordinal: ord + 1 });
        const best = cands.reduce((m, c) => (Math.abs(c.at - py) < Math.abs(m.at - py) ? c : m));
        lineTop.current = best.at;
        return { before: best.before, ordinal: best.ordinal };
      },
    };
    ctl.page = {
      escape: () => {
        if (blockSelRef.current) {
          setBlockSel(null);
          return true;
        }
        return false;
      },
      holdsSelection: () => !!blockSelRef.current,
    };
    return () => {
      ctl.pageDrop = null;
      ctl.page = null;
    };
  }, [ctl]);

  // SPLIT-025: auto-scroll while the chip hovers near the page's edges.
  const chipY = gesture?.kind === "chip" && gesture.over ? gesture.y : null;
  useEffect(() => {
    if (chipY === null) return;
    let raf = 0;
    const tick = () => {
      const sc = scroll.current;
      const g = ctl.shell.get().gesture;
      if (sc && g?.kind === "chip") {
        const r = sc.getBoundingClientRect();
        const v = g.y < r.top + 56 ? -14 * Math.min(1, (r.top + 56 - g.y) / 56) : g.y > r.bottom - 56 ? 14 * Math.min(1, (g.y - (r.bottom - 56)) / 56) : 0;
        if (v) {
          sc.scrollTop += v;
          ctl.chipMove(g.x, g.y);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [chipY !== null, ctl]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- reveal, scroll memory, room below (DOC-066, DOC-070, DOC-083) ----

  useEffect(() => {
    if (!reveal) return;
    const el = root.current?.querySelector<HTMLElement>(`[data-row="${reveal.blocks[0]}"]`);
    const sc = scroll.current;
    if (el && sc) sc.scrollTo({ top: Math.max(0, el.offsetTop + root.current!.offsetTop - 10), behavior: "smooth" });
    if (reveal.focus && reveal.blocks[0]) focusCaret({ block: reveal.blocks[0], offset: 1e9 });
    ctl.shell.set({ reveal: null });
  }, [reveal, ctl, focusCaret]);

  useEffect(() => {
    const sc = scroll.current;
    if (!sc) return;
    const remembered = ctl.docState(doc).scroll;
    const t = setTimeout(() => {
      if (remembered) sc.scrollTop = remembered;
    }, 140);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => ctl.setDocState(doc, { scroll: Math.round(sc.scrollTop) }), 300);
      if (bar) updateBar();
    };
    sc.addEventListener("scroll", onScroll);
    const ro = new ResizeObserver(() => setRoom(Math.round(sc.clientHeight / 2)));
    ro.observe(sc);
    return () => {
      clearTimeout(t);
      if (timer) clearTimeout(timer);
      sc.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, [ctl, doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Menus close on an outside press (EDIT-001) and on Esc (KEY-010 rung 2).
  useEffect(() => {
    if (!menu && !turnMenu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(".page-menu, .gutter-controls, .turn-chip")) {
        setMenu(null);
        setTurnMenu(false);
      }
    };
    const esc = () => (setMenu(null), setTurnMenu(false), true);
    document.addEventListener("mousedown", close, true);
    ctl.menuEscapes.add(esc);
    return () => {
      document.removeEventListener("mousedown", close, true);
      ctl.menuEscapes.delete(esc);
    };
  }, [menu, turnMenu, ctl]);

  // A press outside the page ends a block selection (EDIT-052).
  useEffect(() => {
    if (!blockSel) return;
    const off = (e: PointerEvent) => {
      if (!scroll.current?.contains(e.target as Node)) setBlockSel(null);
    };
    window.addEventListener("pointerdown", off, true);
    return () => window.removeEventListener("pointerdown", off, true);
  }, [blockSel]);

  // ---- render ----

  // DOC-067: the hint lives only on a page with no body content at all.
  const placeholder = rows[0]?.kind === "header" && !rows.some((r) => r.kind === "body");
  const firstHeader = rows.find((r) => r.kind === "header");
  const lo = blockSel ? Math.min(blockSel.anchor, blockSel.focus) : -1;
  const hi = blockSel ? Math.max(blockSel.anchor, blockSel.focus) : -1;
  const chip = gesture?.kind === "chip" && gesture.over ? gesture : null;
  const memberTarget = chip?.member ? view.sectionOf(chip.node)?.id : undefined;

  const beforeInput = useRef(onBeforeInput);
  beforeInput.current = onBeforeInput;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const on = (e: InputEvent) => beforeInput.current(e);
    el.addEventListener("beforeinput", on);
    return () => el.removeEventListener("beforeinput", on);
  }, []);

  return (
    <div className="page-scroll" ref={scroll} onPointerDown={onScrollPointerDown}>
      <div
        ref={root}
        className={layout === "doc" ? (fullWidth ? "page-column full" : "page-column standard") : "page-column split"}
        contentEditable={editable}
        suppressContentEditableWarning
        spellCheck
        tabIndex={-1}
        onInput={onInput}
        onKeyDown={onKeyDown}
        onCopy={(e) => onCopy(e)}
        onCut={(e) => onCopy(e, true)}
        onPaste={onPaste}
        onDragStart={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
        onFocus={() => ctl.shell.set({ active: "page" })}
      >
        {rows.map((r, i) => (
          <RowView
            key={r.id}
            row={r}
            first={i === 0}
            marker={r.kind === "body" ? listMarker(rows, i) : ""}
            selected={i >= lo && i <= hi}
            flashing={flashing.has(r.id)}
            target={memberTarget === r.id}
            badge={badge === r.id}
            editable={editable}
            menu={menu?.row === r.id ? menu.which : null}
            onMenu={(which) => setMenu(menu?.row === r.id && menu.which === which ? null : { row: r.id, which })}
            onInsert={(what) => {
              setMenu(null);
              apply(insertBelow(ctx(), rowsRef.current.findIndex((x) => x.id === r.id), what));
            }}
            onAction={(what) => {
              setMenu(null);
              if (r.kind === "header") {
                if (what === "remove") ctl.removeFromDoc(r.node);
                else ctl.requestDeleteQuestion(r.node);
                return;
              }
              apply({ changes: [remove(r.id)], toast: r.block.kind === "li" ? "Item deleted" : "Block deleted" });
            }}
          >
            {r.kind === "header" && placeholder && r === firstHeader && (
              <div
                className="placeholder-row"
                contentEditable={false}
                onClick={() => editable && apply(insertBelow(ctx(), 0, "p"))}
              >
                Write the answer — or paste one back from your AI chat.
              </div>
            )}
          </RowView>
        ))}
      </div>
      <div className="room-below" style={{ height: room }} />
      {chip && !chip.member && lineTop.current !== null && (
        <div className="insertion-line" style={{ top: lineTop.current }}>
          <div className="insertion-cap" />
        </div>
      )}
      {bar && editable && (
        <SelectionBar
          x={bar.x}
          y={bar.y}
          rows={rows}
          span={bar.span}
          turnOpen={turnMenu}
          setTurnOpen={setTurnMenu}
          onTurn={(to) => {
            setTurnMenu(false);
            const sp = bar.span;
            apply(turnInto(ctx(), sp, to));
            if (!blockSelRef.current) requestAnimationFrame(() => restoreSpan(sp));
          }}
          onMark={(kind) => {
            const sp = bar.span;
            apply(toggleMarks(ctx(), sp, kind));
            pendingCaret.current = null;
            if (!blockSelRef.current) requestAnimationFrame(() => restoreSpan(sp));
          }}
        />
      )}
    </div>
  );
}

function pointIn(el: HTMLElement, offset: number) {
  setCaret(el, offset);
  const r = window.getSelection()!.getRangeAt(0);
  return { node: r.startContainer, offset: r.startOffset };
}

type RowProps = {
  row: Row;
  first: boolean;
  marker: string;
  selected: boolean;
  flashing: boolean;
  target: boolean;
  badge: boolean;
  editable: boolean;
  menu: "insert" | "actions" | null;
  onMenu: (which: "insert" | "actions") => void;
  onInsert: (what: "p" | "ul" | "ol" | "question") => void;
  onAction: (what: "remove" | "delete") => void;
  children?: React.ReactNode;
};

const RowView = memo(function RowView({ row, first, marker, selected, flashing, target, badge, editable, menu, onMenu, onInsert, onAction, children }: RowProps) {
  const header = row.kind === "header";
  const cls = ["block-row", header ? "header" : "body", first ? "first" : "", selected ? "selected" : "", flashing ? "flashing" : "", target ? "drop-target" : "", menu ? "menu-open" : ""].filter(Boolean).join(" ");
  const depth = row.kind === "body" && row.block.kind === "li" ? row.block.depth : 0;
  return (
    <div className={cls} data-row={row.id}>
      <div className="gutter" contentEditable={false}>
        <span className="gutter-mark">{header ? two(row.ordinal) : row.free ? "¶" : ""}</span>
        {editable && (
          <span className="gutter-controls">
            <button className="gutter-plus" title="Insert block below" onMouseDown={(e) => e.preventDefault()} onClick={() => onMenu("insert")}>
              +
            </button>
            <button className="gutter-more" title="Block actions" onMouseDown={(e) => e.preventDefault()} onClick={() => onMenu("actions")}>
              ⋮
            </button>
          </span>
        )}
        {menu === "insert" && <InsertMenu onPick={onInsert} />}
        {menu === "actions" && (
          <div className="page-menu action-menu">
            {header ? (
              <>
                <button onClick={() => onAction("remove")}>Remove from this document</button>
                <button className="danger" onClick={() => onAction("delete")}>
                  Delete question…
                </button>
              </>
            ) : (
              <button onClick={() => onAction("delete")}>{row.kind === "body" && row.block.kind === "li" ? "Delete item" : "Delete block"}</button>
            )}
          </div>
        )}
      </div>
      <div className="row-content" style={depth ? { paddingLeft: depth * 22 } : undefined}>
        {header ? (
          <FieldEl id={row.id} text={row.text} marks={NO_MARKS} className="header-field" placeholder="Untitled question" />
        ) : (
          <div className="body-line">
            {marker && (
              <span className={row.kind === "body" && row.block.kind === "li" && row.block.list === "ol" ? "list-marker number" : "list-marker"} contentEditable={false}>
                {marker}
              </span>
            )}
            <FieldEl id={row.id} text={row.text} marks={row.kind === "body" ? row.marks : NO_MARKS} className={row.kind === "body" && row.free ? "body-field free" : "body-field"} />
          </div>
        )}
        {header && badge && (
          <div className="new-badge" contentEditable={false}>
            NEW QUESTION · ADDED TO THE MAP
          </div>
        )}
        {children}
      </div>
    </div>
  );
});
const NO_MARKS: readonly Mark[] = [];

/** A field whose children the page owns: rewritten only when the model and the DOM disagree. */
function FieldEl({ id, text, marks, className, placeholder }: { id: string; text: string; marks: readonly Mark[]; className: string; placeholder?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cur = readField(el);
    if (cur.text === text && JSON.stringify(cur.marks) === JSON.stringify(marks)) return;
    const sel = window.getSelection();
    const inside = sel && sel.rangeCount > 0 && el.contains(sel.focusNode);
    const caret = inside ? offsetOf(el, sel!.focusNode!, sel!.focusOffset) : null;
    el.innerHTML = fieldHtml(text, marks);
    if (caret !== null) setCaret(el, Math.min(caret, text.length));
  });
  return <div ref={ref} className={text === "" ? `${className} empty` : className} data-field={id} data-placeholder={placeholder} />;
}

/** CDOC-040. */
function InsertMenu({ onPick }: { onPick: (what: "p" | "ul" | "ol" | "question") => void }) {
  return (
    <div className="page-menu insert-menu" onMouseDown={(e) => e.preventDefault()}>
      <button className="insert-question" onClick={() => onPick("question")}>
        <span className="insert-question-word">Question</span>
        <span className="insert-badge">NEW QUESTION · ADDS TO MAP</span>
      </button>
      <button className="insert-list" onClick={() => onPick("ul")}>
        <span className="insert-lead">•</span>Bullet list
      </button>
      <button className="insert-list" onClick={() => onPick("ol")}>
        <span className="insert-lead number">1.</span>Numbered list
      </button>
      <button className="insert-text" onClick={() => onPick("p")}>
        Text
      </button>
      <div className="insert-footer">Type #, -, 1. + space · Tab indents lists</div>
    </div>
  );
}

/** CDOC-074. */
function SelectionBar({
  x,
  y,
  rows,
  span,
  turnOpen,
  setTurnOpen,
  onTurn,
  onMark,
}: {
  x: number;
  y: number;
  rows: readonly Row[];
  span: Span;
  turnOpen: boolean;
  setTurnOpen: (open: boolean) => void;
  onTurn: (to: FormName) => void;
  onMark: (kind: MarkKind) => void;
}) {
  const forms = new Set(bodyRanges(rows, span).map((r) => formName(r.row.block)));
  const one = forms.size === 1 ? [...forms][0] : null;
  const label = one === "p" ? "Text" : one === "ul" ? "Bullet list" : one === "ol" ? "Numbered list" : "Turn into";
  const bold = marked(rows, span, "bold");
  const hl = marked(rows, span, "highlight");
  return (
    <div className="selection-bar" style={{ left: x, top: y }} contentEditable={false} onMouseDown={(e) => e.preventDefault()}>
      <div className="selection-strip">
        <div className="turn-wrap">
          <button className={turnOpen ? "turn-chip open" : "turn-chip"} onClick={() => setTurnOpen(!turnOpen)}>
            {label} ▾
          </button>
          {turnOpen && (
            <div className="page-menu turn-menu">
              {(["p", "ul", "ol"] as const).map((f) => (
                <button key={f} className={f === "p" ? "insert-text" : "insert-list"} onClick={() => onTurn(f)}>
                  {f === "ul" && <span className="insert-lead">•</span>}
                  {f === "ol" && <span className="insert-lead number">1.</span>}
                  {f === "p" ? "Text" : f === "ul" ? "Bullet list" : "Numbered list"}
                  {one === f && <span className="check-mark">✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="strip-divider" />
        <button className={bold ? "icon-button on" : "icon-button"} title="Bold — ⌘B" onClick={() => onMark("bold")}>
          <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M5.5 3.5 H10 A2.75 2.75 0 0 1 10 9 H5.5 Z M5.5 9 H10.75 A3.25 3.25 0 0 1 10.75 15.5 H5.5 Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
          </svg>
        </button>
        <button className={hl ? "icon-button on" : "icon-button"} title="Highlight — ⇧⌘H" onClick={() => onMark("highlight")}>
          <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M11 3.5 L14.5 7 L8.5 13 L5 9.5 Z M5 9.5 L3.5 14 L8.5 13 M3 16 H15" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </div>
    </div>
  );
}

