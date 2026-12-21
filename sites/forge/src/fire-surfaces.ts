import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { PlacedModels } from "./studio-instances.js";

// An effect takes a point sample, not a walking capsule. Use full-resolution
// fixed geometry, independent of the renderer's cutaways, LOD and stereo view.
const down = new T.Vector3(0, -1, 0);
const tile = (x: number, z: number) => x * 512 + z;
type Facet = { a: T.Vector3; b: T.Vector3; c: T.Vector3; lo: number; hi: number; checked: number };
export class FireSurfaces {
  private tiles = new Map<number, Facet[]>();
  private ray = new T.Ray();
  private hit = new T.Vector3();
  private serial = 0;
  private left = 24000;
  private budget = 100000;
  constructor(
    private b: Blockout,
    models?: PlacedModels,
    area?: T.Box3,
  ) {
    const edge = b.halfExtent / 1000;
    const tri = (a: T.Vector3, b: T.Vector3, c: T.Vector3) => {
      if (this.left <= 0 || this.budget <= 0) return;
      const x0 = Math.max(-edge, Math.floor(Math.min(a.x, b.x, c.x))),
        x1 = Math.min(edge, Math.floor(Math.max(a.x, b.x, c.x)));
      const z0 = Math.max(-edge, Math.floor(Math.min(a.z, b.z, c.z))),
        z1 = Math.min(edge, Math.floor(Math.max(a.z, b.z, c.z)));
      if (x1 < x0 || z1 < z0) return;
      this.left--;
      this.budget -= (x1 - x0 + 1) * (z1 - z0 + 1);
      if (this.budget < 0) return;
      const f = {
        a: a.clone(),
        b: b.clone(),
        c: c.clone(),
        lo: Math.min(a.y, b.y, c.y),
        hi: Math.max(a.y, b.y, c.y),
        checked: 0,
      };
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const id = tile(x, z);
          let bin = this.tiles.get(id);
          if (!bin) this.tiles.set(id, (bin = []));
          if (bin.length < 512) bin.push(f);
        }
    };
    b.sketches.facets(tri);
    models?.facets(tri,false,area);
  }
  private local = new T.Vector3();
  private normal = new T.Vector3();
  private projectWall(p: T.Vector3, outward: T.Vector3) {
    if (this.b.water.waterLevel(p.x * 1000, p.z * 1000) > p.y * 1000) return false;
    // The stored seed is 30 mm in front of the face. A short inward ray
    // tolerates quantization on long rotated walls without crossing the wall.
    const r = this.ray;
    r.origin.copy(p).addScaledVector(outward, 0.035);
    r.direction.copy(outward).negate();
    let distance = this.b.effectWall(r, 0.10);
    const stamp = ++this.serial;
    for (let x = Math.floor(p.x - 0.1); x <= Math.floor(p.x + 0.1); x++)
      for (let z = Math.floor(p.z - 0.1); z <= Math.floor(p.z + 0.1); z++) {
        const bin = this.tiles.get(tile(x, z));
        if (!bin) continue;
        for (const t of bin) {
          if (t.checked === stamp || t.lo > p.y || t.hi < p.y) continue;
          t.checked = stamp;
          if (!r.intersectTriangle(t.a, t.b, t.c, false, this.hit)) continue;
          T.Triangle.getNormal(t.a, t.b, t.c, this.normal);
          if (Math.abs(this.normal.dot(outward)) < 0.9999) continue;
          distance = Math.min(distance, r.origin.distanceTo(this.hit));
        }
      }
    if (distance >= 0.10) return false;
    r.at(distance - 0.03, p);
    return true;
  }
  // A downward ray starts just above the brush trace. Pick the nearest
  // supporting layer so a lower room doesn't acquire a fire on its roof.
  project(p: T.Vector3, outward?: T.Vector3) {
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > this.b.halfExtent / 1000) return false;
    if (outward) return this.projectWall(p, outward);
    const x = p.x * 1000, z = p.z * 1000;
    const high = this.support(p.x,p.z,p.y+.48);
    if (!Number.isFinite(high) || high < p.y - 0.7 || this.b.water.waterLevel(x, z) > high * 1000 + 15) return false;
    p.y = high + 0.03;
    return true;
  }
  // Shared by painted effects and waterfall impact samples (metres).
  support(px:number, pz:number, top:number) {
    const x = px * 1000, z = pz * 1000;
    const soil = this.b.bed?.(x, z, top * 1000) ?? this.b.soil?.(x, z);
    let high = this.b.effectDeck(
      px,
      pz,
      top,
      Number.isFinite(soil) && soil! <= top * 1000 ? soil! / 1000 : -Infinity,
      this.local,
    );
    if (high === Infinity) return high;
    const bin = this.tiles.get(tile(Math.floor(px), Math.floor(pz)));
    this.ray.origin.set(px, top, pz);
    this.ray.direction.copy(down);
    if (bin)
      for (const t of bin) {
        if (t.lo > top || t.hi <= high) continue;
        if (this.ray.intersectTriangle(t.a, t.b, t.c, false, this.hit) && this.hit.y > high) {
          T.Triangle.getNormal(t.a, t.b, t.c, this.normal);
          if (this.normal.y > 0.22) high = this.hit.y;
        }
      }
    return high;
  }
  blocked(a: T.Vector3, b: T.Vector3) {
    if (this.b.obstructed(a, b) || this.b.obstructed(b, a)) return true;
    const r = this.ray;
    r.origin.copy(a);
    r.direction.subVectors(b, a);
    const limit = r.direction.lengthSq();
    r.direction.normalize();
    const hi = Math.max(a.y, b.y),
      lo = Math.min(a.y, b.y);
    if (!this.tiles.size || !limit) return false;
    // Visit only bins on the segment. A broad roof can occupy hundreds
    // of bins, but needs just one intersection test per segment.
    let x = Math.floor(a.x),
      z = Math.floor(a.z);
    const endX = Math.floor(b.x),
      endZ = Math.floor(b.z);
    const dx = Math.sign(r.direction.x),
      dz = Math.sign(r.direction.z);
    const stepX = dx ? Math.abs(1 / r.direction.x) : Infinity;
    const stepZ = dz ? Math.abs(1 / r.direction.z) : Infinity;
    let nextX = dx ? (x + (dx > 0 ? 1 : 0) - a.x) / r.direction.x : Infinity;
    let nextZ = dz ? (z + (dz > 0 ? 1 : 0) - a.z) / r.direction.z : Infinity;
    const stamp = ++this.serial;
    for (let remaining = Math.abs(endX - x) + Math.abs(endZ - z); remaining >= 0; remaining--) {
      const bin = this.tiles.get(tile(x, z));
      if (bin)
        for (const t of bin) {
          if (t.checked === stamp || t.lo > hi || t.hi < lo) continue;
          t.checked = stamp;
          if (r.intersectTriangle(t.a, t.b, t.c, false, this.hit) && a.distanceToSquared(this.hit) < limit) return true;
        }
      if (x === endX && z === endZ) break;
      if (z === endZ || (x !== endX && nextX < nextZ)) {
        x += dx;
        nextX += stepX;
      } else {
        z += dz;
        nextZ += stepZ;
      }
    }
    return false;
  }
}
