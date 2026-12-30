import {expect,it,vi} from "vitest";
import * as T from "three";
import {BedLight} from "../src/bed-light.js";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";
import {CloudShadows} from "../src/sky-shadows.js";
import {daylight} from "../src/solar.js";
import {weatherTile} from "../src/weathering.js";
import type {Blockout} from "../src/blockout.js";

vi.hoisted(()=>{vi.stubGlobal("__bedLight",true);vi.stubGlobal("__waterRipples",true);});

function setup(){
  const light=new BedLight(),eye=new T.Vector3(-8,5,3);
  let gain=1;
  const plans:{bounds:T.Box3;matrix:T.Matrix4}[]=[];
  const b={
    structureRevision:0,roomGeometry:{plans},state:{blocks:[],atmosphere:{}},get skyState(){return this.state;},
    atmosphere:{sunBeforeClouds:1.5,sunPowerAt:(_point:T.Vector3)=>1.5*gain,cloudShadows:true,
      rain:{uniforms:{rainPatch:{value:new T.Vector4()}}}},
    water:{visible:true,sunlight:new T.Vector4(0,1,0,.975),waterLevel:()=>3900,coast:{texture:{version:1}}},
  };
  const update=()=>light.frame(b as unknown as Blockout,eye);
  const add=(x:number,z:number,top=6)=>{
    plans.push({matrix:new T.Matrix4(),bounds:new T.Box3(new T.Vector3(x,top-.25,z),new T.Vector3(x+1,top,z+1))});
    b.structureRevision++;
  };
  return {b,add,light,update,shade:(k:number)=>gain=k};
}

it("cuts direct light in shade, at sunset and in rain",()=>{
  const {b,update,light,shade}=setup();
  const power=()=>{update();return light.uniforms.bedSun.value.w;};
  const noon=power();
  expect(noon).toBeGreaterThan(.75);
  shade(.45);expect(power()).toBe(0);
  shade(1);expect(power()).toBe(noon);
  b.atmosphere.rain.uniforms.rainPatch.value.w=2;expect(power()).toBe(0);
  b.atmosphere.rain.uniforms.rainPatch.value.w=0;
  b.water.sunlight.y=-.1;expect(power()).toBe(0);
  b.water.sunlight.y=1;b.atmosphere.sunBeforeClouds=0;expect(power()).toBe(0);
});

it("masks every nearby roof including overflow, ignores submerged blocks and updates after removal",()=>{
  const {b,update,light,add}=setup();
  const masked=(x:number,z:number)=>{
    const m=light.uniforms.bedCover.value.elements;
    return [0,4,8,12].some(k=>x>=m[k]&&x<=m[k+2]&&z>=m[k+1]&&z<=m[k+3]);
  };
  for(let i=0;i<8;i++)add(-14+i*2,1);
  add(-8,4,3);
  update();
  for(let i=0;i<8;i++)expect(masked(-13.5+i*2,1.5)).toBe(true);
  expect(masked(-7.5,4.5)).toBe(false);
  b.roomGeometry.plans.length=0;b.structureRevision++;
  update();expect(masked(-13.5,1.5)).toBe(false);
});

it("takes wave timing, flow and ripple slope from water and adds no sampler",()=>{
  const g=new T.Group(),water=new Water(g,new Wind());
  const m=(g.getObjectByName("forge-water") as T.Mesh).material as T.ShaderMaterial;
  expect(m.uniforms.bedSun).toBe(water.bedLight!.uniforms.bedSun);
  expect(m.fragmentShader).toContain("rings.xy");
  expect(m.fragmentShader).toContain("bedNet(");
  expect(m.fragmentShader.match(/uniform sampler2D \w+/g)?.map(s=>s.split(" ")[2]).sort()).toEqual(["grain","rippleMap","rippleRoof","seaReach","shoreMap"]);
  expect(m.fragmentShader).not.toMatch(/uniform float bedTime|uniform sampler\w* bed/);
});

it("uses the sun on the dome when ground cloud shadows are disabled",()=>{
  const {b,update,light}=setup();
  b.atmosphere.cloudShadows=false;
  const coverage={value:0};
  const drift=new T.Vector2();
  Object.assign(b.atmosphere,{reflection:{
    coverage,drift:{value:drift},skyLight:{value:new T.Vector3(1,0,.2)},formation:{value:new T.Vector2(0,1)}
  }});
  update();expect(light.uniforms.bedSun.value.w).toBeGreaterThan(.75);
  coverage.value=.5;
  let least=1,most=0;
  for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    drift.set(i/16,j/16);
    update();
    least=Math.min(least,light.uniforms.bedSun.value.w);
    most=Math.max(most,light.uniforms.bedSun.value.w);
  }
  expect(least).toBe(0);
  expect(most).toBeGreaterThan(.75);
});

it("the same sky can carry a clear gap and a cloud over the trial's river",()=>{
  const {b,light}=setup();
  const sky=new CloudShadows(new T.Group(),new T.ShaderMaterial(),weatherTile());
  const {sun}=daylight(720,145),eye=new T.Vector3(14.5,5.12,17.96);
  const at=new T.Vector3(14.5,3.89,16);
  b.water.sunlight.set(sun.x,sun.y,sun.z,1);
  b.atmosphere.sunPowerAt=(point:T.Vector3)=>1.5*sky.sunAt(point);
  let low=Infinity,high=-Infinity,dark=1,bright=0;
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){
    sky.update(eye,sun,13/77,new T.Vector2(0,1),new T.Vector2(i/12,j/12),.4);
    light.frame(b as unknown as Blockout,eye);
    const gain=sky.sunAt(at);
    if(gain<low){low=gain;dark=light.uniforms.bedSun.value.w;}
    if(gain>high){high=gain;bright=light.uniforms.bedSun.value.w;}
  }
  expect(dark).toBe(0);
  expect(bright).toBeGreaterThan(.75);
});
