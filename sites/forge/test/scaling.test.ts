import { expect, it } from "vitest";
import { BrushCache, chunkField, chunksTouched } from "../src/voxel/field.js";
import { newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { checkBudget, checked, fileOf, fromFile, transform } from "../src/library.js";

const profile = { curve: "round", core: 10, height: 400, noise: 42, scale: 2000 };
const drag = (i: number) => ({
  id: i+1, op: i%2 ? "dig" : "add", radiusMm: 4000, profile,
  pointsMm: Array.from({length:33},(_,j)=>[j*1000-16000,4000,Math.round(12000*Math.sin(i*2.4))])
});

it("reuses local prefixes with halo samples and discards stale branches even with identical IDs", () => {
  const cache = new BrushCache();
  const edits = Array.from({length:9}, (_,i)=>drag(i));
  const run = (list: unknown[]) => normalize({seed:7,edits:list});
  const at = {cx:-1,cy:0,cz:0};
  const first = run(edits), stale = cache.prepare(first);
  stale(at);
  const weather = {...drag(0),op:"erode",pattern:"runoff",strength:2};
  for (const r of [run([...edits,drag(9)]),run(edits.slice(0,4)),run([weather,...edits.slice(1)]),
                   run([{...weather,pointsMm:weather.pointsMm.map(([x,y,z],i)=>[x,y+i*30,z+i*60])},...edits.slice(1)])]) {
    const read = cache.prepare(r);
    for (const key of [at,{cx:0,cy:0,cz:-1},{cx:2,cy:1,cz:1},{cx:-4,cy:0,cz:3}]) {
      const a = read(key), b = chunkField(r,key);
      expect(Buffer.from(a.values.buffer).equals(Buffer.from(b.values.buffer))).toBe(true);
      expect(a.wear).toEqual(b.wear);
    }
  }
  expect(cache.checkpointHits).toBeGreaterThan(0);
  expect(stale(at).values).toEqual(chunkField(first,at).values);
});

it("round trips ten times the history and budgets twenty times as many profiles without discounting volumes", async () => {
  const edits = Array.from({length:1030}, (_,i)=>drag(i));
  const recipe = normalize({seed:7,edits});
  expect(()=>checkBudget({...recipe,edits:edits.slice(0,103)},"volume")).not.toThrow();
  expect(()=>checkBudget({...recipe,edits:edits.slice(0,104)},"volume")).toThrow(/budget/);
  checked(recipe);
  checkBudget(normalize({seed:7,edits:Array.from({length:2060},(_,i)=>drag(i))}));
  expect(()=>checkBudget(normalize({seed:7,edits:edits.map(({profile,...s})=>s)}))).toThrow(/budget/);
  expect(()=>checkBudget(normalize({seed:7,edits:Array.from({length:2100},(_,i)=>drag(i))}))).toThrow(/budget/);
  const root = await stateRoot(recipe);
  const bytes = fileOf({recipe,info:{name:"Scale",world:"1".repeat(24),root,date:0,seed:7,parent:null,count:edits.length,thumb:"A".repeat(192)}});
  const packed = await transform(bytes,true);
  const {recipe:restored} = await fromFile(await transform(packed,false));
  expect(await stateRoot(restored)).toBe(root);
});

it("cuts each revised river exactly once after replaying the saved volume",()=>{
  const cache=new BrushCache();
  for (const y of [6100,3700,5300]) {
    const r=normalize({seed:7,edits:[drag(0),drag(1)],studio:{...studio(),marks:[
      {kind:"river",natural:true,radius:2000,points:[[-6000,0,y],[6000,0,y-400]]}
    ]}});
    const read=cache.prepare(r);
    for (const cx of [-1,0]) {
      const key={cx,cy:0,cz:0};
      expect(Buffer.from(read(key).values.buffer).equals(Buffer.from(chunkField(r,key).values.buffer))).toBe(true);
    }
  }
  expect(cache.checkpointHits).toBe(4);
});

it("keeps checkpoints when broad drags exceed the per-worker index",()=>{
  const cache=new BrushCache();
  const edits=Array.from({length:125},(_,i)=>({
    ...drag(i),radiusMm:40000,profile:{...profile,noise:0},pointsMm:[[0,4000,0]]
  }));
  const r=checked({...newRecipe(77,640),edits});
  expect(chunksTouched(r,r.edits[0]).length*(edits.length-1)).toBeGreaterThan(65536);
  const read=cache.prepare(r);
  for(const cx of [-6,5,6]){
    const c={cx,cy:0,cz:0};
    const ref=chunkField(r,c);
    read(c);
    expect(Buffer.from(read(c).values.buffer).equals(Buffer.from(ref.values.buffer))).toBe(true);
  }
  expect(cache.checkpointHits).toBe(2);
});
