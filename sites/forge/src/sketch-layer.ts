import * as T from "three";
import { contains, isStrip, solids, worldPoint, type Point } from "./voxel/sketch.js";
import type { Block } from "./voxel/studio.js";

type Cell = { levels?: number[]; thickness: number; rim: Point[]; bounds: T.Box3; support: boolean };
type Range = { index: number; bounds: T.Box3; first: number; end: number; cells: Cell[] };
const up = new T.Vector3(0, 1, 0);
const down = new T.Vector3(0, -1, 0);
const a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3(),
  hit = new T.Vector3();
const normal = new T.Vector3();

// One pooled, indexed batch per layer. Only rebuild the preview during a drag.
// Flat normals on the caps, continuous side normals around rounded bends.
export class SketchLayer {
  private readonly geometry = new T.BufferGeometry();
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial | T.MeshBasicMaterial>;
  private vertices = 0;
  private indices = 0;
  private capacity = 0;
  private readonly groups: Range[] = [];
  private hidden?: { range: Range; indices: Uint32Array };
  private readonly color = new T.Color();
  constructor(preview = false, measured?: T.MeshLambertMaterial) {
    const material = preview
      ? new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: T.DoubleSide })
      : (measured ?? new T.MeshLambertMaterial());
    material.vertexColors = true;
    material.side = T.DoubleSide;
    material.forceSinglePass = true;
    material.color.setHex(0xffffff);
    this.mesh = new T.Mesh(this.geometry, material);
    this.mesh.visible = false;
    if (preview) this.mesh.renderOrder = 4;
  }
  reset() {
    this.hidden = undefined;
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
    const ix = new T.BufferAttribute(new Uint32Array(n * 3), 1).setUsage(T.DynamicDrawUsage);
    if (this.indices) ix.array.set(g.index!.array);
    g.setIndex(ix);
    this.capacity = n;
  }
  private vertex(p: Point, y: number, n: T.Vector3) {
    const i = this.vertices++,
      attrs = this.geometry.attributes;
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
  add(block: Block, index: number, color: number) {
    const cells: Cell[] = [],
      bounds = new T.Box3();
    const first = this.indices;
    this.color.setHex(color);
    const list = solids(block),
      strip = isStrip(block);
    for (let k = 0; k < list.length; k++) {
      const solid = list[k];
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
      cells.push({ rim, bounds: box, support: solid.support, levels, thickness });
      bounds.union(box);
      const n = rim.length,
        base = this.vertices;
      this.reserve(base + n * 6);
      const clockwise =
        rim.reduce((s, p, i) => {
          const q = rim[(i + 1) % n];
          return s + p[0] * q[1] - p[1] * q[0];
        }, 0) < 0;
      const floor = solid.support && !strip;
      // Top faces must wind clockwise in XZ. Earcut returns the opposite.
      const top = (i: number) => (levels ? levels[i] : hi);
      const bottom = (i: number) => (levels ? levels[i] - thickness : lo);
      for (let i = 0; i < n; i++) this.vertex(rim[i], top(i), up);
      for (let i = 0; i < n; i++) this.vertex(rim[i], bottom(i), down);
      if (floor) {
        for (const [i, j, l] of T.ShapeUtils.triangulateShape(
          rim.map((p) => new T.Vector2(...p)),
          [],
        )) {
          this.tri(base + l, base + j, base + i);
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
    }
    this.groups.push({ index, bounds, cells, first, end: this.indices });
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
      attr.addUpdateRange(0, attr === g.index ? this.indices : this.vertices * 3);
      attr.needsUpdate = true;
    }
    this.mesh.visible = true;
  }
  mask(index?: number) {
    if (this.hidden?.range.index === index) return;
    const ix = this.geometry.index;
    if (!ix) return;
    if (this.hidden) {
      ix.array.set(this.hidden.indices, this.hidden.range.first);
      ix.addUpdateRange(this.hidden.range.first, this.hidden.indices.length);
      this.hidden = undefined;
    }
    const range = this.groups.find((g) => g.index === index);
    if (range) {
      this.hidden = { range, indices: ix.array.slice(range.first, range.end) as Uint32Array };
      ix.array.fill(0, range.first, range.end);
      ix.addUpdateRange(range.first, range.end - range.first);
    }
    ix.needsUpdate = true;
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
  aim(ray: T.Ray, best: number, out: T.Vector3) {
    let picked: { index: number; support: boolean } | undefined;
    const pos = this.geometry.attributes.position;
    for (const group of this.groups) {
      if (!ray.intersectsBox(group.bounds)) continue;
      const ix = this.hidden?.range === group ? this.hidden.indices : this.geometry.index!.array;
      const offset = this.hidden?.range === group ? group.first : 0;
      for (let i = group.first - offset; i < group.end - offset; i += 3) {
        a.fromBufferAttribute(pos, ix[i]);
        b.fromBufferAttribute(pos, ix[i + 1]);
        c.fromBufferAttribute(pos, ix[i + 2]);
        if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
        const d = ray.origin.distanceToSquared(hit);
        if (d > best) continue;
        best = d;
        out.copy(hit);
        picked = {
          index: group.index,
          support: group.cells.some(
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
function surface(cell: Cell, x: number, z: number) {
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
