import { expect, it } from "vitest";
import { fold, folds } from "../src/top-fold.js";

/** A thing with switches, and what each of them saves the bar in width. */
const thing = () => { const on = new Set<string>(); return { on, toggleAttribute: (name: string, to: boolean) => { if (to) on.add(name); else on.delete(name); return to; } }; };
function bar(gone: string[] = []) {
  const top = thing(), buttons = new Map(folds.flatMap((f) => f.split(" ")).filter((n) => /^[A-Z]/.test(n) && !gone.includes(n)).map((n) => [n, thing()]));
  const saved = () => top.on.size * 40 + [...buttons.values()].filter((b) => b.on.size).length * 50;
  const small = () => [...buttons].filter(([, b]) => b.on.has("data-small")).map(([n]) => n);
  const to = (room: number) => fold(top as unknown as HTMLElement, (n) => buttons.get(n) as unknown as HTMLElement | undefined, () => 1000 - saved() <= room);
  return { top, small, to };
}

it("keeps every word while there is room", () => { const b = bar(); expect(b.to(1000)).toBe(0); expect(b.small()).toEqual([]); });

it("gives up the least missed words first, and no more than it must", () => {
  const b = bar();
  expect(b.to(950)).toBe(1); expect(b.small()).toEqual(["Walk", "Fit"]);
  b.to(790); expect(b.small()).toEqual(["Walk", "Fit", "Team", "HUD"]); expect(b.top.on.has("data-tight")).toBe(true);
});

it("brings the words back when there is room again", () => { const b = bar(); b.to(0); expect(b.small()).toContain("Explore"); b.to(1000); expect(b.small()).toEqual([]); expect(b.top.on.size).toBe(0); });

it("ends when nothing is left to fold, and doesn't mind a button that isn't there", () => { const b = bar(["HUD"]); expect(b.to(-1)).toBe(folds.length); expect(b.small()).not.toContain("HUD"); });
