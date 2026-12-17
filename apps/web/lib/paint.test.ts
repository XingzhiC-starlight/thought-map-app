import { describe, expect, it } from "vitest";
import { paint, paintFill, textRole } from "./paint";

describe("paint", () => {
  it("renders a stored swatch through the paint table", () => {
    expect(paint("#F7D774", "fill")).toBe("var(--paint-fill-yellow)");
    expect(paint("#f7d774", "fill")).toBe("var(--paint-fill-yellow)");
    expect(paint("#9A7B4F", "stroke")).toBe("var(--paint-stroke-edge)");
  });

  it("reads the same hex by role", () => {
    expect(paint("#FFFFFF", "fill")).toBe("var(--paint-fill-white)");
    expect(paint("#FFFFFF", "text")).toBe("var(--paint-text-white)");
    expect(paint("#FFFFFF", "on-fill")).toBe("var(--paint-on-fill-white)");
  });

  it("passes an unknown color through", () => {
    expect(paint("#123456", "fill")).toBe("#123456");
  });

  it("mixes opacity into a fill and keeps none transparent", () => {
    expect(paintFill("none", 40)).toBe("transparent");
    expect(paintFill("#DDEFE7")).toBe("var(--paint-fill-sage)");
    expect(paintFill("#DDEFE7", 40)).toBe("color-mix(in srgb, var(--paint-fill-sage) 40%, transparent)");
  });
});

describe("textRole", () => {
  const ink = (fill: string, opacity = 100) => paint("#2D2D2D", textRole(fill, opacity));

  it("keeps text on a fill in the on-fill ink", () => {
    expect(ink("#F7D774")).toBe("var(--paint-on-fill-ink)");
    expect(ink("#f7d774", 50)).toBe("var(--paint-on-fill-ink)");
    expect(ink("#FFFFFF")).toBe("var(--paint-on-fill-ink)");
  });

  it("counts a fill outside the table as a fill", () => {
    expect(ink("#123456")).toBe("var(--paint-on-fill-ink)");
  });

  it("paints text on the bare board, a faint fill or the ink fill in the text ink", () => {
    expect(ink("none")).toBe("var(--paint-text-ink)");
    expect(ink("#F7D774", 49)).toBe("var(--paint-text-ink)");
    expect(ink("#3F3020")).toBe("var(--paint-text-ink)");
    expect(ink("#3f3020", 80)).toBe("var(--paint-text-ink)");
  });

  it("passes an unknown text color through on a fill", () => {
    expect(paint("#123456", textRole("#F7D774", 100))).toBe("#123456");
  });
});
