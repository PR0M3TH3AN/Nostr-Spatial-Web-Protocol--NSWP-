import * as T from "three";
import { MAX_GRASS, MAX_TREES, type Plant } from "./voxel/studio.js";
import type { Ground } from "./voxel/sketch.js";
import type { Paint } from "./catalog.js";

export type Seed = Plant["kind"] | "erase";
export const spacing = { oak: 2.5, pine: 1.8, grass: 0.64, erase: 0.85 };
type V = [number, number, number];

// One template per species. Ring silhouettes, leaning branches, uneven
// crowns and tip gradients cost no alpha cards, animation or shadow pass.
function template(kind: Plant["kind"]) {
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const vert = ([x, y, z]: V, c: T.Color) => {
    points.push(x, y, z);
    colors.push(c.r, c.g, c.b);
    return points.length / 3 - 1;
  };
  let state = 359;
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const ring = (axis: V[], widths: number[], n: number, hex: number, rough: number) => {
    const base = points.length / 3;
    for (let k = 0; k < axis.length; k++) {
      const [x, y, z] = axis[k];
      for (let j = 0; j < n; j++) {
        const a = (j * 2 * Math.PI) / n + 0.19 * k,
          r = widths[k] * (1 + rough * (random() - 0.5));
        const shade = (0.5 + (0.63 * k) / (axis.length - 1)) * (0.94 + 0.12 * random());
        const i = vert(
          [x + Math.cos(a) * r, y + rough * r * (random() - 0.5), z + Math.sin(a) * r],
          new T.Color(hex).multiplyScalar(shade),
        );
        if (k) {
          const l = base + n * k + ((j + 1) % n);
          if (widths[k - 1]) indices.push(i - n, i, l - n);
          if (widths[k]) indices.push(i, l, l - n);
        }
      }
    }
  };
  const pine = kind === "pine";
  if (kind === "grass") {
    for (let i = 0; i < 24; i++) {
      const a = random() * Math.PI * 2,
        x = (random() - 0.5) * 1.1,
        z = (random() - 0.5) * 1.1;
      const dx = 0.044 * Math.cos(a),
        dz = 0.044 * Math.sin(a),
        h = 0.16 + random() * 0.24;
      const shade = new T.Color(0x567134),
        tip = new T.Color(i % 5 ? 0xc1ce68 : 0xf5da89);
      const start = vert([x - dx, -0.07, z - dz], shade);
      vert([x + dx, -0.07, z + dz], shade);
      vert([x + dz * 3, h, z - dx * 3], tip);
      indices.push(start, start + 1, start + 2);
    }
  } else {
    ring(
      [
        [0, -0.3, 0],
        [0, 0.48, 0],
        [0.07, 1.7, 0.02],
        [0, pine ? 4 : 2.9, 0],
      ],
      [0.26, 0.15, 0.12, 0.05],
      6,
      0x996347,
      0.15,
    );
    if (pine) {
      for (let j = 0; j < 4; j++) {
        const y = 1 + j * 0.75,
          r = 1.32 - 0.21 * j;
        ring(
          [
            [0, y - 0.15, 0],
            [0, y, 0],
            [0, y + 0.39, 0],
            [0.06, y + 1.75, 0],
          ],
          [0, r, r * 0.66, 0],
          9,
          [0x286353, 0x38775b, 0x598958, 0x84ab6e][j],
          0.36,
        );
      }
    } else
      for (let j = 0; j < 5; j++) {
        const a = j * 1.57 + 0.2,
          x = j === 4 ? 0 : Math.cos(a) * 0.89,
          z = j === 4 ? 0 : Math.sin(a) * 0.89,
          y = j === 4 ? 3.74 : 2.6 + random() * 0.56;
        if (j < 4)
          ring(
            [
              [0, 1.24, 0],
              [x * 0.9, y, z * 0.9],
            ],
            [0.093, 0.04],
            4,
            0x936040,
            0.15,
          );
        ring(
          [
            [x, y - 0.83, z],
            [x, y - 0.36, z],
            [x, y + 0.28, z],
            [x, y + 0.75, z],
            [x + 0.08, y + 1, z],
          ],
          [0, 0.85, 1.08, 0.72, 0],
          7,
          [0x8ea949, 0x699648, 0x779649, 0x98b953, 0xb1c959][j],
          0.38,
        );
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export class Planting {
  readonly batches = new Map<Plant["kind"], T.InstancedMesh>();
  private material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
  private transform = new T.Matrix4();
  private tint = new T.Color();
  private scale = new T.Vector3();
  constructor(private group: T.Group) {}
  apply(
    plants: Plant[] | undefined,
    ground: Ground | undefined,
    paint: Paint,
    clear: (x: number, y: number, z: number, head: number) => boolean,
  ) {
    for (const mesh of this.batches.values()) mesh.count = 0;
    for (const p of plants ?? []) {
      const x = p.x / 1000,
        z = p.z / 1000,
        y = (ground?.(p.x, p.z) ?? 0) / 1000;
      const grass = p.kind === "grass";
      if (!Number.isFinite(y) || y + (grass ? 0.5 : 6) > 24 || !clear(x, y, z, grass ? 0.25 : 2)) continue;
      let mesh = this.batches.get(p.kind);
      if (!mesh) {
        mesh = new T.InstancedMesh(template(p.kind), this.material, grass ? MAX_GRASS : MAX_TREES);
        mesh.name = "forge-" + p.kind;
        mesh.count = 0;
        this.group.add(mesh);
        this.batches.set(p.kind, mesh);
      }
      const hash = (Math.imul(p.x, 73856093) ^ Math.imul(p.z, 19349663)) >>> 0;
      const size = 0.78 + (0.37 * ((hash >>> 8) % 101)) / 100;
      const m = this.transform.makeRotationY((hash % 628) / 100).scale(this.scale.setScalar(size));
      m.setPosition(x, y, z);
      mesh.setMatrixAt(mesh.count, m);
      const [r, g, b] = paint.grass;
      this.tint.setRGB(0.48 + r * 0.00155, 0.53 + g * 0.001, 0.55 + b * 0.002).multiplyScalar(0.84 + (0.24 * (hash % 31)) / 30);
      mesh.setColorAt(mesh.count++, this.tint);
    }
    for (const mesh of this.batches.values()) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }
}
