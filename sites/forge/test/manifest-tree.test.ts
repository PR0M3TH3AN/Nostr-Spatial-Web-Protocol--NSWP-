import {afterEach, it, expect, vi} from "vitest";
import {BlossomTiles} from "../src/blossom-tiles.js";
import {readRelease, branches, split, TREE, unpackPart, type Pending, type Pin} from "../src/release-codec.js";
import {readBranch} from "../src/manifest-tree.js";
import {openRelease, releaseOf} from "../src/release.js";
import {checked, thumbnail, type Document} from "../src/library.js";
import {newRecipe,stateRoot,type Recipe,type Stroke} from "../src/voxel/recipe.js";

function map(dense=false){
  const r=newRecipe(42,640);
  const axis=[-260000,-130000,17000,130000,260000];
  for(const x of axis)for(const z of axis)for(let n=0;n<(dense?4:1);n++){
    const pointsMm:Stroke["pointsMm"]=Array.from({length:dense?425:1},(_,i)=>[x+i,-7000+n,z]);
    r.edits.push({id:r.edits.length+1,op:"add",radiusMm:250,pointsMm});
  }
  return r;
}
async function prepare(r:Recipe){
  const recipe=checked(r);
  const doc:Document={recipe,info:{world:"c".repeat(24),name:"Directory",seed:r.seed,count:r.edits.length,
    date:1,parent:null,root:await stateRoot(recipe),thumb:thumbnail([],recipe)}};
  const files=new Map<string,Uint8Array>();
  function store({body,...p}:Pending):Pin{
    const url="https://files.example.org/"+p.hash;
    files.set(url,body);
    return {...p,url};
  }
  const tiles=(await split(doc,true)).map(store);
  const dirs=(await branches(tiles)).map(store);
  const pins=tiles.concat(dirs);
  const index=releaseOf(doc,pins);
  const get=vi.fn(async(url:string)=>files.has(url)?new Response(files.get(url)):new Response(null,{status:404}));
  vi.stubGlobal("fetch",get);
  return {doc,index,files,pins,get,dirs};
}
afterEach(()=>vi.unstubAllGlobals());

it("starts with one of nine directories, sweeps into an unloaded corner and reuses verified descriptors",async()=>{
  const {doc,index,pins,get}=await prepare(map());
  expect(index.format).toBe(TREE);
  expect(index.parts.map(p=>p.slot)).toEqual(["scene",...Array(9).fill("branch")]);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.stats).toMatchObject({branches:9,branchReads:1,total:25,resident:1});
  expect(get).toHaveBeenCalledTimes(3);
  const brush:Stroke={id:stream.nextId,op:"add",radiusMm:500,pointsMm:[[260000,0,260000]]};
  expect(stream.covers(brush)).toBe(false);
  expect(stream.covered(260,260)).toBe(false);
  const stage=await stream.stage({x:0,z:0},brush);
  expect(stage!.recipe.edits.map(s=>s.id)).toEqual([13,25]);
  expect(stream.stats.branchReads).toBe(2);
  stream.commit(stage!);
  expect(stream.covers(brush)).toBe(true);
  expect(stream.covered(260,260)).toBe(true);
  expect(await stream.editable()).toEqual(doc.recipe);
  expect(get).toHaveBeenCalledTimes(pins.length);
  expect(new Set(stream.allPins.map(p=>p.hash))).toEqual(new Set(pins.map(p=>p.hash)));
  expect(await branches(pins)).toEqual([]);
  expect(await openRelease(index)).toEqual(doc);
});

it("allows more than 32 leaves, with one changed directory for one changed owner",{timeout:20000},async()=>{
  const r=map(true);
  const {index,doc,dirs}=await prepare(r);
  expect(index.parts.slice(1).reduce((n,p)=>n+p.subtree!.leaves,0)).toBeGreaterThan(32);
  expect(await openRelease(index)).toEqual(doc);
  r.edits[0].radiusMm++;
  const revised=await prepare(r);
  expect(revised.dirs.filter(p=>!dirs.some(old=>old.hash===p.hash))).toHaveLength(1);
  expect(await openRelease(revised.index)).toEqual(revised.doc);
});

it("refuses oversized roots, recursive or mismatched directories, bad URLs and missing leaves",async()=>{
  const {index,files,dirs}=await prepare(map());
  for(const alter of [(p:Pin)=>p.subtree!.decoded=1048576,(p:Pin)=>p.subtree!.leaves=17,
      (p:Pin)=>p.bytes=16385,(p:Pin)=>p.region!.cell="9,9",(p:Pin)=>p.region!.part=1]){
    const copy=structuredClone(index);
    alter(copy.parts[1]);
    expect(()=>readRelease(copy)).toThrow();
  }
  const dir=dirs[0];
  const children:Pin[]=await unpackPart(dir,files.get(dir.url)!);
  for(const alter of [(p:Pin)=>p.slot="branch",(p:Pin)=>p.url="https://localhost/"+p.hash,
    (p:Pin)=>p.region!.cell="3,3",(p:Pin)=>p.decoded++,(p:Pin)=>p.region!.count++]){
    const copy=structuredClone(children);
    alter(copy[0]);
    expect(()=>readBranch(dir,copy)).toThrow();
  }
  const original=files.get(dir.url)!;
  files.set(dir.url,new Uint8Array(original.length));
  const {stream}=await BlossomTiles.start(index);
  await expect(stream.stage({x:-260,z:-260})).rejects.toThrow();
  expect(stream.stats.branchReads).toBe(1);
  expect(stream.covered(17,17)).toBe(true);
  files.set(dir.url,original);
  files.delete(children[0].url);
  await expect(stream.editable()).rejects.toThrow();
  expect(stream.covered(17,17)).toBe(true);
  expect(stream.covered(-260,-260)).toBe(false);
});

it("cancels a pending directory without letting stale data or errors replace the current view",async()=>{
  const {index,get}=await prepare(map());
  const {stream}=await BlossomTiles.start(index);
  const before=stream.stats;
  let resume!:()=>void;
  const wait=new Promise<void>(resolve=>{resume=resolve;});
  const original=get.getMockImplementation()!;
  get.mockImplementationOnce(async url=>{await wait;return original(url);});
  const stale=stream.stage({x:-260,z:-260});
  expect(await stream.stage({x:17,z:17})).toBeUndefined();
  resume();
  await expect(stale).rejects.toThrow();
  expect(stream.stats).toEqual(before);
  expect(stream.covered(17,17)).toBe(true);
  expect(stream.covered(-260,-260)).toBe(false);
});
