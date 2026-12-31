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
