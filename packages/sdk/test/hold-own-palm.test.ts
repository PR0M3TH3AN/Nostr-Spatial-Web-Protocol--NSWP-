import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { howHeld } from "@nswp/core";

/**
 * A world's own held thing comes out of the drawn hand's palm when the hand lets it go (nswp-agents, 2026-12-10: in
 * presence.ts `placeOwn` and `releaseOwn`, `letGoOwn()` forgot the palm before `outOfHand()` asked for it, so a
 * blaster in the Quest hand's own palm stayed there while the session was blurred, drawn 20 m off; a part of
 * docs/backlog/hand-stuck-pointing.md). The drawn hand is stood in here (`heldModelOn`), with its own palm; a blurred
 * session is one whose input sources are gone. In a made-up headset: trials/hold-own.mjs.
 */
const palm = new THREE.Group();
palm.name = "palm";
/** The stand-in hand keeps what it was last told to hold, as the kit's does (`closed`). */
let grip: unknown = null;
const held = {
  palm,
  hold: vi.fn((g: unknown) => {
    grip = g;
  }),
  get closed() {
    return grip !== null;
  },
};
vi.mock("../src/held-hands.js", async (original) => ({ ...(await original<typeof import("../src/held-hands.js")>()), heldModelOn: () => held }));

let presenting = true;
let sources: { handedness: string }[] = [];
const renderer = () =>
  ({
    xr: {
      get isPresenting() {
        return presenting;
      },
      getSession: () => (presenting ? { inputSources: sources } : null),
      getFrame: () => null,
      getController: () => new THREE.Group(),
      getControllerGrip: () => new THREE.Group(),
      getHand: () => new THREE.Group(),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    domElement: { addEventListener: () => {}, removeEventListener: () => {} },
  }) as unknown as THREE.WebGLRenderer;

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
  presenting = true;
  grip = null;
  held.hold.mockClear();
  sources = [{ handedness: "left" }, { handedness: "right" }];
  palm.removeFromParent();
});
afterEach(() => vi.unstubAllGlobals());

const make = async () => {
  const { createPresence } = await import("../src/presence.js");
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  scene.add(rig);
  const presence = createPresence({ scene, camera, rig, renderer: renderer(), controllers: [new THREE.Group(), new THREE.Group()] });
  return { presence, scene };
};
/** A blaster's grip, as `howHeld` gives one. */
const how = howHeld({ size: [0.075, 0.24, 0.306], colliders: [], aim: { at: [0, 0.217, -0.076], zoom: 0.6 } });

describe("a world's own thing in the drawn hand's palm", () => {
  it("comes out of the palm when the session is blurred, goes back when it is restored, and out when let go", async () => {
    const { presence, scene } = await make();
    const blaster = new THREE.Group();
    scene.add(blaster);
    const hold = presence.holdOwn(blaster, how, { use: "Fire" });
    presence.update(0.016);
    expect(blaster.parent, "held: in the drawn hand's palm").toBe(palm);
    // Blurred: the headset's input sources are gone, so no hand holds it.
    sources = [];
    presence.update(0.016);
    expect(blaster.parent, "blurred: out of the palm").not.toBe(palm);
    expect(held.hold).toHaveBeenLastCalledWith(null);
    // Restored: back in the hand.
    sources = [{ handedness: "left" }, { handedness: "right" }];
    presence.update(0.016);
    expect(blaster.parent, "restored: in the palm again").toBe(palm);
    // Let go: out of the palm, and the hand open.
    hold.release();
    expect(blaster.parent, "let go: out of the palm").not.toBe(palm);
    expect(held.hold).toHaveBeenLastCalledWith(null);
  });

  it("closes round it again when something opens the hand while it still holds it (hand-stuck-pointing)", async () => {
    const { presence, scene } = await make();
    const blaster = new THREE.Group();
    scene.add(blaster);
    presence.holdOwn(blaster, how, { use: "Fire" });
    presence.update(0.016);
    expect(blaster.parent).toBe(palm);
    const first = held.hold.mock.lastCall?.[0];
    expect(first, "closed round it by its grip").toMatchObject({ pose: expect.any(String), amount: expect.any(Number) });
    // Opened by anything at all, the blaster still in its palm: the owner's Quest 3S, the hand left pointing.
    held.hold(null);
    expect(held.closed).toBe(false);
    presence.update(0.016);
    expect(held.closed, "closed again the next frame").toBe(true);
    expect(held.hold.mock.lastCall?.[0], "by the same grip").toEqual(first);
    expect(blaster.parent).toBe(palm);
    // Closed, it is left alone: no pose asked again each frame.
    const asked = held.hold.mock.calls.length;
    for (let i = 0; i < 5; i++) presence.update(0.016);
    expect(held.hold.mock.calls.length).toBe(asked);
  });

  it("comes out of the palm when the headset session ends", async () => {
    const { presence } = await make();
    const blaster = new THREE.Group();
    presence.holdOwn(blaster, how);
    presence.update(0.016);
    expect(blaster.parent).toBe(palm);
    presenting = false;
    presence.update(0.016);
    expect(blaster.parent).not.toBe(palm);
  });
});
