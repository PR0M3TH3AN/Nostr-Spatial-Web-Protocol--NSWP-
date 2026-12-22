/** When the line and dot show (press-pointer.ts), and what they draw. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { pressOf } from "@nswp/core";
import { createPressPointer, lastHit, noteHit, pointsTo, PRESS_POINTER, type RayHit } from "../src/press-pointer.js";

const still = { menuOpen: false, speed: 0 };
const on = (hit: Parameters<typeof pressOf>[1], more: Partial<{ menuOpen: boolean; speed: number; quiet: boolean }> = {}) => pointsTo({ ...still, press: pressOf("trigger", { floor: true, ...hit }), ...more });

describe("what a hand is shown to point at", () => {
  it("is what its trigger would act on now, from where they stand", () => {
    expect(on({ panel: true })).toBe(true);
    expect(on({ person: true })).toBe(true);
    expect([1, 3, 3.2, 20].map((far) => on({ door: { door: 0, far } }))).toEqual([true, true, false, false]);
    expect([1, 1.9, 2.5].map((far) => on({ meant: { meaning: "use", far } }))).toEqual([true, true, false]);
    expect(on({ gate: { far: 1 } })).toBe(true);
    expect(on({})).toBe(false); // the floor
  });

  it("is nothing for a hand whose trigger is the held thing's, but a menu still", () => {
    expect(on({ item: { hand: true }, meant: { meaning: "use", far: 1 } })).toBe(false);
    expect(on({ item: { hand: false }, meant: { meaning: "use", far: 1 } })).toBe(true);
    expect(on({ item: { hand: true }, panel: true })).toBe(true);
  });

  it("is only the menu while one is open, while they move fast, and while the world asks for quiet", () => {
    for (const more of [{ menuOpen: true }, { speed: 2 }, { quiet: true }]) {
      expect(on({ door: { door: 0, far: 1 } }, more)).toBe(false);
      expect(on({ panel: true }, more)).toBe(true);
    }
  });
});

describe("how it is drawn", () => {
  const eye = new THREE.PerspectiveCamera();
  const hit = (z: number): RayHit => ({ point: new THREE.Vector3(0, 0, z), facing: new THREE.Vector3(0, 0, 1) });
  const from = new THREE.Vector3(0.2, -0.3, -0.2);
  const parts = () => {
    const scene = new THREE.Scene();
    const p = createPressPointer(scene);
    const mesh = (n: string) => scene.getObjectByName(n) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    return { scene, p, line: mesh("nswp-press-line"), dot: mesh("nswp-press-dot") };
  };
  const run = (p: ReturnType<typeof createPressPointer>, s: number, to: Parameters<typeof p.update>[2]) => {
    for (let t = 0; t < s; t += 1 / 72) p.update(1 / 72, eye, to);
  };

  it("comes and goes softly, and waits a moment at an edge", () => {
    const { p, dot } = parts();
    expect(p.group.visible).toBe(false);
    p.update(1 / 72, eye, { from, hit: hit(-2), down: false });
    expect(dot.material.opacity).toBeGreaterThan(0);
    expect(dot.material.opacity).toBeLessThan(0.3);
    run(p, 0.2, { from, hit: hit(-2), down: false });
    expect(dot.material.opacity).toBe(1);
    run(p, 0.05, null);
    expect(dot.material.opacity).toBe(1);
    run(p, 0.3, null);
    expect(p.group.visible).toBe(false);
  });

  it("is one size to the eye near and far, smaller while pressed, and its line never reaches the thing", () => {
    const { p, dot, line } = parts();
    const degrees = () => (2 * Math.atan(dot.scale.x / 2 / dot.position.distanceTo(eye.position)) * 180) / Math.PI;
    for (const z of [-0.6, -3]) {
      run(p, 0.3, { from, hit: hit(z), down: false });
      expect(degrees()).toBeCloseTo(PRESS_POINTER.dot, 1);
      expect(PRESS_POINTER.ends * line.scale.z).toBeLessThan(from.distanceTo(new THREE.Vector3(0, 0, z)));
    }
    run(p, 0.6, { from, hit: hit(-3), down: true });
    expect(degrees()).toBeCloseTo(PRESS_POINTER.dot * PRESS_POINTER.pressed, 1);
  });

  it("is the dot alone where a finger is at the thing", () => {
    const { p, dot, line } = parts();
    run(p, 0.6, { from: new THREE.Vector3(0, 0, -0.55), hit: hit(-0.6), down: false });
    expect(line.visible).toBe(false);
    expect(dot.material.opacity).toBe(1);
  });

  it("keeps where a ray met a thing, facing the side it came from", () => {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    board.rotation.y = Math.PI; // its back to the ray
    board.position.z = -1;
    board.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
    expect(lastHit(ray)).toBeNull();
    noteHit(ray, ray.intersectObject(board)[0]!);
    expect(lastHit(ray)!.point.z).toBeCloseTo(-1);
    expect(lastHit(ray)!.facing.z).toBeCloseTo(1);
  });
});
