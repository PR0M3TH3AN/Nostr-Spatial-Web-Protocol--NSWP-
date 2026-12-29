// The livelier way of moving at a desk, over the Forge's own ground and blocks (forge.ts `ground`, `canStand`, `follow`).
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { BRISK, createBriskBody, createBriskWalk, moveInParts } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { defaultMotion } from "../src/motion.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { course, COURSE_GROUND } from "./desk-course.js";

class Workers {
  onmessage!: (event: { data: unknown }) => void;
  terminate() {}
  postMessage({ job, keys }: MeshJob) {
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
afterEach(() => { vi.unstubAllGlobals(); });

/** Somebody on foot in the yard, and the frame the kit's world page runs for them. */
async function walker(x: number, z = 6, on = true, recipe = course()) {
  vi.stubGlobal("Worker", Workers);
  const pen: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => pen), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  const head = new THREE.Vector3(x, 1.6, z);
  const body = createBriskBody({ eye: 1.6, ground: () => f.ground });
  const kit = { scene: new THREE.Scene(), head, editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {},
    briskBody: () => (on ? body : null), plantBody() { body.plant(); head.y = 1.6 + body.raised; } };
  const f = new Forge(kit as never, recipe);
  await f.build();
  f.view.active = false;
  f.exploring = true;
  f.follow(head, 0.01);
  const pace = createBriskWalk();
  let jolt = 0;
  /** Seconds of walking at a speed over x and z. */
  const go = (seconds: number, o: { x?: number; z?: number; crouch?: boolean | ((t: number) => boolean); dt?: number } = {}) => {
    const dt = o.dt ?? 1 / 60;
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      const eye = head.y + f.groundOffset;
      body.step(dt, typeof o.crouch === "function" ? o.crouch(t) : !!o.crouch);
      head.y = 1.6 + body.raised;
      f.follow(head, dt);
      jolt = Math.max(jolt, Math.abs(head.y + f.groundOffset - eye) / dt);
      const [dx, dz] = pace.step(dt, o.x ?? 0, o.z ?? 0, body.airborne);
      moveInParts({ where: () => [head.x, head.z], canStand: (x, z) => f.canStand(x, z), move: (x, z) => { head.x += x; head.z += z; } }, dx, dz);
    }
    return { x: head.x, z: head.z, up: Math.round((f.feet - COURSE_GROUND) * 1000) / 1000, eye: head.y + f.groundOffset - COURSE_GROUND };
  };
  return { f, kit, body, head, go, get jolt() { return jolt; } };
}

it.each([1 / 30, 1 / 60, 1 / 144, 0.1])("climbs a 0.7 m crate by a jump and a 1.3 m one with a crouch, never 1.6 m, with frames of %f s", async (dt) => {
  for (const [x, crouch, up] of [[-6, false, 0.7], [-10, false, 0], [-10, true, 1.3], [-14, true, 0]] as const) {
    const w = await walker(x, 2.2);
    w.body.jump();
    const top = w.go(0.95, { z: -BRISK.walk, crouch: (t) => crouch && t < 0.8, dt });
    expect(top.up, `${x} ${crouch}`).toBeCloseTo(up, 2);
    expect(w.body.airborne).toBe(false);
    // The view never leaps: no faster than they move themselves.
    expect(w.jolt).toBeLessThan(8);
    // Off the far edge they fall, and stand on the ground again.
    if (up) {
      const down = w.go(1.6, { z: -BRISK.walk, dt });
      expect(down.z).toBeLessThan(-1.7);
      expect(down.up).toBeCloseTo(0, 2);
      expect(w.jolt).toBeLessThan(8);
    }
  }
});

it("goes under 1 m only crouched, stays low in there, and gets up behind it", async () => {
  const w = await walker(6);
  expect(w.go(2, { z: -3.6 }).z).toBeGreaterThan(2);
  w.go(0.5, { crouch: true });
  const under = w.go(1.8, { z: -1.2, crouch: true });
  expect(under.z).toBeLessThan(1.6);
  const kept = w.go(1);
  expect(w.body.down).toBe(true);
  expect(kept.eye).toBeCloseTo(0.75, 2);
  w.body.jump();
  w.go(0.5);
  expect(w.go(0.5).eye).toBeCloseTo(0.75, 2);
  w.go(4, { z: -1.2 });
  expect(w.go(0.3)).toMatchObject({ up: 0 });
  expect(w.head.y).toBeCloseTo(1.6, 3);
});

it("stands on top of a thin wall, and sprints through none, at ten pictures a second", async () => {
  const w = await walker(12, 1.4);
  w.body.jump();
  w.go(0.25, { z: -3.6 });
  while (w.head.z > 0.05) w.go(1 / 60, { z: -3.6 });
  expect(w.go(0.8).up).toBeCloseTo(0.65, 1);
  expect(w.go(0.5).up).toBeCloseTo(0.65, 1);
  const s = await walker(18);
  expect(s.go(3, { z: -6.5, dt: 0.1 }).z).toBeGreaterThan(0.25);
});

it("counts from the feet, and lets go of a jump where the world takes them somewhere else", async () => {
  const w = await walker(0);
  w.body.jump();
  const air = w.go(0.25);
  expect(air.up).toBeGreaterThan(0.6);
  expect(w.f.standing).toMatchObject({ y: expect.closeTo(COURSE_GROUND + air.up, 3) });
  // As the map from above, a door or another world does, before it moves them: the view stays where it was.
  w.kit.plantBody();
  expect([w.body.airborne, w.body.feet]).toEqual([false, 0]);
  expect(w.f.groundOffset - COURSE_GROUND).toBeCloseTo(air.up, 3);
  expect(w.head.y + w.f.groundOffset - COURSE_GROUND).toBeCloseTo(air.eye, 6);
});

it("sprints over hills on the ground, up and down, the view close to it", async () => {
  const w = await walker(-20, 0, true, normalize({ ...newRecipe(9), terrain: { heightMm: 6000 }, edits: [] }));
  let air = 0, off = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < 400; i++) {
    w.go(1 / 60, { x: 6.5 });
    const g = w.f.groundBelow(w.f.recipe(), w.head.x, w.head.z, w.f.feet + 1.5)!;
    if (w.body.airborne) air++;
    off = Math.max(off, Math.abs(g - w.f.feet));
    low = Math.min(low, g); high = Math.max(high, g);
  }
  expect(high - low).toBeGreaterThan(1);
  expect(w.head.x).toBeGreaterThan(10);
  expect(air).toBe(0);
  expect(off).toBeLessThan(0.4);
});

it("is not on from above, nor in a game with its maker's own gravity, and the usual way is as it was without it", async () => {
  const w = await walker(-6, 2.2, false);
  expect(w.f.brisk).toBe(true);
  expect(w.f.canStand(-6, 1.6)).toBe(false);
  w.f.view.active = true;
  expect(w.f.brisk).toBe(false);
  w.f.view.active = false;
  await w.f.change({ ...w.f.blockout.state, motion: { ...defaultMotion, gravity: 16 } });
  expect(w.f.brisk).toBe(false);
});
