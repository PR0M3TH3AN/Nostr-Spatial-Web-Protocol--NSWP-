import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it("changes X10 parallax on the live wall and damage programs without changing their keys or other controls", async () => {
  vi.stubGlobal("__x10Try", true);
  vi.stubGlobal("__roomFittings", true);
  const { CoatingShader } = await import("../src/coating-shader.js");
  const { RoomDamage } = await import("../src/damage.js");
  const coat = new CoatingShader(), fine = coat.fine!, close = fine.close;
  const damage = new RoomDamage([{ kind: "chip", at: [0, 1, 0], normal: [0, 0, 1], size: [.2, .2], seed: 5 }], coat);
  const compile = (far: boolean) => {
    const mesh = damage.group.getObjectByName(far ? "forge-damage-far" : "forge-damage") as T.Mesh<T.BufferGeometry, T.Material>;
    const shader = { uniforms: {} as Record<string, T.IUniform>, defines: mesh.material.defines, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader };
    mesh.material.onBeforeCompile(shader as never, {} as never);
    return { shader, material: mesh.material, key: mesh.material.customProgramCacheKey(), version: mesh.material.version };
  };
  try {
    const both = [compile(false), compile(true)];
    const wall = { uniforms: {} as Record<string, T.IUniform>, fragmentShader: T.ShaderLib.lambert.fragmentShader };
    fine.lighting(wall as never, true);
    const parts = close.uniforms.closeParts;
    expect(wall.uniforms.closeParts).toBe(parts);
    expect(parts.value).toEqual([1, 1, 1, 1]);
    expect(fine.pars).toContain("uniform vec4 closeParts;");
    expect(fine.coordinates).toContain(".024*deep*closeParts.w");
    expect(fine.coordinates).toContain(".0238*deep*closeParts.w");
    expect(fine.coordinates).toContain("closePit(plane,s*closeParts.w,");
    expect(fine.coordinates).toContain("pit.z*seen*closeParts.w");
    expect(coat.closeLayers).toContain(".0016*closeMortar.x*closeParts.y*fineWeight*coatWeight*closeParts.w");
    expect(fine.sample).toContain("if(near>0.)");
    expect(fine.sample).toContain("fineEdge*gain*(closeParts.w-1.)");
    const source = fine.pars + fine.coordinates + fine.sample;
    close.enhanced = true;
    close.open(true);
    close.set("micro", .5);
    expect(close.enhanced).toBe(true);
    expect(parts.value).toEqual([.5, 1, 1, 1.4]);
    // Existing wall trials replace the three controls and put the old value back.
    const saved = parts.value;
    parts.value = [0, 0, 0];
    expect(parts.value).toEqual([0, 0, 0, 1.4]);
    parts.value = saved;
    for (const {shader, material, key, version} of both) {
      expect(shader.uniforms.closeParts).toBe(parts);
      expect(shader.fragmentShader).toContain("float deep=.009*closeParts.w;");
      expect(shader.fragmentShader).toContain("if(edge<=-.005)");
      expect(shader.fragmentShader).toContain("(closeParts.w-1.)*dmgJoints*vDmgAmount");
      expect(material.customProgramCacheKey()).toBe(key);
      expect(material.version).toBe(version);
    }
    for (const [strength, scale] of [[2,1.25],[3,1.5],[1.4,1],[1,1]] as const) {
      close.parallax = strength;
      expect(close.reachScale).toBe(scale);
      expect(parts.value).toEqual([.5, 1, 1, strength]);
      expect(fine.pars + fine.coordinates + fine.sample).toBe(source);
      for (const {shader,material,key,version} of both) {
        expect(shader.fragmentShader).toContain("if(dmgJoints>0. && closeParts.w>=2.)diffuseColor.rgb*=closeJointLight(");
        expect(shader.uniforms.closeParts!.value[3]).toBe(strength);
        expect(material.customProgramCacheKey()).toBe(key);
        expect(material.version).toBe(version);
      }
    }
    expect(fine.sample).toContain("brick && closeParts.w>=2.");
    expect(fine.pars).toContain("closeCheap && closeParts.w<2.");
    expect(fine.pars).toContain("1.-inversesqrt(1.+ratio*ratio)");
    close.enhanced = false;
    expect(parts.value).toEqual([.5, 1, 1, 1]);
    expect(close.uniforms.closeCheap.value).toBe(true);
  } finally { damage.dispose(); }
});

it("keeps the three original controls and shader inputs in other builds", async () => {
  vi.stubGlobal("__x10Try", false);
  const { CloseUp } = await import("../src/surface-close.js");
  const close = new CloseUp();
  close.enhanced = true;
  close.parallax = 3;
  expect(close.enhanced).toBe(false);
  expect(close.reachScale).toBe(1);
  expect(CloseUp.pars + CloseUp.sample).not.toContain("closeJointLight");
  expect(close.uniforms.closeParts.value).toEqual([1, 1, 1]);
  expect(CloseUp.pars).toContain("uniform vec3 closeParts;");
  expect(CloseUp.pars + CloseUp.sample + CloseUp.relief).not.toContain("closeParts.w");
});
