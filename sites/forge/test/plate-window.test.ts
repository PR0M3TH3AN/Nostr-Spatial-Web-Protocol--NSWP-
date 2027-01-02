import * as T from "three";
import {afterEach,expect,it} from "vitest";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {layout,studio} from "../src/voxel/studio.js";
import {Workshop} from "../src/fx.js";
import {Stickers} from "../src/decals.js";
import {site,sites} from "../src/fx-data.js";
import {plateOptions} from "../src/plate-options.js";
import type {WorldKit} from "../../shared/world.js";

function make(yaw=0, onHit?:number){
  const model=new T.Group();
  const b=new Blockout(new T.Scene(),model,groundMaterial());
  b.soil=()=>0;
  const fx=new Workshop(model,b,new Stickers(model),{context:{state:"suspended"}} as unknown as WorldKit["audio"]);
  const glass={...site("Glass"),x:1100,y:1400,z:-2200,w:3000,h:2000,yaw,...(onHit?{onHit}:{})};
  b.apply(layout({...studio(),effects:sites([glass])}));
  fx.apply(true);
  const pane=fx.fixtures.get(0) as T.Mesh;
  model.updateMatrixWorld();
  const front=new T.Vector3(0,0,1).applyQuaternion(pane.quaternion);
  const point=pane.position.clone();
  const ray=(at:T.Vector3,side=1)=>new T.Raycaster(at.clone().addScaledVector(front,side),front.clone().multiplyScalar(-side))
    .intersectObject(pane,false).length>0;
  return {fx,pane,point,front,ray,b};
}
afterEach(()=>{plateOptions.enabled=false});

it("breaks a rotated pane with no signal, passes rays through both sides and restores the original on repair",()=>{
  const {fx,pane,point,front,ray,b}=make(53);
  const before=JSON.stringify(b.state),g=pane.geometry,m=pane.material;
  expect(ray(point)).toBe(true);
  expect(fx.strike(pane,point,front)).toBeUndefined();
  plateOptions.enabled=true;
  expect(fx.strike(pane.clone(),point,front)).toBeUndefined();
  expect(fx.strike(pane,point,front)?.id).toBe(0);
  expect(fx.strike(pane,point,front)).toBeUndefined();
  expect(ray(point)).toBe(false);
  expect(ray(point,-1)).toBe(false);
  expect(ray(point.clone().add(new T.Vector3(0,.64,0)))).toBe(true);
  expect(fx.fixtures.get(0)===pane).toBe(true);
  fx.repairGlass();
  expect(pane.geometry===g && pane.material===m).toBe(true);
  expect(ray(point)).toBe(true);
  expect(JSON.stringify(b.state)).toEqual(before);
});

it("keeps signal identity in either mode and releases a cracked group after overlapping hits",()=>{
  const {fx,pane,point,front,ray}=make(0,5);
  expect(fx.strike(pane,point,front)?.site.onHit).toBe(5);
  expect(ray(point)).toBe(true);
  plateOptions.enabled=true;
  expect(fx.strike(pane,point,front)?.site.onHit).toBe(5);
  expect(fx.strike(pane,point.clone().add(new T.Vector3(.31,.06,0)),front)?.site.onHit).toBe(5);
  const count=fx.glassDebris.count;
  for(let i=0;i<51;i++)fx.tick(1/60,null,new T.Vector3(0,1,1),false,false,()=>false);
  expect(fx.glassDebris.count).toBeGreaterThan(count);
  const falling=fx.root.children.find(m=>m.name==="forge-plate-fragment") as T.Mesh;
  expect(falling.geometry.groups.some(g=>g.materialIndex===2)).toBe(true);
  expect(falling.userData.nswpNoHit).toBe(true);
  fx.restart();
  expect(fx.glassDebris.count).toBe(0);
  expect(ray(point)).toBe(true);
  expect(fx.testGlass()).toBe(true);
  expect(fx.testGlass()).toBe(true);
  fx.apply(true);
});
