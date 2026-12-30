import "../place-switches.js";
import {expect,it,vi} from "vitest";
import * as T from "three";
import {guardScene} from "../bake-place-scene.js";
import {x10} from "../src/x10-spots.js";
import {Landscape} from "../src/landscape.js";
import {shaderFunction} from "./run-glsl.js";
vi.hoisted(()=>{vi.stubGlobal("__waterMirror",true);vi.stubGlobal("__questTour",true);vi.stubGlobal("__bedLight",true);});

const outside=[.8,.4,.9],indoor=[.097,.088,.078];
const pump=x10.find(s=>s.id==="flooded")!;
function pixel(x:number,y:number,offset:number,level:number){
  const eye=new T.PerspectiveCamera(90,640/900,.05,500);
  eye.position.set(pump.x,pump.y+1.6,pump.z);
  eye.rotation.y=(pump.yaw+70)*Math.PI/180;
  eye.translateX(offset);eye.updateMatrixWorld();
  const ray=new T.Vector3((x+.5)/320-1,1-(y+.5)/450,0).unproject(eye).sub(eye.position);
  return ray.multiplyScalar((level-eye.position.y)/ray.y).add(eye.position);
}

async function drawing(){
  const {b,studio,model}=await guardScene(),level=studio.sea!/1000;
  Object.defineProperty(b.water,"visible",{value:true});
  const {fragmentShader:f,uniforms:u}=(model.getObjectByName("forge-water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material;
  const ambient=shaderFunction(f,"waterAmbient");
  function stand(id:string){
    const {x,y,z}=x10.find(s=>s.id===id)!;
    b.water.lamps.frame(b,new T.Vector3(x,y+1.6,z),.3);
    const box=u.waterRoom.value as T.Vector4,roof=u.waterRoof.value as T.Vector3;
    const {width,data}=u.shoreMap.value.image;
    const fields={waterRoom:box.toArray(),waterRoof:roof.toArray(),shoreMap:0,waterSpan:u.waterSpan.value,
      floor:Math.floor,mod:(a:number,b:number)=>a%b,exp2:(v:number)=>2**v,float:Number,
      textureSize:()=>[width,width],ivec2:(v:number[])=>v.map(Math.floor),
      texelFetch:(_:unknown,[i,j]:number[])=>Array.from(data.slice((i+j*width)*4,(i+j*width)*4+4),(n:any)=>n/255)};
    const expression=/bool roof=([^;]+);/.exec(f)![1];
    const covered=shaderFunction("float coverAt(vec3 p,float lift){return "+expression+"?1.:0.;}","coverAt",{
      ...fields,lampRoom:([x,z]:number[])=>x>box.x&&x<box.z&&z>box.y&&z<box.w,
      waterCover:f.includes("float waterCover(")?shaderFunction(f,"waterCover",fields):undefined,
    });
    return (p:T.Vector3)=>ambient(outside,covered(p.toArray(),0));
  }
  return {b,f,level,stand};
}

it("flooded-left sees indoor water beyond the pump doorway in both eyes, also from the dry corridor and the yard",async()=>{
  const {stand,level}=await drawing();
  const behind=pixel(64,630,-.0315,level),near=pixel(72,750,-.0315,level);
  expect(behind.x).toBeCloseTo(5.762,3);
  expect(behind.z).toBeCloseTo(-22.777,3);
  expect(near.z).toBeCloseTo(-23.630,3);
  for(const id of ["flooded","corridor","yard"]){
    const color=stand(id);
    for(const eye of [-.0315,.0315]){
      expect(color(pixel(64,630,eye,level))).toEqual(indoor);
      expect(color(pixel(72,750,eye,level))).toEqual(indoor);
    }
    for(const z of [-24.001,-24,-23.999])expect(color(new T.Vector3(7,level,z))).toEqual(indoor);
    expect(color(new T.Vector3(7,level,-26))).toEqual(indoor);
    expect(color(new T.Vector3(4.99,level,-26))).toEqual(outside);
    expect(color(new T.Vector3(7,level+.5,-26))).toEqual(outside);
  }
});

it("walking does not repaint the shore, removing the roof or switching to rolling water clears its shade",async()=>{
  const {b,level,stand}=await drawing(),here=new T.Vector3(7,level,-26);
  const {texture,data}=b.water.coast;
  const rg=()=>data.filter((_,i)=>i%4<2),before=rg();
  expect(stand("yard")(here)).toEqual(indoor);
  const v=texture.version;
  expect(stand("flooded")(here)).toEqual(indoor);
  expect(texture.version).toBe(v);
  expect(rg()).toEqual(before);
  const room=b.state.blocks.find(o=>o.type==="room"&&o.x===5000&&o.z===-28000)!;
  delete room.roof;
  b.structureRevision++;
  expect(stand("yard")(here)).toEqual(outside);
  Object.defineProperty(b.water,"rollingLevel",{value:level});
  expect(stand("flooded")(new T.Vector3(7,level,-23))).toEqual(outside);
});

it("lets the lamp, glint and picture fade to the same base on the two sides of the sill",async()=>{
  const {f}=await drawing(),share=shaderFunction(f,"roomShare");
  const box=[5,-28,9,-24];
  expect(share([7,-26],box,.3)).toBe(1);
  expect(share([7,-24.001],box,.3)).toBeLessThan(.001);
  expect(share([7,-23.999],box,.3)).toBe(0);
  expect(f).toContain("bool roof=waterCover(");
  expect(f).toContain("lampLit*=localLight");
  expect(f).toContain("lampGlint*=localLight");
  expect(f).toContain("if(mirror>0. && atBank && localLight>0.)");
  expect(f).toContain("beam*localLight");
});

it("keeps open water outside a turned building in daylight",async()=>{
  const {b,level,stand}=await drawing();
  const i=b.state.blocks.findIndex(o=>o.type==="room"&&o.x===5000&&o.z===-28000);
  const room=b.state.blocks[i]!,plan=b.roomGeometry.plans[i]!;
  room.frame={x:7000,z:-26000,angle:4500};
  const transform=new T.Matrix4().makeTranslation(7,0,-26).multiply(new T.Matrix4().makeRotationY(-Math.PI/4))
    .multiply(new T.Matrix4().makeTranslation(-7,0,26));
  plan.bounds.applyMatrix4(transform);
  plan.matrix.copy(transform);
  plan.inverse.copy(transform).invert();
  const color=stand("yard");
  expect(color(new T.Vector3(6.8,level,-28.4))).toEqual(indoor);
  expect(color(new T.Vector3(4.8,level,-28.4))).toEqual(outside);
  expect(color(new T.Vector3(9.2,level,-28.4))).toEqual(outside);
});

it("rebuilds the Guard shore after a rolling sea used both spare channels between draws",async()=>{
  const {b,level,stand}=await drawing(),{water}=b,{coast}=water;
  const plan=new Landscape(1280);
  plan.refreshChannels(b.state);
  water.rebuild(plan,b.state.paint?.water??"Lagoon",new T.BufferGeometry());
  const ground=()=>-3000;
  coast.update(plan,ground);
  const flood=()=>[pixel(64,630,-.0315,level),pixel(72,750,.0315,level),new T.Vector3(7,level,-26),
    new T.Vector3(4.99,level,-26),new T.Vector3(25,level,25)].map(stand("yard"));
  expect(coast.side).toBe(320);
  expect(flood()).toEqual([indoor,indoor,indoor,outside,outside]);
  const original=coast.data.slice();
  coast.update(plan,ground,{surf:1});
  const swell=coast.data.slice();
  expect(flood()).toEqual([outside,outside,outside,outside,outside]);
  expect(coast.data.every((n,i)=>n===swell[i])).toBe(true);
  coast.update(plan,ground);
  expect(flood()).toEqual([indoor,indoor,indoor,outside,outside]);
  coast.update(plan,ground,{surf:1});
  coast.update(plan,ground);
  expect(flood()).toEqual([indoor,indoor,indoor,outside,outside]);
  expect(coast.data.every((n,i)=>n===original[i])).toBe(true);
});
