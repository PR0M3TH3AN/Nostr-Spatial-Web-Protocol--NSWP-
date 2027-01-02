import {quality} from "./quality-trials.js";
import { renderDefaults } from "./render-defaults.js";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { x10Try } from "./address.js";
import { TerrainMesh, ViewInstances, worldBounds } from "./visibility.js";

const trial = x10Try && typeof location !== "undefined" ? new URLSearchParams(location.search) : undefined;
export const separateEyes = quality.eyes>0 || renderDefaults.separateEyes || trial?.getAll("eyeCull").join()==="on";
export const combineStudio = quality.batches>0 || renderDefaults.combineStudio || trial?.getAll("studioBatch").join()==="on";

type Entry = { last:number; stable:number; mesh?:ViewInstances; bytes:number };
const vertexLimit=2048, cacheLimit=4*1024*1024;

// Keep vertex positions, UVs, normals and the original shader unchanged.
// Three r188 binds a geometry attribute ahead of the object's instanceMatrix.
// A divisor of zero supplies the original matrix per vertex, even for shaders
// that read the object's origin. Keep this trade of bytes for draws bounded.
function packet(items:ViewInstances[]) {
  const geometry=mergeGeometries(items.map(m=>m.geometry));
  if(!geometry)return;
  const data=new Float32Array(16*geometry.attributes.position.count);
  let at=0;
  for(const m of items){
    const pose=m.instanceMatrix.array.subarray(0,16);
    for(let j=0;j<m.geometry.attributes.position.count;j++,at+=16)data.set(pose,at);
  }
  geometry.setAttribute("instanceMatrix",new T.BufferAttribute(data,16));
  const first=items[0];
  const mesh=new ViewInstances(geometry,first.material,1);
  mesh.name="forge-studio-packet";
  mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;
  mesh.matrixWorldAutoUpdate=false;
  mesh.receiveShadow=first.receiveShadow;
  mesh.renderOrder=first.renderOrder;
  mesh.layers.mask=first.layers.mask;
  mesh.boundingSphere=new T.Sphere();
  for(const m of items)mesh.boundingSphere.union(m.boundingSphere!);
  return mesh;
}

// Main XR view only, after portal culling and before Three builds its list.
// Neither pass writes back to the recipe, shadow geometry or picking data.
export class StereoDraw {
  private readonly eyes=new T.FrustumArray();
  private readonly box=new T.Box3();
  private readonly masked=new Map<T.Object3D,number>();
  private readonly hidden:ViewInstances[]=[];
  private readonly active:ViewInstances[]=[];
  private readonly cache=new Map<string,Entry>();
  private bytes=0;
  private frame=0;
  readonly stats={oneEye:0,saved:0};
  constructor(private readonly perEye:boolean,private readonly batch:boolean){}
  begin(group:T.Group,camera:T.Camera,shadowPass=true) {
    this.end();
    this.stats.oneEye=this.stats.saved=0;
    if(!(camera instanceof T.ArrayCamera)||camera.cameras.length!==2)return;
    const [left,right]=camera.cameras;
    if((camera.layers.mask&7)!==7||(left.layers.mask&7)!==3||(right.layers.mask&7)!==5)return;
    this.eyes.setFromArrayCamera(camera);
    const l=this.eyes.getFrustum(0), r=this.eyes.getFrustum(1);
    if(!l||!r)return;
    const groups=new Map<string,ViewInstances[]>();
    for(const m of group.children){
      if(!m.visible || m.children.length || !(m instanceof TerrainMesh || m instanceof ViewInstances) ||
        (m.castShadow && shadowPass) || Array.isArray(m.material) || !m.material.visible || m.material.transparent)continue;
      const studio=m instanceof ViewInstances;
      if(!studio&&!this.perEye)continue;
      if(studio ? !m.staticStudio||m.count!==1||m.layers.mask!==1||m.submittedCount!==1 : m.layers.mask!==129)continue;
      let a=false,b=false;
      if(!m.frustumCulled){
        // Packets disable automatic frustum culling. Their active members
        // refer to exactly the selected index ranges for this submission.
        const members=m.userData.members;
        if(studio||m.name!=="forge-terrain-batch"||!Array.isArray(members))continue;
        for(const part of members){
          const bounds=part.geometry.boundingBox;
          if(!bounds||bounds.isEmpty()){a=b=true;break;}
          worldBounds(this.box,bounds,m.matrixWorld).expandByScalar(.01);
          a ||= l.intersectsBox(this.box);
          b ||= r.intersectsBox(this.box);
          if(a&&b)break;
        }
      }else{
        const bounds=studio?m.boundingBox:m.geometry.boundingBox;
        if(!bounds||bounds.isEmpty())continue;
        worldBounds(this.box,bounds,m.matrixWorld).expandByScalar(.01);
        a=l.intersectsBox(this.box);
        b=r.intersectsBox(this.box);
      }
      if(!a&&!b)continue;
      if(this.perEye&&a!==b){
        this.masked.set(m,m.layers.mask);
        m.layers.mask=a?2:4;
        this.stats.oneEye++;
      }
      if(!this.batch||!studio||m.castShadow||!m.boundingSphere||m.instanceColor||m.morphTexture||
        !m.matrixWorld.equals(group.matrixWorld)||!m.material.depthWrite||!m.material.depthTest)continue;
      const g=m.geometry;
      if(g.drawRange.start||g.drawRange.count!==Infinity||g.groups.length||g.attributes.instanceMatrix||
        Object.keys(g.morphAttributes).length||g.attributes.position.count>vertexLimit)continue;
      const attrs=Object.entries(g.attributes);
      if(attrs.some(([,v])=>!(v instanceof T.BufferAttribute)||v instanceof T.InstancedBufferAttribute))continue;
      const layout=attrs.map(([n,v])=>[n,v.itemSize,v.array.constructor.name,v.normalized].join(":")).join(",");
      const key=[m.material.id,m.layers.mask,m.renderOrder,m.userData.detail,m.receiveShadow,!!g.index,layout].join("/");
      let list=groups.get(key);
      if(!list)groups.set(key,list=[]);
      list.push(m);
    }
    if(!this.batch)return;
    const frame=++this.frame;
    let built=false;
    for(const [key,items] of groups){
      if(items.length<2)continue;
      // Match the original opaque tie-break, then group only small meshes.
      items.sort((a,b)=>a.id-b.id);
      for(let i=0;i<items.length;){
        let n=0;
        const start=i;
        while(i<items.length&&n+items[i].geometry.attributes.position.count<=vertexLimit)
          n+=items[i++].geometry.attributes.position.count;
        if(i-start<2)continue;
        const subset=items.slice(start,i);
        const name=key+"|"+subset.map(m=>[m.id,m.geometry.id,m.instanceMatrix.version].join(":")).join(",");
        let e=this.cache.get(name);
        if(!e){
          if(this.cache.size>=128)continue;
          this.cache.set(name,e={last:frame,stable:0,bytes:0});
        }
        e.stable=e.last===frame-1?e.stable+1:1;
        e.last=frame;
        if(!e.mesh && e.stable>=3 && !built){
          const bytes=n*64+subset.reduce((s,m)=>s+(m.geometry.index?.count??0)*4+
            Object.values(m.geometry.attributes).reduce((v,a)=>v+a.array.byteLength,0),0);
          if(bytes>384*1024||this.bytes+bytes>cacheLimit)continue;
          built=true;
          e.mesh=packet(subset);
          if(e.mesh){e.bytes=bytes;this.bytes+=bytes;}
        }
        if(!e.mesh)continue;
        e.mesh.matrixWorld.copy(group.matrixWorld);
        group.add(e.mesh);
        this.active.push(e.mesh);
        for(const m of subset){this.hidden.push(m);m.visible=false;}
        this.stats.saved+=subset.length-1;
      }
    }
    for(const [k,e] of this.cache)if(frame-e.last>18)this.release(k,e);
  }
  end(){
    for(const mesh of this.active)mesh.removeFromParent();
    this.active.length=0;
    for(const m of this.hidden)m.visible=true;
    this.hidden.length=0;
    for(const [m,mask] of this.masked)m.layers.mask=mask;
    this.masked.clear();
  }
  private release(k:string,e:Entry){
    e.mesh?.geometry.dispose();
    e.mesh?.dispose();
    this.bytes-=e.bytes;
    this.cache.delete(k);
  }
  clear(){
    this.end();
    for(const [k,e] of this.cache)this.release(k,e);
  }
}
