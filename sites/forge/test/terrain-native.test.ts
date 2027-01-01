import * as T from "three";
import {expect,it,vi} from "vitest";
import {original} from "../src/catalog.js";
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
