import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

// Read from disk: the test setup stubs CSS imports, `?raw` included.
const tokens = readFileSync(path.join(process.cwd(), "src/styles/tokens.css"), "utf8");

// WCAG 2 relative luminance and contrast ratio, as the spec's 4.5:1 rule for text means it.
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function block(selector: string): Record<string, string> {
  const start = tokens.indexOf(selector);
  if (start < 0) throw new Error(`No ${selector} block in tokens.css.`);
  const body = tokens.slice(tokens.indexOf("{", start) + 1, tokens.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)].map((m) => [m[1], m[2]]));
}

const SCHEMES = {
  light: ':root[data-scheme="light"]',
  dark: ':root[data-scheme="dark"]',
  "dark fallback": ":root:not([data-scheme])",
};

describe.each(Object.entries(SCHEMES))("the %s colours", (_name, selector) => {
  const colours = block(selector);

  // Secondary text sits on the page, on cards and inside grey chips (units, "RIR", "Working").
  test.each(["--bg", "--surface", "--surface-2"])("secondary text reads at 4.5:1 on %s", (background) => {
    expect(contrast(colours["--text-2"] ?? "", colours[background] ?? "")).toBeGreaterThanOrEqual(4.5);
  });
});
