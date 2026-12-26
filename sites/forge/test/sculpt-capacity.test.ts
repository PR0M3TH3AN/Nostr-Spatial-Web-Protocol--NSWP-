import {expect,it} from "vitest";
import {applyEdit} from "../src/collaboration.js";
import {checked,fileOf,fromFile,thumbnail} from "../src/library.js";
import {checkBudget,countWork,readBudget,READ_BUDGET,sculptBudget,sculptWork,strokeRoom,strokeWork,SCULPT_BUDGET} from "../src/voxel/sculpt-budget.js";
import {newRecipe,stateRoot,strokeFrame,type Stroke} from "../src/voxel/recipe.js";
import {fieldReader,fieldAt,hillsHeight,liftedBox} from "../src/voxel/field.js";
import {tilePlan,previewTiles,type Tile} from "../src/voxel/residency.js";
import {prepareStroke} from "../src/voxel/stroke-job.js";

const profile={core:10,curve:"round" as const,noise:0,height:1450,scale:2000};
const smooth:Stroke={id:1,op:"smooth",strength:2,profile,radiusMm:320000,pointsMm:[[0,4000,0]]};

it("round trips 1,000 whole-island passes and preserves the per-recipe safety guard",async()=>{
  const recipe=checked({...newRecipe(7,640),edits:Array.from({length:1000},(_,i)=>({...smooth,id:i+1,
    pointsMm:[[i%5*250,4000+i%7*100,0]]}))});
  expect(()=>checkBudget({...recipe,edits:recipe.edits.slice(0,1)})).toThrow(/make room/);
  expect(sculptBudget(recipe)).toBeLessThan(SCULPT_BUDGET);
  const root=await stateRoot(recipe);
  const bytes=fileOf({recipe,info:{name:"Island",world:"1".repeat(24),root,date:0,seed:7,
    parent:null,count:recipe.edits.length,thumb:thumbnail([],recipe)}});
  expect((await fromFile(bytes)).recipe).toEqual(recipe);
  expect(()=>sculptBudget({...recipe,edits:Array.from({length:2000},(_,i)=>({...smooth,id:i+1}))})).toThrow(/make room/);
  expect(()=>checked({...recipe,edits:[{id:1,op:"dig",pointsMm:smooth.pointsMm,radiusMm:320000}]})).toThrow(/make room/);
});

/** A walk of 100 m around a bay, as a person draws it. */
const bay=(id:number,more:Partial<Stroke>):Stroke=>({id,op:"smooth",strength:2,radiusMm:10250,...more,
  pointsMm:Array.from({length:101},(_,i)=>[Math.round(25000*Math.cos(i*.04)),5000+id%5*100,Math.round(25000*Math.sin(i*.04))])} as Stroke);
it("opens a world with far more sculpting than may be made yet, and counts a stroke by the strip it brushed",()=>{
  const r=newRecipe(7,320);
  for(const s of [bay(1,{}),bay(1,{op:"dig",strength:undefined}),bay(1,{op:"add",strength:undefined})]){
    if(s.strength===undefined)delete s.strength;
    expect(strokeWork(r,s,"surface")).toBeGreaterThan(SCULPT_BUDGET/2);
    expect(strokeWork(r,s,"strip")).toBeLessThan(SCULPT_BUDGET/20);
  }
  // One of these used up a world. Two hundred can be opened, kept in a file and read back.
  const many={...r,edits:Array.from({length:200},(_,i)=>bay(i+1,{}))};
  expect(()=>sculptBudget(many)).toThrow(/make room/);
  expect(countWork(many)).toBeGreaterThan(SCULPT_BUDGET);
  expect(checked(many).edits).toHaveLength(200);
  expect(readBudget(many)).toBeLessThan(READ_BUDGET);
  // Never more for a stroke than it was charged before, and with a curve the same.
  const curved=bay(1,{profile});
  expect(strokeWork(r,curved,"strip")).toBe(strokeWork(r,curved,"surface"));
  // There is still an end, for one stroke and for all of them.
  const ball=(id:number)=>({id,op:"dig" as const,radiusMm:150000,pointsMm:[[0,4000,0]]} as Stroke);
  expect(()=>checked({...newRecipe(7,640),edits:[{...ball(1),radiusMm:320000}]})).toThrow(/make room/);
  expect(checked({...newRecipe(7,640),edits:Array.from({length:10},(_,i)=>ball(i+1))}).edits).toHaveLength(10);
  expect(()=>checked({...newRecipe(7,640),edits:Array.from({length:60},(_,i)=>ball(i+1))})).toThrow(/make room/);
});

it("a full world takes ten times as much once new strokes are counted by their strip",()=>{
  const r=newRecipe(7,320), full={...r,edits:Array.from({length:200},(_,i)=>bay(i+1,{}))};
  // As it is counted today, the next stroke is refused. The old sum can be handed over when it is known.
  expect(strokeRoom(full,false).left).toBeLessThan(0);
  expect(strokeRoom(full,false,1000)).toEqual({model:"surface",left:SCULPT_BUDGET-1000});
  const {model,left}=strokeRoom(full,true);
  expect(strokeWork(full,bay(201,{}),model)).toBeLessThan(left);
  // What may be made can be opened: one stroke never more than before, all of them never more than is read.
  expect(left).toBeLessThanOrEqual(SCULPT_BUDGET);
  expect(strokeRoom({...r,edits:[]},true).left).toBe(SCULPT_BUDGET);
  let n=200;
  while(strokeWork(r,bay(n+1,{}),model)<=strokeRoom({...r,edits:Array.from({length:n},(_,i)=>bay(i+1,{}))},true).left)n+=200;
  // Lines of 100 m each. Counted as today, the second one is refused already.
  expect(n).toBeGreaterThanOrEqual(800);
  expect(countWork({...r,edits:[bay(1,{}),bay(2,{})]})).toBeGreaterThan(SCULPT_BUDGET);
  expect(checked({...r,edits:Array.from({length:n-200},(_,i)=>bay(i+1,{pointsMm:bay(i+1,{}).pointsMm.slice(0,3)}))}).edits).toHaveLength(n-200);
});

it("keeps diagonal brush paths editable and shares a full-map smooth in co-op",()=>{
  const r=newRecipe(7,640);
  const pointsMm:Stroke["pointsMm"]=Array.from({length:61},(_,i)=>[i*10000-300000,4000,i*10000-300000]);
  for(const s of [smooth,{...smooth,op:"erode" as const,pattern:"gullies" as const},
    {op:"add" as const,profile,id:1,radiusMm:21750,pointsMm},
    {op:"dig" as const,profile:{...profile,curve:"level" as const},id:1,radiusMm:21750,pointsMm}]){
    expect(()=>checkBudget({...r,edits:[s]})).toThrow(/make room/);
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
