import {afterEach,expect,it,vi} from "vitest";
import {Vector3} from "three";
import {prepareStroke} from "../src/voxel/stroke-job.js";
import {pieces} from "../src/library-models.js";
import {buildPage} from "./build-page.js";

vi.hoisted(()=>vi.stubGlobal("__buildMode",true));
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const ground=[-5,4,0];
async function phone(){
  const p=await buildPage();
  p.look([-5,25,1],ground);
  // No terrain triangles in this workerless page. Keep the editor, controls and history real.
  vi.spyOn(p.f,"hit").mockImplementation(()=>new Vector3(...ground));
  return p;
}

it("a pinch or a drag with a table in hand leaves no table and a tap places exactly one",async()=>{
  const {f,b,send}=await phone();
  f.view.active=true;
  f.placeModel(await pieces().find(p=>p.id==="table")!.load(),0,100);
  expect(f.placing).toBeDefined();
  const change=vi.spyOn(f,"change");
  send("pointerdown",ground,"touch");
  send("pointerdown",ground,"touch",2,50);
  send("pointerup",ground,"touch",2,70);
  send("pointerup",ground,"touch");
  send("pointerdown",ground,"touch");
  send("pointermove",ground,"touch",1,40);
  send("pointerup",ground,"touch",1,40);
  expect(change).not.toHaveBeenCalled();
  send("pointerdown",ground,"touch");
  expect(change).not.toHaveBeenCalled();
  send("pointerup",ground,"touch",1,3);
  await vi.waitFor(()=>expect(b.state.models?.[0]?.poses).toHaveLength(1));
  await f.undo();
  expect(b.state.models?.length??0).toBe(0);
});

it("pinching while choosing where to walk stays above the map until a tap",async()=>{
  const {f,send}=await phone();
  f.view.active=f.view.landing=true;
  const walk=vi.spyOn(f,"toggleView").mockImplementation(()=>{});
  send("pointerdown",ground,"touch");
  send("pointerdown",ground,"touch",2,50);
  send("pointerup",ground,"touch",2,60);
  send("pointerup",ground,"touch");
  expect(walk).not.toHaveBeenCalled();
  send("pointerdown",ground,"touch");
  send("pointerup",ground,"touch");
  expect(walk).toHaveBeenCalledOnce();
});

it.each(["pointerup","pointercancel"])("lifting the other thumb (%s) leaves the ground stroke alone",async type=>{
  const {f,send}=await phone();
  Object.assign((f as any).jobs,{prepare:prepareStroke});
  f.setMode("add");
  send("pointerdown",ground,"touch");
  expect(f).toHaveProperty("hand","mouse");
  const button={};
  send("pointerdown",ground,"touch",2,50,button);
  send(type,ground,"touch",2,50,button);
  expect(f).toHaveProperty("hand","mouse");
  send("pointerup",ground,"touch");
  await vi.waitFor(()=>expect(f.recipe().edits).toHaveLength(1));
  await f.undo();
  expect(f.recipe().edits).toHaveLength(0);
});

it.each(["lostpointercapture","visibilitychange"])("an interrupted stroke cannot trail after a call (%s)",async type=>{
  const {f,send,page}=await phone();
  f.setMode("add");
  send("pointerdown",ground,"touch");
  expect(f).toHaveProperty("hand","mouse");
  if(type==="visibilitychange"){
    Object.assign(document,{hidden:true});
    page.dispatchEvent(new Event(type));
    Object.assign(document,{hidden:false});
  }else send(type,ground,"touch");
  expect(f).toHaveProperty("hand",undefined);
  send("pointerup",ground,"touch");
  expect(f.recipe().edits).toHaveLength(0);
});
