import * as T from "three";
import { expect, it } from "vitest";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { LocalReflection } from "../src/local-reflection.js";
import { Atmosphere } from "../src/atmosphere.js";
import { noon } from "../src/environment.js";
import { horizonGLSL } from "../src/sky-horizon.js";
import { studio } from "../src/voxel/studio.js";
import { Water } from "../src/water.js";
import { Wind } from "../src/wind.js";

function yard(){
  const scene=new T.Scene(), model=new T.Group(), fill=new T.HemisphereLight(), water=new Water(model,new Wind());
  scene.add(model);
  const a=new Atmosphere(scene,model,new T.DirectionalLight(),fill,water.ambient);
  const dome=(scene.getObjectByName("forge-daylight") as T.Mesh<T.SphereGeometry,T.ShaderMaterial>).material;
  const dry={...studio(),atmosphere:{...noon,minutes:423,clouds:48}};
  const apply=(s:ReturnType<typeof studio>)=>a.apply(s,water.sky,water.sunlight);
  const rain=()=>{
    apply({...dry,climate:{kind:"Rain",amount:75,channel:0,sound:0}});
    a.update(0,true,false,false,.02475);
  };
  apply(dry);
  a.follow(new T.Vector3(4,6,2),32);
  return {scene,model,fill,a,dome,dry,apply,rain,water};
}

function compile(mesh:T.Mesh,m:T.Material,source=T.ShaderLib.lambert){
  const r={} as T.WebGLRenderer;
  mesh.onBeforeRender(r,new T.Scene(),new T.Camera(),mesh.geometry,m,null as never);
  const s={vertexShader:source.vertexShader,fragmentShader:source.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(s,r);
  return s;
}

it("keeps the dry path, restores the same lighting, and clears air underwater, in space and with weather switched off",()=>{
  const {a,dry,apply,rain,dome,fill,water}=yard();
  a.update(0,true,false,false);
  const before=[fill.color.clone(),fill.groundColor.clone(),water.ambient.clone(),a.reading()];
  expect(dome.uniforms.airLayer).toBeUndefined();
  rain();
  const u=dome.uniforms;
  expect(u.airLayer.value.toArray().slice(0,3)).toEqual([1,.02475,32]);
  expect(u.airEye.value.toArray()).toEqual([4,6,2]);
  expect(fill.color).not.toEqual(before[0]);
  const once=fill.color.clone();
  a.update(0,true,false,false,.02475);
  expect(fill.color).toEqual(once);
  a.update(0,true,false,true,.02475);
  expect(u.airLayer.value.x).toBe(0);
  rain();
  a.update(0,true,false,false,0,0,false);
  expect(u.airLayer.value.x).toBe(0);
  apply({...dry,atmosphere:{...dry.atmosphere,space:true}});
  a.update(0,true,false,false,.1);
  expect(u.airLayer.value.x).toBe(0);
  apply(dry);
  a.update(0,true,false,false);
  expect([fill.color,fill.groundColor,water.ambient,a.reading()]).toEqual(before);
});

it("shares one horizon and extinction before the single output conversion, through both hook orders and replacement materials",async()=>{
  for(const cloudsFirst of [true,false]){
    const {a,dome,model,rain}=yard();
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial());
    mesh.receiveShadow=true;
    model.add(mesh);
    if(cloudsFirst)await a.setCloudShadows(true);
    rain();
    compile(mesh,mesh.material);
    if(!cloudsFirst)await a.setCloudShadows(true);
    const branch=new T.Group();
    model.add(branch);
    const child=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
    branch.add(child);
    const standard=compile(child,child.material,T.ShaderLib.standard);
    const basic=compile(child,new T.MeshBasicMaterial(),T.ShaderLib.basic);
    const lit=compile(mesh,mesh.material);
    expect(lit.uniforms.cloudMask).toBeDefined();
    expect(dome.fragmentShader).toContain(horizonGLSL);
    for(const shader of [standard,basic,lit]){
      const f=shader.fragmentShader;
      expect(f).toContain(horizonGLSL);
      expect(f.split("gl_FragColor.rgb=forgeSurfaceAir")).toHaveLength(2);
      expect(f.indexOf("gl_FragColor.rgb=forgeSurfaceAir")).toBeLessThan(f.indexOf("#include <tonemapping_fragment>"));
      expect(f).toContain("if(airLayer.x<=0.){\n#include <fog_fragment>");
      expect(shader.vertexShader).toContain("forgePath(mvPosition.xyz");
      expect(shader.uniforms.airLayer).toBe(dome.uniforms.airLayer);
    }
  }
});

it("gives river reflections, spray and falls the dome and distance path without another sampler",()=>{
  const {model,rain,dome}=yard();
  rain();
  for(const name of ["forge-water","forge-spray","forge-ribbons"]){
    const o=model.getObjectByName(name) as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
    const s=compile(o,o.material,o.material);
    expect(s.uniforms.airBase).toBe(dome.uniforms.airBase);
    expect(s.fragmentShader).toContain("gl_FragColor.rgb=forgeSurfaceAir");
    if(name==="forge-water")expect(s.fragmentShader).toContain("sky=forgeSkyAir(sky,r)");
    expect(s.fragmentShader.split("sampler").length).toBe(o.material.fragmentShader.split("sampler").length);
  }
});

it("starts ordinary fog without any preview, follows the sun and lets the speed row isolate it",async()=>{
  const {a,dome,dry,apply}=yard();
  const fog=(minutes:number)=>{
    apply({...dry,atmosphere:{...dry.atmosphere,minutes},climate:{kind:"Fog",amount:75,channel:0,sound:0}});
    a.update(0,true,false,false,.08775);
  };
  fog(423);
  const u=dome.uniforms;
  expect(u.airSun.value.r).toBeGreaterThan(u.airSun.value.b);
  const morning=u.airAxes.value.clone();
  fog(1017);
  expect(u.airAxes.value.dot(morning)).toBeLessThan(0);
  const hold=a.holdSkyTest();
  await hold.ready;
  expect(hold.weather && !a.cloudShadows).toBe(true);
  hold.show(false);
  a.update(0,true,false,false,.08775);
  expect(u.airLayer.value.x).toBe(0);
  hold.release();
  a.update(0,true,false,false,.08775);
  expect(u.airLayer.value.x).toBe(1);
  fog(0);
  expect(u.airSun.value.r).toBe(0);
});

it("reaches the real worn and natural ground, grass, oak, roof and wall shaders, even with both shadows",async()=>{
  const model=new T.Group(), ground=groundMaterial(), b=new Blockout(new T.Scene(),model,ground);
  b.coatings.reflection=new LocalReflection();
  b.terrain=()=>0;
  b.apply({...studio(),atmosphere:{...noon},surface:"natural",plants:[{kind:"oak",x:2000,z:-2000},{kind:"grass",x:1000,z:-2000}],
    climate:{kind:"Fog",amount:75,channel:0,sound:0}});
  const land=new T.Mesh(new T.BufferGeometry(),ground);
  land.receiveShadow=true;
  model.add(land);
  b.refreshPlants(true);
  await b.atmosphere.setCloudShadows(true);
  b.atmosphere.update(0,true,false,false,.08775);
  const wall=model.children.find(o=>o instanceof T.InstancedMesh && o.receiveShadow && o.geometry.hasAttribute("planCenter")) as T.InstancedMesh;
  const plants=[...b.planting.batches.values()].filter(o=>o.count);
  expect(plants.length).toBeGreaterThanOrEqual(2);
  const shaders=[compile(land,ground),compile(wall,wall.material as T.Material),
    compile(b.roofs.cap,b.roofs.cap.material),...plants.map(o=>compile(o,o.material as T.Material))];
  b.apply({...b.state,surface:"gray"});
  b.atmosphere.update(0,true,false,false,.08775);
  const worn=b.terrainMaterial(true);
  b.atmosphere.cloudGround(worn);
  shaders.push(compile(land,worn));
  expect(shaders.at(-1)!.fragmentShader).not.toContain("cloudBody(vCloud)");
  for(const s of shaders){
    expect(s.fragmentShader).toContain(horizonGLSL);
    expect(s.vertexShader).toContain("forgePath(mvPosition.xyz");
    expect(s.uniforms.airLayer).toBe(shaders[0].uniforms.airLayer);
  }
});
