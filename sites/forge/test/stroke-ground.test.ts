import { touchedGround } from "../src/voxel/touched.js";
import {readFileSync} from "node:fs";
import {expect,it,vi} from "vitest";
import {Group,Scene,Vector3,type Mesh} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {studio,type Studio} from "../src/voxel/studio.js";
import {paint} from "../src/leaf-pictures.js";
import {adjustedStudio,chunksTouched,fieldReader,keyOf,strokeBox} from "../src/voxel/field.js";
import {crowdedCave,overTunnel,besideRoom} from "../src/crowded.js";
import {normalize,type Stroke} from "../src/voxel/recipe.js";

// A page paints the pine's bark and needles once, for its one Blockout. These tests make many and never look at that
// picture, which took nine tenths of each: they share one.
let needles:ReturnType<typeof paint.needles>|undefined;
const paintNeedles=paint.needles;
paint.needles=()=>needles??=paintNeedles();

const build=(state:Studio,terrain:(x:number,z:number)=>number)=>{
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.halfExtent=160000;
  b.terrain=terrain;
  b.apply(state);
  b.refreshPlants(true);
  return b;
};
const snapshot=(b:Blockout)=>Array.from(b.planting.batches,([id,m])=>[
  id,m.count,m.instanceMatrix.array.slice(0,m.count*16),
]).filter(([,n])=>n).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));

/** The hand rests and .32 s go by: a tree the stroke took away has faded, one it brought is all there. Nobody looks from anywhere, which would choose other details. */
const settle=(b:Blockout)=>{
  const p=b.planting as unknown as {fadeClock:{value:number};pass():void;going:unknown[];coming:unknown[]};
  p.pass(); p.fadeClock.value+=.33; p.pass();
  expect([p.going.length,p.coming.length]).toEqual([0,0]);
  return b;
};

it("keeps untouched roots cached and lifts trunks with their colliders across signed chunk borders",()=>{
  let height=4000;
  const terrain=vi.fn((x:number)=>x<24000?height:3500);
  const state:Studio={...studio(),plants:[
    {kind:"pine",x:-8000,z:-1},{kind:"grass",x:0,z:0},{kind:"pine",x:96000,z:0},
  ]};
  const b=build(state,terrain);
  const apply=vi.spyOn(b.planting,"apply");
  terrain.mockClear();
  height=7100;
  b.refreshStroke(["-1,0,-1"],8000);
  expect(terrain.mock.calls.every(([x])=>x<24000)).toBe(true);
  expect(apply).not.toHaveBeenCalled();
  expect(snapshot(b)).toEqual(snapshot(build(state,terrain)));
  expect(b.planting.clear(-8,4,-.001,1.65)).toBe(true);
  expect(b.planting.clear(-8,7.1,-.001,1.65)).toBe(false);
  height=4000;
  b.refreshStroke(["-1,0,-1"],8000);
  expect(snapshot(b)).toEqual(snapshot(build(state,terrain)));
});

it("takes the heights somebody read beforehand, asks for none of them again, and reads what is missing itself",()=>{
  let height=4000,gap=false;
  const terrain=vi.fn((x:number,z:number)=>gap&&x===375&&z===0?NaN:x<24000?height:3500);
  const state:Studio={...studio(),plants:[{kind:"pine",x:0,z:0},{kind:"pine",x:-3000,z:3000},{kind:"pine",x:96000,z:0}],
    marks:[{kind:"forest",radius:5000,points:[[0,0,4000]]}]};
  const b=build(state,terrain), alone=build(state,terrain);
  for(const [y,hole,left] of [[7100,false,0],[6200,true,0],[6400,false,3]] as const){
    height=y; gap=hole;
    const places=b.plantPlaces(["0,0,0"],8000), read=new Map<number,number>();
    expect(places.length).toBeGreaterThan(10);
    expect(places.some((v,i)=>i%2===0&&v>=24000)).toBe(false);
    for(let i=left*2;i<places.length;i+=2)read.set(places[i]!*1048576+places[i+1]!,terrain(places[i]!,places[i+1]!));
    terrain.mockClear();
    b.refreshStroke(["0,0,0"],8000,read);
    expect(terrain.mock.calls.filter(([x,z])=>read.has(x*1048576+z))).toEqual([]);
    if(left)expect(terrain).toHaveBeenCalled();
    // Against one that reads all of it itself. A fresh one may draw a tree at another level of detail.
    alone.refreshStroke(["0,0,0"],8000);
    expect(snapshot(b)).toEqual(snapshot(alone));
  }
  b.forgetPlants();
  expect(b.plantPlaces(["0,0,0"],8000)).toEqual([]);
});

it("replays scatter on lost or restored root support and matches a fresh forest including its litter",()=>{
  let gap=false;
  const terrain=(x:number,z:number)=>gap&&x===375&&z===0?NaN:4000;
  const state:Studio={...studio(),plants:[{kind:"pine",x:0,z:0}],
    marks:[{kind:"forest",radius:5000,points:[[0,0,4000]]}]};
  const b=build(state,terrain);
  for(const unsupported of [true,false,true]){
    gap=unsupported;
    b.refreshStroke(["0,0,0"],8000);
    const full=build(state,terrain);
    expect(snapshot(settle(b))).toEqual(snapshot(full));
    expect(b.plan!.atlas.every((v,i)=>v===full.plan!.atlas[i])).toBe(true);
    expect(b.planting.clear(0,4,0,1.65)).toBe(gap);
  }
});

it("does not plant the whole of Lantern Tarn again for a small stroke, and leaves it as planting it all would",()=>{
  const saved=JSON.parse(readFileSync(new URL("../lantern-tarn.json",import.meta.url),"utf8")), tarn=normalize(saved.recipe??saved);
  const grown=(r:typeof tarn)=>{
    const b=new Blockout(new Scene(),new Group(),groundMaterial());
    b.halfExtent=320000;
    b.terrain=fieldReader(r).top;
    b.apply(adjustedStudio(r)!);
    b.refreshPlants(true);
    return b;
  };
  const b=grown(tarn), compile=vi.spyOn(b.plan!,"compile"), last=tarn.edits.at(-1)!.id;
  expect(snapshot(b).length).toBeGreaterThan(0);
  let r=tarn;
  for(const [i,[x,z]] of [[-60000,-60000],[90000,-30000]].entries()){
    const s:Stroke={id:last+1+i,op:"add",radiusMm:1500,pointsMm:[[x,4000,z],[x+1200,4000,z]],
      profile:{curve:"round",core:10,height:400,noise:0,scale:2000,pitchMm:500}};
    const keys=chunksTouched(r,s).map(keyOf), touched=touchedGround(r,{...r,edits:[...r.edits,s]})!;
    r={...r,edits:[...r.edits,s]};
    b.terrain=fieldReader(r).top;
    // As the Forge does it: only what lies under the stroke is read again.
    const all=b.plantPlaces(keys,8000).length;
    expect(b.plantPlaces(keys,8000,touched).length).toBeLessThan(all/4);
    b.refreshStroke(keys,8000,undefined,touched);
  }
  expect(snapshot(b)).toEqual(snapshot(grown(r)));
  expect(compile).not.toHaveBeenCalled();
  // Plants the whole map twice to compare: seconds of plain work, more on a busy machine.
},30000);

it("every plant's height is right after strokes at its foot, over a tunnel, beside a floor, taken back, and by somebody else",()=>{
  const world=crowdedCave(), b=new Blockout(new Scene(),new Group(),groundMaterial()), first=world.edits.at(-1)!.id+1;
  const grown=(q:typeof world)=>{const c=new Blockout(new Scene(),new Group(),groundMaterial());c.halfExtent=320000;c.terrain=fieldReader(q).top;c.apply(adjustedStudio(q)!);c.refreshPlants(true);return c;};
  b.halfExtent=320000; b.terrain=fieldReader(world).top; b.apply(adjustedStudio(world)!); b.refreshPlants(true);
  const heights=(b as unknown as {plantHeights:Map<number,number>}).plantHeights;
  const places=()=>[...heights].map(([key,y])=>{const x=Math.round(key/1048576);return [x,key-x*1048576,y] as const;});
  const near=([x,,z]:readonly number[])=>places().reduce((a,c)=>Math.hypot(c[0]-x!*1000,c[1]-z!*1000)<Math.hypot(a[0]-x!*1000,a[1]-z!*1000)?c:a);
  const profile={curve:"round" as const,core:30,height:900,noise:0,scale:2000};
  const raise=(id:number,x:number,z:number,y:number):Stroke=>({id,op:"add",radiusMm:4000,pointsMm:[[x,Math.round(y),z]],profile});
  let r=world, moved=0;
  const go=(what:string,edits:Stroke[])=>{
    const next={...r,edits}, changed=[...edits.filter(s=>!r.edits.includes(s)),...r.edits.filter(s=>!edits.includes(s))], touched=touchedGround(r,next)!;
    const keys=[...new Set(changed.flatMap(s=>chunksTouched(next,s).map(keyOf)))], was=new Map(heights);
    r=next; b.terrain=fieldReader(r).top;
    b.refreshStroke(keys,8000,undefined,touched);
    for(const [x,z,y] of places())if(!Object.is(y,b.terrain(x,z)??0))throw Error(`${what}: ${x}, ${z} stands at ${y}, the ground is at ${b.terrain(x,z)}`);
    for(const [key,y] of heights)if(was.get(key)!==y)moved++;
    return touched;
  };
  const [x,z,y]=near(overTunnel), edge=raise(first,x,z,y), off=x-strokeBox(edge)[0];
  // The box of the stroke ends exactly at a plant, then a millimetre before it.
  const at={...edge,pointsMm:[[x+off,Math.round(y),z]]} as Stroke, past={...edge,id:first+1,pointsMm:[[x+off+1,Math.round(y),z]]} as Stroke;
  expect(go("at the edge",[...r.edits,at])(x,z)).toBe(true);
  expect(go("just past it",[...r.edits,past])(x,z)).toBe(false);
  go("on it",[...r.edits,raise(first+2,x,z,y)]);
  // Through the roof of the tunnel, from above: the plants fall to its floor.
  go("into the tunnel",[...r.edits,{id:first+3,op:"dig",radiusMm:3500,pointsMm:[[x,Math.round(y),z],[x,Math.round(y)-6000,z]]}]);
  const [fx,fz,fy]=near(besideRoom);
  go("beside the floor",[...r.edits,raise(first+4,fx,fz,fy)]);
  const all=r.edits;
  go("Undo",all.slice(0,-1)); go("Undo twice",all.slice(0,-2)); go("Redo",all.slice(0,-1)); go("Redo twice",all);
  // Somebody else's, or an agent's, comes in below the newest one.
  go("somebody else's",[...all.slice(0,-1),raise(first+5,x+2500,z,y),all.at(-1)!]);
  expect(moved).toBeGreaterThan(20);
  expect(snapshot(b)).toEqual(snapshot(grown(r)));
  // An agent's change lands and moves the ground, and an Undo takes it back to the very strokes the plants knew before:
  // as many strokes, none that differs, and yet all they stand on has to be read again.
  b.planted=r;
  const landed={...r,edits:[...r.edits,raise(first+6,x,z,y)]}, keys=chunksTouched(landed,landed.edits.at(-1)!).map(keyOf), before=new Map(heights);
  b.terrain=fieldReader(landed).top; b.refreshPlants(true,false,keys);
  const lifted=[...heights].filter(([key,y])=>before.has(key)&&before.get(key)!==y).map(([key])=>key);
  expect(lifted.length).toBeGreaterThan(5);
  b.terrain=fieldReader(r).top; b.refreshStroke(keys,8000,undefined,b.touchedBy(r));
  expect(lifted.map(key=>heights.get(key))).toEqual(lifted.map(key=>before.get(key)));
  expect(snapshot(b)).toEqual(snapshot(grown(r)));
  // Known again, a stroke reads only what it reaches.
  b.planted=r;
  expect(b.plantPlaces(keys,8000,b.touchedBy(landed)).length).toBeLessThan(b.plantPlaces(keys,8000).length);
},60000);

it("matches point sampling when searching a column through overlapping surface and volume edits",()=>{
  const edits:Stroke[]=[
    {id:1,op:"add",radiusMm:3000,pointsMm:[[-1500,4000,0],[1500,4100,0]],
      profile:{curve:"round",height:1300,core:20,noise:35,scale:2000}},
    {id:2,op:"dig",radiusMm:1250,pointsMm:[[0,4750,0]]},
    {id:3,op:"dig",radiusMm:1500,pointsMm:[[1200,4300,0]],
      profile:{curve:"round",height:400,core:0,noise:0,scale:2000}},
  ];
  const r=normalize({seed:7,terrain:{heightMm:0},edits});
  const read=fieldReader(r);
  // The overlay starts at the world ceiling. Replay the same stepping
  // and bisection with the unaccelerated density sampler as the oracle.
  const overlay=fieldReader({...r,edits:edits.slice(1)},fieldReader({...r,edits:edits.slice(0,1)}));
  for(let x=-4500;x<=4500;x+=173){
    let y=r.boundsMm[4];
    while(y>r.boundsMm[1] && read(x,y,0)>0)y-=125;
    while(y<r.boundsMm[4] && read(x,y+1,0)<=0)y++;
    expect(overlay.top(x,0)).toBe(y);
  }
});

it("refreshes a recut across four pages without losing paint or retaining flooded trees",()=>{
  const state=(level:number):Studio=>({...studio(),plants:[{kind:"pine",x:0,z:0}],
    marks:[{kind:"forest",radius:6000,points:[[0,0,4000]]},
      {kind:"rock",radius:1500,points:[[-3000,0,4000],[3000,0,4000]]},
      {kind:"river",radius:1400,points:[[-5000,-5000,level+250],[5000,5000,level]]}]});
  const terrain=()=>4000;
  const b=build(state(3000),terrain);
  const compile=vi.spyOn(b.plan!,"compile");
  for(const level of [3200,4600,3000]){
    b.resolvedLand(state(level),true);
    b.refreshStroke(["0,0,0"],8000);
    const full=build(state(level),terrain);
    expect(snapshot(settle(b))).toEqual(snapshot(full));
    expect(b.planting.clear(0,4,0,1.65)).toBe(level>4000);
    const expected=full.plan!.rgba;
    expect(b.plan!.rgba.every((v,i)=>v===expected[i])).toBe(true);
    expect(b.plan!.level(0,0)).toBe(full.plan!.level(0,0));
  }
  expect(compile).not.toHaveBeenCalled();
});

it("lets the water come a picture after the plants, and ends with the same ground, plants and water",()=>{
  const state=(level:number):Studio=>({...studio(),plants:[{kind:"pine",x:0,z:0}],
    marks:[{kind:"forest",radius:6000,points:[[0,0,4000]]},{kind:"rock",radius:1500,points:[[-3000,0,4000],[3000,0,4000]]},
      {kind:"river",radius:1400,points:[[-5000,-5000,level+250],[5000,5000,level]]}]});
  let height=4000;
  const terrain=()=>height, one=build(state(3000),terrain), two=build(state(3000),terrain);
  const water=(b:Blockout)=>b.water.group.children.flatMap(c=>"geometry" in c&&!("isInstancedMesh" in c)?[Array.from((c as unknown as Mesh).geometry.getAttribute("position")?.array??[])]:[]);
  expect(water(one).flat().length).toBeGreaterThan(100);
  // Without a change to the water nothing is left for later.
  height=4100;
  one.refreshStroke(["0,0,0"],8000);
  expect(two.refreshStroke(["0,0,0"],8000,undefined,undefined,true)).toBeUndefined();
  expect(snapshot(two)).toEqual(snapshot(one));
  let left=0;
  for(const level of [3200,4600,3000,3100]){
    for(const b of [one,two])b.resolvedLand(state(level),true);
    const was=water(two),rebuild=vi.spyOn(two.water,"rebuild");
    one.refreshStroke(["0,0,0"],8000);
    const rest=two.refreshStroke(["0,0,0"],8000,undefined,undefined,true);
    if(rest){
      left++;
      expect(rebuild).not.toHaveBeenCalled();
      expect(water(two)).toEqual(was);
      expect(snapshot(two)).toEqual(snapshot(one));
      two.viewer(new Vector3(1,2,3),true,false);
      rest();
      expect(rebuild).toHaveBeenCalledOnce();
    }
    rebuild.mockRestore();
    expect(water(two)).toEqual(water(one));
    expect(snapshot(two)).toEqual(snapshot(one));
    expect(two.plan!.rgba).toEqual(one.plan!.rgba);
  }
  expect(left).toBeGreaterThan(0);
  // Two maps with their water, five times over: seconds of plain work, more on a busy machine.
},30000);

it("skips only empty air on broad, stacked brush passes and preserves the half-cell scan",()=>{
  const profile={curve:"round" as const,height:350,core:20,noise:65,scale:2000};
  const r=normalize({seed:17,boundsMm:[-320000,-8000,-320000,320000,24000,320000],edits:[
    {id:1,op:"add",radiusMm:24000,pointsMm:[[-3500,4100,0],[14000,6900,1200]],profile},
    {id:2,op:"add",radiusMm:24000,pointsMm:[[-1800,7100,100]],profile:{...profile,height:2000}},
    {id:3,op:"dig",radiusMm:12000,pointsMm:[[2400,4000,100]],profile},
    {id:4,op:"smooth",radiusMm:7000,strength:2,pointsMm:[[3500,6100,300]],profile},
    {id:5,op:"add",radiusMm:6000,pointsMm:[[1000,3100,0]],profile:{...profile,curve:"level"}},
  ]});
  const read=fieldReader(r);
  for(let x=-24000;x<24000;x+=311){
    let hi=24000;
    while(hi>-8000 && read(x,hi,0)>0)hi-=125;
    while(hi<24000 && read(x,hi+1,0)<=0)hi++;
    expect(read.top(x,0)).toBe(hi);
  }
});

it("reuses a Tree Gen wood beside a sculpt and lifts only the reached roots on undo",async()=>{
  const state:Studio={...studio(),plants:[{kind:"treeA",x:-8000,z:-1},{kind:"treeA",x:96000,z:0}],
    marks:[{kind:"forest",radius:5000,points:[[95000,4000,4000]],sow:{v:1,seed:907,plants:[["treeA",100],["plantA",100]]}}]};
  let h=4000;
  const ground=vi.fn((x:number)=>x<24000?h:4000);
  // In Node no worker runs. Supply the finished designs so this compares
  // real transforms, even though unready plants no longer draw proxies.
  const {buildPlant}=await import("../src/tree-worker.js");
  const tree=buildPlant({key:"treeA",kind:"treeA",compact:true});
  const cover=buildPlant({key:"plantA",kind:"plantA",compact:true});
  function planted(){
    const b=build(state,ground);
    b.planting.generated.add("treeA",tree);
    b.planting.generated.add("plantA",cover);
    b.planting.viewer(0,0,false);
    return b;
  }
  const b=planted();
  const before=snapshot(b);
  expect(before.length).toBeGreaterThan(0);
  for(h of [6700,4000]){
    ground.mockClear();
    b.refreshStroke(["-1,0,-1"],8000);
    expect(ground.mock.calls.every(([x])=>x<24000)).toBe(true);
    expect(snapshot(b)).toEqual(snapshot(planted()));
    if(h===6700)expect(snapshot(b)).not.toEqual(before);
    expect(b.planting.clear(-8,h/1000,-.001,1.65)).toBe(false);
  }
  expect(snapshot(b)).toEqual(before);
// It builds two whole Tree Gen designs, which takes a busy computer over 5 s. What stands where is checked, not how fast.
},20_000);
