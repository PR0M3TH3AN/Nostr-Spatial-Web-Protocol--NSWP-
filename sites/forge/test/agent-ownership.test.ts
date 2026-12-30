import { expect, it, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { opening } from "../src/opening.js";
import { planCommand } from "../src/workshop.js";
import { planRows, planStrip } from "../src/agent-plan-controls.js";
import { LocalPlans } from "../src/agent-ask.js";
import { Builder } from "../src/builder.js";
import { selection } from "../src/transform-selection.js";
import { setup, spot, Workers } from "./agent-plan-page.js";

// Incoming round 1 reproductions adapted to run in this checkout.
// Each hand edit goes through Forge.change. No direct writes to its recipe.
const lights = [0,2].map(x=>({do:"use",asset:"light",set:{x,z:0}}));
const hand={x:2000,y:7000,z:0,power:55,range:8000,color:0xffdda0};
it("A. Stop after one lamp. Take back only that lamp, not the second lamp I placed myself",async()=>{
  const {plans,f}=await setup(async()=>plans.stop());
  expect((await plans.run("propose",{steps:lights})).ok).toBe(true);
  await plans.build();
  expect(plans.line).toMatch(/Stopped after 1/);
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([0]);
  await f.change({...f.blockout.state,lights:[...f.blockout.state.lights,hand]});
  expect(f.blockout.state.lights[1]).toEqual(hand);
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.from).toBe("last");
  expect(reopened.recipe.studio?.lights).toEqual([hand]);
});

it("B. Do not count a hand-made replacement for a deleted lamp as the original job",async()=>{
  const {plans,f}=await setup();
  expect((await plans.run("propose",{steps:lights})).ok).toBe(true);
  await plans.build();
  expect(plans.phase,plans.line).toBe("done");
  await f.change({...f.blockout.state,lights:f.blockout.state.lights.slice(0,1)});
  expect(f.blockout.state.lights).toHaveLength(1);
  await f.change({...f.blockout.state,lights:[...f.blockout.state.lights,hand]});
  expect(f.blockout.state.lights[1]).toEqual(hand);
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([hand]);
});

it("C. Hide an unapproved proposal while I try the level on foot",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);
  expect(plans.phase,plans.line).toBe("review");
  f.explore(true);
  expect(f.playing).toBe(true);
  expect(f.group.getObjectByName("forge-plan")?.visible??false).toBe(false);
});

it("D. I move the one built lamp to the proposed but never built second spot. Keep my moved lamp",async()=>{
  const {plans,f}=await setup(async()=>plans.stop());
  expect((await plans.run("propose",{steps:lights})).ok).toBe(true);
  await plans.build();
  expect(plans.line).toMatch(/Stopped after 1/);
  const made=f.blockout.state.lights[0];
  expect(made.x).toBe(0);
  f.setMode("off","select");
  f.blockout.pick={index:0,light:true};
  const change=vi.spyOn(f,"change");
  selection(f)!.commit("x",2000);
  await change.mock.results.at(-1)!.value;
  f.setMode("off");
  expect(f.blockout.state.lights).toEqual([hand]);
  await plans.takeBack();
  expect(plans.phase,plans.line).toBe("idle");
  const reopened=await opening(new URL("https://forge.test/?resume=1"));
  expect(reopened.recipe.studio?.lights).toEqual([hand]);
});

it("E. Control. I move the single built lamp elsewhere after Stop",async()=>{
  const {plans,f}=await setup(async()=>plans.stop());
  await plans.run("propose",{steps:lights});
  await plans.build();
  const moved={...f.blockout.state.lights[0],x:2100};
  await f.change({...f.blockout.state,lights:[moved]});
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([moved]);
});

function visitAndLeave(f:Forge){
  const guest=new Builder(f,{sign:()=>new THREE.Sprite()} as never,"Guest");
  guest.gone();
}
it("F. After another builder joins and leaves, a level switch must still revoke Take it back",async()=>{
  const {plans,f}=await setup();
  await plans.run("propose",{steps:lights});
  await plans.build();
  expect(plans.phase,plans.line).toBe("done");
  visitAndLeave(f);
  const other=normalize({seed:8,terrain:{heightMm:0},studio:{...studio(),lights:[hand]}});
  await f.load(other,"forge:other:");
  const root=f.root;
  expect(f.blockout.state.lights).toEqual([hand]);
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([hand]);
  expect(f.root).toEqual(root);
});
it("G. A builder visiting must not keep the old level's unapproved offer alive",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);
  expect(plans.phase,plans.line).toBe("review");
  visitAndLeave(f);
  await f.load(normalize({seed:8,terrain:{heightMm:0}}),"forge:other:");
  expect(plans.phase).toBe("idle");
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
});

it("H. An Undo during preparation of the second stage must restore a layout-free world exactly",async()=>{
  const {plans,f,root,raw}=await setup(undefined,true);
  const original=structuredClone(f.recipe());
  await plans.ask(spot);
  expect(plans.phase,plans.line).toBe("review");
  const send=Workers.prototype.postMessage;
  let release!:()=>void;
  let n=0;
  const held=new Promise<void>(resolve=>vi.spyOn(Workers.prototype,"postMessage").mockImplementation(function(this:Workers,job){
    if((job as {land?:unknown}).land && ++n===2){
      release=()=>send.call(this,job);
      resolve();
    }else send.call(this,job);
  }));
  const building=plans.build();
  await held;
  expect(f.steps).toBe(1);
  expect(f.canUndo).toBe(true);
  expect(f.ready).toBe(true);
  const undo=f.undo();
  release();
  const outcomes=await Promise.allSettled([building,undo]);
  expect.soft(outcomes).toEqual([{status:"fulfilled",value:undefined},{status:"fulfilled",value:undefined}]);
  expect.soft(f.steps).toBe(0);
  expect.soft(f.recipe().studio===undefined).toBe(original.studio===undefined);
  expect.soft(f.root).toBe(root);
  expect.soft(raw.get("forge:last")).toBe(root);
  expect(plans.phase).not.toBe("done");
});
it("I. Open world B with the same standard camp after the builder has left. A's card cannot erase B",async()=>{
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const rows=planRows(f);
  const available=(label:string)=>rows.find(row=>!row.hidden?.()&&row.label===label);
  expect(rows).toHaveLength(0);
  expect(await f.offerCamp()).toMatchObject({ok:true});
  await available("Build it")!.act();
  expect(available("Take it back")).toBeDefined();
  const other=normalize({...structuredClone(f.recipe()),seed:8});
  visitAndLeave(f);
  await f.load(other,"forge:other:");
  const before=f.root;
  const stale=available("Take it back");
  await stale?.act();
  expect.soft(!!stale).toBe(false);
  expect.soft(f.recipe().studio?.models?.flatMap(m=>m.poses)??[]).toHaveLength(13);
  expect.soft(f.recipe().studio?.effects?.[0]?.burst).toBe("Fire");
  expect(f.root).toBe(before);
});

it("J. A pending press of Build it cannot authorize a replacement proposal before its first frame",async()=>{
  const {f}=await setup();
  // Same phase, same counts. Advance the desk strip exactly once, as in a slow frame.
  const nodes:any[]=[];
  function node():any{
    return {dataset:{},style:{},children:[],setAttribute(){},append(...children:any[]){this.children.push(...children);},
      replaceChildren(...children:any[]){this.children=children;}};
  }
  const create=document.createElement.bind(document);
  vi.spyOn(document,"createElement").mockImplementation((tag:string)=>["style","button","p","div","section"].includes(tag)?node():create(tag));
  const draw=planStrip(f,{append(...args:unknown[]){nodes.push(...args);}} as unknown as ShadowRoot);
  const one=await planCommand(f,"propose",{steps:[lights[0]]});
  expect(one.ok).toBe(true);
  draw(false);
  const build=nodes[1].children[1].children[0];
  expect(build.textContent).toBe("Build it");
  const next=await planCommand(f,"propose",{steps:[lights[1]]});
  if(next.ok)expect(next.summary).toBe(one.summary);
  const called=vi.spyOn(LocalPlans.prototype,"build");
  build.onclick();
  await called.mock.results.at(-1)?.value;
  expect(f.blockout.state.lights.some(l=>l.x===2000)).toBe(false);
});

it("K. Control. Declining a full 32-item offer does not touch the level or its save",async()=>{
  const {plans,f,raw,root,network}=await setup();
  const before=[...raw];
  const steps=Array.from({length:32},(_,i)=>({do:"use",asset:"plant:fern",set:{x:i%8-3,z:Math.floor(i/8)}}));
  const result=await plans.run("propose",{steps});
  expect(result.ok,result.error).toBe(true);
  expect(plans.phase).toBe("review");
  plans.stop();
  expect(f.root).toBe(root);
  expect([...raw]).toEqual(before);
  expect(network).not.toHaveBeenCalled();
});
it("L. Control. A local script cannot approve its own plan or alter the sky",async()=>{
  const {f,root}=await setup();
  planRows(f);
  expect((await planCommand(f,"propose",{steps:[{do:"use",asset:"sky",set:{hour:1}}]})).ok).toBe(false);
  expect((await planCommand(f,"propose",{steps:lights})).ok).toBe(true);
  expect((await planCommand(f,"build",{steps:lights})).ok).toBe(false);
  expect(f.root).toEqual(root);
});
it("M. Control. Undo after installation finishes works on a layout-free world",async()=>{
  const {plans,f,root,raw}=await setup(undefined,true);
  await plans.ask(spot);await plans.build();
  expect(plans.phase,plans.line).toBe("done");
  await f.undo();
  expect(f.steps).toBe(0);
  expect(f.root).toBe(root);
  expect(raw.get("forge:last")).toBe(root);
  expect(f.recipe().studio).toBeUndefined();
});

it("N. Control. Loading another world without an intervening builder revokes the offer",async()=>{
  const {plans,f}=await setup();
  await plans.ask(spot);
  expect(plans.phase).toBe("review");
  await f.load(normalize({seed:8,terrain:{heightMm:0}}),"forge:other:");
  expect(plans.phase).toBe("idle");
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
});

it("O. Move it on the wrist should move a proposed lamp and keep the same design",async()=>{
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const rows=planRows(f);
  const press=(label:string)=>rows.find(row=>!row.hidden?.()&&row.label===label)!.act();
  const offer=await planCommand(f,"propose",{steps:[lights[0]]});
  expect(offer.ok).toBe(true);
  await press("Change something");
  await press("Move it");
  await press("Build it");
  expect.soft(f.blockout.state.lights.map(l=>l.x)).toEqual([5000]);
  expect.soft(f.recipe().studio?.models?.flatMap(m=>m.poses)??[]).toHaveLength(0);
  expect(f.recipe().studio?.effects?.[0]?.burst).toBeUndefined();
});

it("P. A hand edit and a second edit back to the same value retire the old claim", async()=>{
  const {plans,f}=await setup();
  await plans.run("propose",{steps:lights});
  await plans.build();
  visitAndLeave(f);
  const [left,right]=f.blockout.state.lights;
  await f.change({...f.blockout.state,lights:[left,{...right,power:35}]});
  await f.change({...f.blockout.state,lights:[left,right]});
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([right]);
});

it("Q. An identical replacement seat in a shared model stays even after another builder visits",async()=>{
  const {plans,f}=await setup();
  const steps=[0,2].map(x=>({do:"use",asset:"library:seat",set:{x,z:0,turn:90}}));
  expect(await plans.run("propose",{steps})).toMatchObject({ok:true});
  await plans.build();
  const seat=structuredClone(f.blockout.state.models![0]);
  visitAndLeave(f);
  await f.change({...f.blockout.state,models:[{...seat,poses:seat.poses.slice(0,1)}]});
  await f.change({...f.blockout.state,models:[seat]});
  await plans.takeBack();
  expect(f.blockout.state.models?.[0].poses).toEqual([seat.poses[1]]);
});

it("R. A declined desk button cannot approve the next review even with the same counts",async()=>{
  const {f}=await setup();
  const nodes:any[]=[];
  const node=()=>({dataset:{},style:{},children:[] as unknown[],setAttribute(){},
    append(...children:unknown[]){this.children.push(...children);},replaceChildren(...children:unknown[]){this.children=children;}});
  const create=document.createElement.bind(document);
  vi.spyOn(document,"createElement").mockImplementation((tag:string)=>["style","button","p","div","section"].includes(tag)?node() as any:create(tag));
  const draw=planStrip(f,{append(...args:unknown[]){nodes.push(...args);}} as unknown as ShadowRoot);
  expect(await planCommand(f,"propose",{steps:[lights[0]]})).toMatchObject({ok:true});
  draw(false);
  const [approve,,decline]=nodes[1].children[1].children;
  decline.onclick();
  expect(await planCommand(f,"propose",{steps:[lights[1]]})).toMatchObject({ok:true});
  const called=vi.spyOn(LocalPlans.prototype,"build");
  approve.onclick();
  await called.mock.results.at(-1)?.value;
  expect(f.blockout.state.lights).toHaveLength(0);
  draw(false);
  nodes[1].children[1].children[0].onclick();
  await called.mock.results.at(-1)?.value;
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([2000]);
});

it("S. Move preserves settings and offsets, and Explore only hides the current preview",async()=>{
  const {plans,f}=await setup();
  const steps=lights.map(({set,...step})=>({...step,set:{...set,power:37,color:"#aabbcc"}}));
  await plans.run("propose",{steps});
  plans.change();await plans.move();
  f.explore(true);
  expect(f.group.getObjectByName("forge-plan")?.visible).toBe(false);
  f.explore(false);
  expect(f.group.getObjectByName("forge-plan")?.visible).toBe(true);
  await plans.build();
  expect(f.blockout.state.lights.map(l=>[l.x,l.power,l.color])).toEqual([[5000,37,0xaabbcc],[7000,37,0xaabbcc]]);
});

it("T. Move after a rejected build still translates the original proposal",async()=>{
  const {plans,f}=await setup();
  expect(await plans.run("propose",{steps:[lights[0]]})).toMatchObject({ok:true});
  await f.change({...f.blockout.state,blocks:[{type:"wall",x:-1000,z:0,w:2000,h:2200,d:180,thickness:180,finish:"gray",y:4000}]});
  await plans.build();
  expect(plans.phase).toBe("problem");
  await plans.move();
  expect(plans.phase,plans.line).toBe("review");
  await plans.build();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([5000]);
  expect(f.recipe().studio?.effects).toBeUndefined();
});

it("U. The wrist cannot use a previously displayed approval for the next proposal",async()=>{
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const rows=planRows(f);
  const visible=(label:string)=>rows.find(row=>row.label===label&&!row.hidden?.())!;
  await planCommand(f,"propose",{steps:[lights[0]]});
  const build=visible("Build it");
  await visible("No").act();
  await planCommand(f,"propose",{steps:[lights[1]]});
  await build.act();
  expect(f.blockout.state.lights).toHaveLength(0);
  await visible("Build it").act();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([2000]);
});

it("V. A load during an unanswered installation cancels the swap and even a late reply",async()=>{
  const {plans,f}=await setup();
  await plans.run("propose",{steps:lights});
  const send=Workers.prototype.postMessage;
  let release!:()=>void;
  const held=new Promise<void>(resolve=>vi.spyOn(Workers.prototype,"postMessage").mockImplementationOnce(function(this:Workers,job){
    release=()=>send.call(this,job);resolve();
  }));
  const installing=plans.build();
  await held;
  await f.load(normalize({seed:8,terrain:{heightMm:0}}),"forge:other:");
  const root=f.root;
  await installing;
  release();
  await Promise.resolve();
  expect(plans.phase).toBe("idle");
  expect(f.group.getObjectByName("forge-plan")).toBeUndefined();
  expect(f.root).toBe(root);
  expect(f.recipe().studio).toBeUndefined();
});

it("W. A ground recheck needs a fresh approval even when no frame ran in between",async()=>{
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  const rows=planRows(f);
  const visible=(label:string)=>rows.find(row=>row.label===label&&!row.hidden?.())!;
  await planCommand(f,"propose",{steps:[lights[0]]});
  const build=visible("Build it");
  await f.change({...f.blockout.state,fill:211});
  f.blockout.terrain=()=>4100;
  await build.act();
  expect(f.blockout.state.lights).toHaveLength(0);
  await build.act();
  expect(f.blockout.state.lights).toHaveLength(0);
  await visible("Build it").act();
  expect(f.blockout.state.lights[0].y).toBe(7100);
});

it("X. Check here after a refusal must keep a scripted design",async()=>{
  const {f}=await setup();
  vi.spyOn(f,"inXR","get").mockReturnValue(true);
  vi.spyOn(f,"performancePlace").mockReturnValue({x:5,z:0} as never);
  const rows=planRows(f);
  const press=(label:string)=>rows.find(row=>row.label===label&&!row.hidden?.())!.act();
  await planCommand(f,"propose",{steps:[lights[0]]});
  await f.change({...f.blockout.state,blocks:[{type:"wall",x:-1000,z:0,w:2000,h:2200,d:180,thickness:180,finish:"gray",y:4000}]});
  await press("Build it");
  await press("Check here");
  await press("Build it");
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([5000]);
});

it("Y. An older identical lamp survives deletion of the new copy before Take it back", async()=>{
  const {f,plans}=await setup();
  await f.change({...f.blockout.state,lights:[hand]});
  expect(await plans.run("propose",{steps:lights})).toMatchObject({ok:true});
  await plans.build();
  expect(f.blockout.state.lights.map(l=>l.x)).toEqual([2000,0,2000]);
  await f.change({...f.blockout.state,lights:f.blockout.state.lights.slice(0,2)});
  await plans.takeBack();
  expect(f.blockout.state.lights).toEqual([hand]);
});
