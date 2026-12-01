import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INKS } from "@/components/canvas/presence";

// tokens.json is the design system's record and globals.css its CSS form: every themed color, paint and
// shadow must agree in both themes, and the two dark blocks in the CSS must match each other.

const css = readFileSync(fileURLToPath(new URL("../globals.css", import.meta.url)), "utf8");
const tokens = JSON.parse(readFileSync(fileURLToPath(new URL("../../../thought-map-specs/specs/design/tokens.json", import.meta.url)), "utf8"));

function vars(block: string): Map<string, string> {
  return new Map([...block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const blockAfter = (selector: string) => {
  const start = css.indexOf(selector);
  return css.slice(start, css.indexOf("\n}", start));
};
const light = vars(blockAfter(':root,\n[data-theme="light"]'));
const dark = vars(blockAfter('[data-theme="dark"] {'));
const darkMedia = vars(blockAfter(':root:not([data-theme="light"])'));

type Token = { $value: string; $extensions: { "thoughtmap.dark": string } };
const themed: [string, Token][] = [
  ...Object.entries(tokens.color).filter(([k]) => !k.startsWith("$")).map(([k, t]) => [k, t] as [string, Token]),
  ...["fill", "stroke", "text"].flatMap((role) => Object.entries(tokens.paint[role]).map(([k, t]) => [`paint-${role}-${k}`, t] as [string, Token])),
  ...Object.entries(tokens.shadow).filter(([k]) => !k.startsWith("$")).map(([k, t]) => [`shadow-${k}`, t] as [string, Token]),
];

describe("design tokens", () => {
  it("covers every themed CSS variable", () => {
    expect(themed.map(([k]) => k).sort()).toEqual([...light.keys()].sort());
  });

  it.each(themed)("%s matches globals.css in light and dark", (name, token) => {
    expect(light.get(name)).toBe(token.$value);
    expect(dark.get(name)).toBe(token.$extensions["thoughtmap.dark"]);
  });

  it("keeps the system-dark block equal to the pinned-dark block", () => {
    expect(Object.fromEntries(darkMedia)).toEqual(Object.fromEntries(dark));
  });

  it("assigns the collaborator inks in token order", () => {
    const inks = Object.entries(tokens.collab).filter(([k]) => !k.startsWith("$")).map(([, t]) => (t as Token).$value);
    expect([...INKS]).toEqual(inks);
  });
});
