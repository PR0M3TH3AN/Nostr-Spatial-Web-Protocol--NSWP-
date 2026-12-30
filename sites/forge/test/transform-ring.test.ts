// The turn ring and the arrows seen end-on: an adversary's tests of 28 December 2026.
import {expect,it} from "vitest";
import * as T from "three";
import {TransformHandles,type Operation} from "../src/transform-handles.js";
const V=T.Vector3;
function handles(xr=false,axes="r",offset=0){
  const parent=new T.Group(),h=new TransformHandles(),changes:[Operation,number][]=[];
  const cameras=[-.032,.032].map(x=>{
    const eye=new T.PerspectiveCamera(70,1,.01,100);
    eye.position.set(x,offset,3);
    eye.updateMatrixWorld();
    return eye;
  });
  const camera=xr?new T.ArrayCamera(cameras):new T.PerspectiveCamera(70,1,.01,100);
  camera.position.set(0,offset,3);camera.updateMatrixWorld();
  const s={parent,axes,extent:new V(1,1,1),center:new V(),yaw:0,step:1,angle:1,
    commit:(op:Operation,v:number)=>changes.push([op,v])};
  h.show(s,camera,xr);
  const span=h.root.children[0].scale.x;
  const ray=(at:T.Vector3,from=new V(0,offset,3))=>new T.Ray(from,at.clone().sub(from).normalize());
  const ring=(deg:number)=>new V(Math.sin(deg*Math.PI/180),0,Math.cos(deg*Math.PI/180)).multiplyScalar(1.22*span);
  return {h,changes,span,ray,ring,cameras};
}

it.each([0,.02,.1,.4,1.2])("the near half turns right for the same rightward movement along the ring, seen from %f m above it",offset=>{
  const {h,changes,ray,ring}=handles(false,"r",offset);
  const bad:number[][]=[];
  for(let i=-45;i<=35;i++){
    expect(h.point(ray(ring(i)),5,true)).toBe(true);
    h.move(ray(ring(i+10)),5);
    h.end(5);
    const v=changes.pop()?.[1]??0;
    if(v<=0)bad.push([i,v]);
  }
  expect(bad.length,JSON.stringify(bad.slice(0,10))).toBe(0);
});
it("the far half can still be taken where it is seen apart from the near one",()=>{
  const {h,changes,ray,ring}=handles(false,"r",1.2);
  expect(h.point(ray(ring(180)),5,true)).toBe(true);
  h.move(ray(ring(190)),5);
  h.end(5);
  expect(changes.pop()?.[1]).toBeCloseTo(10,0);
});
it.each([false,true])("hides the straight-on axis and commits once per completed drag, XR %s",xr=>{
  const {h,changes,ray,span,cameras}=handles(xr,"xyz");
  for(const camera of cameras)expect(h.point(ray(new V(0,0,.8*span),camera.position),1)).toBe(false);
  const id=xr?-1:1,from=xr?new V(.2,-.2,2.55):new V(0,0,3);
  const at=(x:number)=>ray(new V(x*span,0,0),from);
  for(const cancel of [true,false]){
    expect(h.point(at(.7),id,true)).toBe(true);
    for(const x of [.8,.95,1.2])h.move(at(x),id);
    h.end(id+2);
    expect(h.dragging).toBe(true);
    h.end(id,cancel);h.end(id);
    expect(changes).toHaveLength(cancel?0:1);
  }
  expect(changes[0]).toEqual(["x",Math.round(.5*span*1000)]);
});
it("a shape in a headset has no rings: with Rotate chosen the hand that took it turns it, and the strongest way wins",()=>{
  const parent=new T.Group(),h=new TransformHandles(),changes:[string,number][]=[],shown:[string,number][]=[],camera=new T.PerspectiveCamera(70,1,.01,100);
  parent.rotation.y=.7;parent.updateMatrixWorld();
  camera.position.set(0,.4,3);camera.updateMatrixWorld();
  const s={parent,axes:"xyzruv",extent:new V(1,1,1),center:new V(),yaw:0,step:1,angle:15,commit:(op:Operation,v:number)=>changes.push([op,v]),
    lean:{yaw:0,pose:new T.Quaternion(),commit:(axis:"x"|"z",v:number)=>changes.push(["lean "+axis,v]),preview:(axis:"x"|"z",v:number)=>shown.push([axis,v])}};
  h.show(s,camera,true);expect(h.byHand).toBe(false);
  h.grip="rotate";h.show(s,camera,true);expect(h.byHand).toBe(true);
  // As the hand holds it anyway, and then turned about the piece's own side by so many degrees.
  const held=new T.Quaternion().setFromEuler(new T.Euler(.4,1.1,-.3)),about=(x:number,y:number,z:number,deg:number)=>
    new T.Quaternion().setFromAxisAngle(new V(x,y,z).normalize().applyQuaternion(parent.quaternion),deg*Math.PI/180).multiply(held);
  h.take(held,-1);h.turnBy(about(1,0,0,3),-1);expect(shown).toEqual([]);
  h.turnBy(about(1,.2,.1,33),-1);expect(shown.at(-1)).toEqual(["x",30]);
  h.turnBy(about(1,.2,.1,33),-1,true);expect(shown.at(-1)![1]).toBe(32);
  h.end(-1);expect(changes).toEqual([["lean x",32]]);
  h.take(held,-1);h.turnBy(about(0,1,0,-44),-1);h.end(-1);expect(changes.at(-1)).toEqual(["turn",-45]);
  h.take(held,-1);h.turnBy(about(0,0,1,44),-1);h.end(-1,true);h.take(held,-1);h.end(-1);expect(changes).toHaveLength(2);
  h.show(s,camera,false);expect(h.byHand).toBe(false);
});
