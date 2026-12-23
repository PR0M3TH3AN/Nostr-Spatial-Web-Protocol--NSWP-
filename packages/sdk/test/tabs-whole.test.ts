import { describe, expect, it } from "vitest";
import { tabInSight, wholeTabShown, wholeTabsBand } from "../src/ui/tabs-whole.js";

// The menu's tab strip shows only whole tabs (BitPortal's stranger walk, 2026-12-16: "Travel, You, Room, Pe…" by the
// arrow at 375 wide read as broken, not as more that way).
describe("the tab strip's band of whole tabs", () => {
  // Four tabs 80 wide with 4 between, in a strip 300 wide, its arrows reaching 40 in.
  const tabs = [0, 84, 168, 252, 336].map((x) => ({ x, w: 80 }));
  it("ends before the first tab the right arrow cuts, so the row ends on a whole tab", () => {
    const band = wholeTabsBand(tabs, 0, 300, { left: false, right: true }, 40);
    expect(band).toEqual({ from: 0, to: 252 });
    expect(tabs.map((t) => wholeTabShown(t, 0, band))).toEqual([true, true, true, false, false]);
  });
  it("starts after the last tab the left arrow cuts, slid along", () => {
    const band = wholeTabsBand(tabs, 100, 300, { left: true, right: true }, 40);
    // Slid 100: the second tab is at -16..64, under the left arrow; the fifth at 236..316, under the right one; the
    // third (68..148) and fourth (152..232) whole between.
    expect(band).toEqual({ from: 64, to: 236 });
    expect(tabs.map((t) => wholeTabShown(t, 100, band))).toEqual([false, false, true, true, false]);
  });
  it("leaves the whole width where nothing is cut, or where no whole tab would be left", () => {
    expect(wholeTabsBand(tabs.slice(0, 3), 0, 300, { left: false, right: false }, 40)).toEqual({ from: 0, to: 300 });
    expect(wholeTabsBand([{ x: 0, w: 400 }], 0, 300, { left: false, right: true }, 40)).toEqual({ from: 0, to: 300 });
  });
});

// BitPortal's menu came up by itself on Agents while the room was still opening: the room's tabs arrived in front of it
// and pushed it out of sight, and nothing brought it back (2026-12-23).
describe("the tab that is up, kept in sight", () => {
  it("is brought there as it is chosen or the menu comes up, and not at every drawing", () => {
    const sight = tabInSight();
    expect(sight.drawn("", ["a", "b"])).toBe(false);
    expect(sight.drawn("b", ["a", "b"])).toBe(true);
    expect(sight.drawn("b", ["a", "b"])).toBe(false);
    expect(sight.drawn("a", ["a", "b"])).toBe(true);
    expect(sight.drawn("", ["a", "b"])).toBe(false);
    expect(sight.drawn("a", ["a", "b"])).toBe(true);
  });
  it("is brought back when tabs arrive in front of it, or go", () => {
    const sight = tabInSight();
    sight.drawn("agents", ["agents"]);
    expect(sight.drawn("agents", ["travel", "you", "agents"])).toBe(true);
    expect(sight.drawn("agents", ["travel", "you", "agents"])).toBe(false);
    expect(sight.drawn("agents", ["you", "agents"])).toBe(true);
  });
  it("stays put once the visitor has slid the strip, until they choose a tab or open the menu again", () => {
    const sight = tabInSight();
    sight.drawn("agents", ["agents", "view"]);
    sight.slid();
    expect(sight.drawn("agents", ["travel", "agents", "view"])).toBe(false);
    expect(sight.drawn("view", ["travel", "agents", "view"])).toBe(true);
    expect(sight.drawn("view", ["travel", "you", "agents", "view"])).toBe(true);
    sight.slid();
    sight.drawn("", ["travel", "you", "agents", "view"]);
    expect(sight.drawn("view", ["travel", "you", "agents", "view"])).toBe(true);
  });
});
