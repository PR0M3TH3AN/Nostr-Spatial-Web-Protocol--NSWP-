import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebXRController } from "three/src/renderers/webxr/WebXRController.js";
import { createOwnGrips } from "../src/own-grips.js";
import { letPinchGo, pinchTaken, takePinch } from "../src/pinch-taken.js";

/**
 * A tracked hand's pinch takes what the other hand holds (docs/backlog/hands-everywhere-and-hand-swap.md, follow-up 5;
 * the orchestrator, 2026-12-09: "A pinch on the held thing by the free hand takes it, the same 6 cm"): where it pinches
 * is read from the hand's joints (own-grips.ts, `pinchAt`), and the pinch that took it is no press of what its ray
 * points at (pinch-taken.ts, `input.claimed`). The taking itself, in a made-up headset: trials/pinch-swap.mjs.
 */
const pose = (x: number, y: number, z: number) => ({ transform: { position: { x, y, z }, matrix: new THREE.Matrix4().makeTranslation(x, y, z).toArray() } });

describe("where a tracked hand pinches", () => {
  it("is the point between its thumb's and index's tips, in the world: none for a controller", () => {
    const gripSpace = {};
    const hand = new Map(["thumb-tip", "index-finger-tip"].map((jointName) => [jointName, { jointName }]));
    const source = { handedness: "left", hand, gripSpace, targetRaySpace: {}, profiles: [] };
    const tips: Record<string, ReturnType<typeof pose>> = { "thumb-tip": pose(-0.3, 1.2, -0.25), "index-finger-tip": pose(-0.3, 1.24, -0.27) };
    const frame = { session: { visibilityState: "visible" }, getPose: (space: unknown) => (space === gripSpace ? pose(-0.3, 1.15, -0.2) : null), getJointPose: (joint: { jointName: string }) => tips[joint.jointName] } as unknown as XRFrame;
    const controller = new WebXRController();
    const ray = controller.getTargetRaySpace();
    const grip = controller.getGripSpace();
    controller.getHandSpace();
    const rig = new THREE.Group();
    rig.position.set(10, 0, 0);
    rig.add(ray, grip);
    controller.connect(source as unknown as XRInputSource);
    const grips = createOwnGrips({ renderer: { xr: { getControllerGrip: () => grip, getFrame: () => frame, getReferenceSpace: () => ({}) as XRReferenceSpace } }, controllers: [ray], rig });
    grip.dispatchEvent({ type: "connected", data: source } as never);
    expect(grips.pinchAt("left")).toBeNull();
    grips.tend();
    expect(grips.pinchAt("left")?.toArray().map((v) => Math.round(v * 1000) / 1000)).toEqual([9.7, 1.22, -0.26]);
    expect(grips.pinchAt("right")).toBeNull();
    // A tip unread: no pinch point, never a guess.
    delete tips["index-finger-tip"];
    grips.tend();
    expect(grips.pinchAt("left")).toBeNull();
    // A controller has none.
    const padSource = { handedness: "left", gripSpace, targetRaySpace: {}, profiles: [], gamepad: { buttons: [] } };
    grip.dispatchEvent({ type: "connected", data: padSource } as never);
    grips.tend();
    expect(grips.pinchAt("left")).toBeNull();
  });
});

describe("a pinch that took what the other hand held", () => {
  let presenting = true;
  const groups = [0, 1].map(() => ({ ray: new THREE.Group(), grip: new THREE.Group(), hand: new THREE.Group() }));
  const renderer = () =>
    ({
      xr: {
        get isPresenting() {
          return presenting;
        },
        getController: (i: number) => groups[i]!.ray,
        getControllerGrip: (i: number) => groups[i]!.grip,
        getHand: (i: number) => groups[i]!.hand,
        addEventListener: () => {},
        removeEventListener: () => {},
      },
    }) as unknown as THREE.WebGLRenderer;
  beforeEach(() => {
    presenting = true;
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is no press of what its ray points at, until it ends: the page's own select asks input.claimed, as for a pickup", async () => {
    const { createXrInput } = await import("../src/input.js");
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    rig.add(camera);
    scene.add(rig);
    const input = createXrInput({ renderer: renderer(), scene, rig, camera, models: false });
    const left = { handedness: "left", hand: new Map(), targetRaySpace: {}, profiles: [] };
    const right = { handedness: "right", hand: new Map(), targetRaySpace: {}, profiles: [] };
    groups[0]!.ray.dispatchEvent({ type: "connected", data: left } as never);
    groups[1]!.ray.dispatchEvent({ type: "connected", data: right } as never);
    expect([input.claimed(0), input.claimed(1)]).toEqual([false, false]);
    takePinch(left);
    expect(pinchTaken(left)).toBe(true);
    expect([input.claimed(0), input.claimed(1)]).toEqual([true, false]);
    letPinchGo(left);
    expect([input.claimed(0), input.claimed(1)]).toEqual([false, false]);
    expect(pinchTaken(null)).toBe(false);
  });
});
