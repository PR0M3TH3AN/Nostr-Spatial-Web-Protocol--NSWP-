import * as T from "three";
import { afterEach, expect, it } from "vitest";
import { ParticleContacts, contactRect, setSoftParticles, softParticlesEnabled } from "../src/particle-contacts.js";
import { Particles } from "../src/particles.js";
import { styleOf } from "../src/effect-style.js";

const steam=styleOf({}, "Steam").layers[0];
const center=new T.Vector3(0,0,-2);
afterEach(()=>setSoftParticles(true));

it("defaults to soft contact only for broad, soft discs and clouds",()=>{
  expect(softParticlesEnabled()).toBe(true);
  const contacts=new ParticleContacts();
  for(const look of ["Soft","Cloud","Flame","Bubble","Star","Drop"] as const) {
    contacts.reset();
    contacts.add(center,.4,{...steam,look});
    expect(contacts.finish()).toBe(look==="Soft" || look==="Cloud");
  }
  contacts.reset();
  contacts.add(center,.12,steam);
  contacts.add(center,.7,{...steam,edge:55});
  contacts.add(center,.7,{...steam,trail:2});
  expect(contacts.finish()).toBe(false);
});

it("projects into the right eye, rejects offscreen bounds, and handles camera crossings",()=>{
  const camera=new T.PerspectiveCamera(90,1,.01,100);
  const rect=(x:number,z:number)=>contactRect(new T.Box3().setFromCenterAndSize(
    new T.Vector3(x,0,z),new T.Vector3(1,1,1)),camera.projectionMatrix,
    new T.Vector4(100,20,100,100),new T.Vector4());
  const right=rect(0,-2);
  expect(right.x).toBe(132);
  expect(right.z).toBe(168);
  expect(rect(-1,-1).x).toBe(100);
  expect(rect(1,-1).z).toBe(200);
  expect(rect(8,-2).x).toBeGreaterThanOrEqual(rect(8,-2).z);
  expect(rect(0,2).toArray()).toEqual([0,0,0,0]);
  expect(rect(0,0).toArray()).toEqual([100,20,200,120]);
});

it("selects the original program with no depth sampler when disabled or empty",()=>{
  const batch=new Particles();
  const original=batch.mesh.material;
  batch.add({...steam,start:450,end:500},center);
  batch.tick(.06,0,0);
  const soft=batch.mesh.material as T.ShaderMaterial;
  expect(soft.fragmentShader).toContain("texelFetch(fgDepth");
  expect(soft.fragmentShader.indexOf("surface-fgSoft.x")).toBeLessThan(soft.fragmentShader.indexOf("gl_FragColor.rgb*="));
  expect(soft.uniforms.fgDepth.value).toBeNull();
  setSoftParticles(false);
  batch.tick(0,0,0);
  expect(batch.mesh.material===original).toBe(true);
  expect((original as T.ShaderMaterial).fragmentShader).not.toContain("fgDepth");
  setSoftParticles(true);
  batch.tick(0,0,0);
  expect(batch.mesh.material===soft).toBe(true);
  batch.tick(0,0,0,()=>false);
  expect(batch.mesh.material===original).toBe(true);
  expect(batch.contacts.stats.copies).toBe(0);
  batch.dispose();
});
