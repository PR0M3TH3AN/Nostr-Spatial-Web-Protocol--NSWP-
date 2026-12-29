import { expect, it, vi } from "vitest";
import { numberGesture, studioSlider } from "../src/studio-controls.js";
import { studioPanel } from "../src/studio-panel.js";
import type { UiAction, UiItemView } from "nswp-sdk/ui";
import * as T from "three";
import { createControls } from "nswp-sdk/three";
import { Forge } from "../src/forge.js";
import { made } from "./workshop-page.js";
import { studioKey } from "../src/studio-keys.js";
import { rows } from "../src/studio-tree.js";
import { Workbench } from "../src/studio-bench.js";
import { cage } from "../src/studio-cage.js";
import { decodeDraft } from "../src/studio-model.js";
vi.hoisted(()=>{vi.stubGlobal("__studioSelect",true);vi.stubGlobal("__roomFittings",false);});

// Same workbench entry points as the author's tests. Never invoke hidden rows.
function model(){
  const f={panel:"studio",inXR:false,studioShell:true,headset:new EventTarget(),group:new T.Group(),
    view:{active:true},editorCamera:new T.PerspectiveCamera(),blockout:{state:{blocks:[],lights:[]}},
    warning:(s:string)=>{throw Error(s)},refuse:(s:string)=>{throw Error(s)}};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){}}};
  const b=new Workbench(f as never,kit as never), actions=new Map<string,UiAction>();
  b.actions(a=>actions.set(a.id,a));
  b.frame();
  const row=(key:string)=>actions.get("fg-studio-"+key)!;
  function press(key:string,value?:string){
    const a=row(key);
    expect(a,key).toBeDefined();
    expect(a.hidden?.(),key).not.toBe(true);
    a.act(value as never);
  }
  press("new");
  const d=b.draft, e=b.edit;
  d.transform({x:0,y:100,z:0,width:200,height:200,depth:200,yaw:0});
  b.update();
  b.look("front");
  const mesh=b.view!.parts.meshes[0];
  function ray(x=0,y=0) {
    const at=(z:number)=>mesh.localToWorld(new T.Vector3(x,y,z));
    return new T.Raycaster(at(3),at(0).sub(at(3)).normalize());
  }
  return {b,d,e,mesh,ray,press,row,state:()=>e.command({action:"status"}),bytes:()=>JSON.stringify(d.model),
    undo:(redo=false)=>{d.history(redo);b.update();}};
}

it("cancelling the trigger on a different face preserves Redo of the last geometry edit",()=>{
  const {b,e,ray,press,state,undo,bytes}=model();
  press("mesh-Face");
  press("mesh-Extrude");
  const raised=bytes();
  undo();
  expect(state().selected).toEqual([0]);
  expect(bytes()).not.toBe(raised);
  expect(b.pick(ray(),-1)).toBe(true);
  expect(e.active(-1)).toBe(true);
  e.move(-1,ray(.05).ray,false);
  e.end(-1,true);
  const after=state().selected;
  undo(true);
  expect.soft(after).toEqual([0]);
  expect(bytes()===raised,"redo restores extruded bytes").toBe(true);
});

it("a protected face cannot be discarded by Reset mesh while locked",()=>{
  const {d,press,row,state,bytes}=model();
  press("mesh-Face");
  press("mesh-Extrude");
  press("mesh-select-lock");
  const raised=bytes();
  expect(state().lockedPoints).toHaveLength(4);
  if (!row("mesh-reset").hidden?.()) press("mesh-reset");
  expect(bytes()===raised,"retained the raised face").toBe(true);
  expect(cage(d.part.shape,d.part.edits).faces).toHaveLength(10);
});

it("an opaque part in front blocks solid picking of the part behind it",()=>{
  const {d,b,e,ray,mesh,press,state,bytes}=model();
  d.add("Box");
  d.transform({x:0,y:100,z:240,width:220,height:220,depth:100,yaw:0});
  d.index=0;
  b.update();
  press("mesh-Face");
  const r=ray(),front=b.view!.parts.meshes[1];
  b.view!.parts.group.updateWorldMatrix(true,true);
  const hits=r.intersectObjects([mesh,front],false);
  expect(front.visible).toBe(true);
  expect(front.material.transparent).toBe(false);
  expect(hits[0].object).toBe(front);
  expect(hits.some(h=>h.object===mesh)).toBe(true);
  expect(state().through).toBe(false);
  const original=bytes();
  b.pick(r,4);
  e.move(4,ray(.1).ray,false);
  e.end(4);
  expect(decodeDraft(bytes())).toEqual(d.model);
  expect(bytes()===original,"drag left the occluded box intact").toBe(true);
});

function twoParts(){
  const m=model();
  m.d.add("Box");
  m.b.update();
  const c=createControls({title:"Forge"});
  c.addSection({id:"forge",label:"Editor"});
  // tools.ts 1319–1329. No XR page filters or slider helpers on these buttons at desk.
  m.b.actions(a=>c.add({...a,section:"forge"}));
  return {...m,c};
}

it.each(["none","lock","all","single"])("Delete in Face mode after %s never removes the whole part",async(op)=>{
  const {d,c,press,state,bytes}=twoParts();
  press("mesh-Face");
  if(op!=="single")press("mesh-select-"+op);
  expect(state().mode).toBe("Face");
  const before=bytes();
  const k=studioKey({code:"Delete",shiftKey:false,ctrlKey:false,metaKey:false,altKey:false})!;
  if(!("rows" in k))throw Error("Missing key");
  k.rows.some(id=>c.run(id)); // studio-keys.ts:54
  await new Promise(done=>setTimeout(done,0));
  expect(d.model.parts.length).toBe(2);
  if(op==="single")expect(cage(d.part.shape,d.part.edits).faces).toHaveLength(5);
  if(op==="none"||op==="lock")expect(bytes()).toBe(before);
});

it("one Undo after choosing another part in the tree restores the old part and its selection",async()=>{
  const {d,b,press,state,undo}=twoParts();
  press("mesh-Face");press("mesh-select-all");
  const before=[d.part.id,state().mode,state().selected];
  const other=rows(d.model).find(r=>r.kind==="part"&&r.part?.id!==d.part.id)!;
  // The shell now delegates the entire transition to this synchronous handler.
  b.pickRow(other);
  await new Promise(done=>setTimeout(done,0));
  expect(state().mode).toBe("Object");
  expect(d.part.id).toBe(other.part!.id);
  undo();
  expect([d.part.id,state().mode,state().selected]).toEqual(before);
});

it("a point visible on the back of a see-through plane can be picked from there",()=>{
  const {b,d,press,state}=model();
  d.add("Plane");b.update();
  press("mesh-Vertex");
  press("mesh-select-through");press("mesh-select-none");
  const part=b.view!.parts.meshes[d.index];
  const from=part.localToWorld(new T.Vector3(.49,.49,-2));
  const to=part.localToWorld(new T.Vector3(.49,.49,0));
  const r=new T.Raycaster(from,to.sub(from).normalize());
  b.view!.parts.group.updateWorldMatrix(true,true);
  const seen=r.intersectObjects(b.edit.root.children,false).some(h=>
    (h.object as T.Mesh).isMesh&&h.object.visible&&(h.object as T.Mesh<T.BufferGeometry,T.Material>).material.side===T.DoubleSide);
  expect(seen,"the visible ghost is under the ray").toBe(true);
  b.pick(r,-1);b.edit.end(-1);
  expect(state().selected).toEqual([2]);
});

it("Undo of an inset after adjusting the finish does not also remove the finish",()=>{
  const {d,e,press,row,undo}=model();
  press("mesh-Face");
  press("mesh-Inset");
  const finish=d.part.finish;
  expect(row("pick-finish").hidden?.()).not.toBe(true);
  press("pick-finish",finish==="Enamel"?"0":"1");
  const changed=d.part.finish;
  expect(changed).not.toBe(finish);
  if(!e.tool)return; // Disarming a stale tool on a finish change also fixes this.
  press("mesh-step","19");
  expect(d.part.edits!.at(-1)?.[2]).toBe(20);
  undo();
  expect(d.part.finish).toBe(changed);
});

function workshop(b:Workbench) {
  const t=made();
  const page=Forge.prototype.workshopPage.call({bench:b,handles:{dragging:false},blockout:{}} as never);
  t.page.studioMesh=page.studioMesh;
  return t;
}

it("a queued Workshop extrude for one model cannot change its replacement",async()=>{
  const {b,d,press,bytes}=model(), t=workshop(b);
  press("mesh-Face");
  const line=d.line, part=d.part.id;
  let go=()=>{};
  t.wait(new Promise<void>(done=>{go=done;}));
  const pending=t.build("lighting",[{do:"place",kind:"light",set:{x:0,y:6,z:2}}]);
  await Promise.resolve();
  const cmd=t.run("studio_mesh",{action:"extrude",value:10,id:"old"});
  press("new");
  press("mesh-Face");
  expect(d.line).not.toBe(line);
  expect(d.part.id).toBe(part);
  const replacement=bytes();
  go();
  expect((await pending).ok).toBe(true);
  const result=await cmd;
  expect(bytes()===replacement,JSON.stringify(result)).toBe(true);
});

it("control: busy drag refused, duplicate command applied once, round trip and history intact",async()=>{
  const {b,d,press,bytes,undo,state,ray}=model(), t=workshop(b);
  press("mesh-Face");
  b.pick(ray(),-1);
  expect(b.edit.active(-1)).toBe(true);
  const send=(action:string,params:object={})=>t.run("studio_mesh",{action,id:action,...params});
  expect((await send("all")).ok).toBe(false);
  b.edit.end(-1);
  expect((await send("pick",{ids:[0,2]})).ok).toBe(true);
  const before=bytes();
  const run=()=>send("extrude",{value:10});
  expect((await run()).ok).toBe(true);
  const after=bytes();
  expect(before).not.toBe(after);
  expect(decodeDraft(after)).toEqual(d.model);
  expect((await run()).ok).toBe(true);
  expect(bytes()).toBe(after);
  undo();
  expect(bytes()).toBe(before);
  expect(state().selected).toEqual([0,2]);
  undo(true);
  expect(bytes()).toBe(after);
});

it.each(["pick-part","prev","next"])("the %s control can undo the entire part switch",key=>{
  const {d,press,state,undo}=twoParts();
  press("mesh-Face");press("mesh-select-all");
  const before=state(),part=d.part;
  press(key,"0");
  expect(d.part).not.toBe(part);
  undo();
  expect(d.part).toBe(part);
  expect(state()).toEqual(before);
});

it("box selection obeys other parts in solid view and ignores them in See through",()=>{
  const {d,b,e,ray,press,state}=model();
  d.add("Box");
  d.transform({x:0,y:100,z:240,width:220,height:220,depth:100,yaw:0});
  d.index=0;b.update();press("mesh-Face");
  const eye=ray().ray.origin;
  const aim=(k:number)=>new T.Raycaster(eye,ray(k,k).ray.at(1,new T.Vector3()).sub(eye).normalize());
  function box(){
    press("mesh-select-box");
    b.pick(aim(-1),1);e.move(1,aim(1).ray,false);e.end(1);
    return state().selected;
  }
  expect.soft(box()).toEqual([]);
  press("mesh-select-through");
  expect(box()).toHaveLength(6);
});

it("cancel at the history limit keeps the oldest entry and a tap commits only on release",()=>{
  const {b,d,e,ray,press,state,undo}=model();
  press("mesh-Face");
  for(let i=0;i<33;i++) d.rename("Shape "+i);
  const stack=d.past.slice();
  b.pick(ray(),1);
  expect.soft(d.past).toEqual(stack);
  e.end(1,true);
  expect.soft(d.past).toEqual(stack);
  b.pick(ray(),1);e.end(1);
  expect(state().selected).toEqual([4]);
  undo();expect(state().selected).toEqual([0]);
});

it("a queued reset cannot discard edits hidden after the button was pressed",()=>{
  const {press,row,bytes}=model();
  press("mesh-Face");press("mesh-Extrude");
  const reset=row("mesh-reset"),before=bytes();
  press("mesh-select-hide");
  expect.soft(reset.hidden?.()).toBe(true);
  reset.act();
  expect(bytes()).toBe(before);
});

it.each([false,true])("a rename ends distance amendment, multi-face %s",multi=>{
  const {e,d,press,undo,bytes}=model();
  press("mesh-Face");
  if(multi)e.command({action:"add",ids:[2]});
  press("mesh-Extrude");
  for(const value of [12,14])e.command({action:"distance",value});
  const before=bytes();
  d.rename("Kept");
  expect(e.tool).toBeUndefined();
  undo();expect(bytes()).toBe(before);
  undo();expect(d.part.edits).toBeUndefined();
});

it.each(["mesh-turn","mesh-scale","mesh-offset","mesh-at-x","mesh-step"])("discards a pending %s on a fresh model with the same ID",key=>{
  const {d,press,row,bytes}=model();
  press("new");press("mesh-Face");
  const line=d.line, original=bytes();
  const commit=vi.fn((value:string)=>press(key,value));
  const gesture=numberGesture(studioSlider(row(key).id,row(key).slider!),commit);
  gesture.move(key==="mesh-scale"?150:20);
  press("new");press("mesh-Face");
  expect(d.line).not.toBe(line);
  expect(bytes()).toBe(original);
  gesture.finish();
  expect(commit).not.toHaveBeenCalled();
  expect(bytes()).toBe(original);
});

it("rejects an action queued before a change of part, even in the same model",async()=>{
  const {b,d,press,bytes}=twoParts(),t=workshop(b);
  press("mesh-Face");
  const input={action:"extrude",value:10,id:"switch"};
  const cmd=t.run("studio_mesh",input);
  const old=d.part.id;
  press("prev");press("mesh-Face");
  expect(d.part.id).not.toBe(old);
  const before=bytes(), result=await cmd;
  expect(result.ok).toBe(false);
  expect(await t.run("studio_mesh",input)).toEqual(result);
  expect(bytes()).toBe(before);
});


// Round 2. Same draft line, part number and selection after branching history.
function replaceSecond(m:ReturnType<typeof twoParts>,shape:"Box"|"Plane"){
  const {d,b,press,undo}=m;
  const line=d.line,id=d.part.id;
  undo();undo();
  expect(d.model.parts).toHaveLength(1);
  d.add(shape);b.update();press("mesh-Face");
  expect([d.line,d.part.id]).toEqual([line,id]);
}
function delayLight(t:ReturnType<typeof workshop>){
  let resume=()=>{};
  t.wait(new Promise<void>(done=>{resume=done;}));
  const pending=t.build("lighting",[{do:"place",kind:"light",set:{x:0,y:6,z:2}}]);
  return async()=>{resume();expect((await pending).ok).toBe(true);};
}

it.each(["Plane","Box"] as const)("rejects and caches a queued extrude when Undo gives the old number to a new %s",async shape=>{
  const m=twoParts(),t=workshop(m.b);
  m.press("mesh-Face");
  const release=delayLight(t);
  await Promise.resolve();
  const input={id:"branch",action:"extrude",value:10};
  const pending=t.run("studio_mesh",input);
  replaceSecond(m,shape);
  const before=m.bytes();
  await release();
  const result=await pending;
  expect(await t.run("studio_mesh",input)).toEqual(result);
  expect.soft(result.ok).toBe(false);
  expect.soft(cage(shape,m.d.part.edits).faces).toHaveLength(shape==="Plane"?1:6);
  expect(m.bytes()).toBe(before);
});

it.each(["mesh-offset","mesh-turn","mesh-scale","mesh-at-x","mesh-step"])("drops a pending %s after Undo and an identical Add",key=>{
  const m=twoParts();
  m.press("mesh-Face");
  const before=m.bytes();
  const commit=vi.fn((value:string)=>m.press(key,value)), row=m.row(key);
  const gesture=numberGesture(studioSlider(row.id,row.slider!),commit);
  gesture.move(key==="mesh-scale"?150:20);
  replaceSecond(m,"Box");
  expect(m.bytes()).toBe(before);
  gesture.finish();
  expect(commit).not.toHaveBeenCalled();
  expect(m.bytes()).toBe(before);
});

it("a waiting edit follows the same part through an ordinary edit and Undo/Redo",async()=>{
  const m=twoParts(),t=workshop(m.b);
  m.press("mesh-Face");
  const command=t.run("studio_mesh",{id:"same",action:"extrude",value:10});
  m.d.change((_,p)=>{p.name="Still the same piece";});
  m.undo();m.undo(true);
  expect((await command).ok).toBe(true);
  expect(m.d.part.edits?.at(-1)?.[0]).toBe("Extrude");
});

// Use the panel's native field handlers with a stand-in sheet, as in studio-panel.test.ts.
function distanceEntry(m:ReturnType<typeof twoParts>){
  const inputs:HTMLInputElement[]=[];
  class Field {
    dataset={};isConnected=true;validity={valid:true};value="";
    get valueAsNumber(){return Number(this.value);}
    setAttribute(){} removeAttribute(){} append(){} blur(){}
    getRootNode(){return {activeElement:null};}
  }
  vi.stubGlobal("window",new EventTarget());
  vi.stubGlobal("cancelAnimationFrame",()=>{});
  vi.stubGlobal("document",{createElement(tag:string){
    const el=new Field();
    if(tag==="input")inputs.push(el as unknown as HTMLInputElement);
    return el;
  }});
  const panel=studioPanel(new Field() as unknown as HTMLElement,(id,value)=>{m.c.run(id,value);},()=>{});
  const selection=m.d.selectionKey;
  panel.draw(m.row("mesh-step") as UiItemView,()=>m.d.selectionKey===selection);
  const input=inputs[0];
  input.onfocus!(new Event("focus") as FocusEvent);
  input.value="24";
  input.oninput!(new Event("input") as InputEvent);
  expect(panel.busy()).toBe(true);
  return async()=>{
    input.onblur!(new Event("blur") as FocusEvent);
    await new Promise(done=>setTimeout(done,0));
    expect(panel.busy()).toBe(false);
  };
}

it.each(["inset","extrude","unchanged"])("a focused Distance field belongs to one operation · %s",async action=>{
  const m=twoParts(),t=workshop(m.b);
  m.d.transform({x:0,y:100,z:0,width:200,height:200,depth:200,yaw:0});m.b.update();
  m.press("mesh-Face");m.press("mesh-Inset");
  try{
    const blur=distanceEntry(m);
    if(action!=="unchanged")expect((await t.run("studio_mesh",{id:"later",action,value:15})).ok).toBe(true);
    const before=m.bytes();
    await blur();
    expect(m.d.part.edits!.at(-1)![2]).toBe(action==="unchanged"?24:15);
    if(action!=="unchanged")expect(m.bytes()).toBe(before);
  }finally{
    vi.unstubAllGlobals();
    vi.stubGlobal("__studioSelect",true);vi.stubGlobal("__roomFittings",false);
  }
});

it("a queued distance cannot amend a second invocation of the same operation",async()=>{
  const m=twoParts(),t=workshop(m.b);
  m.d.transform({x:0,y:100,z:0,width:200,height:200,depth:200,yaw:0});m.b.update();
  m.press("mesh-Face");m.press("mesh-Inset");
  const release=delayLight(t),input={action:"distance",id:"stale-distance",value:24};
  const cmd=t.run("studio_mesh",input);
  m.press("mesh-Inset");
  const before=m.bytes();
  await release();
  const result=await cmd;
  expect(await t.run("studio_mesh",input)).toEqual(result);
  expect.soft(result.ok).toBe(false);
  expect(m.bytes()).toBe(before);
});

function partial(mode:"Vertex"|"Edge"){
  const m=model(),{b,d,press,mesh,ray}=m;
  d.add("Box");
  d.transform({x:100,y:mode==="Vertex"?100:152,z:200,width:40,height:mode==="Vertex"?240:24,depth:40,yaw:0});
  d.index=0;b.update();press("mesh-"+mode);press("mesh-select-none");
  const parts=b.view!.parts.meshes;
  b.view!.parts.group.updateWorldMatrix(true,true);
  const y=mode==="Vertex"?.35:.26,pressRay=ray(.32,y),origin=pressRay.ray.origin;
  const target=mesh.localToWorld(new T.Vector3(.5,mode==="Vertex"?.5:y,.5));
  const snapped=new T.Raycaster(origin,target.sub(origin).normalize());
  expect(pressRay.intersectObjects(parts,false)[0].object).toBe(mesh);
  expect(snapped.intersectObjects(parts,false)[0].object).toBe(parts[1]);
  if(mode==="Edge"){
    const middle=mesh.localToWorld(new T.Vector3(.5,0,.5));
    const centerRay=new T.Raycaster(origin,middle.sub(origin).normalize());
    // A ray exactly on a triangle boundary can miss the box. Check the blocker itself.
    expect(centerRay.intersectObject(parts[1],false)).toHaveLength(0);
  }
  return {...m,pressRay,y};
}
it.each(["Vertex","Edge"] as const)("a solid drag cannot snap from an exposed face to a covered %s",mode=>{
  const {b,e,pressRay,ray,y,state,bytes}=partial(mode);
  const before=bytes();
  b.pick(pressRay,-1);
  expect.soft(e.active(-1)).toBe(false);
  e.move(-1,ray(.37,y).ray,false);e.end(-1);
  expect.soft(state().selected).toEqual([]);
  expect(bytes()).toBe(before);
});
it.each(["Vertex","Edge"] as const)("a through pick still reaches a covered %s",mode=>{
  const {b,e,pressRay,press,state}=partial(mode);
  press("mesh-select-through");
  b.pick(pressRay,2);e.end(2);
  expect(state().selected).toHaveLength(1);
});

it.each(["adjust-x","adjust-uniform"])("guards the %s part control even outside the shell after ID reuse", key=>{
  const m=twoParts(), row=m.row(key);
  const put=vi.fn((raw:string)=>m.press(key,raw));
  const gesture=numberGesture(studioSlider(row.id,row.slider!),put);
  gesture.move(125);
  m.undo();m.d.add("Box");m.b.update();
  const before=m.bytes();
  gesture.finish();
  expect(put).not.toHaveBeenCalled();
  expect(m.bytes()).toBe(before);
});

it("an old part row cannot change the selection after ID reuse",()=>{
  const m=twoParts();
  const old=rows(m.d.model).find(r=>r.part?.id===m.d.part.id)!;
  m.undo();m.d.add("Plane");m.d.index=0;m.b.update();m.press("mesh-Face");
  m.b.pickRow(old);
  expect([m.d.index,m.state().mode]).toEqual([0,"Face"]);
});

it.each([false,true])("consecutive queued distances still share the original Undo · multi %s",async multi=>{
  const m=model(),t=workshop(m.b);
  m.press("mesh-Face");
  if(multi)m.e.command({action:"add",ids:[2]});
  const before=m.bytes(),count=m.d.past.length;
  m.press("mesh-Extrude");
  const pending=[17,21].map(value=>t.run("studio_mesh",{id:"distance-"+value,action:"distance",value}));
  for(const result of await Promise.all(pending))expect(result.ok).toBe(true);
  expect(m.e.tool?.[2]).toBe(21);
  expect(m.d.past).toHaveLength(count+1);
  const after=m.bytes();
  m.undo();expect(m.bytes()).toBe(before);
  m.undo(true);expect(m.bytes()).toBe(after);
});
