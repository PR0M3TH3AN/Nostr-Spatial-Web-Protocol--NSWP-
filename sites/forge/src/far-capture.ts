import * as T from "three";
import { Parts, enamel } from "./studio-mesh.js";
import { ChrActor } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { farWalk } from "./far-bake.js";
import { farSheet } from "./far-raster.js";
import { layout, stillSide, stillViews, type Capture, type Picture } from "./far-layout.js";
import type { FarFrame } from "./far-sheet.js";

// A post can cover pixels even when the panel above it has turned edge-on.
// Test each transformed part in plan, including rotated and edited panels.
function grazingSides(p: Float32Array, start: number, count: number, f: FarFrame) {
  const first = 3 * start, end = first + 3 * count;
  const x = p[first], z = p[first + 2];
  let low = p[first + 1], high = low, dx = 0, dz = 0;
  for (let i = first + 3; i < end; i += 3) {
    low = Math.min(low, p[i + 1]);
    high = Math.max(high, p[i + 1]);
    const a = p[i] - x, b = p[i + 2] - z;
    if (a*a + b*b > dx*dx + dz*dz) { dx = a; dz = b; }
  }
  // Ignore details under two rows or narrower than a pixel across half a view.
  const length = Math.hypot(dx, dz), pixel = f.span / f.width;
  if (high - low < 2 * f.tall / f.height || length * Math.sin(Math.PI / stillViews) < pixel) return 0;
  for (let i = first + 3; i < end; i += 3) {
    if (Math.abs((p[i] - x)*dz - (p[i+2] - z)*dx) > length * pixel / 4) return 0;
  }
  // Keep the mesh through both grazing intervals, including a tie at the seam.
  const side = Math.atan2(dx, dz) * stillViews / (2 * Math.PI);
  let mask = 0;
  for (let i = Math.ceil(side - .500001); i <= side + .500001; i++) {
    const bit = 1 << (i & (stillViews / 2 - 1));
    mask |= bit | (bit << (stillViews / 2));
  }
  return mask;
}

// Only the worker constructs spare parts. Never transfer the live buffers
// used for painting, simulation, picking or context recovery.
export function* capture(source: Capture): Generator<void, Picture> {
  const pixels = new Uint8Array(layout("draft" in source).bytes);
  if ("draft" in source) {
    const a = new ChrActor(source.draft);
    const { figure, poses, rig, ...frame } = yield* farWalk(0, a, new ChrBatch([a],null), pixels);
    if (!(frame.stride > 0)) throw Error("Missing walk cycle");
    return { frame, pixels };
  }
  const parts = new Parts();
  try {
    parts.draw(source.model);
    const box = new T.Box3().setFromObject(parts.group);
    const center = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3());
    const frame: FarFrame = {
      slot: 0, width: stillSide, height: stillSide, stride: 0, speed: 0,
      span: Math.max(.001, Math.hypot(size.x, size.z)) * 1.08,
      tall: Math.max(.001, size.y) * 1.08, bottom: 0,
    };
    // This is the same center as Batch.bounds. Never re-center one view
    // on its projected silhouette, which shifts a lopsided design in yaw.
    frame.bottom = -frame.tall / 2;
    const n = parts.meshes.reduce((n,m) => n + m.geometry.attributes.position.count, 0);
    const position = new Float32Array(3*n), normal = new Float32Array(3*n);
    const color = new Uint8Array(3*n), glow = new Uint8Array(n), glass = new Uint8Array(n);
    const index = new Uint32Array(3*parts.triangles);
    const v = new T.Vector3(), transform = new T.Matrix3(), tint = new T.Color();
    let start = 0, at = 0;
    for (const {geometry:g, material:m, matrix} of parts.meshes) {
      const {position:p, normal:norm} = g.attributes;
      transform.getNormalMatrix(matrix);
      // Use the finish's mean dye, not the white multiplier of its map.
      if (m.map) tint.setHex(m.userData.enamelBase ?? enamel.color);
      else tint.copy(m.color);
      for (let i=0; i<p.count; i++) {
        const j = start+i;
        v.fromBufferAttribute(p,i).applyMatrix4(matrix).sub(center).toArray(position,3*j);
        v.fromBufferAttribute(norm,i).applyNormalMatrix(transform).toArray(normal,3*j);
        color[3*j] = Math.round(tint.r*255);
        color[3*j+1] = Math.round(tint.g*255);
        color[3*j+2] = Math.round(tint.b*255);
        glow[j] = Number(m.emissive.getHex() !== 0);
        glass[j] = Number(m.transparent);
      }
      for (let i=0; i<(g.index?.count ?? p.count); i++) index[at++] = start+(g.index?.getX(i) ?? i);
      const grazing = grazingSides(position, start, p.count, frame);
      if (grazing) frame.emptySides = (frame.emptySides ?? 0) | grazing;
      start += p.count;
      yield;
    }
    yield* farSheet([{position, normal, color, glow, glass, index}], frame, pixels);
    return { frame, pixels };
  } finally {
    parts.dispose();
  }
}
