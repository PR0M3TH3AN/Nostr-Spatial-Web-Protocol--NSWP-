import * as THREE from "three";
import { expect, it } from "vitest";
import { itemLight, takesItemLight } from "../src/item-light.js";

const compiled = (m: THREE.Material) => {
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: "", fragmentShader: "void main() {\n#include <lights_fragment_end>\n}" };
  m.onBeforeCompile(shader as never, null as never);
  return shader;
};

it("leaves the program as three makes it until a world asks for the light, and then gives every item the same one", () => {
  const steel = new THREE.MeshStandardMaterial();
  const flat = new THREE.MeshBasicMaterial();
  const root = new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry(), steel), new THREE.Mesh(new THREE.BufferGeometry(), flat));
  const plain = steel.customProgramCacheKey();
  takesItemLight(root);
  takesItemLight(root);
  expect([compiled(steel).fragmentShader.includes("nswpAir"), steel.customProgramCacheKey()]).toEqual([false, plain]);
  const light = itemLight();
  light.on = 1;
  light.from[0] = 0.5;
  const got = compiled(steel);
  expect(got.fragmentShader.match(/uniform vec3 nswpAir\[6\]/g)).toHaveLength(1);
  expect(steel.customProgramCacheKey()).not.toBe(plain);
  expect((got.uniforms.nswpAir as { value: Float32Array }).value[0]).toBe(0.5);
  expect((got.uniforms.nswpAirOn as { value: number }).value).toBe(1);
  expect(compiled(flat).fragmentShader).not.toContain("nswpAir");
});
