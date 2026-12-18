import { expect, it, vi } from "vitest";
import * as T from "three";
import { RegionStage } from "../src/region-stage.js";

import { Blockout,groundMaterial } from "../src/blockout.js";
import { footprint,studio } from "../src/voxel/studio.js";
import { stressWorld640 } from "../src/stress640.js";
import { regionTiles } from "../src/release.js";
import { tilePlan } from "../src/voxel/residency.js";

function fixture(){
  const scene=new T.Scene();
  const renderer={initTexture:vi.fn()} as unknown as T.WebGLRenderer;
  const stage=new RegionStage(scene,renderer);
  const meshes=Array.from({length:70},()=>new T.Mesh(new T.BoxGeometry()));
  const maps={mask:new T.DataTexture(),roads:new T.DataTexture(),dispose:vi.fn()};
  return {scene,stage,renderer,meshes,maps};
}

it("warms only non-drawing proxies and paces both maps across real frames",async()=>{
  const {scene,stage,renderer,meshes,maps}=fixture();
  const preparing=stage.prepare(meshes,m=>m,()=>true,maps);
  let frames=0;
  while(scene.children.length && frames++<70){
    const proxies=scene.children[0].children as T.Mesh<T.BufferGeometry,T.Material>[];
    expect(proxies.length).toBeLessThanOrEqual(32);
    expect(proxies.every(p=>!p.material.visible&&!p.castShadow)).toBe(true);
    expect(meshes.every(m=>m.parent===null)).toBe(true);
    stage.frame();
    await Promise.resolve();
    await Promise.resolve();
  }
  expect(frames).toBeGreaterThanOrEqual(3);
  expect(renderer.initTexture).toHaveBeenCalledTimes(1);
  stage.frame();
  await Promise.resolve();
  await Promise.resolve();
  expect(renderer.initTexture).toHaveBeenCalledTimes(2);
  stage.frame();
  expect(await preparing).toEqual(meshes);
  expect(scene.children).toEqual([]);
});

it("abandons a stale revision without disturbing the active mesh",async()=>{
  const {scene,stage,renderer,meshes,maps}=fixture();
  const active=new T.Mesh();
  scene.add(active);
  let valid=true;
  const dispose=vi.fn();
  const created=vi.fn((m:T.Mesh)=>{
    m.geometry.addEventListener("dispose",dispose);
    return m;
  });
  const preparing=stage.prepare(meshes,created,()=>valid,maps);
  valid=false;
  stage.frame();
  expect(await preparing).toBeUndefined();
  expect(dispose.mock.calls).toHaveLength(created.mock.calls.length);
  expect(created.mock.calls.length).toBeLessThan(meshes.length);
  expect(scene.children).toEqual([active]);
  expect(renderer.initTexture).not.toHaveBeenCalled();
});

it("backs off XR uploads after a dropped frame, recovers gradually and completes the same batch",async()=>{
  const {scene,stage,renderer,meshes}=fixture();
  Object.assign(renderer,{xr:{isPresenting:true,getSession:()=>({frameRate:72})}});
  let now=100;
  const clock=vi.spyOn(performance,"now").mockImplementation(()=>now);
  try{
    const preparing=stage.prepare(meshes,m=>m,()=>true);
    const counts:number[]=[];
    for(const dt of [14,28,14,14,14,14,14,14]){
      if(!scene.children.length)break;
      counts.push(scene.children[0].children.length);
      now+=dt;
      stage.frame();
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(counts).toEqual([12,12,6,6,6,12,12,4]);
    expect(await preparing).toEqual(meshes);
  }finally{clock.mockRestore();}
});

it("keeps old buildings and supports through cancellation, then installs matching shell and collision data",async()=>{
  const {stage,scene}=fixture();
  const group=new T.Group(),blockout=new Blockout(scene,group,groundMaterial());
  const before={...studio(),blocks:[footprint("room",[0,4,0],[6,4,5],500,3000,200,"gray")]};
  blockout.apply(before);
  const next={...studio(),blocks:stressWorld640().studio!.blocks};
  const walls=(model:Blockout)=>{
    const result:number[][]=[];
    model.fixedShapes((centre,size,rotation)=>result.push([...centre.toArray(),...size.toArray(),...rotation.toArray()]));
    return result;
  };
  const original=walls(blockout),revision=blockout.structureRevision;
  let valid=true;
  const cancelled=stage.assemble(blockout.stageStructures(next),()=>valid);
  valid=false;
  stage.frame();
  expect(await cancelled).toBeUndefined();
  expect(walls(blockout)).toEqual(original);
  expect(blockout.state).toBe(before);
  const pending=stage.assemble(blockout.stageStructures(next),()=>true);
  for(let i=0;i<=next.blocks.length;i++){
    stage.frame();
    await Promise.resolve();
    await Promise.resolve();
  }
  const prepared=await pending;
  expect(prepared).toBeDefined();
  expect(walls(blockout)).toEqual(original);
  expect(blockout.structureRevision).toBe(revision);
  const install=vi.spyOn(prepared!,"install");
  blockout.apply(next,true,undefined,prepared);
  expect(install).toHaveBeenCalledOnce();
  const referenceGroup=new T.Group(),reference=new Blockout(scene,referenceGroup,groundMaterial());
  reference.apply(next,true);
  expect(walls(blockout)).toEqual(walls(reference));
  const boxes=(g:T.Group)=>g.children.find(m=>m.visible&&(m as T.InstancedMesh).isInstancedMesh &&
    (m as T.Mesh).geometry.hasAttribute("planCenter")) as T.InstancedMesh;
  for(const eye of [new T.Vector3(128,4,0),new T.Vector3(0,4,0)]){
    blockout.viewer(eye);
    reference.viewer(eye);
    const a=boxes(group),b=boxes(referenceGroup);
    expect(a.count).toBe(b.count);
    expect(a.instanceMatrix.array.slice(0,a.count*16)).toEqual(b.instanceMatrix.array.slice(0,b.count*16));
    expect(a.instanceColor!.array.slice(0,a.count*3)).toEqual(b.instanceColor!.array.slice(0,b.count*3));
    expect(blockout.distantRooms).toBe(reference.distantRooms);
  }
  blockout.apply(before,true,undefined,prepared);
  expect(install).toHaveBeenCalledOnce();
  expect(walls(blockout)).toEqual(original);
});

it("round-trips the exact 640 m patch keys and seams through the planning worker",async()=>{
  const recipe=stressWorld640(),focus={x:128,z:0};
  const worker={onmessage:undefined as unknown as (e:{data:unknown})=>Promise<void>,postMessage:vi.fn()};
  vi.stubGlobal("self",worker);
  vi.stubGlobal("document",{baseURI:"http://localhost/"});
  const terminate=vi.fn();
  vi.stubGlobal("Worker",class{
    onmessage!:(e:{data:unknown})=>void;
    terminate=terminate;
    postMessage(input:unknown){
      worker.postMessage.mockImplementation((data:unknown)=>this.onmessage({data:structuredClone(data)}));
      void worker.onmessage({data:structuredClone(input)});
    }
  });
  try{
    await import("../src/release-worker.js");
    const tiles=await regionTiles(recipe,focus,true);
    expect(tiles).toEqual(tilePlan(recipe,[focus]));
    expect(await regionTiles(recipe,{...focus},false)).toBe(tiles);
    expect(await regionTiles(recipe,{...focus,radius:4},false)).not.toBe(tiles);
    expect(terminate).toHaveBeenCalledOnce();
  }finally{vi.unstubAllGlobals();}
});

it("stages complete road and paint rows in bounded XR uploads before switching maps",async()=>{
  const {renderer,stage}=fixture();
  const width=910,height=820;
  const bytes=Uint8Array.from({length:width*height*4},(_,i)=>i%251);
  const mask=new T.DataTexture(bytes,width,height);
  mask.needsUpdate=true;
  const copies:number[]=[],result=new Uint8Array(bytes.length);
  Object.assign(renderer,{
    xr:{isPresenting:true,getSession:()=>({frameRate:72})},
    initTexture:(t:T.DataTexture)=>expect(t.source.dataReady).toBe(false),
    copyTextureToTexture:(source:T.DataTexture,dest:T.DataTexture,band:T.Box2,pos:T.Vector2)=>{
      expect(source).not.toBe(dest);
      expect(dest).toBe(mask);
      expect(dest.source.dataReady).toBe(true);
      expect(band.min).toEqual(pos);
      expect(band.max.x).toBe(width);
      const row=width*4,offset=row*pos.y;
      const slice=source.image.data!.subarray(offset,row*band.max.y);
      copies.push(slice.length);
      result.set(slice,offset);
    },
  });
  const pending=stage.prepare([],()=>null,()=>true,{mask,dispose:vi.fn()});
  for(let i=0;i<8;i++){
    stage.frame();
    await Promise.resolve();
    await Promise.resolve();
  }
  expect(await pending).toEqual([]);
  expect(copies.length).toBeGreaterThanOrEqual(3);
  expect(Math.max(...copies)).toBeLessThanOrEqual(1024*1024);
  expect(copies.reduce((a,b)=>a+b)).toBe(bytes.length);
  expect(bytes.every((v,i)=>result[i]===v)).toBe(true);
  expect(mask.image.data).toBe(bytes);
});

it("abandons a partially uploaded XR texture after a superseding move",async()=>{
  const {renderer,stage}=fixture();
  Object.assign(renderer,{xr:{isPresenting:true,getSession:()=>null},copyTextureToTexture:vi.fn()});
  const roads=new T.DataTexture(new Uint8Array(4*1024*1024),1024,1024);
  let valid=true;
  const pending=stage.prepare([],()=>null,()=>valid,{roads,dispose:vi.fn()});
  valid=false;
  stage.frame();
  expect(await pending).toBeUndefined();
  expect(renderer.copyTextureToTexture).toHaveBeenCalledOnce();
});
