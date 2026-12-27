import {beforeEach,afterEach,it,expect,vi} from "vitest";
import {stepAlong} from "nswp-sdk/three";
import {Scene,Group,Vector3,BoxGeometry,Mesh} from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {lakeside} from "../src/lakeside.js";
import {furnished,stacked} from "../src/cut-examples.js";
import {FloorCover,excavation,putFloor} from "../src/floor-tools.js";
import {Forge} from "../src/forge.js";
import {roomFittings,faceCuts} from "../src/new-kinds.js";
import {checked} from "../src/library.js";
import {architecture,validateClearance} from "../src/voxel/architecture.js";
import {fieldReader} from "../src/voxel/field.js";
import {recipeText,stateRoot,type Recipe} from "../src/voxel/recipe.js";
import {stairPlan} from "../src/voxel/storeys.js";
import {layout,type Block} from "../src/voxel/studio.js";

beforeEach(()=>{roomFittings.open=faceCuts.open=true;});
afterEach(()=>{roomFittings.open=faceCuts.open=false;});
function threeFloors(){
  const r=stacked("cabin"),s=structuredClone(r.studio!);
  putFloor(s.blocks[0],"below","auto");
  return checked(excavation(r,s)!);
}
function model(r:Recipe){
  const m=new Blockout(new Scene(),new Group(),groundMaterial());
  m.apply(r.studio!);
  return m;
}
it("reads both stair walls with the switch off and keeps older saves byte stable",async()=>{
  const r=threeFloors(),a=recipeText(r),old=recipeText(lakeside());
  expect(r.format).toBe(33);
  expect(r.studio!.blocks[0].floors).toEqual({above:"+Z",below:"-Z"});
  roomFittings.open=false;
  expect(()=>putFloor(r.studio!.blocks[0],"above","auto")).toThrow(/open/);
  expect(await stateRoot(checked(JSON.parse(a)))).toEqual(await stateRoot(r));
  expect(recipeText(checked(JSON.parse(old)))).toBe(old);
});
it("checks stair walls, headroom, the connecting slab, and the map bounds",()=>{
  const s=stacked("cabin").studio!;
  for(const floors of [{},null,{above:"north"},{bad:"+Z"},{above:"+Z",below:"+Z"}])
    expect(()=>layout({...s,blocks:[{...s.blocks[0],floors} as Block],joints:undefined})).toThrow();
  const room=s.blocks[0];
  for(const edit of [{roof:false},{w:3000},{y:21000},{h:5100},{cuts:[{on:"ceiling",points:[[0,0],[0,500],[500,500],[500,0]],depth:50}]}])
    expect(()=>layout({...s,blocks:[{...room,...edit} as Block],joints:undefined})).toThrow();
});
it("moves a flight with its opening and refuses intersecting stairs",()=>{
  const s=stacked("cabin").studio!,b=s.blocks[0];
  const first=stairPlan(b,"above").hole;
  putFloor(b,"above","-Z");
  validateClearance(s);
  const next=stairPlan(b,"above").hole;
  expect(next.z).toBeLessThan(first.z);
  expect(()=>putFloor(b,"below","-Z")).toThrow();
  expect(b.floors).toEqual({above:"-Z"});
  const parts=architecture(b);
  expect(parts.filter(p=>p.banister)).toHaveLength(12);
  expect(parts.filter(p=>p.landing)).toHaveLength(4);
  expect(parts.filter(p=>p.ramp)).toHaveLength(15);
});
it("slices only the selected room, keeps its support and restores the roof",()=>{
  const m=model(threeFloors());
  m.pick={index:0,light:false};
  const pick=()=>m.aim(new Vector3(-2,15,-.65),new Vector3(0,-1,0),null,true)?.y;
  expect(pick()).toBeUndefined();
  for(const [level,name,y] of [[1,"Upstairs",3.28],[0,"Ground floor",.1],[-1,"Cellar",-2.9]] as const){
    m.showLevel(level);
    expect(m.floorName).toBe(name);
    expect(pick()).toBeCloseTo(y);
    expect(m.floor(-2,-.65,4,-8)).toBeCloseTo(3.28);
  }
  const cover=new FloorCover(),hill=new Mesh(new BoxGeometry(4,2,4)),away=hill.clone();
  hill.geometry.translate(-2,3,-2);hill.geometry.computeBoundingBox();
  away.geometry=hill.geometry.clone().translate(24,0,0);
  cover.hide(m.floorVolume,[hill,away]);
  expect([hill.visible,away.visible]).toEqual([false,true]);
  cover.restore();
  expect(hill.visible).toBe(true);
  m.cutaway(false);
  expect(m.floorName).toBeUndefined();
  expect(pick()).toBeUndefined();
});
it.each(["cabin","bunker"] as const)("walks %s up and down, with ground, head clearance and ray landings",place=>{
  const r=place==="cabin"?threeFloors():stacked("bunker"),b=r.studio!.blocks[place==="cabin"?0:4];
  const m=model(r),sample=fieldReader(r);
  const free={clear:()=>true};
  const f=Object.assign(Object.create(Forge.prototype),{blockout:m,recipe:()=>r,reader:()=>sample,view:{},volumes:free,displays:free,
    tops:new WeakMap(),fx:{...free,platform:(_x:number,_z:number,_limit:number,y:number)=>y}});
  for(const dir of ["above","below"] as const){
    if(!b.floors?.[dir])continue;
    const {start,run,lane,box,rise,base}=stairPlan(b,dir);
    for(const sign of [1,-1]){
      let feet=(base+(sign===1?0:rise))/1000;
      const end=(u:number)=>{
        const p=box(u,lane+500,0,0,0,0);
        return new Vector3(p.x/1000,1.8,p.z/1000);
      };
      const a=end(start-520),c=end(start+run+520),from=sign===1?a:c,to=sign===1?c:a;
      Object.assign(f,{group:new Group(),placeSigns(){},built:true,lastHead:null,lastFoot:null,walkingTarget:null,groundOffset:feet});
      f.follow(from,1/72);
      const step=stepAlong(from.x,from.z,to.x,to.z,(x,z)=>f.canStand(x,z));
      let spot=step();
      for(let j=0;j<30&&!spot;j++)spot=step();
      expect(spot![0]).toBeCloseTo(to.x);
      expect(spot![1]).toBeCloseTo(to.z);
      f.follow(to,1/72);
      expect(f.groundOffset).toBeCloseTo((base+(sign===1?rise:0))/1000);
      f.lastHead=null;f.lastFoot=null;f.walkingTarget=null;f.groundOffset=feet;
      f.follow(from,1/72);
      const frames=Math.ceil(from.distanceTo(to)*72/2);
      for(let k=1;k<=frames+36;k++){
        const head=from.clone().lerp(to,Math.min(1,k/frames));
        expect(f.canStand(head.x,head.z)).toBe(true);
        f.follow(head,1/72);
        expect(f.groundOffset+head.y).toBeLessThan(base/1000+rise/1000+2);
      }
      expect(f.groundOffset).toBeCloseTo((base+(sign===1?rise:0))/1000);
      for(let i=0;i<=200;i++){
        const u=start-520+(sign===1?i:200-i)*(run+1040)/200;
        const p=box(u,lane+500,0,0,0,0),x=p.x/1000,z=p.z/1000;
        f.groundOffset=feet;
        f.lastHead={x,y:1.8,z};
        expect(f.canStand(x,z),[dir,i,x,z,feet].join(" ")).toBe(true);
        const next=f.footing(r,x,z,feet+1.2,feet+.501);
        expect(Math.abs(next-feet)).toBeLessThan(.05);
        if(i===0||i===200||i===100){
          const landing=m.aim(new Vector3(x,next+1.6,z),new Vector3(0,-1,0),null,true);
          expect(landing).toBeTruthy();
          // Walk here samples the foot radius from 40 cm above the pointed tread.
          expect(f.footing(r,x,z,landing!.y+.4)).toBeCloseTo(next,1);
        }
        feet=next;
      }
      expect(feet).toBeCloseTo((base+(sign===1?rise:0))/1000);
    }
  }
});
it("excavates and restores the hill and building together through Forge history",async()=>{
  const r=furnished(lakeside(),"cabin"),s=structuredClone(r.studio!);
  putFloor(s.blocks[0],"below","auto");
  const m=model(r),f=Object.assign(Object.create(Forge.prototype),{
    blockout:m,built:true,elevation:{},pen:{},building:null,kit:{controls:{add(){}}},note(){},
    changes:[],cursor:0,requested:r.edits.length,displayed:{recipe:r,history:r.edits},
    replace:async(recipe:Recipe,history:Recipe["edits"])=>{f.displayed={recipe,history};m.apply(recipe.studio!);return true;}
  });
  await f.change(s);
  expect(f.steps).toBe(1);
  const dug=f.recipe(),field=fieldReader(dug);
  expect(fieldReader(r)(-2000,-1800,-2000)).toBeLessThan(0);
  for(let x=-4800;x<=800;x+=200)for(let z=-4800;z<=-200;z+=200)
    for(let y=-2850;y<100;y+=250)if(field(x,y,z)<=0)throw Error([x,y,z].join(","));
  expect(field.top(-2000,230)).toBeGreaterThan(-100);
  const shifted=structuredClone(dug.studio);
  putFloor(shifted.blocks[0],"below","-Z");
  expect(excavation(dug,shifted)).toBeUndefined();
  await f.undo();
  expect(recipeText(f.recipe())).toBe(recipeText(r));
  await f.redo();
  expect(recipeText(f.recipe())).toBe(recipeText(dug));
});
it("offers the same add, inspect and move operations in the workshop",async()=>{
  vi.resetModules();
  const gate=(await import("../src/new-kinds.js")).roomFittings;
  gate.open=true;
  try{
    const {made}=await import("./workshop-page.js"),t=made();
    const result=await t.build("steps",[{do:"place",kind:"room",set:{x:0,z:0,y:5,w:6,d:5,h:3,above:"auto",below:"auto"}}]);
    expect(result.ok,result.error).toBe(true);
    expect((await t.run("look",{x:0,z:0})).pieces).toMatchObject([{above:"+Z",below:"-Z"}]);
    const change=await t.build("move",[{do:"change",piece:result.pieces[0],set:{above:"-Z",below:"+Z"}}]);
    expect(change.ok,change.error).toBe(true);
  }finally{gate.open=false;vi.resetModules();}
});
it("selects a clear flight when another room piece occupies the first choice",()=>{
  const s=furnished(lakeside(),"cabin").studio!,b=s.blocks[0];
  s.blocks.push({type:"wall",x:-1800,y:100,z:-2000,w:200,h:1500,d:200,finish:"gray",thickness:200});
  putFloor(b,"above","auto",s);
  expect(b.floors?.above).toBe("-Z");
  validateClearance(s);
  const f=stairPlan(b,"above"),m=model(checked({...lakeside(),studio:s}));
  const rail=f.box(f.start+700,f.lane-30,0,0,0,0);
  expect(m.clear(rail.x/1000,3.28,rail.z/1000,1.8)).toBe(false);
});
