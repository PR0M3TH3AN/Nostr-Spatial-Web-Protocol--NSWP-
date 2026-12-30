import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {buildPage,room} from "./build-page.js";
import {newRecipe,normalize} from "../src/voxel/recipe.js";
import {studio,specimenKey,type Studio} from "../src/voxel/studio.js";
import {seat} from "../src/agent-camp.js";
import {table} from "../src/furniture-models.js";
import {lantern,type Model} from "../src/studio-model.js";
import {readModel,writeModel} from "../src/studio-file.js";
import {assetId} from "../src/studio-assets.js";
import {site} from "../src/fx-data.js";
import {selection} from "../src/transform-selection.js";
import {chosen} from "../src/delete-chosen.js";
import {canDuplicate} from "../src/duplicate-chosen.js";
import {ChrBadges} from "../src/character-badges.js";
vi.hoisted(()=>{for(const name of ["__readSurveyVan","__surveyVan","__forgeLibrary","__forgeCast","__treeGenWrite"])vi.stubGlobal(name,true);});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

const asset=(model:Model)=>({hash:assetId(model),model,poses:[{x:0,y:0,z:0,yaw:0,scale:100}]});
const rows={
  imported:{models:[asset(readModel(writeModel(lantern(),"Imported lantern")).model)]}, Library:{models:[asset(seat)]}, furniture:{models:[asset(table())]},
  van:{vans:[{x:0,y:0,z:0,yaw:0}]},
  building:{blocks:[{...room(0),y:0}]},
  lamp:{lights:[{x:0,y:2000,z:0,color:0xffffff,power:50,range:8000}]},
  effect:{effects:[site("Crate")]},
  plant:{plants:[{kind:"treeA",x:0,z:0,form:{fixed:1}}]},
  mark:{marks:[{kind:"grass",radius:1000,points:[[10000,0,0]]},{kind:"road",radius:1500,points:[[-2000,0,0],[2000,0,0]],road:{surface:"asphalt",line:"Solid",walk:0}}]},
  sign:{signs:[{id:"0123456789ab",x:0,y:1000,z:0,yaw:0,tilt:0,width:1000,color:0,text:"Hi",next:"",font:"serif",style:"Plaque",action:"none",channel:1}]},
} satisfies Record<string,Partial<Studio>>;
type Kind=keyof typeof rows;
async function page(kind:Kind){
  const t=await buildPage(normalize({...newRecipe(7),terrain:{baseMm:0,heightMm:0},studio:{...studio(),...rows[kind]}}));
  const {f,b}=t;
  b.soil=()=>0; // buildPage supplies no ground triangles. The recipe is flat at zero.
  vi.stubGlobal("matchMedia",()=>({matches:false,addEventListener(){}}));
  Object.defineProperty(f.view,"active",{value:true,writable:true,configurable:true});
  const pick=()=>{
    f.setMode("off",kind==="plant"?"plant":kind==="mark"?"land":kind==="sign"?"sign":kind==="effect"?"effect":"select");
    switch(kind){
      case "plant":b.pickPlant=false;b.specimen=specimenKey(b.state.plants![0]);break;
      case "effect":f.fx.selected=0;break;
      case "mark":b.layer="road";b.resumeRoad(1);break;
      case "sign":f.displays.selected=b.state.signs![0].id;break;
      case "lamp":case "building":b.pick={index:0,light:kind==="lamp"};break;
      default:b.copy={hash:kind==="van"?"van":b.state.models![0].hash,copy:0};
    }
  };
  pick();
  return {...t,pick};
}

it.each(Object.keys(rows) as Kind[])("%s selection, move, turn, size, copy, delete and history",async kind=>{
  const {b,f,pick,row,settled}=await page(kind);
  const read=()=>structuredClone(b.state[Object.keys(rows[kind])[0] as keyof Studio]);
  async function step(act:()=>unknown){
    const start=read();
    await act();
    await vi.waitFor(()=>expect(read()).not.toEqual(start));
    await settled();
    const changed=read();
    if(kind==="mark")expect(b.state.marks?.[0]).toEqual(rows.mark.marks[0]);
    await f.undo();await settled();expect(read()).toEqual(start);
    await f.redo();await settled();expect(read()).toEqual(changed);
    await f.undo();await settled();pick();
  }
  for(const [op,by,axis] of [["x",500,"x"],["turn",15,"r"],["size",1.1,"s"]] as const){
    const s=selection(f)!;
    const supported=!(kind==="lamp"&&op==="turn"||kind==="van"&&op==="size");
    expect(s?.axes.includes(axis),kind+" "+op).toBe(supported);
    if(supported)await step(()=>s.commit(op,by));
  }
  const copy=canDuplicate(f);
  expect(copy).toBe("models" in rows[kind]);
  if(copy)await step(async()=>{await row("forge-duplicate").act();f.begin(new T.Vector3(4,0,0),"mouse");});
  expect(chosen(f)).toBeDefined();
  await step(()=>row("forge-delete").act());
});

it("Escape returns to the source of a duplicate",async()=>{
  const {b,row,key,f}=await page("Library");
  const source={...b.copy};
  await row("forge-duplicate").act();expect(f.placing).toBeDefined();
  key("Escape");expect(f.placing).toBeUndefined();
  expect(b.tool).toBe("select");expect(b.copy).toEqual(source);
});
it("a placement replaces the stale tap instruction and keeps repeat placement",async()=>{
  const {b,row,f,said,settled}=await page("Library");
  vi.stubGlobal("matchMedia",()=>({matches:true}));
  await row("forge-duplicate").act();
  expect(said.mock.lastCall?.[0]).toMatch(/Tap to put/);
  f.begin(new T.Vector3(3,0,0),"mouse");
  await vi.waitFor(()=>expect(b.state.models![0].poses).toHaveLength(2));
  await settled();
  expect(said.mock.lastCall?.[0]).toMatch(/placed/i);
  expect(f.placing).toBeDefined();
});
it("Shift held at press gives the arrow priority over map orbit",async()=>{
  const {f,look,send}=await page("Library");
  look([0,3,6],[0,0,0]);f.setTransformTool("move");
  const h=f.handles;
  expect(h.visible).toBe(true);
  const p=h.source!.center.clone();p.x+=h.root.children[0].scale.x*.75;
  send("pointerdown",p.toArray(),"mouse",1,0,undefined,true);
  expect(h.dragging).toBe(true);h.cancel();
});
it("Edit copy discloses how many placements saving over the model affects",async()=>{
  const {row,b,f,settled}=await page("Library");
  const label=row("fg-model-edit").label as ()=>string;
  expect(label()).toMatch(/1 copy/);
  const s=structuredClone(b.state),poses=s.models![0].poses;
  poses.push({...poses[0],x:3000});
  await f.change(s);await settled();
  expect(label()).toMatch(/all 2 copies/);
});
it.each([false,true])("a selected pin clears the projected grips, XR %s",async xr=>{
  const {f,look}=await page("Library");
  look([0,60,0],[0,0,0]);
  const camera=f.editorCamera!,badges=new ChrBadges(f.group);
  const picture={width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray(4)})})} as HTMLCanvasElement;
  const span=60*(xr?.085:.165/camera.projectionMatrix.elements[5]);
  f.handles.show(selection(f),camera,xr);
  badges.update([{id:1,chosen:true,x:0,y:0,z:0,tall:1,picture}],camera,f.handles.clearance);
  const pin=f.group.children.find(p=>p.name==="Character pin")!;
  expect(pin.position.length()).toBeGreaterThan(1.4*span);
  const center=pin.position.clone().addScaledVector(new T.Vector3().setFromMatrixColumn(camera.matrixWorld,1),pin.scale.y-.5*pin.scale.x);
  const eye=f.group.worldToLocal(camera.position.clone());
  expect(badges.hit(eye,center.sub(eye).normalize())).toBe(1);
});
it("distinguishes a single room from a shared finish",async()=>{
  const {row}=await page("building");
  expect((row("fg-size").label as ()=>string)()).toMatch(/this room/i);
  await row("fg-coat-link-edit").act();
  expect((row("fg-mat-slot").label as ()=>string)()).toMatch(/shared/i);
});

it("after placing an imported duplicate, release restores the original through Undo and Redo",async()=>{
  const {f,b,settled,row}=await page("imported");
  const original={...b.copy};
  await row("forge-duplicate").act();
  f.begin(new T.Vector3(4,0,0),"mouse");
  await vi.waitFor(()=>expect(b.state.models![0].poses).toHaveLength(2));
  await settled();
  await row("fg-release").act();
  expect(b.copy).toEqual(original);
  await f.undo();await settled();
  expect(b.state.models![0].poses).toHaveLength(1);
  expect(b.copy).toEqual(original);
  await f.redo();await settled();
  expect(b.state.models![0].poses).toHaveLength(2);
  expect(b.copy).toEqual(original);
});
