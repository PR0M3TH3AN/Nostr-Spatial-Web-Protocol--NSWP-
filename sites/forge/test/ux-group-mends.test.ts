import { it, expect, vi, afterEach } from "vitest";
import type { UiAction, UiSectionView } from "nswp-sdk/ui";
import { treeTools } from "../src/tree-tools.js";
import { appearance } from "../src/appearance-tools.js";
import { studio, layout, type Studio, specimenKey } from "../src/voxel/studio.js";
import { armWorkspace } from "../src/arm-workspace.js";
import { withTypedRows } from "../src/slider-steps.js";
import { uxFixes } from "../src/ux-fixes.js";
import type { Forge } from "../src/forge.js";
import { Blockout } from "../src/blockout.js";
import { original } from "../src/catalog.js";
vi.hoisted(()=>{vi.stubGlobal("__treeGenWrite",true);vi.stubGlobal("Path2D",class {});});
afterEach(()=>{uxFixes.open=false;});

function shape(){
  const state=layout({...studio(),paint:{...original,garden:{treeA:{yaw:17}}},
    plants:[{kind:"treeA",x:1000,z:2000,form:{yaw:87,height:140,seed:123}}]});
  const b=Object.assign(Object.create(Blockout.prototype),{state,specimen:specimenKey(state.plants![0]),seed:"treeA",tool:"plant",alignment:{mode:"Magnet"}});
  const f={panel:"terrain",mode:"off",inXR:true,blockout:b,coverPreview:{},view:{active:true},previewMode:{mode:"game"}} as unknown as Forge;
  const steps:Studio[]=[];
  const change=async(apply:(s:Studio)=>void)=>{const s=structuredClone(b.state);apply(s);steps.push(b.state);b.state=layout(s);};
  const rows:UiAction[]=[], add=(a:UiAction)=>{rows.push(a);},noop=()=>{};
  treeTools(f,add,appearance(f,add,change,noop).slider,change,noop,noop,noop,noop);
  const all=withTypedRows(rows,()=>true);
  function row(id:string){const a=all.find(a=>a.id==="fg-plant-"+id)!;expect(a).toBeDefined();expect(!!a.hidden?.()).toBe(false);return a;}
  function targets(){
    const items=["scope","exact","tg-yaw","tg-yaw-exact"].map(key=>row(key)).map(a=>({...a,label:typeof a.label==="function"?a.label():a.label,kind:a.kind??"button"}));
    const g=new Proxy({measureText:()=>({width:12})},{get:(o,k)=>Reflect.get(o,k)??(()=>{})}) as unknown as CanvasRenderingContext2D;
    return armWorkspace(f,false,"plants").draw(g,{items} as unknown as UiSectionView,"",0,()=>({left:0,wide:1})).rows.map(r=>r.id);
  }
  return {row,steps,targets,b};
}

it("opens Shape this one, switches exact on and types 271 on the adjacent rotation control",async()=>{
  const {row,targets,b,steps}=shape();
  await row("shape-one").act();
  uxFixes.open=false;
  expect(targets()).not.toContain("act:fg-plant-exact");
  expect(targets()).toContain("act:fg-plant-tg-yaw-exact");
  uxFixes.open=true;
  expect(targets()).toContain("act:fg-plant-exact");
  expect(targets()).toContain("act:fg-plant-tg-yaw-exact");
  await row("exact").act();
  expect(b.selectedPlant.form).toEqual({yaw:87,height:140,seed:123,fixed:1});
  await row("tg-yaw-exact").act("271");
  expect(b.selectedPlant.form).toEqual({yaw:271,height:140,seed:123,fixed:1});
  expect(steps).toHaveLength(2);
  expect(b.state.paint.garden.treeA).toEqual({yaw:17});
});
it("a group Exact toggle does not silently discard the selected specimen's other settings",async()=>{
  uxFixes.open=true;
  const {row,targets,b}=shape();
  await row("shape-all").act();
  expect(targets()).toContain("act:fg-plant-exact");
  await row("exact").act();
  expect(b.state.paint.garden.treeA).toMatchObject({yaw:17,fixed:1});
  expect(b.selectedPlant.form).toEqual({yaw:87,height:140,seed:123});
  await row("tg-yaw-exact").act("271");
  expect(b.state.paint.garden.treeA).toEqual({yaw:271,fixed:1});
  expect(b.selectedPlant.form).toEqual({yaw:87,height:140,seed:123});
});
