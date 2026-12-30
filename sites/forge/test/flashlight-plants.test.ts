import { expect, it } from "vitest";
import * as T from "three";
import "../src/flashlight-shader.js";
import { plantDepth } from "../src/flashlight-casters.js";
import { leafFragment, leafVertex } from "../src/leaf-size.js";
import { Wind } from "../src/wind.js";

function program(material: T.Material) {
  const depth = plantDepth(material, new Wind()), shader = { uniforms: {}, vertexShader: T.ShaderLib.depth.vertexShader, fragmentShader: T.ShaderLib.depth.fragmentShader };
  depth.onBeforeCompile(shader as never, undefined as never);
  return { ...shader, key: depth.customProgramCacheKey() };
}
// A leaf piece carries many twigs, packed into its texture coordinates (leaf-size.ts). Read as they stand, its shadow was a torn slab.
it("a new tree's shadow in the flashlight has the same twigs as the tree, and the spruce's program is as it was", () => {
  const design = new T.MeshLambertMaterial(), spruce = new T.MeshLambertMaterial();
  design.userData.twigs = true;
  const a = program(design), b = program(spruce);
  expect(a.vertexShader).toContain("#include <uv_vertex>" + leafVertex);
  expect(a.fragmentShader).toContain(leafFragment);
  expect(a.fragmentShader).not.toContain("#include <map_fragment>");
  // The picture is asked first, and what it leaves out throws nothing.
  expect(a.fragmentShader.indexOf(leafFragment)).toBeLessThan(a.fragmentShader.indexOf("#include <alphatest_fragment>"));
  expect(b.fragmentShader).toBe(T.ShaderLib.depth.fragmentShader);
  expect(a.key).not.toBe(b.key);
});
