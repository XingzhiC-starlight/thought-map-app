import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { INKS } from "@/components/canvas/presence";

// tokens.json is the design system's record and globals.css its CSS form: every themed color, paint and
// shadow must agree in both themes.

const css = readFileSync(fileURLToPath(new URL("../globals.css", import.meta.url)), "utf8");
const tokens = JSON.parse(readFileSync(fileURLToPath(new URL("../../../thought-map-specs/specs/design/tokens.json", import.meta.url)), "utf8"));

function vars(block: string): Map<string, string> {
  return new Map([...block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const blockAfter = (selector: string) => {
  const start = css.indexOf(selector);
  return css.slice(start, css.indexOf("\n}", start));
};
const day = vars(blockAfter(':root,\n[data-theme="day"] {'));
const night = vars(blockAfter(':root[data-theme="night"] {'));

type Token = { $value: string; $extensions: { "thoughtmap.night": string } };
const themed: [string, Token][] = [
  ...Object.entries(tokens.color).filter(([k]) => !k.startsWith("$")).map(([k, t]) => [k, t] as [string, Token]),
  ...["fill", "stroke", "text", "on-fill"].flatMap((role) => Object.entries(tokens.paint[role]).map(([k, t]) => [`paint-${role}-${k}`, t] as [string, Token])),
  ...Object.entries(tokens.shadow).filter(([k]) => !k.startsWith("$")).map(([k, t]) => [`shadow-${k}`, t] as [string, Token]),
];

describe("design tokens", () => {
  it("covers every themed CSS variable in day and night", () => {
    const names = themed.map(([k]) => k).sort();
    expect([...day.keys()].sort()).toEqual(names);
    expect([...night.keys()].sort()).toEqual(names);
  });

  it.each(themed)("%s matches globals.css in day and night", (name, token) => {
    expect(day.get(name)).toBe(token.$value);
    expect(night.get(name)).toBe(token.$extensions["thoughtmap.night"]);
  });

  it("assigns the collaborator inks in token order", () => {
    const inks = Object.entries(tokens.collab).filter(([k]) => !k.startsWith("$")).map(([, t]) => (t as Token).$value);
    expect([...INKS]).toEqual(inks);
  });
});
