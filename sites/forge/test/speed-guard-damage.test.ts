import { expect, it, vi } from "vitest";
import * as T from "three";
import { RoomDamage } from "../src/damage.js";
import { guardDamage } from "../src/close-room.js";
import { FineWalls } from "../src/surface-detail.js";

it("keeps rim shadows in relief and uses the same zero rim at every angle on flat damage", () => {
  const coat = { fine: new FineWalls(), shade: { programs: { own: (m: T.Material) => m }, bind(s: { vertexShader: string }) {
    s.vertexShader += "roomP=position;\n       contactP=position+normal*.32;";
  } } };
  const d = new RoomDamage(guardDamage, coat as never);
  try {
    for (const far of [false, true]) {
      const mesh = d.group.getObjectByName(far ? "forge-damage-far" : "forge-damage") as T.Mesh<T.BufferGeometry, T.Material>;
      const shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader };
      mesh.material.onBeforeCompile(shader as never, {} as never);
      const shadow = shader.fragmentShader.split("float dmgSeen(")[1]!.split("}")[0]!;
      expect(shadow).toContain("mix(1.,smoothstep(high-.10,high+.10,facing),vDmgAmount)");
      expect(shadow.includes("float high=0.;")).toBe(far);
      expect(shadow.includes("atan(")).toBe(!far);
      for (const attr of ["dmgRimA", "dmgRimB"]) {
        expect(mesh.geometry.hasAttribute(attr)).toBe(!far);
        expect(shader.vertexShader.includes(attr)).toBe(!far);
      }
    }
  } finally { d.dispose(); }
});

it("trims only damage triangles entirely beyond a side of each eye, including full and faded relief", () => {
  vi.stubGlobal("__guardCull",true);
  const coat={fine:new FineWalls(),shade:{programs:{own:(m:T.Material)=>m}}};
  const d=new RoomDamage(guardDamage,coat as never);
  const scene=new T.Scene();
  scene.add(d.group);
  let seed=501,removed=0;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const p=new T.Vector3(), normal=new T.Vector3(), v=new T.Vector4(), clip=new T.Matrix4();
  try {
    for(let i=0;i<256;i++){
      const eye=new T.PerspectiveCamera(50+random()*65,.8+random()*.4,.01,100);
      eye.position.set(2.75+random()*4.5,random()*2.85,4.25+random()*3.5);
      if(i<guardDamage.length)eye.position.fromArray(guardDamage[i]!.at);
      eye.rotation.set((random()-.5)*Math.PI,(random()-.5)*Math.PI*2,random()-.5,"YXZ");
      eye.projectionMatrix.elements[8]=random()-.5;
      eye.updateMatrixWorld();
      d.range=i%3===0?[2.25,2.7]:[3,3.6];
      d.frame(eye.position,(_,r)=>i%5!==2 || r>.2);
      d.group.rotation.y=(random()-.5)*.1;
      d.group.scale.setScalar(.95+random()*.1);
      scene.updateMatrixWorld();
      for (const child of d.group.children) {
        const m=child as T.Mesh<T.BufferGeometry,T.Material>;
        if(!m.visible) continue;
        const g=m.geometry, index=g.index!, version=index.version, count=g.drawRange.count;
        m.onBeforeRender({} as never,scene,eye,g,m.material,null as never);
        const start=g.drawRange.start,end=start+g.drawRange.count;
        clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse).multiply(m.matrixWorld);
        const {position,dmgWall,dmgLift}=g.attributes;
        for(let k=0;k<count;k+=3){
          if(k>=start&&k<end)continue;
          removed++;
          // Each of the three points, flat and displaced, must lie beyond
          // the same clip boundary. All intermediate positions follow.
          let same=15;
          for(let j=k;j<k+3;j++){
            const at=index.getX(j);
            p.fromBufferAttribute(position!,at);
            for(let q=0;q<2;q++){
              if(q && dmgWall && dmgLift)p.addScaledVector(normal.fromBufferAttribute(dmgWall,at),dmgLift.getX(at));
              v.set(p.x,p.y,p.z,1).applyMatrix4(clip);
              same&=+(v.x>v.w)|(+(-v.x>v.w)<<1)|(+(v.y>v.w)<<2)|(+(-v.y>v.w)<<3);
            }
          }
          if(!same)throw Error("Lost triangle in eye "+i+" at "+m.name+" "+k);
        }
        m.onAfterRender({} as never,scene,eye,g,m.material,null as never);
        expect(g.drawRange).toEqual({start:0,count});
        expect(index.version).toBe(version);
      }
    }
    expect(removed).toBeGreaterThan(500000);
  } finally {d.dispose();vi.unstubAllGlobals();}
},30000);
