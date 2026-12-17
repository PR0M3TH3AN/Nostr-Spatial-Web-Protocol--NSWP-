import { expect, it, vi } from "vitest";
import * as T from "three";
import { ViewInstances } from "../src/visibility.js";

function scene() {
  const camera = new T.PerspectiveCamera(40,1,.05,100);
  const view = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const m = new ViewInstances(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial(),2048);
  const matrix = new T.Matrix4();
  m.count = 1024;
  for(let i=0;i<m.count;i++)m.setMatrixAt(i,matrix.makeTranslation(i%2?0:10,0,-5));
  return {m,view};
}

it("uses cached local spheres across swaps and parent movement, retaining the full shadow batch",()=>{
  const {m,view}=scene();
  const reads=vi.spyOn(m,"getMatrixAt");
  m.computeBoundingSphere();
  reads.mockClear();
  expect(m.select(view)).toBe(512);
  const version=m.instanceMatrix.version;
  for(let i=0;i<5;i++)expect(m.select(view)).toBe(512);
  expect(m.instanceMatrix.version).toBe(version);
  m.matrixWorld.makeScale(.25,.25,.25).setPosition(-2.5,0,0);
  expect(m.select(view)).toBe(512);
  expect(m.instanceMatrix.array[12]).toBe(10);
  expect(m.count).toBe(1024);
  expect(reads).not.toHaveBeenCalled();
});

it("invalidates bounds before rejecting the full batch on pose, count, and direct preview updates",()=>{
  const {m,view}=scene();
  m.count=1;
  expect(m.select(view)).toBe(0);
  m.count=2;
  expect(m.select(view)).toBe(1);
  m.setMatrixAt(0,new T.Matrix4().makeTranslation(10,0,-5));
  expect(m.select(view)).toBe(0);
  m.frustumCulled=false;
  m.instanceMatrix.array[12]=0;
  m.instanceMatrix.needsUpdate=true;
  expect(m.select(view)).toBe(2);
  m.frustumCulled=true;
  expect(m.select(view)).toBe(1);
  m.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,-5));
  expect(m.select(view)).toBe(2);
});

it("keeps wind-bent tips just outside the frustum, including nonuniform scale",()=>{
  const geometry=new T.BoxGeometry(.1,.1,.1);
  geometry.setAttribute("forgeFlex",new T.Float32BufferAttribute([.5],1));
  const m=new ViewInstances(geometry,new T.MeshBasicMaterial(),2);
  const {view}=scene();
  m.setMatrixAt(0,new T.Matrix4().makeTranslation(10,0,-5));
  m.setMatrixAt(1,new T.Matrix4().makeScale(2,1,1).setPosition(2.9,0,-5));
  expect(m.select(view)).toBe(1);
  expect(m.select(view)).toBe(1);
  expect(m.instanceMatrix.array[12]).toBeCloseTo(2.9);
});
