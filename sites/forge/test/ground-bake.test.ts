import { expect, it, vi } from "vitest";
import * as T from "three";
import { BAKE_LAYER, FINE_SLOTS, GroundBaker } from "../src/ground-bake.js";
import { groundMaterial } from "../src/weathering.js";
import { TerrainMesh } from "../src/visibility.js";

function renderer() {
  const calls: { target: unknown; layer?: number; out: boolean; xr: boolean; shadows: boolean; camera: T.Camera }[] = [];
  let target: unknown = "screen";
  const r = {
    xr: { enabled: true },
    shadowMap: { enabled: true },
    getRenderTarget: () => target,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor: (c: T.Color) => c.set(0x123456),
    getClearAlpha: () => 1,
    setRenderTarget(t: unknown, layer?: number) { target = t; this.layer = layer; },
    layer: undefined as number | undefined,
    setClearColor() {},
    clear() {},
    render(_root: T.Object3D, camera: T.Camera) {
      const attachment = (target as T.WebGLArrayRenderTarget).texture;
      if (uniforms.coarse.value === attachment || uniforms.fine.value === attachment) throw Error('feedback loop');
      calls.push({ target, layer: this.layer, out: uniforms.out.value, xr: r.xr.enabled, shadows: r.shadowMap.enabled, camera });
    },
  };
  const uniforms = groundMaterial().bake;
  return { r: r as unknown as T.WebGLRenderer & typeof r, calls, uniforms, target: () => target };
}

it("draws terrain alone, from above, with the shader writing the ground's colour, and restores the renderer", () => {
  const { r, calls, uniforms, target } = renderer();
  const b = new GroundBaker(32000, uniforms);
  b.enabled = true;
  const root = new T.Group();
  root.scale.setScalar(0.01); // a tabletop
  expect(b.step(r, root, 10, 10)).toBe(true);
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({ out: true, xr: false, shadows: false, layer: 3 }); // page 1,1 of a 2 × 2 map
  expect(calls[0].camera.layers.isEnabled(BAKE_LAYER)).toBe(true);
  expect(calls[0].camera.layers.isEnabled(0)).toBe(false);
  // The camera sits over the page centre in the group's own metres.
  const eye = root.worldToLocal(calls[0].camera.getWorldPosition(new T.Vector3()));
  expect(eye.x).toBeCloseTo(16);
  expect(eye.z).toBeCloseTo(16);
  expect(uniforms.out.value).toBe(false);
  expect(r.xr.enabled).toBe(true);
  expect(r.shadowMap.enabled).toBe(true);
  expect(target()).toBe("screen");
  const index = uniforms.index.value!.image.data as Uint8Array;
  expect(index[4 * 3 + 1]).toBe(4); // coarse layer 3, stored plus one
  expect(uniforms.on.value).toBe(true);
  expect(new TerrainMesh().layers.isEnabled(BAKE_LAYER)).toBe(true);
});

it("bakes every page coarse, then the nearest fine, and re-bakes only what an edit touched", () => {
  const { r, calls, uniforms } = renderer();
  const b = new GroundBaker(320000, uniforms);
  const root = new T.Group();
  for (let i = 0; i < 400; i++) b.step(r, root, 0, 0);
  expect(b.baked).toBe(400);
  expect(calls.every((c) => (c.target as T.WebGLArrayRenderTarget).width === 128)).toBe(true);
  // The four pages around the viewer (at a corner of four) get fine slots.
  while (b.step(r, root, 0, 0));
  const fine = calls.filter((c) => (c.target as T.WebGLArrayRenderTarget).width === 512);
  expect(fine.length).toBeGreaterThan(0);
  expect(fine.length).toBeLessThanOrEqual(FINE_SLOTS);
  const index = uniforms.index.value!.image.data as Uint8Array;
  const q = 4 * (10 + 10 * 20);
  expect(index[q + 2]).toBeGreaterThan(0);
  b.stale(new Set(["10,10"]));
  expect([index[q], index[q + 1], index[q + 2]]).toEqual([0, 0, 0]);
  const before = calls.length;
  while (b.step(r, root, 0, 0));
  expect(calls.length - before).toBe(2); // coarse, then fine, for that page alone
  // Walking away gives the new nearest pages fine slots, taking back slots from pages that no longer want them.
  for (const [x, z] of [[200, 200], [-200, 150], [100, -250]]) {
    while (b.step(r, root, x, z));
    const page = 4 * (Math.floor((x + 320) / 32) + 20 * Math.floor((z + 320) / 32));
    expect(index[page + 2]).toBeGreaterThan(0);
  }
  expect(index[q + 2]).toBe(0);
  b.dispose();
  expect(uniforms.on.value).toBe(false);
});

it("gives only the baker build its three ground samplers", () => {
  const plain={uniforms:{},vertexShader:"",fragmentShader:"#include <alphamap_fragment>"};
  groundMaterial().onBeforeCompile(plain as never,{} as never);
  expect(plain.fragmentShader).not.toContain("forgeBake");
  vi.stubGlobal("__groundBake",true);
  const mat = groundMaterial();
  vi.unstubAllGlobals();
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "", fragmentShader: "#include <alphamap_fragment>\n#include <dithering_fragment>" };
  mat.onBeforeCompile(shader as never, {} as never);
  expect(shader.uniforms.forgeBakeOn.value).toBe(false);
  expect(shader.uniforms.forgeBakeOut.value).toBe(false);
  expect(shader.fragmentShader).toContain("if(forgeBakeOut)gl_FragColor=vec4(forgeAlbedo,1.);");
  expect(shader.fragmentShader).toContain("vUp>forgeBakeSlope");
});

it.each([160000, 320000])("restores only evicted fine pages on return (half width %i mm)", (half) => {
  const { r, calls, uniforms } = renderer();
  const b = new GroundBaker(half, uniforms);
  const root = new T.Group();
  const settle = (x: number, z: number) => {
    for (let n = 0; b.step(r, root, x, z); ++n) expect(n).toBeLessThan(b.n ** 2 + FINE_SLOTS);
  };
  const data = uniforms.index.value!.image.data as Uint8Array;
  const mid = b.n / 2;
  const near = [mid - 1, mid].flatMap(i => [mid - 1, mid].map(j => 4 * (i + b.n * j)));
  const fine = () => near.filter(q => data[q + 2] > 0).length;
  settle(0, 0);
  expect(fine()).toBe(4);
  const d = half / 2500;
  for (const x of [d,-d]) for (const z of [d,-d]) settle(x,z);
  const missing = near.length - fine();
  expect(missing).toBeGreaterThan(0);
  const start = calls.length;
  settle(0, 0);
  expect(fine()).toBe(4);
  expect(calls.length - start).toBe(missing);
  expect(calls.slice(start).every(c => (c.target as T.WebGLArrayRenderTarget).width === 512)).toBe(true);
  b.dispose();
});

it("restores the bound samplers after a failed page draw and does not mark it ready",()=>{
  const {r,uniforms,target}=renderer();
  const b=new GroundBaker(32000,uniforms);
  const coarse=uniforms.coarse.value, fine=uniforms.fine.value;
  const fail=Object.assign(r,{render(){throw Error("draw failed");}});
  expect(()=>b.step(fail,new T.Group(),0,0)).toThrow("draw failed");
  expect(uniforms.coarse.value).toBe(coarse);
  expect(uniforms.fine.value).toBe(fine);
  expect(target()).toBe("screen");
  expect(b.baked).toBe(0);
  b.dispose();
});
