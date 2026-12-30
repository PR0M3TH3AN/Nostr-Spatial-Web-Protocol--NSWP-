import { prepareRoots } from "../src/prepared-roots.js";
import { it, expect } from "vitest";
import * as T from "three";
import { detailAt, terrainDetail } from "../src/detail.js";
import { EditorEye, toMiddle } from "../src/editor-eye.js";
import { activeFocus } from "../src/voxel/residency.js";
import { ViewInstances, Visibility, TerrainMesh, worldBounds } from "../src/visibility.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";

function eye(x: number) {
  const c = new T.PerspectiveCamera(36, 1, .05, 100);
  c.position.set(x, 0, 0);
  c.updateMatrixWorld();
  return c;
}
it("chooses for the middle between the eyes, though the headset's camera stands in the left one", () => {
  const out = new T.Vector3(), headset = new T.ArrayCamera([eye(2 - .032), eye(2 + .032)]);
  headset.matrixWorld.copy(headset.cameras[0]!.matrixWorld);
  expect(toMiddle(headset, out).toArray()).toEqual([expect.closeTo(.032, 6), 0, 0]);
  // It already is the middle one, or there is only one.
  headset.matrixWorld.makeTranslation(2, 0, 0);
  expect(toMiddle(headset, out).length()).toBeCloseTo(0, 6);
  expect(toMiddle(eye(3), out).length()).toBe(0);
});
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

it("prunes distant canopy cells and preserves exhaustive stereo visibility after swaps and edits",()=>{
  const count=4096, geo=new T.BoxGeometry(1,3,1);
  geo.setAttribute("forgeFlex",new T.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(.5),1));
  const material=new T.MeshBasicMaterial();
  const canopy=new ViewInstances(geo,material,count,true),reference=new ViewInstances(geo,material,count);
  for (const m of [canopy,reference]) {
    for(let i=0;i<count;i++) {
      m.setMatrixAt(i,new T.Matrix4().makeTranslation((i%64-32)*4,0,(Math.floor(i/64)-32)*4));
      m.setColorAt(i,new T.Color(i,0,0));
    }
    m.rotation.y=.15;
    m.scale.set(.8,1,.9);
    m.updateMatrixWorld();
  }
  for(const yaw of [0,1,2,3,4,5]){
    if(yaw===3)for(const m of [canopy,reference]){
      m.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,6));
      m.instanceMatrix.needsUpdate=true;
    }
    const cameras=[eye(-.032),eye(.032)];
    for(const c of cameras){c.rotation.y=yaw;c.updateMatrixWorld();}
    const view=new T.FrustumArray().setFromArrayCamera(new T.ArrayCamera(cameras));
    const intersects=view.intersectsSphere.bind(view);
    let tests=0;
    view.intersectsSphere=s=>{tests++;return intersects(s);};
    const n=canopy.select(view);
    expect(tests).toBeLessThan(count/2);
    expect(n).toBeGreaterThan(0);
    expect(n).toBe(reference.select(view));
    expect(canopy.instanceColor!.array).toEqual(reference.instanceColor!.array);
    canopy.onBeforeRender();
    expect(canopy.count).toBe(n);
    canopy.onAfterRender();
    expect(canopy.count).toBe(count);
  }
});

it("targets the stereo midpoint through a rotated miniature, then culls at the new zoom",()=>{
  const table=new T.Group(),camera=new T.ArrayCamera([eye(-.032),eye(.032)]);
  const target=new T.Vector3(224,4,-136),focus=new EditorEye();
  const originals=camera.cameras.map(c=>c.matrixWorld.clone());
  table.rotateX(Math.PI/2).rotateY(.42);
  const objects=new ViewInstances(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),2);
  objects.setMatrixAt(0,new T.Matrix4().makeTranslation(0,4,0));
  objects.setMatrixAt(1,new T.Matrix4().makeTranslation(target.x,4,target.z));
  const tile=new TerrainMesh(new T.BoxGeometry(8,.1,8),new T.MeshBasicMaterial());
  tile.geometry.computeBoundingBox();
  tile.position.copy(target);
  table.add(objects,tile);
  const views=new Visibility();
  for(const scale of [.0017,.1]){
    table.scale.setScalar(scale);
    table.position.set(0,0,-1).sub(target.clone().multiplyScalar(scale).applyQuaternion(table.quaternion));
    table.updateMatrixWorld();
    expect(focus.update(camera,table,4,320)).toBe(true);
    expect(focus.position.y).toBeCloseTo(4+1/scale);
    expect(focus.target.distanceTo(target)).toBeLessThan(1e-8);
    const patch=activeFocus(focus.target,undefined);
    const geometry=tile.geometry.clone();
    geometry.userData.fullCount=24;
    geometry.boundingSphere=new T.Sphere(target.clone(),6);
    terrainDetail(geometry,focus.position);
    expect(geometry.drawRange.start).toBe(scale===.1?0:24);
    expect(detailAt(target.distanceToSquared(focus.position),0,12,40)).toBe(scale===.1?2:0);
    expect(patch).toEqual({x:224,z:-136});
    expect(activeFocus({x:225,z:-132},undefined,patch)).toBe(patch);
    expect(activeFocus(focus.target,{x:120,z:-64,radius:2},patch)).toEqual({x:120,z:-64,radius:4});
    views.begin(table,camera);
    expect(views.stats.selected).toBe(1);
    expect(tile.intersectsFrustum(new T.FrustumArray().setFromArrayCamera(camera))).toBe(true);
    views.end(table);
  }
  expect(camera.cameras.map(c=>c.matrixWorld)).toEqual(originals);
  for(const c of camera.cameras){c.rotateY(Math.PI);c.updateMatrixWorld();}
  expect(focus.update(camera,table,4,320)).toBe(false);
  views.begin(table,camera);
  expect(views.stats.selected).toBe(0);
  expect(tile.intersectsFrustum(new T.FrustumArray().setFromArrayCamera(camera))).toBe(false);
  views.end(table);
  expect(focus.update(eye(0),new T.Group(),4,320)).toBe(false);
});

it("moves the residency target uphill on a tilted map",()=>{
  const table=new T.Group(), camera=eye(120), focus=new EditorEye();
  camera.position.set(120,30,100);
  camera.lookAt(120,0,40);
  camera.updateMatrixWorld();
  expect(focus.update(camera,table,0,320,()=>12000)).toBe(true);
  expect(focus.target.distanceTo(new T.Vector3(120,12,64))).toBeLessThan(.0001);
});

it("keeps a canopy silhouette until both eyes see full fog and restores it on clearing",()=>{
  const material=new T.MeshLambertMaterial();
  const m=new ViewInstances(new T.BoxGeometry(1,2,1),material,1,true);
  const g=new T.Group(), views=new Visibility();
  g.add(m);
  m.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-60));
  g.updateMatrixWorld();
  const right=eye(.1), pair=new T.ArrayCamera([eye(0),right]);
  const visible=(depth:number)=>{
    views.begin(g,pair,depth);
    views.end(g);
    return views.stats.selected;
  };
  expect(visible(50)).toBe(0);
  expect(m.count).toBe(1);
  expect(visible(Infinity)).toBe(1);
  material.fog=false;
  expect(visible(50)).toBe(1);
  material.fog=true;
  right.position.z=-12;
  right.updateMatrixWorld();
  expect(visible(50)).toBe(1);
});

it("keeps live trunk collisions through cancelled and sliced region builds", () => {
  const planting = new Planting(new T.Group(),new Wind());
  const first = [{kind:"pine" as const,x:0,z:0}];
  planting.apply(first,()=>0,original,()=>true);
  const next = Array.from({length:920},(_,i)=>({
    kind:i<200?"pine" as const:"grass" as const,x:8000+(i%24)*1600,z:Math.floor(i/24)*1600
  }));
  const roots = prepareRoots(next,()=>0,()=>true,original);
  const cancelled = planting.stagePlants(roots,original);
  expect(cancelled.next().done).toBe(false);
  const work = planting.stagePlants(roots,original);
  let step = work.next(), slices = 0;
  while(!step.done){
    slices++;
    expect(planting.clear(0,0,0,1.8)).toBe(false);
    expect(planting.clear(8,0,0,1.8)).toBe(true);
    step = work.next();
  }
  expect(slices).toBeGreaterThan(1);
  step.value();
  expect(planting.clear(0,0,0,1.8)).toBe(true);
  expect(planting.clear(8,0,0,1.8)).toBe(false);
  planting.apply(first,()=>0,original,()=>true);
  expect(planting.clear(8,0,0,1.8)).toBe(true);
});

it("keeps terrain and rock bounds exact as the tabletop is scaled, tilted or mirrored",()=>{
  const box=new T.Box3(new T.Vector3(-3,1,-8),new T.Vector3(2,9,4));
  const out=new T.Box3();
  for(const matrix of [
    new T.Matrix4().makeTranslation(-8,9,2),
    new T.Matrix4().makeScale(.12,.42,.07).setPosition(-2,8,9),
    new T.Matrix4().makeRotationX(.65).setPosition(3,-8,1),
    new T.Matrix4().makeScale(-1,1,1)
  ])expect(worldBounds(out,box,matrix)).toEqual(box.clone().applyMatrix4(matrix));
});

it("tracks a valley below the datum at desktop life size",()=>{
  const camera=eye(120),focus=new EditorEye();
  camera.position.set(120,2,100);
  camera.lookAt(120,0,99);
  camera.updateMatrixWorld();
  expect(focus.update(camera,new T.Group(),4,320,()=>0)).toBe(true);
  expect(focus.target.distanceTo(new T.Vector3(120,0,99))).toBeLessThan(.0001);
});

it("draws near copies before far ones where asked, with their tint, and changes places only for more than half a metre", () => {
  const make = (near: boolean) => {
    const g = new T.Group(), m = new ViewInstances(new T.BoxGeometry(.1, .1, .1), new T.MeshBasicMaterial(), 4);
    [-9, -3, 50, -6].forEach((z, i) => { m.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, z)); m.setColorAt(i, new T.Color(i, 0, 0)); });
    m.nearFirst = near; g.position.set(0, 0, -1); g.add(m); g.updateMatrixWorld();
    return { g, m, views: new Visibility(), order: () => [0, 1, 2].map((i) => [m.instanceMatrix.array[16 * i + 14], m.instanceColor!.getX(i)]) };
  };
  const plain = make(false), a = make(true);
  for (const it of [plain, a]) { it.views.begin(it.g, eye(0)); expect(it.views.stats.selected).toBe(3); }
  expect(plain.order()).toEqual([[-9, 0], [-3, 1], [-6, 3]]);
  expect(a.order()).toEqual([[-3, 1], [-6, 3], [-9, 0]]);
  expect(a.m.count).toBe(4);
  // Standing still, nothing is sent again.
  const version = a.m.instanceMatrix.version;
  a.views.begin(a.g, eye(0));
  expect(a.m.instanceMatrix.version).toBe(version);
  // From behind the second one, looking the same way: the last is nearer than it by little, then by more.
  const at = (z: number) => { const c = new T.PerspectiveCamera(36, 1, .001, 100); c.position.z = z; c.rotation.y = Math.PI; c.updateMatrixWorld(); return c; };
  a.views.begin(a.g, at(-10.5));
  expect(a.order().map(([z]) => z)).toEqual([-9, -6, -3]);
});
