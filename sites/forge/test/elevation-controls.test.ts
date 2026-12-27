import { expect,it,vi } from "vitest";
import type { Controls, UiAction, UiItemView } from "nswp-sdk/ui";
import { draggingElevation, elevationControls, elevationRow, turnModel } from "../src/elevation-controls.js";
import { identityCurve, readCurve, type ElevationCurve } from "../src/voxel/elevation-curve.js";
import type { Forge } from "../src/forge.js";
import { Wrist } from "../src/wrist.js";

function controls(prefix="fg-elevation") {
  const initial=identityCurve(), rows:UiAction[]=[];
  let curve=initial;
  const set=(draft:ElevationCurve)=>{curve=readCurve(draft);};
  elevationControls(a=>rows.push(a),{prefix,get:()=>curve,set,refresh:vi.fn(),hidden:()=>false});
  const row=(name:string)=>rows.find(a=>a.id===prefix+"-"+name)!;
  return {row,rows,get:()=>curve,initial};
}

it("keeps new-world and existing-world handles independent and ordered at both limits",()=>{
  const a=controls(),b=controls("fg-new-elevation");
  expect(a.row("point").slider!.value()).toBe(2);
  a.row("output").act("0");
  expect(a.get().points[2]).toEqual([0,-125]);
  a.row("input").act("1250");
  expect(a.get().points[2]).toEqual([249,-125]);
  a.row("scale").act("175");
  a.row("terraces").act("18");
  a.row("point").act("0");
  a.row("input").act("1000");
  a.row("remove").act();
  expect(a.get()).toMatchObject({scale:200,terraces:18});
  expect(a.get().points[0]).toEqual([-250,-250]);
  expect(a.get().points).toHaveLength(7);
  expect(b.get()).toEqual(identityCurve());
  expect(a.initial).toEqual(identityCurve());
  a.row("reset").act();
  expect(a.get()).toEqual(identityCurve());
});

it("inserts on the unscaled ramp, allows up to sixteen handles and preserves endpoints",()=>{
  const {row,get}=controls();
  row("scale").act("160");
  row("terraces").act("8");
  row("add").act();
  expect(get().points[3]).toEqual([125,125]);
  row("remove").act();
  expect(get().points).toEqual(identityCurve().points);
  for(let i=0;i<18;i++)row("add").act();
  expect(row("add").hidden?.()).toBe(true);
  expect(get().points).toHaveLength(16);
  row("point").act("15");
  expect(row("remove").hidden?.()).toBe(true);
  row("graph").act();
  expect(row("point").slider?.value()).toBe(0);
  row("output").act("NaN");
  expect(get().points[0]).toEqual([-250,-250]);
});

it("routes the Heightmap wrist shortcut and graph presses without leaving a draft until Back",()=>{
  const elevation={open:false,close:vi.fn(()=>{elevation.open=false;})};
  const f={panel:"build",inXR:true,mode:"off",previewMode:{},pen:{enabled:false},blockout:{},elevation,
    closeStudio:vi.fn(),setMode:vi.fn()} as unknown as Forge;
  const wrist=new Wrist(f),{rows,row}=controls();
  rows.push({id:"fg-elevation-open",label:"Heightmap",act(){elevation.open=true;}});
  const actions=[...wrist.navigation(),...wrist.rows(...rows),...wrist.shortcuts(rows,()=>false)];
  const press=(id:string)=>actions.find(a=>a.id===id && !a.hidden?.())!.act();
  press("arm-heightmap");
  expect(f.panel).toBe("terrain");
  expect(elevation.open).toBe(true);
  press("fg-elevation-graph");
  expect(row("point").slider!.value()).toBe(3);
  expect(elevation.open).toBe(true);
  press("fg-wrist-back");
  expect(elevation.close).toHaveBeenCalledOnce();
});

it("retains a captured desktop drag across preview refreshes and clamps it at adjacent points",()=>{
  class Canvas {
    style={};
    dataset={};
    setAttribute=vi.fn();
    setPointerCapture=vi.fn();
    getContext(){return new Proxy({},{get:()=>()=>{}});}
    getBoundingClientRect(){return {left:20,top:10,width:640,height:414};}
  }
  const {row,get}=controls();
  const canvas=new Canvas();
  vi.stubGlobal("HTMLCanvasElement",Canvas);
  vi.stubGlobal("document",{createElement:()=>canvas});
  try {
    const c={add:vi.fn()} as unknown as Controls;
    const host={append:vi.fn(),querySelector:()=>null} as unknown as HTMLElement;
    expect(elevationRow(host,row("graph") as UiItemView,c)).toBe(true);
    const el=canvas as unknown as HTMLCanvasElement;
    const evt=(x:number,y:number)=>({pointerId:22,clientX:20+2*x,clientY:10+2*y,button:0,preventDefault(){}} as PointerEvent);
    el.onpointerdown!(evt(198,87));
    expect(canvas.setPointerCapture).toHaveBeenCalledWith(22);
    expect(row("point").slider!.value()).toBe(4);
    expect(draggingElevation(host)).toBe(true);
    el.onpointermove!(evt(500,-100));
    expect(get().points[4]).toEqual([749,750]);
    el.onpointercancel!(evt(500,-100));
    expect(draggingElevation(host)).toBe(false);
    expect(c.add).toHaveBeenCalledOnce();
  } finally {vi.unstubAllGlobals();}
});

it("restores the previous sea level only inside the same heightmap draft",async()=>{
  const {seaControls}=await import("../src/elevation-tools.js");
  const rows:UiAction[]=[];
  let sea:number|undefined=-1230,scope={};
  seaControls(a=>rows.push(a),"fg-elevation",()=>false,()=>sea,n=>{sea=n;},()=>scope);
  rows[0].act();
  expect(sea).toBeUndefined();
  rows[0].act();
  expect(sea).toBe(-1230);
  rows[0].act();
  scope={};
  rows[0].act();
  expect(sea).toBe(4000);
});

it("turns the focused preview with arrows using the current angles without camera inputs",()=>{
  const run=vi.fn(),button={addEventListener:vi.fn()} as unknown as HTMLButtonElement;
  const items=[{id:"fg-spin",slider:{value:()=>355}},{id:"fg-tilt",slider:{value:()=>23}}];
  const c={view:()=>({sections:[{id:"my-worlds",items}]}),run} as unknown as Controls;
  turnModel({} as HTMLElement,button,c);
  for(const key of ["ArrowRight","ArrowUp","Enter"])
    button.onkeydown!({key,preventDefault(){},stopPropagation(){}} as KeyboardEvent);
  expect(run.mock.calls).toEqual([["fg-spin","10"],["fg-tilt","18"]]);
});
