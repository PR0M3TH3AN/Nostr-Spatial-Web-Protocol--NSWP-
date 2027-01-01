import { it,expect,vi } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { Planting } from "../src/planting.js";
import { pictures } from "../src/plant-card-worker.js";
import { canOrderFoliage, plantOrderFor } from "../src/plant-order.js";
import { ViewInstances, Visibility } from "../src/visibility.js";
import { Wind } from "../src/wind.js";

vi.mock("../src/render-defaults.js",async load=>{
  const {renderDefaults}=await load<typeof import("../src/render-defaults.js")>();
  return {renderDefaults:{...renderDefaults,plantOrder:true}};
});

it("requires explicit opt-in and ignores browser parameters outside the trial",()=>{
  expect(plantOrderFor(false,"?plantOrder=near",false)).toBe(false);
  expect(plantOrderFor(true,"?plantOrder=near",false)).toBe(true);
  expect(plantOrderFor(true,"?plantOrder=near&plantOrder=near",false)).toBe(false);
  expect(plantOrderFor(false,"",true)).toBe(true);
});

function crowns(){
  const g=new T.BoxGeometry(.4,.4,.4),m=new T.MeshLambertMaterial({alphaTest:.4});
  const mesh=new ViewInstances(g,m,40);
  mesh.count=3;
  mesh.userData.detail=1;
  mesh.userData.low=false;
  const fade=new T.InstancedBufferAttribute(new Float32Array(120),3);
  const level=fade.clone();
  g.setAttribute("forgeLevel",level);
  g.setAttribute("forgeFade",fade);
  return {mesh,m,fade,level};
}

it("rejects large, translucent, fading, mixed-detail and unknown batches",()=>{
  const {mesh,m,fade,level}=crowns();
  expect(canOrderFoliage(mesh)).toBe(true);
  for(const attr of [fade,level]){
    for(const v of [-1,.25,1,NaN]){
      attr.setX(2,v);
      expect(canOrderFoliage(mesh)).toBe(false);
    }
    attr.setX(2,0);
  }
  mesh.count=40;expect(canOrderFoliage(mesh)).toBe(false);mesh.count=3;
  for(const key of ["low","treeLoading"]){
    mesh.userData[key]=true;expect(canOrderFoliage(mesh)).toBe(false);mesh.userData[key]=false;
  }
  for(const key of ["transparent","alphaHash","stencilWrite","depthTest","depthWrite"] as const){
    m[key]=!m[key];expect(canOrderFoliage(mesh)).toBe(false);m[key]=!m[key];
  }
  mesh.geometry.deleteAttribute("forgeFade");
  expect(canOrderFoliage(mesh)).toBe(false);
});

it("moves only matching slot data, keeps all shadow instances and uploads nothing on a repeated view",()=>{
  const {mesh,fade,level}=crowns();
  const group=new T.Group(), view=new Visibility(), camera=new T.PerspectiveCamera(75,1,.01,100);
  group.add(mesh);
  for(const [i,z] of [-15,-9,-12].entries()){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z));
    mesh.setColorAt(i,new T.Color(i,0,0));
    fade.setY(i,10+i);level.setZ(i,20+i);
  }
  mesh.nearFirst=canOrderFoliage(mesh);
  group.updateMatrixWorld();camera.updateMatrixWorld();
  view.begin(group,camera);view.end(group);
  expect(mesh.count).toBe(3);
  expect([0,1,2].map(i=>[mesh.instanceMatrix.array[i*16+14],mesh.instanceColor!.getX(i),fade.getY(i),level.getZ(i)]))
    .toEqual([[-9,1,11,21],[-12,2,12,22],[-15,0,10,20]]);
  const version=mesh.instanceMatrix.version;
  view.begin(group,camera);view.end(group);
  expect(mesh.instanceMatrix.version).toBe(version);
});

it("selects settled far cards on publication without changing sun and eye indices",()=>{
  const b=new Planting(new T.Group(),new Wind(),new T.Vector3(0,1.6,0));
  b.apply([90000,76000,83000].map(z=>({kind:"pine" as const,x:0,z})),()=>0,original,()=>true);
  const look=()=>{for(let i=0;i<40;i++)b.viewer(0,0,false,1.6,new T.Vector3(0,1.6,0),.01);};
  look();
  const key=[...b.batches.values()][0].userData.formKey;
  b.cards.add(key,pictures({kind:"pine"},16));look();
  const mesh=b.batches.get(key+"@card")! as ViewInstances;
  expect(mesh.nearFirst).toBe(true);
  const g=mesh.geometry;
  expect(g.drawRange.count).toBe(6);
  (mesh.onBeforeShadow as ()=>void)();
  expect(g.drawRange).toEqual({start:6,count:g.index!.count-6});
  (mesh.onAfterShadow as ()=>void)();
  expect(g.drawRange).toEqual({start:0,count:6});
});
