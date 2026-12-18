import { expect, it } from "vitest";
import * as T from "three";
import { Crags } from "../src/crags.js";
import type { Mark } from "../src/voxel/studio.js";

const river:Mark={kind:"river",radius:1450,points:[[0,-2200,7100],[0,0,3000]],falls:{rocks:100}};
const bed=()=>3000;
const overhead=(x:number,z:number)=>new T.Ray(new T.Vector3(x*.001,24,z*.001),new T.Vector3(0,-1,0));

it("anchors rocks to terrain and restores the same stones after removing an override",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([river],undefined,bed);
  const mesh=group.getObjectByName("forge-crags") as T.Mesh;
  const start=mesh.geometry.attributes.position.array.slice();
  const hit=crags.hit(overhead(start[0]*1000,start[2]*1000))!;
  const stone=crags.pick(hit)!;
  expect(stone.mark).toBe(0);
  expect(crags.support(hit.x*1000,hit.z*1000,24000)).toBeCloseTo(hit.y*1000);
  const move={id:stone.id,x:7000,z:2000,scale:150};
  crags.rebuild([{...river,falls:{rocks:100,edits:[move]}}],undefined,bed);
  const moved=crags.hit(overhead(move.x,move.z))!;
  expect(crags.pick(moved)).toEqual({...move,mark:0});
  crags.rebuild([{...river,falls:{rocks:100,edits:[move]}}],undefined,()=>bed()+600);
  expect(crags.support(move.x,move.z,Infinity)).toBeCloseTo(moved.y*1000+600);
  crags.rebuild([{...river,falls:{rocks:100,edits:[{id:stone.id,hide:true}]}}],undefined,bed);
  expect(crags.hit(overhead(move.x,move.z))).toBeUndefined();
  expect(crags.support(move.x,move.z,Infinity)).toBe(-Infinity);
  expect(mesh.geometry.attributes.position.array.length).toBeLessThan(start.length);
  crags.rebuild([river],undefined,bed);
  expect(mesh.geometry.attributes.position.array).toEqual(start);
  expect(group.children).toHaveLength(1);
  crags.rebuild([{...river,falls:undefined}],undefined,bed);
  expect(mesh.visible).toBe(false);
  expect(crags.pick(hit)).toBeUndefined();
});

it("bounds a dense cliff to one opaque draw and skips missing beds",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([river],undefined,()=>NaN);
  expect(group.children).toHaveLength(0);
  let sampled=0;
  crags.rebuild(Array(128).fill(river),undefined,()=>{sampled++;return 3000;});
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhongMaterial>;
  expect(group.children).toHaveLength(1);
  expect(sampled).toBe(72);
  expect(mesh.geometry.index!.count/3).toBeLessThan(10000);
  expect(mesh.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
  expect(mesh.material.transparent).toBe(false);
});

it("reduces remote clusters without changing contact, editing or the single draw",()=>{
  const group=new T.Group(),crags=new Crags(group);
  const shifted=(x:number):Mark=>({...river,points:[[x,5500,7100],[x,7700,3000]]});
  crags.rebuild([shifted(6000),shifted(-27000)],undefined,bed);
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry>;
  const g=mesh.geometry, ix=g.index!, pos=g.attributes.position;
  const exact=ix.array.slice();
  const ray=overhead(pos.getX(0)*1000,pos.getZ(0)*1000);
  const hit=crags.hit(ray)!;
  const stone=crags.pick(hit);
  crags.viewer(new T.Vector3(6,3,6));
  const mixed=g.drawRange.count;
  expect(mixed).toBeLessThan(exact.length);
  crags.viewer(new T.Vector3(6,3,80));
  expect(g.drawRange.count).toBeLessThan(mixed);
  expect(g.drawRange.count).toBeLessThan(exact.length*.61);
  expect(ix.array.slice(0,g.drawRange.count).every(i=>i<pos.count)).toBe(true);
  const version=ix.version;
  crags.viewer(new T.Vector3(6,3,30));
  expect(ix.version).toBe(version);
  expect(crags.hit(ray)).toEqual(hit);
  expect(crags.pick(hit)).toEqual(stone);
  expect(crags.support(hit.x*1000,hit.z*1000,24000)).toBeCloseTo(hit.y*1000);
  crags.viewer(new T.Vector3(-10,3,6));
  expect(g.index).toBe(ix);
  expect(g.drawRange.count).toBe(exact.length);
  expect(ix.array).toEqual(exact);
  expect(group.children).toHaveLength(1);
});
