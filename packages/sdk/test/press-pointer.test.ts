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

  it("is a plain dot of its own size on an empty place and beside a menu, at any distance a menu stands", () => {
    const { p, dot } = parts();
    const degrees = () => (2 * Math.atan(dot.scale.x / 2 / dot.position.distanceTo(eye.position)) * 180) / Math.PI;
    for (const says of ["empty", "near"] as const)
      for (const z of [-0.35, -0.47, -1, -2]) {
        run(p, 0.3, { from, hit: hit(z), down: false, says });
        expect(degrees()).toBeCloseTo(PRESS_POINTER.quiet.dot, 1);
      }
  });

  it("lets a word under it be read on a button: only its middle is solid, and nothing round it is a ring", () => {
    const { p, dot } = parts();
    /** How light and how solid it is this far out from its middle, of its size. */
    const steps = () => {
      const [at, shade] = [dot.geometry.getAttribute("position"), dot.geometry.getAttribute("color")];
      const all = new Map<number, number>();
      for (let i = 0; i < at.count; i++) all.set(Math.round(Math.hypot(at.getX(i), at.getY(i)) * 1000) / 1000, shade.getX(i) * shade.getW(i));
      return [...all].sort((a, b) => a[0] - b[0]);
    };
    run(p, 0.3, { from, hit: hit(-1), down: false });
    const bright = steps();
    const solid = bright.filter(([, a]) => a > 0.5).at(-1)![0];
    expect(solid).toBeLessThan(0.2);
    // Beyond the middle's own dark edge it only fades outward.
    const veil = bright.filter(([out]) => out > PRESS_POINTER.middle * 0.7);
    expect(veil[0]![1]).toBeLessThan(0.35);
    veil.forEach(([, a], i) => i && expect(a).toBeLessThanOrEqual(veil[i - 1]![1]));
    expect(veil.at(-1)![1]).toBe(0);
    run(p, 0.3, { from, hit: hit(-1), down: false, says: "empty" });
    expect(steps().filter(([, a]) => a > 0.5).at(-1)![0]).toBeCloseTo(0.5);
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
