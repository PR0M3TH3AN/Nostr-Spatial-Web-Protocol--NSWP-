import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as T from "three";

// The build's switch is read as the files are loaded, so each side loads its own.
async function load(on: boolean) {
  vi.resetModules();
  vi.stubGlobal("__roomFittings", true);
  vi.stubGlobal("__fineThings", on);
  const [mesh, finishes, things, detail, models, bake] = await Promise.all([import("../src/studio-mesh.js"), import("../src/studio-finishes.js"),
    import("../src/surface-things.js"), import("../src/surface-detail.js"), import("../src/furniture-models.js"), import("../src/material-bake.js")]);
  return { ...mesh, ...finishes, ...things, ...detail, ...models, ...bake };
}
beforeEach(() => { vi.stubGlobal("document", { baseURI: "https://example.invalid/" }); });
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

const byFinish = (parts: { meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] }, name: string) => parts.meshes.filter((m) => m.material.name === name);
const pixels = (t: T.Texture | null) => (t as T.DataTexture).image.data as Uint8Array;
function program(m: T.Material) {
  const shader = { ...T.ShaderLib.standard, uniforms: {}, defines: m.defines } as unknown as T.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return { key: m.customProgramCacheKey(), v: shader.vertexShader, f: shader.fragmentShader, u: shader.uniforms };
}

it("leaves a build without the switch as it was: same tile, same coordinates, same programs", async () => {
  const off = await load(false), parts = new off.Parts(true);
  parts.draw(off.locker());
  const door = byFinish(parts, "Painted steel")[1]!;
  expect(pixels(door.material.map).filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  expect(pixels(door.material.roughnessMap).filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  expect(parts.meshes.every((m) => !m.geometry.attributes.fineUV)).toBe(true);
  const fine = new off.FineWalls();
  for (const name of ["Painted steel", "Rust", "Iron", "Old brass"]) expect(fine.studio(new T.MeshStandardMaterial({ name }))).toBeUndefined();
});

it("keeps the paint's tile, and says beside it where the recipe has its edges", async () => {
  const off = await load(false), a = new off.Parts();
  a.draw(off.locker());
  const was = byFinish(a, "Painted steel")[0]!.material, before = [was.map, was.roughnessMap].map((t) => pixels(t).slice());
  const on = await load(true), b = new on.Parts(true);
  b.draw(on.locker());
  const now = byFinish(b, "Painted steel")[0]!.material, layer = on.buildingLayer("Painted steel")!, after = [now.map, now.roughnessMap].map((t) => pixels(t));
  const n = Math.sqrt(after[0]!.length / 4), masks = layer.layers!.filter((l) => l.mask).map((l) => l.mask!);
  expect(masks).toHaveLength(2);
  after.forEach((data, which) => {
    const read = on.sampler(masks[which]![0]);
    let inside = 0, sharp = 0, soft = 0;
    for (let i = 0; i < n * n; i++) {
      for (let c = 0; c < 3; c++) if (data[4 * i + c] !== before[which]![4 * i + c]) throw Error("The tile's own picture has changed.");
      const x = (i % n + .5) / n, y = (Math.floor(i / n) + .5) / n, weight = on.maskWeight(masks[which]!, read(x, y)), says = data[4 * i + 3]!;
      // Half of the layer is there: that is the edge, on both sides of 128 and nowhere else.
      if (Math.abs(weight - .5) > .02) expect(says > 127.5).toBe(weight > .5);
      inside += +(says > 127.5); sharp += +(weight > .5); soft += weight;
    }
    expect(inside).toBeGreaterThan(n * n * .02);
    // A sharp edge there covers as much as the soft one, or the locker would change its colour as one comes nearer.
    expect(Math.abs(sharp - soft) / (n * n)).toBeLessThan(.02);
  });
});

it("lays the grain on every metal part in metres, bevels marked, also on its simpler shapes", async () => {
  const on = await load(true);
  for (const model of [on.locker(), on.desk(), on.stove()]) {
    const parts = new on.Parts(true);
    parts.draw(model);
    for (const detail of [2, 1, 0] as const) for (const mesh of parts.compact(detail).children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) {
      const g = mesh.geometry, uv = g.attributes.fineUV;
      expect(!!uv, mesh.material.name).toBe(on.isFineThing(mesh.material.name));
      if (!uv) continue;
      const p = g.attributes.position!, ix = g.index!, at = (a: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) => new T.Vector3().fromBufferAttribute(a as T.BufferAttribute, i);
      for (let i = 0; i < ix.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => ix.getX(i + k)) as [number, number, number];
        const real = at(p, b).sub(at(p, a)).cross(at(p, c).sub(at(p, a))).length();
        if (real < 1e-7) continue;
        const flat = (k: number) => at(uv, k).setZ(0), drawn = flat(b).sub(flat(a)).cross(flat(c).sub(flat(a))).length();
        const share = drawn / real;
        // Seen along one axis a slope is drawn shorter, a round side a little more.
        expect(share).toBeGreaterThan(.55);
        expect(share).toBeLessThan(1.05);
      }
    }
    const boxes = byFinish(parts, "Painted steel"), marked = boxes.flatMap((m) => Array.from({ length: m.geometry.attributes.fineUV!.count }, (_, i) => m.geometry.attributes.fineUV!.getZ(i)));
    if (boxes.length) expect(new Set(marked)).toEqual(new Set([0, 1]));
    // From very far it has colours only.
    expect(parts.miniature().geometry.attributes.fineUV).toBeUndefined();
  }
});

it("gives each metal its program with the sheets, no picture of its own, and takes it away again", async () => {
  const on = await load(true), fine = new on.FineWalls(), parts = new on.Parts(true);
  vi.spyOn(fine, "active").mockImplementation(() => true);
  parts.draw(on.locker());
  const pictures = (f: string) => [...f.matchAll(/uniform (?:highp |mediump )?sampler\w+ ([^;]+);/g)].flatMap((m) => m[1]!.split(","));
  const seen = new Map<string, string>();
  for (const name of ["Painted steel", "Rust", "Steel", "Iron"]) {
    const m = byFinish(parts, name)[0]!.material, plain = program(m), remove = fine.studio(m);
    expect(remove, name).toBeTypeOf("function");
    const { f, v, key, u } = program(m);
    expect(pictures(f).filter((p) => !pictures(plain.f).includes(p)), name).toEqual(["fineSheet"]);
    expect(u.fineSheet).toBe(fine.uniforms.fineSheet);
    // Out of reach nothing of it runs: every read stands behind the distance.
    const gate = f.indexOf("if(thingNear>0.){");
    expect(gate).toBeGreaterThan(0);
    const main = f.indexOf("void main() {");
    expect(gate).toBeGreaterThan(main);
    expect(f.slice(main).search(/thingSheet\(|textureLod\(roughnessMap/) + main).toBeGreaterThan(gate);
    expect(f).toContain("if(thingGlow>0.)");
    expect(v).toContain("stockUV=fineUV;");
    expect(f).not.toMatch(/undefined|NaN/);
    seen.set(name, key);
    fine.showThings(false);
    expect(program(m).f, name).toBe(plain.f);
    expect(program(m).key).toBe(plain.key);
    fine.showThings(true);
    remove!();
    expect(program(m).f).toBe(plain.f);
  }
  // One program for all bare metal: what tells them apart are numbers.
  expect(seen.get("Rust")).toBe(seen.get("Steel"));
  expect(seen.get("Iron")).toBe(seen.get("Steel"));
  expect(seen.get("Painted steel")).not.toBe(seen.get("Steel"));
  expect(fine.studio(new T.MeshStandardMaterial({ name: "Porcelain" }))).toBeUndefined();
});

it("rust is matte and paint and metal are not", async () => {
  const { metals } = await load(true);
  expect(metals.Rust!.metal).toBe(0);
  expect(metals.Rust!.rough - metals.Rust!.swing).toBeGreaterThan(.9);
  for (const name of ["Steel", "Iron", "Old brass"]) {
    expect(metals[name]!.metal).toBeGreaterThan(.3);
    expect(metals[name]!.rough).toBeLessThan(.6);
  }
});
