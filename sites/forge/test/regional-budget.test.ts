import { expect, it } from "vitest";
import { Group, PointLight, Scene, Vector3 } from "three";
import { layout, studio, MAX_TREES, type Block } from "../src/voxel/studio.js";
import { assetId } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { site } from "../src/fx-data.js";
import { Landscape, small } from "../src/landscape.js";
import { regionIndex } from "../src/regional-budget.js";
import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { compose, footprint, partition, readScene } from "../src/spatial-pages.js";
import type { Pin } from "../src/release-codec.js";

const lamp=(x:number)=>({x,z:0,y:5000,power:20,range:5000,color:0xffaa77});
const wall=(x:number):Block=>({x,z:0,y:0,w:100,d:100,h:100,type:"wall",finish:"gray",thickness:100});
const group=(count:number,x:number)=>Array.from({length:count},(_,i)=>x+i*200);

it("preserves old world limits and applies new budgets by region, including positive and negative edges",()=>{
  expect([-320000,-192001,-192000,63999,64000,320000].map(x=>regionIndex(x,-320000))).toEqual([0,0,1,2,3,4]);
  const lights=[...group(4,0),65000].map(lamp);
  expect(layout({...studio(),lights},320000).lights).toEqual(lights);
  expect(layout({...studio(),lights},160000).lights).toEqual(lights);
  const local=group(24,0).map(lamp);
  expect(layout({...studio(),lights:local},32000).lights).toEqual(local);
  expect(()=>layout({...studio(),lights:[...local,lamp(6000)]},160000)).toThrow();
  expect(()=>layout({...studio(),lights:group(25,0).map(lamp)},320000)).toThrow(/128 m region/);
  const blocks=[-300000,-128000,0,200000].flatMap(x=>group(256,x).map(wall));
  expect(layout({...studio(),blocks},320000).blocks).toHaveLength(1024);
  expect(()=>layout({...studio(),blocks:[...blocks,wall(300000)]},320000)).toThrow();
  expect(()=>layout({...studio(),blocks:group(257,0).map(wall)},320000)).toThrow(/128 m region/);
  const rooms=blocks.map(b=>({...b,type:"room",w:3000,h:3000,d:3000,roof:true}));
  expect(()=>layout({...studio(),blocks:rooms},320000)).toThrow(/detail budget/);
});

it("keeps four shader slots independent of editable light count and selects the nearby group after travel",()=>{
  const group3D=new Group(), b=new Blockout(new Scene(),group3D,groundMaterial());
  const lights=[...group(4,0),...group(4,200000)].map(lamp);
  b.halfExtent=320000;
  b.apply(layout({...studio(),lights},320000));
  const points=group3D.children.filter((o):o is PointLight=>o instanceof PointLight);
  expect(points).toHaveLength(4);
  expect(points.every(p=>p.position.x<1)).toBe(true);
  const far=new Vector3(200,5,0);
  b.viewer(far);
  expect(points.every(p=>p.intensity<20&&p.intensity>0)).toBe(true);
  for(let i=0;i<24;i++)b.viewer(far);
  expect(points.every(p=>p.position.x>=200&&p.intensity===20)).toBe(true);
  b.apply(layout({...studio(),lights:lights.slice(1)},320000),true);
  expect(points.every(p=>p.position.x>=200&&p.intensity===20)).toBe(true);
  expect(b.state.lights).toHaveLength(7);
  b.apply(studio(),true);
  b.viewer(far);
  expect(group3D.children.filter(o=>o instanceof PointLight)).toEqual(points);
  expect(points.every(p=>p.intensity===0)).toBe(true);
  b.apply(layout({...studio(),lights:[lamp(200000)]},320000),true);
  expect(points.filter(p=>p.intensity>0)).toHaveLength(1);
});

it("reserves manual trees and spreads forest across multiple cells",()=>{
  const manual=Array.from({length:MAX_TREES},(_,i)=>({x:i%60*2000-60000,z:Math.floor(i/60)*2000-60000,kind:"oak" as const}));
  expect(()=>layout({...studio(),plants:[...manual,manual[0]]},320000)).toThrow(/128 m region/);
  const s=layout({...studio(),plants:manual,marks:[
    {kind:"forest",radius:18000,points:[[0,0,0]]},
    {kind:"forest",radius:24000,points:[[220000,0,0]]},
  ]},320000);
  const result=new Landscape(2560).compile(s,s.plants!,()=>true).filter(p=>!small(p));
  expect(result.slice(0,manual.length)).toEqual(manual);
  expect(result.filter(p=>regionIndex(p.x,p.z)===12)).toHaveLength(MAX_TREES);
  expect(result.some(p=>p.x>192000)).toBe(true);
});

it("checks expanded Studio copy and emitter budgets through manifest preflight and page composition",()=>{
  const models=[-240000,-100000,0,230000].map(x=>{
    const model=lantern();
    model.parts=model.parts.slice(0,1);
    model.parts[0].name="Light "+x;
    return {model,hash:assetId(model),poses:group(64,x).map(x=>({x,y:3500,z:0,scale:100,yaw:0}))};
  });
  const effects=[-240000,-100000,0,230000].flatMap(x=>group(24,x).map(x=>({...site("Emitter"),x,burst:"Smoke" as const})));
  const recipe=normalize({...newRecipe(9,640),studio:{...studio(),models,effects}});
  const {scene,pages}=partition(recipe);
  const local=readScene(scene,9);
  const pins=new Map(pages.map(({rows,cell,part})=>[{
    slot:"tile",hash:"",bytes:0,decoded:0,url:"",region:{bounds:footprint(rows),cell,part,count:0},
  } as Pin,rows]));
  expect(compose(local,pins,true)).toEqual(recipe);
  expect(()=>layout({...studio(),effects:[...effects.slice(0,24),effects[0]]},320000)).toThrow(/128 m region/);
  expect(()=>layout({...studio(),effects:[...effects.slice(0,24),site("Emitter")]},320000)).toThrow(/interactive/);
  models[1].poses[0].x=models[0].poses[0].x;
  expect(()=>layout({...studio(),models},320000)).toThrow(/128 m region/);
});

it("upgrades only dense saves and keeps the shader limited to four real lights",()=>{
  const s={...studio(),lights:[...group(4,0),65000].map(lamp)};
  const wide=newRecipe(1,640);
  expect(normalize({...wide,studio:s}).format).toBeUndefined();
  expect(normalize({...newRecipe(1,320),studio:s}).format).toBe(10);
  const dense={...s,lights:group(24,0).map(lamp)};
  expect(normalize({...wide,studio:dense}).format).toBe(10);
  const scene=new Scene(),group3D=new Group();
  const b=new Blockout(scene,group3D,groundMaterial());
  b.apply(layout(dense));
  expect(group3D.children.filter(o=>o instanceof PointLight)).toHaveLength(4);
});
