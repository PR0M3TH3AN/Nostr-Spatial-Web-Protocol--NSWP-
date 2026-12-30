// The livelier way of moving at a desk, over the Forge's own ground and blocks (forge.ts `ground`, `canStand`, `follow`).
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { BRISK, createBriskBody, createBriskWalk, moveInParts } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { defaultMotion } from "../src/motion.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { bunker } from "../src/bunker.js";
import { checked } from "../src/library.js";
import { woodland } from "../woodland.mjs";
import { at, course, COURSE_GROUND, pool, swimYard, yard, zone } from "./desk-course.js";

class Workers {
  onmessage!: (event: { data: unknown }) => void;
  terminate() {}
  postMessage({ job, keys }: MeshJob) {
    if (!keys) return;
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
  const head = new THREE.Vector3(x, 1.6, z), now = { on };
  const body = createBriskBody({ eye: 1.6, ground: () => f.ground });
  const kit = { scene: new THREE.Scene(), head, editView: (change: () => void, to?: [number, number]) => { change(); if (to && f.canStand(...to)) { head.x = to[0]; head.z = to[1]; } }, sign: () => new THREE.Sprite(), controls: { say() {}, add() {}, means: () => ({ on() {}, done() {}, is: () => false }) }, sound() {}, note() {},
    briskBody: () => (now.on ? body : null), plantBody() { body.plant(); head.y = 1.6 + body.raised; } };
  const f = new Forge(kit as never, recipe);
  await f.build();
  f.view.active = false;
  f.exploring = true;
  f.follow(head, 0.01);
  const keys = f as unknown as { rising: boolean; diving: boolean };
  const pace = createBriskWalk();
  let jolt = 0;
  /** Seconds of walking at a speed over x and z. `space` and `dive`: Space held, or crouch pressed in the water. */
  const go = (seconds: number, o: { x?: number; z?: number; crouch?: boolean | ((t: number) => boolean); space?: boolean; dive?: boolean; dt?: number } = {}) => {
    const dt = o.dt ?? 1 / 60;
    for (let t = 0; t < seconds - 1e-9; t += dt) {
      const eye = head.y + f.groundOffset;
      keys.rising = !!o.space;
      keys.diving = !!o.dive;
      if (now.on) {
        const crouch = typeof o.crouch === "function" ? o.crouch(t) : !!o.crouch;
        body.step(dt, crouch && !f.swimsNow, f.swimsNow);
        head.y = 1.6 + body.raised;
      }
      f.follow(head, dt);
      jolt = Math.max(jolt, Math.abs(head.y + f.groundOffset - eye) / dt);
      const [dx, dz] = pace.step(dt, o.x ?? 0, o.z ?? 0, body.airborne, f.swimsNow);
      moveInParts({ where: () => [head.x, head.z], canStand: (x, z) => f.canStand(x, z), move: (x, z) => { head.x += x; head.z += z; } }, dx, dz);
    }
    return { x: head.x, z: head.z, up: Math.round((f.feet - COURSE_GROUND) * 1000) / 1000, eye: head.y + f.groundOffset - COURSE_GROUND };
  };
  /** Set down somewhere, `up` over the ground. */
  const put = (x: number, z: number, up = 0) => {
    kit.plantBody();
    head.x = x; head.z = z;
    f.groundOffset = COURSE_GROUND + up;
    Object.assign(f, { lastFoot: null, walkingTarget: null, settle: null });
    (f as unknown as { stood: THREE.Vector2 }).stood.set(NaN, NaN);
    f.follow(head, 0);
  };
  /** Whether their body, as tall as it is, is in nothing. */
  const free = () => f.volumes.clear(head.x, f.feet, head.z, body.tall) && f.blockout.bodyClear(head.x, f.feet, head.z, body.tall, head);
  /** The furthest they get in any of eight directions, by a jump, crouched or not. */
  const wayOut = () => {
    const [x, z, up] = [head.x, head.z, f.groundOffset - COURSE_GROUND];
    let far = 0;
    for (const crouch of [false, true]) for (let i = 0; i < 8; i++) {
      go(0.45, { crouch });
      body.jump();
      go(0.7, { x: 3.6 * Math.cos((i * Math.PI) / 4), z: 3.6 * Math.sin((i * Math.PI) / 4), crouch });
      far = Math.max(far, Math.hypot(head.x - x, head.z - z));
      go(1.2);
      put(x, z, up);
    }
    return far;
  };
  return { f, kit, body, head, go, now, put, free, wayOut, get jolt() { return jolt; } };
}

/** Up on the thin wall of the course, which is no floor. */
async function onWall() {
  const w = await walker(12, 1.4);
  w.body.jump();
  w.go(0.25, { z: -3.6 });
  for (let i = 0; i < 120 && w.head.z > 0.05; i++) w.go(1 / 60, { z: -3.6 });
  expect(w.head.z).toBeLessThanOrEqual(0.05);
  expect(w.go(0.8).up).toBeCloseTo(0.65, 1);
  return w;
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
  const w = await onWall();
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

it.each(["boundary", "door", "portal", "bitportal"] as const)("is stopped by a %s, stands on its top, and never gets into it from above", async (kind) => {
  for (const dt of [1 / 60, 0.1]) {
    const w = await walker(0, 2.2, true, yard([], [zone(kind, 0, 0, 4, 2, 0, 1)]));
    expect(w.go(1, { z: -3.6, dt }).z).toBeGreaterThan(1.2);
    w.body.jump();
    w.go(0.6, { z: -3.6, crouch: true, dt });
    expect(w.go(0.6, { dt }).up).toBeCloseTo(1, 2);
    expect(w.free()).toBe(true);
    expect(w.wayOut()).toBeGreaterThan(1);
    // Off a balcony beside a taller one.
    const b = await walker(0, 3.5, true, yard([at("floor", 0, 4, 4, 4, 2.8, 3)], [zone(kind, 0, 0, 8, 3, 0, 2.5)]));
    b.put(0, 3.5, 3);
    expect(b.go(0.3, { dt }).up).toBeCloseTo(3, 2);
    b.go(1.5, { z: -1.2, dt });
    b.go(1, { dt });
    expect(b.free()).toBe(true);
    expect(b.wayOut()).toBeGreaterThan(1);
  }
});

it("never ends inside a bench or desk of the bunker", async () => {
  const recipe = bunker(), solids = recipe.studio!.zones!.filter((q) => q.kind === "boundary");
  expect(solids.length).toBeGreaterThan(0);
  const w = await walker(0, 6, true, recipe);
  let tried = 0;
  for (const q of solids) for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    w.put(q.x / 1000 + sx * 1.6, q.z / 1000 + sz * 1.6, q.y / 1000 + 0.02 - COURSE_GROUND);
    w.go(0.3);
    if (!w.f.canStand(w.head.x, w.head.z)) continue;
    tried++;
    w.go(0.3, { x: -sx * 3.6, z: -sz * 3.6 });
    w.body.jump();
    w.go(0.45, { x: -sx * 3.6, z: -sz * 3.6, crouch: true });
    w.go(0.8);
    expect(w.free(), `${q.x} ${q.z} from ${sx} ${sz}`).toBe(true);
  }
  expect(tried).toBeGreaterThan(2);
}, 30_000);

it("is never trapped, among walls, floors and solid volumes thrown down anywhere", async () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 8; k++) {
    const blocks = Array.from({ length: 30 }, () => {
      const wall = rnd() < 0.5, along = rnd() < 0.5, long = 0.3 + rnd() * 3, bottom = rnd() < 0.35 ? 0.4 + rnd() * 1.6 : 0;
      return at(wall ? "wall" : "floor", Math.round(rnd() * 160 - 80) / 10, Math.round(rnd() * 160 - 80) / 10, wall && along ? 0.1 : long, wall && !along ? 0.1 : long, bottom, bottom + 0.1 + rnd() * 1.6);
    });
    const zones = Array.from({ length: 5 }, (_, i) => ({ ...zone("boundary", Math.round(rnd() * 14 - 7), Math.round(rnd() * 14 - 7), 1 + Math.round(rnd() * 2), 1, 0, 0.5 + Math.round(rnd() * 3) / 2), id: `12345678901${i}` }));
    const w = await walker(0, 12, true, yard(blocks, zones)), dt = [1 / 30, 1 / 60, 1 / 144, 0.1][k % 4]!;
    for (let s = 0; s < 30; s++) {
      const way = rnd() * 6.283, speed = [1.2, 3.6, 6.5][Math.floor(rnd() * 3)]!, crouch = rnd() < 0.5, from = rnd() * 0.3;
      if (rnd() < 0.6) w.body.jump();
      w.go(0.5, { x: speed * Math.cos(way), z: speed * Math.sin(way), dt, crouch: (t) => crouch && t > from });
      if (Math.abs(w.head.x) > 9 || w.head.z > 13 || w.head.z < -9) w.put(0, 12);
      expect(w.f.feet).toBeGreaterThan(COURSE_GROUND - 0.01);
      expect(w.f.volumes.clear(w.head.x, w.f.feet, w.head.z, w.body.tall), `yard ${k}, step ${s}`).toBe(true);
    }
    w.go(1.5);
    expect(w.wayOut(), `yard ${k}`).toBeGreaterThan(0.3);
  }
}, 60_000);

it("stays up on a wall while something is changed elsewhere, and comes down when the wall itself goes", async () => {
  const w = await onWall(), s = w.f.blockout.state;
  await w.f.change({ ...s, blocks: [...s.blocks, at("floor", -20, -10, 2, 2, 0, 0.3)] });
  expect(w.go(2).up).toBeCloseTo(0.65, 1);
  expect(w.free()).toBe(true);
  expect(w.wayOut()).toBeGreaterThan(1);
  await w.f.change({ ...s, blocks: s.blocks.filter((b) => b.type !== "wall") });
  expect(w.go(1.5).up).toBeCloseTo(0, 2);
});

it("is set down beside the wall when the livelier way ends up there, with every way open", async () => {
  const w = await onWall(), from = w.head.clone();
  w.now.on = false;
  w.head.y = 1.6;
  expect(w.go(2).up).toBeCloseTo(0, 2);
  expect(w.f.blockout.bodyClear(w.head.x, w.f.groundOffset, w.head.z, 1.6)).toBe(true);
  expect(w.head.distanceTo(from)).toBeLessThan(1);
  const z = w.head.z, off = Math.sign(z);
  expect(Math.abs(w.go(1, { z: off * 2.4 }).z)).toBeGreaterThan(Math.abs(z) + 1);
});

it("falls when a gate they stand on opens, though they stand still", async () => {
  const w = await walker(0, 0);
  let shut = true;
  vi.spyOn(w.f.fx, "clear").mockImplementation((x, y, z, h) => !(shut && Math.abs(x) < 1 && Math.abs(z) < 1 && y < COURSE_GROUND + 1.2 && y + h > COURSE_GROUND));
  w.put(0, 0, 1.2);
  w.go(0.3, { x: 0.3 });
  expect(w.go(1).up).toBeCloseTo(1.2, 2);
  shut = false;
  expect(w.go(1).up).toBeCloseTo(0, 2);
});

it("leaves a jump alone when something is changed in the middle of it", async () => {
  // Off a crate, over lower ground.
  const w = await walker(-6, 0);
  w.put(-6, -1.2, 0.7);
  w.go(0.1);
  w.body.jump();
  expect(w.go(0.35, { z: -3.6 }).z).toBeLessThan(-1.9);
  const settles = w.f.settles, s = w.f.blockout.state;
  await w.f.change({ ...s, blocks: [...s.blocks, at("floor", -20, -10, 2, 2, 0, 0.3)] });
  expect(w.f.settles).toBe(settles);
  expect((w.f as unknown as { settle: unknown }).settle).toBeNull();
  expect(w.body.airborne).toBe(true);
  expect(w.go(1).up).toBeCloseTo(0, 2);
});

it("comes back from the map crouched where there is no room to stand", async () => {
  const w = await walker(6, 2.6);
  w.go(0.5, { crouch: true });
  expect(w.go(1.9, { z: -1.2, crouch: true }).z).toBeLessThan(1.6);
  // The map gives them back the place they left, though the page had them stand up as it faded.
  w.f.camera = new THREE.PerspectiveCamera();
  w.f.toggleView(true);
  w.f.lastHead!.y = 1.6;
  expect((w.f as unknown as { arriveBy(h: THREE.Vector3, explore: boolean): object }).arriveBy(w.f.lastHead!, false)).toMatchObject({ x: w.f.lastHead!.x, y: COURSE_GROUND, z: w.f.lastHead!.z, moved: false });
  w.f.toggleView(false);
  expect(w.f.view.active).toBe(false);
  w.now.on = false;
  w.body.plant();
  w.now.on = true;
  expect(w.go(1 / 60).eye).toBeCloseTo(0.75, 2);
  expect(w.go(1).eye).toBeCloseTo(0.75, 2);
  w.go(4, { z: -1.2 });
  expect(w.go(0.5).eye).toBeCloseTo(1.6, 2);
});

it("lets go of a jump as the map opens, as a world is entered, and as one is loaded", async () => {
  const w = await walker(0);
  w.f.camera = new THREE.PerspectiveCamera();
  w.body.jump();
  w.go(0.25);
  w.f.toggleView(true);
  expect(w.f.view.active).toBe(true);
  expect([w.body.airborne, w.body.feet]).toEqual([false, 0]);
  const v = await walker(0);
  v.body.jump();
  v.go(0.25);
  (v.f as unknown as { land(s: unknown, c: unknown): void }).land({ x: 0, z: 0, yaw: 0 }, { spots: [{ x: 0, y: COURSE_GROUND * 1000, z: 0 }] });
  expect([v.body.airborne, v.body.feet, v.f.groundOffset]).toEqual([false, 0, COURSE_GROUND]);
  v.body.jump();
  v.go(0.25);
  const r = v.f.recipe();
  await (v.f as unknown as { replace(...a: unknown[]): Promise<boolean> }).replace(r, r.edits, [], "load", false);
  expect([v.body.airborne, v.body.feet]).toEqual([false, 0]);
});

it("sets off what their feet reach in a jump", async () => {
  const w = await walker(0, 0, true, yard([], [zone("trigger", 0, 0, 2, 2, 1.9, 0.5)]));
  vi.spyOn(w.f, "playing", "get").mockReturnValue(true);
  const step = vi.spyOn(w.f.volumes, "step");
  w.go(0.1);
  expect(step.mock.lastCall![1]).toBeCloseTo(COURSE_GROUND, 3);
  w.body.jump();
  w.go(0.3);
  expect(step.mock.lastCall![1]).toBeGreaterThan(COURSE_GROUND + 0.6);
});

it("jumps at an overhanging cliff without ever being put on top of it", async () => {
  const recipe = checked(woodland() as never);
  for (const dt of [1 / 60, 1 / 30]) {
    const w = await walker(1, -12, true, recipe);
    w.put(1, -12, w.f.groundBelow(w.f.recipe(), 1, -12, 23)! - COURSE_GROUND);
    let high = w.f.feet;
    for (let i = 0; i < 4; i++) {
      w.body.jump();
      for (let t = 0; t < 0.95; t += dt) {
        w.go(dt, { z: -6.5, crouch: t > 0.06 && t < 0.62, dt });
        high = Math.max(high, w.f.feet);
      }
    }
    expect(w.f.respawns).toBe(0);
    expect(high).toBeLessThan(10);
  }
  // In rock all the same, by whatever way: back to where they last stood, not up 17 m. Ground raised over that place too lifts them.
  const w = await walker(1, -12, true, recipe), ground = w.f.groundBelow(w.f.recipe(), 1, -12, 23)!;
  w.put(1, -12, ground - COURSE_GROUND);
  w.go(0.1);
  w.head.z = -17;
  w.f.follow(w.head, 1 / 60);
  expect([w.head.x, w.head.z, w.f.groundOffset, w.f.respawns]).toEqual([1, -12, ground, 0]);
  (w.f as unknown as { lastFree: THREE.Vector3 }).lastFree.set(1, ground, -17);
  w.head.z = -17;
  w.f.follow(w.head, 1 / 60);
  expect(w.f.respawns).toBe(1);
}, 60_000);

it("goes away from a bulge it crouched down beside", async () => {
  const w = await walker(0, 4, true, checked(woodland() as never));
  w.put(-7.8, -13.66);
  w.go(0.6, { crouch: true });
  expect(w.f.eyeClear(w.f.recipe(), w.head.x, w.f.feet + 0.75, w.head.z)).toBe(false);
  expect(w.f.respawns).toBe(0);
  expect(w.go(1, { x: -1.2, crouch: true }).x).toBeLessThan(-8.4);
}, 30_000);

it("gets out again from under the cliff, wherever the leaps took them", async () => {
  const w = await walker(0, 4, true, checked(woodland() as never));
  for (const x of [0, -7, 5]) {
    w.put(x, x ? -11 : 4, x ? w.f.groundBelow(w.f.recipe(), x, -11, 23)! - COURSE_GROUND : 0);
    for (let i = 0; i < 6; i++) {
      w.body.jump();
      w.go(0.95, { z: -6.5, crouch: (t) => t > 0.06 && t < 0.62 });
    }
    w.go(1);
    const from = w.head.clone();
    let far = 0;
    for (let i = 0; i < 8 && far < 1; i++) {
      w.go(1.2, { x: 1.2 * Math.cos((i * Math.PI) / 4), z: 1.2 * Math.sin((i * Math.PI) / 4), crouch: true });
      far = Math.max(far, Math.hypot(w.head.x - from.x, w.head.z - from.z));
    }
    expect(far, `from ${from.x} ${from.z}`).toBeGreaterThan(0.5);
    expect(w.f.respawns).toBe(0);
  }
}, 60_000);

/** Feet and eye over the water of the pond, which stands level with the ground. */
const wet = (w: Awaited<ReturnType<typeof walker>>) => ({ feet: w.f.feet - COURSE_GROUND, eye: w.head.y + w.f.groundOffset - COURSE_GROUND, swims: w.f.swimsNow });

it("jumps into deep water from 3 m, dives, comes up, walks out, and crouch-jumps onto the bank", async () => {
  for (const [dt, crouch] of [[1 / 60, false], [1 / 60, true], [1 / 20, false]] as const) {
    const w = await walker(0, -5.2, true, swimYard());
    w.put(0, -5.2, 3);
    w.body.jump();
    let began = NaN, before = 0, fastest = 0, eye = wet(w).eye, low = 0, sank = 0, frames = 0;
    for (let t = 0; t < 3; t += dt) {
      if (!w.f.swimsNow) before = wet(w).feet;
      w.go(dt, { z: t < 0.7 ? 3.6 : 0, crouch, dt });
      const now = wet(w);
      if (now.swims && Number.isNaN(began)) began = now.feet;
      // From there on they swim, and never land or stand on the bed.
      if (!Number.isNaN(began)) expect([now.swims, w.body.airborne]).toEqual([true, false]);
      fastest = Math.max(fastest, Math.abs(now.eye - eye) / dt);
      if (now.swims && frames++ < 6) sank += eye - now.eye;
      eye = now.eye;
      low = Math.min(low, now.feet);
    }
    // Water takes them by their feet, 1.3 m down, not where they jumped from; with the speed they have.
    expect(before).toBeGreaterThan(-1.35);
    expect(began).toBeLessThan(-1.3);
    expect(began).toBeGreaterThan(-1.3 - 13 * dt);
    expect(fastest).toBeLessThan(13.5);
    expect(low).toBeLessThan(-2);
    // Getting out of the crouch, their legs go down: the view goes on into the water at the speed it had.
    if (crouch) expect(sank).toBeGreaterThan(0.8);
    // Up again by the water alone, standing tall in it whatever is held.
    w.go(1.5, { crouch, dt });
    expect(wet(w).feet).toBeCloseTo(-1.2, 1);
    expect(w.body.tall).toBeCloseTo(1.6, 3);
    w.go(2, { dive: true, dt });
    expect(wet(w).feet).toBeCloseTo(-3, 1);
    w.go(2.5, { space: true, dt });
    w.go(2, { dt });
    expect(wet(w).eye).toBeCloseTo(0.4, 1);
    // Round the deck in the middle, and out over the shore.
    w.go(1, { x: 1.6, dt });
    for (let i = 0; i < 20 && w.head.z < 7.6; i++) w.go(0.3, { z: 2.4, dt });
    expect(wet(w)).toMatchObject({ swims: false });
    expect(w.go(1, { dt }).up).toBeCloseTo(0, 2);
    w.put(0, 8, 0);
    w.body.jump();
    expect(w.go(1.2, { z: 3.6, crouch: (t) => t < 0.8, dt }).up).toBeCloseTo(1.3, 2);
    expect(w.f.respawns).toBe(0);
  }
}, 60_000);

it("is brisk again from where the water is 1.15 m deep, and not before", async () => {
  const w = await walker(4, 5, true, pool(3));
  w.put(4, 5, -1.2);
  w.go(0.5);
  let last = 0;
  for (let i = 0; i < 400 && w.f.swimsNow; i++) {
    last = wet(w).feet;
    w.go(1 / 60, { z: 1.2 });
  }
  expect(w.f.swimsNow).toBe(false);
  const floor = w.f.groundBelow(w.f.recipe(), w.head.x, w.head.z, w.f.feet + 0.6)! - COURSE_GROUND;
  expect(floor).toBeGreaterThan(-1.15);
  expect(floor).toBeLessThan(-0.7);
  expect(last).toBeLessThan(-0.5);
  w.go(0.3);
  w.body.jump();
  w.go(0.1);
  expect(w.body.airborne).toBe(true);
});

it("keeps settling, edges and the rest away from a swimmer", async () => {
  const w = await walker(0, 4, true, pool(3));
  w.put(0, 4, -3);
  w.go(4);
  expect(wet(w)).toMatchObject({ swims: true });
  const inner = w.f as unknown as { settleOnto(r: unknown): void; settle: unknown; settles: number }, at = w.f.groundOffset, settles = inner.settles;
  inner.settleOnto(w.f.recipe());
  expect([inner.settle, inner.settles, w.f.groundOffset]).toEqual([null, settles, at]);
  // Nothing under them for 1.8 m, and they don't fall.
  for (let i = 0; i < 60; i++) {
    w.go(1 / 60, { z: i < 30 ? -2.4 : 0 });
    expect(w.body.airborne).toBe(false);
  }
  expect(wet(w).feet).toBeCloseTo(-1.2, 1);
});

it("keeps the eyes of somebody who wades 10 cm over the water, however low they crouch", async () => {
  const w = await walker(0, 4, true, pool(1));
  w.put(0, 4, -1);
  expect(wet(w)).toMatchObject({ swims: false });
  w.go(1, { crouch: true });
  expect(wet(w).eye).toBeCloseTo(0.1, 2);
  expect(w.f.swimsNow).toBe(false);
  // A slow walk out, crouched all the way: lower as the water lets them.
  let eye = wet(w).eye, low = eye;
  for (let i = 0; i < 300; i++) {
    w.go(1 / 60, { z: 1.2, crouch: true });
    const now = wet(w).eye;
    expect(Math.abs(now - eye)).toBeLessThan(0.12);
    low = Math.min(low, now);
    eye = now;
  }
  expect(low).toBeGreaterThan(0.05);
  expect(w.body.tall).toBeCloseTo(0.75, 2);
  // Up to their chin there is no crouching at all.
  const v = await walker(0, 4, true, pool(1.25));
  v.put(0, 4, -1.25);
  v.go(1, { crouch: true });
  expect(wet(v)).toMatchObject({ swims: false });
  expect(wet(v).eye).toBeCloseTo(0.1, 2);
  // In a cellar as far under the water's level it is dry, and one crouches as anywhere.
  const c = await walker(0, 0, true, pool(3, [at("floor", 0, 0, 5, 5, -0.4, -0.2)]));
  c.put(0, 0, -3);
  c.go(1, { crouch: true });
  expect(wet(c)).toMatchObject({ swims: false });
  expect(c.body.tall).toBeCloseTo(0.75, 2);
}, 30_000);

it("climbs out with Space onto what a crouch-jump would reach, and is never lifted through a deck", async () => {
  const w = await walker(-4, 3, true, swimYard());
  const swimAt = (x: number, z: number) => { w.put(x, z, -1.2); w.go(1); expect(w.f.swimsNow).toBe(true); };
  swimAt(-4, 3.5);
  w.go(2, { z: -2.4 });
  expect(wet(w)).toMatchObject({ swims: true });
  expect(w.head.z).toBeGreaterThan(1.4);
  // Space may be let go again as soon as they are on the way up.
  const edge = w.head.z;
  for (let i = 0; i < 120 && w.head.z > edge - 0.01; i++) w.go(1 / 60, { z: -2.4, space: true });
  expect(wet(w).feet).toBeLessThan(0.2);
  w.go(1.5, { z: -1 });
  expect(wet(w)).toMatchObject({ swims: false });
  expect(wet(w).feet).toBeCloseTo(1, 2);
  // 1.6 m is too high.
  swimAt(4, 3.5);
  w.go(2.5, { z: -2.4, space: true });
  expect(wet(w)).toMatchObject({ swims: true });
  expect(w.head.z).toBeGreaterThan(1.4);
  // Under a deck 1 m over the water, with their head in the air below it: Space does nothing there but rise.
  swimAt(0, 1);
  for (let i = 0; i < 60; i++) {
    w.go(1 / 60, { z: 0.6, space: true });
    expect(wet(w).feet).toBeLessThan(0);
  }
  expect(w.f.respawns).toBe(0);
});

it("swims wherever the map or a jump of the page puts them into deep water, and walks on the bed while building", async () => {
  const w = await walker(0, 9, true, pool(3));
  w.f.camera = new THREE.PerspectiveCamera();
  w.f.toggleView(true);
  w.head.set(0, 1.6, 3);
  w.f.toggleView(false);
  w.f.exploring = true;
  w.head.set(0, 1.6, 3);
  w.go(1);
  expect(wet(w)).toMatchObject({ swims: true });
  w.go(4);
  expect(wet(w).eye).toBeCloseTo(0.4, 1);
  w.put(0, 9);
  w.go(0.2);
  expect(wet(w)).toMatchObject({ swims: false });
  w.put(0, 0, -3);
  w.go(4);
  expect(wet(w).eye).toBeCloseTo(0.4, 1);
  w.f.exploring = false;
  w.go(1.5);
  expect(wet(w)).toMatchObject({ swims: false });
  expect(w.go(0.5, { z: -2.4 }).up).toBeCloseTo(-3, 2);
  // Their eyes are under water either way: they crouch there as anywhere.
  w.go(1, { crouch: true });
  expect(w.body.tall).toBeCloseTo(0.75, 2);
  expect(w.body.airborne).toBe(false);
});

it.each([1 / 60, 0.1])("falls the whole height of a tall map while building, onto its floor or a lake's bed, and rests there, with frames of %f s", async (dt) => {
  const boundsMm = [-32000, -128000, -32000, 32000, 384000, 32000] as const, deep = { ...pool(3) };
  // Onto plain ground, onto the very floor of the map where everything is dug away, and through the water of the pond.
  const holed = { ...newRecipe(4), terrain: { heightMm: 0 }, edits: [{ id: 1, op: "dig", radiusMm: 16000, pointsMm: [[0, 4000, 0], [0, -126000, 0]] }] };
  for (const [recipe, x, z, floor] of [[deep, 9, 9, 0], [holed, 0, 0, null], [deep, 0, 0, -3]] as const) {
    const w = await walker(9, 9, true, normalize({ ...recipe, boundsMm } as never));
    w.f.exploring = false;
    expect(w.f.playing).toBe(false);
    w.put(x, z, 376);
    let low = Infinity, landed = 0, was = false;
    for (let t = 0; t < 20; t += dt) {
      w.go(dt, { dt });
      low = Math.min(low, w.f.feet);
      if (was && !w.body.airborne) landed++;
      was = w.body.airborne;
    }
    const rests = w.f.feet;
    // Down once, never under the floor there is, and then they stand: nothing takes them up or lets them go again.
    expect([landed, w.body.airborne, w.f.respawns]).toEqual([1, false, 0]);
    expect(low).toBeGreaterThanOrEqual(-128);
    expect(low).toBeCloseTo(rests, 2);
    if (floor === null) expect(rests).toBeLessThan(-100);
    else expect(rests - COURSE_GROUND).toBeCloseTo(floor, 1);
    expect(w.go(3, { dt }).up).toBeCloseTo(rests - COURSE_GROUND, 3);
    // And they can walk.
    expect(w.f.canStand(w.head.x + 0.1, w.head.z)).toBe(true);
  }
}, 60_000);

it("eases them down when their own stroke takes away the ground under them, however deep, and never drops them", async () => {
  const dug = { id: 1, op: "dig" as const, radiusMm: 5000, pointsMm: [[0, 4000, 6000]] as [number, number, number][] };
  const w = await walker(0, 6);
  w.f.exploring = false;
  const inner = w.f as unknown as { stroke: unknown; replace(r: object, history: unknown[], keys: string[], kind: string): Promise<boolean> };
  // While the button is down they stand, whatever is under them.
  inner.stroke = { s: dug };
  expect(w.go(1).up).toBe(0);
  inner.stroke = null;
  expect(await inner.replace(normalize({ ...w.f.recipe(), edits: [dug] }), [dug], [], "commit")).toBe(true);
  expect(w.f.feet).toBeCloseTo(COURSE_GROUND, 2);
  let fell = false, before = w.f.feet;
  for (let i = 0; i < 180; i++) {
    w.go(1 / 60);
    fell ||= w.body.airborne;
    expect(w.f.feet).toBeLessThanOrEqual(before + 1e-9);
    before = w.f.feet;
  }
  expect(fell).toBe(false);
  expect(w.f.feet).toBeCloseTo(w.f.groundBelow(w.f.recipe(), 0, 6, 20)!, 2);
  expect(w.f.feet).toBeLessThan(COURSE_GROUND - 4);
}, 60_000);

it("a published visitor falls to the bottom of a dug-out world and cannot walk off the map",async()=>{
  const hole = normalize({ ...newRecipe(4), terrain: {heightMm:0}, edits: [
    {id:1,op:"dig",radiusMm:6000,pointsMm:[[0,4000,0],[0,-8000,0]]},
  ] });
  const w=await walker(10,10,true,hole);
  w.f.published=true;
  w.f.exploring=false;
  expect(w.f.playing).toBe(true);
  expect(w.f.canStand(33,0)).toBe(false);
  w.put(0,0,6);
  w.go(4);
  expect(w.body.airborne).toBe(false);
  expect(w.f.feet).toBeGreaterThanOrEqual(-8);
  expect(w.f.feet).toBeLessThan(-6);
  const landed=w.f.feet;
  w.go(1);
  expect(w.f.feet).toBeCloseTo(landed,2);
});
