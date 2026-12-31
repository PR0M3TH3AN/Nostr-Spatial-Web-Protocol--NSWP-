import { expect,it } from "vitest";
import { GridTopology,hillGrid,type Patch } from "../src/voxel/residency.js";
import { normalize,type Stroke } from "../src/voxel/recipe.js";
import { terrainLevels } from "../src/voxel/distant.js";

function original(cells:number){
  const indices=new Uint16Array(cells*cells*6),n=cells+1;
  let k=0;
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const i=z*n+x;
    if(x<cells&&z<cells){
      indices[k++]=i;indices[k++]=i+n;indices[k++]=i+1;
      indices[k++]=i+1;indices[k++]=i+n;indices[k++]=i+n+1;
    }
  }
  return indices;
}

it("keeps the exact base winding after a transfer and a private index edit",()=>{
  const cache=new GridTopology();
  for(const cells of [8,16,32] as const){
    const expected=original(cells);
    const first=cache.copy(cells);
    const sent=structuredClone(first,{transfer:[first.buffer]});
    expect(first.byteLength).toBe(0);
    expect(sent).toEqual(expected);
    cache.copy(cells).fill(65535);
    expect(cache.copy(cells)).toEqual(expected);
  }
});

it("recomputes stitched heights, relief, normals and simplified cuts across a ridge, ditch and undo",async()=>{
  const cache=new GridTopology(),tile:Patch={x:0,z:0,span:8,edges:[.25,.5,.25,.5],surface:true};
  const ridge:Stroke={id:1,op:"add",radiusMm:3000,pointsMm:[[4000,4000,4000],[8000,4000,4000]],
    profile:{curve:"ridge",core:0,height:2000,noise:0,scale:4000}};
  const ditch:Stroke={...ridge,id:2,op:"dig",radiusMm:1200,pointsMm:[[4000,6000,4000],[8000,6000,4000]]};
  let previous:Float32Array|undefined;
  for(const edits of [[],[ridge],[ridge,ditch],[ridge],[]]){
    const recipe=normalize({seed:19,terrain:{heightMm:0},edits});
    const expected=hillGrid(recipe,tile),m=hillGrid(recipe,tile,undefined,cache);
    expect(m).toEqual(expected);
    if(previous)expect(m.positions).not.toEqual(previous);
    previous=m.positions;
    const paint=new Uint8Array(m.wear.length*8);
    paint[101*8+5]=255;
    const cuts=await terrainLevels(m,paint,tile.span);
    expect(cuts).toEqual(await terrainLevels(expected,paint,tile.span));
    expect(cuts.indices.slice(0,m.indices.length)).toEqual(original(32));
  }
});

it("measures a private copy against generating the original 32-cell index stream",()=>{
  const cache=new GridTopology(),n=2000;
  let sum=0;
  const time=(get:()=>Uint16Array)=>{
    const start=performance.now();
    for(let i=0;i<n;i++)sum+=get()[i];
    return +(performance.now()-start).toFixed(2);
  };
  time(()=>cache.copy(32)); time(()=>original(32));
  console.log("32 cells, ms per",n,"generated",time(()=>original(32)),"copied",time(()=>cache.copy(32)));
  expect(sum).toBeGreaterThan(0);
});
