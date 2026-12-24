/** Nothing of the kit's stands without its look on a page with strict rules for styles (`style-src 'self'`). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { shadowCss } from "../src/shadow-css.js";

afterEach(() => vi.unstubAllGlobals());

it("the look is a constructed stylesheet, and an element only where the browser has none", () => {
  const made: string[] = [];
  vi.stubGlobal("document", { createElement: (tag: string) => (made.push(tag), { textContent: "" }) });
  const root = () => ({ adoptedStyleSheets: [] as { css: string }[], children: [] as { textContent: string }[], append(e: { textContent: string }) { this.children.push(e); } });
  const old = root();
  shadowCss(old as unknown as ShadowRoot, "b{}");
  expect([made, old.children]).toEqual([["style"], [{ textContent: "b{}" }]]);
  vi.stubGlobal("CSSStyleSheet", class { css = ""; replaceSync(css: string) { this.css = css; } });
  const now = root();
  shadowCss(now as unknown as ShadowRoot, "b{}");
  expect([made, now.children, now.adoptedStyleSheets.map((s) => s.css)]).toEqual([["style"], [], ["b{}"]]);
});

it("no other file of the kit makes a <style> element or a style attribute, which such a page refuses", () => {
  const src = join(import.meta.dirname, "../src");
  // hud.ts has a second sheet for the world's skin, and falls back to elements for both.
  const may = ["shadow-css.ts", join("ui", "hud.ts")];
  const found = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".ts") && !may.includes(f))
    .filter((f) => /createElement\(\s*["'`]style["'`]|createElementNS\([^)]*["'`]style["'`]|<style[\s>]|setAttribute\(\s*["'`]style["'`]|\bstyle=["'\\]/.test(readFileSync(join(src, f), "utf8").replace(/^\s*(\*|\/\/).*$/gm, "")));
  expect(found).toEqual([]);
  const hud = readFileSync(join(src, may[1]!), "utf8");
  expect(hud.indexOf("new CSSStyleSheet()")).toBeLessThan(hud.indexOf('createElement("style")'));
});
