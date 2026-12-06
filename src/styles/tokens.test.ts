import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Read from disk: vitest hands CSS imports to the jsdom environment as empty modules.
const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`missing ${selector}`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  const vars: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (name && value) vars[name] = value.trim();
  }
  return vars;
}

function resolve(vars: Record<string, string>, name: string): string {
  const value = vars[name];
  if (value === undefined) throw new Error(`missing ${name}`);
  const ref = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  return ref ? resolve(vars, ref) : value;
}

function channel(hex: string, at: number): number {
  const c = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// The semantic names (--bg, --line …) follow the palette and are declared once for both themes.
const semantic = block("\n:root {");
const mocha = { ...block(":root,"), ...semantic };
const themes = { mocha, latte: { ...mocha, ...block(':root[data-theme="latte"]'), ...semantic } };
const surfaces = ["--bg", "--bg-band", "--bg-deep", "--btn-bg"];

describe("field and control edges", () => {
  for (const [theme, vars] of Object.entries(themes)) {
    for (const surface of surfaces) {
      it(`stand out against ${surface} in ${theme} (WCAG 1.4.11, 3:1)`, () => {
        const ratio = contrast(resolve(vars, "--line-field"), resolve(vars, surface));
        expect(ratio).toBeGreaterThanOrEqual(3);
      });
    }
  }
});
