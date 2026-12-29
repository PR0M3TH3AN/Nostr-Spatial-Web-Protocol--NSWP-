import { expect, it } from "vitest";
import * as T from "three";
import { GrassField, grassBlades, grassRange } from "../src/grass.js";
import { prepareRoots, rootStride } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import { template } from "../src/planting.js";
import { grassField } from "../../../trials/forge-grass-field.mjs";
import type { Plant } from "../src/voxel/studio.js";

// Static geometry comparison, not GPU time. Clip projected triangles against the
// viewport and count all overlaps, including hidden fragments and card cutouts.
type Point = [number,number,number?];
function area(a:Point,b:Point,c:Point) {
  let polygon = [a,b,c];
  for (const axis of [0,1] as const) for (const sign of [1,-1]) {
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
// Count each sampled ray only once. Interpolate height / depth to reject
// buried geometry even where a triangle crosses the ground plane.
type Vertex = [number,number,number];
function silhouette() {
  const n=160, hits=new Uint8Array(n*n);
  function add([x,y,h]:Vertex,[bx,by,bh]:Vertex,[cx,cy,ch]:Vertex) {
    const dx=bx-x, dy=by-y, ex=cx-x, ey=cy-y, det=dx*ey-dy*ex;
    if (!det) return;
    const left=Math.max(0,Math.ceil((Math.min(x,bx,cx)+1)*n/2-.5));
    const right=Math.min(n-1,(Math.max(x,bx,cx)+1)*n/2-.5);
    const bottom=Math.max(0,Math.ceil((Math.min(y,by,cy)+1)*n/2-.5));
    const top=Math.min(n-1,(Math.max(y,by,cy)+1)*n/2-.5);
    for(let j=bottom;j<=top;j++) for(let i=left;i<=right;i++) {
      const u=(2*i+1)/n-1-x, v=(2*j+1)/n-1-y;
      const b=(u*ey-v*ex)/det, c=(v*dx-u*dy)/det, a=1-b-c;
      if(a>=0 && b>=0 && c>=0 && a*h+b*bh+c*ch>0) hits[j*n+i]=1;
    }
  }
  return {add,fraction:()=>hits.reduce((a,b)=>a+b,0)/hits.length};
}

function view(xr:boolean, rows:Float64Array, xEye=0, zEye=0, pitch=-18, eye=1.6) {
  const camera=new T.PerspectiveCamera(xr?90:70,xr?1:1.6,.02,80);
  camera.position.set(xEye,eye,zEye);
  camera.rotation.x=pitch*Math.PI/180;
  camera.updateMatrixWorld();
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const frustum=new T.Frustum().setFromProjectionMatrix(vp);
  const {near,middle}=grassRange(xr);
  return function project(g:T.BufferGeometry, lo:number, hi:number, hit?:ReturnType<typeof silhouette> | "count", legacy=false) {
    const p=g.getAttribute("position"), f=g.getAttribute("grassFoot"), w=g.getAttribute("uv"), ids=g.index!.array;
    const m=new T.Matrix4(), point=new T.Vector3(), sphere=new T.Sphere();
    let patches=0, pixels=0;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const flex=g.getAttribute("forgeFlex");
    let margin=0;
    if(flex) for(let i=0;i<flex.count;i++) margin=Math.max(margin,1.02*flex.getX(i)+.029);
    for(let i=0;i<rows.length;i+=rootStride) {
      const x=rows[i+1],z=rows[i+3],size=rows[i+4],c=rows[i+5],s=rows[i+6];
      const distance=Math.hypot(x-xEye,legacy?eye-.18*size:eye,z-zEye);
      if (legacy && distance>=24) continue;
      const d=legacy ? distance/size : distance;
      if (d<lo || d>=hi) continue;
      m.set(c,0,s,x,0,size,0,0,-s,0,c,z,0,0,0,1);
      sphere.copy(g.boundingSphere!);
      sphere.radius+=margin;
      sphere.applyMatrix4(m);
      // Inflate for either eye, assuming a stereo pair 64 mm apart.
      if (xr) sphere.radius+=.032;
      if(!frustum.intersectsSphere(sphere)) continue;
      patches++;
      if (hit==="count") continue;
      const wide=.45*T.MathUtils.smoothstep(d,.55*near,near)+.8*T.MathUtils.smoothstep(d,.55*middle,middle);
      const points:Vertex[]=[];
      for(let k=0;k<p.count;k++) {
        point.fromBufferAttribute(p,k);
        if(f) {
          const shrink=T.MathUtils.smoothstep(d,f.getZ(k),f.getW(k));
          const wx=w.getX(k), wz=w.getY(k), width=(1-shrink)*(1+wide);
          point.x=T.MathUtils.lerp(point.x-wx,f.getX(k),shrink*shrink)+width*wx;
          point.z=T.MathUtils.lerp(point.z-wz,f.getY(k),shrink*shrink)+width*wz;
          point.y=T.MathUtils.lerp(point.y,-.045,shrink*shrink);
        }
        point.applyMatrix4(m);
        const height=point.y;
        point.applyMatrix4(camera.matrixWorldInverse);
        // A corner behind the eye is below the picture on this level field.
        point.z=Math.min(-.02,point.z);
        const depth=-point.z;
        point.applyMatrix4(camera.projectionMatrix);
        points.push([point.x,point.y,height/depth]);
      }
      for(let j=0;j<ids.length;j+=3) {
        const a=points[ids[j]],b=points[ids[j+1]],c=points[ids[j+2]];
        if(hit) hit.add(a,b,c);
        else pixels+=area(a,b,c);
      }
    }
    return {patches,vertices:patches*p.count,triangles:patches*ids.length/3,screens:+pixels.toFixed(3)};
  }
}

for (const xr of [false,true]) it(`compares one eye's submitted vertices and projected overlap at four patches per square metre (${xr?"headset":"desk"})`,()=>{
  const {near,middle,end}=grassRange(xr);
  const project=view(xr,prepareRoots(roots,undefined,()=>true,original).rows);
  for (const [tier,lo,hi] of [[2,0,near],[1,near,middle],[0,middle,end]] as const) {
    const blades=project(grassBlades(undefined,tier,xr),lo,hi), cards=project(crossed(),lo,hi);
    console.log({tier,blades,cards});
    expect(blades.vertices).toBeGreaterThan(cards.vertices);
    expect(blades.screens).toBeLessThan(cards.screens);
  }
});

// Use the very same jitter, placement, scale and viewing direction as the
// trial, on a flat plane. Ignore wind and give the old outer tier full opacity.
const trial=grassField({studio:{paint:{}}});
const {rows}=prepareRoots(trial.studio.plants,undefined,()=>true,original);
for (const xr of [false,true]) it(`covers more of the picture above ground at standing height (${xr?"headset":"desk"})`,()=>{
  const {near,middle,end}=grassRange(xr);
  for (const [x,z,pitch] of [[-16,18,-33],[0,30,-10]]) {
    const project=view(xr,rows,x,z,pitch);
    const before=silhouette(), after=silhouette();
    let triangles=0;
    for (const [tier,lo,hi,oldLo,oldHi] of [[2,0,near,0,5],[1,near,middle,5,13],[0,middle,end,13,Infinity]] as const) {
      project(template("grass",undefined,tier),oldLo,oldHi,before,true);
      triangles+=project(grassBlades(undefined,tier,xr),lo,hi,after).triangles;
    }
    console.log({x,z,triangles,before:before.fraction(),after:after.fraction()});
    expect(after.fraction()).toBeGreaterThan(before.fraction()*1.05);
    if(xr) expect(triangles).toBeLessThanOrEqual(90000);
  }
});

it("allows for held detail in the headset when looking across and down at the lawn",()=>{
  const {near,middle,end,nearExit,middleExit}=grassRange(true);
  const levels=([0,1,2] as const).map(t=>grassBlades(undefined,t,true));
  for(const [x,z,pitch,eye] of [[-16,18,-33,1.6],[-16,18,-13,.4],[-16,18,-68,5],[0,30,-10,1.6],[0,20,-18,1.6],[0,20,-60,1.6]]){
    const project=view(true,rows,x,z,pitch,eye);
    const total=(a:number,b:number)=>project(levels[2],0,a,"count").triangles+
      project(levels[1],a,b,"count").triangles+
      project(levels[0],b,end+.6,"count").triangles;
    // Retain the entire exit band, including patches which
    // the vertex shader has already folded underground.
    const held=total(nearExit,middleExit);
    console.log({x,z,pitch,nominal:total(near,middle),held});
    expect(held).toBeLessThanOrEqual(90000);
  }
});

it("keeps the interior of the short lawn evenly shaded across texels",()=>{
  const field=new GrassField(64), root={kind:"grass",matrix:new T.Matrix4()};
  for(let i=0;i<rows.length;i+=rootStride) {
    const x=rows[i+1],z=rows[i+3],size=rows[i+4];
    if (x>=-9 || z<=6.5) continue;
    root.matrix.makeScale(size,size,size).setPosition(x,4,z);
    field.stamp(root);
  }
  let min=1, max=0;
  for(let j=3*8;j<3*29;j++) for(let i=-3*29;i<-3*10;i++) {
    const at=4*((i+96)+(j+96)*field.side);
    const shade=T.MathUtils.smoothstep(field.data[at]/255,.01,.55)*(.98-.13*field.data[at+3]/255);
    min=Math.min(min,shade);
    max=Math.max(max,shade);
  }
  console.log({min,max});
  expect(min).toBeCloseTo(.85);
  expect(max-min).toBeLessThan(.02);
});
