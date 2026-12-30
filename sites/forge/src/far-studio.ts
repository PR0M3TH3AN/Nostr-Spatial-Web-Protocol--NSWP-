import type * as T from "three";
import type { Asset } from "./studio-assets.js";
import { FarPool } from "./far-pool.js";
import { bearingWeight } from "./far-layout.js";
import { farMix } from "./far-sheet.js";
import { fadeGeometry, fadeMaterial } from "./far-surface.js";

export function bindStudioFade(levels: T.InstancedMesh[][]) {
  const materials=new Set<T.Material>();
  for (const level of levels) for (const mesh of level) {
    fadeGeometry(mesh.geometry,mesh.instanceMatrix.count);
    if (Array.isArray(mesh.material)) mesh.material.forEach(m=>materials.add(m));
    else materials.add(mesh.material);
  }
  materials.forEach(fadeMaterial);
}

export class FarStudio extends FarPool {
  least=1;
  override begin(eye:T.Vector3) {
    super.begin(eye);
    this.least=1;
  }
  constructor(parent:T.Group) {
    super(parent,false,8,256);
  }
  sync(assets:Asset[]) {
    this.retain(new Set(assets.map(a=>a.hash)));
    for (const a of assets) this.request(a.hash,{model:a.model});
    // A changed or removed copy must not stay visible until the next tick.
    this.surface.mesh.geometry.instanceCount=0;
  }
  place(hash:string, p:{center:T.Vector3;matrix:T.Matrix4;radius:number;tint?:number}, eye:T.Vector3) {
    const f=this.entries.get(hash)?.frame;
    if (!this.enabled || !f) return this.least=0;
    const m=p.matrix.elements;
    // Rigid bodies lying on their side, overhead views and oversized
    // close-ups keep their mesh. Tracks rotating upright are safe.
    if (m[5]<=0 || Math.abs(m[1])+Math.abs(m[9])>.0001) return this.least=0;
    const d=Math.hypot(p.center.x-eye.x,p.center.z-eye.z);
    const end=Math.max(30, 22*p.radius, 5*Math.abs(eye.y-p.center.y));
    const yaw=Math.atan2(m[8],m[10]);
    const mix=farMix(d,end)*bearingWeight(f,eye.x-p.center.x,eye.z-p.center.z,yaw);
    this.least=Math.min(this.least,mix);
    if (mix>0) this.surface.add(f,p.center,yaw,0,mix,m[5],p.tint);
    return mix;
  }
}
