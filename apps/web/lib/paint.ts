// The paint table. A node, shape or arrow stores its color as the hex of a swatch it was given; that hex
// names the swatch, and globals.css (--paint-*) decides how the swatch looks in each theme. So stored data
// never changes when the design does. A hex outside the table renders as itself.

export type PaintRole = "fill" | "stroke" | "text" | "on-fill";

const TEXT: Record<string, string> = {
  "#2D2D2D": "ink",
  "#8A8A8A": "gray",
  "#7B5E3B": "sepia",
  "#FFFFFF": "white",
  "#F4845F": "coral",
};

const TABLE: Record<PaintRole, Record<string, string>> = {
  fill: {
    "#F7D774": "yellow",
    "#FCE7DA": "peach",
    "#EBE3F0": "lilac",
    "#DDEFE7": "sage",
    "#FFFFFF": "white",
    "#F6F1E7": "mist",
    "#F4845F": "coral",
    "#7BC8B2": "teal",
    "#B8A9C9": "mauve",
    "#3F3020": "ink",
  },
  stroke: {
    "#2D2D2D": "ink",
    "#D6C8AE": "line",
    "#9A7B4F": "edge",
    "#3F3020": "deep",
    "#F4845F": "coral",
    "#7BC8B2": "teal",
    "#8A8A8A": "gray",
  },
  text: TEXT,
  "on-fill": TEXT,
};

/** The CSS color a stored swatch hex paints in `role`. */
export function paint(hex: string, role: PaintRole): string {
  const name = TABLE[role][hex.toUpperCase()];
  return name ? `var(--paint-${role}-${name})` : hex;
}

/** A fill at an opacity of 0–100; `none` is transparent. */
export function paintFill(fill: string, opacity = 100): string {
  if (fill === "none") return "transparent";
  const c = paint(fill, "fill");
  return opacity >= 100 ? c : `color-mix(in srgb, ${c} ${opacity}%, transparent)`;
}

/**
 * SYS-008: the role a node's text paints in. At night the board goes dark but fills stay pale, so text on a
 * fill keeps its dark ink. A faint fill, and the ink fill that stays dark at night, leave the text on the board.
 */
export function textRole(fill: string, opacity: number): "text" | "on-fill" {
  return fill === "none" || opacity < 50 || TABLE.fill[fill.toUpperCase()] === "ink" ? "text" : "on-fill";
}
