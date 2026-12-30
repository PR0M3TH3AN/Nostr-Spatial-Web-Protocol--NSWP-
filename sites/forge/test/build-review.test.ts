import {expect,it,vi} from "vitest";
import {Vector3} from "three";
import {buildPage,room} from "./build-page.js";
import {buildMode,chooseMode} from "../src/build-mode.js";
import {reuse} from "../src/build-tools.js";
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
    // Supply the ground hits, but let the real press own the pointer it releases.
    const start=[-10,4,-10-6*(blocks-2)],end=[-4,4,-5-6*(blocks-2)];
    const ground=vi.spyOn(f,"hit").mockReturnValueOnce(new Vector3(...start)).mockReturnValueOnce(new Vector3(...end));
    p.send("pointerdown",start);p.send("pointermove",end);
    ground.mockRestore();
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
/** One drag with the tool in hand, or a press where `to` is left out. */
function draw(p:Awaited<ReturnType<typeof inBuild>>,from:[number,number],to=from){
  const {f}=p;
  f.begin(new Vector3(from[0],4,from[1]),"mouse");f.extend(new Vector3(to[0],4,to[1]));
  return f.end();
}
it.each(["room","wall","floor"] as const)("two drags draw two pieces, with %s in hand all the while",async tool=>{
  const p=await inBuild(),{f,b}=p;
  f.setMode("off",tool);
  await draw(p,[-10,-10],[-5,-5]);await p.settled();
  expect([b.tool,b.building,b.pick?.index,b.handles.mesh.visible]).toEqual([tool,true,2,false]);
  await draw(p,[-10,-20],[-5,-15]);await p.settled();
  expect(b.state.blocks).toHaveLength(4);
  expect([b.tool,b.pick?.index]).toEqual([tool,3]);
  // The new piece is the chosen one.
  expect(p.row("forge-delete").hidden?.()).toBe(false);
  await p.row("forge-delete").act();await p.settled();
  expect(b.state.blocks).toHaveLength(3);
});
it.each(["room","wall","floor"] as const)("Undo right after drawing takes the piece away, and %s stays in hand for the next one",async tool=>{
  const p=await inBuild(),{f,b}=p,hand=()=>[buildMode(f).name,b.building,b.tool,b.pick,f.panel];
  f.setMode("off",tool);
  await draw(p,[-10,-10],[-5,-5]);await p.settled();
  expect([b.state.blocks.length,b.pick?.index]).toEqual([3,2]);
  await f.undo();await p.settled();
  expect(b.state.blocks).toHaveLength(2);
  expect(hand()).toEqual(["Build",true,tool,null,"build"]);
  // Two rooms are left, and neither is what Delete takes now.
  const left=b.state;
  await p.row("forge-delete").act();await p.settled();
  expect(b.state).toBe(left);
  await f.redo();await p.settled();
  expect(b.state.blocks).toHaveLength(3);
  expect(hand()).toEqual(["Build",true,tool,null,"build"]);
  await draw(p,[-10,-20],[-5,-15]);await p.settled();
  expect([b.state.blocks.length,b.tool,b.pick?.index]).toEqual([4,tool,3]);
});
it("a press on a piece takes it and ends drawing, a press on the ground doesn't",async()=>{
  const p=await inBuild(),{f,b}=p,before=b.state;
  f.setMode("off","wall");
  p.look([3,20,4],[3,4,4.1]);p.send("pointermove",[3,7.2,4]);
  await draw(p,[3,4]);
  expect([b.tool,b.pick?.index,buildMode(f).part]).toEqual(["select",0,"Object"]);
  f.setMode("off","room");
  p.look([-20,20,4],[-20,4,4.1]);p.send("pointermove",[-20,4,4]);
  await draw(p,[-20,4]);
  expect(b.tool).toBe("room");
  expect(b.state).toBe(before);
});
it("Escape puts the drawing tool away and keeps the piece",async()=>{
  const p=await inBuild(),{f,b}=p;
  f.setMode("off","room");
  await draw(p,[-10,-10],[-5,-5]);await p.settled();
  p.key("Escape");
  expect([buildMode(f).name,b.tool,b.pick?.index]).toEqual(["Build","select",2]);
});
it("a finger that trembles takes the piece, also at the height of the eye, and a drag from a piece draws",async()=>{
  const p=await inBuild(),{f,b}=p,wall=new Vector3(3,5.7,4),eye=new Vector3(6,5.7,4),before=b.state.blocks.length;
  const aim=(from:Vector3,at:Vector3)=>b.aim(from,at.clone().sub(from).normalize(),null,false);
  f.setMode("off","wall");
  aim(eye,wall);b.hover={index:0,light:false};
  f.begin(wall,"mouse");
  // The ray lies in the plane one draws on, so what it hits there is the eye itself.
  aim(eye,new Vector3(3,5.7,4.03));f.extend(eye);
  await f.end();
  expect([b.tool,b.pick?.index,b.state.blocks.length]).toEqual(["select",0,before]);
  // A hand that slides along without turning means a wall.
  f.setMode("off","wall");
  const from=new Vector3(-8,6,-10),start=new Vector3(-10,4,-10),by=new Vector3(0,0,-3);
  aim(from,start);b.hover={index:0,light:false};
  f.begin(start,"mouse");
  aim(from.clone().add(by),start.clone().add(by));f.extend(start.clone().add(by));
  await f.end();await p.settled();
  expect([b.tool,b.state.blocks.length]).toEqual(["wall",before+1]);
});
/** A room with a panel pulled from its west wall, an entrance on +Z and a window beside it. */
async function pulled(){
  const p=await inBuild(),{f,b}=p,s=structuredClone(b.state);
  s.blocks[0]={...s.blocks[0],cuts:[{on:"-X",points:[[2000,500],[3000,500],[3000,1500],[2000,1500]],depth:200}],
    openings:[{wall:"+Z",offset:-2150,width:700,sill:900,height:1000}]} as typeof s.blocks[0];
  await f.change(s);await p.settled();
  expect([b.state.blocks[0].cuts?.length,b.state.blocks[0].openings?.length]).toEqual([1,1]);
  const refused=vi.spyOn(f,"refuse");
  return {...p,refused,shape:()=>{b.pick={index:0,light:false};b.wallTarget=undefined;b.chooseFace();b.penFace.select(b.state.blocks[0],0,0);}};
}
it("a material goes to what is chosen and never to the entrance instead",async()=>{
  const p=await pulled(),{f,b,refused}=p,tile="fg-skin-look-tile";
  p.shape();
  const before=b.state;
  for(const row of [tile,"fg-skin-line"])await p.row(row).act();
  reuse(f,"Materials","Tile",()=>{},id=>void p.row(id).act());
  await p.settled();
  expect(b.state).toBe(before);
  expect(b.penFace.selected).toBeDefined();
  expect(refused.mock.calls.map(c=>c[0])).toEqual(Array(3).fill("This piece can't take a material yet."));
  // Only the room is chosen: no face is lit, and none gets it.
  b.penFace.cancel();refused.mockClear();
  await p.row(tile).act();await p.settled();
  expect(b.state).toBe(before);
  expect(refused.mock.calls[0]?.[0]).toMatch(/^Press the wall, floor or ceiling/);
  expect([0,1,2,3].map(i=>p.row("fg-skin-face-"+i).on?.())).toEqual([false,false,false,false]);
  // A wall that was pressed gets it, and only that one.
  b.wallTarget={index:0,wall:"-X",cut:-1};
  await p.row(tile).act();await p.settled();
  expect(b.state.blocks[0].skins?.map(k=>k.on)).toEqual(["-X"]);
});
it("nothing is taken from the entrance's wall, or built on it, while something else is chosen",async()=>{
  const p=await pulled(),{b}=p,before=b.state,shown=(id:string)=>{const h=p.row(id).hidden;return !(typeof h==="function"?h():h);};
  for(const choose of [p.shape,()=>{b.penFace.cancel();},()=>{b.restoreFace({on:"floor"});}]){
    choose();
    for(const id of ["fg-room-wall-delete","fg-room-wall-extend","fg-room-wall-bay","fg-room-wall-recess"])await p.row(id).act();
    await p.settled();
    expect(b.state).toBe(before);
    expect(shown("fg-room-wall-remove")).toBe(false);
  }
  b.restoreFace();b.wallTarget={index:0,wall:"+Z",cut:0};
  expect(shown("fg-room-wall-remove")).toBe(true);
  await p.row("fg-room-wall-delete").act();await p.settled();
  expect(b.state.blocks[0].gone).toEqual(["+Z"]);
});
it("a drawing on a face that comes to nothing says so, and the next drag draws again",async()=>{
  const p=await pulled(),{f,b,refused}=p,before=b.state,wall=(y:number,z:number)=>new Vector3(.2,4+y,z);
  b.penFace.arm("Rectangle");
  // Beside the chosen room.
  b.hover={index:1,light:false};
  expect(f.begin(new Vector3(20,4,20),"mouse")).toBe(false);
  expect(refused.mock.calls.at(-1)?.[0]).toMatch(/inside/);
  expect(b.penFace.mode).toBe("Rectangle");
  // Too small to be anything.
  b.hover={index:0,light:false};
  expect(f.begin(wall(1,5),"mouse")).toBe(true);
  await f.end();
  expect(refused.mock.calls.at(-1)?.[0]).toMatch(/^Nothing was drawn/);
  expect([b.penFace.mode,b.state]).toEqual(["Rectangle",before]);
});
