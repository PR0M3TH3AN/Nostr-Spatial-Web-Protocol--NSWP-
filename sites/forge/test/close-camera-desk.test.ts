// The real desk listeners, camera, boxes and handles, with made-up pointers: an adversary's tests of 28 December 2026, and some of ours.
import {expect,it,vi,afterEach} from "vitest";
import * as T from "three";
import {Forge} from "../src/forge.js";
import {Blockout} from "../src/blockout.js";
import {Overview} from "../src/overview.js";
import {newRecipe} from "../src/voxel/recipe.js";
import {TransformHandles} from "../src/transform-handles.js";

afterEach(()=>vi.unstubAllGlobals());
const V=T.Vector3,wall=(min:number,max:number)=>new T.Box3(new V(-4,0,min),new V(4,3,max));
function desk(boxes:T.Box3[]=[],side:64|640=64){
  const group=new T.Group(),view=new Overview(group),camera=new T.PerspectiveCamera(70,1,.1,1000);
  view.active=true;view.side=side;
  camera.position.y=1.5;camera.updateMatrixWorld();
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:1000,height:1000}),setPointerCapture(){}};
  const r=newRecipe(7,side);
  r.terrain={...r.terrain,baseMm:0,heightMm:0};
  const blockout={standing:Blockout.prototype.standing,holds:Blockout.prototype.holds,soil:()=>0,hiddenFloor:()=>false,
    ranges:boxes.map((bounds,start)=>({bounds,start,end:start+1,inverse:new T.Matrix4(),matrix:new T.Matrix4()})),
    colliders:boxes.map(box=>({box})),sketches:{aim(){return false;}},water:{crags:{hit(){return null;},holds(){return false;}}}};
  const f=Object.assign(Object.create(Forge.prototype),{camera,group,view,blockout,gizmo:new TransformHandles(),
    ray:new T.Raycaster(),kit:{controls:{add(){},run(){}}},renderer:{domElement:canvas,xr:{isPresenting:false}},
    recipe:()=>r,inputBox:new T.Box3(new V(-side/2,-8,-side/2),new V(side/2,24,side/2)),
    mode:"off",elevation:{cancel(){}},fx:{},pen:{cancel(){}},building:null,brush:{visible:false},note(){},zoomed(){}});
  const listens:Record<string,Function[]>={};
  vi.stubGlobal("document",{createElement:()=>({getContext:()=>null}),addEventListener(){},querySelector:()=>null});
  vi.stubGlobal("HTMLElement",class {});
  vi.stubGlobal("addEventListener",(key:string,run:Function)=>(listens[key]??=[]).push(run));
  f.listenDesk();
  const send=(type:string,opts={})=>{
    const e={type,target:canvas,composedPath:()=>[canvas],clientX:500,clientY:500,button:0,pointerId:1,
      preventDefault(){this.defaultPrevented=true;},stopPropagation(){},stopImmediatePropagation(){},defaultPrevented:false,...opts};
    for(const listen of listens[type]??[])listen(e);
    return e;
  };
  const eye=()=>group.worldToLocal(camera.position.clone());
  return {f,camera,group,view,eye,send};
}
it("one ordinary wheel step back in a small room keeps the eye out of the rear wall",()=>{
  const rear=wall(.25,.45),{eye,send}=desk([wall(-2.2,-2),rear]);
  expect(rear.containsPoint(eye())).toBe(false);
  send("wheel",{deltaY:100});
  expect(rear.containsPoint(eye()),"eye "+eye().toArray()).toBe(false);
});
it.each([64,640] as const)("T after a close look at level ground on a %i m map",side=>{
  const {view,camera,send,eye}=desk([],side);
  view.fit(camera,false);
  for(let i=0;i<75;i++)send("wheel",{deltaY:-100});
  expect(eye().y).toBeCloseTo(.15,4);
  send("keydown",{code:"KeyT"});
  expect(eye().y).toBeGreaterThan(0);
});
it("the way back from close over a slope ends where it began",()=>{
  // One meter up for every meter toward the viewer. The eye stands square to it, so lower over the ground than it is far from it.
  const {send,view,camera,eye,f}=desk([],640);
  const slope=(z:number)=>Math.max(0,z);
  f.blockout.soil=(_x:number,z:number)=>slope(z/1000)*1000;
  f.buried=(p:T.Vector3,room=.03)=>p.y-room<slope(p.z);
  f.sight=(from:T.Vector3,dir:T.Vector3)=>{
    const o=f.group.worldToLocal(from.clone()),d=dir.clone().applyQuaternion(f.group.quaternion.clone().invert()).normalize();
    for(let t=0;t<200;t+=.002)if(o.y+d.y*t<=slope(o.z+d.z*t))return o.clone().addScaledVector(d,t);
    return null;
  };
  view.frame(camera,new V(0,5,5),2,.8);
  const away=()=>eye().distanceTo(new V(0,5,5)),first=away();
  let steps=0;
  for(;steps<40&&away()>.2;steps++)send("wheel",{deltaY:-100});
  expect(eye().y-slope(eye().z)).toBeLessThan(.3);
  for(let i=0;i<steps;i++)send("wheel",{deltaY:100});
  expect(away()/first).toBeGreaterThan(.95);expect(away()/first).toBeLessThan(1.05);
});
it("two fingers on a touchpad zoom the map and never the page: as far as they spread, and Ctrl with a wheel as a wheel",()=>{
  // A browser hands on a pinch as a wheel with Ctrl, a hundred for the whole of e: so the map stays under the fingers.
  for(const [deltaY,grows] of [[-5,.05],[-100,.15],[-3.3,.033]]){
    const {send,view}=desk([wall(-2.2,-2)]);
    const e=send("wheel",{deltaY,deltaMode:0,ctrlKey:true});
    expect([e.defaultPrevented,view.grain]).toEqual([true,expect.closeTo(Math.exp(grows),6)]);
  }
  // On foot, and over anything but the map, it stays the browser's.
  const {send,view,f}=desk();
  expect(send("wheel",{deltaY:-5,ctrlKey:true,target:{}}).defaultPrevented).toBe(false);
  view.active=false;f.mode="add";
  expect(send("wheel",{deltaY:-5,ctrlKey:true}).defaultPrevented).toBe(false);
});

it("pinch toward a recessed wall cannot put the camera inside the adjacent jamb",()=>{
  const jamb=new T.Box3(new V(-4,0,-1.65),new V(-.02,3,-1.45));
  const {eye,send}=desk([wall(-2.2,-2),jamb]);
  for(const [pointerId,clientX] of [[1,450],[2,550]])send("pointerdown",{pointerType:"touch",pointerId,clientX});
  // Spread in seven small steps. The midpoint moves to the right.
  for(let x=600;x<=900;x+=50){
    send("pointermove",{pointerType:"touch",pointerId:2,clientX:x,buttons:1});
    expect(jamb.containsPoint(eye()),"at "+x+" eye "+eye().toArray()).toBe(false);
  }
});

import {Landscape,waterHeight} from "../src/landscape.js";
import {studio,layout} from "../src/voxel/studio.js";
it("a wheel approach from above a lake keeps the visible water under the pointer",()=>{
  const {view,camera,send,eye,f}=desk();
  const s=layout({...studio(),sea:1000});
  const plan=new Landscape();plan.refreshChannels(s);
  f.recipe().studio=s;f.blockout.plan=plan;
  const water=waterHeight(plan,0,0)/1000;
  expect(water).toBe(1);
  view.fit(camera,false);
  for(let i=0;i<60;i++)send("wheel",{deltaY:-100});
  expect(eye().y,"water at "+water).toBeGreaterThan(water);
  expect(eye().y).toBeCloseTo(water+.15,3);
  // From below it nothing holds the view back from the bed, and neither does it once something down there is chosen.
  view.approach(f.camera.getWorldPosition(new V()),f.group.localToWorld(new V(eye().x,0,eye().z)),2);
  expect(eye().y).toBeLessThan(water);
  for(let i=0;i<60;i++)send("wheel",{deltaY:-100});
  expect(eye().y).toBeCloseTo(.15,3);
  view.fit(camera,false);
  f.handles.show({parent:f.group,center:new V(0,.2,0),extent:new V(.4,.4,.4),yaw:0,axes:"xz",step:50,angle:15,commit(){}},camera,false);
  for(let i=0;i<60;i++)send("wheel",{deltaY:-100});
  expect(eye().y).toBeCloseTo(.15,3);
});
it("Fit from a look up under a bridge keeps a floor selection above soil",()=>{
  const {view,camera,group,eye,f}=desk();
  const bridge=new V(0,3,0);
  view.fit(camera,false);
  view.frame(camera,bridge,1);
  view.orbit(group.localToWorld(bridge.clone()),0,2-view.inclination);
  expect(eye().y).toBeGreaterThan(0);
  f.syncHandles=()=>{};
  f.handles.show({parent:group,center:new V(0,.1,0),extent:new V(2,.2,2),yaw:0,axes:"xyzrs",step:50,angle:15,commit(){}},camera,false);
  expect(f.lookAtChosen()).toBe(true);
  expect(eye().y).toBeGreaterThan(0);
});
it("Fit looks at a thing between walls from where it is seen",()=>{
  // A shelf stands against the inner side of a high wall, on the side the map is seen from.
  const {view,camera,eye,f,group}=desk([wall(1.2,1.4)]);
  view.fit(camera,false);
  f.syncHandles=()=>{};
  f.handles.show({parent:group,center:new V(0,.5,.9),extent:new V(1,1,.4),yaw:0,axes:"xyzrs",step:50,angle:15,commit(){}},camera,false);
  expect(f.lookAtChosen()).toBe(true);
  const from=eye(),to=new V(0,.5,.9),met=new T.Ray(from,to.clone().sub(from).normalize()).intersectBox(wall(1.2,1.4),new V());
  expect(met===null||met.distanceTo(from)>to.distanceTo(from),"eye "+from.toArray()).toBe(true);
});
it("a finger lost out of two leaves the other one its hold",()=>{
  const {send,eye}=desk([wall(-2.2,-2)]);
  for(const [pointerId,clientX] of [[1,450],[2,550]])send("pointerdown",{pointerType:"touch",pointerId,clientX});
  send("lostpointercapture",{pointerId:2});
  const before=eye();
  send("pointermove",{pointerType:"touch",pointerId:2,clientX:900,buttons:0});
  expect(eye().distanceTo(before)).toBeCloseTo(0,6);
  send("pointermove",{pointerType:"touch",pointerId:1,clientX:460,buttons:1});
  expect(eye().distanceTo(before)).toBeGreaterThan(.01);
  expect(eye().distanceTo(before)).toBeLessThan(.1);
});
it("pan ends on unexpected loss of pointer capture",()=>{
  const {send,eye}=desk([wall(-2.2,-2)]);
  send("pointerdown",{button:1,buttons:4});
  send("pointermove",{clientX:560,buttons:4});
  const before=eye();
  send("lostpointercapture");
  send("pointermove",{clientX:690,buttons:0});
  expect(eye().distanceTo(before)).toBeCloseTo(0,6);
});
it("outside pointerup commits once, loss, blur, menu and disconnect restore without another commit",()=>{
  const {send,f,camera,group}=desk();
  const edits:number[]=[];
  f.blockout.onDot=()=>false;f.dotRay=new T.Ray();f.dotFrame=new T.Matrix4();
  f.syncHandles=()=>{};
  f.handles.show({parent:group,center:new V(0,1.5,-3),extent:new V(1,1,1),yaw:0,axes:"x",step:50,angle:15,
    commit:(_op:string,n:number)=>edits.push(n)},camera,false);
  for(const end of ["outside","pointercancel","lostpointercapture","blur","covered"]){
    f.kit.editorCovered=()=>false;
    send("pointerdown",{clientX:560,buttons:1});
    expect(f.handles.dragging).toBe(true);
    send("pointermove",{clientX:625,buttons:1});
    if(end==="covered")f.kit.editorCovered=()=>true;
    else if(end!=="outside")send(end);
    send("pointerup",{clientX:1100,buttons:0});
    send("lostpointercapture");
    expect(f.handles.dragging).toBe(false);
    expect(edits).toHaveLength(1);
  }
  f.triggerWas=[];f.upper=[];f.late={drop(){}};
  const ray=(x:number)=>new T.Ray(new V(0,1.5,0),new V(x,0,-3).normalize());
  expect(f.handles.point(ray(.25),-1,true)).toBe(true);
  f.handles.move(ray(.45),-1);
  f.disconnectHand(0);
  f.handles.end(-1);
  expect(f.handles.dragging).toBe(false);
  expect(edits).toHaveLength(1);
});
it.each([64,640] as const)("plain wheel in and Fit back out restore overview and clip distance at %i m",side=>{
  const {send,group,view,camera,f}=desk([],side);
  Object.assign(f,{built:true,resetMotion(){},brushSizes(){},closeStudio(){},setMode(){},placeSigns(){},syncHandles(){}});
  f.kit.controls.run=(name:string)=>{if(name==="forge-fit"&&!f.lookAtChosen())f.toggleView(true);};
  view.fit(camera,false);
  const before=group.matrixWorld.clone();
  for(let i=0;i<60;i++)send("wheel",{deltaY:-100});
  expect(camera.near).toBeLessThan(.1);
  send("keydown",{code:"KeyF"});
  expect(camera.near).toBe(.1);
  expect(group.matrixWorld.equals(before)).toBe(true);
  // Into a headset from close by: it takes the kit's own distance, not the one for a wall 15 cm away.
  for(let i=0;i<60;i++)send("wheel",{deltaY:-100});
  expect(camera.near).toBeLessThan(.1);
  Object.defineProperty(f,"inXR",{value:true,configurable:true});
  f.keepNear();
  expect(camera.near).toBe(.1);
});
