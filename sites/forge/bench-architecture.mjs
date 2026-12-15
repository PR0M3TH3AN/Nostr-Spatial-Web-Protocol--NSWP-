// node --import tsx sites/forge/bench-architecture.mjs
// CPU microbenchmark. No GPU, XR compositor, terrain or UI.
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "./src/blockout.ts";
import { profiles } from "./src/catalog.ts";
import { trace, fitTrail } from "./src/voxel/sketch.ts";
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
function rebuildScene(scene) {
  // Alternate the pigment so every pass actually rebuilds the architecture.
  scene.blocks[0].tint = scene.blocks[0].tint===0x616161 ? 0x636363 : 0x616161;
  model.apply(scene);
}
const applyMs = median(1, () => rebuildScene(data));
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

// Mixed paths, bent walls, concave slabs and walkable shells in a single batch.
const mixed = studio();
for (let i=0;i<128;i++) {
  const x=(i%16)*4000-30000, z=Math.floor(i/16)*8000-28000;
  const type=["wall","path","room","floor"][i%4];
  const points=i%4<2
    ? [[-900,-3000],[900,-1600],[950,1200],[-900,3000]]
    : [[-1600,-3000],[1600,-3000],[1600,200],[400,200],[400,3000],[-1600,3000]];
  const b=trace(type,points.map(([a,b])=>[x+a,z+b]),4000,3000,200,"gray",900);
  fitTrail(b,(_,z)=>4000+Math.round(z/20));
  mixed.blocks.push(b);
}
const shapes=layout(mixed);
const rebuild=median(1,()=>rebuildScene(shapes));
const query=median(2000,i=>{
  const x=(i%16)*4-30,z=(Math.floor(i/16)%8)*8-28;
  const y=model.floor(x,z,4.5,4);
  model.clear(x,y,z,1.7);
  model.aim(origin.set(x,10,z),down,null,false);
});
const geo=model.sketches.mesh.geometry;
const drag = new Blockout(new Scene(),new Group(),groundMaterial());
drag.apply(shapes);
drag.tool="path";
drag.free=true;
drag.terrain=(_,z)=>4000+Math.round(z/20);
const strokeMs = median(1,()=>{
  drag.begin(origin.set(-10,4,0));
  for(let i=1;i<=80;i++) drag.move(origin.set(-10+i/4,4,3*Math.sin(i/16)));
  drag.cancel();
});
console.log({ sketches:shapes.blocks.length, batches:group.children.filter(m=>m.isMesh && m.visible).length,
  triangles:geo.drawRange.count/3, rebuildMedianMs:+rebuild.toFixed(3),
  floorClearAimMedianUs:+(query*1000).toFixed(3), strokeMsPerSample:+(strokeMs/80).toFixed(3) });

// Saturate the planting budget and dress all 32 traced buildings.
for (const b of mixed.blocks) if(b.type==="room") Object.assign(b,{profile:"timber",windows:true,roof:true,trim:true});
mixed.plants=Array.from({length:416},(_,i)=>({
  kind:i<48?"pine":i<96?"oak":"grass",x:(i%32)*1900-30000,z:Math.floor(i/32)*4800-30000
}));
const garden=layout(mixed);
model.terrain=()=>1000;
const fittedMs=median(1,()=>rebuildScene(garden));
const sameMs=median(1,()=>model.apply(garden));
const plantingMs=median(1,()=>model.refreshPlants(true));
const trees=[...model.planting.batches.values()];
console.log({fittedRooms:32,sketchTriangles:geo.drawRange.count/3,rebuildMedianMs:+fittedMs.toFixed(3),
 unchangedArchitectureMs:+sameMs.toFixed(3), plantingMs:+plantingMs.toFixed(3),plantBatches:trees.map(m=>m.count),
 plantTriangles:trees.reduce((sum,m)=>sum+m.count*m.geometry.index.count/3,0)});
