import {expect,it,vi} from "vitest";
import * as T from "three";
import {previewLevel} from "../src/preview-levels.js";
import {guardLand} from "../src/guard-land.js";
import {guardDepths} from "../src/guard-depths.js";
import {guardThings} from "../src/guard-things.js";
import {guardYard} from "../src/guard-yard.js";
import {recipeText} from "../src/voxel/recipe.js";
import {fieldReader} from "../src/voxel/field.js";
import {checked,MAX_BYTES} from "../src/library.js";
import {vanRoad} from "../src/van-placement.js";
import {modelTriangles,modelBudget} from "../src/studio-assets.js";
import {Parts} from "../src/studio-mesh.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Landscape} from "../src/landscape.js";
import {faceCuts,roomFittings} from "../src/new-kinds.js";

vi.hoisted(()=>{
  for(const key of ["__forgeLibrary","__roomFittings","__surveyVan","__readSurveyVan"])vi.stubGlobal(key,true);
});
faceCuts.open=roomFittings.open=true;
const source=guardThings(guardDepths(guardLand(await previewLevel("bunker"))));
const saved=recipeText(source),old=source.studio!;
const yard=guardYard(source),s=yard.studio!,models=s.models!;
const totals=(list:typeof models)=>({
  versions:list.length,copies:list.reduce((n,a)=>n+a.poses.length,0),
  triangles:list.reduce((n,a)=>n+modelTriangles(a.model)*a.poses.length,0)
});
it("preserves the interior, every lamp and pose, and the drawing without the writer",()=>{
  const text=recipeText(yard),empty=guardYard(source,false);
  expect(recipeText(source)).toBe(saved);
  expect(recipeText(guardYard(source))).toBe(text);
  expect(recipeText(checked(JSON.parse(text)))).toBe(text);
  expect(text.length).toBeLessThan(MAX_BYTES);
  expect(empty.studio!.vans).toBeUndefined();
  expect(empty.format).toBe(source.format);
  expect({...s,vans:undefined}).toEqual(empty.studio);
  expect(s.vans).toEqual([{x:-3300,z:22100,y:-889,yaw:0}]);
  expect(s.lights).toEqual(old.lights);
  // Only the three faintest marks on the steps give way: a world holds 48.
  const kept=old.decals!.filter(d=>!(d.y<=0 && d.z>13500 && [340,355,297].includes(d.size)));
  expect(kept.length).toBe(old.decals!.length-3);
  expect(s.decals!.slice(0,kept.length)).toEqual(kept);
  expect(s.decals!.length).toBe(48);
  expect(models.slice(0,old.models!.length)).toEqual(old.models);
  old.blocks.forEach((b,i)=>{
    if(!(b.type==="floor" && ((b.x===-1610 && b.z===19525)||(b.x===22 && b.z===21400))))expect(s.blocks[i]).toEqual(b);
  });
  const result=totals(models);
  process.stdout.write(JSON.stringify({before:totals(old.models!),after:result,decals:[old.decals!.length,s.decals!.length],
    landscape:s.marks!.length,plants:s.plants!.length,bytes:text.length,format:yard.format})+"\n");
  expect(result.versions).toBeLessThanOrEqual(32);
  expect(result.copies).toBeLessThanOrEqual(64);
  expect(result.triangles).toBeLessThanOrEqual(modelBudget);
  expect(s.decals!.length).toBeLessThanOrEqual(48);
});

it("seats the tires, jambs and props and keeps a path over both depressions",()=>{
  const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
  const top=b.soil=b.terrain=fieldReader(yard).top;
  b.apply(s);
  // Blockout.apply configures water. The landscape pass supplies its levels.
  const plan=new Landscape(256);
  plan.compile(s,[],()=>true);
  b.water.rebuild(plan,s.paint!.water);
  console.log({models:totals(models),decals:s.decals!.length,plants:s.plants!.length,bytes:recipeText(yard).length});
  const road=vanRoad(s.vans![0],top)!;
  expect(road.fits).toBe(true);
  expect(road.feet).toEqual([-888,-890,-890,-890]);
  for(const [i,height] of road.feet.entries()){
    const dx=i%2?720:-720,dz=i<2?-1330:1330;
    const y=s.vans![0].y+dx*Math.tan(road.roll)/Math.cos(road.pitch)-dz*Math.tan(road.pitch);
    expect(Math.abs(height-y)).toBeLessThanOrEqual(1.001);
  }
  const floor=(x:number,z:number,y:number)=>b.floor(x/1000,z/1000,(y+80)/1000,-Infinity);
  const jambs=s.blocks.filter(v=>v.z===7940 && v.w===100 && v.h===2300);
  expect(jambs).toHaveLength(2);
  for(const v of jambs)expect(floor(v.x+v.w/2,v.z+v.d/2,v.y)).toBeCloseTo(v.y/1000,4);
  for(const a of models.slice(old.models!.length)){
    const parts=new Parts(true);
    parts.draw(a.model);
    const box=new T.Box3().setFromObject(parts.group,true);
    const boxes=parts.meshes.map(mesh=>new T.Box3().setFromObject(mesh,true).expandByScalar(.001));
    const seated=new Set(boxes.filter(v=>v.min.y<=.001));
    for(const part of seated)for(const other of boxes)if(part.intersectsBox(other))seated.add(other);
    expect(boxes.flatMap((v,i)=>seated.has(v)?[]:[a.model.parts[i].name])).toEqual([]);
    for(const p of a.poses){
      const surface=b.floor(p.x/1000,p.z/1000,(p.y+80)/1000,top(p.x,p.z)/1000)!;
      expect(p.y/1000+box.min.y*p.scale/100,a.model.parts[0].name).toBeCloseTo(surface,2);
    }
    parts.dispose();
  }
  for(const [x,z] of [[1020,22650],[-940,20775]]){
    const base=s.blocks.find(v=>!v.sketch&&v.type==="floor"&&x>v.x&&x<v.x+v.w&&z>v.z&&z<v.z+v.d)!;
    const bed=base.y+base.h;
    // A visitor's foot can bridge the smaller crack. Sample the actual
    // traced faces at a point, then check the walking surface separately.
    const bottom=b.floor(x/1000,z/1000,(bed+1)/1000,-Infinity)!;
    const center=b.sketches.floor(x/1000,z/1000,0,bottom,0);
    const rim=floor(x+610,z,bed+100)!;
    expect(floor(x,z,bed)).toBeGreaterThanOrEqual(center);
    expect(center).toBeCloseTo(bed/1000,4);
    expect(rim-center).toBeGreaterThan(.02);
    expect(rim-center).toBeLessThan(.15);
    expect(top(x,z)).toBeLessThan(bed);
    if(x>0){
      const water=b.water.waterLevel(x,z);
      expect(water).toBeGreaterThan(bed);
      expect(water).toBeLessThan(rim*1000);
    }
  }
});
