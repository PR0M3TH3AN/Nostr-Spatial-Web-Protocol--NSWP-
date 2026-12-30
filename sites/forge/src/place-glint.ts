// A convex opening around the clear ray from a lamp to a room. For each
// structural box find a plane that keeps the ray and excludes the box.
// A point on the lamp's side of every plane sees the lamp along the WHOLE
// segment. A second opening elsewhere in the same wall may be left out.
import type { RoomXYZ } from "./room-depth.js";
import { holdsLamp, type boxTracer } from "./room-share-bake.js";

type Box = Parameters<typeof boxTracer>[0][number];
type Plane = [number, number, number, number];
const pad = .0005;
export const maxPlanes = 12;

export function glintOpening(boxes: readonly Box[], lamp: RoomXYZ, min: RoomXYZ, max: RoomXYZ, ray: RoomXYZ): Plane[] | undefined {
  // In lamp coordinates. The receiver must lie in this room.
  const lo = min.map((v,k) => v - lamp[k]!), hi = max.map((v,k) => v - lamp[k]!);
  const centre = lo.map((v,k) => .5 * (v + hi[k]!));
  const half = lo.map((v,k) => .5 * (hi[k]! - v));
  // Prefer a passage that also reaches a wet floor under the reference ray.
  const floor = [ray[0], lo[1]! + .05, ray[2]];
  const planes = new Map<number, Plane>();
  for (const b of boxes) {
    if (holdsLamp(b, lamp)) continue;
    // A rotated box's envelope errs on the side of shadow.
    const p = [b.x-lamp[0], b.y-lamp[1], b.z-lamp[2]];
    const r = [Math.abs(b.c)*b.w + Math.abs(b.s)*b.d, b.h, Math.abs(b.s)*b.w + Math.abs(b.c)*b.d];
    // No segment to this room goes beyond its hull with the bulb.
    if (p.some((v,k) => v-r[k]! > Math.max(0,hi[k]!)+pad || v+r[k]! < Math.min(0,lo[k]!)-pad)) continue;
    let choice: Plane | undefined, slot = -1, best = -Infinity;
    // Separating axes for a segment and a box: three face normals, and
    // the cross product of the ray with each of the three edge directions.
    // Prefer to cut off as little of the room as possible. The axes are the
    // same for all boxes, so only the tightest plane each way is needed.
    for (let k = 0; k < 6; k++) {
      const i = k%3, j = (i+1)%3;
      let u = k < 3 ? 1 : ray[j]!, v = k < 3 ? 0 : -ray[i]!;
      const len = Math.hypot(u,v);
      if (!len) continue;
      u /= len; v /= len;
      const dot = u*p[i]! + v*p[j]!, sign = dot < 0 ? -1 : 1;
      const limit = Math.abs(dot) - Math.abs(u)*r[i]! - Math.abs(v)*r[j]! - pad;
      if (limit <= 0) continue;
      u *= sign; v *= sign;
      if (limit <= u*ray[i]! + v*ray[j]!) continue;
      const extent = Math.abs(u)*half[i]! + Math.abs(v)*half[j]!;
      const kept = (limit - u*centre[i]! - v*centre[j]!) / extent + (u*floor[i]! + v*floor[j]! <= limit ? 2 : 0);
      if (kept <= best) continue;
      best = kept; slot = 2*k + Number(sign < 0);
      choice = [0,0,0,limit]; choice[i] = u; choice[j] = v;
    }
    if (!choice) return; // no safe beam
    if (choice[3] < (planes.get(slot)?.[3] ?? Infinity)) planes.set(slot,choice);
  }
  return Array.from(planes.values()).filter(q =>
    q[0]*(q[0]>0?hi[0]!:lo[0]!) + q[1]*(q[1]>0?hi[1]!:lo[1]!) + q[2]*(q[2]>0?hi[2]!:lo[2]!) > q[3]);
}
