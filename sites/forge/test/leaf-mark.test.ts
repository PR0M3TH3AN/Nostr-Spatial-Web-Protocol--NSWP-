import { expect, it } from "vitest";
import { leafLighting } from "../src/leaf-light.js";
import { leafMarked } from "../src/leaf-mark.js";
import { redLeaves } from "../src/tree-batches.js";

it("tells an autumn leaf from wood by the mesh, everywhere the light asks", () => {
  const marked = leafMarked(leafLighting, "float(blade)");
  expect(marked).toContain("float(blade)");
  expect(marked).not.toContain("diffuseColor.g - diffuseColor.r");
  // A light that asks in other words would leave red leaves as wood again, without a sign of it.
  expect(() => leafMarked("float leaf = 1.;", "1.")).toThrow();
});
it("knows a red crown from a green one, and doesn't look at the bark", () => {
  const atlas = (leaf: number[], bark: number[]) => Uint8Array.from([...bark, 255, ...bark, 255, ...leaf, 255, 0, 255, 0, 0]);
  expect(redLeaves(atlas([180, 60, 20], [90, 90, 90]))).toBe(true);
  expect(redLeaves(atlas([90, 140, 40], [140, 80, 50]))).toBe(false);
});
