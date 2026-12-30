// Geometry-only differential. Render the same eye without a clock tick.
// Use a simple normal light so even a single displaced triangle can be seen.
import * as T from "three";
import {spawnSync} from "node:child_process";
import {mkdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";

export function reference(out, label, scene, view, eye, renderer, originalLevel, sentLevel) {
  const files=[], payload=[];
  const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
  const u32=n=>bytes(Uint32Array.of(n));
  const vp=new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
  const normal=new T.Vector3(), point=new T.Vector3(), sun=new T.Vector3(.4,.8,.45).normalize();
  const lamp=new T.Vector3(4,2.25,6);
  mkdirSync(out,{recursive:true});
  for(const variant of ["before","light","ground","after"]) {
    const level=variant==="before"?originalLevel:sentLevel;
    files.push(join(out,label+"-"+variant+".png"));
    let calls=0;
    const draws=[];
    scene.traverseVisible(m=>{
      if(!m.isMesh || !m.layers.test(eye.layers))return;
      const g=m.geometry, damage=m.name.startsWith("forge-damage"), ground=m.name.startsWith("chunk ");
      const material=Array.isArray(m.material)?m.material[0]:m.material;
      if(!material?.visible || !material.colorWrite || (!damage && material.transparent))return;
      const intersects=ground && (variant==="before" || variant==="light")?Object.getPrototypeOf(m).intersectsFrustum:m.intersectsFrustum;
      if(m.frustumCulled && !intersects.call(m,view))return;
      const {position,normal:n,dmgWall,dmgLift}=g.attributes;
      if(!position || g.isInstancedBufferGeometry)return;
      if(damage && variant==="after")m.onBeforeRender(renderer,scene,eye,g,material,null);
      const {start,count}=g.drawRange;
      if(damage && variant==="after")m.onAfterRender(renderer,scene,eye,g,material,null);
      const end=Math.min(g.index?.count??position.count,start+count);
      if(end<=start)return;
      const index=g.index?new Uint32Array(g.index.array.subarray(start,end)):Uint32Array.from({length:end-start},(_,j)=>j+start);
      const xyz=new Float32Array(position.count*3), colors=new Uint8ClampedArray(xyz.length);
      for(let j=0;j<position.count;j++){
        point.fromBufferAttribute(position,j);
        if(dmgWall && dmgLift)point.addScaledVector(normal.fromBufferAttribute(dmgWall,j),dmgLift.getX(j));
        point.toArray(xyz,3*j);
      }
      for(let i=0;i<(m.selected>=0?m.selected:m.count??1);i++){
        const world=m.matrixWorld.clone(), instance=new T.Matrix4();
        const tint=material.color?.clone()??new T.Color(.45,.5,.55);
        if(m.isInstancedMesh){
          m.getMatrixAt(i,instance);
          world.multiply(instance);
          if(m.instanceColor)m.getColorAt(i,tint);
        }
        if(damage)tint.setRGB(.31,.22,.14);
        if(ground)tint.setRGB(.2,.42,.19);
        tint.convertLinearToSRGB();
        const norm=new T.Matrix3().getNormalMatrix(world);
        for(let j=0;j<position.count;j++){
          if(n)normal.fromBufferAttribute(n,j).applyNormalMatrix(norm);
          point.fromArray(xyz,3*j).applyMatrix4(world);
          const intensity=55+50*Math.abs(normal.dot(sun))+160*level/(1+.25*point.distanceToSquared(lamp));
          colors[j*3]=intensity*tint.r; colors[j*3+1]=intensity*tint.g; colors[j*3+2]=intensity*tint.b;
        }
        calls++;
        draws.push(bytes(Float32Array.from(vp.clone().multiply(world).elements)),u32(position.count),bytes(xyz),
          Buffer.from(colors),u32(index.length),bytes(index));
      }
    });
    payload.push(u32(calls),...draws);
  }
  const proc=spawnSync("python3",["trials/speed-guard-picture.py",...files],{input:Buffer.concat(payload),timeout:30000});
  assert.equal(proc.status,0,proc.error?.message??proc.stderr?.toString());
  const original=readFileSync(files[0]);
  for(const file of files.slice(1))assert.ok(original.equals(readFileSync(file)),file+" changed");
  console.log(label,"identical geometry pictures",original.length);
}
