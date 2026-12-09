import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A world's own held thing, held as a Bag item is (docs/backlog/worlds-own-held-things.md; the orchestrator, 2026-12-09,
 * from the agents session: "A world's own held thing should behave exactly like a Bag item"): its presses are the held
 * thing's (`heldDoes`, `pressSecond`: B or Y on its hand in a headset), "Swap hands" takes it into the other hand and
 * tells the world, and letting it go leaves nothing held. Here at a desk; in a made-up headset,
 * trials/hold-own.mjs.
 */
const renderer = () =>
  ({
    xr: {
      isPresenting: false,
      getSession: () => null,
      getController: () => new THREE.Group(),
      getControllerGrip: () => new THREE.Group(),
      getHand: () => new THREE.Group(),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    domElement: { addEventListener: () => {}, removeEventListener: () => {} },
  }) as unknown as THREE.WebGLRenderer;

/** Enough of a sound card for three.js's listener, which presence makes: nothing is played here. */
class StandInAudio {
  currentTime = 0;
  destination = {};
  createGain() {
    return { gain: { value: 1, setTargetAtTime() {}, setValueAtTime() {} }, connect() {}, disconnect() {} };
  }
}
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal("window", { AudioContext: StandInAudio });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => vi.unstubAllGlobals());

const make = async () => {
  const { createPresence } = await import("../src/presence.js");
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  scene.add(rig);
  return createPresence({ scene, camera, rig, renderer: renderer(), controllers: [new THREE.Group(), new THREE.Group()] });
};
const how = { grips: [{ at: [0, 0, 0] as [number, number, number], close: "wrap" as const, closed: 0.5 }], carry: "aimed" as const };

describe("a world's own held thing", () => {
  it("is held as a Bag item is: its presses, the other hand, and let go", async () => {
    const presence = await make();
    expect([presence.holdsAnything, presence.heldDoes]).toEqual([false, null]);
    const reloads: number[] = [];
    const sides: string[] = [];
    const blaster = new THREE.Group();
    const hold = presence.holdOwn(blaster, how, { use: "Fire", second: "Reload", onSecond: () => void reloads.push(1), onSide: (s) => void sides.push(s) });
    expect(presence.holdsAnything).toBe(true);
    expect(presence.holding).toBe("");
    expect(presence.heldDoes).toEqual({ use: "Fire", second: "Reload" });
    // Its second press, as B or Y on its hand gives it in a headset (the page's `onSecond`).
    presence.pressSecond();
    expect(reloads).toEqual([1]);
    // "Swap hands": into the left, and the world is told, to draw it there at a desk.
    expect(hold.side).toBe("right");
    presence.swapHands();
    expect([hold.side, presence.heldSide, sides]).toEqual(["left", "left", ["left"]]);
    presence.swapHands();
    expect(sides).toEqual(["left", "right"]);
    // At a desk no hand holds it: the world draws it.
    expect(presence.holdingHand).toBe(-1);
    hold.release();
    expect([presence.holdsAnything, presence.heldDoes]).toEqual([false, null]);
    presence.pressSecond();
    expect(reloads).toEqual([1]);
  });

  it("says nothing of presses it hasn't got, and a second hold lets the first go", async () => {
    const presence = await make();
    const lantern = presence.holdOwn(new THREE.Group(), how);
    expect(presence.heldDoes).toBeNull();
    const blaster = presence.holdOwn(new THREE.Group(), how, { second: "Reload" });
    expect(presence.heldDoes).toEqual({ use: "", second: "Reload" });
    // The first is let go already: letting it go again does nothing to the second.
    lantern.release();
    expect(presence.holdsAnything).toBe(true);
    blaster.release();
    expect(presence.holdsAnything).toBe(false);
  });
});
