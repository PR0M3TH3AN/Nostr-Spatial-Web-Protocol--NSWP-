import * as T from "three";
import { expect, it } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { Atmosphere } from "../src/atmosphere.js";
import type { Blockout } from "../src/blockout.js";
import { noon } from "../src/environment.js";
import type { Forge } from "../src/forge.js";
import { passage } from "../src/sky-air.js";
import { CloudSheet } from "../src/sky-body.js";
import { previewSkyEffect, skyEffectControls } from "../src/sky-controls.js";
import { studio } from "../src/voxel/studio.js";
import { Wind } from "../src/wind.js";
import { Wrist } from "../src/wrist.js";

function display() {
  const original=new T.WebGLRenderTarget(16,16);
  let current=original;
  const slices:number[][]=[];
  const renderer={
    xr:{enabled:true,isPresenting:true},shadowMap:{enabled:true},autoClear:true,
    getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(t:T.WebGLRenderTarget){current=t;},
    render(s:T.Scene){
      expect(this.xr.enabled||this.shadowMap.enabled||this.autoClear).toBe(false);
      expect(current.scissorTest).toBe(true);
      const u=(s.children[0] as T.Mesh<T.PlaneGeometry,T.ShaderMaterial>).material.uniforms;
      slices.push([...current.scissor.toArray(),u.threshold.value,u.levels.value]);
    },
  } as T.WebGLRenderer;
  return {renderer,slices,original};
}

it("paints one shared strip at a time, keeps one sky throughout a drag and restores the renderer",()=>{
  const {renderer,slices,original}=display(), sheet=new CloudSheet(new T.Texture());
  const axis=new T.Vector3(0,1,0), frame=new T.Vector4(0,0,.25,.25);
  for(let i=0;i<7;i++){
    expect(sheet.step(renderer,axis,i?.62:.5,frame,true)).toBeNull();
    expect(renderer.getRenderTarget()).toBe(original);
    expect(renderer.xr.enabled&&renderer.shadowMap.enabled&&renderer.autoClear).toBe(true);
  }
  const first=sheet.step(renderer,axis,.62,frame,true);
  expect(first).toBeTruthy();
  expect(slices).toEqual(Array.from({length:8},(_,i)=>[0,i*16,256,16,.5,5]));
  expect(sheet.step(renderer,axis,.5,frame,true)).toBe(first);
  expect(slices.length).toBe(8);
  for(let i=0;i<7;i++)expect(sheet.step(renderer,axis,.62,frame,false)).toBe(first);
  expect(sheet.step(renderer,axis,.62,frame,false)).not.toBe(first);
  expect(slices[8]).toEqual([0,0,256,16,.62,8]);
  renderer.render=()=>{throw Error("lost");};
  expect(()=>sheet.step(renderer,axis,.2,frame,true)).toThrow("lost");
  expect(renderer.getRenderTarget()).toBe(original);
  expect(renderer.xr.enabled&&renderer.shadowMap.enabled&&renderer.autoClear).toBe(true);
  sheet.dispose();
});

function rig(){
  const scene=new T.Scene(), sun=new T.DirectionalLight(), fill=new T.HemisphereLight();
  const a=new Atmosphere(scene,new T.Group(),sun,fill), s={...studio(),atmosphere:{...noon}}, water=new T.Vector4();
  const apply=()=>a.apply(s,new T.Color(),water);
  apply();
  const displayPair=display();
  const kit={controls:{theme:{motion:true}},drawnWith:displayPair} as unknown as WorldKit;
  const b={state:s,atmosphere:a,halfExtent:32000,wind:new Wind(),water:{submerged:false},terrainRevision:0} as unknown as Blockout;
  const f={panel:"lighting",inXR:true,blockout:b,pen:{enabled:false}} as unknown as Forge;
  const step=(dt=0,busy=false)=>{
    const storm=a.skyPreview?.step(kit,b,dt,busy,false);
    b.wind.advance(dt,kit.controls.theme.motion);
    a.update(dt,kit.controls.theme.motion,false,b.water.submerged);
    return storm;
  };
  return {scene,s,a,b,f,sun,fill,water,kit,apply,step,...displayPair};
}

it("keeps both cloud choices reversible on the wrist and through the same page handler, with no sky work for space",async()=>{
  const {a,f,s,step,slices,apply}=rig(), before=structuredClone(s);
  const wrist=new Wrist(f);
  wrist.open("sky");
  const [banks,towers]=wrist.rows(...skyEffectControls(f));
  await banks.act();
  for(let i=0;i<9;i++)step(0,true);
  expect(slices).toEqual([]);
  for(let i=0;i<8;i++)step();
  expect(a.skyPreview!.uniforms.cloudStyle.value).toBe(1);
  expect(banks.hidden!()).toBe(false);
  await towers.act();
  step();
  expect(a.skyPreview!.uniforms.cloudStyle.value).toBe(3);
  expect(a.skyPreview!.uniforms.cloudSheet.value).toBeNull();
  expect(banks.on!()).toBe(false);
  await towers.act();
  expect(towers.on!()).toBe(false);
  expect(s).toEqual(before);
  await previewSkyEffect(f,"billows",true);
  s.atmosphere.space=true;
  apply();
  step();
  expect(slices.length).toBe(8);
  expect(a.skyPreview!.uniforms.cloudStyle.value).toBe(0);
  expect((await previewSkyEffect(f,"valley",true)).ok).toBe(false);
  expect((await previewSkyEffect(f,"bad" as never,true)).ok).toBe(false);
  a.resetSkyPreview();
  expect(a.skyPreview!.active).toBe(false);
});

it("fits the mist to measured terrain only between edits, with four queries per frame and no partial updates",async()=>{
  const {a,b,step}=rig();
  let n=0;
  b.soil=(x,z)=>{n++;return x>0?10000:z>0?6000:4000;};
  await a.setSkyEffect("valley",true);
  const u=a.skyPreview!.uniforms;
  step(1,true);
  expect(n).toBe(0);
  for(let i=0;i<3;i++)step(.1);
  expect([n,u.valley.value.x]).toEqual([12,0]);
  step(.1);
  expect([n,u.valley.value.x,u.valley.value.z]).toEqual([16,1,4]);
  expect(u.valleyBed.value.elements).toContain(10);
  step();
  expect(n).toBe(16);
  b.terrainRevision++;
  b.soil=()=>8000;
  for(let i=0;i<3;i++)step();
  expect(u.valley.value.z).toBe(4);
  step();
  expect(u.valley.value.z).toBe(8);
  await a.setSkyEffect("valley",false);
  expect(u.valley.value.x).toBe(0);
});

it("sends gust, darkness, rain, lightning and delayed sound across the ground in order, then returns the wind",async()=>{
  const {a,b,sun,water,fill,step,s}=rig();
  const before=structuredClone(s), initial=[sun.intensity,water.w,fill.intensity];
  const first=new Set<string>();
  for(let m=-10;m<185;m++)
    for(const [name,value] of Object.entries(passage(m)))if(value>0)first.add(name);
  expect([...first]).toEqual(["gust","dark","rain","flash","rumble"]);
  b.wind.direct({strength:25,gust:0});
  await a.setSkyEffect("front",true);
  expect(step(3)).toBeUndefined();
  expect(b.wind.vector.value.z).toBeGreaterThan(.25);
  expect(b.wind.sample(0,0)).toBe(b.wind.vector.value.z);
  expect(sun.intensity).toBe(initial[0]);
  expect(step(5)).toBeUndefined();
  expect(sun.intensity).toBeLessThan(initial[0]);
  expect(a.sunPowerAt(new T.Vector3(40,0,0))).toBeGreaterThan(a.sunPowerAt(new T.Vector3(-40,0,0)));
  expect(step(4)?.amount).toBeGreaterThan(0);
  expect(step(3.4)?.sound).toBe(0);
  expect(a.skyPreview!.uniforms.stormFlash.value).toBeCloseTo(1);
  expect(step(2.4)?.sound).toBeGreaterThan(0);
  expect(a.skyPreview!.uniforms.stormFlash.value).toBe(0);
  a.resetSkyPreview();
  step();
  expect(b.wind.vector.value.z).toBe(.25);
  expect([sun.intensity,water.w,fill.intensity]).toEqual(initial);
  expect(s).toEqual(before);
});

it("honours reversals while loading without losing a different press or leaking a choice into a new visit",async()=>{
  const {a}=rig();
  const opening=a.setSkyEffect("billows",true);
  const other=a.setSkyEffect("front",true);
  const undo=a.setSkyEffect("billows",false);
  await Promise.all([opening,other,undo]);
  expect(a.skyEffectOn("billows")).toBe(false);
  expect(a.skyEffectOn("front")).toBe(true);
  const next=rig().a;
  const old=next.setSkyEffect("valley",true);
  next.resetSkyPreview();
  await old;
  expect(next.skyPreview).toBeUndefined();
});

it("adds sky fill only in an active low-sun preview and leaves the old scene, noon and night alone",async()=>{
  const {s,a,fill,sun,apply,step,b,kit}=rig();
  s.fill=78;
  b.soil=()=>4000;
  for(const minutes of [423,1017,720,0]){
    s.atmosphere.minutes=minutes;
    apply();
    const base=fill.intensity, direct=sun.intensity;
    await a.setSkyEffect("valley",true);
    for(let i=0;i<4;i++)step();
    expect(sun.intensity).toBe(direct);
    if(minutes===423 || minutes===1017)expect(fill.intensity).toBeGreaterThan(2*base);
    else expect(fill.intensity).toBe(base);
    const u=a.skyPreview!.uniforms;
    expect(u.valleyExtent.value).toBe(32);
    expect(u.valley.value.x).toBe(1);
    a.skyPreview!.step(kit,b,0,false,true);
    expect(u.valleyExtent.value).toBe(0);
    a.update(0,true,false,true);
    expect(fill.intensity).toBe(base);
    a.update(0,true,false,false);
    await a.setSkyEffect("valley",false);
    expect(fill.intensity).toBe(base);
  }
});

it("holds the heaviest rain for a selected storm comparison and returns to the same point in the passage",async()=>{
  const {a,b,step}=rig();
  await a.setSkyEffect("front",true);
  step(4);
  const gust=b.wind.front, line=a.skyPreview!.uniforms.stormLine.value.clone();
  const hold=a.holdSkyTest();
  await hold.ready;
  hold.show(false);
  expect(step(7)).toBeUndefined();
  expect(b.wind.front).toBe(0);
  hold.show(true);
  expect(step(7)?.amount).toBe(90);
  expect(step(7)?.amount).toBe(90);
  hold.release();
  expect(step()).toBeUndefined();
  expect(b.wind.front).toBe(gust);
  expect(a.skyPreview!.uniforms.stormLine.value).toEqual(line);
});

it("holds a shared horizon while the shelf arrives, flashes and passes, then releases the original dome",async()=>{
  const {a,scene,step}=rig();
  await a.setSkyEffect("front",true);
  const u=(scene.getObjectByName("forge-daylight") as T.Mesh<T.SphereGeometry,T.ShaderMaterial>).material.uniforms;
  let last=0;
  for(const t of [0,7,12,15.4,18,24,32,37]){
    step(t-last);
    last=t;
    expect(u.airLayer.value.x).toBe(1);
    expect(u.airShower.value.x).toBeGreaterThanOrEqual(0);
    expect(u.airShower.value.x).toBeLessThanOrEqual(1);
    if(t===12){
      expect(u.airBreak.value.r).toBeGreaterThan(u.airBreak.value.b);
      expect(u.airLayer.value.y).toBeGreaterThan(.03);
    }
    if(t===32)expect(u.airShower.value.x).toBeLessThan(1);
  }
  await a.setSkyEffect("front",false);
  step();
  expect(u.airLayer.value.x).toBe(0);
});
