// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

function readTokens(selector: string) {
  const block = css.split(`\n${selector} {`)[1].split("\n}")[0];
  const tokens: Record<string, number> = {};
  for (const [, name, l, c, h, alpha] of block.matchAll(
    /--([\w-]+): oklch\(([\d.]+) ([\d.]+) ([\d.]+)( \/ [\d.]+%)?\);/g
  )) {
    // Contrast depends on what is behind a see-through colour, so skip those.
    if (!alpha) tokens[name] = luminance(+l, +c, +h);
  }
  return tokens;
}

/** Relative luminance (WCAG 2) of an OKLCH colour. */
function luminance(l: number, c: number, h: number) {
  const angle = (h * Math.PI) / 180;
  const a = c * Math.cos(angle);
  const b = c * Math.sin(angle);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return (
    0.2126 * clamp(4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z) +
    0.7152 * clamp(-1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z) +
    0.0722 * clamp(-0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z)
  );
}

const surfaces = ["background", "card", "popover", "muted", "backdrop"];
const textPairs = [
  ...["foreground", "muted-foreground", "primary", "destructive"].flatMap(
    (text) => surfaces.map((surface) => [text, surface])
  ),
  ["primary-foreground", "primary"],
  ["primary-foreground", "primary-hover"],
  ["destructive-foreground", "destructive"],
  ["destructive-foreground", "destructive-hover"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["muted-foreground", "accent"],
  // Links inside the user's own chat messages.
  ["primary", "secondary"],
];
const edgePairs = ["input", "ring"].flatMap((edge) =>
  surfaces.map((surface) => [edge, surface])
);

test.each([":root", ".dark"])("%s colours are readable", (selector) => {
  const tokens = readTokens(selector);
  const tooLow = [
    ...textPairs.map((pair) => ({ pair, minimum: 4.5 })),
    ...edgePairs.map((pair) => ({ pair, minimum: 3 })),
  ].flatMap(({ pair: [front, back], minimum }) => {
    const [dark, light] = [tokens[front], tokens[back]].sort((a, b) => a - b);
    const ratio = (light + 0.05) / (dark + 0.05);
    return ratio >= minimum
      ? []
      : [`${front} on ${back}: ${ratio.toFixed(2)}, needs ${minimum}`];
  });
  expect(tooLow).toEqual([]);
});

test("no control switches off its own focus outline", () => {
  // In Tailwind 4, outline-none also cancels focus-visible:outline-2.
  const broken = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) =>
      readFileSync(join("src", file), "utf8")
        .split("\n")
        .filter((line) => /[ "]outline-none[ "].*focus-visible:outline-\d|focus-visible:outline-\d.*[ "]outline-none[ "]/.test(line))
        .map((line) => `${file}: ${line.trim().slice(0, 60)}`)
    );
  expect(broken).toEqual([]);
});

test("screens use only the shared corners, shadow and colours", () => {
  const oneOff = new RegExp(
    [
      "rounded(-[trblse]{1,2})?-(xs|xl|2xl|3xl|4xl|\\[)",
      "(?<!-)shadow-(2xs|xs|sm|md|lg|xl|2xl|\\[)",
      "backdrop-blur",
      "bg-gradient|bg-linear",
      "(bg|text|border|ring)-\\[(#|rgb|hsl|oklch|color)",
      "(bg|text|border|ring)-(red|orange|amber|yellow|green|blue|indigo|purple|pink|gray|slate|zinc|neutral|stone)-\\d",
    ].join("|")
  );
  const found = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) =>
      readFileSync(join("src", file), "utf8")
        .split("\n")
        .flatMap((line, i) => {
          const match = line.match(oneOff);
          return match ? [`${file}:${i + 1} ${match[0]}`] : [];
        })
    );
  expect(found).toEqual([]);
});
