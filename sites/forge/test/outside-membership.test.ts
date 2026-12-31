import * as T from "three";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {OutsideView} from "../src/outside-view.js";
import type {Cell,Rooms} from "../src/room-view.js";
import {ViewInstances} from "../src/visibility.js";

beforeEach(()=>{vi.spyOn(performance,"now").mockReturnValue(0);});
afterEach(()=>{vi.restoreAllMocks();});

const identity=new T.Matrix4();
function room(block:number,x=block*8):Cell{
  return {block,box:new T.Box3(new T.Vector3(x,-2,-2),new T.Vector3(x+4,2,2)),holes:[],floor:-2};
}
function fixture(cells:Cell[]){
  let checked=0;
  const plans=cells.map(({box})=>({inverse:identity,bounds:{
    intersectsBox(b:T.Box3){checked++;return box.intersectsBox(b);}
  }}));
  const rooms={walls:{plans},may:1,room:(i:number)=>cells[i],behind:()=>null};
  const view=new OutsideView(rooms as unknown as Rooms);
  const eyes=[new T.PerspectiveCamera(90,1,.05,300),new T.PerspectiveCamera(90,1,.05,300)];
  const renderer={getDrawingBufferSize:(v:T.Vector2)=>v.set(1680,1760)} as T.WebGLRenderer;
  function begin(x:number,z=9,clip=-Infinity,separation=.064){
    eyes.forEach((e,i)=>{e.position.set(x+(i-.5)*separation,0,z);e.updateMatrixWorld();});
    return view.begin(eyes,identity,clip);
  }
  return {view,begin,checked:()=>checked,pixels:()=>view.pixels(renderer,eyes),eyes};
}
function batch(xs:number[],size=.4){
  const m=new ViewInstances(new T.BoxGeometry(size,size,size),new T.MeshBasicMaterial(),xs.length);
  xs.forEach((x,i)=>m.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,0)));
  return m;
}

it("tests static containment once on a walk past 32 rooms, including a copy outside every room",()=>{
  const {view,begin,checked}=fixture(Array.from({length:32},(_,i)=>room(i)));
  const interior=batch(Array.from({length:16},(_,i)=>(i+16)*8+2)),exterior=batch([-4]);
  while(view.preparing)begin(0);
  for(let step=0;step<=10;step++){
    expect(begin(step*.1)).toBe(true);
    expect(view.omit(interior)).toBe(true);
    expect(view.omit(exterior)).toBe(false);
    // 17 + 18 + ... + 32, plus 32 misses. The ten steps used to repeat all 424.
    expect(checked()).toBe(424);
  }
});

it("retains live doorway checks, mirror clipping, late rooms and overlapping enclosures",()=>{
  const window=room(1,0);
  window.holes.push({axis:"z",far:true,min:new T.Vector3(1.6,-1,2),max:new T.Vector3(2.4,1,2)});
  const {view,begin}=fixture([room(0,20),window,room(2,0)]);
  const mesh=batch([2]);
  begin(9);expect(view.omit(mesh)).toBe(false); // no matching room yet
  begin(9);expect(view.omit(mesh)).toBe(true);  // side of the window
  begin(2);expect(view.omit(mesh)).toBe(true);  // second closed envelope
  begin(2,9,0);expect(view.omit(mesh)).toBe(false);
  expect(begin(2,9,-Infinity,.3)).toBe(false);  // eyes beyond the shared margin

  const single=fixture([room(0,20),window]);
  single.begin(9);single.begin(9);
  expect(single.view.omit(mesh)).toBe(true);
  single.begin(2);
  expect(single.view.omit(mesh)).toBe(false);
});

it("invalidates memberships when a batch or instance moves, or the geometry grows in place",()=>{
  const {view,begin}=fixture([room(0)]);
  const mesh=batch([2]);
  const hidden=()=>{begin(2);return view.omit(mesh);};
  expect(hidden()).toBe(true);
  mesh.matrix.makeTranslation(10,0,0);expect(hidden()).toBe(false);
  mesh.matrix.identity();expect(hidden()).toBe(true);
  mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(6,0,0));
  mesh.instanceMatrix.needsUpdate=true;
  expect(hidden()).toBe(false);
  mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(2,0,0));
  mesh.instanceMatrix.needsUpdate=true;
  expect(hidden()).toBe(true);
  mesh.geometry.boundingBox!.expandByScalar(3);
  expect(hidden()).toBe(false);
});

it("reuses projected size only while the shared eye and both projections still agree",()=>{
  const {view,begin,pixels,eyes}=fixture([]);
  const mesh=batch([0],.01);
  const distance=vi.spyOn(T.Box3.prototype,"distanceToPoint");
  const small=(z:number)=>{begin(0,z);pixels();return view.omit(mesh);};
  expect(small(50)).toBe(true);
  for(let i=0;i<10;i++)expect(small(50)).toBe(true);
  expect(distance).toHaveBeenCalledTimes(1);
  eyes[1]!.zoom=6;eyes[1]!.updateProjectionMatrix();
  expect(small(50)).toBe(false);
  expect(small(150)).toBe(true);
});
