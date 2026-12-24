import { expect, it } from "vitest";
import { forgeLighting } from "../src/light-lod.js";
import { leafLighting, leafThrough } from "../src/leaf-light.js";
import { inWood } from "../src/wood-shade.js";

it("lets the sun through leaves once, after its shadow is known, and changes no other light", () => {
  expect(leafLighting.split(leafThrough)).toHaveLength(2);
  expect(leafLighting.replace(leafThrough, "")).toBe(inWood(forgeLighting));
  const at = leafLighting.indexOf(leafThrough), sun = leafLighting.indexOf("getDirectionalLightInfo(");
  expect(sun).toBeGreaterThan(0); expect(at).toBeGreaterThan(sun);
  // Between the sun's own light and the next kind of light, so after the shadow has dimmed it.
  expect(leafLighting.slice(sun, at)).toContain("directionalShadowMap"); expect(leafLighting.slice(sun, at)).not.toContain("#pragma unroll_loop_end");
});
