import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Site } from "./fx-data.js";

const up = new T.Vector3(0, 1, 0);
// Building and machinery boxes are yaw-only, just like the structural brush
// colliders. Reject a whole run against their bounds before solving in local space.
class Obstacle {
  center = new T.Vector3();
  half = new T.Vector3();
  bounds = new T.Box3();
  inverse = new T.Quaternion();
  rotation = new T.Quaternion();
  order = 0;
  constructor(public id = -1) {}
  set(p: T.Vector3, size: T.Vector3, q: T.Quaternion) {
    this.center.copy(p);
    this.half.copy(size).multiplyScalar(0.5);
    this.rotation.copy(q);
    this.inverse.copy(q).invert();
    this.bounds.setFromCenterAndSize(p, size);
    const c = Math.abs(1 - 2 * q.y * q.y),
      s = Math.abs(2 * q.w * q.y);
    const x = this.half.x * c + this.half.z * s,
      z = this.half.z * c + this.half.x * s;
    this.bounds.min.x = p.x - x;
    this.bounds.max.x = p.x + x;
    this.bounds.min.z = p.z - z;
    this.bounds.max.z = p.z + z;
    return this;
  }
}

// Static boxes are indexed once per structure edit. Walk only overlapping
// branches for each run. Sort the small result by creation order so that a
// distant wall cannot change which of two nearby blocks the cable meets first.
class Branch {
  readonly bounds = new T.Box3();
  private left?: Branch;
  private right?: Branch;
  constructor(private items: Obstacle[]) {
    for (const o of items) this.bounds.union(o.bounds);
    if (items.length <= 8) return;
    const extent = this.bounds.getSize(new T.Vector3());
    const axis = extent.x >= extent.z ? "x" : "z";
    items.sort((a, b) => a.center[axis] - b.center[axis]);
    this.right = new Branch(items.splice(items.length >> 1));
    this.left = new Branch(items);
  }
  collect(box: T.Box3, out: Obstacle[]) {
    if (!this.bounds.intersectsBox(box)) return;
    if (this.left) {
      this.left.collect(box, out);
      this.right!.collect(box, out);
    } else for (const o of this.items) if (box.intersectsBox(o.bounds)) out.push(o);
  }
}
const order = (a: Obstacle, b: Obstacle) => a.order - b.order;
export class Obstacles {
  private index?: Branch;
  private geometry = -1;
  private zones = "";
  private results: Obstacle[] = [];
  nearby(bounds: T.Box3) {
    const out = this.results;
    out.length = 0;
    this.index?.collect(bounds, out);
    if (out.length > 1) out.sort(order);
    for (const o of this.moving) if (bounds.intersectsBox(o.bounds)) out.push(o);
    return out;
  }
  private moving: Obstacle[] = [];
  revision = 0;
  constructor(
    private b: Blockout,
    sites: Site[],
    pins: Map<number, T.Object3D>,
  ) {
    this.refresh(sites, pins);
  }
  refresh(sites: Site[], pins: Map<number, T.Object3D>) {
    const zones = JSON.stringify(this.b.state?.zones ?? []);
    if (this.index && this.geometry === this.b.structureRevision && this.zones === zones) return;
    this.zones = zones;
    this.geometry = this.b.structureRevision;
    const boxes: Obstacle[] = [];
    this.moving.length = 0;
    this.revision++;
    const b = this.b;
    b.fixedShapes((p, size, q) => boxes.push(new Obstacle().set(p, size, q)));
    for (const z of b.state?.zones ?? []) {
      if (!["boundary", "door", "portal"].includes(z.kind)) continue;
      boxes.push(
        new Obstacle().set(
          new T.Vector3(z.x, z.y + z.h / 2, z.z).multiplyScalar(0.001),
          new T.Vector3(z.w, z.h, z.d).multiplyScalar(0.001),
          new T.Quaternion().setFromAxisAngle(up, (z.yaw * Math.PI) / 180),
        ),
      );
    }
    boxes.forEach((o, i) => (o.order = i));
    this.index = new Branch(boxes);
    for (const [i, s] of sites.entries())
      if (s.kind === "Gate" || s.kind === "Lift") {
        const pin = pins.get(i);
        const box = new Obstacle(i).set(
          pin?.position ?? new T.Vector3(s.x, s.y, s.z).multiplyScalar(0.001),
          new T.Vector3(s.w, s.h, s.d).multiplyScalar(0.001),
          pin?.quaternion ?? new T.Quaternion().setFromAxisAngle(up, (s.yaw * Math.PI) / 180),
        );
        this.moving.push(box);
      }
  }
  // Limit a slack cable's droop at each solid it crosses. Use the maximum
  // of the parabola within that interval, including between rendered joints.
  sag(start: T.Vector3, end: T.Vector3, s: Site, r: number) {
    let limit = Infinity;
    bounds.makeEmpty().expandByPoint(start).expandByPoint(end).expandByScalar(r);
    bounds.min.y = -Infinity;
    for (const o of this.nearby(bounds)) {
      if (o.id >= 0 && (o.id + 1 === s.pinA || o.id + 1 === s.pinB)) continue;
      a.subVectors(start, o.center).applyQuaternion(o.inverse);
      b.subVectors(end, o.center).applyQuaternion(o.inverse);
      let lo = 0,
        hi = 1;
      for (const k of horizontal) {
        const d = b[k] - a[k],
          h = o.half[k] + r;
        if (Math.abs(d) < 1e-7) {
          if (Math.abs(a[k]) > h) hi = -1;
          continue;
        }
        const u = (-h - a[k]) / d,
          v = (h - a[k]) / d;
        lo = Math.max(lo, Math.min(u, v));
        hi = Math.min(hi, Math.max(u, v));
      }
      if (hi < lo) continue;
      const dy = b.y - a.y;
      const gap = a.y + Math.min(lo * dy, hi * dy) - o.half.y - r;
      if (gap < 0) continue;
      const t = T.MathUtils.clamp(0.5, lo, hi);
      limit = Math.min(limit, gap / Math.max(0.0001, 4 * t * (1 - t)));
    }
    return limit;
  }
  update(pins: Map<number, T.Object3D>) {
    for (const box of this.moving) {
      const p = pins.get(box.id);
      if (!p || (box.center.equals(p.position) && box.rotation.equals(p.quaternion) && box.half.lengthSq())) continue;
      box.set(p.position, p.scale, p.quaternion);
      this.revision++;
    }
  }
}

// Each run is still drawn with its original segment budget. At most two
// pairs of extra bends on a run, no physics bodies for individual links.
const a = new T.Vector3(),
  b = new T.Vector3(),
  half = new T.Vector3();
const corner = new T.Vector3(),
  exit = new T.Vector3(),
  bestA = new T.Vector3(),
  bestB = new T.Vector3();
const bounds = new T.Box3();
const axes = ["x", "y", "z"] as const;
const horizontal = ["x", "z"] as const;

// Slab intersection in the brush frame. Anchors embedded in a support
// belong to that support and must be allowed to exit it.
function hit(p: T.Vector3, q: T.Vector3) {
  let lo = 0,
    hi = 1;
  for (const axis of axes) {
    const d = q[axis] - p[axis],
      v = p[axis],
      r = half[axis];
    if (Math.abs(d) < 1e-7) {
      if (Math.abs(v) >= r) return false;
      continue;
    }
    const u = (-r - v) / d,
      w = (r - v) / d;
    lo = Math.max(lo, Math.min(u, w));
    hi = Math.min(hi, Math.max(u, w));
    if (lo >= hi) return false;
  }
  return lo > 1e-5 && hi < 1 - 1e-5;
}
function bend(start: T.Vector3, end: T.Vector3, o: Obstacle, r: number) {
  half.copy(o.half).addScalar(r);
  a.subVectors(start, o.center).applyQuaternion(o.inverse);
  b.subVectors(end, o.center).applyQuaternion(o.inverse);
  if (!hit(a, b)) return false;
  let best = Infinity;
  // Try the rim above the beam, then either side. In the third axis
  // interpolate the crossing so a diagonal approach doesn't snap to center.
  for (const side of axes) {
    for (const across of axes) {
      if (side === across) continue;
      const delta = b[across] - a[across];
      if (Math.abs(delta) < 1e-6) continue;
      const edge = (half[across] + 0.008) * Math.sign(delta);
      const t0 = T.MathUtils.clamp((-edge - a[across]) / delta, 0, 1);
      const t1 = T.MathUtils.clamp((edge - a[across]) / delta, 0, 1);
      for (const sign of [1, -1]) {
        if (side === "y" && sign < 0 && a.y + b.y >= 0) continue;
        corner.lerpVectors(a, b, t0);
        exit.lerpVectors(a, b, t1);
        corner[side] = exit[side] = sign * (half[side] + 0.008);
        if (hit(a, corner) || hit(exit, b)) continue;
        const d = a.distanceTo(corner) + corner.distanceTo(exit) + exit.distanceTo(b);
        if (d >= best) continue;
        best = d;
        bestA.copy(corner);
        bestB.copy(exit);
      }
    }
  }
  if (!Number.isFinite(best)) return false;
  bestA.applyQuaternion(o.rotation).add(o.center);
  bestB.applyQuaternion(o.rotation).add(o.center);
  return true;
}

export class Run {
  readonly points = Array.from({ length: 6 }, () => new T.Vector3());
  count = 2;
  length = 0;
  sag = Infinity;
  // Extra contacts share the render budget with ordinary sag. Short runs
  // above obstacles stay straight so they cannot sag back into a beam.
  solve(p: T.Vector3, q: T.Vector3, obstacles: Obstacles | undefined, s: Site, limit = 6) {
    const points = this.points;
    this.count = 2;
    points[0].copy(p);
    points[1].copy(q);
    const r = (s.gauge ?? 22) * 0.0005;
    if (obstacles) {
      for (let i = 0; i < this.count - 1 && this.count < limit; i++) {
        const x = points[i],
          y = points[i + 1];
        bounds.makeEmpty().expandByPoint(x).expandByPoint(y).expandByScalar(r);
        for (const o of obstacles.nearby(bounds)) {
          if (o.id >= 0 && (o.id + 1 === s.pinA || o.id + 1 === s.pinB)) continue;
          if (!bend(x, y, o, r)) continue;
          for (let j = this.count - 1; j > i; j--) points[j + 2].copy(points[j]);
          points[i + 1].copy(bestA);
          points[i + 2].copy(bestB);
          this.count += 2;
          i--;
          break;
        }
      }
    }
    this.sag = this.count > 2 ? 0 : (obstacles?.sag(p, q, s, r) ?? Infinity);
    this.length = 0;
    for (let i = 1; i < this.count; i++) this.length += points[i].distanceTo(points[i - 1]);
  }
}
