// Whether something in a room can be seen from outside it: only through a door, a window or a gap in its walls. Where those are
// is found out once, from the walls themselves. When in doubt it says yes: a door counts as open.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import { touches } from "./voxel/shapes.js";

type Axis = "x" | "y" | "z";
/** A hole in one side of the room, as a rectangle with some room to spare. */
export type Opening = { axis: Axis; at: number; min: T.Vector3; max: T.Vector3 };
const step = .1, behind = .06;

/** `inside`: the room without its walls. */
export function roomOpenings(inside: T.Box3, { parts, plans }: Blockout["roomGeometry"]): Opening[] {
  const near = inside.clone().expandByScalar(behind + .02), at = new T.Box3(), p = new T.Vector3(), out: Opening[] = [];
  const walls = parts.filter((w) => !w.sliding && at.copy(w.box).applyMatrix4(plans[w.index]!.matrix).intersectsBox(near)).map((w) => ({ box: w.box, into: plans[w.index]!.matrix.clone().invert() }));
  const shapes = plans.flatMap(({ shapes = [], inverse }) => shapes.map(({ shape }) => ({ shape, into: inverse })));
  const solid = (q: T.Vector3) => walls.some((w) => w.box.containsPoint(p.copy(q).applyMatrix4(w.into))) ||
    shapes.some(({ shape, into }) => { p.copy(q).applyMatrix4(into); return touches(shape, [p.x, p.y, p.z], 0); });
  for (const axis of ["x", "y", "z"] as const) for (const far of [false, true]) {
    const [u, v] = (["x", "y", "z"] as const).filter((a) => a !== axis) as [Axis, Axis], plane = far ? inside.max[axis] + behind : inside.min[axis] - behind;
    const nu = Math.ceil((inside.max[u] - inside.min[u]) / step), nv = Math.ceil((inside.max[v] - inside.min[v]) / step), q = new T.Vector3();
    const place = (i: number, j: number) => { q[axis] = plane; q[u] = inside.min[u] + (i + .5) * step; q[v] = inside.min[v] + (j + .5) * step; return q; };
    const open = Array.from({ length: nu * nv }, (_, k) => !solid(place(k % nu, Math.floor(k / nu))));
    for (let k = 0; k < open.length; k++) {
      if (!open[k]) continue;
      const hole: Opening = { axis, at: plane, min: new T.Vector3(Infinity, Infinity, Infinity), max: new T.Vector3(-Infinity, -Infinity, -Infinity) }, todo = [k];
      open[k] = false;
      while (todo.length) {
        const c = todo.pop()!, i = c % nu, j = Math.floor(c / nu);
        hole.min.min(place(i, j)); hole.max.max(q);
        for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) if (x >= 0 && y >= 0 && x < nu && y < nv && open[y * nu + x]) { open[y * nu + x] = false; todo.push(y * nu + x); }
      }
      hole.min.subScalar(step); hole.max.addScalar(step);
      out.push(hole);
    }
  }
  return out;
}

/** Whether a ball in the room may be seen from the eye. */
export class RoomSight {
  private readonly holes: Opening[];
  private readonly here: T.Box3;
  constructor(inside: T.Box3, walls: Blockout["roomGeometry"]) { this.holes = roomOpenings(inside, walls); this.here = inside.clone().expandByScalar(.5); }
  get openings(): readonly Opening[] { return this.holes; }
  sees(eye: T.Vector3, middle: T.Vector3, radius: number) {
    if (this.here.containsPoint(eye)) return true;
    return this.holes.some((h) => {
      const from = eye[h.axis] - h.at, to = middle[h.axis] - h.at;
      if (from * to >= 0) return Math.abs(from) < .5;
      const t = from / (from - to);
      return (["x", "y", "z"] as const).every((a) => { if (a === h.axis) return true; const x = eye[a] + (middle[a] - eye[a]) * t; return x > h.min[a] - radius && x < h.max[a] + radius; });
    });
  }
}
