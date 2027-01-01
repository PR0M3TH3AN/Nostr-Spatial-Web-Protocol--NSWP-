import { expect, it, vi } from "vitest";
import * as T from "three";
import { original, type Paint } from "../src/catalog.js";
import { configureEyes, questPace, reducedTerrain, speedTerrain } from "../src/quest-budget.js";
import { terrainDetail } from "../src/detail.js";
import { terrainTrialsFor } from "../src/terrain-trials.js";
import { weathered } from "../src/weathering.js";

vi.mock("../src/render-defaults.js",async load=>{
  const {renderDefaults}=await load<typeof import("../src/render-defaults.js")>();
  return {renderDefaults:{...renderDefaults,questPace:"native"}};
});
vi.mock("../src/terrain-trials.js",async load=>{
  const actual=await load<typeof import("../src/terrain-trials.js")>();
  return {...actual,terrainTrials:actual.terrainTrialsFor(true,"?landCuts=far&landRules=lean")};
});

it("keeps the two switches independent and ignores URL overrides outside the test page",()=>{
  const off={farCuts:false,leanRules:false},both={farCuts:true,leanRules:true};
  const query="?landCuts=far&landRules=lean";
  expect(terrainTrialsFor(false,query)).toEqual(off);
  expect(terrainTrialsFor(false,"",both)).toEqual(both);
  expect(terrainTrialsFor(true,"?landCuts=far")).toEqual({...off,farCuts:true});
  expect(terrainTrialsFor(true,"?landRules=lean")).toEqual({...off,leanRules:true});
  expect(terrainTrialsFor(true,query)).toEqual(both);
  expect(terrainTrialsFor(true,query+"&landCuts=far&landRules=off")).toEqual(off);
});

it("builds distant cuts without shrinking eyes, and only uses them for eligible distant XR play",()=>{
  const xr={isPresenting:false,setFramebufferScaleFactor:vi.fn()};
  configureEyes(xr);
  expect(questPace).toBe("native");
  expect(xr.setFramebufferScaleFactor).not.toHaveBeenCalled();
  expect(reducedTerrain && speedTerrain).toBe(true);
  const g=new T.BufferGeometry().setIndex(Array.from({length:24},(_,i)=>i));
  g.boundingBox=new T.Box3(new T.Vector3(),new T.Vector3(32,6,32));
  g.userData={fullCount:15,reducedTerrain:true,speedTerrain:true,horizon:21,errors:[.06,.18]};
  g.setDrawRange(0,15);
  const at=(distance:number,xrPlay=true)=>{
    terrainDetail(g,new T.Vector3(-distance,0,0),0,xrPlay);
    return g.drawRange.start;
  };
  expect([at(12),at(20),at(35),at(40),at(80,false)]).toEqual([0,15,15,21,0]);
  expect(at(80)).toBe(21);
  g.userData.speedTerrain=false;
  expect(at(80)).toBe(0);
  g.userData.exactPaint=true;
  expect(at(80)).toBe(0);
});

function material(){
  const m=weathered(new T.MeshLambertMaterial());
  const source=()=>{
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
    return shader.fragmentShader;
  };
  const world=()=>source().split("const int layers=")[1]?.split("if(landW>=.004)")[0];
  return {m,source,world};
}

it("omits only absent world rules, retaining exact regional and paint math at full resolution",()=>{
  const {m,source,world}=material();
  const simple:Paint={...original,layers:[{material:"humus"},{material:"granite",slope:[25,90]}]};
  m.paint(simple);
  const key=m.customProgramCacheKey(),v=m.version;
  expect(world()).toContain("forgeDegrees(");
  expect(world()).not.toMatch(/b\.x|coverage-patches|a\.w-patches|smoothstep\(b\.w/);
  expect(source()).not.toContain("forgeDistant");
  expect(source()).toContain("int area=landSet;");
  expect(source()).toContain("if(b.w>0.)w=max");
  expect(source()).toContain("painted.a*sand");
  m.land({...simple,layers:[{material:"humus"},{material:"granite",slope:[41,90],breakup:74}]});
  expect(m.version).toBe(v);
  expect(m.customProgramCacheKey()).toBe(key);
  m.land({...simple,layers:[{material:"humus"},{material:"snow",height:[11000,384000],coverage:53,worn:63}]});
  expect(m.version).toBeGreaterThan(v);
  expect(m.customProgramCacheKey()).not.toBe(key);
  expect(world()).not.toContain("forgeDegrees(");
  expect(world()).toContain("b.x");
  expect(world()).toContain("a.w-patches");
  expect(world()).toContain("smoothstep(b.w");
  m.land(simple);
  expect(m.customProgramCacheKey()).toBe(key);
  m.landFast(false);
  expect(source()).toContain("for(int pass=0;pass<2;pass++)");
  m.dispose();
});

it("falls back to a shared generic program after repeated structural edits",()=>{
  const {m,world}=material();
  const keys=new Set<string>();
  for(let flags=0;flags<16;flags++){
    const p:Paint={...original,layers:[{material:"humus"},{material:"slate",
      ...(flags&1?{slope:[20,90] as [number,number]}:{}),
      ...(flags&2?{height:[1000,384000] as [number,number]}:{}),
      ...(flags&4?{coverage:50}:{}),...(flags&8?{worn:40}:{})}]};
    m.paint(p);
    keys.add(m.customProgramCacheKey());
  }
  expect(keys.size).toBe(5);
  expect(world()).toContain("if(b.w>0.)");
  m.dispose();
});

it("defers sand noise to painted pixels only when every active area lacks rippled layers",()=>{
  const {m,source}=material();
  const dry:Paint={...original,layers:[{material:"meadow"},{material:"snow",slope:[0,30]}]};
  m.paint(dry);
  const key=m.customProgramCacheKey(),s=source();
  const derivative=s.indexOf("paintWidth=fwidth(ripplePhase)"),branch=s.indexOf("if(paintTotal>0.)");
  expect(derivative).toBeGreaterThan(0);
  expect(derivative).toBeLessThan(branch);
  expect(s.indexOf("float crest=abs(fract(paintPhase)")).toBeGreaterThan(branch);
  expect(s).toContain("sand*=ripples;");
  m.land({...dry,regions:[{name:"Dunes",layers:[{material:"ripples"}]}]});
  expect(m.customProgramCacheKey()).not.toBe(key);
  expect(source()).not.toContain("paintWidth=");
  expect(source()).toContain("float crest=abs(fract(ripplePhase)");
  m.land(dry);
  expect(m.customProgramCacheKey()).toBe(key);
  m.dispose();
});
