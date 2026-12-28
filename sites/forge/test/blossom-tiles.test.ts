import {afterEach,expect,it,vi} from "vitest";
import {finalizeEvent,prepareForWorld} from "@nswp/core";
import {BlossomTiles} from "../src/blossom-tiles.js";
import {publicNote,inspectPost} from "../src/cloud.js";
import {compose,partition,readScene} from "../src/spatial-pages.js";
import {checked,checkBudget,thumbnail,type Document} from "../src/library.js";
import {assemble,branches,readRelease,TILED,treeLeaves} from "../src/release-codec.js";
import {prepareParts,releaseOf} from "../src/release.js";
import {chunkField} from "../src/voxel/field.js";
import {newRecipe,stateRoot,type Stroke,type Recipe} from "../src/voxel/recipe.js";
import {defaults} from "../src/signs.js";
import {studio} from "../src/voxel/studio.js";
import {highlands,highlandGroves} from "../src/highlands.js";

function landscape(){
  const r=newRecipe(27,320);
  r.terrain.heightMm=0;
  // Interleaved owners and two paths crossing opposite boundaries.
  for(const [a,b] of [[-34000,2000],[129000,131000],[31500,37000],[-120000,-124000],[35000,24000],[160000,158000]]){
    r.edits.push({id:r.edits.length+1,op:a===35000?"dig":"add",radiusMm:1200,
      pointsMm:[[a,4000,0],[b,4000,0]]});
  }
  return r;
}
async function fixture(r:Recipe=landscape()){
  const recipe=checked(r);
  const doc:Document={recipe,info:{world:"3".repeat(24),name:"Tile trial",seed:recipe.seed,count:recipe.edits.length,
    date:10,parent:null,root:await stateRoot(recipe),thumb:thumbnail([],recipe)}};
  const parts=await prepareParts(doc,true);
  const bodies=parts.map(p=>p.body);
  const pins=parts.map(({body,...p})=>({...p,url:"https://files.example.org/"+p.hash}));
  const files=new Map(pins.map((p,i)=>[p.url,bodies[i]]));
  const get=vi.fn(async (url:string)=>files.has(url)?new Response(files.get(url)):new Response(null,{status:404}));
  vi.stubGlobal("fetch",get);
  for(const {body,...p} of await branches(pins)){
    const url="https://files.example.org/"+p.hash;
    pins.push({...p,url});
    files.set(url,body);
  }
  const index=releaseOf(doc,pins);
  const ordered=index.parts.map(p=>files.get(p.url)!);
  if(index.parts.some(p=>p.slot==="branch"))
    ordered.push(...(await treeLeaves(index,ordered)).map(p=>files.get(p.url)!));
  return {doc,index,files,bodies:ordered,get,pins};
}
afterEach(()=>vi.unstubAllGlobals());

it("browses a signed tile index offline, verifies spawn and hands the editor every original edit exactly once",async()=>{
  const {doc,pins,get}=await fixture();
  const event=finalizeEvent(prepareForWorld(await publicNote(doc,undefined,pins),"https://forge.bitblocks.network",123)!,
    crypto.getRandomValues(new Uint8Array(32)));
  const post=await inspectPost(event);
  expect(post.tiles!.format).toBe(TILED);
  expect(get).not.toHaveBeenCalled();
  const {stream,recipe}=await BlossomTiles.start(post.tiles!);
  expect(recipe.edits.map(s=>s.id)).toEqual([1,3,5]);
  expect(get.mock.calls.length).toBeLessThan(pins.length);
  for(const cx of [-5,-4,3,4]){
    const c={cx,cy:0,cz:0};
    expect(chunkField(recipe,c).values).toEqual(chunkField(doc.recipe,c).values);
  }
  expect(await stream.editable()).toEqual(doc.recipe);
  expect(get.mock.calls).toHaveLength(pins.length);
  expect(await post.read()).toEqual(doc);
});

it("holds the last collision surface through a missing or corrupt tile and evicts distant pages only at commit",async()=>{
  const {index,files,pins}=await fixture();
  const {stream}=await BlossomTiles.start(index);
  const focus={x:130,z:0};
  expect(stream.covered(130,0)).toBe(false);
  const key=pins.find(p=>p.region?.cell==="4,2")!.url;
  const original=files.get(key)!;
  for(const bad of [undefined,new Uint8Array(original.length),original.slice(1)]){
    if(bad)files.set(key,bad);else files.delete(key);
    await expect(stream.stage(focus)).rejects.toThrow(/verify/);
    await expect(stream.editable()).rejects.toThrow();
    expect(stream.covered(130,0)).toBe(false);
    expect(stream.covered(32,0)).toBe(true);
  }
  files.set(key,original);
  const stale=await stream.stage(focus);
  const next=await stream.stage(focus);
  expect(()=>stream.commit(stale!)).toThrow();
  expect(stream.covered(130,0)).toBe(false);
  stream.commit(next!);
  expect(stream.covered(130,0)).toBe(true);
  expect(stream.covered(36,0)).toBe(false);
  expect(await stream.stage(focus)).toBeUndefined();
});

it("cancels late reads and keeps the last complete residency",async()=>{
  const {index}=await fixture();
  const {stream}=await BlossomTiles.start(index);
  const before=stream.stats;
  vi.stubGlobal("fetch",(_url:string,{signal}:RequestInit)=>new Promise((_,fail)=>
    signal!.addEventListener("abort",()=>fail(Error("aborted")))));
  const pending=stream.stage({x:130,z:0});
  await stream.stage({x:0,z:0});
  await expect(pending).rejects.toThrow();
  expect(stream.stats).toEqual(before);
});

it("retains support dependencies and checks the whole release, including Bellwater",async()=>{
  const r=landscape();
  r.studio={...studio(),signs:[{...defaults,id:"111111111111",x:-123000}],marks:[{kind:"pond",points:[[-123000,0,0]],radius:2200}]};
  const {index}=await fixture(r);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.covered(-123,0)).toBe(true);
  expect(stream.stats.layers?.water).toBe(1);
  const editable=highlands();
  editable.studio!.plants=[...(editable.studio!.plants??[]),...highlandGroves().flat()];
  const bell=await fixture(editable);
  expect(await assemble(bell.index,bell.bodies)).toEqual(bell.doc);
  expect((await BlossomTiles.start(bell.index)).stream.stats.resident).toBeLessThan(bell.pins.length-1);
});

it("rejects false ownership, undersized extents, mixed roots, duplicate pins and invalid budgets",async()=>{
  const {index,bodies}=await fixture();
  for(const change of [(r:typeof index)=>r.parts[1].region!.bounds[0]++,
    (r:typeof index)=>r.parts[1].region!.cell="0,0",
    (r:typeof index)=>r.info.root="f".repeat(64)]){
    const bad=structuredClone(index);
    change(bad);
    await expect(assemble(bad,bodies)).rejects.toThrow();
  }
  for(const change of [(r:typeof index)=>r.parts[1].decoded=262145,
    (r:typeof index)=>r.parts[1].region!.part++,
    (r:typeof index)=>r.parts[2]=r.parts[1],
    (r:typeof index)=>r.parts[1].url="https://localhost/"+r.parts[1].hash]){
    const bad=structuredClone(index);
    change(bad);
    expect(()=>readRelease(bad)).toThrow();
  }
});

it("reuses unaffected files across a cross-border edit, undo and redo",async()=>{
  const {doc,pins}=await fixture();
  const r=structuredClone(doc.recipe);
  const edit={id:10,op:"dig" as const,radiusMm:1600,pointsMm:[[30900,4500,0],[33400,4500,0]] as [number,number,number][]};
  r.edits.push(edit);
  const changed=await fixture(r);
  expect(changed.pins.filter((p,i)=>pins[i].hash!==p.hash).map(p=>p.region?.cell)).toEqual(["2,2"]);
  r.edits.pop();
  expect((await fixture(r)).pins).toEqual(pins);
  r.edits.push(edit);
  expect((await fixture(r)).pins).toEqual(changed.pins);
});

it("loads all four neighbours of a corner as one gesture and keeps the edit through eviction",async()=>{
  const r=newRecipe(23,640);
  for(const x of [184000,202000])for(const z of [184000,202000])
    r.edits.push({id:r.edits.length+1,op:"add",radiusMm:2000,pointsMm:[[x,0,z]]});
  r.edits.push({id:5,op:"add",radiusMm:2000,pointsMm:[[-230000,0,-230000]]});
  const {doc,index}=await fixture(r);
  const {stream}=await BlossomTiles.start(index);
  const brush:Stroke={id:stream.nextId,op:"add",radiusMm:2000,pointsMm:[[191000,0,191000],[194000,0,194000]]};
  expect(stream.covers(brush)).toBe(false);
  const stage=await stream.stage({x:0,z:0},brush);
  expect(stage!.recipe.edits.map(s=>s.id)).toEqual([1,2,3,4]);
  stream.commit(stage!);
  expect(stream.covers(brush)).toBe(true);
  stream.overlay=[brush];
  const away=await stream.stage({x:-230,z:-230});
  stream.commit(away!);
  expect(stream.covers(brush)).toBe(false);
  expect(away!.recipe.edits.map(s=>s.id)).toEqual([5,6]);
  const back=await stream.stage({x:192,z:192});
  expect(back!.recipe.edits.map(s=>s.id)).toEqual([1,2,3,4,6]);
  stream.commit(back!);
  expect((await stream.editable()).edits).toEqual([...doc.recipe.edits,brush]);
  const bad=structuredClone(index);
  bad.parts[1].region!.bounds[0]--;
  await expect(BlossomTiles.start(bad).then(({stream})=>stream.editable())).rejects.toThrow();
});

it("verifies extended profile work across regional pages and reopens every bend",async()=>{
  const r=newRecipe(27,640);
  r.studio=studio();
  r.edits.push({id:1,op:"add",radiusMm:21750,profile:{curve:"round",core:10,height:1450,noise:0,scale:2000},
    pointsMm:Array.from({length:51},(_,i)=>[-200000+i*8000,4000,3000*(i%2)])},
    {id:2,op:"dig",radiusMm:1200,pointsMm:[[210000,4000,150000]]});
  const {doc,index,bodies}=await fixture(r);
  const {scene}=partition(doc.recipe);
  expect(scene.columnWork).toBe(true);
  expect(scene.work).toBe(checkBudget(doc.recipe));
  expect(()=>readScene({...scene,columnWork:false},27)).toThrow();
  expect(()=>readScene({...scene,work:undefined},27)).toThrow();
  expect(await assemble(index,bodies)).toEqual(doc);
  const {stream}=await BlossomTiles.start(index);
  expect(await stream.editable()).toEqual(doc.recipe);
  const legacy=checked({...r,edits:[{...r.edits[0],pointsMm:[[0,4000,0]]}]});
  const old=partition(legacy).scene;
  expect(old.columnWork).toBeUndefined();
  expect(old.work).toBe(checkBudget(legacy,"volume"));
  expect(compose(readScene(old,27),new Map(),true)).toEqual(legacy);
  expect(()=>compose(readScene({...old,work:old.work!+1},27),new Map(),true)).toThrow();
});

it("a published world with more sculpting than the old count allows is signed with the strips, and opens whole or in parts",async()=>{
  const r=newRecipe(27,640);
  r.studio=studio();
  for(let n=0;n<4;n++)r.edits.push({id:n+1,op:"dig",radiusMm:6000,pointsMm:Array.from({length:101},(_,i)=>[Math.round(-200000+n*120000+30000*Math.cos(i*.04)),4000,Math.round(30000*Math.sin(i*.04))])} as Stroke);
  expect(()=>checkBudget(r,"surface")).toThrow(/budget/);
  const {doc,index,bodies}=await fixture(r);
  const {scene}=partition(doc.recipe);
  expect([scene.stripWork,scene.surfaceWork,scene.columnWork]).toEqual([true,undefined,undefined]);
  expect(()=>readScene({...scene,surfaceWork:true},27)).toThrow();
  expect(()=>compose(readScene({...scene,work:scene.work!+1},27),new Map(),true)).toThrow();
  expect(await assemble(index,bodies)).toEqual(doc);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.sculptWork(r)).toBe(scene.work);
  expect(await stream.editable()).toEqual(doc.recipe);
});

it("signs the surface reservation only when needed, with exact verification on reassembly",async()=>{
  const r=newRecipe(27,640);
  r.studio=studio();
  const smooth:Stroke={id:1,op:"smooth",strength:2,radiusMm:320000,
    profile:{curve:"round",core:10,height:1450,noise:0,scale:2000},pointsMm:[[0,4000,0]]};
  r.edits.push(smooth,{id:2,op:"dig",radiusMm:1200,pointsMm:[[210000,4000,150000]]});
  expect(()=>checkBudget(r)).toThrow(/budget/);
  const {doc,index,bodies}=await fixture(r);
  const {scene}=partition(doc.recipe);
  expect(scene.surfaceWork).toBe(true);
  expect(scene.work).toBe(checkBudget(doc.recipe,"surface"));
  expect(()=>readScene({...scene,surfaceWork:false},27)).toThrow();
  expect(()=>readScene({...scene,work:undefined},27)).toThrow();
  expect(()=>readScene({...scene,columnWork:true},27)).toThrow();
  expect(()=>readScene({...scene,work:1},27)).toThrow();
  expect(await assemble(index,bodies)).toEqual(doc);
  const {stream}=await BlossomTiles.start(index);
  expect(stream.sculptWork(scene.base)).toBe(scene.work);
  stream.checkOverlay([{...smooth,id:3}]);
  expect(await stream.editable()).toEqual(doc.recipe);
});
