import * as T from "three";
import { expect, it } from "vitest";
import type { WorldKit } from "../../shared/world.js";
import { Atmosphere } from "../src/atmosphere.js";
import type { Blockout } from "../src/blockout.js";
import { noon } from "../src/environment.js";
import { studio } from "../src/voxel/studio.js";
import { Weather } from "../src/weather.js";
import { Wind } from "../src/wind.js";

function yard(){
  const scene=new T.Scene(), model=new T.Group(), sun=new T.DirectionalLight(), glint=new T.Vector4();
  const a=new Atmosphere(scene,model,sun,new T.HemisphereLight());
  const state={...studio(),sun:252,azimuth:32,atmosphere:{...noon,minutes:880,pattern:80,stretch:30,clouds:52}};
  const eye=new T.Vector3(-13,5.6,9), weather=new Weather(scene), wind=new Wind();
  const b={atmosphere:a,state,wind,water:{submerged:false},halfExtent:32000,clear:()=>true} as unknown as Blockout;
  const kit={head:eye,controls:{theme:{motion:true}}} as unknown as WorldKit;
  const dome=(scene.getObjectByName("forge-daylight") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material;
  a.apply(state,new T.Color(),glint);
  a.follow(eye,32);
  return {a,scene,model,eye,sun,glint,weather,b,kit,dome,u:dome.uniforms};
}

it("shipped sky keeps the same fog distance across eight bearings and a shifted world with cloud shadows",async()=>{
  const {a,b,kit,eye,model,weather,u}=yard();
  const climate={kind:"Fog" as const,amount:75,channel:1,sound:0};
  await a.setCloudShadows(true);
  for(const minutes of [720,undefined,1050,0]){
    const active=minutes!==undefined;
    if(active)a.apply({...b.state,climate,atmosphere:{...noon,minutes}},new T.Color(),new T.Vector4());
    weather.update(kit,0,active?climate:undefined,b,false,0);
    a.update(0,true,false,false,weather.fog,weather.tint,active);
    expect(u.airLayer.value.x).toBe(+active);
    if(!active)continue;
    const sun=u.sunDir.value;
    const bearing=new T.Vector2(sun.x,sun.z).normalize();
    expect(u.airAxes.value.x).toBeCloseTo(bearing.x);
    expect(u.airAxes.value.y).toBeCloseTo(bearing.y);
    expect(u.airSun.value.r>0).toBe(minutes!==0);
    expect(u.airLayer.value.y).toBeCloseTo(.117*.75);
    expect(a.terrainDepth()*weather.fog).toBeCloseTo(2.64);
    expect(u.airLayer.value.z).toBe(32);
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      model.rotation.y=.37*i;
      model.position.set(4,-i,7);
      model.scale.setScalar(i%2 ? .012 : 1);
      model.updateMatrixWorld();
      a.before({} as T.WebGLRenderer,false);
      const ray=new T.Vector3(Math.sin(angle),0,-Math.cos(angle)).multiplyScalar(60);
      const delta=ray.clone().applyMatrix3(new T.Matrix3().setFromMatrix4(model.matrixWorld));
      const hit=delta.applyMatrix3(new T.Matrix3().setFromMatrix4(u.airFromWorld.value)).add(u.airEye.value);
      expect(hit.distanceTo(eye.clone().add(ray))).toBeLessThan(1e-9);
    }
  }
});

it("shipped sky wraps the shadow field smoothly in both axes and keeps the water reflection in phase",async()=>{
  const {a,u,sun,glint}=yard();
  const fullGlint=glint.w;
  await a.setCloudShadows(true);
  a.before({} as T.WebGLRenderer,false);
  const {cloudX:{value:x},cloudZ:{value:z}}=u;
  u.drift.value.set(-.31,.87);
  const sample=(s:number,t:number)=>{
    const eye=new T.Vector3((s+u.drift.value.x-x.w)/x.x,0,(t+u.drift.value.y-z.w)/z.z);
    a.follow(eye,320);
    a.update(0,false,false,false);
    const gain=a.sunPowerAt(eye)/a.sunBeforeClouds;
    expect(sun.intensity/a.sunBeforeClouds).toBeCloseTo(gain,10);
    expect(glint.w/fullGlint).toBeCloseTo(gain,10);
    expect(a.reflection.drift.value.clone().add(u.cloudEye.value).distanceTo(u.drift.value)).toBeLessThan(1e-10);
    return gain;
  };
  const values=[];
  for(const axis of [0,1])for(const t of [0,.25,.5,.75]){
    const at=(s:number)=>axis?sample(t,s):sample(s,t);
    const middle=at(0);
    for(const seam of [-1,0,1]){
      expect(at(seam)).toBeCloseTo(middle,10);
      expect(Math.abs(at(seam-.0001)-at(seam+.0001))).toBeLessThan(1e-6);
    }
    values.push(middle,at(.25),at(.5),at(.75));
  }
  expect(Math.max(...values)-Math.min(...values)).toBeGreaterThan(.1);
});

it("joined sky wraps Banks only at the azimuth seam and keeps the whole previous sheet during a fog edit",async()=>{
  const {a,b,kit,u,dome,weather}=yard();
  const renderer={xr:{enabled:true,isPresenting:true},shadowMap:{enabled:true},autoClear:true,
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,setRenderTarget(){},render(){}};
  Object.assign(kit,{drawnWith:{renderer}});
  await a.setSkyEffect("billows",true);
  const step=()=>a.skyPreview!.step(kit,b,0,false,false);
  for(let i=0;i<8;i++)step();
  const sheet=u.cloudSheet.value as T.Texture, frame=u.cloudFrame.value.clone();
  expect(sheet.wrapS).toBe(T.RepeatWrapping);
  expect(sheet.wrapT).toBe(T.ClampToEdgeWrapping);
  const climate={kind:"Fog" as const,amount:60,channel:0,sound:0};
  a.apply({...b.state,climate,atmosphere:{...b.state.atmosphere!,pattern:12}},new T.Color(),new T.Vector4());
  weather.update(kit,0,climate,b,false,0);
  a.update(0,true,false,false,weather.fog,weather.tint,true);
  expect(u.airLayer.value.x).toBe(1);
  expect(dome.fragmentShader.indexOf("texture2D(cloudSheet,uv)")).toBeGreaterThan(0);
  expect(dome.fragmentShader.indexOf("forgeSkyAir(c,d)")).toBeGreaterThan(dome.fragmentShader.indexOf("texture2D(cloudSheet,uv)"));
  for(let i=0;i<7;i++){
    step();
    expect(u.cloudSheet.value).toBe(sheet);
    expect(u.cloudFrame.value).toEqual(frame);
  }
  step();
  expect(u.cloudSheet.value).not.toBe(sheet);
  expect(u.cloudFrame.value).not.toEqual(frame);
  expect(u.cloudSheet.value.wrapS).toBe(T.RepeatWrapping);
  a.resetSkyPreview();
});

it("joined sky turns the break with the wind and shares its horizon with the rain until the front clears",async()=>{
  const {a,b,kit,scene,weather,eye,u}=yard();
  a.follow(eye.set(0,5.6,0),32);
  await a.setSkyEffect("front",true);
  const preview=a.skyPreview!, renderer={} as T.WebGLRenderer;
  for(let i=0;i<8;i++){
    b.wind.setBase({heading:45*i,strength:50,gust:0});
    const rain=preview.step(kit,b,i?0:12,false,false);
    expect(rain?.kind).toBe("Rain");
    weather.update(kit,0,rain,b,false,0,preview.streaks);
    a.update(0,true,false,false,weather.fog,weather.tint,false);
    const drops=scene.getObjectByName("forge-weather") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
    const m=drops.material;
    drops.onBeforeRender(renderer,scene,new T.Camera(),drops.geometry,m,null as never);
    const shader={vertexShader:m.vertexShader,fragmentShader:m.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader,renderer);
    expect(shader.fragmentShader).toContain("gl_FragColor.rgb=forgeSurfaceAir");
    for(const key of ["airLayer","airAxes","airBreak","airShower"])expect(shader.uniforms[key]).toBe(u[key]);
    const {z,w}=u.airAxes.value, theta=i*Math.PI/4;
    expect(z*Math.sin(theta)-w*Math.cos(theta)).toBeCloseTo(-.97,2);
    expect(u.airBreak.value.r).toBeGreaterThan(u.airBreak.value.b);
  }
  await a.setSkyEffect("front",false);
  weather.update(kit,0,undefined,b,false,0);
  a.update(0,true,false,false,weather.fog,weather.tint,false);
  expect(u.airLayer.value.x).toBe(0);
  expect(scene.getObjectByName("forge-weather")!.visible).toBe(false);
});
