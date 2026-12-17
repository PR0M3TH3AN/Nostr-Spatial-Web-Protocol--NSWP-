import {expect,it} from "vitest";
import {normalize,recipeText,type Stroke} from "../src/voxel/recipe.js";
import {studio,layout,type Block,type Mark} from "../src/voxel/studio.js";
import {BrushCache,chunkField,fieldAt,fieldReader,foundationChunks} from "../src/voxel/field.js";
import {smoothTarget} from "../src/voxel/smooth.js";
import {applyEdit,difference} from "../src/collaboration.js";
import {Landscape} from "../src/landscape.js";

const flat=normalize({seed:5,terrain:{heightMm:0},studio:studio()});
const profile={core:10,height:400,noise:0,scale:2000,curve:"round"} as const;

it.each(["add","dig"] as const)("repairs a narrow %s outlier taller than the brush radius in one strong pass",op=>{
  const edits:Stroke[]=[];
  const sign=op==="add"?1:-1;
  edits.push({id:1,op,radiusMm:500,pointsMm:[[0,4000,0],[0,4000+sign*1750,0]]});
  const before=normalize({...flat,edits});
  const {top}=fieldReader(before);
  const spike=top(0,0);
  expect(spike).toBe(4000+sign*2250);
  const target=smoothTarget(top,0,spike,0,1000);
  expect(target).toBe(4000);
  const stroke:Stroke={id:11,op:"smooth",strength:3,radiusMm:1000,profile,pointsMm:[[0,target,0]]};
  const after=applyEdit(before,{stroke});
  const read=fieldReader(after);
  expect(read.top(0,0)).toBe(4000);
  for(let h=1250;h<=6750;h+=125)expect(Math.sign(read(0,h,0))).toBe(Math.sign(h-4000));
  expect(read.top(1050,0)).toBe(top(1050,0));
  const cached=new BrushCache().prepare(after);
  for(const cx of [-1,0]){
    const key={cx,cy:0,cz:0};
    const original=chunkField(after,key).values;
    expect(cached(key).values.every((v,i)=>v===original[i])).toBe(true);
  }
  expect(top(0,0)).toBe(spike);
});
it("uses successive bounded passes when the peak is more than a full working layer high",()=>{
  expect(smoothTarget(()=>4000,0,12000,0,1000)).toBeLessThan(12000);
  expect(smoothTarget(()=>4000,0,-4000,0,1000)).toBe(-4000);
  expect(smoothTarget((x,z)=>x||z?4000:-4000,0,-4000,0,1000)).toBeGreaterThan(-4000);
});
it("preserves a tilted slope and rejects isolated missing samples",()=>{
  expect(smoothTarget((x,z)=>x===0?NaN:4000+x*.5-z*.25,0,4000,0,2000)).toBe(4000);
});

const room:Block={type:"room",x:-2000,z:-2000,w:4000,d:4000,h:3000,y:4550,finish:"gray",thickness:200,blend:1500};
const withRoom=(block:Block)=>applyEdit(flat,difference(studio(),layout({...studio(),blocks:[block]})));
it("grades across the rim, matching both mesh halos, then restores the soil on move or deletion",()=>{
  const r=withRoom(room), read=fieldReader(r);
  expect(read.top(0,0)).toBe(4500);
  expect(read.top(2750,0)).toBe(4250);
  expect(read.top(3500,0)).toBe(4000);
  expect(foundationChunks(r)).toHaveLength(4);
  for(const cx of [-1,0]){
    const f=chunkField(r,{cx,cy:0,cz:0});
    for(const x of [-250,0,250]){
      const i=x/250-f.origin[0]+f.size*(17+f.size);
      expect(f.values[i]).toBe(read(x,4000,0));
      expect(f.values[i]).toBe(fieldAt(r,x,4000,0));
    }
  }
  const moved=withRoom({...room,x:8000});
  expect(fieldReader(moved).top(0,0)).toBe(4000);
  expect(fieldReader(moved).top(9000,0)).toBe(4500);
  expect(recipeText(applyEdit(r,difference(r.studio!,studio())))).toBe(recipeText(flat));
  expect(fieldReader(withRoom({...room,y:8050})).top(0,0)).toBe(4000);
  expect(()=>withRoom({...room,blend:9000})).toThrow();
});
it("follows a rotated room and recovers a traced indentation",()=>{
  const r=withRoom({...room,frame:{angle:4500,x:0,z:0}});
  expect(fieldReader(r).top(2500,0)).toBe(4500);
  expect(fieldReader(r).top(2000,2000)).toBeLessThan(4300);
  const traced=withRoom({...room,w:8000,d:8000,sketch:{entrance:0,points:[[0,0],[8000,0],[8000,3000],[3000,3000],[3000,8000],[0,8000]]}});
  expect(fieldReader(traced).top(4000,4000)).toBe(4000);
  expect(fieldReader(traced).top(0,4000)).toBe(4500);
});
it("thins only generated vegetation toward a broad edge and leaves the manual specimen alone",()=>{
  const p=new Landscape();
  const manual={kind:"pine" as const,x:8700,z:0,scale:90};
  const paint=(fringe:number)=>{
    const forest:Mark={kind:"forest",radius:9000,points:[[0,0,0]],fringe};
    return p.compile(layout({...studio(),marks:[forest]}),[manual],()=>true);
  };
  const hard=paint(0),soft=paint(80);
  expect(soft.length).toBeLessThan(hard.length);
  expect(soft[0]).toEqual(manual);
  expect(soft).toEqual(paint(80));
  expect(paint(0)).toEqual(hard);
});
