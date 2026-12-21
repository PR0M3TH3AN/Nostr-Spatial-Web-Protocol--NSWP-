import { it, expect, vi } from "vitest";
import { newRecipe, normalize, type Stroke } from "../src/voxel/recipe.js";
import { activeFocus, tilePlan, previewTiles, streamedPlan, generatePatch, type Tile } from "../src/voxel/residency.js";
import { BrushCache, chunksTouched, keyOf } from "../src/voxel/field.js";
import { profileHeight } from "../src/voxel/profile-height.js";
import { RidgeDrag } from "../src/voxel/sculpt-drag.js";
import { checked, strokeWork, SCULPT_BUDGET } from "../src/library.js";
import { stressWorld640 } from "../src/stress640.js";
import { regionTiles } from "../src/release.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

const r=normalize({...newRecipe(8,640),terrain:{heightMm:0}});
const centre={x:0,z:0},brush={...centre,radius:24},scale=.0017;
const ridge:Stroke={id:1,op:"add",radiusMm:24000,profile:{curve:"round",core:10,noise:38,height:1700,scale:2000,form:"mountain"},
  pointsMm:[[-18000,4000,0],[18000,4000,0]]};
const table=activeFocus(centre,brush,undefined,scale);

it("uses a miniature focus until zoom or brush size needs finer detail and invalidates the XR tile cache",async()=>{
  expect(table.minSpan).toBe(64);
  expect(activeFocus(centre,brush,table,.00265)).toBe(table);
  const medium=activeFocus(centre,brush,table,.003);
  expect(medium.minSpan).toBe(32);
  const close=activeFocus(centre,brush,medium,.03);
  expect(close.minSpan).toBeUndefined();
  expect(activeFocus(centre,{...brush,radius:.6},table,scale).minSpan).toBeUndefined();
  const small=await regionTiles(r,table,false);
  const full=await regionTiles(r,close,false);
  expect(full).not.toBe(small);
  expect(full.has("0,0,0")).toBe(true);
  expect(small.has("0,0,0")).toBe(false);
});

it("previews a broad ridge on the four resident patches and refines from the saved stroke",()=>{
  const tiles=tilePlan(r,[table]), wanted=new Map<string,Tile>();
  previewTiles(r,tiles,ridge,wanted);
  expect(wanted.size).toBe(4);
  expect([...wanted.keys()].every(k=>tiles.has(k))).toBe(true);
  expect([...wanted.values()].every(p=>p.span===64)).toBe(true);
  const raised=checked({...r,edits:[ridge]});
  const dirty=chunksTouched(raised,ridge).map(keyOf);
  const coarse=streamedPlan(raised,table,tiles,dirty,false);
  expect(coarse.keys.sort()).toEqual([...wanted.keys()].sort());
  const close=streamedPlan(raised,centre,tiles,[],false);
  const exact=close.tiles.get("0,0,0")!;
  expect(exact.span).toBe(8);
  expect(generatePatch(raised,exact)[0].positions).toEqual(generatePatch(checked(JSON.parse(JSON.stringify(raised))),exact)[0].positions);
  const undo=streamedPlan(r,table,coarse.tiles,dirty,false);
  expect(undo.tiles).toEqual(tiles);
});

it("retains pinned cave layers and includes new layers and stitching suffixes before release",()=>{
  const cave=normalize({...r,edits:[{id:1,op:"dig",radiusMm:1100,pointsMm:[[0,1000,0],[0,1100,1000]]}]});
  const tiles=tilePlan(cave,[table]), wanted=new Map<string,Tile>();
  previewTiles(cave,tiles,ridge,wanted);
  expect(tiles.get("0,0,0")?.span).toBe(8);
  expect(tiles.has("0,1,0")).toBe(false);
  expect(wanted.has("0,1,0")).toBe(true);
  expect([...wanted.keys()].some(k=>k.includes("/8/") && tiles.has(k))).toBe(true);
});

it("fits a 400 m ridge inside the existing save limit, preserving bends and height changes",()=>{
  const drag=RidgeDrag.forStroke(ridge,scale)!;
  const raw:Stroke["pointsMm"]=Array.from({length:51},(_,i)=>[-200000+i*8000,4000,i%2*80]);
  const points=[raw[0]];
  for(const p of raw.slice(1)){
    const replace=drag.canExtend(points,p);
    drag.accept(points.at(-1)!,replace);
    if(replace)points.pop();
    points.push(p);
  }
  expect(strokeWork(r,{...ridge,pointsMm:raw})).toBeLessThan(SCULPT_BUDGET);
  expect(strokeWork(r,{...ridge,pointsMm:raw},"volume")).toBeGreaterThan(SCULPT_BUDGET);
  expect(points).toEqual([raw[0],raw.at(-1)]);
  expect(checked({...r,edits:[{...ridge,pointsMm:points}]}).edits[0].pointsMm).toEqual(points);
  for(const p of [[201000,4000,9000],[208000,5000,0],[192000,4000,0]] as Stroke["pointsMm"])expect(drag.canExtend(points,p)).toBe(false);
  expect(RidgeDrag.forStroke(ridge,.03)).toBeUndefined();
  expect(RidgeDrag.forStroke({...ridge,op:"smooth"},scale)).toBeUndefined();
});

it("matches the full path through the normal halo of a cropped profile",()=>{
  const s={...ridge,pointsMm:Array.from({length:65},(_,i)=>[-256000+i*8000,4000+(i%3)*80,i%5*1000])};
  const recipe=normalize({...r,edits:[s]});
  const patch=profileHeight(recipe,0,0,32), all=profileHeight(recipe,-320,-320,640);
  for(let x=-2000;x<=34000;x+=500)for(let z=-2000;z<=34000;z+=3000)expect(patch(x,z)).toBe(all(x,z));
});

it("does not build a voxel index for a coarse worker preview but can still refine the same revision",async()=>{
  const got:MeshAnswer[]=[];
  const worker={onmessage:undefined as unknown as (e:{data:MeshJob})=>Promise<void>,postMessage(a:MeshAnswer){got.push(a);}};
  vi.stubGlobal("self",worker);
  const prepare=vi.spyOn(BrushCache.prototype,"prepare");
  try{
    await import("../src/voxel/worker.js");
    const recipe=checked({...r,edits:[ridge]});
    const [key,tile]=[...tilePlan(recipe,[table])].find(([,p])=>!p.x&&!p.z)!;
    await worker.onmessage({data:{job:1,revision:1,keys:[key],recipe,preview:true,patches:{[key]:tile}}});
    expect(prepare).not.toHaveBeenCalled();
    expect(got[0].mesh?.bounds[4]).toBeGreaterThan(4);
    const exact=tilePlan(recipe,[centre]).get("0,0,0")!;
    await worker.onmessage({data:{job:2,revision:1,keys:["0,0,0"],preview:true,patches:{"0,0,0":exact}}});
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(got[1].mesh?.bounds[4]).toBeGreaterThan(4);
  }finally{prepare.mockRestore();vi.unstubAllGlobals();}
});

it("reduces the actual work sent for a broad Bellwater hillside while retaining edited objects",()=>{
  const world=checked(stressWorld640());
  const pos={x:-270,z:226,radius:24};
  const stamp:Stroke={...ridge,id:world.edits.at(-1)!.id+1,pointsMm:[[-270000,6500,226000]]};
  const request=(scale:number)=>{
    const tiles=tilePlan(world,[activeFocus(centre,pos,undefined,scale)]);
    const wanted=new Map<string,Tile>();
    previewTiles(world,tiles,stamp,wanted);
    return [...wanted.values()];
  };
  const zoomed=request(.1), fitted=request(.0017);
  expect(fitted.every(t=>t.span>8 && !t.volume)).toBe(true);
  expect(fitted.length).toBeGreaterThan(0);
  expect(fitted.length).toBeLessThan(zoomed.length/2);
  expect(checked({...world,edits:[...world.edits,stamp]}).studio).toEqual(world.studio);
});

it("skips high empty air and preserves occupied layers between overview and precision",async()=>{
  const {airDistance}=await import("../src/voxel/residency.js");
  const island:Stroke={...ridge,radiusMm:320000,pointsMm:[[0,4000,0]],
    profile:{curve:"round",height:300000,core:10,noise:0,scale:2000,pitchMm:8000}};
  const world=checked({...r,edits:[island]});
  const table=activeFocus(centre,{...centre,radius:320},undefined,1/236);
  const wide=[...tilePlan(world,[table]).values()];
  expect(wide).toHaveLength(25);
  expect(wide.every(t=>t.cells===16)).toBe(true);
  expect(generatePatch(world,wide[12])[0].indices.length).toBe(16*16*6);
  expect(airDistance(world,0,384,0,{x:0,y:-1,z:0})).toBeCloseTo(79.75);
  const peak=checked({...world,edits:[island,{id:2,op:"dig",radiusMm:1200,pointsMm:[[0,304000,0]]}]});
  const layers=[...tilePlan(peak,[centre]).values()].filter(t=>!t.x&&!t.z);
  expect(layers.map(t=>t.cy)).toEqual([37,38]);
  expect(generatePatch(peak,layers[0]).length).toBeGreaterThan(0);
});

it("draws a fitted 640 m map as a 16 m overview, with detail only under the brush",()=>{
  // No brush, the whole map in view: 25 patches of 8 × 8 cells.
  const whole=activeFocus(centre,undefined,undefined,.0017);
  expect(whole.far).toBe(true);
  const overview=[...tilePlan(r,[whole]).values()];
  expect(overview).toHaveLength(25);
  expect(overview.every(t=>t.cells===8 && t.edges.every(e=>e===16))).toBe(true);
  expect(generatePatch(r,overview[12])[0].indices.length).toBe(8*8*6);
  // Not quite fitted: the 4 m overview, as before.
  const nearer=activeFocus(centre,undefined,whole,.004);
  expect(nearer.far).toBeUndefined();
  expect([...tilePlan(r,[nearer]).values()].every(t=>t.cells===16)).toBe(true);
  // The default brush at Fit: fine patches only within its reach, the rest stays overview.
  const pen=activeFocus(centre,{...centre,radius:1.5},undefined,.0017);
  expect(pen.far).toBe(true);
  const tiles=[...tilePlan(r,[pen]).values()];
  const ringed=[...tilePlan(r,[{...pen,far:undefined}]).values()];
  // Rings out to 160 m kept 84 patches of 32 m or finer at Fit; under the brush only, 28.
  const fine=(ts:Tile[])=>ts.filter(t=>t.span<=32).length, samples=(ts:Tile[])=>ts.reduce((n,t)=>n+(t.cells??32)**2,0);
  expect(fine(tiles)).toBeLessThan(fine(ringed)/2);
  expect(samples(tiles)).toBeLessThan(samples(ringed)/2);
  expect(tiles.some(t=>t.span<=pen.minSpan!)).toBe(true);
  expect(tiles.filter(t=>t.span<128).every(t=>Math.hypot(Math.max(t.x-0,0-t.x-t.span,0),Math.max(t.z-0,0-t.z-t.span,0))<=128)).toBe(true);
  expect(tiles.filter(t=>t.cells===8).length).toBeGreaterThan(10);
  // A full patch beside the overview meets it at the overview's 16 m spacing.
  const sparse=new Set(tiles.filter(t=>t.cells===8).map(t=>t.x+","+t.z));
  for(const t of tiles.filter(t=>t.span===128 && !t.cells)){
    const across=[[t.x-128,t.z],[t.x+128,t.z],[t.x,t.z-128],[t.x,t.z+128]];
    across.forEach(([x,z],i)=>{ if(sparse.has(x+","+z)) expect(t.edges[i]).toBe(16); });
  }
});
