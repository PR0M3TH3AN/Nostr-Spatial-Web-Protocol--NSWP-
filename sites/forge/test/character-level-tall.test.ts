// A character on a high hill or down in a valley: the level is published in pieces, and the hill comes in others than they do.
import {expect,it} from "vitest";
import {releaseOf} from "../src/release.js";
import type {Document} from "../src/library.js";
import {packDistrict,unpackDistrict} from "../src/atlas-document.js";
import {assemble,branches,split,treeLeaves,type Pending,type Pin} from "../src/release-codec.js";
import {partition,readScene} from "../src/spatial-pages.js";
import {normalize,stateRoot,type Recipe} from "../src/voxel/recipe.js";
import {sha256Hex} from "../src/voxel/canonical.js";
import {fieldReader} from "../src/voxel/field.js";
import {studio} from "../src/voxel/studio.js";
import {asBackdrop} from "../src/scenery.js";

const hill=(half:number,op:"add"|"dig",district?:[number,number])=>{
  const base=(cast?:object[])=>normalize({seed:4,...(district?{district}:{}),boundsMm:[-half,-128000,-half,half,384000,half],
    terrain:{baseMm:0,heightMm:0},studio:{...studio(),...(cast?{cast}:{})},
    edits:Array.from({length:14},(_,i)=>({id:i+1,op,radiusMm:7000,pointsMm:[[40000,0,40000]],
      profile:{curve:"round",core:20,height:4000,noise:0,scale:8000,pitchMm:1000}}))} as unknown as Recipe);
  const y=Math.round(fieldReader(base()).top(40000,40000));
  return {y,recipe:base([{id:1,who:"dog",x:40000,y,z:40000,size:100,turn:0,mode:"stay",ring:3000}])};
};
const documentOf=async(recipe:Recipe)=>({info:{world:"a".repeat(24),name:"Hill",root:await stateRoot(recipe),date:1,seed:recipe.seed,
  count:recipe.edits.length,parent:null,thumb:"b".repeat(192)},recipe}) as unknown as Document;

it.each([[160000,"add"],[320000,"add"],[160000,"dig"],[320000,"dig"]] as const)("opens from its published pieces: %i, %s",async(half,op)=>{
  const {y,recipe}=hill(half,op);
  if(op==="add")expect(y).toBeGreaterThan(24000);else expect(y).toBeLessThan(-8000);
  // What comes first has them in it, however much of the hill does.
  const {scene}=partition(recipe);
  expect(readScene(JSON.parse(JSON.stringify(scene)),recipe.seed).base.studio!.cast).toEqual(recipe.studio!.cast);
  const doc=await documentOf(recipe),bodies=new Map<string,Uint8Array>();
  const pin=({body,...p}:Pending)=>{bodies.set(p.hash,body);return {...p,url:"https://files.example.org/"+p.hash} as Pin;};
  const pages=(await split(doc,true)).map(pin),release=releaseOf(doc,[...pages,...half>160000?(await branches(pages)).map(pin):[]]);
  const got=release.parts.map(p=>bodies.get(p.hash)!),leaves=half>160000?(await treeLeaves(release,got)).map(p=>bodies.get(p.hash)!):[];
  expect((await assemble(release,[...got,...leaves])).recipe).toEqual(recipe);
});
it("a district with somebody on its hill is saved and opens again",async()=>{
  const {y,recipe}=hill(320000,"add",[3,-2]),files=new Map<string,Uint8Array>();
  expect(y).toBe(56000);
  const store={read:async(hash:string)=>files.get(hash),put:async(body:Uint8Array)=>{const hash=await sha256Hex(body);files.set(hash,body);return hash;}} as any;
  const doc=await documentOf(recipe);
  expect((await unpackDistrict(store,await packDistrict(store,doc))).recipe).toEqual(recipe);
});
it("a small map keeps its own heights",()=>{
  const at=(y:number)=>()=>normalize({seed:4,studio:{...studio(),cast:[{id:1,who:"dog",x:0,y,z:9000,size:100,turn:0,mode:"stay",ring:3000}]}} as unknown as Recipe);
  expect(at(24001)).toThrow("inside the world");
  expect(at(-8001)).toThrow("inside the world");
  at(24000)();
});
it("a level shown as the sky has nobody in it, and needs no newer Forge for them",()=>{
  const world=(cast?:object[])=>normalize({seed:26,studio:{...studio(),...(cast?{cast}:{})}} as unknown as Recipe);
  const sky=asBackdrop(world([{id:1,who:"dog",x:12000,y:0,z:9000,size:100,turn:0,mode:"stay",ring:3000}]));
  expect(sky.source).toEqual(asBackdrop(world()).source);
  expect(normalize({seed:1,studio:{...studio(),backdrop:sky}} as unknown as Recipe).format??0).toBeLessThan(50);
});
