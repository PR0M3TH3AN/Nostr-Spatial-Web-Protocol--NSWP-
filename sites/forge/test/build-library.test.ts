// The Library and the Build tab in one Forge.
import {afterEach,expect,it,vi} from "vitest";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);vi.stubGlobal("__forgeLibrary",true);vi.stubGlobal("__roomFittings",false);});
import * as T from "three";
import {buildMode,chooseMode} from "../src/build-mode.js";
import {rack,symbols,toolOn,useTool} from "../src/build-tools.js";
import {chosen} from "../src/delete-chosen.js";
import {ModelInHand} from "../src/model-in-hand.js";
import {inHand} from "../src/studio-return.js";
import {railGroups,releaseWord,toolLabels} from "../src/workspace.js";
import {assetId} from "../src/studio-assets.js";
import {lantern} from "../src/studio-model.js";
import {removeCopy} from "../src/remove-copy.js";
import {layout} from "../src/voxel/studio.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {buildPage,rooms} from "./build-page.js";
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const model=lantern(),hash=assetId(model);
const pose=(x:number,z=-3000)=>({x,y:4000,z,scale:100,yaw:0});
/** Two rooms, and three copies of one model in front of them. Build is open, with Select. */
async function page(){
  const p=await buildPage({...newRecipe(7),studio:layout({...rooms(),models:[{hash,model,poses:[pose(0),pose(2000),pose(4000)]}]})}),{f,b}=p;
  vi.spyOn(f.kit.controls,"run").mockImplementation(id=>{void p.row(id)?.act();return true;});
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  chooseMode(f,"Build");f.setMode("off","select");
  const take=()=>{const hand=new ModelInHand(f);expect(hand.take(model,100,true)).toBe(true);return hand;};
  const theirs=async(change:(s:typeof b.state)=>typeof b.state,own=false)=>
    expect(await f.accept(normalize({...f.recipe(),studio:layout(change(structuredClone(b.state)))}),()=>true,own)).toBe(true);
  return {...p,take,theirs};
}

it("the rack's Library is the one Library, says that it is open, and changes neither tool nor face",async()=>{
  const {f,b}=await page();
  expect(rack[0][1]).toContain("Library");
  expect(symbols.Library).toBe("Library");
  expect(railGroups[0][1]).toEqual(["Select","Clear","Library"]);
  expect(toolLabels.Room).toBe("Walls and rooms");
  b.pick={index:0,light:false};b.chooseFace({on:"-X",side:"in"});
  buildMode(f).page="Materials";
  const native=vi.fn();
  useTool(f,"Library",native);
  expect(native.mock.calls).toEqual([["Library"]]);
  expect([b.tool,b.chosenFace,buildMode(f).page]).toEqual(["select",{on:"-X",side:"in"},"Materials"]);
  expect([toolOn(f,"Library"),toolOn(f,"Material")]).toEqual([false,true]);
  f.library={active:true} as never;
  expect(rack.flatMap(([,names])=>(names as readonly any[]).filter(n=>toolOn(f,n)))).toEqual(["Library"]);
});

it("a press on a model chooses it, but drawing on a face and fitting a door go first",async()=>{
  const {f,b}=await page();
  const o=new T.Vector3(2,5.6,-6),d=new T.Vector3(0,-.3,1).normalize(),far=new T.Vector3(2,4,-1);
  const at=new T.Vector3(2,4.3,-3);
  vi.spyOn(b.models!,"pick").mockReturnValue({hash,copy:1,at} as never);
  expect(b.aim(o,d,far,false)).toBeTruthy();
  f.begin(at.clone(),"mouse");
  expect(b.copy).toEqual({hash,copy:1});
  expect(chosen(f)).toEqual({name:"model"});
  const pick=vi.mocked(b.models!.pick);
  pick.mockClear();
  b.pick={index:0,light:false};
  b.fitOpening={id:"passage",hint:""} as never;
  b.aim(o,d,far,false);
  expect(pick).not.toHaveBeenCalled();
  b.fitOpening=undefined;
  b.penFace.mode="draw" as never;
  b.aim(o,d,far,false);
  expect(pick).not.toHaveBeenCalled();
});

it.each(["wall","select"] as const)("puts a model down in Build, and %s with what was chosen is there again afterwards",async tool=>{
  const p=await page(),{f,b}=p;
  f.setMode("off",tool);
  if(tool==="select"){b.pick={index:1,light:false};b.highlight();}
  p.take();
  expect(chosen(f)).toBeUndefined();
  f.begin(new T.Vector3(6,4,-3),"mouse");
  await vi.waitFor(()=>expect(b.state.models![0].poses).toHaveLength(4));await p.settled();
  // Still in hand for the next copy. A second one from the Library changes nothing about what waits.
  expect(f.modelInHand!.held).toBe(true);
  p.take();
  p.key("Escape");
  expect([f.placing,f.modelInHand!.held,b.building,b.tool]).toEqual([undefined,false,true,tool]);
  expect(b.selectedBlock?.x).toBe(tool==="select"?6000:undefined);
});

it("Pan puts the model away first, and only then the tool",async()=>{
  const p=await page(),{f,b}=p;
  expect(releaseWord(f)).toBe("Pan");
  f.setMode("off","floor");p.take();
  useTool(f,"Pan",()=>{});
  expect([f.placing,b.tool]).toEqual([undefined,"floor"]);
  useTool(f,"Pan",()=>{});
  expect(b.tool).toBeNull();
  // In World nothing waits: there it is put away as ever.
  chooseMode(f,"World");f.setMode("dig");p.take();
  p.key("Escape");
  expect([f.placing,f.mode,b.tool]).toEqual([undefined,"off",null]);
});

it("closes Studio as Build does, and its tool waits behind the model",async()=>{
  const p=await page(),{f,b}=p;
  b.pick={index:1,light:false};b.highlight();
  chooseMode(f,"Studio");f.panel="studio";
  p.take();
  expect([f.panel==="studio",buildMode(f).name,b.tool,!!f.placing]).toEqual([false,"Build","select",true]);
  expect(chosen(f)).toBeUndefined();
  p.key("Escape");
  expect([f.placing,f.modelInHand!.held,b.selectedBlock?.x]).toEqual([undefined,false,6000]);
});

it("a tool of Build puts the model in hand away",async()=>{
  const p=await page(),{f}=p,hand=p.take();
  buildMode(f).select("Face","Openings");
  expect([f.placing,hand.held]).toEqual([undefined,false]);
});

it("a chosen model stays the chosen one after others' edits, or nothing is",async()=>{
  const {b,theirs}=await page();
  b.copy={hash,copy:1};
  await theirs(s=>({...s,...removeCopy(s,hash,0)}));
  expect(b.selectedCopy?.x).toBe(2000);
  await theirs(s=>{s.lights=[{x:0,y:6000,z:0,power:30,range:8000,color:0xffcc88}];return s;});
  expect(b.selectedCopy?.x).toBe(2000);
  // The very one goes: its neighbor is not chosen instead.
  await theirs(s=>({...s,...removeCopy(s,hash,0)}));
  expect(b.state.models![0].poses.map(q=>q.x)).toEqual([4000]);
  expect(b.copy).toBeUndefined();
});

it("somebody else moves the chosen model: nothing is chosen",async()=>{
  const {b,theirs}=await page();
  b.copy={hash,copy:1};
  await theirs(s=>{s.models![0].poses[1].x=2500;return s;});
  expect(b.copy).toBeUndefined();
});

it("a chosen model goes along between World and Build and through a change of view",async()=>{
  const {f,b}=await page();
  b.copy={hash,copy:2};b.highlight();
  chooseMode(f,"World");chooseMode(f,"Build");
  expect([b.tool,b.selectedCopy?.x]).toEqual(["select",4000]);
  const again=inHand(f);
  b.copy=undefined;again();
  expect(b.selectedCopy?.x).toBe(4000);
});

it("a change of view gives a model in hand back, turned as it was",async()=>{
  const p=await page(),{f}=p,hand=p.take();
  hand.turnBy(45);
  const yaw=f.placing!.yaw,again=inHand(f);
  hand.drop();f.placing=undefined;
  again();
  expect([hand.held,f.placing!.yaw]).toEqual([true,yaw]);
});
