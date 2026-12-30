import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { howHeld } from "@nswp/core";
import { handHolds } from "../src/hand-holds.js";
import { createOwnGrips } from "../src/own-grips.js";

/**
 * A controller put down and taken up again comes back at the end of the session's own list, and in the slot three had
 * free for it. So a place in that list says nothing about whose ray and grip a slot holds: read by it, a thing held in
 * the right hand was taken to be in the left's slot, and what it sent went where the left hand pointed.
 */
const LEFT = { handedness: "left" } as unknown as XRInputSource;
const RIGHT = { handedness: "right" } as unknown as XRInputSource;
let list: XRInputSource[] = [];
let grips: THREE.Group[] = [];
let rays: THREE.Group[] = [];
const say = (type: "connected" | "disconnected", slot: number, data: XRInputSource) => grips[slot]!.dispatchEvent({ type, data } as never);
const xr = () => ({
  isPresenting: true,
  getSession: () => ({ inputSources: list }) as unknown as XRSession,
  getFrame: () => null,
  getController: (i: number) => rays[i]!,
  getControllerGrip: (i: number) => grips[i]!,
  getHand: () => new THREE.Group(),
  addEventListener: () => {},
  removeEventListener: () => {},
});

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
  grips = [new THREE.Group(), new THREE.Group()];
  rays = [new THREE.Group(), new THREE.Group()];
  list = [LEFT, RIGHT];
});
afterEach(() => vi.unstubAllGlobals());

/** The left controller put down, and taken up again: last in the list, and in its old slot. */
const leftAwayAndBack = () => {
  list = [RIGHT];
  say("disconnected", 0, LEFT);
  list = [RIGHT, LEFT];
  say("connected", 0, LEFT);
};

describe("which hand a controller's slot is", () => {
  const make = () => createOwnGrips({ renderer: { xr: xr() }, controllers: rays, rig: new THREE.Group() });

  it("is what it was told, not its place in the session's list", () => {
    const own = make();
    say("connected", 0, LEFT);
    say("connected", 1, RIGHT);
    leftAwayAndBack();
    expect([own.source(0), own.source(1)]).toEqual([LEFT, RIGHT]);
    expect([own.slot("left"), own.slot("right")]).toEqual([0, 1]);
  });

  it("with one of them away, it is nobody's, and the other stays where it was", () => {
    const own = make();
    say("connected", 0, LEFT);
    say("connected", 1, RIGHT);
    list = [RIGHT];
    say("disconnected", 0, LEFT);
    expect([own.source(0), own.source(1)]).toEqual([undefined, RIGHT]);
    expect([own.slot("left"), own.slot("right")]).toEqual([-1, 1]);
  });

  it("told nothing yet, it takes the list's order; told of one, the other takes what is left", () => {
    const own = make();
    expect([own.slot("left"), own.slot("right")]).toEqual([0, 1]);
    leftAwayAndBack();
    expect([own.source(0), own.source(1)]).toEqual([LEFT, RIGHT]);
  });

  it("a session with no controllers in its list has none in any slot", () => {
    const own = make();
    say("connected", 0, LEFT);
    list = [];
    expect([own.slot("left"), own.slot("right")]).toEqual([-1, -1]);
  });
});

describe("what somebody holds", () => {
  it("is still in the hand that holds it, by that hand's own slot, after the other controller was put down and taken up", async () => {
    const { createPresence } = await import("../src/presence.js");
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    rig.add(camera, ...rays, ...grips);
    scene.add(rig);
    const renderer = { xr: xr(), domElement: { addEventListener: () => {}, removeEventListener: () => {} } } as unknown as THREE.WebGLRenderer;
    const presence = createPresence({ scene, camera, rig, renderer, controllers: rays });
    say("connected", 0, LEFT);
    say("connected", 1, RIGHT);
    const thing = new THREE.Group();
    scene.add(thing);
    presence.holdOwn(thing, howHeld({ size: [0.075, 0.24, 0.306], colliders: [], aim: { at: [0, 0.217, -0.076], zoom: 0.6 } }), { use: "Fire" });
    presence.update(0.016);
    const under = (o: THREE.Object3D) => {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) if (grips.includes(p as THREE.Group)) return grips.indexOf(p as THREE.Group);
      return -1;
    };
    expect([presence.holdingHand, under(thing)]).toEqual([1, 1]);
    leftAwayAndBack();
    presence.update(0.016);
    expect([presence.heldSide, presence.holdingHand, under(thing)]).toEqual(["right", 1, 1]);
    // The arch comes to neither hand of a held thing by a pointing hand: it must be told the right one (hand-holds.ts).
    expect([handHolds(rig, "left"), handHolds(rig, "right")]).toEqual([false, true]);
  });
});
