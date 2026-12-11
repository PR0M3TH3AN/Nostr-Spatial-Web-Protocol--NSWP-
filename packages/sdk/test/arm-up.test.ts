import { describe, expect, it } from "vitest";
import { ARM_UP, createArmKeeper, palmUpNow, type ArmHand } from "../src/arm-up.js";

/**
 * Which forearm the arch is on in a headset (docs/backlog/headset-menu-on-the-arm.md): the same test and timing in
 * the kit's own worlds (console.ts) and in a world of another engine (engine-hands.ts, `arm`).
 */
const head = [0, 1.6, 0] as const;
const facing = [0, 0, -1] as const;
const hand = (side: "left" | "right", o: Partial<ArmHand> = {}): ArmHand => ({ side, at: [0, 1.3, -0.35], palm: [0, 1, 0], busy: false, ...o });

describe("a palm turned up", () => {
  it("is near, in view and up: a hand held out in front, palm up", () => {
    expect(palmUpNow([hand("left")], head, facing, "")).toBe("left");
    expect(palmUpNow([hand("left", { palm: [0, -1, 0] })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, -0.9] })], head, facing, ""), "too far").toBe("");
    expect(palmUpNow([hand("left", { at: [0, 1.3, 0.35] })], head, facing, ""), "behind").toBe("");
  });

  it("isn't a busy hand, unless it is the arm already; and the arm already is held on to more loosely", () => {
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "")).toBe("");
    expect(palmUpNow([hand("left", { busy: true })], head, facing, "left")).toBe("left");
    const tilted = hand("left", { palm: [0, 0.5, 0.866] });
    expect(tilted.palm[1]).toBeLessThan(ARM_UP.up);
    expect(palmUpNow([tilted], head, facing, "")).toBe("");
    expect(palmUpNow([tilted], head, facing, "left")).toBe("left");
  });
});

describe("the arm from frame to frame", () => {
  it("comes after a moment up, moves to the other hand after a moment, and goes after a moment down, saying so once", () => {
    const k = createArmKeeper();
    expect(k.frame(0.2, "left").arm).toBe("");
    expect(k.frame(0.2, "left").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("left");
    expect(k.frame(0.2, "right").arm).toBe("right");
    expect(k.frame(0.3, "")).toEqual({ arm: "right", dropped: false });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: true });
    expect(k.frame(0.3, "")).toEqual({ arm: "", dropped: false });
  });
});
