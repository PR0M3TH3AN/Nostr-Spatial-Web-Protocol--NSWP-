// How a thing is held (core held.ts; protocol/17-items.md, "Where it is held from"): as the item says, and worked out
// where it doesn't, the same in every reader.
import { describe, expect, it } from "vitest";
import { howHeld, HELD_CLOSED, type ItemGrip, type ItemSend } from "../src/index.js";

const HASH = "a".repeat(64);
const dart: ItemSend = { name: "dart", model: { url: `https://items.example/${HASH}.glb`, sha256: HASH }, size: [0.02, 0.02, 0.08] };
const blaster = { size: [0.075, 0.24, 0.306] as [number, number, number], colliders: [], aim: { at: [0, 0.217, -0.076] as [number, number, number], zoom: 0.6 }, sends: [dart] };
const mugGrip: ItemGrip = { at: [0.095, 0.053, 0.05], palm: [-1, 0, 0], fingers: [0, 0, -1], close: "pinch" };

describe("how a thing is held", () => {
  it("is as it says: its grips, each closed as far as it says or as its close does, its carry, its muzzle", () => {
    const main: ItemGrip = { at: [0.023, 0.056, 0.109], palm: [-1, 0, 0], fingers: [0, -0.25, -1], close: "wrap", trigger: [0, 0.092, 0.053] };
    const cupped: ItemGrip = { at: [0, -0.03, 0.115], palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: 0.5 };
    const h = howHeld({ ...blaster, grips: [main, cupped], carry: "aimed", muzzle: [0, 0.141, -0.153] });
    expect(h).toEqual({ grips: [{ ...main, closed: HELD_CLOSED.trigger }, cupped], carry: "aimed", muzzle: [0, 0.141, -0.153], guessed: false });
    const mug = howHeld({ size: [0.118, 0.097, 0.086], colliders: [], aim: null, grips: [mugGrip], carry: "level" });
    expect(mug).toEqual({ grips: [{ ...mugGrip, closed: HELD_CLOSED.pinch }], carry: "level", muzzle: null, guessed: false });
  });

  it("works out a carry it doesn't say from its grips: aimed with an aim, front with two, else side; and says it guessed", () => {
    expect(howHeld({ size: [0.118, 0.097, 0.086], colliders: [], aim: null, grips: [mugGrip] })).toMatchObject({ carry: "side", guessed: true });
    const under = (x: number): ItemGrip => ({ at: [x, 0, 0.1], palm: [0, 1, 0], fingers: [0, 0, -1], close: "flat" });
    expect(howHeld({ size: [0.5, 0.3, 0.4], colliders: [], aim: null, grips: [under(0.16), under(-0.16)] })).toMatchObject({ carry: "front", guessed: true });
    expect(howHeld({ ...blaster, grips: [mugGrip], muzzle: [0, 0.141, -0.153] })).toMatchObject({ carry: "aimed", guessed: true });
    // All said but the muzzle, on a thing that sends: guessed, the muzzle worked out.
    expect(howHeld({ ...blaster, grips: [mugGrip], carry: "aimed" })).toMatchObject({ muzzle: [0, 0.168, -0.153], guessed: true });
  });

  it("works out its grips where it says none, and keeps a carry it does say", () => {
    const h = howHeld({ size: [0.16, 0.4, 0.16], colliders: [], aim: null, carry: "level" });
    expect(h).toMatchObject({ carry: "level", guessed: true });
    expect(h.grips).toEqual([{ at: [0, 0.45, 0], palm: [-1, 0, 0], fingers: [0, -1, 0], close: "wrap", closed: HELD_CLOSED.wrap }]);
    expect(howHeld({ size: [0.16, 0.4, 0.16], colliders: [], aim: null })).toMatchObject({ carry: "side", muzzle: null, guessed: true });
    expect(howHeld(blaster)).toMatchObject({ carry: "aimed", muzzle: [0, 0.168, -0.153], guessed: true });
    expect(howHeld({ size: [0.5, 0.3, 0.4], colliders: [], aim: null })).toMatchObject({ carry: "front", guessed: true });
  });

  it("never takes more than two grips, and no muzzle on a thing that sends nothing", () => {
    expect(howHeld({ size: [0.5, 0.3, 0.4], colliders: [], aim: null, grips: [mugGrip, mugGrip, mugGrip] }).grips).toHaveLength(2);
    expect(howHeld({ size: [0.16, 0.4, 0.16], colliders: [], aim: null, muzzle: [0, 0.3, -0.08] }).muzzle).toBeNull();
  });
});
