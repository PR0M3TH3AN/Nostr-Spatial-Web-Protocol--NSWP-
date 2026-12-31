import * as T from "three";
import { WebGLAttributes } from "three/src/renderers/webgl/WebGLAttributes.js";
import { expect,it,vi } from "vitest";
import { TerrainBatches } from "../src/terrain-batches.js";
import { TerrainMesh } from "../src/visibility.js";

const all=(1<<24)-1;
function fixture(suffix:boolean,uneven=false){
  const group=new T.Group(),material=new T.MeshLambertMaterial(),batch=new TerrainBatches();
  const chunks=new Map<string,TerrainMesh>();
  const expected:Uint16Array[]=[];
  for(let i=0;i<24;i++){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([i,0,0,i,1,0,i,0,1],3));
    g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(9),3));
    g.setAttribute("exposureMask",new T.Uint8BufferAttribute(new Uint8Array(3),1,true));
    const weights=new T.InterleavedBuffer(new Uint8Array(24),8);
    g.setAttribute("landWeights",new T.InterleavedBufferAttribute(weights,4,0,true));
    g.setAttribute("landLayers",new T.InterleavedBufferAttribute(weights,4,4,true));
    const count=uneven?(i+1)*3:96;
    g.setIndex(new T.BufferAttribute(Uint16Array.from({length:count},(_,j)=>j%3),1));
    expected.push(Uint16Array.from({length:count},(_,j)=>i*3+j%3));
    g.computeBoundingBox();g.setDrawRange(0,count);
    const m=new TerrainMesh(g,material);
    m.userData.cluster=0;
    chunks.set(i+",0,0",m);group.add(m);
  }
  const members=[...chunks.values()],view=new T.Frustum();
  batch.suffix=suffix;
  batch.rebuild(chunks,true);
  let gpu=new Uint16Array(),bytes=0,creates=0;
  // Real Three upload code, with a recorder at the GL boundary.
  const gl={
    createBuffer:()=>({}),bindBuffer(){},
    bufferData(_type:number,data:Uint16Array){gpu=data.slice();creates++;},
    bufferSubData(_type:number,offset:number,data:Uint16Array,start:number,count:number){
      gpu.set(data.subarray(start,start+count),offset/2);bytes+=count*2;
    },
  };
  let attrs=WebGLAttributes(gl as never);
  const ref=new Uint16Array(24*96);
  function draw(mask:number,defer=false){
    let count=0;
    for(const [i,m] of members.entries()){
      m.visible=!!(mask&(1<<i));
      if(m.visible){ref.set(expected[i],count);count+=expected[i].length;}
    }
    batch.begin(group,view);
    const packet=group.getObjectByName("forge-terrain-batch") as T.Mesh;
    if(packet?.visible&&!defer){
      attrs.update(packet.geometry.index!,34963);
      if(packet.geometry.drawRange.count!==count)throw Error("wrong active count");
      for(let i=0;i<count;i++)if(gpu[i]!==ref[i])throw Error("stale index "+i+" mask "+mask);
    }
    batch.end();
    return packet;
  }
  draw(all);
  return {group,batch,draw,chunks,bytes:()=>bytes,creates:()=>creates,restore(){
    attrs=WebGLAttributes(gl as never);batch.contextRestored();
  }};
}

it("preserves pending changes across skipped uploads, fallback, tail drops, context loss and topology changes",()=>{
  const {batch,draw,chunks,creates,restore}=fixture(true,true);
  const m=draw(all),idx=m.geometry.index!;
  draw(all>>>1);
  expect(idx.version).toBe(0);
  expect(batch.uploads.rangeBytes).toBe(0);
  draw((all>>>1)^4,true);
  const pending=idx.updateRanges[0];
  expect(pending.start).toBe(9);
  draw(0);draw(1);draw(all>>>3,true);
  expect(idx.updateRanges).toEqual([pending]);
  draw(all>>>3);
  expect(idx.updateRanges).toHaveLength(0);
  expect(creates()).toBe(1);
  restore();draw(all^64);
  expect(creates()).toBe(2);
  expect(batch.uploads.initialBytes).toBeGreaterThan(idx.array.byteLength);
  idx.needsUpdate=true;
  expect(draw(all)).not.toBe(m);
  const g=chunks.get("0,0,0")!.geometry;
  g.setIndex(g.index!.clone());
  batch.rebuild(chunks,true);
  draw(all);
  expect(creates()).toBe(4);
});

it("matches each submitted prefix for four 1,200-turn workloads against recorded Three buffer writes",()=>{
  for(const mode of ["random","tail","front","sweep"]){
    const runs=[false,true].map(suffix=>fixture(suffix));
    let state=916;
    for(let t=0;t<1200;t++){
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const mask=mode==="random"?(state>>>8):mode==="tail"?all^((state>>>24)<<16):
        mode==="front"?all^(state>>>24):(1<<(t%25))-1;
      for(const run of runs)run.draw(mask,t%5===1);
    }
    const [full,range]=runs.map(r=>r.bytes());
    console.log(mode,full,range);
    if(mode==="tail"||mode==="sweep")expect(range).toBeLessThan(full*.25);
  }
});

it("admits two small suffixes under the same byte cap as one full index allocation",()=>{
  const {group,batch,chunks}=fixture(true);
  const members=[...chunks.values()].slice(0,8);
  chunks.clear();
  for(const [i,m] of members.entries()){
    const index=Uint16Array.from({length:60000},(_,j)=>j%3);
    m.geometry.setIndex(new T.BufferAttribute(index,1));m.geometry.setDrawRange(0,index.length);
    m.userData.cluster=i>>2;
    chunks.set(i+",0,0",m);
  }
  // A large, unbatched source gives the resident allowance room for both.
  const extra=new TerrainMesh(members[0].geometry.clone(),members[0].material);
  extra.geometry.setIndex(new T.BufferAttribute(new Uint16Array(3400000),1));
  extra.geometry.setDrawRange(0,3400000);
  chunks.set("8,0,0",extra);
  batch.rebuild(chunks,true);
  const view=new T.Frustum();
  const now=vi.spyOn(performance,"now").mockReturnValue(0);
  try{
    const frame=()=>{
      batch.begin(group,view);
      for(const mesh of group.children)if(mesh.visible&&mesh.name==="forge-terrain-batch")
        (mesh as T.Mesh).geometry.index!.onUploadCallback();
      batch.end();
      return batch.stats.groups;
    };
    expect(frame()).toBe(1);
    expect(frame()).toBe(2);
    const bytes=batch.stats.bytes;
    members[2].visible=members[6].visible=false;
    expect(frame()).toBe(2);
    expect(batch.uploads.prefixBytes).toBe(720000);
    expect(batch.uploads.rangeBytes).toBe(240000);
    expect(batch.uploads.quartiles).toEqual([0,0,2,0]);
    expect(batch.stats.bytes).toBe(bytes);
    members[2].visible=members[6].visible=true;
    batch.suffix=false;
    expect(frame()).toBe(1);
  }finally{now.mockRestore();}
});
