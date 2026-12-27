import { describe, expect, it } from "vitest";
import { tabMovedAway, type TabStands, wholeTabShown, wholeTabsBand } from "../src/ui/tabs-whole.js";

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
  it("knows the open tab that a new layout took out of sight from one the visitor slid away", () => {
    const was: TabStands = { id: "bag", x: 200, w: 80, wide: 300, at: 100, end: false, seen: true };
    const out = { ...was, seen: false };
    for (const laid of [{ x: 260 }, { w: 100 }, { wide: 180 }]) expect(tabMovedAway(was, { ...out, ...laid })).toBe(true);
    // Slid along: the tab stands where it stood. Slid away before, still there to see, another tab, or nothing before.
    expect(tabMovedAway(was, out)).toBe(false);
    expect(tabMovedAway(out, { ...out, x: 260 })).toBe(false);
    expect(tabMovedAway(was, { ...was, x: 260 })).toBe(false);
    expect(tabMovedAway(was, { ...out, id: "you", x: 260 })).toBe(false);
    expect(tabMovedAway(null, out)).toBe(false);
  });
  it("leaves a strip slid along in the same moment as the text changed size, and brings back one that only met its new end", () => {
    const was: TabStands = { id: "bag", x: 200, w: 80, wide: 300, at: 400, end: false, seen: true };
    const out = { ...was, x: 260, w: 100, seen: false };
    expect(tabMovedAway(was, { ...out, at: 700, end: true })).toBe(false);
    expect(tabMovedAway(was, { ...out, at: 40 })).toBe(false);
    expect(tabMovedAway(was, { ...out, at: 350, end: true })).toBe(true);
    expect(tabMovedAway(was, { ...out, at: 400.4 })).toBe(true);
  });
});
