import {afterEach,expect,it,vi} from "vitest";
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
