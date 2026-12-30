import {it,expect} from "vitest";
import * as T from "three";
import {NearShapes,bevelBox,detailWeight,edgeRadius} from "../src/near-shapes.js";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {PlacedLayer} from "../src/placed-layer.js";
import {lakeside} from "../src/lakeside.js";
import {architecture} from "../src/voxel/architecture.js";
import {recipeText} from "../src/voxel/recipe.js";
import {studio,type Block} from "../src/voxel/studio.js";

it("closes each bevel with outward faces, collapsing exactly onto the original box",()=>{
  const g=bevelBox(),idx=g.index!;
  expect(idx.count/3).toBe(44);
  const v=(i:number)=>new T.Vector3().fromBufferAttribute(g.attributes.position,i);
  const move=(i:number)=>g.morphAttributes.position!.slice(0,3).reduce((p,attr,k)=>
    p.addScaledVector(new T.Vector3().fromBufferAttribute(attr,i),[.01,.08,.15][k]),v(i));
  const edges=new Map<string,number>();
  let coarse=0;
  for(let i=0;i<idx.count;i+=3){
    const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
    const [a,b,c]=tri.map(move);
    expect(new T.Triangle(a,b,c).getNormal(new T.Vector3()).dot(a)).toBeGreaterThan(0);
    const [x,y,z]=tri.map(v);
    if(new T.Triangle(x,y,z).getArea())coarse++;
    for(const [p,q] of [[a,b],[b,c],[c,a]]){
      const key=[p.toArray().join(),q.toArray().join()].sort().join("/");
      edges.set(key,(edges.get(key)??0)+1);
    }
  }
  expect(coarse).toBe(12);
  expect(new Set(edges.values())).toEqual(new Set([2]));
  expect(detailWeight(.5)).toBe(1);
  expect(detailWeight(1.5)).toBeCloseTo(.896);
  expect(detailWeight(3.49)).toBeLessThan(.00005);
  expect(detailWeight(4)).toBe(0);
});

const room:Block={type:"room",x:0,y:0,z:0,w:6000,d:6000,thickness:200,h:3000,finish:"gray"};
it("rounds room corners, guards, treads, frames and the window seat without moving a landing",()=>{
  const b:Block={...room,floors:{above:"+Z"},roof:true,fittings:["frames"]};
  const parts=architecture(b);
  expect(parts.some(p=>edgeRadius(b,p)<0)).toBe(true);
  for(const key of ["banister","ramp","fitting"] as const)
    expect(parts.some(p=>p[key]&&edgeRadius(b,p)>0)).toBe(true);
  expect(parts.filter(p=>p.landing).every(p=>!edgeRadius(b,p))).toBe(true);
  expect(edgeRadius(b,{x:200,z:200,y:0,w:3100,h:440,d:510,support:true,accent:true})).toBe(10);
});

it("retains the shelf and pipe in one draw and restores the original indices at 4 m",()=>{
  const p=new PlacedLayer();
  p.update({...studio(),blocks:[{...room,placed:[{kind:"shelf",on:"-Z",y:1200,u:3000,length:850},
    {kind:"pipe",on:"-Z",y:2000,u:3000,length:2500}]}]});
  const g=p.mesh.geometry,indices=()=>g.index!.array.slice(0,g.drawRange.count);
  const base=indices();
  p.viewer(new T.Vector3(3,1.6,1));
  expect(indices().length).toBeGreaterThan(base.length);
  const weights=g.attributes.rounding.array;
  expect(Math.max(...weights)).toBe(1);
  p.viewer(new T.Vector3(3,1.6,2));
  expect(Math.max(...weights)).toBeLessThan(1);
  expect(Math.max(...weights)).toBeGreaterThan(0);
  p.viewer(new T.Vector3(3,1.6,4.5));
  expect(indices()).toEqual(base);
  expect(Math.max(...weights)).toBe(0);
  p.viewer(new T.Vector3(3,1.6,1),[0]);
  expect(p.mesh.visible).toBe(false);
});

it("keeps a dense group within one 128-instance draw and restores all coarse instances",()=>{
  const boxes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),200);
  const near=new NearShapes(boxes),slots=Uint16Array.from({length:200},(_,i)=>i);
  const parts=Array.from(slots,i=>({radius:5,box:new T.Box3(new T.Vector3(i*.01,0,0),new T.Vector3(3,1,1))}));
  const groups=[{start:0,end:200,bounds:parts[0].box,inverse:new T.Matrix4()}];
  near.update(new T.Vector3(),groups,parts,slots,[boxes.instanceMatrix],(a,b)=>{[slots[a],slots[b]]=[b,a];});
  expect(near.mesh.count).toBe(128);
  expect(boxes.count).toBe(72);
  near.restore();
  expect(boxes.count).toBe(200);
  expect(near.mesh.visible).toBe(false);
});

it("preserves transforms, wall looks and bytes across a walk, cutaway and distant shell",()=>{
  const group=new T.Group(),b=new Blockout(new T.Scene(),group,groundMaterial());
  const r=lakeside(),before=recipeText(r);
  b.apply(r.studio!);
  const near=group.getObjectByName("forge-close-edges") as T.InstancedMesh;
  const boxes=group.children.find(m=>m!==near&&(m as T.InstancedMesh).instanceColor&&(m as T.Mesh).geometry?.attributes.skinUp) as T.InstancedMesh;
  const active=()=>[boxes,near].flatMap(m=>Array.from({length:m.count},(_,i)=>
    [m.instanceMatrix,m.instanceColor!,...["finishKind","planCenter","skinUp","skinDown"].map(k=>m.geometry.attributes[k])]
      .flatMap(a=>Array.from(a.array.slice(i*a.itemSize,(i+1)*a.itemSize))).join())).sort();
  const original=active(),eye=new T.Vector3(-4,1.65,-4.25);
  b.viewer(eye);
  expect(near.count).toBeGreaterThan(0);
  expect(active()).toEqual(original);
  b.cutaway(true);
  expect(near.visible).toBe(false);
  b.cutaway(false);
  b.viewer(new T.Vector3(0,0,120));
  expect(near.count).toBe(0);
  b.viewer(eye);
  expect(active()).toEqual(original);
  b.viewer(eye,true);
  expect(near.visible).toBe(false);
  expect(active()).toEqual(original);
  expect(recipeText(r)).toBe(before);
});

it("limits extra triangles when many placed pieces meet",()=>{
  const p=new PlacedLayer(),b:Block={...room,placed:[{kind:"shelf",on:"-Z",u:3000,y:1300,length:900}]};
  p.update({...studio(),blocks:Array.from({length:24},(_,i)=>({...b,z:i*50}))});
  const base=p.mesh.geometry.drawRange.count/3;
  p.viewer(new T.Vector3(3,1.65,2.5));
  const extra=p.mesh.geometry.drawRange.count/3-base;
  expect(extra).toBeGreaterThan(0);
  expect(extra).toBeLessThanOrEqual(128*32);
});

it("blends the original eight pipe sides into sixteen in the same shader",()=>{
  const p=new PlacedLayer();
  p.update({...studio(),blocks:[{...room,placed:[{kind:"pipe",on:"-Z",y:1700,u:3000,length:1000}]}]});
  const g=p.mesh.geometry;
  const base=g.drawRange.count/3;
  p.viewer(new T.Vector3(3,1.7,1));
  // Pipe and two collars, with the same caps and mounting feet.
  expect(g.drawRange.count/3-base).toBe(3*32);
  const shader={...T.ShaderLib.lambert};
  p.mesh.material.onBeforeCompile(shader as any,{} as any);
  expect(shader.vertexShader).toContain("mix(flatPoint,position,rounding)");
  expect(shader.vertexShader).toContain("mix(flatNormal,normal,rounding)");
});

it("the attribute bevel follows every old target including one-ended walls",()=>{
  const a=bevelBox(),b=bevelBox(true);
  const read=(attr:T.BufferAttribute|T.InterleavedBufferAttribute,i:number)=>new T.Vector3().fromBufferAttribute(attr,i);
  const scale=new T.Vector3(.2,2.6,.9),r=.006;
  for(const mask of [0,1,2,3]){
    const w=[...(!mask?[r/scale.x,r/scale.y,r/scale.z]:[0,0,0]),
      ...(mask&1?[r/scale.x,r/scale.z]:[0,0]),...(mask&2?[r/scale.x,r/scale.z]:[0,0]),...scale.toArray(),1];
    for(let i=0;i<a.attributes.position.count;i++){
      const old=(key:"position"|"normal")=>a.morphAttributes[key]!.reduce((p,v,j)=>p.addScaledVector(read(v,i),w[j]),read(a.attributes[key],i));
      const normal=read(b.attributes.edgeNormal,i).multiply(scale);
      const pt=read(b.attributes.position,i),inset=read(b.attributes.edgeInset,i);
      const side=pt.x<0?1:2;
      if(mask)inset.multiply(inset.x?new T.Vector3(1,0,0):new T.Vector3(0,0,1));
      pt.addScaledVector(inset.divide(scale),!mask||mask&side?r:0);
      expect(normal.distanceTo(old("normal"))).toBeLessThan(1e-6);
      expect(pt.distanceTo(old("position"))).toBeLessThan(1e-6);
    }
  }
});

it("is met by a ray at each wall it draws in turn, not only at the first",()=>{
  const boxes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),4),at=[-6,18];
  const walls=at.map((x)=>new T.Box3(new T.Vector3(x-2,0,-.05),new T.Vector3(x+2,3,.05)));
  walls.forEach((b,i)=>boxes.setMatrixAt(i,new T.Matrix4().compose(b.getCenter(new T.Vector3()),new T.Quaternion(),b.getSize(new T.Vector3()))));
  const near=new NearShapes(boxes),slots=new Uint16Array([0,1]);
  const lanes=[boxes.instanceMatrix,...[3,1,2,4,4].map(n=>new T.InstancedBufferAttribute(new Float32Array(4*n),n))];
  const swap=(a:number,b:number)=>{
    const [p,q]=[new T.Matrix4(),new T.Matrix4()];
    boxes.getMatrixAt(a,p);boxes.getMatrixAt(b,q);boxes.setMatrixAt(a,q);boxes.setMatrixAt(b,p);
    for(let i=0;i<slots.length;i++)slots[i]=slots[i]===a?b:slots[i]===b?a:slots[i];
  };
  boxes.count=2;
  for(const x of [...at,at[0]]){
    const eye=new T.Vector3(x,1.6,.3);
    near.restore();
    near.update(eye,[{start:0,end:2,bounds:new T.Box3().union(walls[0]).union(walls[1]),inverse:new T.Matrix4()}],walls.map(box=>({box,radius:8})),slots,lanes as never,swap);
    expect(near.mesh.count).toBe(1);
    expect(new T.Raycaster(eye,new T.Vector3(0,0,-1)).intersectObject(near.mesh)[0]?.distance,`the wall at ${x}`).toBeCloseTo(.25,3);
  }
});

it("takes the point a rounded wall is lit for along with its corner",()=>{
  // Left behind by nine millimetres at one end, a wall five metres wide lost the shade of every lamp from its middle on.
  const material=new T.MeshLambertMaterial(),boxes=new T.InstancedMesh(new T.BoxGeometry(),material,1);
  new NearShapes(boxes,material);
  const compile=(vertexShader:string)=>{const shader={vertexShader,fragmentShader:"",uniforms:{}} as T.WebGLProgramParametersWithUniforms;material.onBeforeCompile(shader,{} as T.WebGLRenderer);return shader.vertexShader;};
  const lit=compile("roomP=a;contactP=b;\n#include <beginnormal_vertex>\n#include <morphtarget_vertex>");
  expect(lit.indexOf("transformed+=edgeMove;")).toBeGreaterThan(lit.indexOf("contactP=b;"));
  expect(lit).toContain("vec3 edgeAlong=mat3(instanceMatrix)*edgeMove;\n        roomP+=edgeAlong;contactP+=edgeAlong;");
  expect(compile("#include <morphtarget_vertex>")).not.toContain("edgeAlong");
});
