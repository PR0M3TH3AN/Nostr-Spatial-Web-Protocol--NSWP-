import {pumpHouse} from "../src/pump.js";
import {newRanger, stationActor} from "../src/ranger.js";
import {woodlandSounds} from "../src/wind-settings.js";
import {decodeOrder,restoreOrder} from "../src/page-order.js";
import {afterEach, it, expect, vi} from "vitest";
import {BlossomTiles} from "../src/blossom-tiles.js";
import {decodeScene, readRelease, branches, split, TREE, LAYERED, SPATIAL, unpackPart, type Pending, type Pin} from "../src/release-codec.js";
import {readBranch} from "../src/manifest-tree.js";
import {openRelease, releaseOf} from "../src/release.js";
import {checked, thumbnail, type Document} from "../src/library.js";
import {newRecipe,stateRoot,type Recipe,type Stroke} from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { assetId } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { site } from "../src/fx-data.js";
import { readDefinition, readScene } from "../src/spatial-pages.js";
import { inspectPost, publicNote } from "../src/cloud.js";
import { finalizeEvent, prepareForWorld } from "@nswp/core";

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


function village(){
  const r=newRecipe(55,640);
  const model=lantern();
  const x=61000;
  r.edits.push({id:1,op:"add",radiusMm:1000,pointsMm:[[x,0,0]]});
  r.studio={
    ...studio(),
    blocks:[{type:"wall",x,y:4000,z:0,w:100,d:2000,h:4000,thickness:100,finish:"gray"}],
    decals:[{x,y:4000,z:0,kind:"Damp",size:600,angle:0,normal:[0,1000,0]}],
    lights:[{x,y:5000,z:0,range:3000,color:0xffaa00,power:15}],
    plants:[{x,z:0,kind:"oak"},{x,z:2000,kind:"fern"}],
    effects:[{...site("Emitter"),burst:"Smoke",x}],
    models:[{hash:assetId(model),model,poses:[200000,298000].map(x=>({x,y:5000,z:0,yaw:0,scale:100}))}],
    marks:[{kind:"road",road:{surface:"gravel",walk:0,line:"None"},points:[[x,2000,0]],radius:900},
      {kind:"pond",points:[[x,-8000,1000]],radius:1000},
      {kind:"sand",points:[[x,-8000,1000]],radius:2000}],
  };
  return r;
}

it("opens signed v5 layers by distance, fetches one immutable model on demand and restores the exact authoring root",async()=>{
  const {doc,pins,index,get}=await prepare(village());
  expect(index.format).toBe(LAYERED);
  const post=await inspectPost(finalizeEvent(prepareForWorld(await publicNote(doc,undefined,pins),
    "https://forge.bitblocks.network",100)!,crypto.getRandomValues(new Uint8Array(32))));
  expect(get).not.toHaveBeenCalled();
  expect(post.tiles).toEqual(index);
  const {stream,recipe}=await BlossomTiles.start(post.tiles!);
  expect(new Set(pins.flatMap(p=>p.region?.layer?[p.region.layer]:[])).size).toBe(11);
  expect(stream.stats.layers).toEqual({terrain:1,architecture:1,vegetation:1,materials:1,water:1,roads:1});
  expect(recipe.studio?.lights).toEqual([]);
  expect(recipe.studio?.decals).toBeUndefined();
  expect(recipe.studio?.plants).toEqual([{x:61000,z:0,kind:"oak"}]);
  const asset=pins.find(p=>p.slot==="asset")!;
  const assetReads=()=>get.mock.calls.filter(([url])=>url===asset.url).length;
  expect(assetReads()).toBe(0);
  const reads=get.mock.calls.map(([url])=>pins.find(p=>p.url===url)?.region?.layer).filter(Boolean);
  expect(reads[0]).toBe("terrain");
  const approach=(await stream.stage({x:30,z:0}))!;
  expect(approach.recipe.studio?.decals).toEqual(doc.recipe.studio!.decals);
  expect(approach.recipe.studio?.lights).toHaveLength(1);
  expect(approach.recipe.studio?.plants).toHaveLength(2);
  expect(approach.recipe.studio?.effects).toHaveLength(1);
  expect(approach.ground).toEqual([]);
  stream.commit(approach);
  // The 24 m retention band prevents repeated reads across a threshold.
  expect(await stream.stage({x:0,z:0})).toBeUndefined();
  const far=(await stream.stage({x:250,z:0}))!;
  expect(far.recipe.studio?.models).toEqual(doc.recipe.studio?.models);
  expect(far.recipe.studio?.decals).toBeUndefined();
  stream.commit(far);
  expect(assetReads()).toBe(1);
  stream.commit((await stream.stage({x:0,z:0}))!);
  expect(await stream.editable()).toEqual(doc.recipe);
  expect(assetReads()).toBe(1);
  expect(await post.read()).toEqual(doc);
});

it("detects incompatible v5 catalogs, changed model bytes, false budgets and stale definitions before placement",async()=>{
  const {index,files,pins}=await prepare(village());
  expect(()=>readRelease({...index,format:TREE})).toThrow();
  const asset=pins.find(p=>p.slot==="asset")!;
  const body=files.get(asset.url)!;
  const scene=index.parts[0];
  const data=await unpackPart(scene,files.get(scene.url)!);
  expect(data.assets[0].model).toBeUndefined();
  expect(()=>readScene(data,55,0)).toThrow();
  expect(()=>readScene({...data,decalCount:49},55,1)).toThrow();
  expect(()=>readScene({...data,assets:[{...data.assets[0],triangles:160000}]},55,1)).toThrow();
  expect(()=>readDefinition({...data.assets[0],triangles:1},lantern())).toThrow();
  expect(()=>readDefinition({...data.assets[0],hash:"1".repeat(64)},lantern())).toThrow();
  const {stream}=await BlossomTiles.start(index);
  files.set(asset.url,new Uint8Array(body.length));
  await expect(stream.stage({x:250,z:0})).rejects.toThrow();
  expect(stream.stats.versions).toBe(0);
  expect(stream.covered(250,0)).toBe(false);
  expect(stream.covered(0,0)).toBe(true);
  files.set(asset.url,body);
  expect((await stream.stage({x:250,z:0}))!.recipe.studio?.models).toHaveLength(1);
});

it("reuses colocated siblings, models and unrelated directories after a single-layer edit",async()=>{
  const recipe=village();
  const before=await prepare(recipe);
  recipe.studio!.lights[0].power++;
  const next=await prepare(recipe);
  expect(next.pins.filter(p=>!before.files.has(p.url)).map(p=>p.region?.layer??p.slot)).toEqual(["lights","branch"]);
  recipe.studio!.models![0].poses[0].yaw=80;
  const moved=await prepare(recipe);
  expect(moved.pins.filter(p=>!next.files.has(p.url)).map(p=>p.region?.layer??p.slot)).toEqual(["studio","branch"]);
});

it("accepts legacy descriptors and refuses a layer assignment that disagrees with verified content",async()=>{
  const recipe=village();
  recipe.studio={...studio(),lights:recipe.studio!.lights};
  const {doc,index}=await prepare(recipe);
  expect(index.format).toBe(SPATIAL);
  const legacy=structuredClone(index);
  for(const pin of legacy.parts)if(pin.region)delete pin.region.layer;
  expect(await openRelease(legacy)).toEqual(doc);
  const tile=index.parts.find(p=>p.region?.layer==="lights")!;
  tile.region!.layer="terrain";
  await expect(openRelease(index)).rejects.toThrow();
  Object.assign(tile.region!,{layer:"constructor"});
  expect(()=>readRelease(index)).toThrow();
});

it("conservatively packs dense layers into bounded mixed pages instead of losing rows",async()=>{
  const recipe=map(),s=recipe.studio={...studio(),decals:[],plants:[],marks:[]} as ReturnType<typeof studio>;
  for(const e of recipe.edits){
    const [x,,z]=e.pointsMm[0];
    s.decals!.push({kind:"Scuff",x,z,y:1000,normal:[0,1000,0],size:200,angle:0});
    s.lights.push({x,z,y:1000,power:1,range:1000,color:0xff22ee});
    s.plants!.push({x,z,kind:"pine"},{x,z,kind:"grass"});
    s.marks!.push({kind:"sand",radius:250,points:[[x,z,0]]});
  }
  const {pins,index,doc}=await prepare(recipe);
  const tiles=pins.filter(p=>p.slot==="tile");
  expect(tiles).toHaveLength(100);
  expect(tiles.filter(p=>p.region?.layer===undefined)).toHaveLength(25);
  expect(tiles.filter(p=>p.region?.layer==="terrain")).toHaveLength(25);
  expect(await openRelease(index)).toEqual(doc);
});

function station(){
  const map=pumpHouse(true);
  map.boundsMm=newRecipe(0,640).boundsMm;
  const s=map.studio!;
  s.sounds={...woodlandSounds};
  s.ranger={...newRanger(),actor:stationActor("123456789012",s.signs![0].id)};
  s.zones=[
    {kind:"sound",id:"123456789abc",x:-230000,y:0,z:0,yaw:0,w:5000,d:3000,h:2700,channel:1,cue:"pulse"},
    {kind:"trigger",id:"123456789abd",x:220000,y:0,z:0,yaw:0,w:4000,d:4000,h:2700,channel:1},
  ];
  return map;
}

it("pins every linked machine, cable, trigger, sound and station before entering a regional Pump House",async()=>{
  const r=station();
  const {doc,index,pins}=await prepare(r);
  const {stream,recipe}=await BlossomTiles.start(index);
  expect(stream.stats.systems).toEqual(["audio","gameplay","movers","npc","physics","ropes","triggers"]);
  for(const next of [recipe,(await stream.stage())!.recipe]){
    for(const key of ["effects","signs","ranger","zones","inputs","sounds","game","rules"] as const)
      expect(next.studio?.[key]).toEqual(doc.recipe.studio?.[key]);
    const effects=next.studio!.effects!;
    const cable=effects.find(s=>s.kind==="Cable")!;
    expect(effects[cable.pinB!-1].kind).toBe("Lift");
  }
  expect(await openRelease(index)).toEqual(doc);
  const originals=new Set(pins.map(p=>p.hash));
  r.studio!.ranger!.greeting="New station greeting.";
  const edited=await prepare(r);
  expect(edited.pins.filter(p=>!originals.has(p.hash)).map(p=>p.system)).toEqual(["npc"]);
});

it("fails closed on missing, mislabeled or shifted resident system references",async()=>{
  const {index,files}=await prepare(station());
  const packs=index.parts.filter(p=>p.system);
  const values=await Promise.all(packs.map(p=>unpackPart(p,files.get(p.url)!)));
  const head=index.parts[0];
  const raw=await unpackPart(head,files.get(head.url)!);
  expect(()=>decodeScene(index,raw,values.slice(1))).toThrow();
  const broken=structuredClone(index);
  broken.parts.find(p=>p.system==="audio")!.system="npc";
  expect(()=>readRelease(broken)).toThrow();
  const bad=structuredClone(values);
  bad[0].rows[0][1]++;
  expect(()=>decodeScene(index,raw,bad)).toThrow();
  files.delete(packs.find(p=>p.system==="ropes")!.url);
  await expect(BlossomTiles.start(index)).rejects.toThrow();
  await expect(openRelease(index)).rejects.toThrow();
});

it("accepts system-only scenes without dummy spatial pages",async()=>{
  const r=newRecipe(44,320);
  r.studio={...studio(),sounds:{...woodlandSounds}};
  const {index,doc}=await prepare(r);
  expect(index.parts.map(p=>p.slot)).toEqual(["scene","system"]);
  expect((await BlossomTiles.start(index)).recipe).toEqual(doc.recipe);
  expect(await openRelease(index)).toEqual(doc);
});

it("keeps other cells and layers byte-identical on an early insert or delete and recovers original order",async()=>{
  const r=village(), s=r.studio!;
  s.plants!.push({kind:"pine",x:-230000,z:0});
  s.marks!.push({kind:"sand",points:[[210000,18000,0]],radius:1000});
  const before=await prepare(r);
  s.plants!.unshift({kind:"fern",x:61000,z:3000});
  s.marks!.splice(1,1);
  const after=await prepare(r);
  const kept=before.pins.filter(p=>p.region?.layer&&p.region.layer!=="groundcover"&&p.region.layer!=="water");
  expect(kept.length).toBeGreaterThan(8);
  expect(kept.every(p=>after.files.has(p.url))).toBe(true);
  expect(await openRelease(after.index)).toEqual(after.doc);
  const {stream}=await BlossomTiles.start(after.index);
  const west=(await stream.stage({x:-210,z:0}))!;
  expect(west.recipe.studio?.plants).toEqual([{kind:"pine",x:-230000,z:0}]);
  stream.commit(west);
  expect(await stream.editable()).toEqual(after.doc.recipe);
});

it("rejects duplicate, sparse and out-of-bounds regional order runs before replay",()=>{
  const scope="plants/2,2/vegetation";
  for(const ranges of [[0,2,1,1],[0,1,2,1],[2,1],[-1,2],[0,0],[0,2**50]]){
    expect(()=>decodeOrder({[scope]:ranges})).toThrow();
  }
  expect(()=>decodeOrder({[scope]:[0,1],"plants/0,0/vegetation":[0,1]})).toThrow();
  const order=decodeOrder({[scope]:[0,1]});
  const pin={region:{cell:"2,2"}} as Pin;
  expect(()=>restoreOrder(order,pin,[["plants",1,{kind:"oak",x:40,z:0}]])).toThrow();
  expect(()=>restoreOrder(order,pin,[["plants",0,{kind:"fern",x:40,z:0}]])).toThrow();
});

it("keeps playtest usable without a skyline while the complete publication still requires it",async()=>{
  const {index,files,doc}=await prepare(village());
  const horizon=index.parts.find(p=>p.slot==="horizon")!;
  files.delete(horizon.url);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.horizon).toBeUndefined();
  expect(stream.stats.failures).toBe(1);
  expect(await stream.editable()).toEqual(doc.recipe);
  await expect(openRelease(index)).rejects.toThrow();
});

it("includes a skyline for 640 m forests without Studio assets or interactive systems",async()=>{
  const recipe=newRecipe(444,640);
  recipe.studio={...studio(),plants:[{x:220000,z:0,kind:"oak"}]};
  const {index,doc}=await prepare(recipe);
  expect(index.parts.map(p=>p.slot)).toEqual(["scene","horizon","branch"]);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.horizon!.entries).toHaveLength(1);
  expect(stream.stats.resident).toBe(0);
  expect(await stream.editable()).toEqual(doc.recipe);
});
