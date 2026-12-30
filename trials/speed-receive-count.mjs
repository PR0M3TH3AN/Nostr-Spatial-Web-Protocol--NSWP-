// Offline model of the full refresh selected by Forge.accept. Counterpart
// to PEER=1 in speed-release.mjs. Never connects to a room or saves edits.
import "tsx/esm";
import { Group, Scene } from "three";
const { Blockout, groundMaterial } = await import("../sites/forge/src/blockout.ts");
const { crowded } = await import("../sites/forge/src/crowded.ts");
const { applyEdit } = await import("../sites/forge/src/collaboration.ts");
const { adjustedStudio, fieldReader, chunksTouched, bedChunks, keyOf } = await import("../sites/forge/src/voxel/field.ts");
const { changedChannels } = await import("../sites/forge/src/voxel/basins.ts");
const { stateRoot } = await import("../sites/forge/src/voxel/recipe.ts");
const source = crowded(), base = await stateRoot(source);
const b = new Blockout(new Scene(),new Group(),groundMaterial());
b.halfExtent = source.boundsMm[3];
b.maxHeightM = source.boundsMm[4]/1000;
b.terrain = fieldReader(source).top;
b.apply(adjustedStudio(source));
b.refreshPlants(true);
const compile=b.plan.compile;
let compiles=0;
b.plan.compile=function(...args){compiles++;return compile.apply(this,args);};
for(const x of [60000,80000,80000,60000]) {
  const stroke = {id:source.edits.length+1,op:"add",radiusMm:1500,pointsMm:[[x,6000,-60000]],
    profile:{curve:"round",core:35,height:1500,noise:30,scale:4000}};
  const edited=applyEdit(source,{stroke});
  const removed=applyEdit(edited,{remove:edited.edits.at(-1).id});
  if(await stateRoot(removed)!==base)throw Error("Ground did not round-trip");
  for(const [old,next] of [[source,edited],[edited,removed]]) {
    const land=adjustedStudio(next), cuts=changedChannels({...old,studio:adjustedStudio(old)},{...next,studio:land});
    const keys=[...new Set([...chunksTouched(next,stroke,true),...bedChunks(next,cuts)].map(keyOf))];
    const top=fieldReader(next).top;
    let reads=0;
    b.terrain=(u,v)=>{reads++;return top(u,v);};
    b.resolvedLand(land,cuts.length>0);
    compiles=0;
    const start=performance.now();
    b.refreshPlants(true,false,keys);
    console.log(JSON.stringify({x,undo:next===removed,reads,compiles,ms:performance.now()-start}));
  }
}
