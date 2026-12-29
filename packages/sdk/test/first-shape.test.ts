// The first shape a ray meets is the one three's own caster says, whatever is asked first.
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { firstShape } from "../src/first-shape.js";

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
