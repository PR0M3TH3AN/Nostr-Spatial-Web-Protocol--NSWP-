import { expect, it, vi } from "vitest";
import * as T from "three";
import { createGrassTour } from "../src/grass-tour.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { ViewInstances } from "../src/visibility.js";
import { original } from "../src/catalog.js";

function setup() {
  const wind=new Wind(), tour=createGrassTour(wind);
  const flowers=tour.group.getObjectByName("forge-cover-flowers") as ViewInstances;
  const reeds=tour.group.getObjectByName("forge-cover-reeds") as ViewInstances;
  const bank=tour.group.getObjectByName("forge-grass-tour-bank") as T.Mesh;
  const refresh=vi.fn();
  const rows=tour.rows("sample",refresh);
  const row=(name:string)=>rows.find(r=>r.id==="fg-grass-tour-"+name)!;
  return {wind,tour,flowers,reeds,bank,rows,row,refresh};
}

function patches(mesh:ViewInstances) {
  const matrix=new T.Matrix4(), tint=new T.Color();
  return Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,matrix);
    mesh.getColorAt(i,tint);
    return [...matrix.elements,...tint.toArray()];
  });
}

it("puts flower roots on dry land and all reeds under the surface of the display",()=>{
  const {tour,flowers,reeds,bank}=setup();
  tour.group.updateMatrixWorld();
  const ray=new T.Raycaster(), point=new T.Vector3();
  ray.ray.direction.set(0,-1,0);
  for(const mesh of [flowers,reeds]){
    expect(mesh).toBeInstanceOf(ViewInstances);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.count).toBeGreaterThan(10);
    for(const patch of patches(mesh)){
      point.fromArray(patch,12).applyMatrix4(mesh.matrixWorld);
      ray.ray.origin.set(point.x,1,point.z);
      const [hit]=ray.intersectObject(bank,false);
      const depth=3*(hit.point.y-point.y);
      if(mesh===flowers){
        expect(hit.point.y).toBeGreaterThan(0);
        expect(Math.abs(depth)).toBeLessThan(.024);
      }else{
        expect(hit.point.y).toBeCloseTo(0,5);
        expect(depth).toBeGreaterThan(.05);
        expect(depth).toBeLessThanOrEqual(.58);
      }
    }
  }
  const blooms=patches(flowers).filter(p=>p[18]===1);
  expect(new Set(blooms.map(p=>Math.floor(4*p[16]))).size).toBe(4);
  tour.dispose();
});

it("switches views and thins the same stand without allocating replacement meshes",()=>{
  const {tour,flowers,reeds,row,rows}=setup();
  const all=tour.cost(), full=[flowers,reeds].map(patches);
  expect(rows.every(r=>r.section==="sample" && !r.hidden?.())).toBe(true);
  expect(row("both").on?.()).toBe(true);
  expect(all.draws).toBe(3);
  expect(all.triangles).toBeLessThan(20000);
  row("meadow").act();
  const dry=tour.cost();
  expect(dry).toMatchObject({draws:2,patches:flowers.count});
  row("reeds").act();
  const wet=tour.cost();
  expect(wet).toMatchObject({draws:2,patches:reeds.count});
  row("bare").act();
  const bare=tour.cost();
  expect(bare).toMatchObject({draws:1,patches:0});
  expect(dry.triangles+wet.triangles-bare.triangles).toBe(all.triangles);
  row("fewer").act();
  row("both").act();
  expect(row("fewer").on?.()).toBe(true);
  expect(tour.cost().triangles-bare.triangles).toBeLessThanOrEqual(.53*(all.triangles-bare.triangles));
  for(const [i,mesh] of [flowers,reeds].entries()){
    expect(tour.group.getObjectByName(mesh.name)).toBe(mesh);
    expect(patches(mesh)).toEqual(full[i].filter((_,index)=>index%2===0));
  }
  row("fewer").act();
  expect([flowers,reeds].map(patches)).toEqual(full);
  tour.show("reeds",true);
  tour.reset();
  expect(tour.cost()).toEqual(all);
  expect([flowers,reeds].map(patches)).toEqual(full);
  tour.dispose();
});

it("leaves the map's planting, wind and other children alone and releases each resource once",()=>{
  const {wind,tour,flowers,reeds,bank,row,rows,refresh}=setup();
  const host=new T.Group(), plants=new Planting(host,wind);
  plants.apply([{kind:"grass",x:0,z:0},{kind:"fern",x:450,z:100}],()=>0,original,()=>true);
  const previous=host.children.slice(), counts=[...plants.batches.values()].map(m=>m.count);
  const released=vi.fn();
  for(const obj of [bank.geometry,bank.material,flowers,flowers.geometry,flowers.material,
    reeds,reeds.geometry,reeds.material] as T.EventDispatcher<any>[])obj.addEventListener("dispose",released);
  host.add(tour.group);
  const start=wind.vector.value.clone();
  for(const mesh of [flowers,reeds]){
    const s={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    (mesh.material as T.Material).onBeforeCompile(s,{} as T.WebGLRenderer);
    expect(s.uniforms.forgeWind).toBe(wind.vector);
    expect(s.uniforms.forgeWindClock).toBe(wind.clock);
  }
  row("reeds").act();
  row("fewer").act();
  tour.dispose();
  tour.dispose();
  row("both").act();
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(released).toHaveBeenCalledTimes(8);
  expect(rows.every(r=>r.hidden?.())).toBe(true);
  expect(tour.cost()).toEqual({draws:0,triangles:0,patches:0});
  expect(tour.group.parent).toBeNull();
  expect(host.children).toEqual(previous);
  expect([...plants.batches.values()].map(m=>m.count)).toEqual(counts);
  expect(wind.vector.value).toEqual(start);
});
