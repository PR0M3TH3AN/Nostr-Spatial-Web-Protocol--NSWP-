// The view goes down with crouch at a desk (crouch.ts; docs/plans/keys-held-while-playing.md, step 3): where a world
// means crouch and it is held, by a key, a pad's button or a world's own code. The page's keys are stand-ins.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCrouch, CROUCH_DROP, CROUCH_EASE_S, CROUCH_PACE } from "../src/crouch.js";
import { createControls, padMeanings } from "../src/ui/model.js";

const handlers = new Map<string, Set<(e: unknown) => void>>();
const g = globalThis as unknown as { addEventListener?: unknown; removeEventListener?: unknown };
beforeEach(() => {
  handlers.clear();
  g.addEventListener = (type: string, fn: (e: unknown) => void) => void (handlers.get(type) ?? handlers.set(type, new Set()).get(type)!).add(fn);
  g.removeEventListener = (type: string, fn: (e: unknown) => void) => void handlers.get(type)?.delete(fn);
});
afterEach(() => {
  delete g.addEventListener;
  delete g.removeEventListener;
});
const key = (type: "keydown" | "keyup", code: string, ctrlKey = false) => {
  for (const fn of [...(handlers.get(type) ?? [])]) fn({ code, repeat: false, ctrlKey, metaKey: false, altKey: false, target: null });
};

describe("crouch at a desk", () => {
  it("are the plan's figures", () => {
    expect([CROUCH_DROP, CROUCH_PACE, CROUCH_EASE_S]).toEqual([0.45, 0.5, 0.15]);
  });

  it("takes the eye down by CROUCH_DROP over CROUCH_EASE_S while Ctrl holds crouch, and back up on release", () => {
    const controls = createControls({ title: "The Range" });
    controls.setMoving("intense");
    const means = controls.means([{ meaning: "crouch" }]);
    const crouch = createCrouch(controls);
    expect(crouch.update(0.016, true)).toBe(0);
    key("keydown", "ControlLeft", true);
    // Partway, eased: more than nothing, less than all, and less than a straight line would be at the start.
    const early = crouch.update(0.03, true);
    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(CROUCH_DROP * (0.03 / CROUCH_EASE_S));
    expect(crouch.down).toBe(true);
    for (let i = 0; i < 10; i++) crouch.update(0.016, true);
    expect(crouch.drop).toBeCloseTo(CROUCH_DROP, 6);
    key("keyup", "ControlLeft");
    crouch.update(0.075, true);
    expect(crouch.down).toBe(false);
    expect(crouch.drop).toBeCloseTo(CROUCH_DROP / 2, 6);
    crouch.update(0.2, true);
    expect(crouch.drop).toBe(0);
    means.done();
  });

  it("goes down for the phone pad's Crouch button and a world's own code too; never in a headset; never where no world means crouch", () => {
    const controls = createControls({ title: "The Range" });
    const crouch = createCrouch(controls);
    controls.setMoving("touch");
    // Nobody means crouch: a press of the pad's button is nothing.
    padMeanings(controls).give("crouch", true);
    expect(crouch.update(0.2, true)).toBe(0);
    const means = controls.means([{ meaning: "crouch" }]);
    padMeanings(controls).give("crouch", true);
    expect(crouch.update(0.2, true)).toBeCloseTo(CROUCH_DROP, 6);
    padMeanings(controls).give("crouch", false);
    expect(crouch.update(0.2, true)).toBe(0);
    means.mean("crouch", true);
    expect(crouch.update(0.2, true)).toBeCloseTo(CROUCH_DROP, 6);
    // Put on a headset: back up, and kept up while crouch stays held.
    expect(crouch.update(0.2, false)).toBe(0);
    expect(crouch.down).toBe(false);
    means.done();
    expect(crouch.update(0.2, true)).toBe(0);
  });
});
