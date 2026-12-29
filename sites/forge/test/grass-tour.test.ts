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
    // Recover sowing order from the jittered 30 cm rows, independently of
    // how the two densities are packed into the same buffers.
    const planted=full[i].slice().sort((a,b)=>Math.round(a[14]/.3)-Math.round(b[14]/.3)||a[12]-b[12]);
    expect(patches(mesh)).toEqual(planted.filter((_,index)=>index%2===0));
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

it("keeps density changes off the upload path, including while the bank is bare",()=>{
  const {tour,flowers,reeds}=setup();
  const meshes=[flowers,reeds];
  const bounds=meshes.map(m=>vi.spyOn(m,"computeBoundingSphere"));
  const versions=()=>meshes.map(m=>[m.instanceMatrix.version,m.instanceColor!.version]);
  const original=versions(), all=tour.cost();
  for(let pass=0;pass<2;pass++){
    tour.show("bare",true);
    expect(tour.cost().patches).toBe(0);
    tour.show("meadow");
    expect(tour.cost().patches).toBe(67);
    tour.show("reeds");
    expect(tour.cost().patches).toBe(14);
    tour.show("both");
    expect(tour.cost().patches).toBe(81);
    tour.reset();
    expect(tour.cost()).toEqual(all);
  }
  expect(versions()).toEqual(original);
  for(const rebuild of bounds)expect(rebuild).not.toHaveBeenCalled();
  tour.dispose();
});

it("recovers a full bank with fresh wind and controls after leaving at either density",()=>{
  const host=new T.Group(), prior=new T.Group();
  host.add(prior);
  const first=setup();
  const baseline=[first.flowers,first.reeds].map(patches), cost=first.tour.cost();
  for(let visit=0;visit<2;visit++){
    const current=visit===0?first:setup();
    host.add(current.tour.group);
    expect(host.children).toHaveLength(2);
    expect(current.tour.cost()).toEqual(cost);
    expect([current.flowers,current.reeds].map(patches)).toEqual(baseline);
    if(current!==first){
      first.row("fewer").act();
      first.tour.reset();
      first.tour.dispose();
      expect(first.tour.cost().patches).toBe(0);
      expect(current.tour.cost()).toEqual(cost);
      expect(current.flowers.geometry).not.toBe(first.flowers.geometry);
      expect(current.reeds.material).not.toBe(first.reeds.material);
      const s={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
      (current.reeds.material as T.Material).onBeforeCompile(s,{} as T.WebGLRenderer);
      expect(s.uniforms.forgeWindClock).toBe(current.wind.clock);
      expect(s.uniforms.forgeWindClock).not.toBe(first.wind.clock);
    }
    current.tour.show("bare",current===first);
    current.tour.dispose();
    expect(host.children).toHaveLength(1);
    expect(host.children[0]).toBe(prior);
  }
});

it("restores the same short population after a partial view rearranges instance slots",()=>{
  const {tour,flowers}=setup();
  tour.group.updateMatrixWorld();
  const full=patches(flowers), bounds=flowers.boundingSphere!.clone();
  tour.show("meadow",true);
  const thin=patches(flowers);
  tour.reset();
  const partial=new T.Frustum();
  for(const plane of partial.planes)plane.setComponents(1,0,0,.35);
  const version=flowers.instanceMatrix.version;
  const count=flowers.select(partial);
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(full.length);
  expect(flowers.instanceMatrix.version).toBeGreaterThan(version);
  flowers.onBeforeRender();
  flowers.onAfterRender();
  tour.show("meadow",true);
  expect(patches(flowers)).toEqual(thin);
  tour.reset();
  expect(patches(flowers)).toEqual(full);
  expect(flowers.boundingSphere!.equals(bounds)).toBe(true);
  tour.dispose();
});
