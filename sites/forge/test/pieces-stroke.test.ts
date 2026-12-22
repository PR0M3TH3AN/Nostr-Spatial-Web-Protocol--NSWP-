// A stroke on a world that loads in pieces leaves exactly the plants and ground mask that planting it all afresh would,
// whatever pieces came, failed or were given up on around it.
import {readFileSync} from "node:fs";
import {afterEach,expect,it,vi} from "vitest";
import {Group,Scene} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {Forge} from "../src/forge.js";
import {BlossomTiles} from "../src/blossom-tiles.js";
import {checked,thumbnail} from "../src/library.js";
import {prepareCover} from "../src/region-cover.js";
import {releaseOf} from "../src/release.js";
import {branches,split} from "../src/release-codec.js";
import {stressWorld640} from "../src/stress640.js";
import {changedChannels} from "../src/voxel/basins.js";
import {adjustedStudio,chunksTouched,fieldReader,keyOf} from "../src/voxel/field.js";
import {normalize,stateRoot,type Recipe,type Stroke} from "../src/voxel/recipe.js";

afterEach(()=>vi.unstubAllGlobals());

type Grown={key:string;trunk:number;top:number;matrix:{elements:number[]};tint:{r:number;g:number;b:number}};
const planted=(r:Recipe)=>{
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.halfExtent=r.boundsMm[3];
  b.maxHeightM=r.boundsMm[4]/1000;
  b.terrain=fieldReader(r).top;
  b.apply(adjustedStudio(r)!);
  b.refreshPlants(true);
  return b;
};
// Every plant, not the batches: which oaks show fine leaves also depends on what was on screen before.
const plants=(b:Blockout)=>(b.planting as unknown as {instances:Grown[]}).instances.map(p=>
  [p.key,p.trunk,p.top,...p.matrix.elements,p.tint.r,p.tint.g,p.tint.b].join());
const expectFresh=(b:Blockout,r:Recipe)=>{
  const fresh=planted(r),mask=fresh.plan!.atlas;
  expect(plants(b)).toEqual(plants(fresh));
  expect(b.plan!.atlas.length).toBe(mask.length);
  expect(b.plan!.atlas.every((v,i)=>v===mask[i])).toBe(true);
  // And nothing is drawn where no plant stands.
  const roots=new Set((b.planting as unknown as {instances:Grown[]}).instances.map(({matrix:{elements:m}})=>
    [m[12],m[13],m[14]].map(Math.fround).join()));
  let drawn=0;
  for(const mesh of b.planting.batches.values())for(let i=0;i<mesh.count;i++,drawn++)
    if(!roots.has(mesh.instanceMatrix.array.slice(16*i+12,16*i+15).join()))throw Error("A plant is drawn off its root.");
  expect(drawn).toBeGreaterThan(0);
};

/** The world cut into the files a visitor loads, and the page's own step that puts a piece in place. */
async function visit(whole:Recipe,at:{x:number;z:number}){
  const info={name:"Pieces",count:whole.edits.length,world:"b".repeat(24),parent:null,seed:whole.seed,date:0,
    thumb:thumbnail([],whole),root:await stateRoot(whole)};
  const packed=await split({info,recipe:whole},true);
  const pin=<T extends {body:unknown;hash:string}>({body:_,...p}:T)=>({...p,url:"https://files.example.org/"+p.hash});
  const parts=packed.map(pin),folders=await branches(parts);
  const files=new Map([...packed,...folders].map(p=>["/bellwater640/"+p.hash,p.body]));
  const net={down:false};
  vi.stubGlobal("fetch",vi.fn(async(path:string)=>net.down||!files.has(path)
    ?new Response(null,{status:503}):new Response(files.get(path) as BodyInit)));
  const index=releaseOf({info,recipe:whole},parts.concat(folders.map(pin)));
  const {stream,recipe}=await BlossomTiles.start(index,true,undefined,at);
  stream.editing=true;
  const b=planted(recipe),objects={apply:vi.fn()};
  const f=Object.assign(Object.create(Forge.prototype),{blockout:b,stream,objects,fx:{apply(){}},stickers:{apply(){}},
    displayed:{recipe,history:recipe.edits,revision:0}}) as unknown as {recipe():Recipe;displayed:{recipe:Recipe;history:Stroke[]};
      installRegion(r:Recipe,ground:number[][],cover?:ReturnType<typeof prepareCover>):void};
  b.terrain=(x,z)=>reader.top(x,z);
  let reader=fieldReader(recipe),read=recipe;
  const sync=()=>{if(read!==f.recipe())reader=fieldReader(read=f.recipe());};
  const arrive=async(x:number,z:number)=>{
    const stage=await stream.stage({x,z});
    if(!stage)return 0;
    stream.commit(stage);
    reader=fieldReader(read=stage.recipe);
    f.installRegion(stage.recipe,stage.ground,prepareCover(stage.recipe));
    return stage.changed.length;
  };
  const compile=()=>vi.spyOn(b.plan!,"compile");
  /** Whether it planted everything again. */
  const stroke=(x:number,z:number,radius=1500)=>{
    const from=f.recipe(),y=reader.top(x*1000,z*1000)!;
    const s:Stroke={id:stream.nextId+stream.overlay.length,op:"add",radiusMm:radius,
      pointsMm:[[x*1000,y,z*1000],[x*1000+1200,y,z*1000]],
      profile:{curve:"round",core:10,height:400,noise:0,scale:2000,...(radius>=16000?{pitchMm:1000}:{})}};
    expect(stream.covers(s)).toBe(true);
    stream.overlay=[...stream.overlay,s];
    return commit(checked({...from,edits:[...from.edits,s]}),[s]);
  };
  const commit=(r:Recipe,strokes:Stroke[])=>{
    const from=f.recipe();
    f.displayed={...f.displayed,recipe:r,history:r.edits};
    sync();
    const wet=changedChannels({...from,studio:adjustedStudio(from)},{...r,studio:adjustedStudio(r)}).length>0;
    b.resolvedLand(adjustedStudio(r)!,wet);
    const all=compile();
    b.refreshStroke([...new Set(strokes.flatMap(s=>chunksTouched(r,s).map(keyOf)))],8000);
    const calls=all.mock.calls.length;
    all.mockRestore();
    return calls>0;
  };
  const undo=()=>{
    const from=f.recipe(),s=from.edits.at(-1)!;
    stream.overlay=stream.overlay.slice(0,-1);
    return commit({...from,edits:from.edits.slice(0,-1)},[s]);
  };
  return {stream,b,f,net,objects,arrive,stroke,undo};
}
const bellwater=()=>checked(stressWorld640());
const tarn=()=>{
  const saved=JSON.parse(readFileSync(new URL("../lantern-tarn.json",import.meta.url),"utf8"));
  return checked(normalize(saved.recipe??saved));
};

it("plants only what a stroke moved once the pieces are in, on Bellwater and on Lantern Tarn's streams",async()=>{
  for(const [whole,x,z,radii] of [[bellwater(),128,4,[1500,6000,24000]],[tarn(),90,-26,[1500,6000,24000]]] as const){
    const {stroke,undo,b,f}=await visit(whole,{x,z});
    for(const [i,radius] of radii.entries())expect(stroke(x-6+i*3,z,radius)).toBe(false);
    expectFresh(b,f.recipe());
    expect(undo()).toBe(false);
    expectFresh(b,f.recipe());
  }
},120000);

it("plants afresh for the first stroke after a piece arrives, and leaves nothing of a piece that went",async()=>{
  const {stream,stroke,arrive,undo,b,f}=await visit(bellwater(),{x:0,z:0});
  expect(stroke(-4,4)).toBe(false);
  const near=new Set(stream.activePages.keys());
  // Walk until the first pieces are gone, with a stroke at each stop.
  for(const x of [128,260]){
    expect(await arrive(x,0)).toBeGreaterThan(0);
    expectFresh(b,f.recipe());
    expect(stroke(x-4,4)).toBe(true);
    expectFresh(b,f.recipe());
    expect(stroke(x+2,4,6000)).toBe(false);
    expectFresh(b,f.recipe());
  }
  expect([...near].some(p=>!stream.activePages.has(p))).toBe(true);
  // Pieces that change neither ground nor plants leave it all known.
  expect(await arrive(192,0)).toBeGreaterThan(0);
  expect(stroke(190,4)).toBe(false);
  expectFresh(b,f.recipe());
  // Undo right after pieces with plants came.
  expect(await arrive(128,0)).toBeGreaterThan(0);
  expect(undo()).toBe(true);
  expectFresh(b,f.recipe());
},120000);

it("takes a piece that arrives while the trigger is held",async()=>{
  const {stroke,arrive,b,f}=await visit(bellwater(),{x:0,z:0});
  expect(stroke(-4,4)).toBe(false);
  for(const x of [128,260]){
    // The stroke shows on the plants around the hand before it is let go.
    const i=Math.floor(x/8),near=new Set<number>();
    for(let dx=-3;dx<=3;dx++)for(let dz=-3;dz<=3;dz++)near.add((i+dx)*128+dz);
    b.planting.preview(near,(px,pz)=>b.terrain!(px,pz)+700,320000);
    expect(await arrive(x,0)).toBeGreaterThan(0);
    b.planting.preview(near,(px,pz)=>b.terrain!(px,pz)+900,320000);
    b.planting.restore();
    expect(stroke(x-4,4)).toBe(true);
    expectFresh(b,f.recipe());
    expect(stroke(x-1,4)).toBe(false);
    expectFresh(b,f.recipe());
  }
},120000);

it("keeps to the pieces it has when one fails or is given up, and plants afresh when one stops half in place",async()=>{
  const {stream,stroke,arrive,net,objects,b,f}=await visit(bellwater(),{x:0,z:0});
  expect(stroke(-4,4)).toBe(false);
  const held=new Set(stream.activePages.keys());
  net.down=true;
  await expect(arrive(260,0)).rejects.toThrow();
  net.down=false;
  expect(new Set(stream.activePages.keys())).toEqual(held);
  expect(stroke(-1,4)).toBe(false);
  expectFresh(b,f.recipe());

  // Prepared over some frames, then given up because a stroke landed first.
  const late=(await stream.stage({x:128,z:0}))!;
  const work=b.stagePlants(prepareCover(late.recipe),late.recipe.studio!);
  for(let i=0;i<6;i++)expect(work.next().done).toBe(false);
  expect(stroke(2,4)).toBe(false);
  expectFresh(b,f.recipe());

  // The plants are in, and then something after them breaks.
  objects.apply.mockImplementationOnce(()=>{throw Error("No room for the models.");});
  await expect(arrive(128,0)).rejects.toThrow("No room");
  expect(stroke(124,4)).toBe(true);
  expectFresh(b,f.recipe());
  expect(stroke(130,4)).toBe(false);
  expectFresh(b,f.recipe());

  // It breaks before any plant is in.
  const apply=vi.spyOn(b,"apply").mockImplementationOnce(()=>{throw Error("No room for the walls.");});
  await expect(arrive(260,0)).rejects.toThrow("walls");
  apply.mockRestore();
  expect((b as unknown as {completeProbes:boolean}).completeProbes).toBe(false);
},120000);
