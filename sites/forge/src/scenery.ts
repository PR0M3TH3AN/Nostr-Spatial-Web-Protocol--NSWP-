import { countScenery, triangleLimit } from "./far-cost.js";
import { tallness } from "./flora.js";
import { Color, ShapeUtils, Vector2 } from "three";
import { adjustedStudio, candidateChunks, chunkField, fieldReader, hillsHeight } from "./voxel/field.js";
import { meshChunk } from "./voxel/mc.js";
import { isStrip, knots, solids, worldPoint, type Point } from "./voxel/sketch.js";
import { roofHeight, type Backdrop } from "./voxel/studio.js";
import { normalize, type Recipe } from "./voxel/recipe.js";
import { Landscape, small, waterHeight } from "./landscape.js";
import { waters, original, cliffAngle } from "./catalog.js";
import { groundColor, hasLayers } from "./terrain-rules.js";

// A self-contained, one-level snapshot. No links to accounts, parent skies or live saves.
export function asBackdrop(recipe: Recipe): Backdrop {
  if(recipe.boundsMm[3]>32000) throw Error("Choose a 64 m world for the miniature skybox.");
  // Nobody is seen or heard in it. Its format is the one it needs without them.
  const { cast, scenes, people, ...studio } = recipe.studio ?? {}, { format: _, ...rest } = recipe;
  const source = cast || scenes || people ? normalize({ ...rest, studio }) : structuredClone(recipe);
  if (source.studio) {
    source.studio.lights = [];
    delete source.studio.entities;
    delete source.studio.signs;
    delete source.studio.backdrop;
  }
  return { source, scale: 8, x: 0, z: 0, y: Math.min(24000, Math.max(-8000, hillsHeight(source, 0, 0) + 300)), yaw: 0 };
}

export { triangleLimit };
export function sceneryMesh(source: Recipe) {
  const s = adjustedStudio(source);
  const paint = s?.paint ?? original,
    limit = Math.cos((cliffAngle(paint) * Math.PI) / 180);
  // One metre sampling in the miniature. Preserve all three dimensions of cliffs and overhangs.
  const r = { ...source, grid: { ...source.grid, cellMm: 1000, chunkCells: 8 } };
  const layered = hasLayers(paint) && s?.surface === "natural", tone = new Color();
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  function face(a: number, b: number, c: number) {
    if (indices.length >= triangleLimit * 3) throw Error("Skybox is too detailed. Simplify its source.");
    indices.push(a, b, c);
  }
  for (const chunk of candidateChunks(r)) {
    const m = meshChunk(chunkField(r, chunk), 1000),
      offset = positions.length / 3;
    for (let i = 0; i < m.positions.length; i += 3) {
      positions.push(m.positions[i], m.positions[i + 1], m.positions[i + 2]);
      normals.push(m.normals[i], m.normals[i + 1], m.normals[i + 2]);
      const rock = Math.min(1, Math.max(0, (limit + 0.15 - m.normals[i + 1]) * 4 + m.wear[i / 3] / 255));
      if (layered) {
        tone.setHex(groundColor(paint, (Math.acos(Math.max(-1, Math.min(1, m.normals[i + 1]))) * 180) / Math.PI, m.positions[i + 1] * 1000));
        colors.push(tone.r, tone.g, tone.b);
        continue;
      }
      for (let k = 0; k < 3; k++) colors.push((paint.grass[k] * (1 - rock) + paint.rock[k] * rock) / 1000);
    }
    for (let i = 0; i < m.indices.length; i += 3)
      face(offset + m.indices[i], offset + m.indices[i + 1], offset + m.indices[i + 2]);
  }
  const groundTriangles = indices.length / 3;
  // Solid facades, capped footprints and tree silhouettes share the same buffer as the hills.
  function prism(rim: Point[], bottom: number, top: number, tint: number, taper = 1) {
    const color = new Color(tint),
      n = rim.length;
    const points = rim.map(([x, z]) => new Vector2(x, z));
    if (!ShapeUtils.isClockWise(points)) points.reverse();
    const center = points.reduce((v, p) => v.add(p), new Vector2()).multiplyScalar(1 / n);
    const upper = points.map((p) => center.clone().lerp(p, taper));
    function vertex(p: Vector2, y: number, nx: number, ny: number, nz: number) {
      positions.push(p.x / 1000, y / 1000, p.y / 1000);
      colors.push(color.r, color.g, color.b);
      normals.push(nx, ny, nz);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = points[i],
        b = points[j],
        l = a.distanceTo(b) || 1,
        dx = (a.y - b.y) / l,
        dz = (b.x - a.x) / l,
        o = positions.length / 3;
      vertex(a, bottom, dx, 0, dz);
      vertex(b, bottom, dx, 0, dz);
      vertex(upper[j], top, dx, 0, dz);
      vertex(upper[i], top, dx, 0, dz);
      face(o, o + 1, o + 2);
      face(o, o + 2, o + 3);
    }
    const offset = positions.length / 3;
    for (const p of upper) vertex(p, top, 0, 1, 0);
    for (const [a, b, c] of ShapeUtils.triangulateShape(upper, [])) face(offset + c, offset + b, offset + a);
  }
  for (const b of s?.blocks ?? []) {
    const color = b.tint ?? paint[b.finish];
    const plan = (rim: Point[]) => rim.map((p) => worldPoint(b, p));
    if (b.sketch && isStrip(b)) {
      for (const q of solids(b)) prism(plan(q.rim), q.bottom, q.top, color);
      continue;
    }
    const { x, z, w, d, y, h } = b;
    const ring = plan(
      b.sketch
        ? knots(b)
        : [
            [x, z],
            [x + w, z],
            [x + w, z + d],
            [x, z + d],
          ],
    );
    prism(ring, y - (b.base ?? 0), y + h, color);
    if (b.roof) prism(ring, y + h, y + h + roofHeight(b), paint.orange, 0.52);
  }
  const sample = fieldReader(source);
  const plan=s && (s.sea!==undefined||s.marks?.length)?new Landscape():undefined;
  const plants=plan?.compile(s!,s?.plants??[],p=>sample.top(p.x,p.z)>=waterHeight(plan,p.x,p.z),sample.top)??s?.plants??[];
  if(plan?.wet){
    const tint=waters[paint.water??"Lagoon"][0];
    for(let j=-32000;j<32000;j+=1000){
      for(let i=-32000;i<32000;){
        const y=plan.level(i+500,j+500);
        let end=i+1000;
        while(end<32000&&plan.level(end+500,j+500)===y)end+=1000;
        if(y>=-8000)prism([[i,j],[end,j],[end,j+1000],[i,j+1000]],y-350,y,tint);
        i=end;
      }
    }
  }
  for (const p of plants) {
    if (small(p)) continue;
    const size=tallness(p.kind)*(p.scale??100)/100;
    const y = sample.top(p.x, p.z);
    if (!Number.isFinite(y)) continue;
    const pine = p.kind === "pine";
    const ring = (radius: number): Point[] =>
      Array.from({ length: 5 }, (_, i) => [
        p.x + Math.cos((i * 2 * Math.PI) / 5) * radius,
        p.z + Math.sin((i * 2 * Math.PI) / 5) * radius,
      ]);
    prism(ring(115*size), y - 800, y + 1270*size, 0x65523c);
    prism(ring((pine ? 780 : 1150)*size), y + 720*size, y + (pine ? 3800 : 2800)*size, pine ? 0x32594c : 0x688047, pine ? 0.04 : 0.65);
  }
  countScenery(source, indices.length/3);
  return {
    groundTriangles,
    positions: Float32Array.from(positions),
    colors: Float32Array.from(colors),
    normals: Float32Array.from(normals),
    indices: Uint32Array.from(indices),
  };
}
