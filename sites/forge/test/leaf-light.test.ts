import { expect, it } from "vitest";
import { ShaderChunk } from "three";
import { forgeLighting } from "../src/light-lod.js";
import { bladeLighting, leafLighting, leafSky, leafThrough } from "../src/leaf-light.js";
import { inWood } from "../src/wood-shade.js";

it("lets the sun through leaves once, after its shadow is known, and changes no other light", () => {
  expect(leafLighting.split(leafThrough)).toHaveLength(2);
  expect(bladeLighting.replace(leafThrough, "")).toBe(inWood(forgeLighting));
  const at = leafLighting.indexOf(leafThrough), sun = leafLighting.indexOf("getDirectionalLightInfo(");
  expect(sun).toBeGreaterThan(0); expect(at).toBeGreaterThan(sun);
  // Between the sun's own light and the next kind of light, so after the shadow has dimmed it.
  expect(leafLighting.slice(sun, at)).toContain("directionalShadowMap"); expect(leafLighting.slice(sun, at)).not.toContain("#pragma unroll_loop_end");
});

it("turns leaves halfway up to the sky, and neither wood nor grass", () => {
  const own = "irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );";
  expect(leafLighting.replace(leafSky, own)).toBe(bladeLighting);
  expect(leafLighting).not.toContain(own); expect(bladeLighting).not.toContain(leafSky);
  // Three's own arithmetic is what the wood's share repeats.
  expect(ShaderChunk.lights_pars_begin).toContain("0.5 * dotNL + 0.5"); expect(ShaderChunk.lights_pars_begin).toContain("mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight )");
  // The shader's own line, worked out here: a leaf is turned by half of its angle to the sky.
  const line = /facing = (mix\(.*\));/.exec(leafSky)![1].replace(/smoothstep\(.*\.001\)\)/, "leaf").replace("sqrt", "Math.sqrt");
  const facing = new Function("facing", "leaf", "mix", "clamp", `return ${line}`) as (...a: unknown[]) => number;
  const turned = (angle: number, leaf: number) => Math.acos(facing(Math.cos(angle), leaf, (a: number, b: number, t: number) => a + (b - a) * t, (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))));
  for (const angle of [0, 0.4, 1.2, 2, 3, Math.PI]) {
    expect(turned(angle, 1)).toBeCloseTo(angle / 2, 5);
    expect(turned(angle, 0)).toBeCloseTo(angle, 5);
  }
});
