import { expect,it } from "vitest";
import * as T from "three";
import { Landscape,DRY,index } from "../src/landscape.js";
import { studio,type Mark } from "../src/voxel/studio.js";
import { waterGeometry } from "../src/water.js";
import { Spray } from "../src/spray.js";
import { Blockout,groundMaterial } from "../src/blockout.js";
import { stressWorld } from "../src/stress.js";
import { StressPulse } from "../src/stress-pulse.js";

const river:Mark={kind:"river",radius:1260,points:[[-3000,-3400,10500],[1000,900,4100],[4200,3200,4050]]};
const pond:Mark={kind:"pond",radius:1450,points:[[4700,3100,3900]]};
const paint:Mark={kind:"rock",radius:1650,points:[[0,-4000,0],[0,3400,0]]};
function compile(marks:Mark[],side=1280){
  const p=new Landscape(side);
  p.compile({...studio(),marks},[],()=>true);
  return p;
}
it("matches a dense reference across four page corners and keeps dry regions out of the mask",()=>{
  const marks=[river,pond,paint],p=compile(marks),dense=compile(marks,256);
  expect(p.pages.water).toBe(4);
  const levels=p.levels,center=index(125,125,p.side);
  expect(levels.length).toBe(p.side**2);
  expect(levels[center]).toBe(p.level(125,125));
  expect(levels[0]).toBe(DRY);
  expect(p.rivers).toEqual(dense.rivers);
  expect(p.rivers[0].points.at(-1)![2]).toBe(3900);
  expect(river.points.at(-1)![2]).toBe(4050);
  expect(p.pigments![center*4+2]).toBeGreaterThan(0);
  expect(p.atlas.byteLength).toBeLessThan(1_000_000);
  const texel=(tile:number,x:number,z:number,pigment=false)=>{
    const a=4*tile+(pigment?2:0);
    return 4*(p.atlas[a]*130+x+1+(p.atlas[a+1]*130+z+2)*p.atlasWidth);
  };
  for(let z=-22;z<=22;z++)for(let x=-22;x<=22;x++){
    const u=x*250+125,v=z*250+125;
    if(p.level(u,v)!==dense.level(u,v))throw Error("water seam at "+[u,v]);
    const tile=(x<0?4:5)+(z<0?40:50),i=(x+128)%128,j=(z+128)%128;
    const a=texel(tile,i,j),q=4*index(u,v);
    if(p.atlas[a+3]!==dense.rgba[q+3] || p.atlas[texel(tile,i,j,true)+2]!==dense.pigments![q+2])
      throw Error("mask seam at "+[u,v]);
  }
  for(const pigment of [false,true]){
    const a=texel(44,128,128,pigment),b=texel(55,0,0,pigment);
    expect(p.atlas.slice(a,a+4)).toEqual(p.atlas.slice(b,b+4));
  }
  const g=waterGeometry(p),d=waterGeometry(dense);
  expect(g.index!.count).toBe(d.index!.count);
  const original=p.channels.get(44);
  p.compile({...studio(),marks:[...marks,{...pond,points:[[148000,-147000,2222]]}]},[],()=>true);
  expect(p.channels.get(44)).toBe(original);
  p.compile(studio(),[],()=>true);
  expect(p.level(148000,-147000)).toBe(DRY);
  expect(p.pages.water+p.pages.cover).toBe(0);
  expect(p.atlas.some(Boolean)).toBe(false);
});
it("keeps falling spray on a distant waterfall that crosses the 128 m tile boundary",()=>{
  const p=compile([{...river,points:[[140000,126000,9000],[140000,130000,4000],[140000,134000,4000]]}]);
  const group=new T.Group(),spray=new Spray(group,{value:0});
  spray.rebuild(p,()=>NaN);
  const g=(group.getObjectByName("forge-spray") as T.Mesh<T.InstancedBufferGeometry>).geometry;
  expect(g.instanceCount).toBeGreaterThan(0);
  expect(g.boundingSphere!.center.x).toBeCloseTo(140,0);
  expect(g.boundingSphere!.center.z).toBeGreaterThan(124);
});
it("collapses distant village shells in one batch and keeps doors, floors and editor state",()=>{
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  const blocks=stressWorld().studio!.blocks;
  b.apply({...studio(),blocks});
  const mesh=group.children.find(m=>(m as T.InstancedMesh).isInstancedMesh && (m as T.Mesh).geometry.hasAttribute("planCenter") && m.visible) as T.InstancedMesh;
  // Close bevels borrow instances from the box batch. Check each transform
  // so losing one wall and drawing another twice cannot hide behind a count.
  const edges=group.getObjectByName("forge-close-edges") as T.InstancedMesh;
  const transforms=()=>[mesh,edges].flatMap(m=>Array.from({length:m.count},(_,i)=>
    m.instanceMatrix.array.slice(16*i,16*(i+1)).join(","))).sort();
  const initial=transforms();
  const before=mesh.count,far=new T.Vector3(-130,8,0);
  const floor=b.floor(22,-1,4.5,4);
  b.viewer(far);
  expect(b.distantRooms).toBe(13);
  expect(edges.count).toBe(0);
  expect(mesh.count).toBeLessThan(before/3);
  expect(b.floor(22,-1,4.5,4)).toBe(floor);
  b.viewer(far,true);
  expect(b.distantRooms).toBe(0);
  b.viewer(new T.Vector3(41,5,0));
  b.viewer(new T.Vector3(47,5,0));
  expect(edges.visible).toBe(true);
  expect(edges.count).toBeGreaterThan(0);
  expect(mesh.count+edges.count).toBe(before);
  expect(transforms()).toEqual(initial);
  b.viewer(new T.Vector3(47,5,0),true);
  expect(edges.count).toBe(0);
  expect(mesh.count).toBe(before);
});
it("keeps BitPulse samples local, restarts on rate changes and waits for 30 active seconds",()=>{
  const meter=new StressPulse(4700);
  for(let i=0;i<59;i++)meter.sample(500,72,72);
  expect(meter.report().values.frameBand).toBe("unknown");
  meter.sample(500,42,72);
  expect(meter.report().values).toMatchObject({frameBand:"on_target",loadBand:"2_5s"});
  meter.sample(500,63,90);
  expect(meter.report().activeMs).toBe(500);
  for(let i=0;i<60;i++)meter.sample(500,63,90);
  expect(meter.report().values.frameBand).toBe("near_target");
  meter.reset();
  expect(meter.report().activeMs).toBe(0);
});
