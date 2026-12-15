// node --import tsx sites/forge/bench-architecture.mjs
// CPU microbenchmark. No GPU, XR compositor, terrain or UI.
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "./src/blockout.ts";
import { profiles } from "./src/catalog.ts";
import { rotate } from "./src/voxel/frame.ts";
import { footprint, layout, studio } from "./src/voxel/studio.ts";

const s = studio();
for (let i = 0; i < 128; i++) {
  const x = (i % 16) * 4 - 30, z = Math.floor(i / 16) * 8 - 28;
  const b = footprint("room", [x-1.5,4,z-3], [x+1.5,4,z+3], 1, 3000, 200, "gray");
  s.blocks.push({...b, profile:profiles[i%4], trim:true, windows:true, roof:true});
  rotate(s,i,i%2 ? 617 : -617);
}
const group = new Group(), model = new Blockout(new Scene(),group,groundMaterial());
const data = layout(s);
function median(n, fn) {
  const times = [];
  for (let pass=0; pass<11; pass++) {
    const start = performance.now();
    for (let i=0; i<n; i++) fn(i);
    if (pass>=2) times.push((performance.now()-start)/n);
  }
  return times.sort((a,b) => a-b)[4];
}
const applyMs = median(1, () => model.apply(data));
const down = new Vector3(0,-1,0), origin = new Vector3();
let hits = 0;
const queryMs = median(2000, i => {
  const x = (i%16)*4-30, z = (Math.floor(i/16)%8)*8-28;
  const y = model.floor(x,z,4.5,4);
  if (model.clear(x,y,z,1.7) && model.aim(origin.set(x,10,z),down,null,false)) hits++;
});
if (hits !== 22000) throw Error("Missing hit in the room fixture");
const batches = group.children.filter(m => m.isInstancedMesh && m.visible && m.count);
console.log({
  rooms: data.blocks.length, batches: batches.map(m => m.count),
  rebuildMedianMs: +applyMs.toFixed(3), floorClearAimMedianUs: +(queryMs*1000).toFixed(3),
});
