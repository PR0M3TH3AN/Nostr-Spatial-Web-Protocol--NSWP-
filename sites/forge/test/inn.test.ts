import { expect, it } from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { profiles } from "../src/catalog.js";
import { architecture, MAX_PARTS, toggleConnection, validateClearance } from "../src/voxel/architecture.js";
import { toPlan } from "../src/voxel/frame.js";
import { flight, setLoft } from "../src/voxel/inn.js";
import { resize, sockets } from "../src/voxel/joints.js";
import { normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { faces, footprint, layout, studio, type Block } from "../src/voxel/studio.js";

function room(){
  const b=footprint("room",[0,3,0],[9,3,9],500,3000,200,"gray");
  setLoft(b,true);
  return b;
}
function editor() {
  return new Blockout(new Scene(),new Group(),groundMaterial());
}

it("keeps a two-storey inn as a reversible single selection and canonical recipe",async()=>{
  const b=room();
  const r=normalize({seed:2,studio:{...studio(),blocks:[b]}});
  expect(r.format).toBe(6);
  const again=normalize(JSON.parse(recipeText(r)));
  expect(await stateRoot(again)).toBe(await stateRoot(r));
  expect(again.studio!.blocks[0].loft).toEqual({rise:3000,bay:1200,side:"left"});
  setLoft(b,false);
  expect(b.h).toBe(3000);
  expect(normalize({seed:2,studio:{...studio(),blocks:[b]}}).format).toBeUndefined();
  expect(b.loft).toBeUndefined();
});

it("blocks malformed floors, headroom conflicts and unsafe shrinks",()=>{
  const b=room(), data={...studio(),blocks:[b]};
  for(const invalid of [{loft:null},{loft:{}},{loft:{...b.loft!,rise:Infinity}},
    {loft:{...b.loft!,bay:0}},{loft:{...b.loft!,side:"north"}},{loft:{...b.loft!,remote:true}},
    {w:4500},{d:4500},{h:5499},{type:"floor"},{y:19000}]){
    expect(()=>layout({...data,blocks:[Object.assign({},b,invalid)]})).toThrow();
  }
  const obstruction=footprint("wall",[0,3,4],[2,3,4],500,3000,200,"orange");
  const blocked={...data,blocks:[b,obstruction]};
  expect(()=>validateClearance(blocked,data)).toThrow(/stairs/);
  b.loft!.side="right";
  expect(()=>validateClearance(blocked)).not.toThrow();
});

it("bounds every kit's instanced parts and keeps the two window bays and passage unobstructed",()=>{
  const m=editor();
  for(const profile of profiles)for(const rise of [2700,3000,3300,3600]){
    const b:Block={...room(),profile,windows:true,trim:true,steps:3000,roof:true,h:rise+3000};
    b.loft!.rise=rise;
    const parts=architecture(b);
    expect(parts.length).toBeLessThanOrEqual(MAX_PARTS);
    expect(parts.every(p=>p.w>0 && p.h>0 && p.d>0)).toBe(true);
    m.apply(layout({...studio(),blocks:[b]}));
    expect(m.clear(4.5,3.05,8.9,1.7)).toBe(true);
    expect(m.clear(4.5,3.05+rise/1000,8.9,1.7)).toBe(false);
    for(const x of [1.975,7.025])for(const y of [4.5,4.5+rise/1000]){
      expect(m.obstructed(new Vector3(x,y,10),new Vector3(x,y,8.5))).toBe(false);
    }
  }
});

it("walks both directions on either flight through a rotated room, including after distant shell eviction",()=>{
  const m=editor();
  for(const door of faces)for(const side of ["left","right"] as const) {
    const b:Block={...room(),door,roof:true,trim:true,windows:true,frame:{angle:3710,x:1400,z:-1600}};
    b.loft!.side=side;
    m.apply(layout({...studio(),blocks:[b]}));
    m.viewer(new Vector3(210,10,190));
    expect(m.distantRooms).toBe(1);
    const {line,start,run,box}=flight(b);
    for(const dir of [1,-1]){
      let feet=dir===1?3.05:6.05;
      for(let i=0;i<=100;i++){
        const v=start-650+(dir===1?i:100-i)*(run+1300)/100;
        const p=box(line+625,v,0,0,0,0), q=toPlan(b.frame,p.x,p.z);
        const x=q.x/1000,z=q.z/1000;
        const next=m.floor(x,z,feet+.501,3)!;
        expect(m.clear(x,next,z,1.8)).toBe(true);
        expect(Math.abs(next-feet)).toBeLessThan(.05);
        feet=next;
      }
      expect(feet).toBeCloseTo(dir===1?6.05:3.05);
      m.viewer(new Vector3(4,4,4));
      expect(m.distantRooms).toBe(0);
    }
  }
});

it("cuts away upper floors for picking only and restores them on return to play",()=>{
  const m=editor(),b=room();
  b.roof=true;
  m.apply(layout({...studio(),blocks:[b]}));
  const pick=()=>m.aim(new Vector3(4,15,4),new Vector3(0,-1,0),null,true);
  expect(pick()).toBeNull();
  m.cutaway(true);
  expect(pick()?.y).toBeCloseTo(6.05);
  m.isolateGround(true);
  expect(pick()?.y).toBeCloseTo(3.05);
  expect(m.floor(4,4,7,3)).toBeCloseTo(6.05);
  expect(m.clear(4,3.05,4,3.4)).toBe(false);
  m.cutaway(false);
  expect(m.groundCutaway).toBe(false);
  expect(pick()).toBeNull();
});

it("keeps a resized shared partition open on the ground floor and closed on the upper level",()=>{
  const b=room(),s={...studio(),blocks:[b,{...room(),x:9000}]};
  s.blocks[1].loft!.side="right";
  toggleConnection(s,0,"+X");
  resize(s,0,{...b,w:10500});
  const state=layout(s);
  expect(sockets(state.blocks,state.joints)[0]["+X"]).toBe(4500);
  const m=editor();
  m.apply(state);
  expect(m.clear(10.5,3.05,4.5,1.7)).toBe(true);
  expect(m.clear(10.5,6.05,4.5,1.7)).toBe(false);
  b.loft!.side="right";
  expect(()=>layout(s)).toThrow(/connected/);
});
