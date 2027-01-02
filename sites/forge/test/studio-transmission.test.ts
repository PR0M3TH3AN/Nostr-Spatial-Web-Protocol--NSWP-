import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import { Draft, decodeDraft, lantern } from "../src/studio-model.js";
import { Parts, enamel } from "../src/studio-mesh.js";
import { studioPacked } from "../src/studio-packed.js";
import { getStudioTransmission, setStudioTransmission, studioTransmission, presetTransmission, transmissionKey } from "../src/studio-transmission.js";
import { StudioSurface } from "../src/studio-surface.js";
import { assetId } from "../src/studio-assets.js";
import { sliderText, typedValue } from "../src/slider-steps.js";

afterEach(() => { vi.unstubAllGlobals(); });

function fragment(material: T.MeshStandardMaterial) {
  const shader = { ...T.ShaderLib.standard, uniforms: {} } as unknown as T.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as T.WebGLRenderer);
  return shader;
}
function properties(m: T.MeshStandardMaterial) {
  const fs = fragment(m).fragmentShader;
  // Expand the standard chunks so this also catches upstream changes in Three.
  return fs.replace(/#include <(bumpmap_pars_fragment|normal_fragment_maps|metalnessmap_fragment|roughnessmap_fragment)>/g,
    (_, name: keyof typeof T.ShaderChunk) => T.ShaderChunk[name]);
}
function reads(m: T.MeshStandardMaterial) {
  return properties(m).match(/texture2D\( (bumpMap|metalnessMap|roughnessMap),/g)?.length;
}

it("retains both offset height reads and reuses the packed R/G/B center for authored enamel", () => {
  const m = new T.MeshStandardMaterial();
  m.bumpMap = m.roughnessMap = m.metalnessMap = new T.DataTexture();
  const original = m.customProgramCacheKey();
  expect(reads(m)).toBe(5);
  studioPacked(m);
  expect(reads(m)).toBe(3);
  const f = properties(m);
  expect(f).toContain("dHdxy_fwd(texelRoughness.r)");
  expect(f).toContain("vec4 texelMetalness = texelRoughness");
  for (const axis of ["dx", "dy"]) expect(f).toContain("vBumpMapUv + dST" + axis);
  expect(m.customProgramCacheKey()).not.toEqual(original);
  m.normalMap = new T.DataTexture();
  expect(m.customProgramCacheKey()).toBe(original);
  m.normalMap = null;
  m.bumpMap = m.bumpMap.clone();
  m.bumpMap.channel = 1;
  expect(reads(m)).toBe(5);
  expect(m.customProgramCacheKey()).toBe(original);
});

it("keeps Standard highlights with one shadowed light loop, no extra texture or transparent pass", () => {
  const material = new T.MeshStandardMaterial();
  const stock = material.customProgramCacheKey();
  const wax = presetTransmission("candle");
  studioTransmission(material, wax);
  const enabled = material.customProgramCacheKey(), version = material.version;
  const { fragmentShader: fs, uniforms } = fragment(material);
  expect(enabled).not.toBe(stock);
  expect(fs).toContain("RE_Direct_Physical(light, p, n, v, cn, mat, reflected)");
  expect(fs).toContain("studioBehind += light.color");
  expect(fs).toContain("1. - metalnessFactor");
  expect(fs).toContain("smoothstep(1.6, 3.0, length(vViewPosition))");
  expect(fs.match(/#include <lights_fragment_begin>/g)).toHaveLength(1);
  expect(fs.match(/sampler/g)?.length).toEqual(T.ShaderLib.standard.fragmentShader.match(/sampler/g)?.length);
  expect(material.transparent).toBe(false);
  const shade = uniforms.studioThin.value as T.Vector4;
  const original = shade.x;
  studioTransmission(material, { ...wax, thickness: 14 });
  expect(shade.x / original).toBeCloseTo(Math.exp(-1));
  studioTransmission(material, presetTransmission("hand"));
  expect(shade.w).toBeCloseTo(.38);
  expect(material.version).toBe(version);
  expect(material.customProgramCacheKey()).toBe(enabled);
  studioTransmission(material, { ...wax, strength: 0 });
  expect(material.customProgramCacheKey()).toBe(stock);
  expect(fragment(material).fragmentShader).toBe(T.ShaderLib.standard.fragmentShader);
});

it("a local preview follows the shared finish into a new placement without changing model bytes or identity", () => {
  const model = { ...lantern(), glaze: structuredClone(enamel) };
  const raw = JSON.stringify(model), hash = assetId(model);
  const parts = new Parts(true);
  parts.draw(model);
  const m = parts.meshes[0].material;
  expect(reads(m)).toBe(3);
  setStudioTransmission(model, presetTransmission("leaf"));
  parts.draw(model);
  expect(parts.meshes[0].material).toBe(m);
  expect(fragment(m).fragmentShader).toContain("studioDirect");
  expect(parts.meshes.some(p => p.material.name === "Iron" && fragment(p.material).fragmentShader.includes("studioDirect"))).toBe(false);
  expect(assetId(model)).toBe(hash);
  expect(JSON.stringify(model)).toBe(raw);
  const loaded = new Parts(true);
  loaded.draw(decodeDraft(raw));
  expect(fragment(loaded.meshes[0].material).fragmentShader).toContain("studioDirect");
  setStudioTransmission(model);
  parts.draw(model);
  expect(reads(m)).toBe(3);
  expect(fragment(m).fragmentShader).not.toContain("studioDirect");
  parts.dispose();
  loaded.dispose();
});

it("exposes the three profiles, typed millimetres, tint and a way back from the shared enamel editor", () => {
  const draft = new Draft(), ui = new Map<string, UiAction>();
  const raw = JSON.stringify(draft.model);
  const refresh = vi.fn();
  StudioSurface.actions(a => ui.set(a.id, a), draft, { blockout: { state: {} } } as never, refresh);
  const row = (name: string) => ui.get("fg-studio-surface-" + name)!;
  expect(row("transmission").hidden?.()).toBe(true);
  row("settings").act();
  expect(row("transmission").hidden?.()).toBe(false);
  row("transmission").act();
  for (const kind of ["candle", "hand", "leaf"] as const) {
    row("transmission-" + kind).act();
    expect(getStudioTransmission(draft.model)).toEqual(presetTransmission(kind));
  }
  row("transmission-strength").act("70");
  row("transmission-thickness").act("24");
  row("transmission-tune").act();
  row("transmission-tint-0").act("85");
  const distance = row("transmission-distance");
  distance.act(String(typedValue("0.67", sliderText.get(distance.id)!, 0, distance.slider!.max())));
  expect(getStudioTransmission(draft.model)).toMatchObject({ strength: 70, thickness: .25, distance: .67, tint: 0x55ed44 });
  expect(JSON.stringify(draft.model)).toBe(raw);
  const before = draft.model;
  draft.change(m => { m.glaze = { color: 0x123456 }; });
  expect(getStudioTransmission(draft.model)).toEqual(getStudioTransmission(before));
  row("transmission-off").act();
  expect(getStudioTransmission(draft.model)).toBeUndefined();
  expect(row("transmission-strength").hidden?.()).toBe(true);
  setStudioTransmission(before);
});

it("bounds preferences to 24 hashes, validates optical inputs and survives an unavailable store", () => {
  let raw = "";
  vi.stubGlobal("localStorage", { setItem(key: string, text: string) { if (key === transmissionKey) raw = text; } });
  const model = lantern(), wax = presetTransmission("candle");
  for (const invalid of [{ distance: 0 }, { thickness: NaN }, { strength: 101 }, { tint: Infinity }, { profile: "constructor" }]) {
    expect(() => setStudioTransmission(model, { ...wax, ...invalid } as typeof wax)).toThrow();
  }
  for (let n = 1; n <= 27; n++) {
    model.parts[0].y = n;
    setStudioTransmission(model, wax);
  }
  expect(JSON.parse(raw)).toHaveLength(24);
  expect(raw).not.toContain("Reservoir");
  model.parts[0].y = 1;
  expect(getStudioTransmission(model)).toBeUndefined();
  vi.stubGlobal("localStorage", { setItem() { throw Error("full"); } });
  setStudioTransmission(model, wax);
  expect(getStudioTransmission(model)).toEqual(wax);
});
