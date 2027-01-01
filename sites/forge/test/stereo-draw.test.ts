import { it, expect } from "vitest";
import * as T from "three";
import { StereoDraw } from "../src/stereo-draw.js";
import { TerrainMesh, ViewInstances } from "../src/visibility.js";

function eyes() {
  const cameras = [-.04,.04].map((x,i) => {
    const c = new T.PerspectiveCamera(90,1,.01,50);
    c.position.x = x;
    c.layers.enable(i + 1);
    c.updateMatrixWorld();
    return c;
  });
  const xr = new T.ArrayCamera(cameras);
  xr.layers.mask = 7;
  return xr;
}
function place(g:T.Group, m:T.Material, x:number, z=-2) {
  const geo = new T.BoxGeometry(.01,.01,.01);
  geo.clearGroups();
  const mesh = new ViewInstances(geo,m,1);
  mesh.staticStudio = true;
  mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(x,0,z));
  mesh.computeBoundingSphere();
  mesh.computeBoundingBox();
  g.add(mesh);
  return mesh;
}
it("masks the proven opposite eye only, and restores the original masks",()=>{
  const g=new T.Group(), m=new T.MeshStandardMaterial(), xr=eyes();
  const left=place(g,m,-2), right=place(g,m,2), both=place(g,m,0);
  const land=new TerrainMesh(new T.BoxGeometry(.01,.01,.01),m);
  land.geometry.computeBoundingBox(); land.position.set(-2,0,-2);
  g.add(land); g.updateMatrixWorld();
  const pass=new StereoDraw(true,false);
  pass.begin(g,xr);
  expect([left,right,both,land].map(c=>c.layers.mask)).toEqual([2,4,1,2]);
  expect(pass.stats.oneEye).toBe(3);
  pass.end();
  expect([left,right,both,land].map(c=>c.layers.mask)).toEqual([1,1,1,129]);
  xr.cameras[1].layers.mask=7;
  pass.begin(g,xr);
  expect(left.layers.mask).toBe(1);
});
it("leaves unrelated layers, shadow casters, animated and hidden objects alone",()=>{
  const g=new T.Group(),m=new T.MeshStandardMaterial(),xr=eyes();
  const a=place(g,m,2),b=place(g,m,2),c=place(g,m,2),d=place(g,m,2);
  a.layers.enable(6);b.castShadow=true;c.staticStudio=false;d.visible=false;
  const pass=new StereoDraw(true,true);
  for(let i=0;i<6;i++){pass.begin(g,xr);pass.end();}
  expect(pass.stats.oneEye).toBe(0);
  expect(pass.stats.saved).toBe(0);
  expect(a.layers.mask).toBe(65);
  expect(d.visible).toBe(false);
});
it("combines stable visible pieces by finish and preserves instance-space shader inputs",()=>{
  const g=new T.Group(),m=new T.MeshStandardMaterial(),xr=eyes();
  const a=place(g,m,-.5),b=place(g,m,.5),other=place(g,m.clone(),0);
  const glass=new T.MeshStandardMaterial({transparent:true});
  const c=place(g,glass,0),d=place(g,glass,.3);
  const pass=new StereoDraw(true,true);
  for(let i=0;i<5;i++){pass.begin(g,xr);pass.end();}
  pass.begin(g,xr);
  expect(pass.stats.saved).toBe(1);
  const packed=g.children.at(-1) as T.InstancedMesh;
  expect(packed.material).toBe(m);
  expect(packed.geometry.index!.count).toBe(72);
  const matrices=packed.geometry.attributes.instanceMatrix;
  expect(matrices.itemSize).toBe(16);
  for(const [i,obj] of [a,b].entries())for(let j=0;j<24;j++)
    expect(matrices.array.slice((24*i+j)*16,(24*i+j+1)*16)).toEqual(obj.instanceMatrix.array);
  expect([a,b,other,c,d].map(o=>o.visible)).toEqual([false,false,true,true,true]);
  pass.end();
  expect(g.children).toHaveLength(5);
  expect(a.visible&&b.visible).toBe(true);
  b.visible=false;
  pass.begin(g,xr);
  expect(pass.stats.saved).toBe(0);
  pass.end();
  b.visible=true;
  b.setMatrixAt(0,new T.Matrix4().makeTranslation(1,0,-2));
  b.instanceMatrix.needsUpdate=true;
  pass.begin(g,xr);
  expect(pass.stats.saved).toBe(0);
  pass.clear();
  expect(g.children).toHaveLength(5);
});
it("checks actual shadow refreshes and all active terrain members for an eye-only packet",()=>{
  const g=new T.Group(),m=new T.MeshStandardMaterial(),xr=eyes();
  function terrain(x:number){
    const t=new TerrainMesh(new T.BoxGeometry(.01,.01,.01).translate(x,0,-2),m);
    t.geometry.computeBoundingBox();
    return t;
  }
  const left=terrain(-2),right=terrain(2),packet=terrain(0);
  left.castShadow=true;
  packet.name="forge-terrain-batch";
  packet.frustumCulled=false;
  packet.userData.members=[left];
  g.add(left,packet);
  const pass=new StereoDraw(true,false);
  pass.begin(g,xr,true);
  expect([left.layers.mask,packet.layers.mask]).toEqual([129,2]);
  pass.end();
  packet.userData.members.push(right);
  pass.begin(g,xr,false);
  expect([left.layers.mask,packet.layers.mask]).toEqual([2,129]);
  pass.end();
  expect(left.layers.mask).toBe(129);
});
