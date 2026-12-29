import { drawingRecipe } from "../src/layers-drawing.js";
import { expect, it, vi } from "vitest";
import { layerPanel } from "../src/layer-panel.js";
import { captureLayers, reviewGround, type LayerView, type Place, type Target } from "../src/layers-ground.js";
import { layerTools } from "../src/layers-seeds.js";
import { startLayers } from "../src/layers-start.js";
import { checkGround } from "../src/layers-worker.js";
import { rootStride } from "../src/prepared-roots.js";
import { fieldReader } from "../src/voxel/field.js";
import { normalize, recipeText } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

vi.hoisted(()=>vi.stubGlobal("__forgeLayers",true));
const tools=layerTools("?layers=1")!;
function plot() {
  return normalize({seed:23,terrain:{heightMm:0},studio:{...studio(),sea:3800,
    blocks:[{type:"room",x:-10000,y:4200,z:5000,w:5000,d:5000,h:3500,thickness:150,finish:"gray"}],
    plants:[{kind:"oak",x:2000,z:4000},{kind:"pine",x:5000,z:5500}],
    marks:[
      {kind:"forest",points:[[13000,12000,4000]],radius:6500},
      {kind:"clear",points:[[13000,12000,4000]],radius:2000},
      {kind:"road",points:[[-18000,1000,4000],[24000,1000,4000]],radius:900,
        road:{surface:"dirt",line:"None",walk:0}},
      {kind:"river",after:1,points:[[24000,-9000,3900],[15000,-9000,3800]],radius:1100,depth:550},
    ],rules:[{when:"enter",area:1,channel:2,set:"on"}],
  },edits:[{id:1,op:"dig",pointsMm:[[-8000,3000,-13000]],radiusMm:1400}]});
}

it("places the New world choices once, then keeps the result through two changes and back",()=>{
  let number=57;
  const generator=layerTools("?layers=1",()=>number=(Math.imul(number,1664525)+1013904223)>>>0)!;
  const start=startLayers(generator,1111,64,"valley",65,60,{erosion:0,rivers:true,vegetation:true});
  expect(start.base.studio?.plants).toBeUndefined();
  expect(start.base.studio?.marks).toBeUndefined();
  const placed=start.place();
  expect(placed.studio?.plants?.length).toBeGreaterThan(0);
  expect(placed.studio!.plants!.length).toBeLessThanOrEqual(140);
  expect(placed.studio?.marks?.some(m=>m.kind==="river")).toBe(true);
  const n=number;
  expect(start.place()).toBe(placed);
  expect(number).toBe(n);
  const original=captureLayers(placed,tools);
  let current=original;
  for(const seed of [55555,34,1111]){
    current=reviewGround(current,{seed},new Map(),new Set()).view;
    expect(current.world.studio).toEqual(placed.studio);
    expect(current.roots!.designs).toEqual(original.roots!.designs);
    expect(current.roots!.rows.length).toBe(original.roots!.rows.length);
    for(let k=0;k<current.roots!.rows.length;k+=rootStride){
      const row=(r:LayerView)=>Array.from(r.roots!.rows.subarray(k,k+rootStride)).filter((_,i)=>i!==2 && i!==10);
      expect(row(current)).toEqual(row(original));
    }
  }
  expect(current.world).toEqual(original.world);
  expect(current.roots!.rows).toEqual(original.roots!.rows);
  expect(number).toBe(n);
});

it("holds the selection, ordered cuts, clearing and game, and changes only requested heights",()=>{
  const r=plot(), before=captureLayers(r,tools), bytes=recipeText(r);
  const ground={seed:4,heightMm:15000};
  const next=reviewGround(before,ground,new Map([["plant:0","stay"],["block:0","follow"]]),new Set());
  expect(next.concerns.some(c=>c.words.includes("under water"))).toBe(true);
  expect(next.concerns.some(c=>c.words.includes("steeply"))).toBe(true);
  const {world,roots}=next.view;
  expect(roots!.rows[2]).toBe(4);
  expect(roots!.rows[rootStride+2]).toBe(fieldReader(world).top(5000,5500)/1000);
  expect(world.studio!.blocks[0]!.y).not.toBe(4200);
  expect(world.studio!.marks).toEqual(r.studio!.marks);
  expect(world.studio!.rules).toEqual(r.studio!.rules);
  expect(world.edits).toEqual(before.world.edits);
  const held=reviewGround(before,ground,new Map([["block:0","follow"]]),new Set(["Plants","Buildings"]));
  expect(held.view.roots!.rows).toEqual(before.roots!.rows);
  expect(held.view.world.studio).toEqual(r.studio);
  expect(()=>reviewGround(before,ground,new Map(),new Set(["Ground"]))).toThrow(/Unlock/);
  expect(recipeText(r)).toBe(bytes);
});

it("shares eye, lock, Show me, leave, accept and one Undo across action callers",async()=>{
  const r=plot(), bytes=recipeText(r);
  let shown:LayerView|undefined, eye:ReadonlySet<string>=new Set();
  const points:Place[]=[], selection:Target[]=[{layer:"Plants",id:"plant:0"}];
  const panel=layerPanel("?layers=1",{
    source:()=>r,selected:()=>selection,point:p=>points.push(p),show:(v,h)=>{shown=v;eye=h;},
    refresh(){},say(s){throw Error(s);},review:async job=>checkGround(job),
  })!;
  const press=(id:string)=>panel.actions.find(a=>a.id==="fg-layers-"+id)!.act();
  expect(panel.actions.filter(a=>a.id.endsWith("-eye"))).toHaveLength(6);
  await press("layers");
  const water={visible:true}, streamed={visible:true}, wood={visible:true};
  panel.attach("Water",water);
  panel.attach("Plants",wood);
  await press("water-eye");
  const unload=panel.attach("Water",streamed);
  expect(eye.has("Water")).toBe(true);
  expect([water.visible,streamed.visible,wood.visible]).toEqual([false,false,true]);
  unload();
  await press("water-eye");
  expect([water.visible,streamed.visible,wood.visible]).toEqual([true,false,true]);
  await press("ground-lock");
  expect(panel.canEdit("Ground")).toBe(false);
  await panel.preview({seed:4});
  expect(shown).toBeUndefined();
  await press("ground-lock");
  await press("back");
  await panel.preview({seed:4,heightMm:15000});
  await press("issue-0");
  expect(points.length).toBe(1);
  expect(points[0]!.target?.layer).toBe("Buildings");
  await press("stay");
  expect(shown!.world.studio!.blocks[0]!.y).toBe(4200);
  await press("issue-0");
  await press("follow");
  expect(shown!.world.studio!.blocks[0]!.y).not.toBe(4200);
  await press("leave");
  expect(shown).toBeUndefined();
  await panel.preview({seed:4,heightMm:15000});
  await press("take");
  expect(shown!.world.seed).toBe(4);
  expect(shown!.world.studio!.marks).toEqual(r.studio!.marks);
  await panel.preview({seed:5,heightMm:8000});
  await press("take");
  await press("undo");
  expect(shown!.world.seed).toBe(4);
  expect(recipeText(r)).toBe(bytes);
});

it("ignores a late answer after a world change",async()=>{
  let r=plot();
  const show=vi.fn();
  const panel=layerPanel("?layers=1",{source:()=>r,selected:()=>[],point(){},show,refresh(){},say(){},
    review:async job=>{r=plot(); return checkGround(job);}})!;
  await panel.preview({seed:2});
  expect(show).not.toHaveBeenCalled();
});

it("keeps a soil lamp and the visible part of a regraded river in the drawing alone",()=>{
  const source=normalize({seed:23,terrain:{heightMm:0},studio:{...studio(),
    lights:[{x:6000,z:5000,y:5700,aboveSoil:1700,power:50,range:3000,color:0xffddaa}],
    marks:[{kind:"river",natural:true,after:0,radius:1100,depth:550,followBank:145,
      points:[[-9000,-7000,7100],[-6000,-6000,3950],[0,-5000,3900]]}],
  }});
  const original=captureLayers(source,tools);
  const drawn=drawingRecipe(original);
  expect(drawn.studio!.marks![0]!.points).toEqual(source.studio!.marks![0]!.points.slice(1));
  let view=original;
  for (const seed of [7,93]) {
    view=reviewGround(view,{seed,heightMm:12000},new Map(),new Set(["Buildings","Water"])).view;
    expect(view.world.studio).toEqual(source.studio);
    const next=drawingRecipe(view);
    expect(next.studio!.marks).toEqual(drawn.studio!.marks);
    expect(next.studio!.lights[0]).not.toHaveProperty("aboveSoil");
    expect(next.studio!.lights[0]!.y).toBe(5700);
  }
  const unlocked=reviewGround(view,{seed:23,heightMm:0},new Map(),new Set()).view;
  expect(unlocked).toEqual(original);
});

it("respects an empty New world choice without consuming a number",()=>{
  const number=vi.fn(()=>0);
  const start=startLayers(layerTools("?layers=1",number)!,10,64,"flat");
  expect(start.label).toBeUndefined();
  expect(start.place()).toBe(start.base);
  expect(number).not.toHaveBeenCalled();
});

it("moves connected rooms together and refuses an ambiguous or stale selection",()=>{
  const room={type:"room",x:-10000,y:4200,z:5000,w:5000,d:5000,h:3500,thickness:150,finish:"gray"};
  const source=normalize({seed:23,terrain:{heightMm:0},studio:{...studio(),
    blocks:[room,{...room,x:-5000}],joints:[[0,1]]}});
  const original=captureLayers(source,tools);
  const next=reviewGround(original,{seed:4},new Map([["block:1","follow"]]),new Set());
  const heights=next.view.world.studio!.blocks.map(b=>b.y);
  expect(heights[0]).not.toBe(4200);
  expect(heights[1]).toBe(heights[0]);
  expect(()=>reviewGround(original,{seed:4},new Map([["block:0","stay"],["block:1","follow"]]),new Set()))
    .toThrow(/joined/);
  expect(()=>reviewGround(original,{seed:4},new Map([["block:2","follow"]]),new Set()))
    .toThrow(/changed/);
  expect(original.world.studio).toEqual(source.studio);
});

it("accepts ten rapid requests, shows the last and keeps the first ground for Back",async()=>{
  const r=plot(), bytes=recipeText(r),shown:(number|undefined)[]=[],asked:number[]=[];
  let release!:()=>void;
  const wait=new Promise<void>(ok=>release=ok);
  const panel=layerPanel("?layers=1",{
    source:()=>r,selected:()=>[],point(){},show:v=>shown.push(v?.world.seed),refresh(){},say(s){throw Error(s);},
    review:async job=>{asked.push(job.ground.seed);await wait;return checkGround(job);},
  })!;
  const action=(id:string)=>panel.actions.find(a=>a.id==="fg-layers-"+id)!;
  const first=action("new").act();
  for(let i=0;i<10;i++){
    expect(action("another").hidden!()).toBe(false);
    void action("another").act();
  }
  expect(asked).toHaveLength(1);
  release();
  await first;
  expect(asked).toHaveLength(2);
  expect(shown).toEqual([asked[1]]);
  await action("leave").act();
  expect(shown.at(-1)).toBeUndefined();
  const cancelled=action("new").act();
  await action("leave").act();
  expect(action("new").hidden!()).toBe(false);
  await cancelled;
  expect(shown.at(-1)).toBeUndefined();
  expect(recipeText(r)).toBe(bytes);
});

it("shows the door first when the new hillside covers its sill and can carry it uphill",()=>{
  const door={kind:"door",id:"0123456789ab",level:"woodland",channel:1,yaw:0,x:0,z:0,
    y:4000,w:1500,h:2600,d:200};
  const source=normalize({seed:23,terrain:{heightMm:0},studio:{...studio(),zones:[door]}});
  const first=captureLayers(source,tools);
  const next={seed:2,heightMm:10000};
  const check=reviewGround(first,next,new Map(),new Set());
  expect(check.concerns[0]?.words).toBe("Ground blocks the door");
  const target=check.concerns[0]!.places[0]!.target!;
  expect(target).toEqual({id:"zone:0",layer:"Game"});
  const lifted=reviewGround(first,next,new Map([[target.id,"follow"]]),new Set());
  const moved=lifted.view.world.studio!.zones![0]!;
  expect(moved.y).toBeGreaterThan(door.y);
  expect({...moved,y:door.y}).toEqual(door);
  expect(lifted.concerns.map(c=>c.words)).not.toContain("Ground blocks the door");
  expect(source.studio!.zones![0]).toEqual(door);
});
