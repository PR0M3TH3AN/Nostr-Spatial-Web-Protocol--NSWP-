import {
  axis,
  dot,
  edge,
  length,
  mix,
  mul,
  num,
  sub,
  topology,
  vec,
  type Mesh,
  type Selection,
  type V,
} from "./core.js";
import { triangles } from "./inspect.js";

interface Branch {
  lo: V;
  hi: V;
  left?: Branch;
  right?: Branch;
  leaves?: number[];
}
export type PickMode = Selection["kind"] | "loop";
export type Hit = { at: V; distance: number; face: number; selection: Selection };

function segment(p: V, a: V, b: V) {
  const d = sub(b, a);
  return mix(a, b, Math.max(0, Math.min(1, dot(d, sub(p, a)) / (dot(d, d) || 1))));
}
// Closest point on a triangle or a ray crossing. Solve in its two
// tangent directions. Reuse the winning position for each query instead
// of allocating vectors for every corner of every candidate face.
function distanceToTriangle(p: V, d: V | null, a: V, b: V, c: V, limit: number, out: V) {
  const ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2];
  const vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2];
  const nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx;
  const px = p[0] - a[0],
    py = p[1] - a[1],
    pz = p[2] - a[2];
  const dx = d ? d[0] : nx,
    dy = d ? d[1] : ny,
    dz = d ? d[2] : nz;
  const denom = nx * dx + ny * dy + nz * dz;
  const dist = px * nx + py * ny + pz * nz;
  if (Math.abs(denom) > 1e-14) {
    const t = -dist / denom;
    if (d && (t < 0 || t > limit)) return Infinity;
    const x = px + t * dx,
      y = py + t * dy,
      z = pz + t * dz;
    const uu = ux * ux + uy * uy + uz * uz,
      vv = vx * vx + vy * vy + vz * vz,
      uv = ux * vx + uy * vy + uz * vz;
    const xu = x * ux + y * uy + z * uz,
      xv = x * vx + y * vy + z * vz;
    const det = uu * vv - uv * uv,
      s = xu * vv - xv * uv,
      r = xv * uu - xu * uv;
    if (det > 0 && s >= -det * 1e-10 && r >= -det * 1e-10 && s + r <= det * 1.0000000001) {
      const gap = d ? t : Math.abs(t) * Math.sqrt(denom);
      if (gap <= limit) {
        out[0] = a[0] + x;
        out[1] = a[1] + y;
        out[2] = a[2] + z;
        return gap;
      }
      return Infinity;
    }
  }
  if (d) return Infinity;
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const start = i === 0 ? a : i === 1 ? b : c,
      end = i === 0 ? b : i === 1 ? c : a;
    const x = end[0] - start[0],
      y = end[1] - start[1],
      z = end[2] - start[2];
    const rx = p[0] - start[0],
      ry = p[1] - start[1],
      rz = p[2] - start[2];
    const u = Math.max(0, Math.min(1, (rx * x + ry * y + rz * z) / (x * x + y * y + z * z || 1)));
    const gap = (rx - u * x) ** 2 + (ry - u * y) ** 2 + (rz - u * z) ** 2;
    if (gap <= limit * limit && gap < best) {
      best = gap;
      out[0] = start[0] + u * x;
      out[1] = start[1] + u * y;
      out[2] = start[2] + u * z;
    }
  }
  return Math.sqrt(best);
}

// Build once per committed cage, never in a pointer-move handler. Triangles
// are only an acceleration structure; picks return original polygon IDs.
export class PickIndex {
  private readonly root: Branch;
  private readonly following = new Map<number, number[]>();
  private readonly loops = new Map<number, number[]>();
  private loop(seed: number) {
    const hit = this.loops.get(seed);
    if (hit) return hit.slice();
    const result = new Set([seed]);
    for (const e of result) for (const next of this.following.get(e) ?? []) result.add(next);
    const ids = [...result];
    for (const e of ids) this.loops.set(e, ids);
    return ids.slice();
  }
  constructor(private readonly mesh: Mesh) {
    const centers: V[] = [];
    // Pair opposite edges once at each ordinary vertex. Terminate at
    // poles. On an open border follow the two boundary edges instead.
    const { star, sides } = topology(mesh);
    const connect = (a: number, b: number) => {
      const ns = this.following.get(a);
      if (ns) ns.push(b);
      else this.following.set(a, [b]);
    };
    for (const fan of star) {
      const es = [...fan],
        rim = es.filter((e) => sides.get(e)!.length === 1);
      if (rim.length === 2) {
        connect(rim[0], rim[1]);
        connect(rim[1], rim[0]);
      }
      if (es.length !== 4) continue;
      for (let i = 0; i < 4; i++)
        for (let j = i + 1; j < 4; j++) {
          const a = es[i],
            b = es[j],
            x = sides.get(a)!,
            y = sides.get(b)!;
          if (x.length !== 2 || y.length !== 2 || x.some((h) => y.some((k) => k.face === h.face))) continue;
          connect(a, b);
          connect(b, a);
        }
    }
    const ids: number[] = [];
    mesh.faces.forEach((f, i) => {
      if (!f) return;
      ids.push(i);
      const sum: V = [0, 0, 0];
      for (const a of f.v) for (let j = 0; j < 3; j++) sum[j] += mesh.points[a]![j];
      centers[i] = mul(sum, 1 / f.v.length);
      if (f.v.length > 3) this.splits.set(i, triangles(mesh, f.v));
    });
    function split(group: number[]): Branch {
      const lo: V = [Infinity, Infinity, Infinity],
        hi: V = [-Infinity, -Infinity, -Infinity];
      for (const i of group)
        for (const id of mesh.faces[i]!.v) {
          const p = mesh.points[id]!;
          for (let j = 0; j < 3; j++) {
            if (p[j] < lo[j]) lo[j] = p[j];
            if (p[j] > hi[j]) hi[j] = p[j];
          }
        }
      if (group.length <= 6) return { lo, hi, leaves: group };
      const ext = sub(hi, lo),
        a = ext.indexOf(Math.max(...ext)),
        mid = (hi[a] + lo[a]) * 0.5;
      let l: number[] = [],
        r: number[] = [];
      for (const i of group) (centers[i][a] < mid ? l : r).push(i);
      if (Math.min(l.length, r.length) < group.length / 8) {
        group.sort((i, j) => centers[i][a] - centers[j][a]);
        l = group.slice(0, group.length >> 1);
        r = group.slice(group.length >> 1);
      }
      return { lo, hi, left: split(l), right: split(r) };
    }
    this.root = split(ids);
  }
  private readonly splits = new Map<number, number[][]>();
  ray(origin: V, direction: V, mode: PickMode = "face", reach = 100000) {
    return this.find(vec(origin), axis(direction), mode, num(reach, 0));
  }
  touch(at: V, radius: number, mode: PickMode = "face") {
    return this.find(vec(at), null, mode, num(radius, 0));
  }
  private find(p: V, d: V | null, mode: PickMode, reach: number): Hit | undefined {
    const m = this.mesh;
    let best = reach,
      face = -1,
      at: V = [0, 0, 0];
    const visit = (b: Branch) => {
      let near = 0,
        far = best;
      for (let a = 0; a < 3; a++) {
        const l = b.lo[a] - p[a],
          h = b.hi[a] - p[a];
        if (!d) {
          if (l > best || h < -best) return;
        } else if (d[a] === 0) {
          if (l > 0 || h < 0) return;
        } else {
          const u = l / d[a],
            v = h / d[a];
          near = Math.max(near, Math.min(u, v));
          far = Math.min(far, Math.max(u, v));
          if (near > far) return;
        }
      }
      if (!b.leaves) {
        visit(b.left!);
        visit(b.right!);
        return;
      }
      for (const id of b.leaves)
        for (const [i, j, k] of this.splits.get(id) ?? [m.faces[id]!.v]) {
          const a = m.points[i]!,
            b = m.points[j]!,
            c = m.points[k]!;
          const gap = distanceToTriangle(p, d, a, b, c, best, at);
          if (gap <= best) {
            face = id;
            best = gap;
          }
        }
    };
    visit(this.root);
    if (face < 0) return;
    let selection: Selection = { kind: "face", ids: [face] };
    if (mode !== "face") {
      const v = m.faces[face]!.v;
      let id = -1,
        min = Infinity;
      for (let i = 0; i < v.length; i++) {
        const a = v[i],
          b = v[(i + 1) % v.length],
          q = m.points[a]!;
        const dist = length(sub(at, mode === "point" ? q : segment(at, q, m.points[b]!)));
        if (dist < min) {
          min = dist;
          id = mode === "point" ? a : edge(a, b);
        }
      }
      selection = mode === "loop" ? { kind: "edge", ids: this.loop(id) } : { kind: mode, ids: [id] };
    }
    return { at, distance: best, face, selection };
  }
}
