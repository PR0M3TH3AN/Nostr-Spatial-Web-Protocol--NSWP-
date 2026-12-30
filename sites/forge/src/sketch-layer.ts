import { registerWireTiers } from "./editor-preview.js";
import { emptyAtFirst, shaped } from "./first-shaders.js";
import * as T from "three";
import { radians, toPlan } from "./voxel/frame.js";
import type { ShapePart } from "./voxel/architecture.js";
import type { Spot } from "./voxel/shapes.js";
import { contains, isStrip, solids, worldPoint, type Point } from "./voxel/sketch.js";
import { roofHeight, type Block } from "./voxel/studio.js";

import { surfaceKind } from "./finishes.js";
import { RoomSkins, type SkinRows } from "./skin-draw.js";
const triangulate = (rim: Point[]) =>
  T.ShapeUtils.triangulateShape(
    rim.map((p) => new T.Vector2(...p)),
    [],
  );
export type Cell = { peak?: number; levels?: number[]; thickness: number; rim: Point[]; bounds: T.Box3; support: boolean };
type Range = {
  index: number;
  bounds: T.Box3;
  first: number;
  end: number;
  trim: number;
  roof: number;
  trimmed: boolean;
  keepTrim: boolean;
  cells: Cell[];
  /** Shapes: where they face up one can stand. */
  solid?: true;
};
const up = new T.Vector3(0, 1, 0);
const down = new T.Vector3(0, -1, 0);
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  hit = new T.Vector3();
const normal = new T.Vector3(), facing = new T.Vector3();
const stone = new T.Color(0x817769);

// One pooled, indexed batch per layer. Only rebuild the preview during a drag.
// Flat normals on the caps, continuous side normals around rounded bends.
export class SketchLayer {
  private readonly geometry = new T.BufferGeometry();
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>;
  private vertices = 0;
  private indices = 0;
  private capacity = 0;
  private readonly groups: Range[] = [];
  private hidden: number[] = [];
  private source?: Uint32Array;
  private inside = false;
  get hasRoof() {
    return this.groups.some((g) => g.roof < g.end);
  }
  cutaway(hide: boolean) {
    if (this.inside === hide) return;
    this.inside = hide;
    this.repack();
  }
  viewer(eye: T.Vector3) {
    let changed = false;
    for (const g of this.groups) {
      if (g.keepTrim || g.trim === g.roof) continue;
      const trimmed = g.bounds.distanceToPoint(eye) > (g.trimmed ? 41 : 48);
      if (trimmed === g.trimmed) continue;
      g.trimmed = trimmed;
      changed = true;
    }
    if (changed) this.repack();
  }
  // Preserve one full index list for aiming, even while moving a building.
  // Only the visible sections enter the GPU index buffer.
  private repack() {
    if (!this.source) return;
    const ix = this.geometry.index!;
    let count = 0;
    for (const g of this.groups) {
      if (this.hidden.includes(g.index)) continue;
      const end = g.trimmed ? g.trim : g.roof;
      ix.array.set(this.source.subarray(g.first, end), count);
      count += end - g.first;
      if (!this.inside && g.end > g.roof) {
        ix.array.set(this.source.subarray(g.roof, g.end), count);
        count += g.end - g.roof;
      }
    }
    this.geometry.setDrawRange(0, count);
    ix.clearUpdateRanges();
    if (count) ix.addUpdateRange(0, count);
    ix.needsUpdate = true;
  }
  private finishKind = 0;
  /** Set for a world with materials on single walls: then every corner says which row of the table it takes. */
  rows?: SkinRows;
  private row = 0;
  /** Set for a world with shapes (shapes.ts): then every corner says where it lies in the pattern. */
  laid = false;
  private lay?: readonly [number, number, number, number];
  private readonly color = new T.Color();
  constructor(private preview = false, measured?: T.MeshLambertMaterial) {
    const material = preview
      ? new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: T.DoubleSide })
      : (measured ?? new T.MeshLambertMaterial());
    material.vertexColors = true;
    material.side = T.DoubleSide;
    material.forceSinglePass = true;
    material.color.setHex(0xffffff);
    this.mesh = new T.Mesh(this.geometry, material);
    if (!preview) registerWireTiers(this.mesh,paint=>{
      if (!this.source) return;
      for (const g of this.groups) {
        const band = g.trimmed ? 2 : g.keepTrim || g.trim === g.roof ? 5 : 0;
        for (let i=g.first;i<g.end;i++) paint(this.source[i],band);
      }
    });
    this.mesh.visible = false;
    if (preview) this.mesh.renderOrder = 4;
    else emptyAtFirst(this.mesh);
  }
  reset() {
    this.hidden = [];
    this.source = undefined;
    this.vertices = this.indices = this.groups.length = 0;
    this.mesh.visible = false;
  }
  private reserve(count: number) {
    if (this.capacity >= count) return;
    const n = Math.max(256, 2 ** Math.ceil(Math.log2(count)));
    const g = this.geometry;
    if (this.capacity) g.dispose();
    for (const name of ["position", "normal", "color"]) {
      const attr = new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage);
      if (this.vertices) attr.array.set(g.getAttribute(name).array);
      g.setAttribute(name, attr);
    }
    const kinds = new T.BufferAttribute(new Uint8Array(n), 1).setUsage(T.DynamicDrawUsage);
    if (this.vertices) kinds.array.set(g.getAttribute("finishKind").array);
    g.setAttribute("finishKind", kinds);
    if (this.rows || g.hasAttribute("skinRow")) this.reserveRows(n);
    if (this.laid || g.hasAttribute("lay")) this.reserveLay(n);
    const ix = new T.BufferAttribute(new Uint32Array(n * 3), 1).setUsage(T.DynamicDrawUsage);
    if (this.indices) ix.array.set(g.index!.array);
    g.setIndex(ix);
    this.capacity = n;
  }
  private reserveRows(n: number) {
    const old = this.geometry.getAttribute("skinRow"), rows = new T.BufferAttribute(new Uint16Array(n), 1).setUsage(T.DynamicDrawUsage);
    if (old) rows.array.set(old.array);
    this.geometry.setAttribute("skinRow", rows);
  }
  private reserveLay(n: number) {
    const old = this.geometry.getAttribute("lay"), lay = new T.BufferAttribute(new Float32Array(n * 4), 4).setUsage(T.DynamicDrawUsage);
    if (old) lay.array.set(old.array);
    this.geometry.setAttribute("lay", lay);
  }
  private vertex(p: Point, y: number, n: T.Vector3) {
    const i = this.vertices++,
      attrs = this.geometry.attributes;
    attrs.finishKind.setX(i, this.finishKind);
    if (this.rows) attrs.skinRow.setX(i, this.row);
    if (attrs.lay) { const q = this.lay; attrs.lay.setXYZW(i, q ? q[0] : p[0], q ? q[1] : y, q ? q[2] : p[1], q ? q[3] : 0); }
    attrs.position.setXYZ(i, p[0], y, p[1]);
    attrs.normal.setXYZ(i, n.x, n.y, n.z);
    attrs.color.setXYZ(i, this.color.r, this.color.g, this.color.b);
  }
  private tri(i: number, j: number, k: number) {
    const ix = this.geometry.index!.array;
    ix[this.indices++] = i;
    ix[this.indices++] = j;
    ix[this.indices++] = k;
  }
  // Split each ear at the same ridge. Clipping triangles (not the entire
  // contour) keeps both arms of a U and every re-entrant corner independent.
  private pitched(block: Block, outline: Point[], lo: number, rise: number) {
    const rim: Point[] = outline.map(([x, z]) => [x / 1000, z / 1000]);
    const projected = (p: Point): Point => {
      if (!block.frame) return p;
      const q = toPlan(block.frame, p[0] * 1000, p[1] * 1000);
      return [q.x / 1000, q.z / 1000];
    };
    const xs = rim.map((p) => p[0]),
      zs = rim.map((p) => p[1]);
    const span = (v: number[]) => Math.max(...v) - Math.min(...v);
    const axis = span(xs) < span(zs) || (block.roofStyle && span(xs) === span(zs)) ? 0 : 1,
      values = axis ? zs : xs;
    const half = span(values) / 2,
      mid = Math.min(...values) + half;
    // Match the instanced room profiles. Clip each triangle against the
    // other roof planes so a clipped corner never fills a concave courtyard.
    const cross = (p: Point) => (p[axis] - mid) / half;
    const planes = block.roofStyle === "shed"
      ? [(p: Point) => (1 + cross(p)) / 2]
      : [(p: Point) => 1 + cross(p), (p: Point) => 1 - cross(p)];
    if (block.roofStyle === "hip") {
      const along = axis ? xs : zs, low = Math.min(...along), high = Math.max(...along);
      const run = .27 * (high - low);
      planes.push(p => (p[1-axis] - low) / run, p => (high - p[1-axis]) / run);
    }
    const height = (p: Point) => lo + rise * Math.min(...planes.map(fn=>fn(p)));
    const face = (p: Point, q: Point, r: Point, yp = height(p), yq = height(q), yr = height(r)) => {
      p = projected(p);
      q = projected(q);
      r = projected(r);
      a.set(q[0] - p[0], yq - yp, q[1] - p[1]);
      b.set(r[0] - p[0], yr - yp, r[1] - p[1]);
      normal.crossVectors(a, b);
      if (normal.lengthSq() < 1e-16) return;
      normal.normalize();
      const v = this.vertices;
      this.reserve(v + 3);
      this.vertex(p, yp, normal);
      this.vertex(q, yq, normal);
      this.vertex(r, yr, normal);
      this.tri(v, v + 1, v + 2);
    };
    const facets = (points: Point[], emit: (part:Point[])=>void) => {
      for (const plane of planes) {
        let poly = points;
        for (const other of planes) {
          if (other === plane || !poly.length) continue;
          const next: Point[] = [];
          const segment = points.length === 2;
          for (let i = 0; i < poly.length; i++) {
            const p = poly[i], q = poly[(i+1)%poly.length];
            const u = other(p)-plane(p), v = other(q)-plane(q);
            if (u >= 0) next.push(p);
            if (u*v < 0 && (!segment || i===0)) {
              const t = u/(u-v);
              next.push([p[0]+t*(q[0]-p[0]), p[1]+t*(q[1]-p[1])]);
            }
          }
          poly = next;
        }
        if (poly.length >= points.length) emit(poly);
      }
    };
    for (const [i,j,k] of triangulate(rim)) {
      facets([rim[k],rim[j],rim[i]], poly => {
        for (let n=2; n<poly.length; n++) face(poly[0],poly[n-1],poly[n]);
      });
    }
    for (let i=0; i<rim.length; i++) {
      facets([rim[i],rim[(i+1)%rim.length]], ([p,q]) => {
        face(p, q, p, lo, lo, height(p));
        face(p, q, q, height(p), lo, height(q));
      });
    }
  }
  add(block: Block, index: number, color: number, accent = color) {
    const cells: Cell[] = [],
      bounds = new T.Box3();
    const first = this.indices;
    if (this.rows && this.capacity && !this.geometry.hasAttribute("skinRow")) this.reserveRows(this.capacity);
    if (this.laid && this.capacity && !this.geometry.hasAttribute("lay")) this.reserveLay(this.capacity);
    const skins = this.rows && (block.skins || block.look) ? new RoomSkins(block, this.rows) : undefined;
    let trim: number | undefined, roof: number | undefined;
    const strip = isStrip(block),
      list = solids(block);
    const detail = (s: (typeof list)[number]) => s.role === "trim" || s.role === "band";
    if (block.trim)
      list.sort((a, b) => Number(detail(a)) - Number(detail(b)) + 2 * (Number(a.role === "roof") - Number(b.role === "roof")));
    for (let k = 0; k < list.length; k++) {
      const solid = list[k];
      const cap = solid.role === "roof",
        decor = detail(solid);
      if (cap) roof = this.indices;
      if (decor) trim ??= this.indices;
      const glow = solid.role === "band" && block.profile === "tower";
      this.color.setHex(decor || cap ? accent : color);
      if (block.profile && decor && !glow) this.color.multiplyScalar(block.profile === "timber" ? 0.42 : 0.73);
      if (block.profile && solid.role === "foundation") this.color.multiplyScalar(0.72);
      if (cap && block.profile === "timber") this.color.multiplyScalar(0.82);
      this.finishKind = surfaceKind(block, decor, glow, cap)+(block.finish==="orange"?8:0);
      if (block.profile && (solid.role === "foundation" || solid.role === "step")) {
        this.finishKind = block.profile === "timber" || block.profile === "civic" ? 4 : 5;
        this.color.lerp(stone, 0.48);
      }
      const rim = solid.rim.map((p) => {
        const [x, z] = worldPoint(block, p);
        return [x / 1000, z / 1000] as Point;
      });
      const lo = solid.bottom / 1000,
        hi = solid.top / 1000,
        box = new T.Box3();
      for (const p of rim) box.expandByPoint(a.set(p[0], lo, p[1]));
      box.max.y = hi;
      const levels = solid.levels?.map((v) => v / 1000),
        thickness = block.h / 1000;
      if (!decor) cells.push({ rim, bounds: box, support: solid.support, levels, thickness });
      bounds.union(box);
      const n = rim.length,
        base = this.vertices;
      this.reserve(base + n * 6);
      const clockwise =
        rim.reduce((s, p, i) => {
          const q = rim[(i + 1) % n];
          return s + p[0] * q[1] - p[1] * q[0];
        }, 0) < 0;
      const floor = (solid.support && !strip) || cap;
      const rise = cap ? (roofHeight(block) - 180) / 1000 : 0;
      // Top faces must wind clockwise in XZ. Earcut returns the opposite.
      const top = (i: number) => (levels ? levels[i] : hi);
      const bottom = (i: number) => (levels ? levels[i] - thickness : lo);
      this.row = skins?.cap(solid, true) ?? 0;
      for (let i = 0; i < n; i++) this.vertex(rim[i], top(i), up);
      this.row = skins?.cap(solid, false) ?? 0;
      for (let i = 0; i < n; i++) this.vertex(rim[i], bottom(i), down);
      this.row = 0;
      if (floor) {
        for (const [i, j, l] of triangulate(rim)) {
          if (!rise) this.tri(base + l, base + j, base + i);
          this.tri(base + n + i, base + n + j, base + n + l);
        }
      } else {
        for (let j = 1; j < n - 1; j++) {
          const i = clockwise ? j : j + 1,
            l = clockwise ? j + 1 : j;
          this.tri(base, base + i, base + l);
          this.tri(base + n, base + n + l, base + n + i);
        }
      }
      for (let i = 0; i < n; i++) {
        // Shared sections in a strip have no interior end caps.
        if (strip && ((i === 1 && k < list.length - 1) || (i === 3 && k > 0))) continue;
        const p = rim[i],
          q = rim[(i + 1) % n],
          v = this.vertices;
        normal
          .set(q[1] - p[1], 0, p[0] - q[0])
          .normalize()
          .multiplyScalar(clockwise ? -1 : 1);
        this.row = skins?.side(solid, normal.x, normal.z, solid.rim[i], solid.rim[(i + 1) % n]) ?? 0;
        const edge = (r: Point, k: number) => {
          if (strip && !(i % 2)) {
            const other = rim[3 - k];
            normal.set(r[0] - other[0], 0, r[1] - other[1]).normalize();
          }
          this.vertex(r, bottom(k), normal);
          this.vertex(r, top(k), normal);
        };
        edge(p, i);
        edge(q, (i + 1) % n);
        if (clockwise) {
          this.tri(v, v + 2, v + 1);
          this.tri(v + 1, v + 2, v + 3);
        } else {
          this.tri(v, v + 1, v + 2);
          this.tri(v + 1, v + 3, v + 2);
        }
      }
      this.row = 0;
      if (rise) {
        cells[cells.length - 1].peak = hi + rise;
        bounds.max.y = hi + rise;
        this.pitched(block, solid.rim, hi, rise);
      }
    }
    const group = {
      index,
      bounds,
      cells,
      first,
      end: this.indices,
      trimmed: false,
      keepTrim: block.profile === "tower",
      trim: trim ?? roof ?? this.indices,
      roof: roof ?? this.indices,
    };
    this.groups.push(group);

  }
  /** What stands in a rectangular room and isn't a box. Walking and shots ask the shapes themselves (Blockout), aiming asks these triangles. */
  addShapes(block: Block, index: number, list: readonly { part: ShapePart; kind: number; color: number; roof: boolean }[], skins?: RoomSkins) {
    if (this.rows && this.capacity && !this.geometry.hasAttribute("skinRow")) this.reserveRows(this.capacity);
    if (this.laid && this.capacity && !this.geometry.hasAttribute("lay")) this.reserveLay(this.capacity);
    const first = this.indices, bounds = new T.Box3(), turn = radians(block.frame), cos = Math.cos(turn), sin = Math.sin(turn), n = new T.Vector3(), q = new T.Vector3();
    const order = (p: (typeof list)[number]) => (p.roof ? 2 : p.part.detail ? 1 : 0);
    let trim: number | undefined, roof: number | undefined;
    for (const { part, kind, color, roof: cap } of [...list].sort((a, b) => order(a) - order(b))) {
      if (cap) roof ??= this.indices;
      else if (part.detail) trim ??= this.indices;
      this.color.setHex(color);
      this.finishKind = kind;
      for (const side of part.shape.sides) {
        const { rim, normal: [nx, ny, nz], soft, lay } = side, base = this.vertices;
        this.reserve(base + rim.length);
        this.row = this.rows && skins ? skins.shape(part, side) : 0;
        const way = Math.abs(nx) > .5 ? 2 : Math.abs(ny) > .5 ? 3 : 1;
        rim.forEach((p, i) => {
          const [x, z] = worldPoint(block, [p[0], p[2]]), [a, b, c] = soft?.[i] ?? side.normal, at: Point = [x / 1000, z / 1000];
          this.lay = lay ? [lay[i]![0] / 1000, lay[i]![1] / 1000, 0, 1] : [p[0] / 1000, p[1] / 1000, p[2] / 1000, way];
          this.vertex(at, p[1] / 1000, n.set(cos * a - sin * c, b, sin * a + cos * c));
          bounds.expandByPoint(q.set(at[0], p[1] / 1000, at[1]));
        });
        // Seen from outside its corners have to run to the left, whichever way the wall lies.
        const [o, s, t] = rim as [Spot, Spot, Spot], e = [s[0] - o[0], s[1] - o[1], s[2] - o[2]] as const, f = [t[0] - o[0], t[1] - o[1], t[2] - o[2]] as const;
        const left = (e[1] * f[2] - e[2] * f[1]) * nx + (e[2] * f[0] - e[0] * f[2]) * ny + (e[0] * f[1] - e[1] * f[0]) * nz > 0;
        for (let i = 2; i < rim.length; i++) this.tri(base, base + (left ? i - 1 : i), base + (left ? i : i - 1));
      }
      this.lay = undefined;
      this.row = 0;
    }
    this.groups.push({
      index, bounds, cells: [], first, end: this.indices, trimmed: false, keepTrim: false,
      trim: trim ?? roof ?? this.indices, roof: roof ?? this.indices, solid: true,
    });
  }
  finish() {
    const g = this.geometry;
    g.setDrawRange(0, this.indices);
    if (!this.indices) return;
    const box = (g.boundingBox ??= new T.Box3());
    box.makeEmpty();
    for (const group of this.groups) box.union(group.bounds);
    box.getBoundingSphere((g.boundingSphere ??= new T.Sphere()));
    for (const attr of [...Object.values(g.attributes), g.index!]) {
      if (!(attr instanceof T.BufferAttribute)) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr === g.index ? this.indices : this.vertices * attr.itemSize);
      attr.needsUpdate = true;
    }
    if (!this.preview || this.inside) {
      this.source = g.index!.array.slice(0, this.indices) as Uint32Array;
      if (this.inside) this.repack();
    }
    this.mesh.visible = true;
    shaped(this.mesh);
  }
  mask(...indices: number[]) {
    if (this.hidden.join() === indices.join()) return;
    this.hidden = indices;
    this.repack();
  }
  forEachSolid(add: (cell: Cell) => void) {
    for (const group of this.groups) for (const cell of group.cells) add(cell);
  }
  facets(add:(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>void) {
    if (!this.groups.length) return;
    const pos=this.geometry.attributes.position,ix=this.source??this.geometry.index!.array;
    for(const group of this.groups)for(let i=group.first;i<group.end;i+=3){
      if(i>=group.trim&&i<group.roof)continue;
      add(a.fromBufferAttribute(pos,ix[i]),b.fromBufferAttribute(pos,ix[i+1]),c.fromBufferAttribute(pos,ix[i+2]));
    }
  }
  floor(x: number, z: number, from: number, base: number, foot: number) {
    for (const group of this.groups) {
      if (!near(group.bounds, x, z, foot)) continue;
      for (const cell of group.cells) {
        if (!cell.support || !near(cell.bounds, x, z, foot) || !contains(cell.rim, x, z, foot)) continue;
        const y = surface(cell, x, z);
        if (y <= from && y > base) base = y;
      }
    }
    return base;
  }
  clear(x: number, y: number, z: number, top: number, foot: number) {
    for (const group of this.groups) {
      if (!near(group.bounds, x, z, foot)) continue;
      for (const cell of group.cells) {
        const box = cell.bounds;
        if (box.min.y >= top || box.max.y <= y || !near(box, x, z, foot) || !contains(cell.rim, x, z, foot)) continue;
        if (!cell.levels) return false;
        const at = surface(cell, x, z);
        if (at > y && at - cell.thickness < top) return false;
      }
    }
    return true;
  }
  aim(ray: T.Ray, best: number, out: T.Vector3,normal?:T.Vector3) {
    let picked: { index: number; support: boolean } | undefined;
    const pos = this.geometry.attributes.position;
    for (const group of this.groups) {
      if (!ray.intersectsBox(group.bounds)) continue;
      const ix = this.source ?? this.geometry.index!.array;
      const end = this.inside ? group.trim : group.end;
      for (let i = group.first; i < end; i += 3) {
        if (i === group.trim && group.trim < group.roof) {
          i = group.roof;
          if (i >= end) break;
        }
        a.fromBufferAttribute(pos, ix[i]);
        b.fromBufferAttribute(pos, ix[i + 1]);
        c.fromBufferAttribute(pos, ix[i + 2]);
        if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
        const d = ray.origin.distanceToSquared(hit);
        if (d > best) continue;
        best = d;
        out.copy(hit);
        if(normal){
          T.Triangle.getNormal(a,b,c,normal);
          if(normal.dot(ray.direction)>0)normal.negate();
        }
        picked = {
          index: group.index,
          support: group.solid ? T.Triangle.getNormal(a, b, c, facing).y > .7 : group.cells.some(
            (cell) =>
              cell.support && near(cell.bounds, hit.x, hit.z, 0.00001) && Math.abs(surface(cell, hit.x, hit.z) - hit.y) < 0.00001,
          ),
        };
      }
    }
    return picked;
  }
}
// Both top triangles of a trail share the 0–2 diagonal used by the mesh.
export function surface(cell: Cell, x: number, z: number) {
  if (!cell.levels) return cell.bounds.max.y;
  const [p, q, r, s] = cell.rim;
  const cross = (a: Point, b: Point) => (a[0] - p[0]) * (b[1] - p[1]) - (a[1] - p[1]) * (b[0] - p[0]);
  const side = (a: Point) => (x - p[0]) * (a[1] - p[1]) - (z - p[1]) * (a[0] - p[0]);
  const t = side(r) * cross(q, r) >= 0 ? side(r) / cross(q, r) - side(q) / cross(q, r) : side(s) / cross(r, s);
  const [a, b] = cell.levels;
  return a + (b - a) * Math.min(1, Math.max(0, t));
}
function near(box: T.Box3, x: number, z: number, r: number) {
  return x + r >= box.min.x && z + r >= box.min.z && x - r <= box.max.x && z - r <= box.max.z;
}
