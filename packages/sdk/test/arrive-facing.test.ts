// Arriving through a door in a headset facing the room (docs/backlog/arrive-facing-the-room.md): the head's yaw, carried
// from the world before, is taken out by turning the rig about the head, once, so the visitor looks the way the world
// meant and doesn't move.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { faceAsMeant, headYaw, standAsBefore, turnAbout, whereTheyStand } from "../src/turn.js";

const yawQ = (deg: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(deg));
/** Where a head at `local` in the rig looks, in the world, as a yaw in degrees. */
const lookingIn = (rig: THREE.Object3D, q: THREE.Quaternion) => {
  rig.updateMatrixWorld(true);
  const world = new THREE.Quaternion().setFromRotationMatrix(rig.matrixWorld).multiply(q);
  return Math.round(THREE.MathUtils.radToDeg(headYaw(world)) * 10) / 10;
};

describe("a head's yaw", () => {
  it("is 0 along -Z, positive to the left, and ignores looking up or down", () => {
    expect(headYaw(yawQ(0))).toBeCloseTo(0, 6);
    expect(THREE.MathUtils.radToDeg(headYaw(yawQ(90)))).toBeCloseTo(90, 6);
    expect(Math.abs(THREE.MathUtils.radToDeg(headYaw(yawQ(180))))).toBeCloseTo(180, 6);
    const down = yawQ(-45).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(-30)));
    expect(THREE.MathUtils.radToDeg(headYaw(down))).toBeCloseTo(-45, 6);
  });
});

describe("turning about a point", () => {
  it("keeps a point the rig carries (the head) where it is in the world", () => {
    const rig = new THREE.Object3D();
    rig.position.set(2, 0, -3);
    // The head at (0.5, -0.4) in the rig: (2.5, -3.4) in the world.
    turnAbout(rig, { x: 2.5, z: -3.4 }, 1.1);
    expect(rig.rotation.y).toBeCloseTo(1.1, 9);
    rig.updateMatrixWorld(true);
    const head = rig.localToWorld(new THREE.Vector3(0.5, 0, -0.4));
    expect(head.x).toBeCloseTo(2.5, 9);
    expect(head.z).toBeCloseTo(-3.4, 9);
  });
});

describe("arriving facing the room", () => {
  for (const [spawn, head] of [
    [0, 90],
    [0, 180],
    [135, -60],
    [-90, 179],
  ] as const) {
    it(`a world facing ${spawn}°, a head turned ${head}° in its space: it looks along ${spawn}°, and doesn't move`, () => {
      const rig = new THREE.Object3D();
      rig.position.set(4, 0, -7);
      rig.rotation.y = THREE.MathUtils.degToRad(spawn);
      const local = { position: { x: 0.3, y: 1.6, z: -0.2 }, orientation: yawQ(head) };
      rig.updateMatrixWorld(true);
      const before = rig.localToWorld(new THREE.Vector3(local.position.x, local.position.y, local.position.z));
      const turned = faceAsMeant(rig, local);
      expect(turned).toBeCloseTo(-head, 1);
      expect(lookingIn(rig, local.orientation)).toBeCloseTo(spawn, 1);
      const after = rig.localToWorld(new THREE.Vector3(local.position.x, local.position.y, local.position.z));
      expect(after.distanceTo(before)).toBeLessThan(1e-9);
    });
  }

  it("does nothing to a head already looking the world's way", () => {
    const rig = new THREE.Object3D();
    rig.rotation.y = 0.7;
    expect(faceAsMeant(rig, { position: { x: 0, y: 1.6, z: 0 }, orientation: yawQ(0) })).toBe(0);
    expect(rig.rotation.y).toBeCloseTo(0.7, 9);
  });
});

describe("staying put through a refresh in a headset", () => {
  /** A visitor in a headset: the head at `at` in the rig, turned `yaw` and looking a little down. */
  const headAt = (x: number, z: number, yaw: number) => ({ position: { x, y: 1.6, z }, orientation: yawQ(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.4)) });
  const page = (x: number, z: number, yaw: number) => {
    const rig = new THREE.Object3D(), camera = new THREE.PerspectiveCamera();
    rig.add(camera);
    rig.position.set(x, 1.5, z);
    rig.rotation.y = THREE.MathUtils.degToRad(yaw);
    /** The headset's pose, given to the camera as three.js does. */
    const pose = (h: ReturnType<typeof headAt>) => {
      camera.position.set(h.position.x, h.position.y, h.position.z);
      camera.quaternion.copy(h.orientation);
      rig.updateMatrixWorld(true);
    };
    const seen = () => {
      const at = camera.getWorldPosition(new THREE.Vector3());
      return { x: at.x, z: at.z, yaw: THREE.MathUtils.radToDeg(headYaw(camera.getWorldQuaternion(new THREE.Quaternion()))) };
    };
    return { rig, camera, pose, seen };
  };
  const same = (a: { x: number; z: number; yaw: number }, b: { x: number; z: number; yaw: number }) => {
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
    expect(Math.abs((((a.yaw - b.yaw + 180) % 360) + 360) % 360 - 180)).toBeLessThan(1e-4);
  };

  it("on a flat screen, the rig's place and direction are kept, as ever", () => {
    const w = page(3, -4, 70);
    expect(whereTheyStand(w.rig, w.camera, false)).toEqual({ x: 3, z: -4, yaw: expect.closeTo(70, 9) });
  });

  // The headset's middle is where it was; and it is another now, with the visitor turned some other way in it.
  for (const [name, now] of [["the same", headAt(0.9, -0.6, 130)], ["another", headAt(-0.4, 0.2, -75)]] as const) {
    it(`they stand and look as before, with ${name} middle of their room`, () => {
      const was = page(3, -4, 70);
      was.pose(headAt(0.9, -0.6, 130));
      const before = was.seen();
      const kept = whereTheyStand(was.rig, was.camera, true);
      same(kept, before);

      // The page loads again: flat first, looking the way they looked; then their session.
      const next = page(kept.x, kept.z, kept.yaw);
      same(next.seen(), before);
      next.pose(now);
      standAsBefore(next.rig, now);
      same(next.seen(), before);
      expect(next.rig.position.y).toBe(1.5);
    });
  }
});
