import {expect,it} from "vitest";
import {affectedCells,packEdits,PageStudy} from "../src/page-study.js";
import {normalize,stateRoot} from "../src/voxel/recipe.js";
import {sha256Hex} from "../src/voxel/canonical.js";

function landscape(z=1000) {
  return normalize({seed:7,edits:[
    {id:1,op:"add",radiusMm:600,pointsMm:[[-5000,4000,1000],[2500,4000,1000]]},
    {id:2,op:"dig",radiusMm:700,pointsMm:[[6000,4000,z]]},
    {id:3,op:"dig",radiusMm:600,pointsMm:[[-2000,4000,1500]]},
  ]});
}
const near={supports:new Set(["0,0"]),interactions:new Set(["-1,0"]),visible:new Set<string>(),predicted:new Set<string>()};
it("finds cross-border edits from verified index alone and reuses unchanged pages",async()=>{
  const a=await packEdits(landscape().edits), b=await packEdits(landscape(5000).edits);
  expect(a.root).not.toBe(b.root);
  expect(await affectedCells(a.root,a.index,0,0)).toEqual(new Set(["-1,0","0,0"]));
  expect(await affectedCells(a.root,a.index,-1,0)).toEqual(new Set(["-1,0"]));
  const cache=new PageStudy(4096);
  const reads:string[]=[];
  for (const pack of [a,b]) {
    await cache.stage(pack.root,pack.index,near,async h=>{reads.push(h);return pack.blobs.get(h)!});
    const edits=[...pack.blobs.keys()].flatMap(h=>JSON.parse(new TextDecoder().decode(cache.get(h)))).sort((a,b)=>a.id-b.id);
    expect(await stateRoot(normalize({seed:7,edits}))).toBe(await stateRoot(landscape(pack===a?1000:5000)));
  }
  expect(reads.length).toBe(3);
  expect(reads[0]).toBe([...a.blobs.keys()][1]);
});
it("retains current supports on bad index, missing, oversize, damaged and offline replacements",async()=>{
  const a=await packEdits(landscape().edits), b=await packEdits(landscape(5000).edits);
  const cache=new PageStudy(4096);
  await cache.stage(a.root,a.index,near,async h=>a.blobs.get(h)!);
  await expect(cache.stage(b.root,a.index,near,async()=>new Uint8Array())).rejects.toThrow(/index/);
  await expect(cache.stage(b.root,b.index,near,async(_,n)=>new Uint8Array(n))).rejects.toThrow(/hash/);
  await expect(cache.stage(b.root,b.index,near,async(_,n)=>new Uint8Array(n+1))).rejects.toThrow(/length/);
  await expect(cache.stage(b.root,b.index,near,async()=>{throw Error("offline")})).rejects.toThrow(/offline/);
  await expect(cache.stage(a.root,a.index,{...near,supports:new Set(["2,3"])},async()=>new Uint8Array())).rejects.toThrow(/missing/);
  expect(cache.revision).toBe(a.root);
  for(const [h,body] of a.blobs) expect(cache.get(h)).toEqual(body);
  const bad=new TextEncoder().encode('[{"bytes":500000}]');
  await expect(affectedCells(await sha256Hex(bad),bad,0,0)).rejects.toThrow(/invalid/);
});
it("cancels stale travel even if transport ignores cancellation and skips speculative data at capacity",async()=>{
  const a=await packEdits(landscape().edits), b=await packEdits(landscape(5000).edits);
  const limit=[...b.blobs.values()][1].length;
  const cache=new PageStudy(limit);
  let release!:()=>void, ready!:()=>void;
  const started=new Promise<void>(resolve=>ready=resolve);
  const pause=new Promise<void>(resolve=>release=resolve);
  const stale=cache.stage(a.root,a.index,near,async h=>{ready();await pause;return a.blobs.get(h)!});
  await started;
  const done=await cache.stage(b.root,b.index,{...near,interactions:new Set(),predicted:near.interactions},async h=>b.blobs.get(h)!);
  release();
  await expect(stale).rejects.toThrow();
  expect(done).toEqual(near.supports);
  expect(cache.residentBytes).toBe(limit);
  await expect(cache.stage(a.root,a.index,near,async h=>a.blobs.get(h)!)).rejects.toThrow(/capacity/);
  expect(cache.revision).toBe(b.root);
});
it("splits a dense cell only between complete strokes",async()=>{
  const edits=normalize({seed:7,edits:Array.from({length:500},(_,i)=>({
    id:i+1,op:"dig",radiusMm:300,pointsMm:Array.from({length:60},(_,j)=>[1000+j*20,4000,1000])
  }))}).edits;
  const packed=await packEdits(edits);
  expect(packed.blobs.size).toBeGreaterThan(1);
  const cache=new PageStudy(1024*1024);
  await cache.stage(packed.root,packed.index,{...near,interactions:new Set()},async h=>packed.blobs.get(h)!);
  for(const [h,b] of packed.blobs) {
    expect(b.length).toBeLessThanOrEqual(256*1024);
    expect(cache.get(h)?.length).toBe(b.length);
  }
});
