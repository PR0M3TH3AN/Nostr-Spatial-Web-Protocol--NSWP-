import { expect, it } from "vitest";
import * as T from "three";
import { grassBlades, grassRange } from "../src/grass.js";
import { prepareRoots, rootStride } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import type { Plant } from "../src/voxel/studio.js";

// Static geometry comparison, not GPU time. Clip projected triangles against the
// viewport and count all overlaps, including hidden fragments and card cutouts.
type Point = [number,number];
function area(a:Point,b:Point,c:Point) {
  let polygon = [a,b,c];
  for (const axis of [0,1]) for (const sign of [1,-1]) {
    let prev = polygon.at(-1)!;
    const next:Point[] = [];
    for (const p of polygon) {
      const x = sign*prev[axis], y = sign*p[axis];
      if ((x>1)!==(y>1)) {
        const t=(1-x)/(y-x);
        next.push([prev[0]+t*(p[0]-prev[0]),prev[1]+t*(p[1]-prev[1])]);
      }
      if (y<=1) next.push(p);
      prev=p;
    }
    if (next.length<3) return 0;
    polygon=next;
  }
  let prev=polygon.at(-1)!, sum=0;
  for (const p of polygon) {sum+=p[0]*prev[1]-p[1]*prev[0];prev=p;}
  return Math.abs(sum)/8;
}

function crossed() {
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute([
    -.55,-.065,0, .55,-.065,0, -.55,.4,0, .55,.4,0,
    0,-.065,-.55, 0,-.065,.55, 0,.4,-.55, 0,.4,.55,
  ],3));
  return g.setIndex([0,1,2,1,3,2,4,5,6,5,7,6]);
}

const roots:Plant[]=[];
for (let z=-22250;z<1500;z+=500) for (let x=-22250;x<22500;x+=500) roots.push({kind:"grass",x,z});
const {rows}=prepareRoots(roots,undefined,()=>true,original);
for (const xr of [false,true]) it(`compares one eye's submitted vertices and projected overlap at four patches per square metre (${xr?"headset":"desk"})`,()=>{
  const eye=1.6, camera=new T.PerspectiveCamera(xr?90:65,xr?1:16/9,.02,80);
  camera.position.y=eye;
  camera.rotation.x=-18*Math.PI/180;
  camera.updateMatrixWorld();
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new T.Frustum().setFromProjectionMatrix(vp);
  const {near,middle,end}=grassRange(xr);
  function project(g:T.BufferGeometry, lo:number, hi:number) {
    const p=g.getAttribute("position"), f=g.getAttribute("grassFoot"), w=g.getAttribute("uv"), ids=g.index!.array;
    const m=new T.Matrix4(), point=new T.Vector3(), sphere=new T.Sphere();
    let patches=0, pixels=0;
    if (!g.boundingSphere) g.computeBoundingSphere();
    for(let i=0;i<rows.length;i+=rootStride) {
      const x=rows[i+1],z=rows[i+3],size=rows[i+4],c=rows[i+5],s=rows[i+6];
      const d=Math.hypot(x,eye,z);
      if (d<lo || d>=hi) continue;
      m.set(c,0,s,x,0,size,0,0,-s,0,c,z,0,0,0,1);
      sphere.copy(g.boundingSphere!);
      sphere.radius+=.19;
      if(!frustum.intersectsSphere(sphere.applyMatrix4(m))) continue;
      patches++;
      const wide=.45*T.MathUtils.smoothstep(d,.55*near,near)+.8*T.MathUtils.smoothstep(d,.55*middle,middle);
      const points:Point[]=[];
      for(let k=0;k<p.count;k++) {
        point.fromBufferAttribute(p,k);
        if(f) {
          const shrink=T.MathUtils.smoothstep(d,f.getZ(k),f.getW(k));
          point.x=T.MathUtils.lerp(point.x+wide*w.getX(k),f.getX(k),shrink);
          point.z=T.MathUtils.lerp(point.z+wide*w.getY(k),f.getY(k),shrink);
          point.y=T.MathUtils.lerp(point.y,-.045,shrink);
        }
        point.applyMatrix4(m).applyMatrix4(camera.matrixWorldInverse);
        // A corner behind the eye is below the picture on this level field.
        point.z=Math.min(-.02,point.z);
        point.applyMatrix4(camera.projectionMatrix);
        points.push([point.x,point.y]);
      }
      for(let j=0;j<ids.length;j+=3) pixels+=area(points[ids[j]],points[ids[j+1]],points[ids[j+2]]);
    }
    return {patches,vertices:patches*p.count,triangles:patches*ids.length/3,screens:+pixels.toFixed(3)};
  }
  for (const [tier,lo,hi] of [[2,0,near],[1,near,middle],[0,middle,end]] as const) {
    const blades=project(grassBlades(undefined,tier,xr),lo,hi), cards=project(crossed(),lo,hi);
    console.log({tier,blades,cards});
    expect(blades.vertices).toBeGreaterThan(cards.vertices);
    expect(blades.screens).toBeLessThan(cards.screens);
  }
});
