import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";
import {finish} from "../src/glazing.js";
import {glazing,lighting} from "../src/fx-data.js";
import {LocalReflection} from "../src/local-reflection.js";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";
import {setWaterGlass,waterGlassOn} from "../src/water-glass-options.js";

vi.hoisted(()=>{vi.stubGlobal("__bedLight",true);vi.stubGlobal("__waterMirror",true);});
afterEach(()=>{
  for(const k of ["wet","fracture","thick","caustics"] as const)setWaterGlass(k,false);
});

it("uses a single optional film program for new and existing panes, never the metal or another pass",()=>{
  const probe=new LocalReflection(),sky=new T.Color(),clock={value:2};
  const pane=finish(probe,sky,glazing,lighting,false,clock), metal=finish(probe,sky,glazing,lighting,true);
  expect(pane.defines.FG_PANE_DETAIL).toBeUndefined();
  expect(pane.fragmentShader).toContain("if(reflectance>0.)");
  expect(pane.fragmentShader.indexOf("if(reflectance>0.)")).toBeLessThan(pane.fragmentShader.indexOf("vec3 env=localReflection"));
  setWaterGlass("wet",true);
  expect(pane.defines.FG_PANE_DETAIL).toBe(1);
  const version=pane.version;
  setWaterGlass("thick",true);
  setWaterGlass("fracture",true);
  const frost=finish(probe,sky,{...glazing,style:"Frosted"},lighting,false,clock);
  expect(pane.version).toBe(version);
  expect(pane.uniforms.paneFilm.value.toArray()).toEqual([1,1,1]);
  expect(pane.uniforms.paneTime).toBe(clock);
  expect(frost.uniforms.paneFilm).toBe(pane.uniforms.paneFilm);
  expect(frost.defines.FG_PANE_DETAIL).toBe(1);
  expect(metal.defines.FG_PANE_DETAIL).toBeUndefined();
  expect(pane.forceSinglePass&&frost.forceSinglePass).toBe(true);
  pane.dispose();
  for(const k of ["wet","fracture","thick"] as const)setWaterGlass(k,false);
  expect(frost.defines.FG_PANE_DETAIL).toBeUndefined();
  expect(pane.version).toBe(version);
  metal.dispose();frost.dispose();
});

it("bends shallow caustics in place, keeping the same program, textures and scene",()=>{
  const group=new T.Group();
  const water=new Water(group,new Wind());
  water.mirrors(true);
  const mat=(group.getObjectByName("forge-water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material;
  const {version,fragmentShader:shader}=mat,children=group.children.slice();
  expect(mat.uniforms.causticLens.value).toBe(false);
  setWaterGlass("caustics",true);
  expect(waterGlassOn("caustics")).toBe(true);
  expect(mat.uniforms.causticLens.value).toBe(true);
  expect(mat.version).toBe(version);
  expect(group.children).toEqual(children);
  expect(shader).toContain("refract(-view,facet");
  expect(shader.indexOf("white<.87")).toBeGreaterThan(shader.indexOf("fwidth(riverPhase)"));
  expect(shader.indexOf("white<.87")).toBeLessThan(shader.indexOf("vec2 grainSlope="));
  expect(shader).toContain("if(span==0.)return");
});

it("switches the facing reflection on already drawn glass without allocating a shader or a second cubemap",()=>{
  const probe=new LocalReflection(),pane=finish(probe,new T.Color(),glazing,lighting);
  const {roomCube,paneReflection}=pane.uniforms,version=pane.version;
  expect(roomCube).toBe(probe.uniforms.roomCube);
  expect(paneReflection.value).toBe(true);
  setWaterGlass("reflection",false,false);
  expect(paneReflection.value).toBe(false);
  setWaterGlass("reflection",true,false);
  expect(paneReflection.value).toBe(true);
  expect(pane.version).toBe(version);
  expect(pane.forceSinglePass).toBe(true);
  pane.dispose();
});
