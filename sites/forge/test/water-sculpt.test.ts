import { expect, it } from "vitest";
import { applyEdit } from "../src/collaboration.js";
import { adjustedStudio, BrushCache, chunkField, fieldAt, fieldReader } from "../src/voxel/field.js";
import { normalize, recipeText, type Stroke } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";

const river:Mark = {kind:"river",depth:400,radius:2000,natural:true,after:0,points:[[-4000,0,5000],[4000,0,3000]]};
const pond:Mark = {...river,kind:"pond",points:[[0,0,4000]]};
const raise:Stroke = {id:1,op:"add",radiusMm:1250,pointsMm:[[0,3600,0]],
  profile:{curve:"round",height:400,core:0,noise:0,scale:2000}};
const bank:Stroke = {...raise,pointsMm:[[0,4000,1500]]};
const world = (m:Mark, ...edits:Stroke[]) => normalize({seed:7,terrain:{heightMm:0},edits,studio:{...studio(),marks:[m]}});
const surface = (m:Mark,...edits:Stroke[])=>fieldReader(world(m,...edits)).top;

it("sculpts a wet bank into dry ground and back without tilting the pond or lifting the stream",()=>{
  for(const mark of [pond,river]){
    const before = surface(mark), narrow=surface(mark,bank), wide=surface(mark,{...bank,op:"dig"});
    expect(before(0,1500)).toBeLessThan(4000);
    expect(narrow(0,1500)).toBeGreaterThan(4000);
    expect(wide(0,1750)).toBeLessThan(4000);
    expect(narrow(0,0)).toBe(before(0,0));
    const r=world(mark,bank);
    expect(adjustedStudio(r)).toBe(r.studio);
    const dry=surface(mark,{...bank,pointsMm:[[0,4200,2000]]});
    expect(dry(0,2000)-before(0,2000)).toBe(400);
  }
});

it("moves the river surface slowly with the bed while preserving the saved route and downhill grade",()=>{
  const base = world(river);
  const raised = applyEdit(base,{stroke:raise});
  const points=adjustedStudio(raised)!.marks![0].points;
  const centre = points.find(([x])=>x===0)![2];
  expect(centre).toBeGreaterThan(4000);
  expect(centre).toBeLessThan(4200);
  expect(fieldReader(raised).top(0,0)).toBeLessThan(centre);
  expect(raised.studio!.marks![0].points).toEqual(river.points);
  const lowered=world(river,{...raise,op:"dig"});
  expect(adjustedStudio(lowered)!.marks![0].points.find(([x])=>x===0)![2]).toBeLessThan(4000);
  const restored=normalize(JSON.parse(recipeText(raised)));
  expect(adjustedStudio(restored)).toEqual(adjustedStudio(raised));
  expect(applyEdit(raised,{remove:1})).toEqual(base);
  const steep = world(river,...Array.from({length:10},(_,i)=>({...raise,id:i+1})));
  const path = adjustedStudio(steep)!.marks![0].points;
  expect(path.every((p,i)=>i===0 || p[2]<=path[i-1][2])).toBe(true);
});

it("replays only post-water strokes, including edits to an older world",()=>{
  const legacy = {...river}; delete legacy.after;
  const untouched=surface(legacy)(0,0);
  expect(surface(legacy,raise)(0,0)).toBe(untouched);
  expect(surface(legacy,{...raise,bank:true})(0,0)).toBeGreaterThan(untouched);
  expect(surface({...river,after:1},raise)(0,0)).toBe(untouched);
  expect(surface({...river,after:1},raise,{...raise,id:2})(0,0)).toBeGreaterThan(untouched);
  expect(()=>world({...river,after:-1})).toThrow();
  expect(()=>world({...river,kind:"grass"})).toThrow();
  expect(()=>world(river,{...raise,bank:1 as unknown as true})).toThrow();
});

it("keeps strokes newer than the water after a peer undoes the last pre-water edit",()=>{
  const painted=world({...river,after:1},raise);
  const undone=applyEdit(painted,{remove:1});
  const next=applyEdit(undone,{stroke:raise});
  expect(next.edits[0].id).toBe(2);
  expect(fieldReader(next).top(0,0)).toBeGreaterThan(fieldReader(undone).top(0,0));
  const again=applyEdit(applyEdit(next,{remove:2}),{stroke:{...raise,op:"dig"}});
  expect(fieldReader(again).top(0,0)).toBeLessThan(fieldReader(undone).top(0,0));
});

it("matches worker checkpoints to walking and full replay after switching from a raise to a cut",()=>{
  const cache=new BrushCache();
  for(const r of [world(river,raise),world(river,raise,{...bank,id:2}),
    world(river,raise,{...bank,id:2,op:"dig"}),world(river,raise)]){
    const read=cache.prepare(r), sample=fieldReader(r);
    for(const cx of [-1,0]){
      const key={cx,cy:0,cz:0};
      const f=read(key), {origin:[u,v,w],size:n}=f;
      expect(Buffer.from(f.values.buffer).equals(Buffer.from(chunkField(r,key).values.buffer))).toBe(true);
      for(let z=0;z<=2000;z+=250){
        const i=-u+n*(16-v+n*(z/250-w));
        expect(f.values[i]).toBe(sample(0,4000,z));
        expect(f.values[i]).toBe(fieldAt(r,0,4000,z));
      }
    }
  }
});
