import { expect, it, vi } from "vitest";
import * as T from "three";
import { forge } from "./particle-fixture.js";
import { yard, zone } from "./desk-course.js";
import { site } from "../src/fx-data.js";
import { Expedition } from "../src/dive.js";
import { Mechanics, PhysicsRoom } from "../src/mechanics.js";
import { Displays } from "../src/displays.js";
import type { Workshop } from "../src/fx.js";
import type { Blockout } from "../src/blockout.js";
import type { WorldKit } from "../../shared/world.js";

function controls(crate = false) {
  const say = vi.fn(), button = { style: {}, dataset: {}, setPointerCapture() {} } as unknown as HTMLButtonElement;
  vi.stubGlobal("document", {body:{append(){}},createElement:()=>button});
  vi.stubGlobal("matchMedia",()=>({matches:true}));
  let select!: (on:boolean, target:T.Object3D)=>void;
  const kit = {note(){},controls:{say,means:()=>({on:(_:string,fn:typeof select)=>select=fn,done(){}})}} as unknown as WorldKit;
  const b = {state:{},wind:{direct(){}},obstructed:()=>false} as unknown as Blockout;
  const group=new T.Group(),eye=new T.Vector3(),camera=new T.PerspectiveCamera();
  const left = new T.Mesh(),right = new T.Mesh();
  left.position.set(-.55,0,-1);
  right.position.set(.55,0,-1);
  if(crate)left.userData.crate=0;
  group.add(left,right);
  const fx = {list:[{...site(crate?"Crate":"Gate"),channel:1},{...site("Gate"),channel:2}],
    fixtures:new Map([[0,left],[1,right]]),travel:new Map(),travelRevision:0} as unknown as Workshop;
  const carrying=new Mechanics(kit,fx,b);
  const d=new Displays(group,kit,b,carrying);
  d.equipment(fx);
  d.play(true);
  const room=new PhysicsRoom(kit,"a".repeat(64),crate?1:0,undefined,fx,d.signals);
  Object.assign(carrying,{room,key:"a".repeat(64)});
  function face(item:T.Mesh) {
    camera.lookAt(item.position);
    d.update(eye,camera);
  }
  face(left);
  const down=()=>button.onpointerdown!({button:0,pointerId:7,stopPropagation(){}} as PointerEvent);
  const click=(detail=1)=>button.onclick!({detail,pointerId:7,stopPropagation(){}} as PointerEvent);
  return {left,right,face,d,button,down,click,say,select,carrying,room,b};
}

it("phone Use never opens a different gate if I turn before lifting my finger",()=>{
  const {down,click,face,right,d,button}=controls();
  expect(button.textContent).toContain("Open gate");
  down();face(right);click();
  expect(d.signals.levels).toBe(0);
  down();click();
  expect(d.signals.levels).toBe(2);
  click(0); // keyboard activation of the same on-screen button
  expect(d.signals.levels).toBe(0);
});

it("a use completed after I walk out of reach tells me why nothing happened",()=>{
  const {left,select,say,d}=controls();
  left.position.z=-4;
  select(true,left);
  expect(d.signals.levels).toBe(0);
  expect(d.signals.trace[0].reason).toBe("OUT OF REACH");
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/closer|reach/i));
});

it("Edit then Play between frames releases the carried crate and ends its physics room",()=>{
  const {d,carrying,room,down,click}=controls(true);
  const dispose=vi.spyOn(room,"dispose");
  down();click();
  expect(carrying.held).toBe(0);
  d.play(false);d.play(true);
  expect(carrying.held).toBeUndefined();
  expect(dispose).toHaveBeenCalledOnce();
});

it("a canceled Use tap cannot drop a crate I picked up with another input",()=>{
  const {d,down,click,carrying}=controls(true);
  down();
  expect(d.activate("KeyE")).toBe(true);
  expect(carrying.held).toBe(0);
  click();
  expect(carrying.held).toBe(0);
});

it("health falls only for the part of a dive spent without air",()=>{
  const single=new Expedition(), split=new Expedition();
  single.advance(41,true,false);
  split.advance(39.99,true,false);
  split.advance(.02,true,false);
  split.advance(.99,true,false);
  expect([single.air,split.air]).toEqual([0,0]);
  expect(single.health).toBeCloseTo(94);
  expect(split.health).toBeCloseTo(single.health);
  single.advance(2,false,false);
  expect(single.health).toBe(100);
  expect(single.air).toBe(0);
});

it("a rising lift will not push my head into a solid boundary",async()=>{
  const {f}=await forge(yard([], [zone("boundary",0,0,3,3,1.7,1)]));
  f.view.active=false;
  const before=JSON.stringify(f.recipe());
  f.explore(true);
  expect(f.playing).toBe(true);
  const head=new T.Vector3(0,1.6,0),deck=new T.Mesh();
  deck.scale.set(2.4,.2,2.4);
  deck.position.y=3.95;
  Object.assign(f.fx,{nodes:[site("Lift")]});
  f.fx.fixtures.set(0,deck);
  f.groundOffset=4;
  f.follow(head,1/60);
  expect(f.feet).toBeCloseTo(4.05);
  deck.position.y+=.15;
  f.follow(head,1/60);
  expect(f.volumes.clear(0,f.feet,0,1.6)).toBe(true);
  f.explore(false);
  expect(f.playing).toBe(false);
  expect(JSON.stringify(f.recipe())).toBe(before);
});

it("Edit and immediate replay start with fresh health even without an intervening draw",async()=>{
  const {gameInterface}=await import("../src/game.js");
  const {f}=await forge(yard([]));
  f.view.active=false;
  Object.assign(document,{querySelector:()=>null,addEventListener(){}});
  vi.stubGlobal("window",{addEventListener(){}});
  const kit=(f as unknown as {kit:WorldKit}).kit;
  const advance=vi.spyOn(Expedition.prototype,"advance");
  try {
    f.blockout.state.dive=1;
    const tick=gameInterface(kit,f);
    f.explore(true);
    f.fx.heatRate=20;
    tick(.1);
    const first=advance.mock.contexts[0];
    expect(first.health).toBe(98);
    f.explore(false);
    f.explore(true);
    f.fx.heatRate=0;
    tick(.1);
    expect(advance.mock.contexts[1].health).toBe(100);
  } finally { advance.mockRestore(); }
});

it("a phone press on Open cannot close the same gate just opened with A",()=>{
  const {d,face,left,b,down,click}=controls();
  Object.assign(b.state,{inputs:{vr:"A"}});
  face(left);
  expect(d.offer()).toEqual({word:"Open gate",on:"A"});
  down();
  expect(d.activate("xr:A")).toBe(true);
  expect(d.offer()?.word).toBe("Close gate");
  click();
  expect(d.signals.active(1)).toBe(true);
  down();click();
  expect(d.signals.active(1)).toBe(false);
});

it("a visitor can finish the last goal once, leave and play it from the start",()=>{
  const {d,b}=controls();
  d.play(false);
  Object.assign(b.state,{rules:[{when:"objective",input:1,channel:6,once:true,set:"on",title:"Open the gate"}]});
  d.play(true);
  d.signals.send(1,true);
  d.signals.rules!.updateRoom();
  d.signals.rules!.updateRoom();
  expect(d.signals.steady(6)).toBe(true);
  expect(d.signals.trace.filter(s=>s.source.startsWith("Objective "))).toHaveLength(1);
  d.play(false);
  expect(d.signals.rules).toBeUndefined();
  d.play(true);
  expect(d.signals.levels).toBe(0);
});
