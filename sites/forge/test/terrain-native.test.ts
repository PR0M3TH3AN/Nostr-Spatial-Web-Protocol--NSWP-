import * as T from "three";
import {expect,it,vi} from "vitest";
import {original} from "../src/catalog.js";
import {groundLayers} from "../src/terrain-layers.js";
import {weathered} from "../src/weathering.js";
vi.mock("../src/quest-budget.js",async original=>({
  ...await original<typeof import("../src/quest-budget.js")>(),questBudget:true,questPace:"native",reducedTerrain:false,
}));

it("keeps exact slope math and skips empty map space at native size",()=>{
  const m=weathered(new T.MeshLambertMaterial());
  m.paint({...original,layers:[{material:"humus"},{material:"talus",slope:[32,90]},{material:"snow",slope:[0,52]}]});
  const shader={...T.ShaderLib.lambert,uniforms:{} as Record<string,T.IUniform>};
  m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
  expect(shader.fragmentShader).toContain("forgeInside(p.xz,forgeRegionBox)");
  expect(shader.fragmentShader).not.toContain("forgeDistant");
  expect(shader.uniforms.forgeDistant).toBeUndefined();
  m.dispose();
});

it("groups only independent world rules and restores scalar masks after structural edits",async()=>{
  const {highland}=await import("../src/geology.js");
  const m=weathered(new T.MeshLambertMaterial());
  const source=()=>{
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
    return shader.fragmentShader;
  };
  const layers=groundLayers([
    {material:"humus"},{material:"talus",coverage:62,slope:[0,37]},
    {material:"slate",slope:[20,90]},{material:"granite",slope:[40,90]},
    {material:"snow",height:[15000,384000],slope:[0,51]},
  ]);
  const palette={...original,geology:highland,layers};
  m.paint(palette);
  // A native two-eye comparison exposed one last-bit color change on the road.
  const originalSource=source();
  expect(m.customProgramCacheKey()).not.toContain("-vector");
  m.landMasks(true);
  const packed=source(), key=m.customProgramCacheKey(), version=m.version;
  expect(packed).toContain("vec4 ragged=edgeNoise*vec4(forgeLand[3].w,forgeLand[9].w,forgeLand[15].w,forgeLand[21].w);");
  expect(packed).toContain("k.x*=h*(h*(3.-2.*h));");
  expect(packed).toContain("k*=clamp((coverage-patches)*5.+coverage,0.,1.);");
  expect(packed.match(/if\(left>=\.004&&w>\.002\)/g)).toHaveLength(5);
  expect(packed).not.toContain("forgeDistant");
  m.land({...palette,layers:layers.map(l=>({...l,breakup:85,coverage:42}))});
  expect(m.version).toBe(version);
  m.landMasks();
  const baseline=source();
  expect(baseline).toBe(originalSource);
  expect(m.customProgramCacheKey()).not.toBe(key);
  expect(packed.slice(packed.indexOf("int area=landSet;"))).toBe(baseline.slice(baseline.indexOf("int area=landSet;")));
  m.landMasks(true);
  for(const edit of [{worn:12},{height:[15000,384000] as [number,number]}]){
    m.land({...palette,layers:layers.map((l,i)=>i===1?{...l,...edit}:l)});
    expect(source()).toBe(baseline);
    m.land(palette);
    expect(m.customProgramCacheKey()).toBe(key);
    expect(source()).toBe(packed);
  }
  m.land({...palette,layers:layers.slice(0,4)});
  expect(source()).toContain("vec3 ragged=edgeNoise*");
  m.land({...palette,layers:layers.slice(0,2)});
  expect(source()).not.toContain("w*=masks[");
  m.dispose();
});

it("drops unused texture paths and restores both independently on the live material",async()=>{
  const {highland}=await import("../src/geology.js");
  const m=weathered(new T.MeshLambertMaterial());
  const paint={...original,geology:highland,layers:[{material:"humus"},{material:"slate"}]};
  const shader=()=>{
    const s={...T.ShaderLib.lambert,uniforms:{}};
    m.onBeforeCompile(s as never,{getContext:()=>({})} as never);
    return s.fragmentShader;
  };
  m.paint({...paint,finishes:{gray:{bump:55}}});
  const key=m.customProgramCacheKey(),v=m.version;
  expect(shader().includes("const bool coatOn=false;")).toBe(true);
  expect(shader()).toMatch(/#if 0\s+if\(forgeBakeOn/);
  m.bake.on.value=true;
  expect(m.version).toBe(v+1);
  const baking=m.customProgramCacheKey();
  expect(baking).not.toBe(key);
  expect(shader()).toMatch(/#if 1\s+if\(forgeBakeOn/);
  expect(shader()).toContain("const bool coatOn=false;");
  m.bake.on.value=true;
  m.bake.out.value=true;m.bake.out.value=false;
  expect(m.version).toBe(v+1);
  m.paint({...paint,finishes:{grass:{shine:40}}});
  expect(m.customProgramCacheKey()).not.toBe(baking);
  expect(shader()).toContain("uniform bool coatOn;");
  m.bake.on.value=false;
  expect(shader()).toMatch(/#if 0\s+if\(forgeBakeOn/);
  expect(shader()).toContain("uniform bool coatOn;");
  m.paint(paint);
  expect(m.customProgramCacheKey()).toBe(key);
  m.paint({...paint,geology:undefined});
  expect(shader()).toContain("uniform bool coatOn;");
  m.dispose();
});
