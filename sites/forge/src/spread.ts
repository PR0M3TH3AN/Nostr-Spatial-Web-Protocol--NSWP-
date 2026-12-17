import * as T from "three";
import type { FireSurfaces } from "./fire-surfaces.js";
import type { Site } from "./fx-data.js";

export function contains(s: Site, p: T.Vector3) {
  const a = (s.yaw * Math.PI) / 180,
    dx = p.x * 1000 - s.x,
    dz = p.z * 1000 - s.z;
  const x = ((Math.cos(a) * dx - Math.sin(a) * dz) * 2) / s.w,
    z = ((Math.sin(a) * dx + Math.cos(a) * dz) * 2) / s.d,
    y = ((p.y * 1000 - s.y) * 2) / s.h;
  if (Math.abs(y) > 1) return false;
  return s.shape === "Sphere"
    ? x * x + y * y + z * z <= 1
    : s.shape === "Cylinder"
      ? x * x + z * z <= 1
      : Math.max(Math.abs(x), Math.abs(z)) <= 1;
}
export function maskTest(sites: Site[], signal: (channel: number) => boolean) {
  const masks = sites.filter((p) => p.kind === "Mask" && (!p.channel || signal(p.channel)));
  const keep = masks.filter((m) => m.inside),
    cut = masks.filter((m) => !m.inside);
  return (p: T.Vector3) => (!keep.length || keep.some((s) => contains(s, p))) && !cut.some((s) => contains(s, p));
}
// Rasterize a narrow stroke once per edit or gate change. Traverse from the ignition end
// using only four neighbours. Sparse cells cap work even for a stroke across the whole map.
type Cell = { point: T.Vector3; links: Cell[]; distance: number; seen: boolean };
export function wallNormal(angle: number) {
  const a = (angle * Math.PI) / 1800;
  return new T.Vector3(Math.sin(a), 0, Math.cos(a));
}
export function bakeStroke(s: Site, surface?: Pick<FireSurfaces, "project" | "blocked">) {
  const normal = s.wallAngle === undefined ? undefined : wallNormal(s.wallAngle);
  const along = normal ? new T.Vector3(normal.z, 0, -normal.x) : undefined;
  const axis = normal ? 1 : 2;
  const radius = s.w * 0.0005,
    step = Math.max(0.16, radius / 5);
  const cells = new Map<number, Cell>();
  const visited = new Set<number>();
  const path = [[0, 0, 0], ...(s.path ?? [])];
  const key = (i: number, j: number) => i * 4096 + j;
  const seed = new T.Vector3(s.x, s.y, s.z).multiplyScalar(0.001);
  if (surface && !surface.project(seed, normal)) return [];
  const origin: Cell = { point: seed, links: [], distance: 0, seen: false };
  cells.set(0, origin);
  visited.add(0);
  let budget = 16000;
  outer: for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(i - 1, 0)],
      b = path[i];
    const length = Math.max(1, Math.ceil((Math.hypot(a[0] - b[0], a[axis] - b[axis]) * 0.001) / step));
    for (let j = 0; j <= length; j++) {
      const x = (a[0] + ((b[0] - a[0]) * j) / length) * 0.001,
        z = (a[axis] + ((b[axis] - a[axis]) * j) / length) * 0.001;
      const y = (a[1] + ((b[1] - a[1]) * j) / length) * 0.001;
      const r = Math.ceil(radius / step);
      for (let u = -r; u <= r; u++)
        for (let v = -r; v <= r; v++) {
          if (--budget <= 0 || visited.size >= (s.support || s.studioFace ? 256 : 2048)) break outer;
          const ix = Math.round(x / step) + u,
            iz = Math.round(z / step) + v,
            id = key(ix, iz);
          if (visited.has(id) || Math.hypot(ix * step - x, iz * step - z) > radius) continue;
          visited.add(id);
          const p = seed.clone();
          if (along) {
            p.addScaledVector(along, ix * step);
            p.y += iz * step;
          } else {
            p.x += ix * step;
            p.z += iz * step;
            p.y = s.y * 0.001 + y;
          }
          if (!surface || surface.project(p, normal)) cells.set(id, { point: p, links: [], distance: 0, seen: false });
        }
    }
  }
  const mid = new T.Vector3();
  for (const [id, a] of cells)
    for (const dir of [1, 4096]) {
      const b = cells.get(id + dir);
      if (!b || Math.abs(b.point.y - a.point.y) > Math.max(0.45, step * 1.5)) continue;
      if (surface) {
        mid.lerpVectors(a.point, b.point, 0.5);
        const y = mid.y;
        if (!surface.project(mid, normal) || Math.abs(y - mid.y) > 0.16 || surface.blocked(a.point, b.point)) continue;
      }
      a.links.push(b);
      b.links.push(a);
    }
  return [...cells.values()];
}

// Mask changes only traverse the precomputed graph. No mesh queries in this path.
export function connected(cells: Cell[], accept: (p: T.Vector3) => boolean) {
  if (!cells.length || !accept(cells[0].point)) return [];
  for (const cell of cells) cell.seen = false;
  const start = cells[0],
    queue = [start],
    mid = new T.Vector3();
  start.seen = true;
  start.distance = 0;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const next of cell.links) {
      if (next.seen || !accept(next.point) || !accept(mid.lerpVectors(cell.point, next.point, 0.5))) continue;
      next.seen = true;
      next.distance = cell.distance + cell.point.distanceTo(next.point);
      queue.push(next);
    }
  }
  // On uneven ground a shorter route in grid steps can cover more metres.
  return queue.sort((a, b) => a.distance - b.distance);
}
export function spread(s: Site, accept: (p: T.Vector3) => boolean) {
  return connected(bakeStroke(s), accept);
}
