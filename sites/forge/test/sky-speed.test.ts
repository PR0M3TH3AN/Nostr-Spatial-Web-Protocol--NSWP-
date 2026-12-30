import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { Atmosphere } from "../src/atmosphere.js";
import { noon } from "../src/environment.js";
import type { Forge } from "../src/forge.js";
import { skySpeed } from "../src/sky-speed.js";
import { TestClock } from "../src/test-readout.js";
import { studio } from "../src/voxel/studio.js";

afterEach(()=>vi.unstubAllGlobals());

function rig(){
  vi.stubGlobal("document",Object.assign(new EventTarget(),{hidden:false}));
  const state={...studio(),atmosphere:{...noon,minutes:423,clouds:48}}, recipe={studio:state};
  const a=new Atmosphere(new T.Scene(),new T.Group(),new T.DirectionalLight(),new T.HemisphereLight());
  a.apply(state,new T.Color(),new T.Vector4());
  a.shadowsHere=true;
  const session=Object.assign(new EventTarget(),{frameRate:90,supportedFrameRates:[72,90],
    async updateTargetFrameRate(rate:number){this.frameRate=rate;}});
  const kit={controls:{say:vi.fn(),add:vi.fn()},editorXR:()=>({getSession:()=>session}),closeEditor:vi.fn()} as unknown as WorldKit;
  const release=vi.fn();
  const f={ready:true,inXR:true,recipe:()=>recipe,group:{visible:true},previewMode:{mode:"game",lighting:"off"},
    view:{active:false},blockout:{state,get skyState(){return this.state;},atmosphere:a,water:{submerged:false},planting:{}},frameBudget:{hold:()=>0,release},testClock:new TestClock()} as unknown as Forge;
  const speed=skySpeed(kit,f), rows=speed.rows("section","id",()=>false);
  const label=(r:UiAction)=>typeof r.label==="function"?r.label():r.label;
  const press=async()=>{await rows[0].act();await vi.waitFor(()=>expect(a.skyPreview).toBeDefined());await new Promise(r=>setTimeout(r));};
  return {f,a,session,speed,rows,label,release,press,recipe};
}

it("compares matched intervals, accounts for a shared strip once and returns the original sky and rate",async()=>{
  const {f,a,session,speed,rows,label,release,press,recipe}=rig(), original=structuredClone(recipe);
  const unlit=a.reading().fillPower;
  expect(label(rows[0])).toBe("Sky on, sky off");
  await press();
  expect(speed.active).toBe(true);
  // The sun's shadows as the map asks for them, whatever this person chose.
  expect(a.shadowsHere).toBeUndefined();
  expect(session.frameRate).toBe(72);
  expect(label(rows[0])).toBe("Stop sky test");
  let now=0;
  for(const on of [false,true,true,false]){
    expect(a.reading().fillPower>unlit).toBe(on);
    a.skyPreview!.sliceDrawn=on;
    for(let i=0;i<=750;i++){
      f.testClock.gpu.add(on?6:5);
      f.sceneFrame!(now,30,600,on?3:2);
      now+=10;
    }
  }
  await Promise.resolve();
  expect(speed.active).toBe(false);
  expect(f.sceneFrame).toBeUndefined();
  expect(session.frameRate).toBe(90);
  expect(release).toHaveBeenCalledOnce();
  expect(rows[1].hidden!()).toBe(false);
  expect(label(rows[1])).toContain("Cloud shadows + Banks · VR · 72 Hz");
  expect(label(rows[2])).toContain("Sky on · 100 FPS · p95 10 ms · 31 draws · page p95 3 ms · main GPU 6 ms");
  expect(label(rows[3])).toContain("Sky off · 100 FPS · p95 10 ms · 30 draws · page p95 2 ms · main GPU 5 ms");
  expect(a.skyPreview!.active || a.cloudShadows).toBe(false);
  expect(a.shadowsHere).toBe(true);
  expect(a.reading().fillPower).toBe(unlit);
  expect(recipe).toEqual(original);
});

it("respects another measurement, stop during import, the chosen effects and interrupted runs",async()=>{
  const {f,a,session,speed,rows,release,press}=rig();
  f.sceneFrame=vi.fn();
  expect(rows[0].hidden!()).toBe(true);
  await rows[0].act();
  expect(speed.active).toBe(false);
  f.sceneFrame=undefined;
  const opening=rows[0].act();
  await rows[0].act();
  await opening;
  expect(f.sceneFrame).toBeUndefined();
  expect(a.skyPreview).toBeUndefined();
  await a.setSkyEffect("towers",true);
  await a.setSkyEffect("front",true);
  const fill=a.reading().fillPower;
  await press();
  expect(a.reading().fillPower).toBeLessThan(fill);
  session.dispatchEvent(new Event("end"));
  expect(release).toHaveBeenCalledOnce();
  expect(a.reading().fillPower).toEqual(fill);
  expect(a.skyEffectOn("towers") && a.skyEffectOn("front")).toBe(true);
  expect(a.cloudShadows).toBe(false);
  expect(rows[1].hidden!()).toBe(true);
  await press();
  a.resetSkyPreview();
  await a.setSkyEffect("valley",true);
  f.sceneFrame!(0,10,20,3);
  expect(f.sceneFrame).toBeUndefined();
  expect(a.skyEffectOn("valley")).toBe(true);
  expect(a.skyEffectOn("front")).toBe(false);
});
