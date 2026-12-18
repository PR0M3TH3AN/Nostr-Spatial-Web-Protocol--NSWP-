import { it, expect } from "vitest";
import { PageReuse } from "../src/page-reuse.js";
import { prepareParts, releaseOf } from "../src/release.js";
import { assemble, split, branches, type Pending } from "../src/release-codec.js";
import { checked, thumbnail, type Document } from "../src/library.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";

async function landscape(delta=0,world="a".repeat(24)):Promise<Document>{
  const recipe=newRecipe(123,640);
  for(const x of [-210000,-65000,85000,197000])for(const z of [-290000,-130000,25000,155000]){
    const id=recipe.edits.length+1;
    recipe.edits.push({id,op:"add",radiusMm:250,pointsMm:[[x+(id===5?delta:0),0,z]]});
  }
  const valid=checked(recipe);
  return {recipe:valid,info:{world,name:"Page reuse",seed:valid.seed,count:valid.edits.length,
    date:1,parent:null,root:await stateRoot(valid),thumb:thumbnail([],valid)}};
}
const pin=({body,...p}:Pending)=>({...p,url:"https://files.example.org/"+p.hash});

it("recompresses only changed spatial content and directories while retaining exact release bytes",async()=>{
  const reuse=new PageReuse(), first=await landscape(), edited=await landscape(5);
  const original=await prepareParts(first,true,reuse);
  const oldIndices=await reuse.branches(original.map(pin));
  expect(original.length).toBeGreaterThan(10);
  expect(oldIndices.length).toBeGreaterThan(1);
  expect(reuse.reused).toBe(0);
  // Signers may take ownership of bytes. A later review must be independent.
  for(const file of original)file.body.fill(0);
  const files=await prepareParts(edited,true,reuse);
  expect(files).toEqual(await split(edited,true));
  expect(reuse.reused).toEqual(files.length-1);
  const indices=await reuse.branches(files.map(pin));
  expect(indices).toEqual(await branches(files.map(pin)));
  expect(reuse.reusedIndices).toBe(indices.length-1);
  const parts=files.concat(indices);
  const release=releaseOf(edited,parts.map(pin));
  // Assembly expects the directory order, which can differ from leaf order.
  const {treeLeaves}=await import("../src/release-codec.js");
  const bodies=release.parts.map(p=>parts.find(f=>f.hash===p.hash)!.body);
  const leaves=await treeLeaves(release,bodies);
  const all=bodies.concat(leaves.map(p=>parts.find(f=>f.hash===p.hash)!.body));
  expect(await assemble(release,all)).toEqual(edited);
  all.at(-1)![0]^=1;
  await expect(assemble(release,all)).rejects.toThrow();
  const repeated=await prepareParts(edited,true,reuse);
  expect(reuse.reused).toBe(repeated.length);
  const relisted=repeated.map(pin);
  const tile=relisted.find(p=>p.slot==="tile")!;
  tile.url=tile.url.replace("files.example.org","other.example.org");
  await reuse.branches(relisted);
  expect(reuse.reusedIndices).toBe(indices.length-1);
});

it("checks document roots even on cache hits, forgets data across accounts and never caches an interrupted review",async()=>{
  const reuse=new PageReuse(), doc=await landscape();
  const files=await prepareParts(doc,true,reuse);
  const invalid={...doc,info:{...doc.info,root:"f".repeat(64)}};
  await expect(prepareParts(invalid,true,reuse)).rejects.toThrow();
  await prepareParts(doc,true,reuse);
  expect(reuse.reused).toBe(files.length);
  await prepareParts(await landscape(0,"e".repeat(24)),true,reuse);
  expect(reuse.reused).toBe(0);
  const pending=prepareParts(doc,true,reuse);
  reuse.clear();
  await pending;
  await prepareParts(doc,true,reuse);
  expect(reuse.reused).toBe(0);
});
