import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { baseFor, heldToReload, RELOAD_HOLD, RELOAD_HOLD_UPRIGHT, RELOAD_TIMES, type Shown } from "../src/held-reload.js";
import { HELD_HOLD_SHOULDER, HELD_HOLD_TOUCH, heldSize, placeInView } from "../src/held-view.js";

const size = heldSize([0.098, 0.275, 0.882]);
const screens = ([[1280, 800], [1920, 1080], [390, 844], [844, 390]] as const).map(([width, height]) => {
  const view = { fov: 70, aspect: width / height, width, height };
  const kit = height > width ? HELD_HOLD_TOUCH : HELD_HOLD_SHOULDER;
  const at = placeInView(view, kit, size);
  return { view, held: { base: [at.x, at.y - size.tall / 2, at.z] as [number, number, number], turn: [...kit.turn] as [number, number, number] } };
});
/** Where a point of the item falls on the view, as three.js itself draws it: shares across and down. */
const seen = (view: { fov: number; aspect: number }, at: { base: number[]; turn: number[] }, p: readonly number[]) => {
  const camera = new THREE.PerspectiveCamera(view.fov, view.aspect, 0.05, 100);
  const item = new THREE.Object3D();
  item.position.set(...(at.base as [number, number, number]));
  item.rotation.set(...(at.turn as [number, number, number]));
  item.updateMatrix();
  const v = new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(item.matrix).project(camera);
  return [(v.x + 1) / 2, (1 - v.y) / 2] as const;
};

describe("a rifle held up to be reloaded, on a screen", () => {
  it("is where it is held before the reload and again before it is over", () => {
    for (const { view, held } of screens) for (const t of [-1, 0, RELOAD_TIMES.back[1], 2.2, 9]) expect(heldToReload(view, held, t)).toEqual(held);
    expect(RELOAD_TIMES.back[1]).toBeLessThan(2.2);
  });

  it("shows the magazine's well while the magazine changes, and the handle while it is drawn, on every screen", () => {
    for (const { view, held } of screens) {
      for (const t of [0.36, 0.5, 1, 1.15]) {
        const [x, y] = seen(view, heldToReload(view, held, t), [0.005, 0.12, 0.08]);
        expect(x).toBeGreaterThan(0.25);
        expect(x).toBeLessThan(0.62);
        expect(y).toBeLessThan(0.82);
      }
      for (const t of [1.5, 1.6, 1.7]) {
        const [x, y] = seen(view, heldToReload(view, held, t), [0.003, 0.213, 0.24]);
        expect(x).toBeGreaterThan(0.3);
        expect(x).toBeLessThan(0.65);
        expect(y).toBeLessThan(0.86);
      }
    }
  });

  it("puts a point where it is said to, turned as three.js turns it", () => {
    for (const { view } of screens)
      for (const s of [RELOAD_HOLD.magazine, RELOAD_HOLD.handle, RELOAD_HOLD_UPRIGHT.magazine, RELOAD_HOLD_UPRIGHT.handle] as Shown[]) {
        const [x, y] = seen(view, { base: baseFor(view, s), turn: s.turn }, s.point);
        expect(x).toBeCloseTo(s.across, 6);
        expect(y).toBeCloseTo(s.down, 6);
      }
  });

  it("goes with no jerk: no step at any frame, at 60 and at 30 a second", () => {
    for (const { view, held } of screens)
      for (const rate of [60, 30]) {
        let was = held.base;
        let speed = 0;
        for (let i = 1; i <= 2.3 * rate; i++) {
          const { base } = heldToReload(view, held, i / rate);
          const now = Math.hypot(...base.map((v, k) => v - was[k]!)) * rate;
          expect(now).toBeLessThan(3.6);
          expect(Math.abs(now - speed) * rate).toBeLessThan(45);
          [was, speed] = [base, now];
        }
      }
  });

  it("is the same in a mirror for a left hand", () => {
    for (const { view, held } of screens) {
      const left = { base: [-held.base[0], held.base[1], held.base[2]] as [number, number, number], turn: [held.turn[0], -held.turn[1], -held.turn[2]] as [number, number, number] };
      for (const t of [0.2, 0.8, 1.35, 1.9]) {
        const a = heldToReload(view, held, t);
        const b = heldToReload(view, left, t, "left");
        [-a.base[0], a.base[1], a.base[2]].forEach((v, i) => expect(b.base[i]).toBeCloseTo(v, 9));
        [a.turn[0], -a.turn[1], -a.turn[2]].forEach((v, i) => expect(b.turn[i]).toBeCloseTo(v, 9));
      }
    }
  });
});
