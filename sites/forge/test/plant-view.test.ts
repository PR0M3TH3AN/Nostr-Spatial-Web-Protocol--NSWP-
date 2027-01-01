import { it, expect } from "vitest";
import * as T from "three";
import { ViewInstances, Visibility } from "../src/visibility.js";

function eye(x=0){
  const c=new T.OrthographicCamera(-1,1,1,-1,.05,50);
  c.position.x=x;c.updateMatrixWorld();
  return c;
}

function grove(count=1){
  const g=new T.BufferGeometry(), wind=new T.Vector4(1,0,0,0);
  // The trunk stands just to the right. The crown reaches left above the view.
  // Their common sphere and box both touch the image, neither triangle does.
  g.setAttribute("position",new T.Float32BufferAttribute([1.15,0,0,1.25,0,0,1.2,.8,0, 0,2,0,1,2,0,0,3,0],3));
  g.setAttribute("forgeFlex",new T.Float32BufferAttribute([.25,0,.25,0,.25,0, .5,0,.5,0,.5,0],2));
  g.setIndex(Array.from({length:3600},(_,i)=>i%6));
  const trees=new ViewInstances(g,new T.MeshBasicMaterial({side:T.DoubleSide}),count);
  for(let i=0;i<count;i++)trees.setMatrixAt(i,new T.Matrix4().makeTranslation(-i,0,-4));
  const group=new T.Group().add(trees), view=new Visibility();
  group.updateMatrixWorld();
  return {trees,wind,show:(camera:T.Camera)=>{
    view.begin(group,camera);trees.onBeforeRender();const n=trees.count;
    trees.onAfterRender();view.end(group);return n;
  }};
}

it("skips a whole tree only when every branch misses both eyes, including the wind",()=>{
  const {trees,wind,show}=grove();
  expect(show(eye())).toBe(1);
  trees.boundTree(wind);
  expect(show(new T.ArrayCamera([eye(),eye(.04)]))).toBe(0);
  expect(trees.count).toBe(1);
  expect(show(new T.ArrayCamera([eye(),eye(.2)]))).toBe(1);
  wind.z=1;
  expect(show(eye())).toBe(1);
  wind.z=0;
  trees.frustumCulled=false;
  expect(show(eye())).toBe(1);
});

it("keeps both faces, the full shadow batch and stable GPU slots on repeated views",()=>{
  const {trees,wind,show}=grove(2);
  trees.boundTree(wind);
  const index=trees.geometry.index;
  expect(show(eye())).toBe(1);
  expect(trees.count).toBe(2);
  expect(trees.instanceMatrix.array[12]).toBe(-1);
  const version=trees.instanceMatrix.version;
  expect(show(eye())).toBe(1);
  expect(trees.instanceMatrix.version).toBe(version);
  expect(trees.geometry.index).toBe(index);
  expect(index!.version).toBe(0);
  trees.setMatrixAt(1,new T.Matrix4().makeRotationY(Math.PI).setPosition(1,0,-4));
  expect(show(eye())).toBe(2);
});

it("encloses a triangle crossing the view even when its first corner is outside",()=>{
  const {trees,wind,show}=grove();
  trees.geometry.getAttribute("position").setX(1,-3);
  trees.boundTree(wind);
  expect(show(eye())).toBe(1);
  // A tilted, mirrored editor table changes the clipping planes in tree space.
  trees.parent!.scale.set(-.3,.3,.3);
  trees.parent!.rotation.x=.28;
  trees.parent!.updateMatrixWorld();
  expect(show(eye())).toBe(1);
});
