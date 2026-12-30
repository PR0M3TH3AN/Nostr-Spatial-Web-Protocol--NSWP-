import {beforeAll,afterAll,expect,it,vi} from "vitest";
import * as T from "three";
import {guardDamage} from "../src/close-room.js";
import {RoomDamage} from "../src/damage.js";
import {DamageWindow} from "../src/damage-window.js";
import {FineWalls} from "../src/surface-detail.js";
import {bunker} from "../src/bunker.js";
import {chunkField,HillCache,keyOf} from "../src/voxel/field.js";
import {meshChunk} from "../src/voxel/mc.js";
import {terrainLevels} from "../src/voxel/distant.js";
import {terrainMesh} from "../src/terrain-batches.js";

const views = [
  [4.4,1.6,7.2, 7.2,1.55,6.9], // arrival
  [4.4,1.6,6, 2.5,1.4,6], // open door
  [5,1.45,6.6, 5,1.45,8], // window
  [6.8,1.6,6.6, 7.2,1.6,6.5], // grazing broken plaster
  [7.02,1.7,5.92, 7.2,1.7,5.92], // lean in to inspect plaster
  [5.82,1.55,4.5, 5.82,1.55,4.3], // tile edges by the bunk
  [5,1.6,6, 4.42,0,6], // floor
  [5,14,7, 5,0,6], // above
  [5,1,10, 5,-1,10.5], // dug entrance
];
const scene=new T.Scene(), material=new T.MeshLambertMaterial(), eye=new T.PerspectiveCamera(84,.96,.05,150);
const renderer={} as T.WebGLRenderer;
type Pair = {a:T.Mesh;b:T.Mesh};
const ground:Pair[]=[], relief:Pair[]=[];
let damage:RoomDamage, bytes=0;
beforeAll(async()=>{
  vi.stubGlobal("__guardCull",true);
  const recipe=bunker(), cache=new HillCache();
  // The same Marching Cubes cuts as the worker. Also dig a new shaft beyond the opening.
  recipe.edits.push({op:"dig",id:recipe.edits.length+1,radiusMm:1500,pointsMm:[[5000,500,10500],[5000,-3600,10500]]});
  for(const cx of [-1,0,1])for(const cy of [-1,0])for(const cz of [-1,0,1]){
    const c={cx,cy,cz},field=chunkField(recipe,c,cache);
    if(!field.crosses)continue;
    const m=meshChunk(field,recipe.grid.cellMm,true);
    if(!m.indices.length)continue;
    const paint=new Uint8Array(m.wear.length*8),cuts=await terrainLevels(m,paint,8,false);
    const box=new T.Box3().setFromBufferAttribute(new T.BufferAttribute(m.positions,3));
    const data={...m,paint,...cuts,bounds:[...box.min,...box.max],worn:false,fullCount:m.indices.length};
    const build=(d:typeof data)=>terrainMesh(keyOf(c),d,recipe.grid,material);
    const a=build({...data,bands:undefined}),b=build(data);
    bytes+=data.bands?.byteLength??0;
    ground.push({a,b});
  }
  damage=new RoomDamage(guardDamage,{fine:new FineWalls(),shade:{programs:{own:(m:T.Material)=>m}}} as never);
  // The joined engine already trims entire places. Use its whole-place window as A.
  const {mesh:b,all}=(damage as any).meshes.index;
  const a=new T.Mesh(b.geometry.clone(),b.material);
  const old=new DamageWindow(a,damage.places,"index",all);
  relief.push({a,b});
  old.reset();
  for(const [id,p] of damage.places.entries())if(p.index[1])old.add(id,p.index[0]);
  damage.range=[60,65];
  damage.frame(eye.position);
  a.geometry.setDrawRange(0,b.geometry.drawRange.count);
  for(const {a,b} of [...ground,...relief])scene.add(a,b);
  scene.updateMatrixWorld();
});
afterAll(()=>{damage?.dispose();material.dispose();vi.unstubAllGlobals();});

function aim(v:number[],side:number){
  eye.position.set(v[0],v[1],v[2]);
  eye.lookAt(v[3],v[4],v[5]);
  eye.translateX(.032*side);
  eye.projectionMatrix.elements[8]=side*.09;
  eye.updateMatrixWorld();
}
const clip=new T.Matrix4(),p=new T.Vector3(),n=new T.Vector3(),v=new T.Vector4();
function compare({a,b}:Pair){
  const g=b.geometry,index=g.index!,{start,count}=g.drawRange;
  const args=[renderer,scene,eye,g,material,null as never] as const;
  a.onBeforeRender(renderer,scene,eye,a.geometry,material,null as never);
  b.onBeforeRender(...args);
  const low=g.drawRange.start,high=low+g.drawRange.count,old=a.geometry.drawRange;
  expect(low%3+high%3).toBe(0);
  expect(g.drawRange.count).toBeLessThanOrEqual(old.count);
  clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(b.matrixWorld);
  const {position,dmgWall,dmgLift}=g.attributes;
  // Each omitted triangle lies beyond one common side plane at both endpoints
  // of every vertex's full displacement. This covers every fade in between.
  for(let k=start;k<start+count;k+=3){
    if(k>=low&&k<high)continue;
    let common=15;
    for(let j=k;j<k+3;j++){
      const at=index.getX(j);
      p.fromBufferAttribute(position,at);
      for(let q=0;q<(dmgLift?2:1);q++){
        if(q)p.addScaledVector(n.fromBufferAttribute(dmgWall,at),dmgLift.getX(at));
        v.set(p.x,p.y,p.z,1).applyMatrix4(clip);
        common&=+(v.x>v.w)|(+(-v.x>v.w)<<1)|(+(v.y>v.w)<<2)|(+(-v.y>v.w)<<3);
      }
    }
    if(!common)throw Error("Triangle inside the picture: "+b.name+" "+k);
  }
  const saved=(old.count-g.drawRange.count)/3;
  b.onAfterRender(...args);a.onAfterRender(renderer,scene,eye,a.geometry,material,null as never);
  expect(g.drawRange).toEqual({start,count});
  return saved;
}
function measure(rows:Pair[],which:"a"|"b"){
  let draws=0,triangles=0,objects=0;
  const frustum=new T.Frustum();
  for(const view of views)for(const side of [-1,1]){
    aim(view,side);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
    for(const pair of rows){
      const mesh=pair[which],g=mesh.geometry;
      if(!mesh.intersectsFrustum(frustum))continue;
      objects++;
      mesh.onBeforeRender(renderer,scene,eye,g,material,null as never);
      if(g.drawRange.count){draws++;triangles+=g.drawRange.count/3;}
      mesh.onAfterRender(renderer,scene,eye,g,material,null as never);
    }
  }
  // WebGLIndexedBufferRenderer counts even a zero-length drawElements.
  return {objects,draws:objects,nonempty:draws,triangles};
}
it.each(["terrain","damage"])("preserves both eyes and trims more %s than the joined engine",name=>{
  const rows=name==="terrain"?ground:relief;
  let saved=0;
  for(const view of views)for(const side of [-1,1]){
    aim(view,side);
    for(const row of rows)saved+=compare(row);
  }
  const before=measure(rows,"a"),after=measure(rows,"b");
  const times={a:[] as number[],b:[] as number[]};
  for(let i=0;i<6;i++)for(const variant of ["a","b","b","a"] as const){
    const start=performance.now();
    for(let j=0;j<30;j++)measure(rows,variant);
    if(i)times[variant].push((performance.now()-start)/30);
  }
  const middle=(list:number[])=>{list.sort((a,b)=>a-b);return (list[4]+list[5])/2;};
  console.log(name,JSON.stringify({before,after,ms:[middle(times.a),middle(times.b)],terrainBytes:bytes}));
  expect(saved).toBeGreaterThan(0);
  expect(after.triangles).toBeLessThan(before.triangles);
});

it("leaves alternate ground draws and replaced buffers alone",()=>{
  const mesh=ground.find(({b})=>Object.hasOwn(b,"onBeforeRender"))!.b;
  const g=mesh.geometry, full=g.drawRange.count;
  eye.position.set(0,500,0);
  eye.lookAt(0,600,0);
  eye.updateMatrixWorld();
  const submit=(camera:T.Camera=eye,target:unknown=null)=>{
    const args=[{getRenderTarget:()=>target} as T.WebGLRenderer,scene,camera,g,material,null as never] as const;
    const range={...g.drawRange};
    mesh.onBeforeRender(...args);
    const drawn={...g.drawRange};
    mesh.onAfterRender(...args);
    expect(g.drawRange).toEqual(range);
    return drawn;
  };
  expect(submit(eye,{isXRRenderTarget:true}).count).toBe(0);
  expect(submit(eye,{}).count).toBe(full);
  expect(submit(new T.ArrayCamera([eye])).count).toBe(full);
  expect(submit(new T.OrthographicCamera()).count).toBe(full);
  scene.overrideMaterial=material;
  expect(submit().count).toBe(full);
  scene.overrideMaterial=null;
  g.setDrawRange(3,full-3);
  expect(submit()).toEqual({start:3,count:full-3});
  g.setDrawRange(0,full);
  const old=g.index!;
  g.setIndex(old.clone());
  expect(submit().count).toBe(full);
  g.setIndex(old);
  old.needsUpdate=true;
  expect(submit().count).toBe(full);
});
