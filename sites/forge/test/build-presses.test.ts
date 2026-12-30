import {Vector3} from "three";
import {afterEach,expect,it,vi} from "vitest";
import {buildMode,chooseMode} from "../src/build-mode.js";
import {fitThrough} from "../src/build-openings.js";
import {useTool} from "../src/build-tools.js";
import {faceCuts,roundShapes} from "../src/new-kinds.js";
import {newRecipe,recipeText} from "../src/voxel/recipe.js";
import {entrance} from "../src/voxel/openings.js";
import {freeWall} from "../src/voxel/frame.js";
import {layout} from "../src/voxel/studio.js";
import {selection} from "../src/transform-selection.js";
import {buildPage,rooms} from "./build-page.js";
vi.hoisted(()=>vi.stubGlobal("__buildMode",true));
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const eye=[2,5.5,4],wall=[5.8,5.2,4];
async function framed(index=0){
  const p=await buildPage();
  p.look(eye,wall);
  chooseMode(p.f,"Build");p.f.setMode("off","select");p.b.pick={index,light:false};
  await p.row("fg-room-wall-passage").act();
  expect(p.b.fitOpening?.id).toBe("passage");
  return p;
}

it.each([false,true])("a pinch never cuts a doorway, a finger that stays put does as it lets go (over the map: %s)",async map=>{
  const {f,b,send,cuts,settled}=await framed();
  f.view.active=map;
  // Two fingers.
  send("pointerdown",wall,"touch",1);
  expect(cuts()).toEqual([0,0]);
  send("pointerdown",wall,"touch",2,60);
  send("pointermove",wall,"touch",2,90);
  send("pointerup",wall,"touch",2,90);send("pointerup",wall,"touch",1);
  await settled();
  expect(cuts()).toEqual([0,0]);
  f.view.active=false;
  // The second one lands on a note or a button.
  send("pointerdown",wall,"touch",1);send("pointerdown",wall,"touch",2,60,{});
  send("pointerup",wall,"touch",1);send("pointerup",wall,"touch",2,60,{});
  // Or the first one did.
  send("pointerdown",wall,"touch",1,60,{});send("pointerdown",wall,"touch",2);
  send("pointerup",wall,"touch",2);send("pointerup",wall,"touch",1,60,{});
  await settled();
  expect(cuts()).toEqual([0,0]);
  // One that goes somewhere else.
  send("pointerdown",wall,"touch",3);send("pointermove",wall,"touch",3,40);send("pointermove",wall,"touch",3);send("pointerup",wall,"touch",3);
  await settled();
  expect(cuts()).toEqual([0,0]);
  send("pointerdown",wall,"touch",4);send("pointercancel",wall,"touch",4);
  expect(cuts()).toEqual([0,0]);
  // And a tap, a little unsteady.
  send("pointerdown",wall,"touch",5);expect(cuts()).toEqual([0,0]);
  send("pointermove",wall,"touch",5,4);send("pointerup",wall,"touch",5,4);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,1]));
  expect(b.fitOpening?.id).toBe("passage");
});

it("cuts the narrower window its frame shows, and one Undo takes it out",async()=>{
  const p=await buildPage(),{f,b,send,cuts,settled}=p,front=[4.7,5.5,8];
  p.look([4.7,5.5,13],front);
  chooseMode(f,"Build");f.setMode("off","select");b.pick={index:0,light:false};
  await p.row("fg-room-wall-window").act();
  const before=recipeText(f.recipe());
  send("pointerdown",front);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,0]));
  expect(b.state.blocks[0].openings![0]).toMatchObject({wall:"+Z",offset:1700,width:1000});
  await settled();await f.undo();
  expect(recipeText(f.recipe())).toBe(before);
});

it("a click at a desk cuts as it is pressed",async()=>{
  const {send,cuts}=await framed();
  send("pointerdown",wall);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,1]));
});

it("Undo right after a doorway leaves the frame in hand, and Delete nothing to take",async()=>{
  const p=await framed(),{f,b,send,cuts,settled}=p,del=p.row("forge-delete"),name=()=>(del.label as ()=>string)();
  send("pointerdown",wall);
  await vi.waitFor(()=>expect(b.wallTarget?.cut).toBe(0));await settled();
  expect([cuts(),name()]).toEqual([[1,1],"Delete passage"]);
  await f.undo();await settled();
  const left=b.state;
  expect([cuts(),b.fitOpening?.id,b.pick,b.tool,name()]).toEqual([[0,0],"passage",{index:0,light:false},"select","Delete what is chosen"]);
  await del.act();await settled();
  expect(b.state).toBe(left);
  // The next press cuts again.
  send("pointermove",wall);send("pointerdown",wall);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,1]));await settled();
  await vi.waitFor(()=>expect(name()).toBe("Delete passage"));
});
it("a frame in hand goes to the room one presses",async()=>{
  const {f,b,send,cuts}=await framed(1);
  const refuse=vi.spyOn(f,"refuse");
  send("pointermove",wall);
  // The far side of the wall is room 1's, and room 0 stands in front of it.
  send("pointerdown",wall);
  await vi.waitFor(()=>expect(cuts()).toEqual([1,1]));
  expect(refuse).not.toHaveBeenCalled();
  expect(b.pick?.index).toBe(0);expect(b.wallTarget).toMatchObject({index:0,wall:"+X"});
  expect(b.fitOpening?.id).toBe("passage");
});

const door={wall:"+X",width:1200,height:2200,sill:0,offset:-500} as const;
async function joined(){
  const s=rooms(),p=await buildPage({...newRecipe(7),studio:layout({...s,blocks:fitThrough(s,0,door).blocks})});
  chooseMode(p.f,"Build");p.f.setMode("off","select");p.b.pick={index:0,light:false};
  p.b.wallTarget={index:0,wall:"+X",cut:0};
  p.said.mockClear();
  return p;
}
const apart="The openings no longer line up.",undo=" Undo to bring them back together.",still="The other room's opening is still there.";

it("removes one opening of a pair that came apart, and says that the other stays",async()=>{
  const {f,b,row,cuts,said}=await joined();
  await row("fg-room-wall-remove").act();
  expect(cuts()).toEqual([0,0]);expect(said).not.toHaveBeenCalledWith(still);
  await f.undo();expect(cuts()).toEqual([1,1]);
  const s=structuredClone(b.state);s.blocks[1].y+=200;await f.change(layout(s));
  b.pick={index:0,light:false};b.wallTarget={index:0,wall:"+X",cut:0};
  await row("fg-room-wall-remove").act();
  expect(cuts()).toEqual([0,1]);expect(said).toHaveBeenCalledWith(still);
});

it.each([
  ["moving along an axis",(p:Awaited<ReturnType<typeof joined>>)=>selection(p.f)!.commit("z",400)],
  ["turning",p=>selection(p.f)!.commit("turn",15)],
  ["scaling",p=>selection(p.f)!.commit("size",1.2)],
  ["a typed angle",p=>p.row("fg-angle").act("20")],
  ["a typed size",p=>p.row("fg-size-w").act("7")],
] as [string,(p:Awaited<ReturnType<typeof joined>>)=>unknown][])("says that the openings no longer line up after %s",async(_,go)=>{
  const p=await joined();
  go(p);
  await vi.waitFor(()=>expect(p.said).toHaveBeenCalledWith(apart+undo));
  // Together no longer, so nothing comes apart now.
  p.said.mockClear();
  selection(p.f)!.commit("z",100);
  await vi.waitFor(()=>expect(p.f.ready).toBe(true));
  expect(p.said).not.toHaveBeenCalledWith(apart+undo);
});

it("says it after the entrance leaves the next room's opening, and names Undo only where Undo can do it",async()=>{
  const {f,b,row,said}=await joined();
  const s=structuredClone(b.state);delete s.blocks[0].openings;s.blocks[0].door="+X";s.blocks[1].openings=[{wall:"-X",offset:-1000,sill:0,...entrance(s.blocks[0])}];
  await f.change(layout(s));
  b.pick={index:0,light:false};b.wallTarget={index:0,wall:"-X",cut:-1};
  await row("fg-room-wall-entrance").act();
  expect(said).toHaveBeenCalledWith(apart+undo);
  await f.undo();said.mockClear();
  const team={active:true,blocked:false,propose:vi.fn(()=>team.blocked=true)};
  Object.assign(f,{team});
  b.pick={index:0,light:false};
  selection(f)!.commit("z",400);
  await vi.waitFor(()=>expect(team.propose).toHaveBeenCalled());
  await vi.waitFor(()=>expect(said).toHaveBeenCalledWith(apart));
  expect(said).not.toHaveBeenCalledWith(apart+undo);
});
it("opens trim, more floors and a cellar for the chosen room, each one Undo, and none of the rest behind that switch",async()=>{
  const {roomFittings}=await import("../src/new-kinds.js");
  const p=await buildPage(),{f,b,row}=p;
  chooseMode(f,"Build");f.setMode("off","select");b.pick={index:0,light:false};
  const first=recipeText(f.recipe()),room=()=>b.state.blocks[0];
  const shown=(id:string)=>{const h=row(id).hidden;return !(typeof h==="function"?h():h);};
  for(const [id,made,format] of [
    ["fg-fitting-skirting",()=>expect(room().fittings).toEqual(["skirting"]),33],
    ["fg-room-floor-above",()=>expect(room().floors?.above).toBeTruthy(),34],
    ["fg-room-floor-below",()=>expect(room().floors?.below).toBeTruthy(),34],
  ] as const){
    expect(shown(id),id).toBe(true);
    await row(id).act();
    made();expect(f.recipe().format).toBe(format);
    await f.undo();
    expect(recipeText(f.recipe()),id).toBe(first);
  }
  expect(roomFittings.open).toBe(false);
});

it("Wall, Room and Floor asked for in World open Build with that tool in hand, and World comes back as it was",async()=>{
  const p=await buildPage(),{f,b}=p;
  for(const tool of ["wall","room","floor"] as const){
    f.panel="terrain";f.setMode("dig");
    await p.row("fg-build-"+tool).act();
    expect([buildMode(f).name,b.building,b.tool]).toEqual(["Build",true,tool]);
    chooseMode(f,"World");
    expect([b.building,f.mode]).toEqual([false,"dig"]);
    buildMode(f).spots={};
  }
  // A streamed world has no Build. There the tool asks for a full copy, as until today.
  const copy=vi.fn();
  Object.assign(f,{stream:{editing:false},editStream:copy});
  await p.row("fg-build-room").act();
  expect(copy).toHaveBeenCalledOnce();
  expect(buildMode(f).name).toBe("World");
});

it("offers to turn the door only while the door is chosen, press after press",async()=>{
  const p=await buildPage(),{f,b,settled}=p;
  chooseMode(f,"Build");f.setMode("off","select");b.pick={index:0,light:false};b.highlight();
  expect(b.doorChosen).toBe(true);
  const door=()=>b.selectedBlock!.door??"+Z",was=door();
  b.wallTarget={index:0,wall:was,cut:-1};b.highlight();
  await p.row("fg-turn").act();await settled();
  expect(door()).not.toBe(was);
  expect(b.doorChosen).toBe(true);
  b.wallTarget={index:0,wall:was,cut:-1};b.highlight();
  expect(b.doorChosen).toBe(false);
  // Nor while a window beside it in the same wall is chosen.
  const s=structuredClone(b.state);s.blocks[0].openings=[{wall:door(),offset:-2000,width:800,sill:900,height:900}];
  b.apply(layout(s));b.pick={index:0,light:false};b.wallTarget={index:0,wall:door(),cut:0};b.highlight();
  expect(b.doorChosen).toBe(false);
  b.wallTarget=undefined;b.penFace.arm("Rectangle");
  expect(b.doorChosen).toBe(false);
});

it("asks how deep a drawn outline goes, and keeps it when its tool is pressed again",async()=>{
  const cutsWere=faceCuts.open,roundWere=roundShapes.open;
  faceCuts.open=roundShapes.open=true;
  try{
    const p=await buildPage(),{f,b,settled}=p;
    p.look(eye,wall);
    chooseMode(f,"Build");useTool(f,"Select",()=>{});b.pick={index:0,light:false};b.highlight();
    useTool(f,"Draw & pull",()=>{});b.penFace.arm("Rectangle");
    buildMode(f).request=undefined;
    p.send("pointerdown",[5.8,5.2,3.4],"touch",1);p.send("pointermove",[5.8,5.6,4],"touch",1);p.send("pointermove",[5.8,6,4.6],"touch",1);p.send("pointerup",[5.8,6,4.6],"touch",1);
    await settled();
    expect(b.penFace.drawn).toBeDefined();
    expect(buildMode(f).request).toBe("Draw & pull");
    useTool(f,"Draw & pull",()=>{});
    expect(b.penFace.drawn).toBeDefined();
    await p.row("fg-skin-draw-way-through").act();await settled();
    expect(b.state.blocks[0].cuts).toHaveLength(1);
    useTool(f,"Draw & pull",()=>{});
    expect(b.penFace.selected?.index).toBe(0);
    useTool(f,"Select",()=>{});
    expect(b.penFace.selected).toBeUndefined();
  }finally{faceCuts.open=cutsWere;roundShapes.open=roundWere;}
});

it("offers a real arch on the page of the shape, where the offer goes with its button",async()=>{
  const cutsWere=faceCuts.open,roundWere=roundShapes.open;
  faceCuts.open=roundShapes.open=true;
  try{
    const p=await buildPage(),{f,b,settled}=p,say=p.said;
    const s=structuredClone(b.state),step=[[0,0],[0,1500],[250,1500],[250,1750],[500,1750],[500,2000],[1500,2000],[1500,1750],[1750,1750],[1750,1500],[2000,1500],[2000,0]] as [number,number][];
    s.blocks[0].cuts=[{on:"+X",depth:-s.blocks[0].thickness,points:step.map(([x,y])=>[x+2000,y])}];
    b.apply(layout(s));
    chooseMode(f,"Build");useTool(f,"Draw & pull",()=>{});b.pick={index:0,light:false};b.penFace.select(b.state.blocks[0],0,0);
    expect(b.penFace.meant).toBeDefined();
    buildMode(f).request=undefined;say.mockClear();
    // Pressed, not pulled.
    const pressed=async()=>{b.penFace.select(b.state.blocks[0],0,0,new Vector3(5.8,5,3));(f as unknown as {building:number}).building=0;await f.end();};
    await pressed();
    expect(buildMode(f).request).toBe("Draw & pull");
    expect(say).not.toHaveBeenCalled();
    // In a headset, where the newest line takes the last one's place, no hint comes after it.
    (f as unknown as {offered:Set<string>}).offered.clear();
    const xr=vi.spyOn(f,"inXR","get").mockReturnValue(true);
    await pressed();
    expect(say.mock.lastCall?.[0]).toMatch(/looks like an arch/);
    await pressed();
    expect(say.mock.lastCall?.[0]).toMatch(/Drag a dot/);
    xr.mockRestore();say.mockClear();b.penFace.select(b.state.blocks[0],0,0);
    await p.row("fg-skin-draw-real").act();await settled();
    expect(b.penFace.meant).toBeUndefined();
    expect(say.mock.calls).toEqual([["Now it's a real arch."]]);
  }finally{faceCuts.open=cutsWere;roundShapes.open=roundWere;}
});

it("Curve stands beside Wall, and Edge and Point are offered only where they do something",async()=>{
  const {partFits,partTool,toolOn}=await import("../src/build-tools.js");
  const {f,b}=await buildPage(),say=vi.spyOn(f.kit.controls,"say");
  chooseMode(f,"Build");
  useTool(f,"Curve",()=>{});
  expect([b.tool,b.tracing,toolOn(f,"Curve"),toolOn(f,"Wall")]).toEqual(["wall",true,true,false]);
  useTool(f,"Wall",()=>{});
  expect([b.tool,b.tracing,toolOn(f,"Curve"),toolOn(f,"Wall")]).toEqual(["wall",false,false,true]);
  b.pick=null;
  expect([partFits(f,"Edge"),partFits(f,"Point")]).toEqual([true,true]);
  await f.change({...b.state,blocks:[...b.state.blocks,freeWall([0,5,20],[4,5,20],2500,200,"gray")]});
  f.setMode("off","select");b.pick={index:b.state.blocks.length-1,light:false};
  expect([partFits(f,"Face"),partFits(f,"Edge"),partFits(f,"Point")]).toEqual([true,false,false]);
  partTool(f,"Edge");
  expect(say.mock.lastCall?.[0]).toBe("A wall has only its ends to pull. Take Scale for them.");
  // A free wall has no doors yet: it stays chosen, and the tool stays as it was.
  useTool(f,"Doors & windows",()=>{});
  expect(say.mock.lastCall?.[0]).toBe("Only rooms take this for now.");
  expect(b.selectedBlock?.type).toBe("wall");
  b.pick=null;useTool(f,"Material",()=>{});
  expect(say.mock.lastCall?.[0]).toBe("Press the wall, floor or ceiling you want first.");
});

it("each tool in Build keeps its own thickness, which says where it ends, and outside it one number goes for all",async()=>{
  const {f,b,row}=await buildPage(),slider=()=>row("fg-tune-width").slider as {value():number;max():number;text():string};
  b.thickness=200;
  chooseMode(f,"Build");
  useTool(f,"Wall",()=>{});await row("fg-tune-width").act(String(slider().max()));
  expect([b.thickness,slider().text()]).toEqual([3000,"3 m, the most"]);
  useTool(f,"Floor",()=>{});expect(b.thickness).toBe(200);
  await row("fg-tune-width").act("250");expect([b.thickness,slider().text()]).toEqual([350,"0.35 m"]);
  useTool(f,"Curve",()=>{});expect([b.thickness,slider().text()]).toEqual([500,"0.5 m, the most"]);
  useTool(f,"Room",()=>{});expect([b.thickness,slider().max()]).toEqual([200,400]);
  useTool(f,"Wall",()=>{});expect(b.thickness).toBe(3000);
  // As thick as it was drawn, in a form that every reader takes.
  const thick=freeWall([0,5,20],[4,5,20],2500,3000,"gray");
  expect([thick.d,thick.thickness]).toEqual([3000,500]);
  expect(layout({...b.state,blocks:[...b.state.blocks,thick]}).blocks.at(-1)).toMatchObject({d:3000,thickness:500});
  chooseMode(f,"World");
  expect(b.thickness).toBe(200);
});
