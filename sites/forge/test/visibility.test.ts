import { it, expect } from "vitest";
import * as T from "three";
import { ViewInstances, Visibility, TerrainMesh } from "../src/visibility.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";

function eye(x: number) {
  const c = new T.PerspectiveCamera(36, 1, .05, 100);
  c.position.set(x, 0, 0);
  c.updateMatrixWorld();
  return c;
}
it("keeps both eye edges, full shadow count, tint and fade through swaps without repeated uploads", () => {
  const g = new T.Group(), geo = new T.BoxGeometry(.1, .1, .1);
  const fade = new T.InstancedBufferAttribute(new Float32Array([1, 2, 3]), 1);
  geo.setAttribute("forgeFade", fade);
  const m = new ViewInstances(geo, new T.MeshBasicMaterial(), 3);
  g.add(m);
  for (const [i,x] of [30, -4, 4].entries()) {
    m.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0, -5));
    m.setColorAt(i, new T.Color(i+1,0,0));
  }
  g.scale.setScalar(.5);
  g.updateMatrixWorld();
  const views = new Visibility(), stereo = new T.ArrayCamera([eye(-2),eye(2)]);
  views.begin(g, stereo);
  expect(views.stats).toEqual({total:3, selected:2});
  expect(m.count).toBe(3);
  const version = m.instanceMatrix.version;
  for (let i=0; i<2; i++) {
    m.onBeforeRender();
    expect(m.count).toBe(2);
    expect(m.instanceMatrix.array[12]).toBe(4);
    expect(fade.getX(0)).toBe(3);
    expect(m.instanceColor!.getX(0)).toBe(3);
    m.onAfterRender();
    expect(m.count).toBe(3);
  }
  views.end(g);
  views.begin(g, stereo);
  expect(m.instanceMatrix.version).toBe(version);
  views.end(g);
  views.begin(g, eye(15));
  expect(views.stats.selected).toBe(1);
  expect(m.instanceMatrix.array[12]).toBe(30);
  views.end(g);
  m.onBeforeRender();
  expect(m.count).toBe(3);
  m.onAfterRender();
});

it("keeps collision and sound behind the viewer, and bypasses stale bounds during a brush preview", () => {
  const g = new T.Group(), planting = new Planting(g, new Wind()), pass = new Visibility();
  planting.apply([{kind:"pine",x:0,z:6000},{kind:"pine",x:0,z:8000}],()=>0,original,()=>true);
  g.updateMatrixWorld();
  pass.begin(g, eye(0));
  expect(pass.stats.selected).toBe(0);
  expect(planting.clear(0,0,6,1.7)).toBe(false);
  planting.proximity(0,5);
  expect(planting.trees).toBeGreaterThan(.9);
  pass.end(g);
  planting.preview(new Set([0,1]),()=>1000);
  pass.begin(g, eye(0));
  expect(pass.stats.selected).toBe(2);
  pass.end(g);
  planting.restore();
  pass.begin(g, eye(0));
  expect(pass.stats.selected).toBe(0);
});

it("rejects empty space in a terrain chunk while retaining the full detail sphere", () => {
  const g = new T.BoxGeometry(8,.1,8);
  g.computeBoundingBox();
  g.boundingSphere = new T.Sphere(new T.Vector3(),7);
  const m = new TerrainMesh(g, new T.MeshBasicMaterial());
  const view = new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera([eye(0)]));
  m.position.set(0,5,-5);
  m.updateMatrixWorld();
  expect(view.intersectsObject(m)).toBe(true);
  expect(m.intersectsFrustum(view)).toBe(false);
  m.position.y = 0;
  m.updateMatrixWorld();
  expect(m.intersectsFrustum(view)).toBe(true);
});

it("skips fully hazed terrain only beyond both eyes and restores after rendering",()=>{
  const g=new T.Group(), views=new Visibility();
  const m=new TerrainMesh(new T.BoxGeometry(8,1,8),new T.MeshBasicMaterial());
  m.geometry.computeBoundingBox();
  g.add(m);
  m.position.set(0,0,-60);
  g.updateMatrixWorld();
  const left=eye(0), right=eye(.1);
  const pair=new T.ArrayCamera([left,right]);
  views.begin(g,pair,50);
  expect(m.visible).toBe(false);
  views.end(g);
  expect(m.visible).toBe(true);
  right.position.z=-7;
  right.updateMatrixWorld();
  views.begin(g,pair,50);
  expect(m.visible).toBe(true);
  views.end(g);
  m.visible=false;
  views.begin(g,left,50);
  views.end(g);
  expect(m.visible).toBe(false);
});
