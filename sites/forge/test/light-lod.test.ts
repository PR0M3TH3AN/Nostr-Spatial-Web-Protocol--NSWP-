import { expect,it } from "vitest";
import { ShaderChunk } from "three";
import { forgeLighting } from "../src/light-lod.js";

it("limits only local light work without modifying shared or directional shaders",()=>{
  const original=ShaderChunk.lights_fragment_begin;
  expect(original).not.toContain("deltaLight");
  const point=forgeLighting.indexOf("getPointLightInfo(");
  const gate=forgeLighting.indexOf("dot(deltaLight,deltaLight)");
  expect(gate).toBeGreaterThan(0);
  expect(gate).toBeLessThan(point);
  expect(forgeLighting).toContain("pointLight.distance <= 0.");
  expect(forgeLighting).toContain("UNROLLED_LOOP_INDEX >= NUM_POINT_LIGHT_SHADOWS");
  const tail=(source:string)=>source.slice(source.indexOf("#pragma unroll_loop_end",source.indexOf("getPointLightInfo(")));
  expect(tail(forgeLighting)).toBe(tail(original));
});
