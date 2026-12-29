import * as T from "three";
import { expect, it, vi } from "vitest";
import { bulkOf, Particles } from "../src/particles.js";

function camera(x: number) {
  const c = new T.PerspectiveCamera(80, 1.2, .05, 100);
  c.position.x = x;
  c.updateMatrixWorld();
  return c;
}

it("does not repeat a shared plane test for sprites already inside the first eye", () => {
  const batch = new Particles();
  batch.emit({}, "Fire", new T.Vector3(0, 0, -10), undefined, 100);
  batch.configureView(new T.ArrayCamera([camera(-.032), camera(.032)]));
  const planes = vi.spyOn(T.Plane.prototype, "distanceToPoint");
  try {
    batch.tick(0, 0, 0);
    expect(batch.count).toBe(100);
    expect(planes).toHaveBeenCalledTimes(8 * batch.live);
  } finally { planes.mockRestore(); }
});

it("uploads identical sprite positions, colors and sizes across 256 projections", () => {
  const before = new Particles(), after = new Particles();
  // Independent reference using the original full Three sphere test for each eye.
  type View = { volume: T.Frustum; transform: T.Matrix4; scale: number; magnification: number;
    area(p: T.Vector3, width: number, bulk: ReturnType<typeof bulkOf>): number };
  const sphere = new T.Sphere();
  for (const eye of (before as unknown as { eyes: View[] }).eyes) {
    eye.area = function(p, width, bulk) {
      sphere.set(p, width * bulk.reach + .15);
      if (!this.volume.intersectsSphere(sphere)) return -1;
      const m = this.transform.elements;
      const depth = -(m[2]*p.x + m[6]*p.y + m[10]*p.z + m[14]);
      if (depth <= 0) return -1;
      const size = Math.min(.24, width * this.scale / depth);
      return size * this.magnification * (size * bulk.cover);
    };
  }
  let seed = 88;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  for (let i = 0; i < 256; i++) {
    const left = camera(-.032), right = camera(.032);
    if (i % 3 === 0) {
      right.rotation.y = random() - .5;
      right.updateMatrixWorld();
      right.setViewOffset(800, 600, 120, 60, 430, 310);
    }
    const view = i % 8 === 1 ? left : new T.ArrayCamera([left, i % 8 === 0 ? left : right]);
    const z = [0, -.05, -100, 1, -1, -10, -random()*100, -random()*3][i % 8];
    const at = new T.Vector3(random() - .5, random() - .5, z);
    const scale = i % 4 ? 1 : random() + .01;
    const turn = i % 5 ? 0 : random()*Math.PI;
    for (const b of [before, after]) {
      b.reset();
      b.mesh.scale.set(scale, 1, scale);
      b.mesh.rotation.x = turn;
      b.pressure = (i % 3) / 2;
      b.configureView(view);
      b.emit({}, "Fire", at, undefined, 160, i);
      b.emit({}, "Sparks", at, undefined, 80, i);
      b.tick(1/72, .4, .9);
    }
    expect(after.count).toBe(before.count);
    for (const name of ["centerFX", "pigment", "diameter"]) {
      const bytes = (b: Particles) => {
        const attr = b.mesh.geometry.getAttribute(name);
        return Buffer.from(attr.array.buffer, attr.array.byteOffset, b.count * attr.itemSize * 4);
      };
      expect(bytes(after).equals(bytes(before)), name+" at "+i).toBe(true);
    }
  }
});
