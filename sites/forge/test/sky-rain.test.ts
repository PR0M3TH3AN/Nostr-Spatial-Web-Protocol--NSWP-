import * as T from "three";
import { expect, it, vi } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import type { Blockout } from "../src/blockout.js";
import { StormRain } from "../src/sky-rain.js";
import { Weather } from "../src/weather.js";

function scene(){
  const wind={vector:{value:new T.Vector4(.6,-.8,.5,0)}};
  const soil=vi.fn(()=>4000), surfaceLevel=vi.fn(()=>4300);
  const b={state:{},wind,soil,water:{visible:true,surfaceLevel},clear:()=>true,
    atmosphere:{computer:true,light:new T.Color()}} as unknown as Blockout;
  return {b,soil,surfaceLevel};
}

it("places rings on water immediately and on soaked soil later, never sampling while drawing",()=>{
  const {b,soil,surfaceLevel}=scene(), rain=new StormRain(), hits=rain.uniforms.hits.value;
  const step=(amount=.9,busy=false)=>rain.step(b,1/72,0,5.6,0,amount,true,busy);
  step(.00001);
  for(let i=0;i<10;i++)expect(step()).toBe(1407);
  expect(soil).toHaveBeenCalledTimes(4);
  expect(surfaceLevel).toHaveBeenCalledTimes(4);
  expect(hits.filter(h=>h.w>=0)).toHaveLength(4);
  expect(hits[0].y).toBeCloseTo(4.312);
  surfaceLevel.mockReturnValue(-Infinity);
  for(let i=0;i<40;i++)step();
  expect(hits.every(h=>h.w<0)).toBe(true);
  for(let i=0;i<94;i++)step(); // Two seconds of rain. The first 100 frames soak the soil.
  const ground=hits.filter(h=>h.w>=0);
  expect(ground.length).toBeGreaterThanOrEqual(14);
  expect(ground.length).toBeLessThanOrEqual(16);
  for(const hit of ground)expect(hit.y).toBeCloseTo(4.012);
  soil.mockClear();
  surfaceLevel.mockClear();
  for(let i=0;i<40;i++)step(.9,true);
  expect(soil).not.toHaveBeenCalled();
  expect(surfaceLevel).not.toHaveBeenCalled();
  expect(hits.every(h=>h.w<0)).toBe(true);
});

it("draws fine rain with wind and impacts in one stereo batch, leaving ordinary rain unchanged",()=>{
  const {b}=scene(), world=new T.Scene(), weather=new Weather(world), rain=new StormRain();
  const kit={head:new T.Vector3(0,1.6,0),drawnWith:{renderer:{xr:{isPresenting:true}}},controls:{theme:{motion:true}}};
  const update=(storm?:StormRain)=>weather.update(kit as unknown as WorldKit,1/20,
    {kind:"Rain",amount:90,channel:0,sound:0},b,false,4,storm);
  const visible=()=>world.children.filter(c=>c.visible) as T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>[];
  update();
  const plain=visible()[0];
  expect(plain.geometry.instanceCount).toBe(378);
  expect(plain.material.uniforms.hits).toBeUndefined();
  update(rain);
  expect(visible()).toHaveLength(1);
  const storm=visible()[0];
  expect(storm.geometry.instanceCount).toBe(1407);
  expect(storm.material.uniforms.hits.value).toHaveLength(24);
  expect(storm.material.uniforms.groundOffset.value).toBe(4);
  expect(storm.material.uniforms.velocity.value.x).toBeCloseTo(1.38);
  expect(storm.material.uniforms.velocity.value.z).toBeCloseTo(-1.84);
  expect(storm.material.uniforms.shift.value.y).toBeCloseTo(-.525);
  expect(storm.material.uniforms.hits.value[0].w).toBe(0);
  kit.drawnWith.renderer.xr.isPresenting=false;
  update(rain);
  expect(storm.geometry.instanceCount).toBe(2444);
  update();
  expect(visible()).toEqual([plain]);
  expect(rain.uniforms.hits.value.every(h=>h.w<0)).toBe(true);
  kit.controls.theme.motion=false;
  update(rain);
  expect(visible()).toHaveLength(0);
});
