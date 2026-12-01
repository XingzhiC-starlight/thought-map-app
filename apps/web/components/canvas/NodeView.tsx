import { memo } from "react";
import type { CanvasNode } from "@/lib/model";
import { isSilhouette, silhouettePath, textPadding } from "./geometry";

/** CANVAS-022: the fill color at the fill opacity. */
export function fillColor(fill: string, opacity: number): string {
  if (fill === "none") return "transparent";
  const n = parseInt(fill.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${opacity / 100})`;
}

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
  editing: boolean;
  cursor: string;
  opacity?: number;
};

/** CANVAS-018 to CANVAS-022, COMP-010 to COMP-013. */
export const NodeView = memo(function NodeView({ node, x, y, w, h, zoom, selected, highlighted, minted, target, badge, editing, cursor, opacity }: Props) {
  const { style } = node;
  const silhouette = isSilhouette(style.shape);
  const op = opacity ?? style.opacity;
  const flat = style.fill === "none" || silhouette;
  const bordered = style.borderColor !== "none" && style.borderStyle !== "none";
  const outline = 2 / zoom;
  // COMP-012: the emphasis states, in precedence.
  const shadow = selected
    ? `0 0 0 ${outline}px #5E452C`
    : minted
      ? "0 0 0 2px #FFFFFF, 0 0 0 4px #7BC8B2"
      : target
        ? "0 0 0 2px #A97415"
        : highlighted
          ? `0 0 0 ${outline}px #5E452C`
          : flat
            ? "none"
            : "0 2px 10px rgba(58,42,20,0.10)";
  const radius = style.shape === "rounded" ? 10 : style.shape === "circle" || style.shape === "oval" ? "50%" : 0;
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
        background: silhouette ? "transparent" : fillColor(style.fill, op),
        border: !silhouette && bordered ? `2px ${style.borderStyle} ${style.borderColor}` : "2px solid transparent",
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
            fill={style.shape === "brace" || style.shape === "braceR" || style.fill === "none" ? "none" : style.fill}
            fillOpacity={op / 100}
            stroke={bordered ? style.borderColor : "none"}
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
          color: style.textColor,
          textAlign: style.align,
          visibility: editing ? "hidden" : undefined,
        }}
      >
        {node.text}
      </div>
      {node.type === "question" && badge && (
        <div className="badge" title="Question node — compiles into documents" style={{ transform: `scale(${Math.max(1, 11 / (16 * zoom))})` }}>
          ?
        </div>
      )}
    </div>
  );
});
