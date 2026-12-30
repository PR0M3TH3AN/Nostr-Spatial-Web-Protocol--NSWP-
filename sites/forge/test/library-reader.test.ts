import { expect, it, vi } from "vitest";
import { Group } from "three";

// Make fixtures in the existing fittings build, then load a fresh shipping
// editor with only the Library reader enabled.
const stock = await vi.hoisted(async()=>{
  vi.stubGlobal("__roomFittings",true);
  const {furnitureModels} = await import("../src/furniture-models.js");
  const models = Object.values(furnitureModels).map(make=>make());
  vi.resetModules();
  vi.stubGlobal("__forgeLibrary",true);
  vi.stubGlobal("__roomFittings",false);
  return models;
});
import { assetId, putModel, readAssets, type Asset } from "../src/studio-assets.js";
import { lantern, decodeDraft, dimensions, limit, finishes } from "../src/studio-model.js";
import { PlacedModels } from "../src/studio-instances.js";
import { buildingLayer } from "../src/studio-finishes.js";
import { replaceModel } from "../src/studio-place.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { compose, footprint, partition, readScene, readDefinition, detachModels, type Row } from "../src/spatial-pages.js";
import type { Pin } from "../src/release-codec.js";
import { checked } from "../src/library.js";

const pose={x:0,y:0,z:0,yaw:0,scale:100};
function assets(n:number): Asset[] {
  return Array.from({length:n},(_,i)=>{
    const model=lantern();
    model.parts[0].name="Lamp "+i;
    return {hash:assetId(model),model,poses:[{...pose,x:i*900}]};
  });
}
const world=(models:Asset[])=>normalize({...newRecipe(81,640),studio:{...studio(),models}});

/** A slab with 130 faces and 132 points, which the reader knows and the editor doesn't. */
const grid=()=>{
  const w=10,d=5,points:number[][]=[],faces:number[][]=[],n=(i:number,j:number,k:number)=>k*(w+1)*(d+1)+j*(w+1)+i;
  for(const y of [-500,500])for(let j=0;j<=d;j++)for(let i=0;i<=w;i++)points.push([i*100-500,y,j*200-500]);
  for(let j=0;j<d;j++)for(let i=0;i<w;i++)faces.push([n(i,j,1),n(i,j+1,1),n(i+1,j+1,1),n(i+1,j,1)],[n(i,j,0),n(i+1,j,0),n(i+1,j+1,0),n(i,j+1,0)]);
  for(let i=0;i<w;i++)faces.push([n(i,0,0),n(i,0,1),n(i+1,0,1),n(i+1,0,0)],[n(i,d,0),n(i+1,d,0),n(i+1,d,1),n(i,d,1)]);
  for(let j=0;j<d;j++)faces.push([n(0,j,0),n(0,j+1,0),n(0,j+1,1),n(0,j,1)],[n(w,j,0),n(w,j,1),n(w,j+1,1),n(w,j+1,0)]);
  return ["Mesh",points.length,...points.flat(),...faces.flat()] as never;
};
it("reads four meters, replays the mesh, keeps the editor and new placements at the previous limits",()=>{
  expect([dimensions.width[1],limit,finishes.length]).toEqual([600,64,5]);
  const model=lantern();
  model.parts=[{...model.parts[0],shape:"Box",finish:"Oak",width:4000,x:0,yaw:0,edits:[["Chamfer",3,4000,100,100]]}];
  const read=()=>readAssets([{hash:assetId(model),model,poses:[pose]}]);
  const scene=new Group(),batch=new PlacedModels(scene);
  batch.apply(read(),()=>0);
  expect(scene.children.length).toBeGreaterThan(0);
  batch.apply([],()=>0);
  expect(()=>decodeDraft(JSON.stringify(model))).toThrow();
  expect(()=>putModel(undefined,model,pose)).toThrow();
  // A part with more faces than one can edit is refused by their number.
  const dense=lantern();
  dense.parts=[{...dense.parts[0],shape:"Box",finish:"Brass",edits:[grid()]}];
  expect(()=>decodeDraft(JSON.stringify(dense))).toThrow("Use 1–96 faces and up to 128 vertices per part.");
  const old=assets(1);
  expect(()=>replaceModel({...studio(),models:old},old[0].hash,model)).toThrow();
  expect(buildingLayer("Steel")?.reflect).toBe(36);
  model.parts[0].width=4001;
  expect(read).toThrow();
  for(const m of stock){
    const hash=assetId(m);
    expect(readAssets([{model:m,hash,poses:[pose]}])[0].hash).toBe(hash);
  }
});

it("keeps old bytes, derives 35 for a ninth distinct version, rejects 33 and still limits new writes to eight without the shelf",()=>{
  const legacy=world(assets(8)), bytes=JSON.stringify(legacy);
  expect(legacy.format??0).toBeLessThan(35);
  expect(JSON.stringify(checked(JSON.parse(bytes)))).toBe(bytes);
  expect(assetId(lantern())).toBe("5c435589fd17e4cdc09dcfa2eafd432168133d13826c837983f0969faa61dece");
  expect(world(assets(9)).format).toBe(35);
  expect(()=>putModel(assets(8),lantern(),pose)).toThrow(/eight/);
  expect(()=>readAssets(assets(33))).toThrow("Use up to eight Studio versions per world.");
  const many=assets(32);
  many[31]=many[0];
  expect(()=>readAssets(many)).toThrow(/mismatch/);
});

it("round trips 32 real version slots through both regional scene representations",()=>{
  const models=stock.slice(0,32).map((model,i)=>{
    return {model,hash:assetId(model),poses:[{...pose,x:i*2000}]};
  });
  expect(models).toHaveLength(32);
  const r=world(models);
  const parent=new Group(),batch=new PlacedModels(parent);
  batch.apply(r.studio!.models!,()=>0);
  expect(parent.children.length).toBeGreaterThan(32);
  batch.apply([],()=>0);
  expect(parent.children).toHaveLength(0);
  const {scene,pages}=partition(r);
  const regions=new Map<Pin,Row[]>();
  for(const {cell,part,rows} of pages)
    regions.set({slot:"tile",hash:"",url:"",bytes:0,decoded:0,region:{cell,part,bounds:footprint(rows),count:0}},rows);
  const plain=readScene(structuredClone(scene),r.seed);
  expect(compose(plain,regions,true).studio!.models).toEqual(models);
  const detached=detachModels(scene);
  const refs=readScene(structuredClone(detached),r.seed,32);
  const definitions=new Map(detached.assets!.map((a,i)=>[a.hash,readDefinition(a,models[i].model)]));
  expect(compose(refs,regions,true,definitions).studio!.models).toEqual(models);
});

it("assembles a layered release with 32 pinned definitions entirely in memory",async()=>{
  const {assemble,branches,split,treeLeaves}=await import("../src/release-codec.js");
  const {releaseOf}=await import("../src/release.js");
  const {stateRoot}=await import("../src/voxel/recipe.js");
  const {thumbnail}=await import("../src/library.js");
  const recipe=world(stock.slice(0,32).map((model,i)=>({model,hash:assetId(model),poses:[{...pose,x:i*2000}]})));
  const doc={recipe,info:{world:"c".repeat(24),name:"Shelf",seed:recipe.seed,count:0,date:1,parent:null,
    root:await stateRoot(recipe),thumb:thumbnail([],recipe)}};
  const files=new Map<string,Uint8Array>();
  function pin({body,...p}:import("../src/release-codec.js").Pending):Pin{
    files.set(p.hash,body);
    return {...p,url:"https://files.example.org/"+p.hash};
  }
  const parts=(await split(doc,true)).map(pin);
  const index=releaseOf(doc,parts.concat((await branches(parts)).map(pin)));
  expect(index.parts.filter(p=>p.slot==="asset")).toHaveLength(32);
  const body=(p:Pin)=>files.get(p.hash)!;
  const root=index.parts.map(body);
  const leaves=await treeLeaves(index,root);
  const again=await assemble(index,root.concat(leaves.map(body)));
  expect(again.recipe.studio?.models).toEqual(recipe.studio?.models);
  expect(await stateRoot(again.recipe)).toBe(doc.info.root);
});
