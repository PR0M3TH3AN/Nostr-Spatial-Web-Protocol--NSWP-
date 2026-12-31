import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Forge } from "../src/forge.js";
import { MeshJobs } from "../src/jobs.js";
import { groundAhead } from "../src/voxel/ahead.js";
import { newRecipe, normalize, type Stroke } from "../src/voxel/recipe.js";
import type { Tile } from "../src/voxel/residency.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

const dug = (id: number, x = 0): Stroke => ({ id, op: "dig", radiusMm: 2500, pointsMm: [[x, 4000, 0]] });
const world = normalize({ ...newRecipe(7), edits: [dug(1), dug(2, 1500), dug(3, 3000)] });
const tiles = new Map<string, Tile>([-2, -1, 0, 1].map((cx) => [`${cx},0,0`, { x: cx * 8, z: 0, cy: 0, span: 8, edges: [.25, .25, .25, .25] }]));
const blank = (job: number, key: string): MeshAnswer => ({ job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null });

// Off for people today. These say how it works for the day it comes back.
beforeAll(() => { groundAhead.open = true; });
afterAll(() => { groundAhead.open = false; });

/** Helpers that answer only when told to. */
function helpers(count: number, visit = () => false) {
  const all: { sent: MeshJob[]; back(n?: number): void; onmessage(e:{data:MeshAnswer}):void }[] = [];
  vi.stubGlobal("Worker", class {
    onmessage!: (e: { data: MeshAnswer }) => void;
    sent: MeshJob[] = [];
    constructor() { all.push(this); }
    postMessage(m: MeshJob) { this.sent.push(m); }
    back(n = -1) { const m = this.sent.at(n)!; for (const key of m.keys) this.onmessage({ data: blank(m.job, key) }); }
  });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  return { jobs: new MeshJobs(count, visit), all };
}

it("fills one piece at a time, only in helpers with nothing to do, and sends a world to one helper at a time", async () => {
  try {
    const { jobs, all } = helpers(2), [a, b] = all;
    jobs.ahead(world, tiles);
    expect([a!.sent.length, b!.sent.length]).toEqual([1, 0]);
    expect(a!.sent[0]).toMatchObject({ ahead: true, keys: ["-2,0,0"] });
    expect(a!.sent[0]!.recipe!.edits).toHaveLength(3);
    // The next look at the aim: the second one gets the world, the first is still busy.
    jobs.ahead(world, tiles);
    expect([a!.sent.length, b!.sent.map((m) => m.keys[0])]).toEqual([1, ["-1,0,0"]]);
    // Done, it goes on by itself, and needs no world any more. Each piece once.
    a!.back();
    expect([a!.sent[1]!.keys[0], a!.sent[1]!.recipe, a!.sent[1]!.revision]).toEqual(["0,0,0", undefined, a!.sent[0]!.revision]);
    a!.back(); jobs.ahead(world, tiles);
    expect(a!.sent).toHaveLength(2);
    // A stroke's pieces go to the same helpers with the same world. While they are owed, nothing is made ahead there.
    b!.back(0); b!.back();
    const more = new Map([...tiles, ["3,0,0", { x: 24, z: 0, cy: 0, span: 8, edges: [.25, .25, .25, .25] } as Tile]]), drawn = jobs.preview(world, dug(4), ["-1,0,0"], tiles);
    expect(b!.sent.at(-1)).toMatchObject({ preview: true, recipe: undefined });
    const was = b!.sent.length;
    jobs.ahead(world, more);
    expect(b!.sent).toHaveLength(was);
    b!.back();
    await expect(drawn).resolves.toHaveLength(1);
    await vi.waitFor(() => expect(b!.sent.at(-1)).toMatchObject({ ahead: true, keys: ["3,0,0"] }));
    // Nobody aims any more.
    jobs.ahead(); b!.back(was);
    expect(b!.sent.at(-1)).toMatchObject({cancelAhead:true});
    expect(b!.sent.filter(m=>m.ahead)).toHaveLength(was);
  } finally { vi.unstubAllGlobals(); }
});

it("in a headset only one helper at a time makes pieces ahead, and the other goes on when it is done", () => {
  try {
    const { jobs, all } = helpers(2), [a, b] = all, aim = () => jobs.ahead(world, tiles, 1);
    aim(); aim(); aim();
    expect([a!.sent.length, b!.sent.length]).toEqual([1, 0]);
    // The other one hasn't heard of this world: it gets it at the next look, not in the same picture as the answer.
    a!.back();
    expect([a!.sent.length, b!.sent.length]).toEqual([1, 0]);
    aim();
    expect([a!.sent.length, b!.sent.map((m) => m.keys[0])]).toEqual([1, ["-1,0,0"]]);
    b!.back();
    expect(a!.sent[1]?.keys).toEqual(["0,0,0"]);
  } finally { vi.unstubAllGlobals(); }
});

it("makes nothing ahead where nobody can sculpt", () => {
  try {
    const { jobs, all } = helpers(1, () => true);
    jobs.ahead(world, tiles);
    expect(all[0]!.sent).toEqual([]);
  } finally { vi.unstubAllGlobals(); }
});

it("a helper lets the hand's preview in between two finished pieces, and gives the same ground for both", async () => {
  const answers: MeshAnswer[] = [], self = { onmessage: undefined as unknown as (e: { data: MeshJob }) => Promise<void>, postMessage(a: MeshAnswer) { answers.push(a); } };
  vi.resetModules(); vi.stubGlobal("self", self);
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys()], patches = Object.fromEntries(tiles), next = { ...world, edits: [...world.edits, dug(4, 800)] };
    const alone = async (m: MeshJob) => { await self.onmessage({ data: m }); return answers.splice(0); };
    const finished = await alone({ job: 1, revision: 1, recipe: next, keys, patches }), shown = await alone({ job: 2, revision: 2, recipe: next, keys: ["0,0,0"], patches, tip: dug(5, 1000), preview: true });
    // A piece ahead, a finished stroke and its shore's heights are under way. Then the hand asks.
    const ahead = self.onmessage({ data: { job: 3, revision: 3, recipe: world, keys: ["-1,0,0", "0,0,0"], patches, ahead: true } });
    const end = self.onmessage({ data: { job: 4, revision: 4, recipe: next, keys, patches } });
    const read = self.onmessage({ data: { job: 5, revision: 4, keys: ["p"], places: { p: [500, 500] } } });
    const hand = self.onmessage({ data: { job: 6, revision: 4, keys: ["0,0,0"], patches, tip: dug(5, 1000), preview: true } });
    await Promise.all([ahead, end, read, hand]);
    const order = answers.filter((a) => a.job !== 3).map((a) => a.job);
    expect(answers.map((a) => a.error).filter(Boolean)).toEqual([]);
    expect(order.indexOf(6)).toBeLessThan(order.lastIndexOf(4));
    // What was asked first is still finished first.
    expect(order.indexOf(5)).toBeGreaterThan(order.lastIndexOf(4));
    const of = (job: number) => answers.filter((a) => a.job === job).map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]);
    expect(of(4)).toEqual(finished.map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]));
    expect(of(6)).toEqual(shown.map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]));
    expect(of(6)[0]![1]).toBeTruthy();

    // Converting a stack of blocks for a tunnel must let the earlier stroke finish.
    answers.length = 0;
    const stack = [...keys, "2,0,0"];
    const wide = { job: 8, revision: 4, keys: stack, tip: dug(5, 1000), preview: true, checkpoint: world.edits.length };
    await Promise.all([
      self.onmessage({ data: { job: 7, revision: 4, keys, patches } }),
      self.onmessage({ data: wide }),
    ]);
    expect(answers.map(a=>a.job)).toEqual([...keys.map(()=>7), ...stack.map(()=>8)]);
    expect(answers.filter(a=>a.error)).toEqual([]);
    const together = of(8);
    answers.length = 0;
    await self.onmessage({data: wide});
    expect(of(8)).toEqual(together);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("asks again for a piece the hand had left, because it may have given way meanwhile", () => {
  try {
    const { jobs, all } = helpers(1), [a] = all, only = (key: string) => new Map([[key, tiles.get(key)!]]), asked = () => a!.sent.map((m) => m.keys[0]);
    jobs.ahead(world, only("0,0,0")); a!.back(); jobs.ahead(world, only("0,0,0"));
    expect(asked()).toEqual(["0,0,0"]);
    jobs.ahead(world, only("1,0,0")); a!.back(); jobs.ahead(world, only("0,0,0"));
    expect(asked()).toEqual(["0,0,0", "1,0,0", "0,0,0"]);
  } finally { vi.unstubAllGlobals(); }
});

it("the hand draws on another map while a stroke on the last one is still being finished: nothing of the old ground stays", async () => {
  const answers: MeshAnswer[] = [], self = { onmessage: undefined as unknown as (e: { data: MeshJob }) => Promise<void>, postMessage(a: MeshAnswer) { answers.push(a); } };
  vi.resetModules(); vi.stubGlobal("self", self);
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys()], patches = Object.fromEntries(tiles), on = (seed: number) => normalize({ ...newRecipe(seed), edits: [dug(1), dug(2, 1500), dug(3, 3000), dug(4, 800)] }), a = on(7), b = on(8);
    const ask = (m: MeshJob) => self.onmessage({ data: m });
    const old = ask({ job: 1, revision: 1, recipe: a, keys, patches });
    for (let i = 0; i < 400 && !answers.length; i++) await new Promise((go) => setTimeout(go, 0));
    const begun = answers.length;
    const hand = ask({ job: 2, revision: 2, recipe: b, keys: ["-2,0,0"], patches, tip: dug(5, 1000), preview: true });
    await Promise.all([old, hand]); answers.length = 0;
    await ask({ job: 3, revision: 2, keys, patches, tip: dug(5, 1000), preview: true }); const got = answers.splice(0);
    await ask({ job: 4, forget: true } as never);
    await ask({ job: 5, revision: 5, recipe: { ...b }, keys, patches, tip: dug(5, 1000), preview: true }); const want = answers.splice(0);
    const wrong = keys.filter((k) => { const p = (l: MeshAnswer[]) => l.find((m) => m.key === k)!.mesh?.positions; return JSON.stringify(p(got)) !== JSON.stringify(p(want)); });
    expect(begun).toBeLessThan(keys.length);
    expect(wrong).toEqual([]);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("makes nothing ahead while it is off", () => {
  groundAhead.open = false;
  try {
    const { jobs, all } = helpers(2);
    jobs.ahead(world, tiles);
    expect(all.map((w) => w.sent.length)).toEqual([0, 0]);
  } finally { groundAhead.open = true; vi.unstubAllGlobals(); }
});

it("aiming a 5 m tunnel at a surface warms the matching solid blocks, then stops when cutting or finishing", async () => {
  (await import("../src/voxel/ahead.js")).groundAhead.open = true;
  const requests: (ReadonlyMap<string,Tile>|undefined)[] = [];
  const f = {
    brushPull:()=>1, mode:"dig", radiusM:5, spherical:true, inXR:true, built:true,
    brush:{visible:true}, elevation:{}, pen:{}, blockout:{}, editBase:()=>world, toMm:()=>[3000,4000,3000],
    tiles:new Map([["surface",{...tiles.get("0,0,0")!,surface:true}]]),
    jobs:{ahead:(_:unknown, near?:ReadonlyMap<string,Tile>, most?:number)=>{
      if(near) expect(most).toBe(1);
      requests.push(near);
    }},
    stroke:false, pending:false,
  };
  const look = () => Forge.prototype["lookAhead"].call(f as unknown as Forge);
  look();
  expect(requests[0]?.get("0,0,0")).toMatchObject({cy:0,span:8});
  expect([...requests[0]!.values()].every(tile=>!tile.surface)).toBe(true);
  f.stroke=true;
  look();
  f.stroke=false;
  look();
  f.pending=true;
  look();
  expect(requests.map(Boolean)).toEqual([true,false,true,false]);
  f.pending=false;
  f.toMm=()=>[3000,7000,3000];
  look();
  expect(requests.at(-1)?.size).toBeGreaterThan(0);
});

it("a tunnel batch needs no extra message turns when preloading is enabled", async () => {
  vi.resetModules();
  const posted: MeshAnswer[] = [];
  const self = { onmessage: undefined as unknown as (e:{data:MeshJob})=>Promise<void>, postMessage(a:MeshAnswer){ posted.push(a); } };
  vi.stubGlobal("self", self);
  const channel = vi.fn();
  const Channel = MessageChannel;
  vi.stubGlobal("MessageChannel", class extends Channel { constructor() { super(); channel(); } });
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys(), "2,0,0"];
    await self.onmessage({data:{job:1,recipe:world,keys,volumeCommit:true}});
    expect(posted.map(a=>a.key)).toEqual(keys);
    expect(posted.some(a=>a.error)).toBe(false);
    expect(channel).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("a preview that interrupts preparation leaves its block eligible at the next rest", () => {
  try {
    const { jobs, all }=helpers(1), worker=all[0]!;
    jobs.ahead(world,tiles);
    const first=worker.sent[0]!, key=first.keys[0]!;
    jobs.ahead();
    worker.onmessage({data:{...blank(first.job,key),interrupted:true}});
    expect(worker.sent.at(-1)).toMatchObject({cancelAhead:true});
    jobs.ahead(world,tiles);
    expect(worker.sent[2]?.keys).toEqual([key]);
    worker.back();
    expect(worker.sent[3]?.keys).not.toEqual([key]);
  } finally { vi.unstubAllGlobals(); }
});

it("asks for all and only the cold tunnel's converted blocks at once, nearest first", async()=>{
  vi.resetModules();
  (await import("../src/voxel/ahead.js")).groundAhead.open=true;
  const {crowded}=await import("../src/crowded.js");
  const {tilePlan,previewTiles}=await import("../src/voxel/residency.js");
  const r=crowded(), plan=tilePlan(r,[{x:0,z:0}]), point:[number,number,number]=[-21000,14073,-5000];
  const ask=vi.fn(), f={
    mode:"dig",spherical:true,radiusM:5,inXR:true,built:true,brush:{visible:true},brushPull:()=>1,
    elevation:{},pen:{},blockout:{},editBase:()=>r,toMm:()=>point,tiles:plan,jobs:{ahead:ask},
    profile:{curve:"round",core:35,height:1500,noise:0,scale:4000},refining:false,touchesLayers:()=>false,
  };
  const look=()=>Forge.prototype["lookAhead"].call(f as unknown as Forge);
  const expected=new Map<string,Tile>();
  previewTiles(r,plan,{id:458,op:"dig",pointsMm:[point],radiusMm:5000},expected,new Map());
  look();
  expect(expected.size).toBe(38);
  const near=ask.mock.calls.at(-1)?.[1] as Map<string,Tile>;
  expect(near).toEqual(expected);
  const off=(x:number,a:number)=>Math.max(0,a*1000-x,x-(a+8)*1000);
  const d=[...near.values()].map(t=>Math.hypot(off(point[0],t.x),off(point[1],8*t.cy),off(point[2],t.z)));
  expect(d).toEqual([...d].sort((a,b)=>a-b));
  expect(ask.mock.calls.at(-1)?.[2]).toBe(1);
  f.refining=true; look();
  expect(ask.mock.calls.at(-1)).toEqual([]);
  f.refining=false; f.mode="add"; f.spherical=false; look();
  const flat=new Map<string,Tile>();
  previewTiles(r,plan,{...dug(458),op:"add",radiusMm:5000,pointsMm:[point],
    profile:{curve:"round",core:35,height:1500,noise:0,scale:4000}},flat);
  expect(ask.mock.calls.at(-1)?.[1]).toEqual(flat);
  f.brush.visible=false; look();
  expect(ask.mock.calls.at(-1)).toEqual([]);
  vi.resetModules();
});

it("a new aim cancels stale work and gives the closest key the one headset slot",()=>{
  try {
    const {jobs,all}=helpers(2), ordered=new Map([...tiles].reverse());
    jobs.ahead(world,ordered,1);
    expect(all[1]!.sent[0]?.keys).toEqual(["1,0,0"]);
    jobs.ahead(world,new Map([["0,0,0",tiles.get("0,0,0")!]]),1);
    expect(all[1]!.sent.at(-1)).toMatchObject({cancelAhead:true});
    expect(all[0]!.sent).toHaveLength(0);
    all[1]!.back(0);
    jobs.ahead(world,tiles,1);
    expect(all[0]!.sent[0]?.keys).toEqual(["-2,0,0"]);
  } finally { vi.unstubAllGlobals(); }
});

it("settled preparation includes the last cut and cannot displace drawn ground at capacity",async()=>{
  const {BrushCache,chunkField}=await import("../src/voxel/field.js");
  const c={cx:0,cy:0,cz:0}, cache=new BrushCache(3*35**3*2);
  const fill=(cx:number)=>{for(const _ of cache.ahead(world,{...c,cx},true));};
  fill(0);
  expect(cache["fields"].get("0,0,0")?.of.length).toBe(3);
  const next={...world,edits:[...world.edits,dug(4,500)]};
  const read=cache.prepare(next);
  for (const key of [c,{...c,cx:-1},{...c,cz:-1}])
    expect(Buffer.from(read(key).values.buffer).equals(Buffer.from(chunkField(next,key).values.buffer))).toBe(true);
  const before=[...cache["fields"].keys()];
  for (const _ of cache.ahead(world,{...c,cx:-1,cz:-1},true));
  expect([...cache["fields"].keys()]).toEqual(before);
  expect(cache.kept).toBeLessThanOrEqual(3*35**3*2);
});

it("a full worker stops taking speculative requests until the ground changes",()=>{
  try {
    const {jobs,all}=helpers(1), worker=all[0]!;
    jobs.ahead(world,tiles);
    const m=worker.sent[0]!;
    worker.onmessage({data:{...blank(m.job,m.keys[0]!),atCapacity:true}});
    jobs.ahead(world,tiles);
    expect(worker.sent).toHaveLength(1);
    jobs.ahead({...world},tiles);
    expect(worker.sent).toHaveLength(2);
  } finally { vi.unstubAllGlobals(); }
});

it("a visit or a foreground request stops every idle helper even on a different column",async()=>{
  try {
    let visit=false;
    const {jobs,all}=helpers(2,()=>visit), [a,b]=all;
    jobs.ahead(world,tiles);
    const foreground=jobs.preview(world,dug(4),["-1,0,0"],tiles);
    expect(a!.sent.at(-1)).toMatchObject({cancelAhead:true});
    expect(b!.sent[0]).toMatchObject({preview:true});
    const first=a!.sent[0]!;
    a!.onmessage({data:{...blank(first.job,first.keys[0]!),interrupted:true}});
    b!.back();
    await foreground;
    jobs.ahead(world,tiles,1);
    expect(a!.sent.at(-1)).toMatchObject({ahead:true});
    visit=true;
    jobs.ahead(world,tiles);
    expect(a!.sent.at(-1)).toMatchObject({cancelAhead:true});
  } finally { vi.unstubAllGlobals(); }
});

it("the next cut finds exactly the settled fields, including a half-built one and a peer's replacement",async()=>{
  const {BrushCache,chunkField}=await import("../src/voxel/field.js");
  const cache=new BrushCache(), c={cx:0,cy:0,cz:0};
  const edits=Array.from({length:48},(_,i):Stroke=>({
    id:i+1,op:i%3?"add":"smooth",radiusMm:4500,strength:2,
    profile:{curve:"round",core:35,height:130,scale:2000,noise:30},pointsMm:[[2500,4400,2000]]
  }));
  const base={...world,edits};
  const check=(r:typeof base)=>{
    const next={...r,edits:[...r.edits,dug(50,1500)]};
    const got=cache.prepare(next)(c), plain=chunkField(next,c);
    expect(Buffer.from(got.values.buffer).equals(Buffer.from(plain.values.buffer))).toBe(true);
  };
  const idle=cache.ahead(base,c,true);
  expect(idle.next().done).toBe(false);
  check(base);
  expect(idle.next().done).toBe(true);
  cache.forget();
  for(const _ of cache.ahead(base,c,true));
  expect(cache["fields"].get("0,0,0")?.of.length).toBe(edits.length);
  check(base);
  check({...base,edits:[...edits.slice(0,-1),dug(48)]});
  check({...base,edits:edits.slice(0,-3)});
});

it("a raised surface over an old cave requests the same solid conversions as a projected brush",()=>{
  const ask=vi.fn(), point:[number,number,number]=[0,4000,0];
  const f=Object.assign(Object.create(Forge.prototype),{
    mode:"add",volume:false,brush:{visible:true},built:true,brushPull:()=>1,
    elevation:{},pen:{},blockout:{},editBase:()=>world,toMm:()=>point,jobs:{ahead:ask},
    tiles:new Map([["surface",{...tiles.get("0,0,0")!,surface:true}]]),
    profile:{curve:"round",core:35,height:1500,noise:0,scale:4000},
  });
  for(const [key,value] of Object.entries({brushPitch:undefined,radiusM:5,inXR:true}))
    Object.defineProperty(f,key,{value});
  f.lookAhead();
  const wanted=ask.mock.calls[0]![1] as Map<string,Tile>;
  expect(wanted.size).toBeGreaterThan(0);
  expect([...wanted.values()].every(t=>!t.surface)).toBe(true);
});

it("entering the headset drops the extra desk helper immediately",()=>{
  try {
    const {jobs,all}=helpers(2);
    jobs.ahead(world,tiles);
    jobs.ahead(world,tiles);
    expect(all.map(w=>w.sent.length)).toEqual([1,1]);
    jobs.ahead(world,tiles,1);
    expect(all[1]!.sent.at(-1)).toMatchObject({cancelAhead:true});
  } finally { vi.unstubAllGlobals(); }
});

it("keeps converted 16 and 32 m columns separate from exact blocks at the same address",async()=>{
  const {BrushCache,chunkField}=await import("../src/voxel/field.js");
  const cache=new BrushCache(), next={...world,edits:[...world.edits,dug(4,500)]};
  const pieces=[250,500,1000].map(cellMm=>({cx:0,cy:0,cz:0,cellMm}));
  for(const c of pieces)for(const _ of cache.ahead(world,c,true));
  expect(cache.kept).toBe(3*35**3*2);
  const read=cache.prepare(next);
  for(const c of pieces){
    const plain=chunkField(next,c,undefined,undefined,0,false,c.cellMm);
    expect(Buffer.from(read(c).values.buffer).equals(Buffer.from(plain.values.buffer))).toBe(true);
  }
  expect(cache.checkpointHits).toBe(3);
});

it("shares the byte cap across surfaces, extra seam samples and solid blocks",async()=>{
  const {BrushCache}=await import("../src/voxel/field.js");
  const {KeptHeights}=await import("../src/voxel/kept-heights.js");
  const {profileHeight}=await import("../src/voxel/profile-height.js");
  const stroke:Stroke={...dug(1),profile:{curve:"round",core:35,height:450,scale:4000,noise:30}};
  const base={...world,edits:[stroke]};
  let budget=1024*1024;
  const heights:KeptHeights=new KeptHeights(undefined,()=>budget-fields.kept);
  const fields:BrushCache=new BrushCache(budget,undefined,()=>heights.kept);
  const warm=profileHeight(base,0,0,8,heights,true);
  warm(0,0);
  const piece=heights.last!;
  expect(piece.done[piece.column(0,0)]).toBe(1);
  for(const _ of fields.ahead(base,{cx:0,cy:0,cz:0},true));
  expect(fields.kept).toBe(35**3*2);
  budget=fields.kept+heights.kept;
  const read=profileHeight(base,0,0,8,heights), plain=profileHeight(base,0,0,8);
  for(let i=1;i<=210;i++)expect(read(i,1)).toBe(plain(i,1));
  piece.putAside(piece.column(0,0));
  expect(fields.kept+heights.kept).toBe(budget);
});
