// A world's skin for the visitor's console (protocol/11-the-visitors-console.md, "A world's skin";
// docs/plans/worlds-skin-their-ui.md): its cleaning, a builder's check, and the HUD while a world means nothing.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cleanUi, contrastOf, UI_PLAIN, UI_SKIN, UI_TYPE_STACKS, uiHudNow, uiLookOf, uiProblems, type UiSpec } from "../src/index.js";
import { cleanSettings } from "../src/settings.js";

const vectors = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/ui-skin.json"), "utf8")) as {
  cases: { name: string; ui: unknown; cleaned: unknown; errors: number; warnings: number }[];
  hudNow: { name: string; hud: UiSpec["hud"]; actions: number; now: string }[];
  looks: { name: string; ui: UiSpec; piece: "bar"; look: unknown }[];
  typeStacks: Record<string, string>;
};

describe("a world's skin", () => {
  it("agrees with every vector", () => {
    for (const c of vectors.cases) {
      expect(cleanUi(c.ui), c.name).toEqual(c.cleaned);
      const p = uiProblems(c.ui);
      expect([p.errors.length, p.warnings.length], c.name).toEqual([c.errors, c.warnings]);
    }
    for (const h of vectors.hudNow) expect(uiHudNow({ hud: h.hud }, h.actions), h.name).toBe(h.now);
    for (const l of vectors.looks) expect(uiLookOf(l.ui, l.piece), l.name).toEqual(l.look);
    expect(vectors.typeStacks).toEqual(UI_TYPE_STACKS);
  });

  it("never throws, and never loses the mark, whatever is sent", () => {
    for (const odd of [null, 0, [], "x", { hud: 3, skin: [], mark: "corner" }, { skin: { pieces: [] } }, { mark: { dim: Number.NaN } }, { mark: { dim: -1 } }]) {
      const ui = cleanUi(odd);
      expect(ui.mark.dim, JSON.stringify(odd)).toBeGreaterThanOrEqual(UI_SKIN.dim.least);
      expect(() => uiProblems(odd)).not.toThrow();
    }
    // The plain answer is a copy: changing one world's never changes the next.
    const a = cleanUi(undefined);
    a.mark.dim = 0.5;
    expect(cleanUi(undefined).mark.dim).toBe(UI_PLAIN.mark.dim);
  });

  it("says what is wrong in words a builder can act on", () => {
    expect(uiProblems({ hud: "quiet" }).errors).toEqual(['ui.hud must be one of "full", "restyled", "own"']);
    expect(uiProblems({ skin: { type: "Comic Sans" } }).errors[0]).toContain("no font file is fetched");
    expect(uiProblems({ mark: { dim: 0 } }).errors[0]).toContain("never gone");
    expect(uiProblems({ skin: { pieces: { meters: { bar: "top" } } } }).errors[0]).toBe("ui.skin.pieces.meters.bar is not something a skin says (it says accent, ink, glass, warn, corners, type, icons, size)");
  });

  it("warns of a faint colour once, and of a piece only where the piece says a colour of its own", () => {
    const faint = { ink: "#202020", glass: "#000000" };
    expect(uiProblems({ skin: { ...faint, pieces: { bar: { corners: "square" } } } }).warnings).toHaveLength(1);
    const own = uiProblems({ skin: { ...faint, pieces: { meters: { accent: "#0a0a0a" } } } }).warnings;
    expect(own.some((w) => w.startsWith("ui.skin.pieces.meters.accent"))).toBe(true);
    expect(own.filter((w) => w.includes(".ink "))).toHaveLength(1);
    expect(contrastOf("#ffffff", "#000000")).toBeCloseTo(21, 5);
  });
});

describe("the visitor's own look in every world, as a setting (ownLook)", () => {
  it("travels only as true: a link may give it, never take it", () => {
    expect(cleanSettings({ ownLook: true })).toEqual({ ownLook: true });
    expect(cleanSettings({ ownLook: false })).toEqual({});
    expect(cleanSettings({ ownLook: "on" })).toEqual({});
  });
});
