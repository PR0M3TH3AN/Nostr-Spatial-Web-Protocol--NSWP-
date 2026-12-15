// node --import tsx sites/forge/bench.mjs
// CPU only. Prepared fields exclude loading, WebGL, workers, transfers and the XR compositor.
import { createHash } from "node:crypto";
import { normalize } from "./src/voxel/recipe.ts";
import { ravine } from "./ravine.mjs";
import { BrushCache, chunksTouched, HillCache, candidateChunks, chunkField, fieldAt, fieldReader } from "./src/voxel/field.ts";
import { meshChunk } from "./src/voxel/mc.ts";

const terrain = normalize({ seed: 7, edits: [
  { id: 1, op: "add", radiusMm: 1500, pointsMm: [[-5000,5100,0],[2000,4300,0]] },
  { id: 2, op: "dig", radiusMm: 1800, pointsMm: [[1000,3700,-4200],[0,2500,0]] },
] });
const fields = candidateChunks(terrain).map(c => chunkField(terrain, c)).filter(f => f.crosses);
const hash = createHash("sha256");
let rgbBytes = 0, bytes = 0, wideBytes = 0;
const times = [];
for (let pass = 0; pass < 7; pass++) {
  const start = performance.now();
  for (const field of fields) {
    const m = meshChunk(field, terrain.grid.cellMm);
    if (pass) continue;
    // Widen indices for a byte-for-byte comparison with the original mesh worker.
    hash.update(m.positions).update(m.normals).update(Uint32Array.from(m.indices));
    const attributes = m.positions.byteLength + 2 * m.normals.byteLength; // includes RGB
    rgbBytes += attributes + m.indices.byteLength;
    bytes += m.positions.byteLength + m.normals.byteLength + m.wear.byteLength + m.indices.byteLength;
    wideBytes += attributes + 4 * m.indices.length;
  }
  if (pass >= 2) times.push(performance.now() - start);
}
const digest = hash.digest("hex");
if (digest !== "15d9deaa696a8db9a15dc5f98c50f9f80ff7f15cb098ab046497f4f2b7620981") throw Error("Seed 7 mesh differs from reference 9ff4535e");
console.log({ meshes: fields.length, medianMs: times.sort((a,b) => a-b)[2], bytes, rgbBytes, wideBytes, digest });

const r = normalize({ seed: 7, edits: Array.from({ length: 128 }, (_, i) => ({
  id: i+1, op: i%2 ? "add" : "dig", radiusMm: 800,
  pointsMm: Array.from({ length: 8 }, (_, j) => [-30000+(i%16)*3700+100*j,4000,-28000+Math.floor(i/16)*7300+50*j]),
})) });
function rays(read) {
  let sum = 0;
  const ms = [];
  for (let i = 0; i < 26; i++) {
    const start = performance.now();
    for (const side of [-1, 1]) for (let j = 0; j < 480; j++) sum += read(side*(1000+i*210),4000+i*7,30000-j*125);
    if (i >= 5) ms.push(performance.now() - start);
  }
  ms.sort((a,b) => a-b);
  return { sum, medianMs: ms[10], p95Ms: ms[19] };
}
const reference = rays((x,y,z) => fieldAt(r,x,y,z));
const indexed = rays(fieldReader(r));
if (reference.sum !== indexed.sum) throw Error("Sample mismatch");
console.log({ reference, indexed });

// One worker in isolation, replaying a sweep over the existing ravine.
const demo=normalize(ravine());
const touched=chunksTouched(demo,demo.edits.at(-1));
const cache=new BrushCache(), hills=new HillCache();
function sweep(warm) {
  const timing=[];
  let digest;
  for (let pass=0;pass<14;pass++){
    const start=performance.now();
    const field=warm ? cache.prepare(demo) : c=>chunkField(demo,c,hills);
    const meshes=touched.map(field).filter(f=>f.crosses).map(f=>meshChunk(f,250));
    if(pass>=3)timing.push(performance.now()-start);
    if(pass===13){
      const h=createHash("sha256");
      for(const m of meshes) h.update(m.positions).update(m.normals).update(m.wear).update(m.indices);
      digest=h.digest("hex");
    }
  }
  return {medianMs:timing.sort((a,b)=>a-b)[5],digest};
}
const replay=sweep(false), cached=sweep(true);
if(replay.digest!==cached.digest)throw Error("Cached exposure or mesh differs");
console.log({erosionChunks:touched.length,replay,cached});
