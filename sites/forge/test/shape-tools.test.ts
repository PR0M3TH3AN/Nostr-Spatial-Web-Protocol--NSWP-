import {Vector3} from "three";
import {afterEach,expect,it,vi} from "vitest";
import {armRecent,buildArmActions} from "../src/build-arm.js";
import {buildMode,chooseMode} from "../src/build-mode.js";
import {rack,recent,reuse,stepGrid,tabName,toolOn,useTool} from "../src/build-tools.js";
import {copyChosen} from "../src/shape-tools.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {middleOf,standing} from "../src/voxel/shape-edit.js";
import {shapeKinds} from "../src/voxel/free-shapes.js";
import {layout,studio,type Block} from "../src/voxel/studio.js";
import {selection} from "../src/transform-selection.js";
import {buildPage} from "./build-page.js";
vi.hoisted(()=>{vi.stubGlobal("__buildMode",true);vi.stubGlobal("__freeShapes",true);});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const floor:Block={type:"floor",x:-20000,y:3800,z:-20000,w:40000,h:200,d:40000,thickness:200,finish:"gray"};
async function page(...blocks:Block[]){
  const p=await buildPage({...newRecipe(7),studio:layout({...studio(),blocks:[floor,...blocks]})});
  p.look([0,14,16],[0,4,0]);
  chooseMode(p.f,"Build");
  const drag=async(from:number[],to:number[])=>{
    p.send("pointermove",from);p.send("pointerdown",from);p.send("pointermove",to);p.send("pointerup",to);
    await p.settled();await new Promise(r=>setTimeout(r));
  };
  const last=()=>p.b.state.blocks.at(-1)!,count=()=>p.b.state.blocks.length;
  const act=async(id:string,value?:string)=>{const r=p.row(id);expect(r,id).toBeTruthy();expect(!!(r.hidden as ()=>boolean)?.(),id+" hidden").toBe(false);await r.act(value);await p.settled();};
  const choose=(index:number)=>{p.f.setMode("off","select");p.b.pick={index,light:false};p.b.highlight();};
  return {...p,drag,last,count,act,choose};
}
const wedge:Block={type:"shape",x:-1000,y:4000,z:-1000,w:2000,h:2000,d:2000,thickness:200,finish:"gray",shape:{v:1,kind:"wedge"}};

it("draws every shape with one drag, keeps the tool, and one Undo takes one away",async()=>{
  // Above every hill of this world.
  const {f,b,look,act,drag,last,count}=await page({...floor,y:9800});
  look([0,20,16],[0,10,0]);
  expect(rack.flatMap(([,names])=>[...names])).toContain("Shapes");
  useTool(f,"Shapes",()=>{});
  expect(toolOn(f,"Shapes")).toBe(true);
  for(const [i,kind] of shapeKinds.entries()){
    b.pick=null;
    await act("fg-shape-kind-"+kind);
    await drag([-6+4*i,10,0],[-3+4*i,10,2]);
    expect(count()).toBe(3+i);
    expect(last()).toMatchObject({type:"shape",y:10000,h:2000,shape:{kind}});
    expect([last().w,last().d]).toEqual([3000,2000]);
    expect(b.tool).toBe("shape");
    expect(b.pick?.index).toBe(2+i);
  }
  for(let i=4;i>0;i--){await f.undo();expect(count()).toBe(1+i);}
});
it("pulls a side and the top, with the far side held",async()=>{
  const {b,send,settled,last,choose}=await page({...wedge,shape:{v:1,kind:"block"}});
  choose(1);
  b.handles.show(b.selectedBlock,1);
  const from=[1,5,0];
  send("pointermove",from);send("pointerdown",from);send("pointermove",[2,5,0]);send("pointerup",[2,5,0]);
  await settled();
  expect(last().x).toBe(-1000);
  expect(last().w).toBeGreaterThan(2500);
  expect([last().h,last().d,last().y]).toEqual([2000,2000,4000]);
});
it("leans on its rings and by numbers, in one step each",async()=>{
  const {f,b,act,last,choose}=await page(wedge);
  choose(1);
  const s=selection(f)!;
  expect(s.axes).toBe("xyzrsuv");
  s.lean!.preview("z",30);
  expect(b.preview.mesh.visible).toBe(true);
  s.lean!.commit("z",30);
  await vi.waitFor(()=>expect(last().shape!.lean).toEqual([0,3000]));
  await act("fg-shape-lean-x","-15");
  expect(last().shape!.lean).toEqual([34500,3000]);
  await f.undo();await f.undo();
  expect(last()).toEqual(wedge);
});
it("lies down on a leaning side, stays off itself, and is then put away",async()=>{
  const {f,b,act,drag,last,choose}=await page({...wedge,x:3000,w:4000},{...wedge,x:-6000,shape:{v:1,kind:"block"}});
  choose(2);
  await act("fg-shape-lay");
  expect(b.shapeHint).toMatch(/its foot goes there/);
  const refused=f.refused.n;
  await drag([-5,6,0],[-5,6,0]);
  expect(f.refused.n).toBe(refused+1);
  // Halfway up the slope of the wedge.
  await drag([5,5,0],[5,5,0]);
  const up=new Vector3(0,1,0).applyQuaternion(standing(last())),n=new Vector3(-1,2,0).normalize();
  expect(up.distanceTo(n)).toBeLessThan(.01);
  expect(middleOf(last()).sub(new Vector3(5000,5000,0)).dot(n)).toBeCloseTo(1000,-2);
  expect(b.shapeAct).toBeUndefined();
});
it("cuts along a line that is drawn, keeps the other side on asking, and undoes",async()=>{
  const {f,b,look,act,drag,last,choose}=await page({...wedge,shape:{v:1,kind:"block"}});
  look([0,5,9],[0,5,0]);
  choose(1);
  await act("fg-shape-cut");
  await drag([.5,5.9,1],[.5,4.1,1]);
  expect(last().shape!.cuts).toHaveLength(1);
  const [{at,way}]=last().shape!.cuts!;
  expect(at[0]).toBeCloseTo(500,-1);
  expect(way[0]).toBeGreaterThan(990);
  await act("fg-shape-cut-other");
  expect(last().shape!.cuts![0]!.way[0]).toBeLessThan(-990);
  await act("fg-shape-cut-remove");
  expect(last().shape!.cuts).toBeUndefined();
  for(let i=0;i<3;i++)await f.undo();
  expect(last().shape).toEqual({v:1,kind:"block"});
  expect(b.shapeAct).toBeUndefined();
});
it("changes an arch, and puts a material on one side or on all",async()=>{
  const {act,last,choose}=await page({...wedge,w:4000,h:3000,shape:{v:1,kind:"block"}});
  choose(1);
  await act("fg-shape-kind-arch");
  await act("fg-shape-top-pointed");
  await act("fg-shape-over-band");
  expect(last().shape).toMatchObject({kind:"arch",crown:"pointed"});
  expect(last().shape!.fill).toBeUndefined();
  await act("fg-shape-top-flat");
  await act("fg-shape-top-round");
  expect(last().shape!.rise).toBeGreaterThan(50);
  await act("fg-shape-side-in");await act("fg-shape-look-tile");
  expect(last().shape!.skins!.map(k=>k.on)).toEqual(["in"]);
  await act("fg-shape-side-all");await act("fg-shape-look-stone");
  expect(last().shape!.skins!.map(k=>k.on)).toEqual(["side","top","bottom","in","cut"]);
  await act("fg-shape-look-none");
  expect(last().shape!.skins).toBeUndefined();
  await act("fg-shape-kind-cylinder");await act("fg-shape-column");
  expect(last().shape).toMatchObject({kind:"cylinder",base:250,cap:250});
});
it("the strip has the four shapes, and a press takes one in hand",async()=>{
  const {f,b}=await page(floor);
  expect(tabName("Pieces")).toBe("Shapes");
  expect(recent(f,"Pieces")).toEqual(["Block","Wedge","Cylinder","Arch"]);
  reuse(f,"Pieces","Wedge",()=>{},()=>{});
  expect([b.tool,b.shapeKind]).toEqual(["shape","wedge"]);
});
it("a copy of a copy goes as far once more, until something else is chosen",async()=>{
  const {f,b,last,count,choose}=await page(wedge);
  choose(1);
  await copyChosen(f,{z:1500});await copyChosen(f);await copyChosen(f);
  expect(count()).toBe(5);
  expect(b.state.blocks.slice(1).map(p=>p.z-wedge.z)).toEqual([0,1500,3000,4500]);
  choose(1);await copyChosen(f);
  expect([last().z,last().x>=wedge.x+wedge.w]).toEqual([wedge.z,true]);
});
it("the grid goes down to 5 cm on one key, and then it is off",()=>{
  const b={free:false,snap:500},seen=[];
  for(let i=0;i<5;i++){stepGrid(b,-1);seen.push(b.free?0:b.snap);}
  expect(seen).toEqual([250,100,50,0,0]);
  for(let i=0;i<7;i++)stepGrid(b,1);
  expect(b).toEqual({free:false,snap:2000});
});
it("Copy stands a second one beside it, and Ctrl leaves the first where it was",async()=>{
  const {f,b,act,last,count,choose}=await page(wedge);
  choose(1);
  await act("fg-shape-copy");
  expect(count()).toBe(3);
  expect(b.pick!.index).toBe(2);
  expect(last().x).toBeGreaterThanOrEqual(wedge.x+wedge.w);
  choose(1);
  b.copying=true;
  selection(f)!.commit("y",3000);
  await vi.waitFor(()=>expect(count()).toBe(4));
  expect(last().y).toBe(7000);
  expect(b.state.blocks[1]).toEqual(wedge);
  b.copying=false;
  choose(1);selection(f)!.commit("y",1000);
  await vi.waitFor(()=>expect(b.state.blocks[1]!.y).toBe(5000));
  expect(count()).toBe(4);
});

it("explains drawing and how to pull the new piece without choosing it again",async()=>{
  const {f,b,look,drag,last}=await page({...floor,y:9800});
  look([0,20,16],[0,10,0]);
  useTool(f,"Shapes",()=>{});
  expect(b.shapeHint).toMatch(/Drag.*block/i);
  await drag([-1,10,0],[1,10,2]);
  expect(b.shapeHint).toMatch(/Select.*pull/i);
  useTool(f,"Select",()=>{});
  expect(b.selectedBlock).toBe(last());
  expect(b.handles.mesh.visible).toBe(true);
  expect(b.shapeHint).toMatch(/dot.*lean/i);
});
it("a copy is ready to move, never armed to draw over it or cut it",async()=>{
  const {f,b,act,choose,last,count}=await page(wedge);
  choose(1);
  useTool(f,"Shapes",()=>{});
  await act("fg-shape-copy");
  expect(b.selectedBlock).toBe(last());
  expect(b.tool).toBe("select");
  await act("fg-shape-cut");
  expect(b.shapeHint).toMatch(/center stays/);
  await copyChosen(f); // Ctrl+D
  expect(b.shapeAct).toBeUndefined();
  expect(b.selectedBlock).toBe(last());
  await f.undo();expect(count()).toBe(3);
  await f.undo();expect(count()).toBe(2);
});

it("the wrist gives all four shortcuts and Arch draws with a single press",async()=>{
  const {f,b}=await page();
  buildMode(f).recent="Pieces";
  const labels=new Map<string,string>();
  armRecent(f,(id,name)=>labels.set(id,name),839,0,345);
  expect(labels.get("act:arm-b-use3")).toBe("Arch");
  const rows=buildArmActions(f,()=>{},()=>{},()=>false);
  await rows.find(r=>r.id==="arm-b-use3")!.act();
  expect([b.tool,b.shapeKind]).toEqual(["shape","arch"]);
});
