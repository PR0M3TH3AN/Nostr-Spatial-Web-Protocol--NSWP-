import * as T from "three";
import { expect, it } from "vitest";
import { Landscape } from "../src/landscape.js";
import { Ribbons } from "../src/ribbons.js";
import { studio, type Mark } from "../src/voxel/studio.js";

const strand: Mark = {
  kind:"river", radius:460, points:[[500,-2200,7500],[500,-1500,7500],[500,0,3600]],
  falls:{layer:true, style:"braid", seed:37, rate:130},
};
function setup(){
  const group = new T.Group();
  const clock = {value:0};
  const ribbons = new Ribbons(group,clock,new T.Vector4(0,1,0,-1),new T.Vector4(0,1,1,0));
  const mesh = group.getObjectByName("forge-ribbons") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  return {ribbons,mesh,group,clock};
}

it("composites independently paced strands in one batch without moving or re-cutting the river",()=>{
  const river: Mark = {...strand,falls:undefined};
  const other: Mark = {...strand,falls:{layer:true,style:"torrent",seed:17,rate:65}};
  const plan = new Landscape();
  plan.compile({...studio(),marks:[river]},[],()=>true);
  const before = plan.levels.slice();
  const {ribbons,mesh,group,clock} = setup();
  ribbons.rebuild([river],plan);
  expect(mesh.visible).toBe(false);
  ribbons.rebuild([river,strand,other],plan);
  expect(mesh.visible).toBe(true);
  expect(group.children.length).toBe(1);
  expect(mesh.material.uniforms.clockS).toBe(clock);
  expect(mesh.material.forceSinglePass).toBe(true);
  expect(mesh.material.depthWrite).toBe(false);
  const lane = mesh.geometry.getAttribute("lane");
  expect(lane.getZ(0)).toBeCloseTo(1.3);
  expect(lane.getZ(lane.count-1)).toBeCloseTo(.65);
  expect(lane.getW(0)).not.toEqual(lane.getW(lane.count-1));
  expect(plan.levels.every((level,i)=>level===before[i])).toBe(true);
  ribbons.rebuild([],undefined);
  expect(mesh.visible).toBe(false);
  expect(mesh.geometry.index!.count).toBe(0);
});

it("keeps the lip, drops downhill, and fades the foot into standing water",()=>{
  const {ribbons,mesh} = setup();
  const plan = new Landscape();
  plan.compile({...studio(),sea:4300},[],()=>true);
  ribbons.rebuild([strand],plan);
  const {position,lane,form} = mesh.geometry.attributes;
  expect(position.getY(2)).toBeCloseTo(7.55,1);
  expect(form.getW(2)).toBe(0);
  expect(form.getW(position.count-8)).toBe(0);
  expect(form.getW(17)).toBe(1);
  for(let i=7;i<position.count;i+=5) expect(lane.getY(i)).toBeGreaterThan(lane.getY(i-5));
});

it("bounds the entire batch, including vertical trails and repeated controller samples",()=>{
  const {ribbons,mesh} = setup();
  const vertical:Mark = {...strand,points:[[0,0,9000],[0,0,9000],[0,0,2000]]};
  ribbons.rebuild(Array(512).fill(vertical),undefined);
  expect(mesh.geometry.index!.count/3).toBeLessThanOrEqual(32768);
  for(const attribute of Object.values(mesh.geometry.attributes))expect(attribute.array.every(Number.isFinite)).toBe(true);
  ribbons.rebuild([{...strand,points:[[0,0,3000],[0,0,3000]]}],undefined);
  expect(mesh.visible).toBe(false);
});
