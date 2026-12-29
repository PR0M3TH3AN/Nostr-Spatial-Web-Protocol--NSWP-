import {afterEach,expect,it,vi} from "vitest";
import {generateLandscape} from "../src/landscape-generation.js";
import {WorldAtlas, type AtlasStore} from "../src/world-atlas.js";
import {packDistrict,unpackDistrict} from "../src/atlas-document.js";
import {newRecipe,stateRoot,type Recipe} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {sha256Hex} from "../src/voxel/canonical.js";
import {thumbnail,checked,type Document} from "../src/library.js";

afterEach(()=>vi.unstubAllGlobals());
async function document(source:Recipe):Promise<Document>{
  const recipe=checked(source);
  return {recipe,info:{name:"District",world:"d".repeat(24),seed:recipe.seed,date:1,parent:null,
    thumb:thumbnail([],recipe),root:await stateRoot(recipe),count:recipe.edits.length}};
}
function storage(){
  const bytes=new Map<string,Uint8Array>();
  const store:AtlasStore={
    async read(hash){const b=bytes.get(hash);if(!b)throw Error("Not stored.");return b;},
    put:vi.fn(async (b:Uint8Array)=>{const digest=await sha256Hex(b);bytes.set(digest,b);return digest;}),
  };
  return {bytes,store};
}
it("packs and restores an empty district and layered neighbour in the local store with zero network requests",async()=>{
  const network=vi.fn(()=>{throw Error("Unexpected fetch");});
  vi.stubGlobal("fetch",network);
  const {store}=storage();
  const blank=newRecipe(73,640), adjacent=newRecipe(73,640);
  blank.district=[-1,0]; adjacent.district=[0,0];
  adjacent.edits=[{id:1,op:"add",radiusMm:1200,pointsMm:[[-320100,4100,0],[-318000,4100,0]]}];
  adjacent.studio={...studio(),plants:[{kind:"pine",x:-317000,z:0}]};
  const a=await document(blank),b=await document(adjacent);
  const left=await packDistrict(store,a),right=await packDistrict(store,b);
  expect(left.format).toBe("forge-release/1");
  expect(right.format).toBe("forge-release/5");
  expect(right.parts.every(p=>p.url==="https://forge-local.invalid/"+p.hash)).toBe(true);
  const atlas=await new WorldAtlas(store,null).update([{x:-1,z:0,release:left},{x:0,z:0,release:right}]);
  const reopened=new WorldAtlas(store,atlas.root);
  expect(await unpackDistrict(store,(await reopened.get(-1,0))!)).toEqual(a);
  expect(await unpackDistrict(store,(await reopened.get(0,0))!)).toEqual(b);
  vi.mocked(store.put).mockClear();
  expect(await packDistrict(store,b)).toEqual(right);
  expect(store.put).not.toHaveBeenCalled();
  right.parts[0].url="https://files.example.org/"+right.parts[0].hash;
  await expect(unpackDistrict(store,right)).rejects.toThrow(/local/);
  expect(network).not.toHaveBeenCalled();
});
it("retains the eroded landscape, rivers and editable plants across district packing",async()=>{
  const {store}=storage();
  const doc=await document(generateLandscape(73,640,"moor",100,60,{erosion:60,rivers:true,vegetation:true}));
  expect(doc.recipe.studio?.marks?.some(m=>m.kind==="river")).toBe(true);
  expect(doc.recipe.studio?.plants?.length).toBeGreaterThan(0);
  expect(doc.recipe.edits).toHaveLength(0);
  const manifest=await packDistrict(store,doc);
  expect(await unpackDistrict(store,manifest)).toEqual(doc);
},15000);
it("detects lost or mutated bytes on readback and refuses to return damaged documents",async()=>{
  const {store,bytes}=storage();
  const doc=await document(newRecipe(67,640));
  const index=await packDistrict(store,doc);
  const pin=index.parts[0];
  bytes.get(pin.hash)![0]^=1;
  await expect(unpackDistrict(store,index)).rejects.toThrow(/hash/);
  store.put=async()=>pin.hash;
  await expect(packDistrict(store,doc)).rejects.toThrow(/verify/);
  store.put=async()=>"0".repeat(64);
  await expect(packDistrict(store,doc)).rejects.toThrow(/verify/);
});

it("reuses unchanged regional bytes while keeping 320 m summit cuts out of the old flat tile codec",async()=>{
  const {PageReuse}=await import("../src/page-reuse.js");
  const cache=new PageReuse();
  const {store}=storage();
  const r=newRecipe(6,320);
  r.edits=[{id:1,op:"add",radiusMm:160000,pointsMm:[[0,4000,0]],
    profile:{curve:"round",core:10,noise:0,scale:2000,height:120000,pitchMm:4000}},
    {id:2,op:"dig",radiusMm:1250,pointsMm:[[0,124000,0]]},
    {id:3,op:"add",radiusMm:1200,pointsMm:[[135000,4000,100000]]}];
  const first=await document(r);
  const original=await packDistrict(store,first,cache);
  expect(await unpackDistrict(store,original)).toEqual(first);
  r.edits[1].radiusMm=1400;
  const next=await document(r);
  const updated=await packDistrict(store,next,cache);
  expect(cache.reused).toBeGreaterThan(0);
  expect(updated.parts.some(p=>p.slot==="tile"&&original.parts.some(q=>q.hash===p.hash))).toBe(true);
  expect(await unpackDistrict(store,updated)).toEqual(next);
});

it("stages one neighbour, cancels on reversal and leaves failed travel retryable",async()=>{
  const {DistrictStage}=await import("../src/district-stage.js");
  const hint=new DistrictStage<string>();
  const read=vi.fn(async (step:number[],_signal:AbortSignal)=>step.join(","));
  hint.approach(0,0,read);
  expect(read).not.toHaveBeenCalled();
  hint.approach(295,0,read);
  hint.approach(295,299,read);
  expect(read).toHaveBeenCalledTimes(1);
  hint.approach(0,-300,read);
  expect(read.mock.calls[0][1].aborted).toBe(true);
  expect(await hint.take([0,-1])).toBe("0,-1");
  hint.approach(-280,0,async()=>{throw Error("bad page");});
  expect(await hint.take([-1,0])).toBeUndefined();
  hint.approach(290,0,read);
  hint.clear();
  expect(await hint.take([1,0])).toBeUndefined();
});

it("round-trips the Ferry Inn, both elevation extremes, lamps and forest as independently addressed regions",async()=>{
  const {ferryTrial}=await import("../src/ferry-trial.js");
  const {store}=storage();
  const source=await document(ferryTrial());
  const release=await packDistrict(store,source);
  expect(source.recipe.studio!.plants!.length).toBeGreaterThan(600);
  expect(source.recipe.format).toBe(6);
  const shelter=source.recipe.studio!.blocks[1];
  expect(shelter.y).toBeGreaterThan(100000);
  expect(shelter.sketch!.points).toHaveLength(5);
  expect(source.recipe.studio!.lights.some(l=>l.y>shelter.y)).toBe(true);
  expect(release.parts.some(p=>p.slot==="branch")).toBe(true);
  expect(await unpackDistrict(store,release)).toEqual(source);
});

it("keeps a generated heightmap and its separate editable stroke through spatial release assembly",async()=>{
  const {landscapeWorld}=await import("../src/landscape-world.js");
  const {hillsHeight}=await import("../src/voxel/field.js");
  const {store}=storage();
  const r=landscapeWorld(9,640,"fjords");
  r.district=[0,0];
  r.edits.push({id:1,op:"add",radiusMm:1500,pointsMm:[[0,hillsHeight(r,0,0),0]]});
  const source=await document(r);
  const release=await packDistrict(store,source);
  expect(release.parts.map(p=>p.slot)).toEqual(["scene","tile"]);
  expect(await unpackDistrict(store,release)).toEqual(source);
});

it("retains a regraded eroded base and a feathered mask across district packing",async()=>{
  const {ElevationDraft}=await import("../src/elevation-draft.js");
  const {followLandscape}=await import("../src/landscape-follow.js");
  const {store}=storage();
  const original=generateLandscape(73,640,"moor",100,60,{erosion:60,rivers:true,vegetation:true});
  const draft=new ElevationDraft(original);
  draft.curve={...draft.curve,scale:160};
  draft.add();
  draft.dab(315000,46000);
  draft.curve={...draft.curve,terraces:5};
  const doc=await document(followLandscape(original,checked(draft.recipe())));
  // The curve lifts its rivers with their ground, above 24 m.
  expect(Math.max(...doc.recipe.studio!.marks!.flatMap(m=>m.kind==="river"?m.points.map(p=>p[2]):[]))).toBeGreaterThan(24000);
  expect(doc.recipe.format).toBe(49);
  const manifest=await packDistrict(store,doc);
  expect(await unpackDistrict(store,manifest)).toEqual(doc);
  vi.mocked(store.put).mockClear();
  expect(await packDistrict(store,doc)).toEqual(manifest);
  expect(store.put).not.toHaveBeenCalled();
});
