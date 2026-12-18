import { expect,it } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { prepareRoots,rootStride } from "../src/prepared-roots.js";
import type { Plant } from "../src/voxel/studio.js";

it("transfers verified plant roots without resampling or changing placement, collision and visibility",()=>{
  const rows:Plant[]=Array.from({length:1024},(_,i)=>({
    x:(i%32)*1000-16000,z:Math.floor(i/32)*1000-16000,scale:70+i%50,
    kind:(["pine","oak","fern","grass","grass"] as const)[i%5],
  }));
  rows.push({x:32000,z:32000,kind:"oak",form:{style:3,seed:33,fixed:1,height:120}});
  const heights=Float64Array.from(rows,(_,i)=>i===0?NaN:i===1?24000:4000);
  const checked=Uint8Array.from(rows,(_,i)=>Number(i!==2));
  const staged=prepareRoots(rows,heights,checked,original);
  const prepared=structuredClone(staged,{transfer:[staged.rows.buffer]});
  expect(staged.rows.byteLength).toBe(0);
  expect(prepared.rows.length).toBe((rows.length-3)*rootStride);
  const streamed=new Planting(new T.Group(),new Wind());
  const editor=new Planting(new T.Group(),new Wind());
  const unexpected=()=>{throw Error("recomputed root");};
  streamed.apply(rows,unexpected,original,unexpected,checked,prepared);
  let i=0;
  editor.apply(rows,()=>heights[i++],original,()=>true,checked);
  const snapshot=(b:Planting)=>Array.from(b.batches,([key,m])=>[
    key,m.count,m.visible,m.instanceMatrix.array.slice(0,16*m.count),m.instanceColor?.array.slice(0,3*m.count),
  ]);
  for(const y of [5,320,5]){
    editor.viewer(0,0,true,y);
    streamed.viewer(0,0,true,y);
    expect(snapshot(streamed)).toEqual(snapshot(editor));
    expect(streamed.clear(32,4,32,1.65)).toBe(false);
    expect(streamed.clear(-16,4,-16,1.65)).toBe(true);
  }
});
