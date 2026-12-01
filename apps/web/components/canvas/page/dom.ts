import type { Mark } from "@/lib/model";
import { covers, normalizeMarks } from "./model";

// The page's fields in the DOM (CDOC-070): one editable surface, each row's field holding its text
// as runs. These read and write a field's text, marks and caret by character offset.

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** CDOC-075: runs as `strong` and `mark`; a trailing `br` keeps an empty or newline-ended field tall. */
export function fieldHtml(text: string, marks: readonly Mark[]): string {
  const cuts = [...new Set([0, text.length, ...marks.flatMap((m) => [m.start, m.end])])].filter((x) => x >= 0 && x <= text.length).sort((a, b) => a - b);
  let out = "";
  for (let k = 0; k < cuts.length - 1; k++) {
    const a = cuts[k];
    const b = cuts[k + 1];
    let h = esc(text.slice(a, b));
    if (covers(marks, a, b, "highlight")) h = `<mark>${h}</mark>`;
    if (covers(marks, a, b, "bold")) h = `<strong>${h}</strong>`;
    out += h;
  }
  if (text === "" || text.endsWith("\n")) out += "<br>";
  return out;
}

/** Text and marks as the field shows them now. */
export function readField(el: HTMLElement): { text: string; marks: Mark[] } {
  let text = "";
  const marks: Mark[] = [];
  const walk = (n: Node, bold: boolean, hl: boolean) => {
    if (n.nodeType === 3) {
      const t = (n as Text).data.replace(/ /g, " ").replace(/​/g, "");
      if (!t) return;
      const s = text.length;
      text += t;
      if (bold) marks.push({ start: s, end: text.length, kind: "bold" });
      if (hl) marks.push({ start: s, end: text.length, kind: "highlight" });
      return;
    }
    if (n.nodeType !== 1) return;
    const e = n as HTMLElement;
    if (e.tagName === "BR") {
      if (!isTrailingBr(el, e)) text += "\n";
      return;
    }
    const b = bold || e.tagName === "STRONG" || e.tagName === "B";
    const h = hl || e.tagName === "MARK";
    e.childNodes.forEach((c) => walk(c, b, h));
    if ((e.tagName === "DIV" || e.tagName === "P") && e !== el && e.nextSibling) text += "\n";
  };
  el.childNodes.forEach((c) => walk(c, false, false));
  return { text, marks: normalizeMarks(marks) };
}
function isTrailingBr(root: HTMLElement, br: HTMLElement): boolean {
  for (let n: Node | null = br; n && n !== root; n = n.parentNode) if (n.nextSibling) return false;
  return true;
}

/** The character offset of a DOM point inside the field. */
export function offsetOf(el: HTMLElement, node: Node, offset: number): number {
  let count = 0;
  let done = false;
  const target = node.nodeType === 3 ? node : (node.childNodes[offset] ?? null);
  const walk = (n: Node): void => {
    if (done) return;
    if (n === target) {
      if (n.nodeType === 3) count += Math.min(offset, (n as Text).data.length);
      done = true;
      return;
    }
    if (n.nodeType === 3) {
      count += (n as Text).data.length;
      return;
    }
    if (n.nodeType !== 1) return;
    const e = n as HTMLElement;
    if (e.tagName === "BR") {
      if (!isTrailingBr(el, e)) count += 1;
      return;
    }
    for (const c of [...e.childNodes]) {
      walk(c);
      if (done) return;
    }
  };
  if (node === el && target === null) return readField(el).text.length;
  for (const c of [...el.childNodes]) {
    walk(c);
    if (done) break;
  }
  return count;
}

/** A DOM point for a character offset. */
export function pointAt(el: HTMLElement, offset: number): { node: Node; offset: number } {
  let left = offset;
  let found: { node: Node; offset: number } | null = null;
  const walk = (n: Node): void => {
    if (found) return;
    if (n.nodeType === 3) {
      const len = (n as Text).data.length;
      if (left <= len) found = { node: n, offset: left };
      else left -= len;
      return;
    }
    if (n.nodeType !== 1) return;
    const e = n as HTMLElement;
    if (e.tagName === "BR") {
      if (isTrailingBr(el, e)) return;
      if (left === 0) found = { node: e.parentNode!, offset: [...e.parentNode!.childNodes].indexOf(e) };
      else left -= 1;
      return;
    }
    for (const c of [...e.childNodes]) {
      walk(c);
      if (found) return;
    }
  };
  for (const c of [...el.childNodes]) {
    walk(c);
    if (found) break;
  }
  return found ?? { node: el, offset: el.childNodes.length && (el.lastChild as HTMLElement).tagName === "BR" ? el.childNodes.length - 1 : el.childNodes.length };
}

export function setCaret(el: HTMLElement, offset: number, focus?: number): void {
  const sel = window.getSelection();
  if (!sel) return;
  const a = pointAt(el, offset);
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  if (focus !== undefined && focus !== offset) {
    const b = pointAt(el, focus);
    r.setEnd(b.node, b.offset);
  } else r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

export const fieldOf = (n: Node | null): HTMLElement | null => {
  const e = n && (n.nodeType === 1 ? (n as Element) : n.parentElement);
  return (e?.closest("[data-field]") as HTMLElement | null) ?? null;
};
