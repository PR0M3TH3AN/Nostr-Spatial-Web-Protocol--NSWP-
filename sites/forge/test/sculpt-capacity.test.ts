import {expect,it} from "vitest";
import {applyEdit} from "../src/collaboration.js";
import {checked,fileOf,fromFile,thumbnail} from "../src/library.js";
import {checkBudget,sculptBudget,sculptWork,SCULPT_BUDGET} from "../src/voxel/sculpt-budget.js";
import {newRecipe,stateRoot,strokeFrame,type Stroke} from "../src/voxel/recipe.js";
import {fieldReader,fieldAt,hillsHeight,liftedBox} from "../src/voxel/field.js";
import {tilePlan,previewTiles,type Tile} from "../src/voxel/residency.js";
import {prepareStroke} from "../src/voxel/stroke-job.js";

const profile={core:10,curve:"round" as const,noise:0,height:1450,scale:2000};
const smooth:Stroke={id:1,op:"smooth",strength:2,profile,radiusMm:320000,pointsMm:[[0,4000,0]]};

it("round trips 1,000 whole-island passes and preserves the per-recipe safety guard",async()=>{
  const recipe=checked({...newRecipe(7,640),edits:Array.from({length:1000},(_,i)=>({...smooth,id:i+1,
    pointsMm:[[i%5*250,4000+i%7*100,0]]}))});
  expect(()=>checkBudget({...recipe,edits:recipe.edits.slice(0,1)})).toThrow(/budget/);
  expect(sculptBudget(recipe)).toBeLessThan(SCULPT_BUDGET);
  const root=await stateRoot(recipe);
  const bytes=fileOf({recipe,info:{name:"Island",world:"1".repeat(24),root,date:0,seed:7,
    parent:null,count:recipe.edits.length,thumb:thumbnail([],recipe)}});
  expect((await fromFile(bytes)).recipe).toEqual(recipe);
  expect(()=>checked({...recipe,edits:Array.from({length:2000},(_,i)=>({...smooth,id:i+1}))})).toThrow(/budget/);
  expect(()=>checked({...recipe,edits:[{id:1,op:"dig",pointsMm:smooth.pointsMm,radiusMm:320000}]})).toThrow(/budget/);
});

it("keeps diagonal brush paths editable and shares a full-map smooth in co-op",()=>{
  const r=newRecipe(7,640);
  const pointsMm:Stroke["pointsMm"]=Array.from({length:61},(_,i)=>[i*10000-300000,4000,i*10000-300000]);
  for(const s of [smooth,{...smooth,op:"erode" as const,pattern:"gullies" as const},
    {op:"add" as const,profile,id:1,radiusMm:21750,pointsMm},
    {op:"dig" as const,profile:{...profile,curve:"level" as const},id:1,radiusMm:21750,pointsMm}]){
    expect(()=>checkBudget({...r,edits:[s]})).toThrow(/budget/);
    expect(sculptWork(r,s)).toBeLessThan(SCULPT_BUDGET/20);
    expect(checked({...r,edits:[s]}).edits[0]).toEqual(s);
  }
  expect(applyEdit(r,{stroke:smooth}).edits).toEqual([smooth]);
});

it("replans at most one key per horizontal column without dropping the cave or the blended surface",async()=>{
  const lift:Stroke={id:1,op:"add",pointsMm:[[0,4000,0]],radiusMm:320000,
    profile:{...profile,pitchMm:8000,height:100000}};
  const cave:Stroke={id:2,op:"dig",radiusMm:1400,pointsMm:[[0,99000,0]]};
  const base=checked({...newRecipe(7,640),terrain:{heightMm:0},edits:[lift,cave]});
  const brush:Stroke={...smooth,id:3,pointsMm:[[0,92000,0]]};
  const target=checked({...base,edits:[lift,cave,brush]});
  const focus={x:0,z:0};
  const prior=tilePlan(base,[focus]);
  const wanted=new Map<string,Tile>();
  previewTiles(base,prior,brush,wanted);
  expect(wanted.size).toBeGreaterThan(0);
  for(const k of wanted.keys())expect(prior.has(k)).toBe(true);
  const box=liftedBox(target,target.edits[2]).slice();
  const result=await prepareStroke(target,{frame:strokeFrame(base).frame,from:2,removed:[],focus,prior:new Set(prior.keys())});
  expect(result.hash).toBe(await stateRoot(target));
  expect(result.keys).toHaveLength(80*80);
  expect(liftedBox(target,target.edits[2])).toEqual(box);
  const layers=[...result.plan!.tiles.values()].filter(t=>t.x===0&&t.z===0).map(t=>t.cy);
  expect(layers.length).toBeLessThan(8);
  for(let y=80000;y<=120000;y+=250){
    if((fieldAt(target,0,y,0)<0)!==(fieldAt(target,0,y+250,0)<0))expect(layers).toContain(Math.floor(y/8000));
  }
  expect(layers).toContain(12);
  expect(layers).toContain(11); // target 92 m, old surface 104 m ends in layer 12
});

it("preserves local and later lifts across negative coordinates when indexes widen",()=>{
  const edits:Stroke[]=Array.from({length:160},(_,i)=>({id:i+1,op:"add",radiusMm:64000,
    profile:{...profile,height:100,pitchMm:2000},pointsMm:[[i%2?160000:-160000,4000,0]]}));
  edits.splice(80,0,{...smooth,id:81,pointsMm:[[0,6000,0]]});
  const r=checked({...newRecipe(7,640),terrain:{heightMm:0},edits:edits.map((e,i)=>({...e,id:i+1}))});
  const read=fieldReader(r);
  for(const x of [-224000,-160000,-96000,0,160000]){
    expect(hillsHeight(r,x,0)).toBe(Math.abs(x)===160000?12000:4000);
    for(const y of [4000,6000,8000,10000,12000])expect(read(x,y,0)).toBe(fieldAt(r,x,y,0));
  }
});
