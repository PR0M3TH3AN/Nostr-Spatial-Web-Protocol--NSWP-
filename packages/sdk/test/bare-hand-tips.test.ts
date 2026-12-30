/** A bare hand is drawn as its joints, lit at the five fingertips (input.ts, `dressHand`). By three.js's own hands. */
import * as THREE from "three";
import { WebXRController } from "three/src/renderers/webxr/WebXRController.js";
import { expect, it } from "vitest";
import { createXrInput } from "../src/input.js";

const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];
const JOINTS = ["wrist", ...["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"].map((j) => `thumb-${j}`), ...FINGERS.flatMap((f) => ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"].map((j) => `${f}-${j}`))];
const TIPS = JOINTS.filter((j) => j.endsWith("-tip"));

it("a bare hand's fingertips are lit in the world's accent, and only they", () => {
  expect([JOINTS.length, TIPS.length]).toEqual([25, 5]);
  const hands = [new WebXRController(), new WebXRController()];
  const xr = {
    isPresenting: true,
    getSession: () => null,
    getController: (i: number) => hands[i]!.getTargetRaySpace(),
    getControllerGrip: (i: number) => hands[i]!.getGripSpace(),
    getHand: (i: number) => hands[i]!.getHandSpace(),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  const accent = 0xff8800;
  const input = createXrInput({ renderer: { xr } as unknown as THREE.WebGLRenderer, scene: new THREE.Scene().add(rig), rig, camera, accent });
  try {
    (["left", "right"] as const).forEach((handedness, i) => {
      const hand = new Map(JOINTS.map((jointName) => [jointName, { jointName }]));
      hands[i]!.connect({ handedness, hand, profiles: [], targetRaySpace: {} } as never);
    });
    input.update(1 / 72);
    input.update(1 / 72);
    for (const h of hands) {
      const joints = (h.getHandSpace() as unknown as { joints: Record<string, THREE.Object3D> }).joints;
      const drawn = JOINTS.map((name) => joints[name]!.children.filter((o) => (o as THREE.Mesh).isMesh) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]);
      expect(drawn.every((m) => m.length === 1), "one small solid at each joint").toBe(true);
      expect(JOINTS.filter((_, k) => drawn[k]![0]!.material.color.equals(new THREE.Color(accent)))).toEqual(TIPS);
    }
  } finally {
    input.dispose();
  }
});
