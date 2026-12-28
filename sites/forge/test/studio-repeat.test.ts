import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { Workbench } from "../src/studio-bench.js";
import { Draft, type Part } from "../src/studio-model.js";
import { copies } from "../src/studio-repeat.js";
import { chair, lamp } from "../src/furniture-models.js";
import { Wrist } from "../src/wrist.js";
import { withTypedRows } from "../src/slider-steps.js";
import { cage } from "../src/studio-cage.js";

afterEach(()=>vi.unstubAllGlobals());

function setup(xr=false) {
  const f = {
    panel:"studio", inXR:xr, group:new T.Group(), view:{active:true},
    editorCamera:new T.PerspectiveCamera(), blockout:{state:{}}, pen:{enabled:false},
    warning:(s:string)=>{ throw Error(s); },
  };
  const kit = { scene:new T.Scene(), head:new T.Vector3(0,1.6,0), controls:{ add() {} } };
  const bench = new Workbench(f as never,kit as never);
  const wrist = new Wrist(f as never);
  Object.assign(f,{bench,wrist});
  if(xr)wrist.open();
  const d = bench.draft;
  d.add("Box");
  const rows: UiAction[] = [];
  bench.actions(row=>rows.push(row));
  const all = [...wrist.navigation(),...withTypedRows(wrist.rows(...rows),()=>xr)];
  const find = (name:string) => all.find(a=>a.id===(name.startsWith("fg-")?name:"fg-studio-group-repeat-"+name));
  const press = (name:string,value?:string) => {
    const row=find(name)!;
    expect(row?.id,name).toBeTruthy();
    expect(row.hidden?.(),name).toBeFalsy();
    row.act(value);
  };
  bench.frame();
  const ghosts = ()=>kit.scene.getObjectByName("studio-repeat-preview")?.children ?? [];
  return { f,d,bench,find,press,ghosts };
}

it("keeps the experiment off with no switch",()=>{
  const {find}=setup();
  expect(find("row")).toBeUndefined();
  expect(find("mirror")).toBeUndefined();
});

for (const xr of [false,true]) it("previews one row and commits exactly once "+(xr?"on the wrist":"at the desk"),()=>{
  vi.stubGlobal("__studioRepeat",true);
  const {d,bench,press,ghosts,find}=setup(xr);
  if (xr) {
    expect(find("row")!.hidden?.()).toBe(true);
    press("fg-wrist-groups");
  }
  const before=d.model, past=d.past.length;
  press("row");
  expect(ghosts()).toHaveLength(1);
  press("copies","2");
  press("gap","10");
  expect(ghosts().map(m=>Math.round(m.position.x*1000))).toEqual([220,290,360]);
  expect(bench.view!.parts.meshes).toHaveLength(before.parts.length);
  expect(d.model).toBe(before);
  expect(d.past.length).toBe(past);
  press("apply");
  expect(d.model.parts.slice(-3).map(p=>p.x)).toEqual([220,290,360]);
  expect(ghosts()).toHaveLength(0);
  expect(d.past.length).toBe(past+1);
  const after=d.model;
  d.history();
  bench.update();
  expect(d.model).toBe(before);
  d.history(true);
  expect(d.model).toBe(after);
});

it("drops previews on cancel, a change of page or leaving Studio",()=>{
  vi.stubGlobal("__studioRepeat",true);
  const {d,bench,press,ghosts,f}=setup(true);
  const before=d.model;
  press("fg-wrist-groups");
  press("mirror");
  expect(ghosts()[0].position.x).toBeCloseTo(-.15);
  press("direction");
  expect(ghosts()[0].position.x).toBeCloseTo(.15);
  press("cancel");
  expect(ghosts()).toHaveLength(0);
  press("row");
  press("fg-wrist-back");
  bench.frame();
  expect(ghosts()).toHaveLength(0);
  press("fg-wrist-groups");
  press("row");
  f.panel="terrain";
  bench.frame();
  expect(ghosts()).toHaveLength(0);
  expect(d.model).toBe(before);
});

it("rejects a row outside the workbench and removes the previous preview",()=>{
  vi.stubGlobal("__studioRepeat",true);
  const {d,press,ghosts,find}=setup();
  const before=d.model;
  press("row");
  press("copies","11");
  press("gap","500");
  expect(find("apply")!.hidden?.()).toBe(true);
  expect(find("issue")!.hidden?.()).toBeFalsy();
  expect(ghosts()).toHaveLength(0);
  press("cancel");
  expect(d.model).toBe(before);
});

it("keeps nested groups independent and the original grip unique",()=>{
  const d=new Draft();
  d.restore(JSON.stringify(chair()));
  d.index=8;
  d.selection.depth=1;
  d.model.grip=d.part.id;
  const group=d.members;
  const result=copies(d,{mode:"row",axis:"y",step:85,copies:2}).model;
  expect(result.grip).toBe(d.part.id);
  const added=result.parts.slice(d.model.parts.length);
  expect(added).toHaveLength(2*group.length);
  expect(new Set(added.map(p=>p.path![0])).size).toBe(2);
  expect(added.some(p=>p.path![0]===d.part.path![0])).toBe(false);
  expect(new Set(result.parts.map(p=>p.id)).size).toBe(result.parts.length);
});

function points(p:Part,flip:"x"|"z"|undefined) {
  return cage(p.shape,p.edits).points.map(xyz=>{
    const v=new T.Vector3(...xyz).multiply(new T.Vector3(p.width,p.height,p.depth)).multiplyScalar(.001);
    v.applyAxisAngle(new T.Vector3(0,1,0),p.yaw*Math.PI/180).add(new T.Vector3(p.x,p.y,p.z));
    if(flip)v[flip]*=-1;
    return v.toArray().map(n=>n.toFixed(4)).join(",");
  }).sort();
}
for(const axis of ["x","z"] as const) it("reflects actual edited vertices, yaw and stamps across "+axis,()=>{
  for(const [build,name] of [[chair,"Front leg"],[lamp,"Finger loop"]] as const){
    const d=new Draft();
    d.restore(JSON.stringify(build()));
    d.index=d.model.parts.findIndex(p=>p.name===name);
    d.selection.depth=9;
    d.part.yaw=33;
    d.part.stamp=["Fire",400,30,90,900];
    const {model,index}=copies(d,{mode:"mirror",axis});
    const copy=model.parts[index];
    expect(points(copy,undefined)).toEqual(points(d.part,axis));
    expect(copy.stamp).toEqual(["Fire",-400,30,90,2700]);
    expect(d.part.stamp[1]).toBe(400);
  }
});
