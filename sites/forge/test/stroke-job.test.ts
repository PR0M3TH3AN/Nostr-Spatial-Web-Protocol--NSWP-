import { expect, it, vi } from "vitest";
import { original } from "../src/catalog.js";
import { highland } from "../src/geology.js";
import { studio } from "../src/voxel/studio.js";
import { newRecipe, normalize, recipeText, stateRoot, strokeFrame, type Stroke } from "../src/voxel/recipe.js";
import { prepareStroke } from "../src/voxel/stroke-job.js";
import { tilePlan, streamedPlan } from "../src/voxel/residency.js";
import { adjustedStudio, bedChunks, chunksTouched, keyOf } from "../src/voxel/field.js";
import { changedChannels } from "../src/voxel/basins.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

const stamp: Stroke = { id: 1, op: "add", radiusMm: 2000, pointsMm: [[0,4000,0]] };
const focus = { x:0, z:0 };

it("keeps district, backdrop, painted ground and nested edits byte-identical to full validation", async () => {
  const canyon = {name:"Canyon", angle:30, geology:{...highland, stone:"sandstone"}, rock:0xb0502a};
  const r = normalize({...newRecipe(3,640), district:[-4,8], edits:[stamp], studio:{
    ...studio(), backdrop:{source:{...newRecipe(4),edits:[stamp]},scale:4,yaw:0,x:0,y:0,z:0}, paint:{...original, regions:[canyon]},
    marks:[{kind:"region", set:1, radius:2000, points:[[0,0,0]]}],
  }});
  const {frame,text} = strokeFrame(r);
  expect(text).toBe(recipeText(r));
  const target = {...r, edits:[stamp,{...stamp,id:2, pointsMm: [...stamp.pointsMm,...stamp.pointsMm]}]};
  const result = await prepareStroke(target,{frame,from:1,removed:[]});
  expect(result.text).toBe(recipeText(target));
  expect(result.hash).toBe(await stateRoot(target));
});

it("replans both sides of an undo branch, including changed downstream channels", async () => {
  const before = normalize({...newRecipe(7,320), studio:{...studio(), marks:[
    {kind:"river", points:[[0,0,4350],[0,19000,4050]], radius:1700, after:0}
  ]}, edits:[stamp]});
  const after = normalize({...before, edits:[{...stamp, id:2, pointsMm:[[50000,4000,50000]]}]});
  const cuts = changedChannels({...before,studio:adjustedStudio(before)}, {...after,studio:adjustedStudio(after)});
  expect(cuts.length).toBeGreaterThan(0);
  const expected = new Set([...before.edits,...after.edits].flatMap(s=>chunksTouched(after,s).map(keyOf)));
  for (const c of bedChunks(after,cuts)) expected.add(keyOf(c));
  const prior = tilePlan(before,[focus]);
  const result = await prepareStroke(after,{frame:strokeFrame(before).frame,from:0,removed:before.edits,
    focus, prior:new Set(prior.keys())});
  expect(result.recut).toBe(true);
  expect(new Set(result.keys)).toEqual(expected);
  expect(result.plan).toEqual(streamedPlan(after,focus,prior,[...expected],false));
});

it("rejects out-of-order history, out-of-bounds strokes, excess work and oversized UTF-8 saves", async () => {
  const r = newRecipe(1,640), request = {frame:strokeFrame(r).frame,from:0,removed:[]};
  await expect(prepareStroke({...r, edits:[stamp, stamp]},request)).rejects.toThrow(/rise in order/);
  await expect(prepareStroke({...r, edits:[{...stamp,pointsMm:[[320001,0,0]]}]},request)).rejects.toThrow(/whole number/);
  await expect(prepareStroke({...r, edits:[{...stamp,radiusMm:500000}]},request)).rejects.toThrow(/make room/);
  await expect(prepareStroke(r,{...request,frame:{before:"é".repeat(524288),after:""}})).rejects.toThrow(/1 MiB/);
});

it("keeps preview tips transient across a worker preparation and a canceled preview", async () => {
  const answers:MeshAnswer[]=[];
  const worker = {
    onmessage:undefined as unknown as (e:{data:MeshJob})=>Promise<void>,
    postMessage(answer:MeshAnswer){answers.push(answer);}
  };
  vi.stubGlobal("self",worker);
  try {
    await import("../src/voxel/worker.js");
    const base = normalize({seed:7,terrain:{heightMm:0}});
    const keys = ["0,0,0"];
    const send = (data:MeshJob)=>worker.onmessage({data});
    await send({job:1,revision:1,recipe:base,keys,digest:true});
    await send({job:2,revision:1,keys,tip:stamp,digest:true,preview:true});
    const target = {...base, edits:[stamp]};
    await send({job:3,recipe:target,keys:["stroke"],prepare:{frame:strokeFrame(base).frame,from:0,removed:[]}});
    await send({job:4,revision:1,keys,digest:true});
    await send({job:5,recipe:target,keys,digest:true});
    expect(answers.map(a=>a.error).filter(Boolean)).toEqual([]);
    expect(answers[2].prepared?.hash).toBe(await stateRoot(target));
    expect(answers[0].digest).toBe(answers[3].digest);
    expect(answers[1].digest).toBe(answers[4].digest);
    expect(answers[0].digest).not.toBe(answers[1].digest);
  } finally {vi.unstubAllGlobals();}
});

it("distributes tiled layers together without changing the requested keys", async () => {
  const { meshParts } = await import("../src/jobs.js");
  const tiles = new Map<string, import("../src/voxel/residency.js").Tile>();
  for (let x = -24; x < 24; x += 8) for (const cy of [-1, 0, 1]) {
    tiles.set([x/8,cy,0].join(), {x,cy,z:0,span:8,edges:[.25,.25,.25,.25]});
  }
  const keys = new Set(tiles.keys());
  const parts = meshParts(keys,3,tiles);
  expect(parts.flat().sort()).toEqual([...keys].sort());
  for (const part of parts) {
    expect(part).toHaveLength(6);
    expect(new Set(part.map(k => tiles.get(k)!.x)).size).toBe(2);
    expect(part.filter(k => tiles.get(k)!.cy === 0)).toHaveLength(2);
  }
  expect(meshParts(keys,1,tiles)).toEqual([[...keys]]);
  // The same worker each time, whatever else is asked for, with or without the plan: it keeps the older strokes' ground.
  const where = new Map(parts.flatMap((p, n) => p.map((k) => [k, n] as const)));
  for (const some of [[...keys].slice(0,3), [...keys].slice(5,12), [...keys].reverse()]) for (const plan of [tiles, undefined])
    meshParts(new Set(some),3,plan).forEach((p, n) => p.forEach((k) => expect(where.get(k), k).toBe(n)));
  // So does open surface, at every step of its size: what older strokes made of its columns is kept there.
  for (const span of [8,16,32]) {
    const open = new Map([0,1,2,3,4,5].map((i) => [`${i},0,0/${span}`, {x:i*span,cy:0,z:0,span,surface:true as const,edges:[1,1,1,1]}]));
    const first = meshParts(new Set(open.keys()),3,open), one = [...open.keys()][4]!;
    expect(first.map((p) => p.length)).toEqual([2,2,2]);
    expect(meshParts(new Set([one]),3,open).findIndex((p) => p.length)).toBe(first.findIndex((p) => p.includes(one)));
  }
  // Anything else goes where the least is waiting.
  expect(meshParts(new Set(["shore0","shore1","shore2","shore3"]),3).map((p) => p.length)).toEqual([2,1,1]);
});

it("skips distant neighbours but retains coarse halo samples on either side of Undo",async()=>{
  const base=normalize({...newRecipe(3,640),terrain:{heightMm:0}});
  const focus={x:0,z:0,minSpan:32,radius:12};
  const prior=tilePlan(base,[focus]);
  const edit:Stroke={...stamp,pointsMm:[[-3500,4000,-6000]],profile:{curve:"round",height:500,noise:0,scale:1000,core:0}};
  const r={...base,edits:[edit]};
  const dirty=chunksTouched(r,edit).map(keyOf);
  const full=streamedPlan(r,focus,prior,dirty,false);
  const frame=strokeFrame(base).frame;
  const commit=await prepareStroke(r,{focus,frame,from:0,removed:[],prior:new Set(prior.keys())});
  const undo=await prepareStroke(base,{focus,frame,from:0,removed:[edit],prior:new Set(full.tiles.keys())});
  expect(commit.plan!.keys.length).toBeLessThan(full.keys.length);
  expect(undo.plan!.keys).toEqual(commit.plan!.keys);
  expect(commit.plan!.keys.some(k=>full.tiles.get(k)!.x===0)).toBe(true);
});
