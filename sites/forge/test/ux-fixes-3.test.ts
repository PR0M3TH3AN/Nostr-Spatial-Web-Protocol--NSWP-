import {afterEach, expect, it, vi} from "vitest";
import type {UiAction} from "nswp-sdk/ui";
import {Forge} from "../src/forge.js";
import {studio} from "../src/voxel/studio.js";
import {fitThrough, shared} from "../src/build-openings.js";
import {rooms} from "./build-page.js";
import {Library} from "../src/library-panel.js";
import {suggest} from "../src/library-list.js";
import {ChrLevel} from "../src/character-level.js";
import {StoryPlay} from "../src/story-play.js";
import {treeTools} from "../src/tree-tools.js";
import {original} from "../src/catalog.js";
import {whichOnes} from "../src/older.js";
import * as room from "../src/room.js";
import {speedScreen} from "../src/speed-tests.js";

vi.hoisted(()=>{for(const name of ["__forgeCast","__buildMode","__forgeLibrary","__treeGenWrite"])vi.stubGlobal(name,true);});
afterEach(()=>vi.restoreAllMocks());

it("will not confirm a different list with the same count or new full-account terms",()=>{
  const rows=[{event:"a"},{event:"b"}] as never[];
  const approved=room.roomOffer(rows,false);
  expect(approved).toEqual(room.roomOffer([...rows].reverse(),false));
  expect(approved).not.toEqual(room.roomOffer([{event:"a"},{event:"c"}] as never[],false));
  expect(approved).not.toEqual(room.roomOffer(rows,true));
  expect(room.roomOffer([],true,rows)).not.toEqual(room.roomOffer([],true,[{event:"a"},{event:"c"}] as never[]));
});

it("Which ones does not promise daily versions when full",()=>{
  const rows=[{world:"a",name:"Garden"}] as never[];
  expect(whichOnes(rows)).toContain("each of 5 earlier days");
  expect(whichOnes(rows,true)).not.toContain("each of 5 earlier days");
  expect(whichOnes(rows,true)).toMatch(/earlier days.*(go|replaced)/);
  expect(whichOnes(rows,true)).toContain("every version you named");
});

it("B or Y offers Undo for the ground alone and never consumes world history first",async()=>{
  const r={edits:[]},say=vi.fn(),stepBack=vi.fn();
  const f=Object.create(Forge.prototype);
  const undo=vi.fn(()=>true);
  Object.assign(f,{changes:[],cursor:0,requested:0,displayed:{history:[]},pen:{enabled:false},wrist:{groundUndo:undo},recipe:()=>r,kit:{controls:{say,add(){}}},refused:{n:0},stepBack});
  Object.defineProperties(f,{ready:{value:true},editing:{value:false}});
  expect.soft(f.handUndoes).toBe(true);
  f.cursor=1;
  await f.undoByHand();
  expect(stepBack).not.toHaveBeenCalled();
  expect(undo).toHaveBeenCalledWith(true);
  expect(say.mock.calls).toEqual([["Undone: ground layer"]]);
});

it("removing a round window leaves a different opening across the wall intact",()=>{
  const window={wall:"+X",width:1200,height:1200,offset:1800,sill:900} as const;
  const s=rooms();
  s.blocks=fitThrough(s,0,window).blocks;
  const ours=s.blocks[0].openings![0],theirs=s.blocks[1].openings![0];
  ours.top="circle";
  expect(shared(s,0,ours)).toBe(false);
  expect(fitThrough(s,0,undefined,0).blocks[1].openings).toEqual([theirs]);
  ours.top=theirs.top="round";theirs.rise=600;
  expect(shared(s,0,ours)).toBe(true);
  theirs.rise=500;
  expect(shared(s,0,ours)).toBe(false);
});

it("finishing a character edit respects a new pick during the wait",async()=>{
  const cast=[1,2].map(id=>({id,who:"dog",mode:"stay",x:id*3000,y:0,z:0,turn:0,ring:3000,size:100}));
  const f={gameSession:1,recipe:()=>({studio:{cast}}),workshopPage:()=>({})};
  const c=new ChrLevel({controls:{add(){},say(){}}} as never,f as never);
  const edits=await import("../src/character-level-edit.js");
  const rows:UiAction[]=[];c.actions(a=>rows.push(a));c.active=true;
  const act=(id:string)=>rows.find(a=>a.id==="fg-cast-"+id)!.act();
  vi.spyOn(edits,"chrApply").mockResolvedValue({ok:true,ids:[c.visit.handle(1)]});
  act("pick-0");const done=act("mode-roam");act("back");act("pick-1");
  await done;
  expect(c.stats().selected).toBe(2);
});

it("changing Library results before a model loads cancels that choice",async()=>{
  const f={inXR:true,ready:true,blockout:{state:studio()},soon:()=>false,refuse:vi.fn()};
  const l=new Library(f as never,{controls:{add(){},say(){}}} as never,[],()=>false);
  const take=vi.spyOn(l["hand"],"take").mockReturnValue(false);
  const card={section:"Models",title:"Bench",action:"",id:"bench",tags:"",piece:{load:async()=>({parts:[]})}} as never;
  l.active=true;l.page={items:[card],recent:[],total:1};
  const done=l.choose(card);
  l.filter("All","dog");await done;
  expect(f.refuse).not.toHaveBeenCalled();
  expect(take).not.toHaveBeenCalled();
});

it("keeps a refused shelf removal selected instead of pretending it succeeded",async()=>{
  const state={...studio(),paint:{...original,garden:{treeB:{yaw:17}}}};
  const f={panel:"terrain",mode:"off",blockout:{state,tool:"plant",seed:"treeB"},coverPreview:{},inXR:true};
  const rows:UiAction[]=[],plant=vi.fn(),noop=()=>{};
  treeTools(f as never,a=>rows.push(a),noop,async()=>{},plant,noop,noop,noop);
  const forget=rows.find(a=>a.id==="fg-plant-forget")!;
  expect(forget.hidden!()).toBe(false);
  await forget.act();
  expect(plant).not.toHaveBeenCalled();
});

it("a rehearsal search for a dog does not offer to build a lamp",()=>{
  const dog=suggest(studio(),true,"dog",0).items.find(i=>i.id==="character-dog");
  expect(dog).toMatchObject({requires:"The cast command"});
  expect(dog).not.toHaveProperty("step");
});

it("a scene 100 meters below the listener neither speaks over a nearby one nor keeps running",()=>{
  const s={id:1,at:1,when:"press",lines:[{id:1,by:1,text:"Here"},{id:2,by:1,text:"Next"}]} as const;
  const play=new StoryPlay([s as never],[],()=>({x:0,y:-100,z:0}));
  play.begin(0);
  expect(play.heard({x:0,y:-98,z:0})).toBeDefined();
  expect(play.heard({x:0,y:0,z:0})).toBeUndefined();
  play.step(1,{x:0,y:0,z:0});
  expect(play.speaking).toHaveLength(0);
});

it("a blocked Speed test explains why the visible button cannot start",()=>{
  vi.stubGlobal("window",new EventTarget());
  try{
    const rows:UiAction[]=[],say=vi.fn(),manual=vi.fn();
    const f={blockout:{coatings:{}},speedCommand:vi.fn(),sculptTest:vi.fn()};
    speedScreen({controls:{addSection(){},add:(...a:UiAction[])=>rows.push(...a),signal(){},say}} as never,
      f as never,()=>false,{manual,canReturn:()=>true} as never);
    f.speedCommand("open");
    for(const key of ["size","costs","sculpt","return"]){
      const row=rows.find(a=>a.id==="fg-speed-"+key)!;
      expect(row.hidden?.()).toBe(false);
      say.mockClear();row.act();
      expect(say).toHaveBeenCalledWith(expect.stringContaining("My Worlds"));
    }
    expect(manual).not.toHaveBeenCalled();expect(f.sculptTest).not.toHaveBeenCalled();
  }finally{vi.unstubAllGlobals();}
});
