import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { WebXRController } from "three/src/renderers/webxr/WebXRController.js";
import { createOwnGrips } from "../src/own-grips.js";

/**
 * Where the visitor's own hands grip (own-grips.ts, slice 3): a controller's grip as three.js keeps it, and a tracked
 * hand's read from the frame, which three.js leaves hidden once a hand is drawn for that input (the orchestrator's
 * reading of PR 742 at 72bf8e7: a visitor with bare hands would have sent no hands at all).
 */
const at = (x: number, y: number, z: number) => ({ transform: { matrix: new THREE.Matrix4().makeTranslation(x, y, z).toArray() } });
/** A frame that has each space where it is told, and a tracked hand's joints at rest. */
const frameWith = (poses: Map<unknown, ReturnType<typeof at>>) =>
  ({
    session: { visibilityState: "visible" },
    getPose: (space: unknown) => poses.get(space) ?? null,
    getJointPose: () => at(0, 1, 0),
  }) as unknown as XRFrame;

/** A slot as three.js keeps it, with its hand asked for (as the kit's input.ts does), and the input in it. */
const slot = (source: Record<string, unknown>) => {
  const controller = new WebXRController();
  const ray = controller.getTargetRaySpace();
  const grip = controller.getGripSpace();
  controller.getHandSpace();
  const rig = new THREE.Group();
  rig.position.set(10, 0, 0);
  rig.add(ray, grip);
  controller.connect(source as unknown as XRInputSource);
  return { controller, ray, grip, rig };
};

describe("where the visitor's own hands grip", () => {
  it("is a tracked hand's grip space, read from the frame: three.js leaves its own grip hidden for one", () => {
    const gripSpace = {};
    const hand = new Map(["index-finger-tip", "thumb-tip"].map((jointName) => [jointName, { jointName }]));
    const source = { handedness: "left", hand, gripSpace, targetRaySpace: {}, profiles: [] };
    const s = slot(source);
    const frame = frameWith(new Map([[gripSpace, at(-0.3, 1.2, -0.2)]]));
    s.controller.update(source as unknown as XRInputSource, frame, {} as XRReferenceSpace);
    // The cause: for a tracked hand, three.js draws the joints and never reads the grip space.
    expect(s.grip.visible).toBe(false);
    const grips = createOwnGrips({ renderer: { xr: { getControllerGrip: () => s.grip, getFrame: () => frame, getReferenceSpace: () => ({}) as XRReferenceSpace } }, controllers: [s.ray], rig: s.rig });
    // Said connected again, as an input that is there when the page starts.
    s.grip.dispatchEvent({ type: "connected", data: source } as never);
    expect(grips.of("left")).toBeNull();
    grips.tend();
    const left = grips.of("left");
    expect(left?.getWorldPosition(new THREE.Vector3()).toArray().map((v) => Math.round(v * 100) / 100)).toEqual([9.7, 1.2, -0.2]);
    expect(grips.of("right")).toBeNull();
    // Gone: not said.
    s.grip.dispatchEvent({ type: "disconnected", data: source } as never);
    grips.tend();
    expect(grips.of("left")).toBeNull();
  });

  it("is a controller's grip as three.js keeps it, and which hand it is comes from the input, not its slot", () => {
    const gripSpace = {};
    const source = { handedness: "right", gripSpace, targetRaySpace: {}, profiles: [] };
    const s = slot(source);
    const frame = frameWith(new Map([[gripSpace, at(0.3, 1.1, -0.3)]]));
    s.controller.update(source as unknown as XRInputSource, frame, {} as XRReferenceSpace);
    expect(s.grip.visible).toBe(true);
    const grips = createOwnGrips({ renderer: { xr: { getControllerGrip: () => s.grip, getFrame: () => frame, getReferenceSpace: () => ({}) as XRReferenceSpace } }, controllers: [s.ray], rig: s.rig });
    s.grip.dispatchEvent({ type: "connected", data: source } as never);
    grips.tend();
    // The first slot, and a right hand.
    expect([grips.of("right"), grips.of("left")]).toEqual([s.grip, null]);
  });
});
