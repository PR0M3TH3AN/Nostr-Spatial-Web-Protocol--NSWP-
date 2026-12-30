import * as T from "three";
import {expect,it,vi} from "vitest";
import {Water} from "../src/water.js";
import {Wind} from "../src/wind.js";

// Use a separate module graph. Three's shadow chunks are patched on import.
vi.hoisted(()=>vi.stubGlobal("__waterMirror",true));
it("keeps original rain and allocates no simulation or sampler without --water-ripples",()=>{
  const group=new T.Group(),water=new Water(group,new Wind());
  const m=(group.getObjectByName("forge-water") as T.Mesh).material as T.ShaderMaterial;
  expect(water.ripples).toBeUndefined();
  expect(m.uniforms.rippleMap).toBeUndefined();
  expect(m.fragmentShader).not.toContain("rippleMap");
  expect(m.fragmentShader).toContain("slope+=bankDrops");
});
