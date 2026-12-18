import { expect, it, vi } from "vitest";
import * as T from "three";
import { RegionStage } from "../src/region-stage.js";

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
