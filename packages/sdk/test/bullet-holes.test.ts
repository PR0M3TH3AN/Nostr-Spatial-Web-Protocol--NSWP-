import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { expect, it } from "vitest";
import { createBulletHoles, cutGround, HOLE_SIZE, HOLES } from "../src/bullet-holes.js";
import { createStrikes } from "../src/bullets.js";

const solid = () => new THREE.MeshStandardMaterial({ name: "steel", metalness: 0.9 });
function world(...things: THREE.Object3D[]) {
  const scene = new THREE.Scene();
  scene.add(...things);
  scene.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const first = (from: THREE.Vector3, to: THREE.Vector3) => {
    scene.updateMatrixWorld(true);
    ray.set(from, to.clone().sub(from).normalize());
    ray.far = from.distanceTo(to);
    return ray.intersectObjects(scene.children, true)[0] ?? null;
  };
  const holes = createBulletHoles(scene, first);
  const shoot = (from: [number, number, number], to: [number, number, number], kind: "metal" | "concrete" = "metal") => {
    const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    const hit = first(a, a.clone().lerp(b, 2))!;
    holes.add(hit, b.clone().sub(a).normalize(), kind);
    // A single shot can now span frames, including a cold shape's first index.
    for (let i = 0; i < 100 && holes.info.waiting; i++) holes.update();
    expect(holes.info.waiting).toBe(0);
    return hit;
  };
  /** The corners of what is drawn, in the world. */
  const drawn = () => {
    const { index, attributes: { position }, drawRange } = holes.mesh.geometry;
    return holes.mesh.visible ? Array.from({ length: drawRange.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position!, index!.getX(i))) : [];
  };
  const middles = () => { const c = drawn(); return Array.from({ length: c.length / 3 }, (_, i) => c[i * 3]!.clone().add(c[i * 3 + 1]!).add(c[i * 3 + 2]!).divideScalar(3)); };
  return { scene, first, holes, shoot, drawn, middles };
}
/** How far a place is from the outside of a box of this size in the middle of the world. */
const offBox = (p: THREE.Vector3, x: number, y: number, z: number) => {
  const d = [Math.abs(p.x) - x / 2, Math.abs(p.y) - y / 2, Math.abs(p.z) - z / 2];
  return Math.abs(Math.hypot(...d.map((n) => Math.max(0, n))) + Math.min(0, Math.max(...d)));
};

it("lies on a slat and goes on round its edge, and never stands out into the air", () => {
  const slat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.02), solid());
  const { shoot, drawn, middles, holes } = world(slat);
  shoot([0, 0.01, 1], [0, 0.01, 0]);
  const all = [...drawn(), ...middles()];
  expect(all.length).toBeGreaterThan(8);
  for (const p of all) expect(offBox(p, 0.6, 0.03, 0.02)).toBeLessThan(0.001);
  // On the front, and on the edge above it as well.
  expect(middles().some((p) => p.y > 0.0149 && p.z < 0.0099)).toBe(true);
  // Never on its back: a thin plate has the hole on the side that was shot at.
  expect(drawn().every((p) => p.z > -0.0101)).toBe(true);
  expect(middles().some((p) => p.z < -0.0099)).toBe(false);
  expect(holes.info.holes).toBe(1);
});

it("lies on a round pipe", () => {
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 24, 1, true), solid());
  const { shoot, drawn } = world(pipe);
  shoot([0, 0.1, 1], [0, 0.1, 0]);
  const all = drawn();
  expect(all.length).toBeGreaterThan(12);
  // Between two of its corners a pipe of 24 sides lies up to a quarter of a millimeter inside the round one.
  for (const p of all) expect(Math.abs(Math.hypot(p.x, p.z) - 0.03)).toBeLessThan(0.001);
  expect(new Set(all.map((p) => Math.round(Math.atan2(p.x, p.z) * 10))).size).toBeGreaterThan(4);
});

it("leaves the next slat behind the gap alone, and goes on to a frame that touches the wall", () => {
  const slats = new THREE.Mesh(mergeGeometries([0, 1, 2].map((i) => new THREE.BoxGeometry(0.6, 0.02, 0.01).translate(0, i * 0.025, 0))), solid());
  const vent = world(slats);
  vent.shoot([0, 0, 1], [0, 0, 0]);
  expect(vent.drawn().length).toBeGreaterThan(0);
  for (const p of vent.drawn()) expect(p.y).toBeLessThan(0.0101);
  // One mesh, a wall with a frame that stands on it.
  const wall = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(2, 2), new THREE.BoxGeometry(0.1, 2, 0.04).translate(0.07, 0, 0.02)]), solid());
  const door = world(wall);
  door.shoot([0, 0, 1], [0, 0, 0]);
  expect(door.middles().some((p) => p.z > 0.001 && Math.abs(p.x - 0.02) < 1e-4)).toBe(true);
});

it("goes along with a door that opens and with a copy of a thing, and isn't stretched with it", () => {
  const door = new THREE.Group();
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), solid());
  leaf.position.x = 0.5;
  leaf.scale.set(1, 2, 0.05);
  door.add(leaf);
  const { shoot, drawn, holes, scene } = world(door);
  shoot([0.5, 0, 1], [0.5, 0, 0]);
  const wide = Math.max(...drawn().map((p) => p.x)) - Math.min(...drawn().map((p) => p.x)), high = Math.max(...drawn().map((p) => p.y)) - Math.min(...drawn().map((p) => p.y));
  expect(wide).toBeCloseTo(high, 4);
  door.rotation.y = -Math.PI / 2;
  scene.updateMatrixWorld(true);
  holes.update();
  for (const p of drawn()) { expect(p.x).toBeCloseTo(-0.025, 4); expect(p.z).toBeGreaterThan(0.4); }

  const many = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), solid(), 2);
  many.setMatrixAt(0, new THREE.Matrix4());
  many.setMatrixAt(1, new THREE.Matrix4().makeTranslation(3, 0, 0));
  const two = world(many);
  two.shoot([3, 0, 1], [3, 0, 0]);
  expect(two.drawn().length).toBeGreaterThan(0);
  for (const p of two.drawn()) { expect(Math.abs(p.x - 3)).toBeLessThan(0.06); expect(p.z).toBeCloseTo(0.25, 5); }
});

it("goes with what it was on, comes back with it, and is cut again when that has changed its shape", () => {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), solid());
  const { shoot, drawn, holes, scene } = world(wall);
  shoot([0, 0, 1], [0, 0, 0]);
  expect(drawn().length).toBeGreaterThan(0);
  wall.visible = false;
  holes.update();
  expect(drawn()).toHaveLength(0);
  wall.visible = true;
  holes.update();
  expect(drawn().length).toBeGreaterThan(0);
  // The same wall in other pieces, as the ground is from nearer by: it lies on those, a little farther in.
  wall.geometry = new THREE.PlaneGeometry(2, 2, 40, 40).translate(0, 0, -0.004);
  holes.update();
  for (let i = 0; i < 100 && holes.info.waiting; i++) holes.update();
  expect(drawn().length).toBeGreaterThan(30);
  for (const p of drawn()) expect(p.z).toBeCloseTo(-0.004, 5);
  // A piece cut out of it there.
  wall.geometry = new THREE.PlaneGeometry(2, 2).translate(5, 0, 0);
  holes.update();
  expect(drawn()).toHaveLength(0);
  // And gone for good.
  scene.remove(wall);
  for (let i = 0; i < 3; i++) holes.update();
  expect(holes.info.holes).toBe(0);
});

it("keeps so many and no more, the later one on top, and says how long the cutting took", () => {
  const { shoot, holes } = world(new THREE.Mesh(new THREE.PlaneGeometry(4, 4), solid()));
  for (let i = 0; i < HOLES.most + 3; i++) shoot([i * 0.05 - 1, 0, 1], [i * 0.05 - 1, 0, 0]);
  expect(holes.info.holes).toBe(HOLES.most);
  const { index, attributes: { holeAt }, drawRange } = holes.mesh.geometry, slots = Array.from({ length: drawRange.count }, (_, i) => Math.floor(index!.getX(i) / HOLES.corners));
  // The first three places have been taken again, and are drawn last.
  expect([slots[0], slots.at(-1)]).toEqual([3, 2]);
  expect(holeAt!.count).toBe(HOLES.most * HOLES.corners);
});

it("cuts no more in a picture than there is time for, and the rest in the next ones", () => {
  const { holes, first } = world(new THREE.Mesh(new THREE.SphereGeometry(1, 400, 300), solid()));
  const hit = first(new THREE.Vector3(0, 0, 3), new THREE.Vector3(0, 0, 0))!, way = new THREE.Vector3(0, 0, -1);
  for (let i = 0; i < 30; i++) holes.add(hit, way, "metal");
  holes.update();
  expect(holes.info.waiting).toBeGreaterThan(0);
  const times = [holes.info.cutMs];
  for (let i = 0; i < 2000 && holes.info.waiting; i++) {
    holes.update();
    times.push(holes.info.cutMs);
    expect(holes.info.waiting + holes.info.holes).toBe(30);
  }
  times.sort((a,b)=>a-b);
  console.log("30 dense hits, turns / median / p95 / max ms",times.length, times[times.length>>1], times[Math.floor(times.length*.95)],times.at(-1));
  expect([holes.info.waiting, holes.info.holes]).toEqual([0, 30]);
});

it("is left by a shot at concrete, metal and wood, and takes the light any solid thing takes", () => {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshStandardMaterial({ name: "concrete" })), { scene, first } = world(wall), strikes = createStrikes(scene, first);
  const hit = first(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1))!;
  expect(strikes.hit(hit, new THREE.Vector3(0, 0, -1))).toBe("concrete");
  strikes.update(0.01);
  expect(strikes.info.holes?.holes).toBe(1);
  const mesh = scene.getObjectsByProperty("name", "nswp-bullet-holes").at(-1) as THREE.Mesh, m = mesh.material as THREE.Material;
  // A world that lights solid things its own way (the Forge does) leaves out what is marked as see-through.
  expect([m.transparent, m.depthWrite, (m as THREE.MeshLambertMaterial).isMeshLambertMaterial, mesh.userData.nswpNoLampShadow]).toEqual([false, false, true, true]);
});

it("cuts its ground small: never more than its share, however fine the shape", () => {
  const reach = HOLE_SIZE.concrete.rim * HOLE_SIZE.concrete.dust;
  const cutOf = (g: THREE.BufferGeometry) => cutGround(new THREE.Mesh(g, solid()), new THREE.Matrix4(), new THREE.Matrix4(), reach, new THREE.Vector3(0, 0, -1));
  // Flat and fine: one flat face, whole. Not where it ends: there it may not stand out into the air.
  expect(cutOf(new THREE.PlaneGeometry(0.4, 0.4, 20, 20))).toMatchObject({ whole: reach, index: [0, 1, 2, 0, 2, 3] });
  // So fine that all of it would take too long: as far as there is time for.
  expect(cutOf(new THREE.PlaneGeometry(0.4, 0.4, 200, 200)).whole).toBeGreaterThan(0.008);
  const end = cutOf(new THREE.PlaneGeometry(0.4, 0.4, 20, 20).translate(-0.19, 0, 0));
  expect(Math.max(...end.at.filter((_, i) => i % 3 === 0))).toBeLessThan(0.0101);
  // Bent and fine: as much of it as there is room for, round the hit on every side as far as it says. The dust runs out before that.
  const ground = cutOf(new THREE.SphereGeometry(0.5, 400, 300).translate(0, 0, -0.5));
  expect(ground.at.length / 3).toBeLessThanOrEqual(HOLES.corners);
  expect(ground.index.length / 3).toBeLessThanOrEqual(HOLES.triangles);
  const on = (x: number, y: number) => {
    for (let i = 0; i < ground.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector2().fromArray(ground.at, ground.index[i + k]! * 3)) as [THREE.Vector2, THREE.Vector2, THREE.Vector2];
      const left = (p: THREE.Vector2, q: THREE.Vector2) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) >= -1e-9;
      if (left(a, b) && left(b, c) && left(c, a)) return true;
    }
    return false;
  };
  expect(ground.whole).toBeGreaterThan(0.015);
  expect(ground.whole).toBeLessThan(reach);
  for (let i = 0; i < 24; i++) for (const r of [0.3, 0.7, 0.97]) expect(on(Math.cos(i * 0.2618) * r * ground.whole, Math.sin(i * 0.2618) * r * ground.whole)).toBe(true);
});

it("is cut in a moment, on a fine shape as well", () => {
  const fine = new THREE.Mesh(new THREE.SphereGeometry(1, 400, 300), solid());
  const [at, to, way] = [new THREE.Matrix4(), new THREE.Matrix4().setPosition(0, 0, 1), new THREE.Vector3(0, 0, -1)];
  const times = Array.from({ length: 40 }, () => { const t = performance.now(); cutGround(fine, at, to, 0.084, way); return performance.now() - t; }).sort((a, b) => a - b);
  console.log(`a fine shape's ground: ${times[20]!.toFixed(2)} ms`);
  expect(times[20]).toBeLessThan(12);
});
