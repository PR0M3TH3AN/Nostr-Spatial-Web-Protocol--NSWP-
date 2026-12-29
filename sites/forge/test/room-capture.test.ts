import { roomScene } from "../../../trials/forge-room-scene.mjs";
import { checked } from "../src/library.js";
import { expect,it } from "vitest";
import * as T from "three";
import { Blockout,groundMaterial } from "../src/blockout.js";
import { LocalReflection } from "../src/local-reflection.js";
import { RoomCapture } from "../src/room-capture.js";
import type { RoomJob } from "../src/room-depth.js";

function setup(){
  const model=new T.Group();
  model.position.set(11,-3,2);
  model.scale.setScalar(.5);
  const b=new Blockout(new T.Scene(),model,groundMaterial());
  b.apply(checked(roomScene()).studio!);
  const u=new LocalReflection().uniforms, capture=new RoomCapture(u);
  const job:RoomJob={room:1,lamps:[],gates:[],interior:{centre:[1,2,3],half:[3,2,3],cos:1,sin:0}};
  const mesh=new T.Mesh();
  mesh.position.x=1;
  model.add(mesh);model.updateMatrixWorld();
  const inverse=b.coatings.shade.rooms.uniforms.fgRoomInverse.value;
  inverse.copy(model.matrixWorld).invert();
  const calls:number[][]=[],lights:number[]=[],poses:number[]=[],depth:number[]=[];
  const uniforms=b.coatings.shade.rooms.uniforms;
  let pose:number[]=[];
  const renderer={
    xr:{enabled:true},shadowMap:{enabled:true},
    getRenderTarget:()=>null,getActiveCubeFace:()=>3,getActiveMipmapLevel:()=>1,
    setRenderTarget(target:T.WebGLCubeRenderTarget|null,face:number,mip=0){
      pose=[face,mip,target?.viewport.z??-1];
    },
    clear(){},
    render(scene:T.Scene,camera:T.Camera){
      calls.push(pose);
      if(scene.children.includes(mesh)){
        depth.push(Number(uniforms.fgRoomCapture.value),uniforms.fgRoomFade.value);
        poses.push(mesh.matrixWorld.elements[12],camera.matrixWorld.elements[12],Number(u.roomAuto.value));
        lights.push(...scene.children.filter(m=>m instanceof T.PointLight).map(l=>l.intensity));
      }
    },
  };
  const run=(n:number,j=job)=>{
    for(let i=0;i<n;i++)capture.step(renderer as unknown as T.WebGLRenderer,b,model,j,.02,()=>[mesh]);
  };
  return {u,b,job,capture,mesh,renderer,run,calls,lights,poses,depth,inverse,target:()=>pose};
}

it("filters every face and level with the room lights before publishing",()=>{
  const {u,b,capture,job,mesh,renderer,run,calls,lights,poses,depth,inverse,target}=setup();
  b.roomLamps[0].visible=true;
  b.roomLamps[0].intensity=3;
  run(19);
  expect(u.roomAuto.value).toBe(false);
  run(1);
  expect(capture.error).toBe(false);
  expect(capture.published).toBe(job);
  expect(calls.length).toBe(48);
  expect(depth).toEqual(Array(6).fill([1,1]).flat());
  expect(b.coatings.shade.rooms.uniforms.fgRoomCapture.value).toBe(false);
  expect(b.coatings.shade.rooms.uniforms.fgRoomFade.value).toBe(0);
  expect(poses).toEqual(Array(6).fill([1,1,0]).flat());
  expect(lights[0]).toBe(12);
  for(let i=0;i<42;i++)expect(calls[6+i]).toEqual([i%6,Math.floor(i/6),64>>Math.floor(i/6)]);
  expect(mesh.matrixWorld.elements[12]).toBe(11.5);
  expect(inverse.elements[12]).toBe(-22);
  expect(target()).toEqual([3,1,-1]);
  expect(renderer.xr.enabled&&renderer.shadowMap.enabled&&u.roomAuto.value).toBe(true);
  expect(u.roomMix.value).toBe(0);
  run(10);
  expect(u.roomMix.value).toBeCloseTo(.4);
  run(15);
  expect(u.roomMix.value).toBe(1);
  expect(calls.length).toBe(48);
  capture.dispose();
  expect(u.roomAuto.value).toBe(false);
});

it("keeps a complete room during edits and crossfades to the latest rotated box",()=>{
  const {job,run,capture,u}=setup();
  run(45);
  const old=u.roomCube.value;
  const next={...job,room:3,host:2,interior:{...job.interior!,sin:1,cos:0}};
  run(19,{...job,room:2});
  run(19,next);
  expect(u.roomCube.value).toBe(old);
  run(1,next);
  expect(capture.published).toBe(next);
  expect(u.roomCube.value).not.toBe(old);
  expect(u.roomPrior.value).toBe(old);
  expect(u.roomTurn.value.toArray()).toEqual([0,1,1,0]);
  expect(u.roomMix.value).toBe(0);
  run(11,next);
  expect(u.roomMix.value).toBe(1);
  expect(u.roomJoin.value).toBe(true);
  capture.dispose();
});

it("restores main view, scene transforms and prior reflection after an interrupted face",()=>{
  const {b,job,run,renderer,capture,mesh,u,target}=setup();
  run(45);
  const old=u.roomCube.value;
  renderer.render=()=>{throw Error("interrupted");};
  run(1,{...job,room:2});
  expect(capture.error).toBe(true);
  expect(b.coatings.shade.rooms.uniforms.fgRoomCapture.value).toBe(false);
  expect(b.coatings.shade.rooms.uniforms.fgRoomFade.value).toBe(0);
  expect(u.roomCube.value).toBe(old);
  expect(mesh.matrixWorld.elements[12]).toBe(11.5);
  expect(target()).toEqual([3,1,-1]);
  expect(renderer.xr.enabled&&renderer.shadowMap.enabled&&u.roomAuto.value).toBe(true);
  capture.dispose();
});
