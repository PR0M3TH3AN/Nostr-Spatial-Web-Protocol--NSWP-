import "../place-switches.js";
import {Vector3} from "three";
import {expect,it} from "vitest";
import {placeScene} from "../bake-place-scene.js";
import {levelRecipe} from "../place-levels.js";
import type {Studio} from "../src/voxel/studio.js";
import {bevelBox} from "../src/near-shapes.js";
import {chunkField,fieldReader} from "../src/voxel/field.js";
import {meshChunk} from "../src/voxel/mc.js";

const atMouth=(studio:Studio)=>studio.blocks.filter(p=>p.type==="wall"&&p.z>=8000&&p.z<9000&&p.x>=-3500&&p.x+p.w<=8500);

it("puts a stepped portal and rain gutter outside the sliding gate",async()=>{
  const r=await levelRecipe("guard"),{b,studio}=await placeScene(r);
  const front=atMouth(studio);
  expect(front.some(p=>p.x<0&&p.x+p.w>0&&p.y>=2300&&p.d>=400)).toBe(true);
  for(const side of [-1,1]){
    expect(front.some(p=>p.x*side>0&&Math.abs(p.x)<1100&&p.h>2300)).toBe(true);
  }
  const feet=front.filter(p=>p.y===0&&p.d>700);
  expect(feet).toHaveLength(3);
  for(const foot of feet)expect(front.some(p=>p.y===foot.h&&p.x>foot.x&&p.x+p.w<foot.x+foot.w&&p.d<foot.d)).toBe(true);
  const channel=front.filter(p=>p.finish==="orange"&&p.w>11000);
  expect(channel).toHaveLength(2);
  const [bed,lip]=channel;
  expect(lip.y).toBe(bed.y+bed.h);
  expect(lip.z).toBeGreaterThan(bed.z);
  const field=fieldReader(r);
  for(let x=bed.x;x<=bed.x+bed.w;x+=50){
    for(let y=bed.y;y<=lip.y+lip.h;y+=50){
      expect(field(x,y,lip.z+lip.d)).toBeGreaterThan(0);
    }
  }

  const button=studio.signs!.find(s=>s.channel===1&&s.z>8000)!;
  const eye=new Vector3(0,1.65,9);
  expect(b.obstructed(eye,new Vector3(button.x,button.y,button.z).multiplyScalar(.001))).toBe(false);
  const gate=studio.effects!.find(e=>e.kind==="Gate"&&e.channel===button.channel)!;
  for(const p of front){
    expect(p.z).toBeGreaterThan(gate.z+gate.d/2);
    if(p.y<2200)expect(p.x+p.w<=-745||p.x>=745).toBe(true);
    if(p.x<5800&&p.x+p.w>4200)expect(p.y+p.h<=1200||p.y>=1700).toBe(true);
  }

  // The six full-resolution chunks touching the changed cut, before this
  // pass (79b2ac2eb). Charge every increase, even if a chunk is culled.
  const before=[5898,7154,4568,3216,1083,4479];
  let land=0;
  for(const cz of [0,1])for(const cx of [-1,0,1]){
    const count=meshChunk(chunkField(r,{cx,cy:0,cz}),250).indices.length/3;
    land+=Math.max(0,count-before.shift()!);
  }
  const near=bevelBox(true);
  const pieces=front.reduce((n,p)=>{
    const plan=b.roomGeometry.plans[studio.blocks.indexOf(p)];
    expect(plan.shapes).toBeUndefined();
    return n+plan.end-plan.start;
  },0);
  const pair=2*(land+pieces*near.index!.count/3);
  near.dispose();
  console.info({pieces,land,pair});
  // Paired eyes in the three outside-now captures, even allowing
  // close-up chamfers on every new piece in both eyes.
  for(const triangles of [603000,737262,689536])expect(pair).toBeLessThanOrEqual(.02*triangles);
});

it("exposes every new piece to the yard, clear of other pours and the hillside",async()=>{
  const r=await levelRecipe("guard"),{b,studio}=await placeScene(r),field=fieldReader(r);
  const hidden=atMouth(studio).filter(p=>{
    const face=new Vector3(p.x+p.w/2,p.y+p.h/2,p.z+p.d).multiplyScalar(.001);
    return ![-2,0,2,4,6,8].some(x=>{
      const eye=new Vector3(x,1.65,10);
      if(b.obstructed(eye,face))return false;
      const point=new Vector3();
      for(let i=0;i<=80;i++){
        point.lerpVectors(eye,face,i/80).multiplyScalar(1000);
        if(field(Math.round(point.x),Math.round(point.y),Math.round(point.z))<0)return false;
      }
      return true;
    });
  });
  expect(hidden.map(p=>[p.x,p.y,p.z])).toEqual([]);
});
