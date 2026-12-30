import { expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import * as T from "three";
import { Workbench } from "../src/studio-bench.js";
import { cage, elements, type Cage } from "../src/studio-cage.js";
import { decodeDraft } from "../src/studio-model.js";
import { Neighborhood } from "../src/studio-select.js";
import { packed, reshapeRegion } from "../src/studio-regions.js";
import { editedGeometry } from "../src/studio-mesh.js";
import { commands } from "../src/workshop.js";
import { made } from "./workshop-page.js";
import { layout } from "../src/studio-layout.js";

vi.hoisted(()=>{vi.stubGlobal("__studioSelect",true);vi.stubGlobal("__roomFittings",false);});

function setup() {
  const warnings:string[]=[];
  const f={panel:"studio",inXR:false,studioShell:true,headset:new EventTarget(),group:new T.Group(),
    view:{active:true},editorCamera:new T.PerspectiveCamera(),blockout:{state:{blocks:[],lights:[]}},
    warning:(s:string)=>warnings.push(s),refuse:(s:string)=>warnings.push(s)};
  const kit={scene:new T.Scene(),head:new T.Vector3(0,1.6,0),controls:{add(){}}};
  const bench=new Workbench(f as never,kit as never), rows=new Map<string,UiAction>();
  bench.actions(a=>rows.set(a.id,a));
  bench.frame();
  const press=(key:string,value?:string)=>rows.get("fg-studio-"+key)!.act(value as never);
  press("new");
  const d=bench.draft, e=bench.edit;
  d.transform({x:0,y:100,z:0,width:200,height:200,depth:200,yaw:0});
  bench.update();
  const state=()=>e.command({action:"status"});
  const history=(redo=false)=>{d.history(redo);bench.update();};
  const bytes=()=>JSON.stringify(d.model);
  const mesh=bench.view!.parts.meshes[0];
  const ray=(x:number,y:number)=>{
    const at=(z:number)=>mesh.localToWorld(new T.Vector3(x,y,z));
    return new T.Raycaster(at(3),at(0).sub(at(3)).normalize());
  };
  return {bench,d,e,f,press,warnings,state,history,bytes,ray,mesh,rows};
}

it("grows and shrinks, stops at poles and follows loops and opposite quad edges",()=>{
  const box=new Neighborhood(cage("Box"));
  const yes=()=>true, first=new Set([0]);
  expect(box.edges).toEqual(elements(box.data,"Edge"));
  const bigger=box.choose("Face","grow",first,yes);
  expect(bigger.size).toBe(5);
  expect(box.choose("Face","shrink",bigger,yes)).toEqual(first);
  expect(box.choose("Edge","ring",first,yes).size).toBe(4);
  expect(box.choose("Edge","loop",first,yes)).toEqual(first);
  const cut=new Neighborhood(cage("Box",[["Cut",0]]));
  const edge=cut.edges.findIndex(pair=>pair.every(v=>v>=8));
  expect(cut.choose("Edge","loop",new Set([edge]),yes).size).toBe(4);
  expect(cut.choose("Vertex","linked",first,yes).size).toBe(12);
});

it.each(["Extrude","Inset"] as const)("keeps cap IDs and joins only outside walls for %s",kind=>{
  for (const each of [true,false]) {
    const source=cage("Box");
    const result=reshapeRegion({source,ids:[0,2],kind,each,amount:10,size:[200,200,200]});
    expect(result.faces.length).toBe(each?14:12);
    expect(cage("Box",packed(result))).toEqual(result);
    expect(result.faces[0].filter(i=>result.faces[2].includes(i))).toHaveLength(each?0:2);
    expect(source).toEqual(cage("Box"));
    const plane=cage("Plane",[["Cut",0]]);
    const split=reshapeRegion({source:plane,ids:[0,1],kind,each,amount:10,size:[200,200,200]});
    expect(cage("Box",packed(split))).toEqual(split);
  }
});

it("uses the same selection for handles, numbers and commands and restores it on undo",()=>{
  const {bench,e,press,history,bytes,state,warnings,d}=setup();
  expect(commands.some(c=>c.name==="studio_mesh")).toBe(true);
  press("mesh-Face");
  e.command({action:"add",ids:[2]});
  const before=bytes(), depth=d.past.length;
  press("mesh-Extrude");
  e.command({action:"distance",value:20});
  const after=bytes();
  expect(after).not.toBe(before);
  expect(decodeDraft(after)).toEqual(d.model);
  expect(state().selected).toEqual([0,2]);
  expect(d.past.length).toBe(depth+1);
  history();
  expect(bytes()).toBe(before);
  expect(state().selected).toEqual([0,2]);
  history(true);
  expect(bytes()).toBe(after);
  bench.handleSubject()!.commit("y",3);
  press("mesh-turn","185");
  press("mesh-scale","94");
  expect(d.past.length).toBe(depth+4);
  expect(decodeDraft(bytes())).toEqual(d.model);
  expect(warnings).toEqual([]);
  for(let n=0;n<3;n++) history();
  expect(bytes()).toBe(after);
  press("mesh-select-none");
  expect(bench.handleSubject()).toBeUndefined();
  history();
  expect(state().selected).toEqual([0,2]);
});

it("keeps hidden and locked elements out and restores visibility and modes",()=>{
  const {press,state,history,mesh,bytes,e}=setup();
  const before=bytes();
  press("mesh-Face");
  press("mesh-select-hide");
  expect(mesh.visible).toBe(false);
  press("mesh-select-all");
  expect(state().selected).toHaveLength(5);
  expect(()=>e.command({action:"pick",ids:[0]})).toThrow();
  press("mesh-select-show");
  expect(mesh.visible).toBe(true);
  press("mesh-select-invert");
  expect(state().selected).toEqual([0]);
  press("mesh-select-lock");
  press("mesh-Vertex");
  press("mesh-select-linked");
  press("mesh-select-all");
  expect(state().selected).toHaveLength(4);
  press("mesh-select-unlock");
  history();
  expect(state().lockedPoints).toHaveLength(4);
  expect(bytes()).toBe(before);
});

it("Shift toggles without dragging and a hand draws one box, cancels or releases",()=>{
  const {bench,e,press,state,history,ray,d,bytes}=setup();
  press("mesh-Face");
  const r=ray(0,0);
  bench.down({pointerId:1,button:0,shiftKey:true} as PointerEvent,r);
  expect(state().selected).toEqual([0,4]);
  expect(e.dragging).toBe(false);
  bench.pick(r,-1,true);
  expect(state().selected).toEqual([0]);
  press("mesh-select-through");
  const depth=d.past.length;
  for (const cancel of [true,false]) {
    press("mesh-select-box");
    expect(bench.canHandle).toBe(false);
    expect(bench.pick(ray(-1,-1),-1)).toBe(true);
    e.move(-1,ray(1,1).ray,false);
    e.end(-2);
    expect(e.active(-1)).toBe(true);
    e.end(-1,cancel);
    expect(state().selected).toHaveLength(cancel?1:6);
  }
  expect(d.past.length).toBe(depth+1);
  history();
  const original=bytes();
  bench.pick(r,-2);
  e.move(-2,ray(.04,0).ray,false);
  e.end(-2);
  expect(bytes()).not.toBe(original);
  expect(state().selected).toEqual([4]);
  expect(d.past.length).toBe(depth+1);
  history();
  expect(bytes()).toBe(original);
  expect(state().selected).toEqual([0]);
});

it("times a ray and nearest element across 12,000 triangles with high vertex IDs",()=>{
  const grid:Cage={points:[],faces:[]};
  for(let y=0;y<=60;y++)for(let x=0;x<=100;x++){
    const i=grid.points.push([x*10,y*10,0])-1;
    if(x&&y)grid.faces.push([i-102,i-101,i,i-1]);
  }
  const g=new Neighborhood(grid), mesh=new T.Mesh(editedGeometry(grid),new T.MeshBasicMaterial());
  expect(g.edges).toHaveLength(12160);
  mesh.geometry.computeBoundingSphere();
  const times=[];
  for(let i=0;i<24;i++){
    const ray=new T.Raycaster(new T.Vector3(.999-i*.01,.598,1),new T.Vector3(0,0,-1));
    const start=performance.now(), hit=ray.intersectObject(mesh,false)[0];
    const id=g.hit("Vertex",hit.faceIndex!,hit.point,mesh.matrixWorld);
    const edge=g.hit("Edge",hit.faceIndex!,hit.point,mesh.matrixWorld);
    times.push(performance.now()-start);
    expect(id).toBe(grid.points.length-1-i);
    expect(g.edges[edge]).toContain(id);
  }
  times.sort((a,b)=>a-b);
  console.log("12k ray + point + edge ms, median / p95 / max",times[12],times[22],times[23]);
  expect(times[22]).toBeLessThan(50);
});

it("replays Workshop IDs once, rejects bad or busy commands and changes the live selection",async()=>{
  const {e,d,state,history,bytes}=setup(), agent=made();
  agent.page.studioMesh=cmd=>e.command(cmd);
  const send=(action:string,more:object={})=>agent.run("studio_mesh",{id:action,action,...more});
  agent.page.stop="Hand busy.";
  expect((await send("face")).busy).toBe(true);
  agent.page.stop=undefined;
  expect((await send("face")).ok).toBe(true);
  expect((await send("add",{ids:[2]})).selected).toEqual([0,2]);
  const before=bytes(), depth=d.past.length;
  expect((await send("pick",{ids:[42]})).ok).toBe(false);
  expect((await send("inset",{value:500})).ok).toBe(false);
  expect((await send("extrude",{value:10})).ok).toBe(true);
  expect((await send("extrude",{value:10})).ok).toBe(true);
  expect(d.past.length).toBe(depth+1);
  history();
  expect(state().selected).toEqual([0,2]);
  expect(bytes()).toBe(before);
  expect((await send("box",{rect:[-1,90,-1,1,110,1]})).selected).toEqual([2]);
});

it("draws an occluded box, drags two caps once, and keeps the next model independent",()=>{
  const {press,bench,e,d,bytes,history,ray,state,warnings}=setup();
  bench.look("front");
  press("mesh-Face");
  press("mesh-select-box");
  // A single eye straight in front of the box sees only its front.
  const eye=ray(0,0).ray.origin;
  const aim=(k:number)=>new T.Raycaster(eye,ray(k,k).ray.at(1,new T.Vector3()).sub(eye).normalize());
  bench.pick(aim(-1),-2);
  e.move(-2,aim(1).ray,false);
  e.end(-2);
  expect(state().selected).toEqual([4]);
  e.command({action:"add",ids:[0]});
  const before=bytes(), depth=d.past.length;
  press("mesh-Extrude");
  const preview=bytes();
  bench.pick(ray(-.2,.1),-1);
  e.move(-1,ray(-.2,.15).ray,false);
  expect(bytes()).toBe(preview);
  e.end(-1);
  expect(bytes()).not.toBe(preview);
  expect(d.past.length).toBe(depth+1);
  const shape=cage(d.part.shape,d.part.edits);
  expect(shape.points[shape.faces[4][0]][2]).toBe(625);
  history();
  expect(bytes()).toBe(before);
  expect(state().selected).toEqual([4,0]);
  press("mesh-select-lock");
  press("new");
  expect(state().lockedPoints).toEqual([]);
  expect(state().mode).toBe("Object");
  history();
  expect(state().lockedPoints).toHaveLength(6);
  expect(warnings).toEqual([]);
});

it("puts the actions in Select and View at a desk, behind a single row on the wrist",()=>{
  const {d,rows,f,press}=setup();
  press("mesh-Face");
  const visible=()=>[...rows.values()].filter(a=>!a.hidden?.()).map(a=>({
    id:a.id,label:typeof a.label==="function"?a.label():a.label,on:a.on?.()??null
  }));
  const l=layout(visible() as never,d,"");
  const menu=(title:string)=>l.menus.find(m=>m.title===title)!.parts.flat().map(t=>t.id);
  expect(menu("Select")).toContain("fg-studio-mesh-select-box");
  expect(menu("View")).toContain("fg-studio-mesh-select-through");
  expect(l.folds.find(p=>p.key==="selection")!.items.some(i=>i.id.endsWith("-separate"))).toBe(true);
  f.inXR=true;
  const shown=(key:string)=>visible().some(a=>a.id==="fg-studio-mesh-select-"+key);
  expect(shown("menu")).toBe(true);
  expect(shown("all")).toBe(false);
  press("mesh-select-menu");
  expect(shown("all")).toBe(true);
  expect(shown("ring")).toBe(false);
  press("mesh-Edge");
  expect(shown("ring")).toBe(true);
});

it("round trips a joined and independent pair after an edge was merged into triangles",()=>{
  const source=cage("Box",[["Merge",0,0,1]]);
  expect(source.faces[4]).toHaveLength(3);
  for(const each of [false,true]) for(const kind of ["Extrude","Inset"] as const){
    const shape=reshapeRegion({source,kind,ids:[4,2],each,size:[100,100,100],amount:8});
    expect(cage("Box",packed(shape))).toEqual(shape);
  }
});

it("can pick a rear point through the front face, then turn solid picking back on",()=>{
  const {bench,e,press,ray,state,mesh}=setup();
  press("mesh-Vertex");
  const eye=ray(0,0).ray.origin;
  const target=mesh.localToWorld(new T.Vector3(.5,.5,-.5));
  const line=new T.Raycaster(eye,target.sub(eye).normalize());
  press("mesh-select-through");
  bench.pick(line,7);
  e.end(7);
  expect(state().selected).toEqual([6]);
  press("mesh-select-through");
  bench.pick(line,8);
  e.end(8);
  expect(state().selected).toEqual([2]);
});

it("keeps an invalid distance out of history and reopens the two-tool trial shape",()=>{
  const {press,bench,d,e,bytes,history,state,warnings}=setup();
  press("new");
  bench.look("front");
  press("mesh-Face");
  e.command({action:"add",ids:[4]});
  const original=bytes();
  press("mesh-Extrude");
  e.command({action:"distance",value:26});
  const raised=bytes();
  history();
  expect(bytes()).toBe(original);
  history(true);
  expect(bytes()).toBe(raised);
  press("mesh-select-separate");
  press("mesh-Inset");
  const inset=bytes(), count=d.past.length;
  expect(inset).not.toBe(raised);
  expect(()=>e.command({action:"distance",value:99})).toThrow();
  expect(bytes()).toBe(inset);
  expect(d.past.length).toBe(count);
  press("mesh-select-hide");
  expect(state().hidden).toEqual([0,4]);
  press("mesh-select-show");
  press("mesh-Edge");
  press("mesh-select-ring");
  expect(state().selected.length).toBeGreaterThan(1);
  press("mesh-Object");
  press("new");
  d.restore(inset);
  bench.update();
  expect(bytes()).toBe(inset);
  expect(warnings).toEqual([]);
});

it("starts several faces of a thin part with a distance that fits, and keeps one that somebody set",()=>{
  const {bench,d,e,press,rows,warnings}=setup();
  const step=()=>rows.get("fg-studio-mesh-step")!.slider!.text!();
  d.transform({x:0,y:100,z:0,width:200,height:20,depth:200,yaw:0});
  bench.update();
  press("mesh-Face");
  e.command({action:"pick",ids:[0,2]});
  expect(step()).toBe("5 mm");
  press("mesh-Inset");
  expect(warnings).toEqual([]);
  expect(e.tool?.slice(0,3)).toEqual(["Inset",0,5]);
  press("mesh-step","7");
  expect(step()).toBe("8 mm");
  // The one just used is changed, not another one made.
  expect(e.tool?.[2]).toBe(8);
  d.history();bench.update();
  expect(e.tool).toBeUndefined();
});
