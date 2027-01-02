import {expect,it} from "vitest";
import * as T from "three";
import { ParticleLight } from "../src/particle-light.js";
import { Particles } from "../src/particles.js";
import { styleOf } from "../src/effect-style.js";

it("follows moving, dimmed and turned lamps in place space without lighting beyond their reach",()=>{
  const fill=new T.HemisphereLight(0xffffff,0xffffff,0);
  const point=new T.PointLight(0xff0000,4*Math.PI,2);
  const spot=new T.SpotLight(0x0000ff,4*Math.PI,2,.4,.1);
  spot.position.set(0,1,0);
  const sample=new ParticleLight().set(fill,undefined,[point],1,undefined,spot);
  const p=new T.Vector3(0,0,0);
  point.position.x=1;
  expect(sample.at(p).r).toBeCloseTo(sample.at(p).b,6);
  const a=sample.at(p).clone();
  expect(a.r).toBeGreaterThan(.5);
  point.intensity*=.5;
  spot.target.position.x=5;
  expect(sample.at(p).r).toBeCloseTo(a.r/2,6);
  expect(sample.at(p).b).toBe(0);
  point.position.x=2;
  expect(sample.at(p).r).toBe(0);
  point.position.x=1;
  point.distance*=2;
  point.intensity*=8;
  sample.set(fill,undefined,[point],2);
  expect(sample.at(p).r).toBeCloseTo(a.r,6);
});

it("tints mist in the existing buffer and preserves alpha, fire and sparks",()=>{
  const batch=new Particles();
  const p=new T.Vector3(0,.5,-2);
  for(const kind of ["Steam","Fire","Sparks"] as const)batch.add(styleOf({},kind).layers[0],p);
  batch.tick(.06,0,0);
  const attr=batch.mesh.geometry.getAttribute("pigment");
  const before=Array.from(attr.array.slice(0,12));
  const bytes=batch.instanceBytes;
  batch.lighting=new ParticleLight().set(new T.HemisphereLight(0xff0000,0xff0000,Math.PI),undefined,[]);
  batch.tick(0,0,0);
  expect(batch.instanceBytes).toBe(bytes);
  expect(attr.getX(0)).toBe(before[0]);
  expect(attr.getY(0)).toBe(0);
  expect(before[1]).toBeGreaterThan(0);
  expect(Array.from(attr.array.slice(3,12))).toEqual(before.slice(3));
  batch.dispose();
});
