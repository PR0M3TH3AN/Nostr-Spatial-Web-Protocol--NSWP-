import {expect,it} from "vitest";
import {WorldAtlas, MAX_ATLAS_BYTES, type AtlasStore, type AtlasChange} from "../src/world-atlas.js";
import {canonical, sha256Hex} from "../src/voxel/canonical.js";
import {newRecipe,stateRoot} from "../src/voxel/recipe.js";
import {thumbnail} from "../src/library.js";
import {releaseOf} from "../src/release.js";
import {branches,split,type Pending,type Release} from "../src/release-codec.js";
import {studio} from "../src/voxel/studio.js";

class Store implements AtlasStore{
  bytes=new Map<string,Uint8Array>();
  reads:string[]=[];
  writes:string[]=[];
  async read(hash:string){
    this.reads.push(hash);
    const bytes=this.bytes.get(hash);
    if(!bytes)throw Error("Missing atlas blob.");
    return bytes;
  }
  async put(data:Uint8Array){
    const hash=await sha256Hex(data);
    this.bytes.set(hash,data);
    this.writes.push(hash);
    return hash;
  }
  async inject(node:unknown){return this.put(new TextEncoder().encode(canonical(node)));}
  raw(hash:string){return JSON.parse(new TextDecoder().decode(this.bytes.get(hash)!));}
}
async function district(version=1){
  const recipe=newRecipe(97,version===2||version===3?320:640);
  if(version>=2){
    recipe.edits.push({id:1,op:"add",pointsMm:[[1000,1000,1000]],radiusMm:500});
    if(version===3)recipe.studio={...studio(),plants:[{kind:"oak",x:1000,z:2000}]};
    if(version===4){
      for(const x of [-220000,12000,220000])for(const z of [-220000,12000,220000])
        recipe.edits.push({id:recipe.edits.length+1,op:"dig",pointsMm:[[x,0,z]],radiusMm:500});
    }
    if(version===5)recipe.studio={...studio(),decals:[{kind:"Impact",x:0,y:0,z:0,size:500,normal:[0,1000,0],angle:0}]};
  }
  const info={world:"a".repeat(24),name:"Map",date:1,parent:null,root:await stateRoot(recipe),
    count:recipe.edits.length,seed:recipe.seed,thumb:thumbnail([],recipe)};
  const doc={info,recipe};
  const pin=({body,...p}:Pending)=>({...p,url:"https://files.example.org/"+p.hash});
  const files=(await split(doc,true)).map(pin);
  return releaseOf(doc,files.concat((await branches(files)).map(pin)));
}
const at=(x:number,z:number,release:Release|null):AtlasChange=>({x,z,release});
const low=-2147483648, high=2147483647;

it("opens all release generations lazily and isolates returned values from the verified cache",async()=>{
  const store=new Store();
  const versions=await Promise.all([1,2,3,4,5].map(district));
  expect(versions.map(v=>v.format)).toEqual([1,2,3,4,5].map(v=>"forge-release/"+v));
  const points=[[0,0],[low,high],[high,low],[1,-1],[-1,1]];
  const changes=versions.map((r,i)=>at(points[i][0],points[i][1],r));
  const empty=new WorldAtlas(store,null);
  const first=await empty.update(changes);
  expect(empty.root).toBeNull();
  expect(await empty.get(0,0)).toBeUndefined();
  const fresh=new WorldAtlas(store,first.root);
  store.reads=[];
  const [a,b]=await Promise.all([fresh.get(-1,1),fresh.get(-1,1)]);
  expect(store.reads.length).toBeLessThan(store.writes.length);
  expect(new Set(store.reads).size).toBe(store.reads.length);
  a!.info.name="Different";
  expect(b).toEqual(versions[4]);
  for(const {x,z,release} of changes)expect(await fresh.get(x,z)).toEqual(release);
  expect(await fresh.get(0,1)).toBeUndefined();
  expect(await fresh.get(1,0)).toBeUndefined();
});

it("canonicalizes independent edits, copies one path, coalesces siblings and collapses empty branches",async()=>{
  const store=new Store(),release=await district(5);
  const empty=new WorldAtlas(store,null);
  const changes=[at(-1,2,release),at(1,-2,release),at(low,high,release)];
  const atlas=await empty.update(changes);
  expect(store.writes.length).toBe(5);
  expect((await empty.update(changes.toReversed())).root).toBe(atlas.root);
  const changed={...release,info:{...release.info,date:3}};
  store.writes=[];
  const next=await atlas.update([at(-1,2,changed),at(1,-2,changed)]);
  expect(store.writes).toHaveLength(4);
  expect(await atlas.get(1,-2)).toEqual(release);
  expect(await next.get(1,-2)).toEqual(changed);
  store.writes=[];
  expect(await next.update([at(1,-2,changed),at(9,0,null)])).toBe(next);
  const single=await next.update([at(1,-2,null),at(-1,2,null)]);
  expect(store.writes).toHaveLength(0);
  expect((await empty.update([changes[2]])).root).toBe(single.root);
  expect((await single.update([at(low,high,null)])).root).toBeNull();
});

it("limits even an eight-level sparse path and claims no world-wide byte budget",async()=>{
  const store=new Store(),release=await district(4);
  const edits=[at(0,0,release)];
  for(let i=0;i<8;i++)edits.push(at(16**i,0,release));
  let atlas=await new WorldAtlas(store,null).update(edits);
  store.reads=[];
  expect(await new WorldAtlas(store,atlas.root).get(0,0)).toEqual(release);
  expect(store.reads).toHaveLength(9);
  for(let group=0;group<2;group++){
    atlas=await atlas.update(Array.from({length:256},(_,i)=>at(400000*group+i,-4321,release)));
  }
  const sizes=[...store.bytes.values()].map(b=>b.length);
  expect(sizes.reduce((n,k)=>n+k,0)).toBeGreaterThan(1024*1024);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(MAX_ATLAS_BYTES);
  store.reads=[];
  expect(await new WorldAtlas(store,atlas.root).get(400255,-4321)).toEqual(release);
  expect(store.reads.length).toBeLessThanOrEqual(9);
});

it("retries failed reads and refuses stale locations, digest mismatches and oversized or malformed nodes",async()=>{
  const store=new Store(),release=await district();
  const original=await new WorldAtlas(store,null).update([at(0,0,release),at(1,1,release)]);
  const root=original.root!,blob=store.bytes.get(root)!;
  const cold=new WorldAtlas(store,root);
  store.bytes.delete(root);
  await expect(cold.get(0,0)).rejects.toThrow(/Missing/);
  store.bytes.set(root,new Uint8Array(MAX_ATLAS_BYTES+1));
  await expect(cold.get(0,0)).rejects.toThrow();
  store.bytes.set(root,new Uint8Array(8));
  await expect(cold.get(0,0)).rejects.toThrow(/hash/);
  store.bytes.set(root,blob);
  expect(await cold.get(0,0)).toEqual(release);
  const branch=store.raw(root);
  const [[a,first],[b,second]]=branch.edges;
  for(const edges of [[[a,second],[b,first]],[[a,first],[a,second]],[[a,first],[b,first]],[[a,"https://example.org"],[b,second]],[[b,second],[a,first]],[[a,first]]]){
    const hash=await store.inject({...branch,edges});
    await expect(new WorldAtlas(store,hash).get(0,0)).rejects.toThrow();
  }
  for(const node of [{...branch,path:"abc"}, {...branch,extra:0}, {...store.raw(first),release:{...release,parts:[]}}]){
    const hash=await store.inject(node);
    await expect(new WorldAtlas(store,hash).get(0,0)).rejects.toThrow();
  }
});

it("preflights edits without writes and never returns a root after a false receipt or failed readback",async()=>{
  const store=new Store(),release=await district(),empty=new WorldAtlas(store,null);
  expect(()=>new WorldAtlas(store,"bad")).toThrow();
  for(const input of [NaN,Infinity,0.2,high+1,low-1])await expect(empty.get(input,0)).rejects.toThrow();
  for(const edits of [[at(1,1,release),at(1,1,null)],[at(1,1,release),at(2,2,{...release,parts:[]})],
    Array.from({length:257},(_,i)=>at(i,0,release))])await expect(empty.update(edits)).rejects.toThrow();
  expect(store.writes).toHaveLength(0);
  const edit=[at(1,1,release)];
  const honest=await empty.update(edit);
  const before=honest.root;
  store.put=async()=>before!;
  await expect(honest.update([at(2,2,release)])).rejects.toThrow(/write mismatch/);
  store.put=async data=>sha256Hex(data);
  await expect(honest.update([at(2,2,release)])).rejects.toThrow(/Missing/);
  expect(honest.root).toBe(before);
  expect(await honest.get(1,1)).toEqual(release);
});

it("matches a direct rebuild after mixed edits at positive, negative and distant coordinates",async()=>{
  const store=new Store(),release=await district();
  let state=2287;
  const next=()=>state=(Math.imul(state,1664525)+1013904223)>>>0;
  let current=new WorldAtlas(store,null);
  const points=Array.from({length:40},(_,i)=>({x:i%3===0?next()|0:i,z:i%2===0?next()|0:-i}));
  const active=new Map<number,AtlasChange>();
  for(let round=0;round<15;round++){
    const updates=new Map<number,AtlasChange>();
    for(let i=0;i<8;i++){
      const id=next()%points.length;
      const change={...points[id],release:next()%3===0?null:{...release,info:{...release.info,date:round}}};
      if(change.release)active.set(id,change);
      else active.delete(id);
      updates.set(id,change);
    }
    current=await current.update([...updates.values()]);
    const rebuilt=await new WorldAtlas(store,null).update([...active.values()]);
    expect(current.root).toBe(rebuilt.root);
  }
});
