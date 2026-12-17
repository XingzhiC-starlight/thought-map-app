import { describe, expect, it } from "vitest";
import { paint, paintFill } from "./paint";

describe("paint", () => {
  it("renders a stored swatch through the paint table", () => {
    expect(paint("#F7D774", "fill")).toBe("var(--paint-fill-yellow)");
    expect(paint("#f7d774", "fill")).toBe("var(--paint-fill-yellow)");
    expect(paint("#9A7B4F", "stroke")).toBe("var(--paint-stroke-edge)");
  });

  it("reads the same hex by role", () => {
    expect(paint("#FFFFFF", "fill")).toBe("var(--paint-fill-white)");
    expect(paint("#FFFFFF", "text")).toBe("var(--paint-text-white)");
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
