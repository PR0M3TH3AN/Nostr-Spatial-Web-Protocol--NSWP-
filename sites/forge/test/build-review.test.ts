import {expect,it,vi} from "vitest";
import {Vector3} from "three";
import {buildPage,room} from "./build-page.js";
import {buildMode,chooseMode} from "../src/build-mode.js";
import {fitThrough} from "../src/build-openings.js";
import {layout,studio,type Studio} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
vi.hoisted(()=>vi.stubGlobal("__buildMode",true));

/** In Build with a room chosen, and what somebody else's edit does meanwhile. */
async function inBuild(index=0,studioNow?:Studio){
  const p=await buildPage(studioNow&&{...newRecipe(7),studio:studioNow}),{f,b}=p;
  chooseMode(f,"Build");f.setMode("off","select");b.pick={index,light:false};b.highlight();
  const theirs=async(edit:(s:Studio)=>void)=>{
    Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
    const s=structuredClone(b.state);edit(s);
    expect(await f.accept(normalize({...f.recipe(),studio:layout(s)}),()=>true)).toBe(true);
    f.view.active=false;
  };
  return {...p,theirs};
}
const inner=[5.9,5.6,4];

it("a room is kept when the mouse is let go over a panel or outside the window",async()=>{
  const p=await inBuild(),{f,b}=p,doc=document;
  let blocks=2;
  for(const under of [{},null]){
    f.setMode("off","room");p.look([-6,14,2],[-6,4,-6]);
    f.begin(new Vector3(-10,4,-10-6*(blocks-2)),"mouse");f.extend(new Vector3(-4,4,-5-6*(blocks-2)));
    expect(f.busyDrawing).toBe(true);
    vi.stubGlobal("document",new Proxy(doc,{get:(t:any,k)=>k==="elementFromPoint"?()=>under:t[k]}));
    p.send("pointerup",[-4,4,-4]);
    await vi.waitFor(()=>expect(b.state.blocks).toHaveLength(blocks+1));
    await p.settled();blocks++;
    vi.stubGlobal("document",doc);
  }
});
it("the frame stays in hand when somebody else's edit moves the room",async()=>{
  const p=await inBuild(),{b}=p;
  await p.row("fg-room-wall-window").act();
  p.look([3,5.6,4],inner);p.send("pointermove",inner);
  await p.theirs(s=>{s.blocks.unshift(room(-9000));});
  expect(b.selectedBlock?.x).toBe(0);
  p.send("pointermove",inner);
  expect(b["opening"].visible).toBe(true);
  p.send("pointerdown",inner);
  await vi.waitFor(()=>expect(p.cuts()).toEqual([0,1,1]));
  // Their edit takes the room itself: nothing is chosen, and no frame is left in hand.
  await p.settled();
  expect(b.fitOpening).toBeDefined();
  await p.theirs(s=>{s.blocks.splice(1,1);});
  expect([b.pick,b.fitOpening]).toEqual([null,undefined]);
});
it("a chosen face stays chosen through somebody else's edit",async()=>{
  const p=await inBuild(1),{b}=p,face={on:"+X",side:"in"} as const;
  b.wallTarget={index:1,wall:"+X",cut:-1};b.chooseFace(face);
  await p.theirs(s=>{s.blocks.shift();});
  expect([b.pick?.index,b.chosenFace]).toEqual([0,face]);
});
for(const way of ["closed","by its own row","placed"] as const)it("Studio gives back what was chosen: "+way,async()=>{
  const p=await inBuild(1),{f,b}=p,s=buildMode(f);
  f.view.active=true;
  if(way==="by its own row")await p.row("fg-tab-studio").act();
  else chooseMode(f,"Studio",()=>void p.row("fg-tab-studio").act());
  expect(s.name).toBe("Studio");
  if(way==="placed"){
    f.placeModel({parts:[]} as any,0,100);
    expect(f.placing).toBeDefined();
  }else f.closeStudio();
  expect([s.name,b.building,b.tool,b.pick?.index,f.panel]).toEqual(["Build",true,"select",1,"build"]);
  if(way==="placed"){
    s.select("Object");
    expect([f.placing,b.pick?.index]).toEqual([undefined,1]);
  }
});
it("a frame at rest is checked in full, so a green one isn't refused",async()=>{
  const steps={...room(0),steps:800,door:"+X" as const},p=await inBuild(0,layout({...studio(),blocks:[steps]})),{f,b}=p;
  // The full check has its say only once the pointer rests.
  await p.row("fg-room-wall-window").act();
  const openings=await import("../src/voxel/architecture.js"),full=vi.spyOn(openings,"validateClearance").mockImplementation(()=>{throw Error("Keep the stairs clear.");});
  p.look([3,5.6,4],[.1,5.6,4]);p.send("pointermove",[.1,5.6,4]);
  const green=b.fitOpening!.hint;
  await vi.waitFor(()=>expect(b.fitOpening!.hint).toBe("Keep the stairs clear."));
  expect(green).toContain("Press to cut");
  expect(b["opening"].material.color.getHex()).toBe(0xff6548);
  p.send("pointermove",[.1,5.6,4]);
  expect(full).toHaveBeenCalledTimes(1);
  full.mockRestore();expect(f.ready).toBe(true);
});
it("says when an opening goes from both rooms",async()=>{
  const window={wall:"+X",width:1200,height:1200,sill:900,offset:0} as const;
  const p=await inBuild(),{f,b}=p,row=()=>(p.row("fg-room-wall-remove").label as ()=>string)();
  await f.change(layout({...b.state,blocks:fitThrough(b.state,0,window).blocks}));await p.settled();
  b.pick={index:0,light:false};b.wallTarget={index:0,wall:"+X",cut:0};
  expect(row()).toBe("Remove from both rooms");
  await f.change(layout({...b.state,blocks:b.state.blocks.map((q,i)=>i?{...q,openings:undefined}:q)}));await p.settled();
  b.pick={index:0,light:false};b.wallTarget={index:0,wall:"+X",cut:0};
  expect(row()).toBe("Remove opening");
});
it("Delete with a face chosen says what to do",async()=>{
  const p=await inBuild(),{b}=p,row=p.row("forge-delete");
  b.wallTarget={index:0,wall:"+X",cut:-1};b.chooseFace({on:"+X",side:"in"});
  expect(row.hidden?.()).toBe(false);
  await row.act();
  expect(p.said).toHaveBeenLastCalledWith("Choose the whole room to delete it.");
  expect(b.state.blocks).toHaveLength(2);
  b.pick=null;expect(row.hidden?.()).toBe(true);
});
