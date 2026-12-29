// The first shape a ray meets is the one three's own caster says, whatever is asked first.
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { firstShape, readyShapes } from "../src/first-shape.js";

const real = THREE.Ray.prototype.intersectTriangle;
let seed = 7;
const chance = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const shapes = Array.from({ length: 60 }, (_, i) => {
  const mesh = i % 5 === 0
    ? new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4)
    : new THREE.Mesh(i % 2 ? new THREE.SphereGeometry(1, 24, 16) : new THREE.BoxGeometry(2, 1, 3), new THREE.MeshBasicMaterial());
  mesh.position.set(chance() * 30 - 15, chance() * 12 - 6, chance() * 30 - 15);
  mesh.rotation.set(chance() * 6, chance() * 6, 0);
  mesh.scale.set(0.5 + chance(), 0.5 + chance() * 2, 0.5 + chance());
  if (mesh instanceof THREE.InstancedMesh) for (let k = 0; k < 4; k++) mesh.setMatrixAt(k, new THREE.Matrix4().setPosition(k * 2, 0, k));
  mesh.updateMatrixWorld(true);
  return mesh;
});
const ray = new THREE.Raycaster();
const aim = () => {
  ray.set(new THREE.Vector3(chance() * 20 - 10, chance() * 8 - 4, chance() * 20 - 10), new THREE.Vector3(chance() - 0.5, chance() * 0.4 - 0.2, chance() - 0.5).normalize());
  ray.far = 5 + chance() * 40;
};

it("is the one three's own caster says, whatever is asked first, and the ray is as it was", () => {
  let met = 0;
  for (let i = 0; i < 600; i++) {
    aim();
    const far = ray.far;
    const theirs = ray.intersectObjects(shapes, false)[0];
    const ours = firstShape(shapes, ray, shapes[Math.floor(chance() * shapes.length)]);
    expect(ours?.object).toBe(theirs?.object);
    expect(ours?.distance).toEqual(theirs?.distance);
    expect(ray.far).toBe(far);
    met += Number(!!ours);
  }
  expect(met).toBeGreaterThan(100);
});

/** A land of `n` by `n` squares, uneven, as one shape: far more triangles than a ray should be asked about. */
const land = (n: number) => {
  const g = new THREE.PlaneGeometry(200, 200, n, n).rotateX(-Math.PI / 2);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) * 0.21) * 3 + Math.cos(p.getZ(i) * 0.17) * 4);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.scale.set(1, 1.4, 0.8);
  mesh.updateMatrixWorld();
  return mesh;
};
/** Many copies of a round thing on it, turned and stretched, one kind of it in two materials. */
const copies = (n: number, two = false) => {
  const g = new THREE.SphereGeometry(1, 24, 18);
  if (two) for (const k of [0, 1]) g.addGroup((k * g.index!.count) / 2, g.index!.count / 2, k);
  const paint = () => new THREE.MeshBasicMaterial();
  const mesh = new THREE.InstancedMesh(g, two ? [paint(), paint()] : paint(), n);
  for (let i = 0; i < n; i++)
    mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(chance() * 160 - 80, chance() * 12 - 4, chance() * 140 - 70), new THREE.Quaternion().setFromEuler(new THREE.Euler(chance() * 6, chance() * 6, 0)), new THREE.Vector3(0.4 + chance(), 0.4 + chance() * 3, 0.4 + chance())));
  mesh.updateMatrixWorld();
  return mesh;
};

it("is the same on a big land with hundreds of copies, to the triangle and the copy; and what may be drawn of a shape is as it was", () => {
  const world = [land(120), copies(200), copies(80, true)];
  world[0]!.geometry.setDrawRange(300, 60000);
  let [met, copied] = [0, 0];
  for (let i = 0; i < 250; i++) {
    ray.set(new THREE.Vector3(chance() * 120 - 60, 4 + chance() * 6, chance() * 100 - 50), new THREE.Vector3(chance() - 0.5, chance() * 0.2 - 0.15, chance() - 0.5).normalize());
    ray.far = i % 3 ? 300 : 20;
    const theirs = ray.intersectObjects(world, false)[0];
    const ours = firstShape(world, ray, i % 2 ? world[0] : null);
    expect([ours?.object.uuid, ours?.faceIndex, ours?.instanceId]).toEqual([theirs?.object.uuid, theirs?.faceIndex, theirs?.instanceId]);
    expect(ours?.distance).toEqual(theirs?.distance);
    met += Number(!!ours);
    copied += Number(ours?.instanceId !== undefined);
  }
  expect(met).toBeGreaterThan(80);
  expect(copied).toBeGreaterThan(20);
  expect(world[0]!.geometry.drawRange).toEqual({ start: 300, count: 60000 });
});

it("asks three about a few of a big land's triangles, not all of them, and meets a copy where it has moved to", () => {
  const ground = land(200);
  let asked = 0;
  const each = vi.spyOn(THREE.Ray.prototype, "intersectTriangle").mockImplementation(function (this: THREE.Ray, ...a) {
    asked++;
    return real.apply(this, a);
  });
  ray.set(new THREE.Vector3(0, 9, 0), new THREE.Vector3(0.3, -0.12, -1).normalize());
  ray.far = 300;
  expect(firstShape([ground], ray)).toBeDefined();
  each.mockRestore();
  expect(asked).toBeGreaterThan(0);
  expect(asked).toBeLessThan(20);
  const balls = copies(3);
  ray.set(new THREE.Vector3(0, 500, 0), new THREE.Vector3(0, 0, -1));
  expect(firstShape([balls], ray)).toBeUndefined();
  balls.setMatrixAt(2, new THREE.Matrix4().setPosition(0, 500, -40));
  balls.instanceMatrix.needsUpdate = true;
  expect(firstShape([balls], ray)).toMatchObject({ instanceId: 2, object: balls });
});

it("is the same of points kept as small whole numbers, and through the very corners and edges of what is there", () => {
  const packed = land(60);
  const flat = packed.geometry.toNonIndexed();
  const p = flat.attributes.position!;
  flat.setAttribute("position", new THREE.BufferAttribute(Int16Array.from(p.array, (x) => Math.round((x / 100) * 32767)), 3, true));
  const small = new THREE.Mesh(flat, new THREE.MeshBasicMaterial());
  small.scale.set(100, 140, 80);
  small.updateMatrixWorld();
  const at = new THREE.Vector3();
  let met = 0;
  for (const [mesh, q] of [[packed, packed.geometry.attributes.position!], [small, flat.attributes.position!]] as const)
    for (let i = 0; i < 300; i++) {
      // Straight at a corner, or at the middle of an edge.
      const n = Math.floor(chance() * (q.count / 3)) * 3;
      at.fromBufferAttribute(q, n);
      if (i % 2) at.lerp(new THREE.Vector3().fromBufferAttribute(q, n + 1), 0.5);
      at.applyMatrix4(mesh.matrixWorld);
      const from = new THREE.Vector3(at.x + chance() * 20 - 10, at.y + 3 + chance() * 20, at.z + chance() * 20 - 10);
      ray.set(from, at.clone().sub(from).normalize());
      ray.far = 200;
      const theirs = ray.intersectObject(mesh, false)[0];
      expect(firstShape([mesh], ray)?.distance).toEqual(theirs?.distance);
      met += Number(!!theirs);
    }
  expect(met).toBeGreaterThan(500);
});

it("may be got ready a little at a time, and is the same half ready", () => {
  const world = [land(150), copies(20), land(90)];
  ray.set(new THREE.Vector3(3, 9, 5), new THREE.Vector3(0.3, -0.12, -1).normalize());
  ray.far = 300;
  const theirs = ray.intersectObjects(world, false)[0]!;
  let [ready, turns] = [0, 0];
  while (ready < world.length && turns < 1000) {
    ready = readyShapes(world, ready, 0);
    if (!turns++) expect(ready).toBe(0);
    else if (turns === 3) expect(firstShape(world, ray)).toMatchObject({ distance: theirs.distance, faceIndex: theirs.faceIndex });
  }
  expect(turns).toBeGreaterThan(5);
  expect(turns).toBeLessThan(200);
  expect(firstShape(world, ray)).toMatchObject({ distance: theirs.distance, faceIndex: theirs.faceIndex });
});

it("leaves out what is behind the likely one, and sees a shape whose points have moved", () => {
  const [near, behind] = [2, 6].map((z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.MeshBasicMaterial());
    m.position.z = -z;
    m.updateMatrixWorld();
    return m;
  });
  ray.set(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
  ray.far = 100;
  const asked = vi.spyOn(behind! as unknown as { _computeIntersections: () => void }, "_computeIntersections");
  expect(firstShape([behind!, near!], ray, near)?.object).toBe(near);
  expect(asked).not.toHaveBeenCalled();
  near!.geometry.translate(0, 5, 0);
  near!.geometry.boundingSphere = null;
  near!.geometry.attributes.position!.needsUpdate = true;
  expect(firstShape([behind!, near!], ray, near)?.object).toBe(behind);
});

it("makes nothing for a ray that asks for what is ready: that is left out until it is, and then is as three says", () => {
  const small = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  small.position.set(0, 30, -5);
  small.updateMatrixWorld();
  small.geometry.computeBoundingSphere();
  const world = [land(120), copies(200), copies(20), small];
  const ask = () => firstShape(world, ray, null, true);
  const down = () => (ray.set(new THREE.Vector3(3, 40, 5), new THREE.Vector3(0, -1, 0)), (ray.far = 300));
  down();
  expect([ask(), ask()]).toEqual([undefined, undefined]);
  ray.set(new THREE.Vector3(0, 30, 0), new THREE.Vector3(0, 0, -1));
  expect(ask()?.object).toBe(small);
  for (let ready = 0; ready < world.length; ) ready = readyShapes(world, ready, 1);
  down();
  expect(ask()).toBeDefined();
  let copied = 0;
  const same = () => {
    for (let i = 0; i < 250; i++) {
      ray.set(new THREE.Vector3(chance() * 120 - 60, 4 + chance() * 6, chance() * 100 - 50), new THREE.Vector3(chance() - 0.5, chance() * 0.2 - 0.15, chance() - 0.5).normalize());
      ray.far = i % 3 ? 300 : 20;
      const theirs = ray.intersectObjects(world, false)[0];
      const ours = ask();
      expect([ours?.object.uuid, ours?.faceIndex]).toEqual([theirs?.object.uuid, theirs?.faceIndex]);
      expect(ours?.distance).toEqual(theirs?.distance);
      if (!(ours?.object instanceof THREE.InstancedMesh)) continue;
      copied++;
      // How the copy that was met is turned.
      const at = new THREE.Matrix4();
      (theirs!.object as THREE.InstancedMesh).getMatrixAt(theirs!.instanceId!, at);
      expect((ours as unknown as { turned: THREE.Matrix4 }).turned.equals(at)).toBe(true);
    }
  };
  same();
  // As somebody turns, a world that draws only what is in view puts the copies in another order: they are where they were.
  const mixed = world[1] as THREE.InstancedMesh;
  const [a, b] = [new THREE.Matrix4(), new THREE.Matrix4()];
  for (let i = 0; i < 100; i++) {
    mixed.getMatrixAt(i, a);
    mixed.getMatrixAt(199 - i, b);
    mixed.setMatrixAt(i, b);
    mixed.setMatrixAt(199 - i, a);
  }
  mixed.instanceMatrix.needsUpdate = true;
  same();
  expect(copied).toBeGreaterThan(20);
});

it("goes by runs of the copies too: of thousands, only those near the ray are looked at", () => {
  const forest = copies(6000);
  for (let ready = 0; ready < 1; ) ready = readyShapes([forest], ready, 1);
  let looked = 0;
  // Each copy's own test asks once for the nearer of the ray's end and where it passes.
  const min = vi.spyOn(Math, "max").mockImplementation((...a) => (looked++, a.length === 2 ? (a[0]! > a[1]! ? a[0]! : a[1]!) : a.reduce((x, y) => (x > y ? x : y))));
  const looks = [] as number[];
  try {
    for (let i = 0; i < 40; i++) {
      ray.set(new THREE.Vector3(chance() * 120 - 60, 14, chance() * 100 - 50), new THREE.Vector3(chance() - 0.5, 0.02, chance() - 0.5).normalize());
      ray.far = 60;
      looked = 0;
      firstShape([forest], ray, null, true);
      looks.push(looked);
    }
  } finally {
    min.mockRestore();
  }
  // Asked of each, it was more than six thousand.
  expect(looks.sort((a, b) => a - b)[20]).toBeLessThan(3000);
});

it("isn't held up by a shape that is changed in every picture: the rest is made ready all the same", () => {
  const [sea, trees, hill] = [land(200), copies(3000), land(100)];
  let ready = 0;
  for (let i = 0; i < 1000 && ready < 3; i++) {
    sea.geometry.attributes.position!.needsUpdate = true;
    trees.instanceMatrix.needsUpdate = true;
    ready = readyShapes([sea, trees, hill], ready, 0);
  }
  expect(ready).toBe(3);
  ray.set(new THREE.Vector3(3, 40, 5), new THREE.Vector3(0, -1, 0));
  ray.far = 300;
  expect(firstShape([hill], ray, null, true)?.object).toBe(hill);
});
