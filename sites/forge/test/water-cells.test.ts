import "../place-switches.js";
import {readFileSync} from "node:fs";
import * as T from "three";
import {expect,it,vi} from "vitest";
import {Landscape} from "../src/landscape.js";
import {checked} from "../src/library.js";
import {adjustedStudio} from "../src/voxel/field.js";
import {waterWays} from "../src/own-bodies.js";
import {surfaceCells,WaterCells} from "../src/water-cells.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {waterGeometry} from "../src/water-geometry.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

it("measures the submitted sheet on the four original drawings",async()=>{
  const file=(name:string)=>JSON.parse(readFileSync(new URL("../"+name+".json",import.meta.url),"utf8"));
  const sizes:number[]=[];
  for(const name of ["guard","woodland","lantern-tarn","palm-bay"]){
    const raw=name==="guard"?await (await import("../place-levels.js")).levelRecipe("guard"):
      name==="woodland"?(await import("../woodland.mjs")).woodland():name==="palm-bay"?(await import("../src/palm-bay.js")).palmBay():file(name);
    const r=checked(raw.recipe??raw),s=adjustedStudio(r)!;
    const plan=new Landscape(r.boundsMm[3]/125);
    plan.refreshChannels(s);
    const ways=waterWays(s,plan),g=waterGeometry(plan,ways.swell,ways.rolls,undefined,ways.own);
    const before=g.index!.count/3,p=g.attributes.position!,a=g.index!.array,counts=new Map<string,number>();
    for(let i=0;i<a.length;i+=6){
      const k=a[i],l=a[i+2],key=[p.getY(k),Math.abs(p.getX(l)-p.getX(k)),Math.abs(p.getZ(l)-p.getZ(k))].join("/");
      counts.set(key,(counts.get(key)??0)+1);
    }
    const original=a.slice(),work=surfaceCells(g,r,(s.paint?.waterFX?.still?.height??0)/1000);
    let part=work.next();
    while(!part.done)part=work.next();
    const eye=name==="guard"?new T.Vector3(8.18,-1.4,-24.87):name==="lantern-tarn"?new T.Vector3(-45,6,63.5):new T.Vector3();
    const after=ways.rolls||g.groups.length||!part.value?before:part.value.update(eye,3000).drawRange.count/3;
    console.log("CELLS",name,before,after,[...counts].sort((a,b)=>b[1]-a[1])[0]);
    expect(original.every((id,i)=>a[i]===id)).toBe(true);
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThanOrEqual(before);
    sizes.push(before-after);
  }
  expect(sizes[0]).toBeGreaterThan(10000);
},30000);

function square(){
  const g=new T.PlaneGeometry(8,8,8,8).rotateX(-Math.PI/2);
  const p=g.attributes.position!;
  for(let i=0;i<p.count;i++)p.setY(i,0);
  for(const [name,n] of [["current",4],["shore",1],["channel",1],["lateral",1],["impact",1]] as const)
    g.setAttribute(name,new T.BufferAttribute(new Float32Array(n*p.count),n));
  return g;
}
it("keeps every edge sample, all nearby corners and both triangles of a visible wave",()=>{
  const g=square(),r=newRecipe(2);
  r.terrain.heightMm=0;r.terrain.baseMm=-2000;
  const work=surfaceCells(g,r,.01);
  let step=work.next();while(!step.done)step=work.next();
  const run=step.value!,eye=new T.Vector3();
  expect(run.update(eye,1000).drawRange.count).toBe(384);
  const far=run.update(eye.set(0,0,200),1000);
  expect(far.drawRange.count).toBe(192);
  const ids=far.index!.array.slice(0,192),edges=new Map<string,number>();
  for(let i=0;i<ids.length;i++){
    const a=ids[i]!,b=ids[i-i%3+(i+1)%3]!,key=[Math.min(a,b),Math.max(a,b)].join("/");
    edges.set(key,(edges.get(key)??0)+1);
  }
  expect([...edges.values()].filter(n=>n===1)).toHaveLength(32);
  expect(Math.max(...edges.values())).toBe(2);
  expect(run.update(eye,6000).drawRange.count).toBe(384);
});
it("immediately returns full water on a dig, a room or a level change",()=>{
  const g=square(),model=new T.Group(),m=new T.Mesh(g),c=new T.PerspectiveCamera(),water=new WaterCells();
  const driver={getDrawingBufferSize:(v:T.Vector2)=>v.set(1280,900)} as T.WebGLRenderer;
  const r=newRecipe(4);r.terrain.heightMm=0;r.terrain.baseMm=3000;
  const draw=(recipe:typeof r)=>{
    let count=0;
    for(let i=0;i<10;i++){
      water.begin(m,recipe,0,model,c,driver);
      count=m.geometry.drawRange.count;water.end();
      expect(m.geometry).toBe(g);
    }
    return count;
  };
  expect(draw(r)).toBe(0);
  expect(draw({...r,edits:[{id:1,op:"dig",radiusMm:1000,pointsMm:[[0,0,0]]}]})).toBe(384);
  expect(draw(r)).toBe(0);
  const block={type:"room",x:-2000,z:-2000,y:0,w:4000,d:4000,h:3000,thickness:200};
  expect(draw({...r,studio:{blocks:[block]} as never})).toBe(384);
  expect(draw(r)).toBe(0);
  m.geometry=square().translate(0,4,0);
  const other=m.geometry;
  water.begin(m,r,0,model,c,driver);
  expect(m.geometry.drawRange.count).toBeGreaterThan(0);
  water.end();expect(m.geometry).toBe(other);
});
