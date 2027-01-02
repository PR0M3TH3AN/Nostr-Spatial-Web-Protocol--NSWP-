import { describe, expect, it } from "vitest";
import * as T from "three";
import { PlateFracture } from "../src/plate-fracture.js";
import { LocalReflection } from "../src/local-reflection.js";
import { facingPlate, plateGeometry, plateMaterials } from "../src/plate-geometry.js";

function rect(x:number, y:number, right:number, top:number) {
  return [{x,y},{x:right,y},{x:right,y:top},{x,y:top}];
}
function area(g:T.BufferGeometry, slot:number) {
  const idx=g.index!, p=g.getAttribute("position"), n=g.getAttribute("normal");
  const group=g.groups.find(m=>m.materialIndex===slot)!;
  const v=(i:number)=>new T.Vector3().fromBufferAttribute(p,idx.getX(i));
  let sum=0;
  for(let i=group.start;i<group.start+group.count;i+=3) {
    const a=v(i), cross=v(i+1).sub(a).cross(v(i+2).sub(a));
    expect(cross.dot(new T.Vector3().fromBufferAttribute(n,idx.getX(i)))).toBeGreaterThan(0);
    sum+=cross.length()/2;
  }
  return sum;
}
describe("broken plate geometry",()=>{
  it("keeps face UVs in the original plate and omits internal cuts even at T junctions",()=>{
    const g=plateGeometry([rect(-2,-1,0,1),rect(0,-1,1,0),rect(0,0,1,1)],[],4,2,.006);
    expect(area(g,0)).toBeCloseTo(12);
    expect(area(g,1)).toBeCloseTo(10*.006,6);
    const p=g.getAttribute("position"),uv=g.getAttribute("uv");
    for(let i=0;i<p.count;i++){
      expect(Math.abs(p.getZ(i))).toBeCloseTo(.003,6);
      expect(uv.getX(i)).toBeCloseTo(p.getX(i)/4+.5);
      expect(uv.getY(i)).toBeCloseTo(p.getY(i)/2+.5);
    }
  });
  it("clips both sides of each fracture to the remaining glass and leaves real holes",()=>{
    const g=plateGeometry([rect(-1,-1,-.25,1),rect(.25,-1,1,1)],
      [[{x:-2,y:0},{x:2,y:0}],[{x:0,y:0},{x:0,y:1}]],2,2,.006);
    expect(g.groups.map(m=>m.materialIndex)).toEqual([0,1,2]);
    expect(area(g,0)).toBeCloseTo(6);
    expect(area(g,1)).toBeCloseTo(11*.006,6);
    expect(area(g,2)).toBeGreaterThan(.001);
    const p=g.getAttribute("position"),n=g.getAttribute("normal"),idx=g.index!;
    for(let i=g.groups[2].start;i<idx.count;i+=3){
      const s=Math.sign(p.getX(idx.getX(i)));
      for(let j=i;j<i+3;j++){
        const k=idx.getX(j);
        expect(s*p.getX(k)).toBeGreaterThanOrEqual(.25);
        expect(s*p.getX(k)).toBeLessThanOrEqual(1);
        expect(Math.hypot(n.getX(k),n.getY(k))).toBeGreaterThan(.1);
      }
    }
  });
  it("tapers a crack and gives its two bevels opposing reflection normals",()=>{
    const g=plateGeometry([rect(-1,-1,1,1)],[[{x:-.6,y:0},{x:.6,y:0}]],2,2,.006);
    expect(g.groups).toHaveLength(3);
    const p=g.getAttribute("position"),n=g.getAttribute("normal");
    const directions=new Set<number>();
    let a=0,b=0;
    for(let i=g.index!.getX(g.groups[2].start);i<p.count;i++){
      if(p.getZ(i)<0)continue;
      if(p.getX(i)<0)a=Math.max(a,Math.abs(p.getY(i)));
      else b=Math.max(b,Math.abs(p.getY(i)));
      directions.add(Math.sign(n.getY(i)));
    }
    expect(directions).toEqual(new Set([-1,1]));
    expect(a).toBeGreaterThan(b);
  });
  it("puts the reflective lip on the glass side of a cut only, even seen straight on",()=>{
    const g=plateGeometry([rect(-1,-1,0,1)],[],2,2,.006);
    expect(g.groups).toHaveLength(3);
    const p=g.getAttribute("position");
    for(let i=g.groups[2].start;i<g.index!.count;i++){
      const x=p.getX(g.index!.getX(i));
      expect(x).toBeGreaterThan(-.01);
      expect(x).toBeLessThanOrEqual(0);
    }
  });
  it("passes rays through earlier impacts from either side after the next break",()=>{
    const plate=new PlateFracture(3,2,{strength:65,density:55,adhesion:70,seed:312});
    const hits=[0,.31];
    for(const x of hits)expect(plate.hit({x,y:0}).length).toBeGreaterThan(0);
    const glass=new T.Mesh(plateGeometry(plate.cells,plate.cracks,3,2,.006),
      [0,1,2].map(()=>new T.MeshBasicMaterial()));
    for(const side of [-1,1]){
      const ray=(x:number)=>new T.Raycaster(new T.Vector3(x,0,side),new T.Vector3(0,0,-side));
      for(const x of hits)expect(ray(x).intersectObject(glass)).toHaveLength(0);
      expect(ray(-1.4).intersectObject(glass).length).toBeGreaterThan(0);
    }
  });
  it("does not draw zero length cracks or empty plates",()=>{
    const zero={x:0,y:0};
    expect(plateGeometry([rect(-1,-1,1,1)],[[zero,zero]],2,2,.004).groups).toHaveLength(2);
    expect(plateGeometry([],[[zero,zero]],2,2,.004).index!.count).toBe(0);
  });
  it("uses the dedicated finish once per viewing side and shares the existing reflection",()=>{
    const face=new T.MeshBasicMaterial({side:T.DoubleSide}),probe=new LocalReflection(),sky=new T.Color();
    const materials=plateMaterials(face,probe,sky);
    expect(materials[0]).toBe(face);
    for(const m of materials)expect(m.side).toBe(T.FrontSide);
    for(const m of materials.slice(1) as T.ShaderMaterial[]) {
      expect(m.uniforms.roomCube).toBe(probe.uniforms.roomCube);
      expect(m.uniforms.sky.value).toBe(sky);
      expect(m.depthWrite).toBe(false);
      expect(m.transparent).toBe(true);
    }
  });
});

it("submits one skin and one glint layer per eye, all cut edges, then restores both sides for hits",()=>{
  const g=plateGeometry([rect(-1,-1,1,1)],[[{x:-.5,y:0},{x:.4,y:.5}]],2,2,.006);
  const mat=new T.MeshBasicMaterial({side:T.FrontSide});
  const mesh=new T.Mesh(g,[mat,mat,mat]);
  mesh.scale.set(1.6,.5,.008);mesh.rotation.y=1.2;mesh.position.set(-4,5,3);mesh.updateMatrixWorld();
  const undo=facingPlate(mesh),scene=new T.Scene();
  const p=g.getAttribute("position");
  expect(g.groups.map(s=>s.materialIndex)).toEqual([0,1,2]);
  for(const z of [1,-1]){
    const camera=new T.PerspectiveCamera();
    camera.position.copy(mesh.localToWorld(new T.Vector3(0,0,z)));
    camera.updateMatrixWorld();
    for(const span of g.groups){
      const args=[{} as T.WebGLRenderer,scene,camera,g,mat,span as unknown as T.Group] as const;
      mesh.onBeforeRender(...args);
      if(span.materialIndex===1)expect(g.drawRange.count).toBe(Infinity);
      else{
        expect(g.drawRange.count).toBe(span.count/2);
        const end=g.drawRange.start+g.drawRange.count;
        expect(g.drawRange.start).toBeGreaterThanOrEqual(span.start);
        expect(end).toBeLessThanOrEqual(span.start+span.count);
        for(let i=g.drawRange.start;i<end;i++)expect(p.getZ(g.index!.getX(i))*z).toBeGreaterThan(0);
      }
      mesh.onAfterRender(...args);
      expect(g.drawRange).toEqual({start:0,count:Infinity});
    }
  }
  undo();
  expect(mesh.onBeforeRender).toBe(T.Mesh.prototype.onBeforeRender);
  expect(mesh.onAfterRender).toBe(T.Mesh.prototype.onAfterRender);
});
