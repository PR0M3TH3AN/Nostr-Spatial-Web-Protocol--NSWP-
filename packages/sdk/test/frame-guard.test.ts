// A part of a frame that throws takes only itself, and is said once (frame-guard.ts): found by step 4's trial, where
// a throw in the headset's input stopped the rest of every frame and showed nowhere a page error would.
import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFrameGuard, FRAME_GUARD_SAYS } from "../src/frame-guard.js";

describe("a frame's parts, each by itself", () => {
  it("goes on to the next part when one throws, and says each distinct error once, with the error itself", () => {
    const said: [string, unknown][] = [];
    const guard = createFrameGuard("headset input", (w, e) => void said.push([w, e]));
    const ran: string[] = [];
    for (let frame = 0; frame < 3; frame++) {
      guard("moving", () => void ran.push("moving"));
      guard("swing", () => {
        throw new TypeError("Cannot read properties of null (reading 'matrixWorld')");
      });
      guard("carried", () => void ran.push("carried"));
    }
    expect(ran).toEqual(["moving", "carried", "moving", "carried", "moving", "carried"]);
    expect(said).toHaveLength(1);
    expect(said[0]![0]).toContain('headset input: "swing" failed');
    expect(said[0]![1]).toBeInstanceOf(TypeError);
    // Another error, or the same in another part, is said too; then no more than FRAME_GUARD_SAYS in all.
    guard("swing", () => {
      throw new Error("something else");
    });
    guard("carried", () => {
      throw new TypeError("Cannot read properties of null (reading 'matrixWorld')");
    });
    expect(said).toHaveLength(3);
    for (let i = 0; i < 100; i++) guard(`part ${i}`, () => void (() => { throw new Error(`n${i}`); })());
    expect(said).toHaveLength(FRAME_GUARD_SAYS);
  });
});

describe("the headset's input, with a part that throws every frame", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("never throws out of its frame, and says it once in the console", async () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const errors: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void errors.push(a));
    const { createXrInput } = await import("../src/input.js");
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    rig.add(camera);
    scene.add(rig);
    const renderer = { xr: { isPresenting: true, getController: () => new THREE.Group(), getControllerGrip: () => new THREE.Group(), getHand: () => new THREE.Group(), addEventListener: () => {}, removeEventListener: () => {} } } as unknown as THREE.WebGLRenderer;
    // A world's callback that throws, asked every frame (which hand holds something).
    const input = createXrInput({ renderer, scene, rig, camera, models: false, holding: () => { throw new Error("the world's holding hand threw"); } });
    for (let i = 0; i < 5; i++) expect(() => input.update(1 / 60)).not.toThrow();
    expect(errors.filter((e) => String((e as unknown[])[0]).includes("headset input"))).toHaveLength(1);
    vi.restoreAllMocks();
  });
});
