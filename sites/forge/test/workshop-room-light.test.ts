// Optional joined check. A light field is diagnostic evidence, never a verdict on a rendered frame.
import {expect,it} from "vitest";
import {Color} from "three";
import {made} from "./workshop-page.js";
import {checked} from "../src/library.js";
import {architecture} from "../src/voxel/architecture.js";
import {bodyBounds} from "../src/studio-assets.js";
import {campDrawing} from "../../../trials/forge-ai-camp.mjs";
import {tavern} from "../../../trials/forge-ai-inn.mjs";
import {orders,order} from "../../../trials/forge-ai-orders.mjs";
import {orderDrawing} from "../../../trials/forge-ai-sites.mjs";
import type {Block,Studio} from "../src/voxel/studio.js";

const join=import.meta.glob(["../src/room-aperture.ts","../src/room-bounce.ts","../src/probe-grid.ts"]);
const moduleFor=(name:string)=>Object.entries(join).find(([path])=>path.endsWith("/"+name+".ts"))?.[1];
const joined=it.skipIf(!moduleFor("room-bounce"));
function bounds(b:Block){
  return {centre:[(b.x+b.w/2)/1000,(b.y+b.h/2)/1000,(b.z+b.d/2)/1000],half:[b.w/2000,b.h/2000,b.d/2000],cos:1,sin:0};
}
function geometry(s:Studio){
  const rows:number[]=[],colors:number[]=[];
  for(const b of s.blocks)for(const p of architecture(b)){
    if(p.detail)continue;
    rows.push((p.x+p.w/2)/1000,(p.y+p.h/2)/1000,(p.z+p.d/2)/1000,p.w/2000,p.h/2000,p.d/2000,1,0);
    colors.push(b.tint??0x998877);
  }
  const structureCount=colors.length;
  for(const a of s.models??[])for(const p of a.poses){
    const b=bodyBounds(a.model,p.scale),yaw=p.yaw*Math.PI/180,c=Math.cos(yaw),sn=Math.sin(yaw);
    rows.push((p.x+b.x*c+b.z*sn)/1000,(p.y+(p.liftMm??0)+b.y)/1000,(p.z-b.x*sn+b.z*c)/1000,
      b.w/2000,b.h/2000,b.d/2000,c,sn);
    colors.push(0x876645);
  }
  return {boxes:Float32Array.from(rows),colors:Uint32Array.from(colors),structureCount};
}
async function start(recipe:unknown){
  const t=made(checked(recipe));
  t.page.rehearsing=()=>true;
  t.page.kept=()=>false;
  await t.w.rehearse();
  return t;
}
joined("the four ceiling edges admit a 2 m square sky opening in the light worker",async()=>{
  const {roomAperture}=await moduleFor("room-aperture")!();
  const t=await start(orderDrawing("skylight"));
  await order(orders.skylight,t.run);
  const s=t.state(),r=roomAperture(geometry(s).boxes,bounds(s.blocks[0]));
  expect(r?.hole).toMatchObject({x:0,z:0,w:1,d:1});
  expect(r.hole.thickness).toBeCloseTo(.18);
});
joined("measures reflected lamp light at face height by the bar and both tables",async()=>{
  const {roomBounce,roomBoxes}=await moduleFor("room-bounce")!();
  const {SITES,probeAt}=await moduleFor("probe-grid")!();
  const t=await start(campDrawing());
  await tavern(t.run,0,0);
  const s=t.state(),{boxes,colors,structureCount}=geometry(s),shapes=roomBoxes(boxes,colors);
  const floor=s.blocks[0].y/1000;
  const old=[[2.84,-1.54,1.62,9,0xffe3ae],[-2.5,.46,1.24,7,0xffe3ae],[.05,3.86,1.85,7,0xc1dcff],[-3.45,.91,2.1,6,0xc1dcff]]
    .map(([x,z,y,power,color])=>({x:x*1000,y:(floor+y)*1000,z:z*1000,power,color,range:3000}));
  for(const [room,x,z] of [[0,1.6,-2.2],[0,-2.25,.48],[1,6,-.54]]){
    const interior=bounds(s.blocks[room]);
    const centre=[Math.round(x/.76)*.76,interior.centre[1],Math.round(z/.76)*.76];
    function compare(lights:Studio["lights"]){
      const data=roomBounce({room,interior,gates:[],structureCount,lamps:lights.map(l=>[l.x/1000,l.y/1000,l.z/1000,l.range/1000]),
        bounce:{centre,sun:[0,0,0],bulbs:lights.map(l=>new Color(l.color).multiplyScalar(l.power).toArray())}},shapes);
      let sum=0,count=0;
      for(let i=0;i<SITES;i++){
        const p=probeAt({x:centre[0],y:centre[1],z:centre[2],pitch:.76},i);
        if(!data[4*i+3]||Math.abs(p.y-floor-1.45)>.65||Math.hypot(p.x-x,p.z-z)>1.5)continue;
        for(let axis=0;axis<6;axis++)sum+=(data[4*(axis*SITES+i)+1]/255)**2;
        count++;
      }
      expect(count).toBeGreaterThan(0);
      return sum/(6*count);
    }
    const before=compare(old),after=compare(s.lights);
    console.info("Indirect green, same shell, lamps alone",{x,z,before,after});
    expect(after).toBeGreaterThan(before);
  }
});
