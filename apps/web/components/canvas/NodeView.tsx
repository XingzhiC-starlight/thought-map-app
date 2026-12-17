import { memo } from "react";
import type { CanvasNode } from "@/lib/model";
import { paint, paintFill } from "@/lib/paint";
import { isSilhouette, silhouettePath, textPadding } from "./geometry";

type Props = {
  node: CanvasNode;
  x: number;
  y: number;
  w: number;
  h: number;
  zoom: number;
  selected: boolean;
  highlighted: boolean;
  minted: boolean;
  target: boolean;
  badge: boolean;
  /** NEW-76: the question's note has text and no document holds the question. */
  note?: boolean;
  editing: boolean;
  cursor: string;
  opacity?: number;
};

/** CANVAS-018 to CANVAS-022, COMP-010 to COMP-013. */
export const NodeView = memo(function NodeView({ node, x, y, w, h, zoom, selected, highlighted, minted, target, badge, note, editing, cursor, opacity }: Props) {
  const { style } = node;
  const silhouette = isSilhouette(style.shape);
  const op = opacity ?? style.opacity;
  const flat = style.fill === "none" || silhouette;
  const bordered = style.borderColor !== "none" && style.borderStyle !== "none";
  const outline = 2 / zoom;
  // COMP-012: the emphasis states, in precedence.
  const shadow = selected
    ? `0 0 0 ${outline}px var(--accent)`
    : minted
      ? "0 0 0 2px var(--canvas), 0 0 0 4px var(--accent)"
      : target
        ? "0 0 0 2px var(--accent), 0 0 0 6px var(--accent-soft)"
        : highlighted
          ? `0 0 0 ${outline}px var(--accent-line)`
          : flat
            ? "none"
            : "var(--shadow-node)";
  const radius = style.shape === "rounded" ? 14 : style.shape === "circle" || style.shape === "oval" ? "50%" : 4;
  return (
    <div
      className="node"
      data-kind="node"
      data-id={node.id}
      style={{
        left: x,
        top: y,
        width: w,
        height: h,
        background: silhouette ? "transparent" : paintFill(style.fill, op),
        border: !silhouette && bordered ? `2px ${style.borderStyle} ${paint(style.borderColor, "stroke")}` : "2px solid transparent",
        borderRadius: silhouette ? 0 : radius,
        padding: textPadding(style.shape, w, h),
        boxShadow: shadow,
        transition: minted || highlighted ? "none" : "box-shadow 1.2s ease",
        cursor,
      }}
    >
      {silhouette && (
        <svg className="node-silhouette" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
          <path
            d={silhouettePath(style.shape, w, h)}
            fill={style.shape === "brace" || style.shape === "braceR" || style.fill === "none" ? "none" : paint(style.fill, "fill")}
            fillOpacity={op / 100}
            stroke={bordered ? paint(style.borderColor, "stroke") : "none"}
            strokeWidth={2}
            strokeDasharray={style.borderStyle === "dashed" ? "7 5" : undefined}
          />
        </svg>
      )}
      <div
        className="node-text"
        style={{
          fontSize: style.textSize,
          fontWeight: style.bold ? 700 : 500,
          color: paint(style.textColor, "text"),
          textAlign: style.align,
          visibility: editing ? "hidden" : undefined,
        }}
      >
        {node.text}
      </div>
      {note && !editing && (
        <div className="note-glyph" title="This question has a note" style={{ color: paint(style.textColor, "text"), transform: `scale(${Math.max(1, 0.7 / zoom)})` }} />
      )}
      {node.type === "question" && badge && (
        <div className="badge" title="Question node — compiles into documents" style={{ transform: `scale(${Math.max(1, 11 / (16 * zoom))})` }}>
          ?
        </div>
      )}
    </div>
  );
});
