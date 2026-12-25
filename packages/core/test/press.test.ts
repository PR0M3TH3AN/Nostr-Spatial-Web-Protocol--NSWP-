import { describe, expect, it } from "vitest";
import { doorLit, floorFar, PRESS, pressOf, type PressHit, type PressWay } from "../src/press.js";

const WAYS: PressWay[] = ["click", "touch", "trigger", "use"];
const near = { door: 2, far: PRESS.doorReach - 0.01 };
const far = { door: 2, far: PRESS.doorReach + 0.01 };

describe("pressOf: the kit's one order", () => {
  it("a door answers only from within reach, by every way but use", () => {
    for (const way of ["click", "touch", "trigger"] as const) {
      expect(pressOf(way, { door: near, floor: true })).toEqual({ does: "door", door: 2 });
      expect(pressOf(way, { door: { door: 2, far: PRESS.doorReach }, floor: true })).toEqual({ does: "door", door: 2 });
      expect(pressOf(way, { door: far, floor: true })).toEqual({ does: "towards-door", door: 2 });
    }
    // Moving the intense way, a doorway is walked into: "use" never presses one, near or far.
    expect(pressOf("use", { door: near, floor: true })).toEqual({ does: "nothing" });
    expect(pressOf("use", { door: far, floor: true })).toEqual({ does: "nothing" });
  });

  it("with the dart blaster in hand a quick click fires, and a far door still never opens", () => {
    const item = { heldMs: PRESS.tapMs - 1 };
    expect(pressOf("click", { item, door: far, floor: true })).toEqual({ does: "item" });
    expect(pressOf("click", { item, door: near, floor: true })).toEqual({ does: "item" });
    // A press held past a tap is the visitor's again: a near door is gone through, a far one walked towards.
    const held = { heldMs: PRESS.tapMs };
    expect(pressOf("click", { item: held, door: near, floor: true })).toEqual({ does: "door", door: 2 });
    expect(pressOf("click", { item: held, door: far, floor: true })).toEqual({ does: "towards-door", door: 2 });
    // A touch is never the held thing's: its own buttons are under the thumb.
    expect(pressOf("touch", { item, door: far, floor: true })).toEqual({ does: "towards-door", door: 2 });
    // The trigger of the hand holding it fires; the other hand's presses as with nothing in hand.
    expect(pressOf("trigger", { item: { hand: true }, door: near, floor: true })).toEqual({ does: "item" });
    expect(pressOf("trigger", { item: { hand: false }, door: far, floor: true })).toEqual({ does: "towards-door", door: 2 });
    expect(pressOf("trigger", { item: {}, door: near, floor: true })).toEqual({ does: "door", door: 2 });
    // "use" never fires through this rule, and never opens a door.
    expect(pressOf("use", { item, door: near, floor: true })).toEqual({ does: "nothing" });
  });

  it("a door's title is about its world, near enough to press the door, and never goes through", () => {
    for (const way of ["click", "touch", "trigger", "use"] as const) {
      expect(pressOf(way, { title: near, floor: true })).toEqual({ does: "title", door: 2 });
      // Met before a door behind it: still the title's.
      expect(pressOf(way, { title: near, door: { door: 5, far: 1 }, floor: true })).toEqual({ does: "title", door: 2 });
    }
    // Too far off: towards that door, as a press on the door itself, never another door behind it.
    for (const way of ["click", "touch", "trigger"] as const) expect(pressOf(way, { title: far, door: { door: 5, far: 1 }, floor: true })).toEqual({ does: "towards-door", door: 2 });
    expect(pressOf("use", { title: far })).toEqual({ does: "nothing" });
    // A panel, a thing with a meaning, what is held and a person all come before it.
    expect(pressOf("click", { panel: true, title: near })).toEqual({ does: "panel" });
    expect(pressOf("click", { meant: { meaning: "take", far: 1 }, title: near })).toEqual({ does: "mean", walk: false });
    expect(pressOf("trigger", { item: { hand: true }, title: near })).toEqual({ does: "item" });
    expect(pressOf("click", { person: true, title: near })).toEqual({ does: "person" });
    // One it can't read is nothing.
    expect(pressOf("click", { title: { door: -1, far: 1 } } as PressHit)).toEqual({ does: "nothing" });
  });

  it("goes in order: panel, meant, item, person, near door, near gate, far door, floor", () => {
    const all: PressHit = { panel: true, meant: { meaning: "take", far: 1 }, item: { heldMs: 0, hand: true }, person: true, door: near, gate: { far: 1 }, floor: true };
    const steps: [PressHit, PressWay, string][] = [
      [all, "click", "panel"],
      [{ ...all, panel: undefined }, "click", "mean"],
      [{ ...all, panel: undefined, meant: undefined }, "click", "item"],
      [{ ...all, panel: undefined, meant: undefined, item: undefined }, "click", "person"],
      [{ door: near, gate: { far: 1 }, floor: true }, "click", "door"],
      [{ door: far, gate: { far: 1 }, floor: true }, "click", "gate"],
      [{ door: far, gate: { far: PRESS.doorReach + 1 }, floor: true }, "click", "towards-door"],
      [{ floor: true }, "click", "floor"],
      [{}, "click", "nothing"],
    ];
    for (const [hit, way, does] of steps) expect(pressOf(way, hit).does, JSON.stringify(hit)).toBe(does);
  });

  it("a headset's trigger takes the same order, a meant thing after the held thing", () => {
    expect(pressOf("trigger", { panel: true, person: true, door: near })).toEqual({ does: "panel" });
    // A thing the world named is meant by the trigger as by a click: at once within reach, walked to beyond it.
    expect(pressOf("trigger", { meant: { meaning: "take", far: 1 }, floor: true })).toEqual({ does: "mean", walk: false });
    expect(pressOf("trigger", { meant: { meaning: "take", far: PRESS.meanReach + 0.01 }, door: near, floor: true })).toEqual({ does: "mean", walk: true });
    expect(pressOf("trigger", { meant: { meaning: "fire", far: 40 }, floor: true })).toEqual({ does: "mean", walk: false });
    // The hand holding something that fires fires at it; the other hand means it.
    expect(pressOf("trigger", { meant: { meaning: "fire", far: 5 }, item: { hand: true }, floor: true })).toEqual({ does: "item" });
    expect(pressOf("trigger", { meant: { meaning: "take", far: 1 }, item: { hand: false }, floor: true })).toEqual({ does: "mean", walk: false });
    // A panel in front of it is still the panel's.
    expect(pressOf("trigger", { panel: true, meant: { meaning: "take", far: 1 } })).toEqual({ does: "panel" });
    // "use" never means a thing.
    expect(pressOf("use", { meant: { meaning: "take", far: 1 }, floor: true })).toEqual({ does: "nothing" });
    expect(pressOf("trigger", { person: true, door: near })).toEqual({ does: "person" });
    expect(pressOf("trigger", { door: far, gate: { far: 2 } })).toEqual({ does: "gate" });
  });

  it("use is a panel, then someone, then nothing", () => {
    expect(pressOf("use", { panel: true, person: true })).toEqual({ does: "panel" });
    expect(pressOf("use", { person: true, door: near })).toEqual({ does: "person" });
    expect(pressOf("use", { floor: true })).toEqual({ does: "nothing" });
  });

  it("a meant thing is meant at once within reach, walked to beyond, and fire reaches anywhere", () => {
    expect(pressOf("click", { meant: { meaning: "take", far: PRESS.meanReach } })).toEqual({ does: "mean", walk: false });
    expect(pressOf("touch", { meant: { meaning: "take", far: PRESS.meanReach + 0.1 } })).toEqual({ does: "mean", walk: true });
    expect(pressOf("click", { meant: { meaning: "fire", far: 40 } })).toEqual({ does: "mean", walk: false });
  });

  it("a hit it can't read is nothing: never a door guessed, so a page that forgets fails shut", () => {
    for (const way of WAYS) {
      expect(pressOf(way, { door: { door: -1, far: 1 } } as PressHit)).toEqual({ does: "nothing" });
      expect(pressOf(way, { door: { door: 1.5, far: 1 } } as PressHit)).toEqual({ does: "nothing" });
      expect(pressOf(way, { door: { door: 1 } } as unknown as PressHit)).toEqual({ does: "nothing" });
      expect(pressOf(way, { door: 1 } as unknown as PressHit)).toEqual({ does: "nothing" });
      expect(pressOf(way, null as unknown as PressHit)).toEqual({ does: "nothing" });
    }
    // A distance that isn't a number never counts as near: a far door, walked towards.
    expect(pressOf("click", { door: { door: 0, far: Number.NaN } })).toEqual({ does: "towards-door", door: 0 });
    expect(pressOf("click", { door: { door: 0, far: -1 } })).toEqual({ does: "towards-door", door: 0 });
  });
});

describe("doorLit and floorFar", () => {
  it("lights a door only where a press would go through it", () => {
    expect(doorLit(PRESS.doorReach)).toBe(true);
    expect(doorLit(PRESS.doorReach + 0.001)).toBe(false);
    expect(doorLit(Number.NaN)).toBe(false);
    for (const f of [0, 1, 3, 3.05, 3.06, 10]) expect(doorLit(f)).toBe(pressOf("click", { door: { door: 0, far: f } }).does === "door");
  });

  it("measures over the floor, up and down not counting", () => {
    expect(floorFar({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
    expect(floorFar({ x: 1, y: 9, z: 1 } as { x: number; z: number }, { x: 1, y: -3, z: 1 } as { x: number; z: number })).toBe(0);
  });

  it("keeps the numbers every engine has had", () => {
    expect(PRESS).toEqual({ doorReach: 3.05, meanReach: 2, tapMs: 320 });
  });
});
