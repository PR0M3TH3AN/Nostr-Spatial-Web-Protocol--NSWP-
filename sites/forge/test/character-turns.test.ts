// Tobin and Mara, whom one talks to: the head follows whoever is near, and where it is asked for the whole body turns to them.
import * as T from "three";
import {expect,it,vi} from "vitest";
import {forge} from "./particle-fixture.js";
import {figure} from "../src/figure-index.js";
import {chrExample} from "../src/character-examples.js";
import {ChrLevelRender} from "../src/character-level-render.js";
import {checked} from "../src/library.js";
import {studio} from "../src/voxel/studio.js";

vi.setConfig({testTimeout:60000});
it.each(["tobin","mara"] as const)("%s looks at who comes near, turns to them when asked, and back once they have gone",async who=>{
  const {f}=await forge(checked({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),
    cast:[{id:5,who,x:0,y:0,z:0,size:100,turn:0,mode:"stay",ring:3000}]}}));
  Object.defineProperty(f.view,"active",{value:false,writable:true,configurable:true});
  const view=new ChrLevelRender(f,()=>{},()=>{}),inside=view as any,eye=new T.Vector3(9,1.6,0);
  inside.drafts.set(who,chrExample("villager",figure(who)));
  const tick=(n:number)=>{for(let i=0;i<n;i++)view.update(1/72,eye,new Set(),undefined);};
  tick(20);
  const v=inside.members[0],pose=v.actor.pose,degrees=(r:number)=>Math.round(r*180/Math.PI),head=()=>degrees(pose.joints[2].turn.y);
  expect(degrees(v.pos.yaw)).toBe(0);
  // Beside them, 2 m away: a quarter turn. The head goes as far as a neck does.
  eye.set(2,1.6,0);tick(120);
  if(process.env.CAST_TIMES)console.log(who,"head",head(),"of",degrees(pose.rig.bones[2].limit));
  expect(head()).toBeGreaterThan(30);
  expect(degrees(v.pos.yaw)).toBe(0);
  expect(view.face(5,true)).toBe(true);
  // The feet step round: one that stands on the ground stays there.
  const was=pose.walk.feet.map((q:any)=>({planted:q.planted,x:q.at.x,z:q.at.z}));
  let slip=0,steps=0,last=v.pos.yaw,most=0;
  for(let i=0;i<150;i++){
    tick(1);
    most=Math.max(most,Math.abs(v.pos.yaw-last));last=v.pos.yaw;
    pose.walk.feet.forEach((q:any,k:number)=>{
      const p=was[k];
      if(p.planted&&q.planted)slip=Math.max(slip,Math.hypot(q.at.x-p.x,q.at.z-p.z));
      if(p.planted&&!q.planted)steps++;
      Object.assign(p,{planted:q.planted,x:q.at.x,z:q.at.z});
    });
  }
  expect(degrees(v.pos.yaw)).toBe(90);
  expect(Math.abs(head())).toBeLessThan(8);
  expect(steps).toBeGreaterThanOrEqual(2);
  expect(slip).toBeLessThan(.002);
  expect(most*72).toBeLessThan(2.3);
  // A small step to the side is for the head alone.
  eye.set(2,1.6,.5);tick(60);
  expect(degrees(v.pos.yaw)).toBe(90);
  eye.set(9,1.6,0);tick(200);
  expect([degrees(v.pos.yaw),v.pos.x,v.pos.z]).toEqual([0,0,0]);
  expect(view.face(6,true)).toBe(false);
});
