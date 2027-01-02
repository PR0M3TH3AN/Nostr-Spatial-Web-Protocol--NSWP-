import * as T from "three";
import { assetId } from "./studio-assets.js";
import type { Model } from "./studio-model.js";
import { nearFull, reachUnder } from "./near-reach.js";
import { thinProfiles, type ThinExample } from "./surface-thin.js";

// A local preview for the model's shared enamel. Thickness and scattering
// distance are millimetres. Nothing is added to an asset, GLB or world.
export type StudioTransmission = {
  profile: ThinExample;
  strength: number;
  thickness: number;
  distance?: number;
  tint?: number;
  wrap?: number;
};
type Look = Required<StudioTransmission>;
export const transmissionVisible = { value: true };
export const transmissionKey = "forge/studio/transmission/1";
const limit = 24;
const depths = { candle: 5, hand: 3, leaf: .2 };

export function presetTransmission(profile: ThinExample): Look {
  const p = thinProfiles[profile];
  return {
    profile, strength: Math.round(p.strength * 100), thickness: depths[profile],
    distance: p.distance, tint: p.colour, wrap: Math.round(p.wrap * 100),
  };
}
function valid(value: unknown): value is StudioTransmission {
  if (!value || typeof value !== "object") return false;
  const { profile, strength, thickness, distance, tint, wrap } = value as StudioTransmission;
  const percent = (x: number) => Number.isInteger(x) && x >= 0 && x <= 100;
  const mm = (x: number) => Number.isFinite(x) && x >= .01 && x <= 30;
  return typeof profile === "string" && Object.hasOwn(thinProfiles, profile) &&
    percent(strength) && mm(thickness) && (distance === undefined || mm(distance)) &&
    (wrap === undefined || percent(wrap)) &&
    (tint === undefined || Number.isInteger(tint) && tint >= 0 && tint <= 0xffffff);
}
function expand(value: StudioTransmission): Look {
  const { profile, strength, thickness, distance, tint, wrap } = value;
  const base = presetTransmission(profile);
  return { profile, strength, thickness, distance: distance ?? base.distance,
    tint: tint ?? base.tint, wrap: wrap ?? base.wrap };
}

// Read once, outside the render loop. Store only hashes and a fixed shape
// of numeric settings, and keep the same limit when storage is unavailable.
let looks: Map<string, Look> | undefined;
function preferences() {
  if (looks) return looks;
  looks = new Map();
  try {
    const raw = localStorage.getItem(transmissionKey);
    if (raw && raw.length < 8192) {
      const list: unknown = JSON.parse(raw);
      if (Array.isArray(list)) for (const row of list.slice(-limit)) {
        if (Array.isArray(row) && typeof row[0] === "string" && /^[0-9a-f]{64}$/.test(row[0]) && valid(row[1]))
          looks.set(row[0], expand(row[1]));
      }
    }
  } catch { /* A blocked store still allows the preview. */ }
  return looks;
}
export function getStudioTransmission(model: Model) {
  const all = preferences();
  return all.size ? all.get(assetId(model)) : undefined;
}
export function setStudioTransmission(model: Model, value?: StudioTransmission) {
  if (value !== undefined && !valid(value)) throw Error("Check the light-through settings.");
  const all = preferences(), key = assetId(model);
  all.delete(key);
  if (value) all.set(key, expand(value));
  if (all.size > limit) all.delete(all.keys().next().value!);
  try {
    localStorage.setItem(transmissionKey, JSON.stringify([...all]));
  } catch { /* Use the in-memory copy for this visit. */ }
}

// The shared enamel has one authored optical thickness. Evaluate Beer
// attenuation when it changes. No extra sampler or scene-color render, and
// no transparent pass. Specular and the usual shadows stay with Standard.
const through = new WeakMap<T.MeshStandardMaterial, { on: boolean; tint: T.Vector4 }>();
export function studioTransmission(material: T.MeshStandardMaterial, value?: StudioTransmission) {
  if (value !== undefined && !valid(value)) throw Error("Check the light-through settings.");
  const look = value && expand(value);
  let state = through.get(material);
  if (!state) {
    if (!look?.strength) return;
    const current = { on: false, tint: new T.Vector4() };
    state = current;
    through.set(material, current);
    const old = material.onBeforeCompile;
    const key = material.customProgramCacheKey;
    const base = key === T.Material.prototype.customProgramCacheKey ? key.call(material) : undefined;
    material.customProgramCacheKey = () => (base ?? key.call(material)) + (current.on ? "/studio-thin" : "");
    material.onBeforeCompile = (shader, renderer) => {
      old.call(material, shader, renderer);
      shader.uniforms.studioThinVisible = transmissionVisible;
      shader.uniforms.studioThin = { value: current.tint };
      if (!current.on) return;
      shader.fragmentShader = shader.fragmentShader.replace("#include <lights_physical_pars_fragment>", `
        #include <lights_physical_pars_fragment>
        uniform bool studioThinVisible;
        uniform vec4 studioThin;
        vec3 studioBehind = vec3(0.);
        void studioDirect(const in IncidentLight light, const in vec3 p, const in vec3 n,
            const in vec3 v, const in vec3 cn, const in PhysicalMaterial mat, inout ReflectedLight reflected) {
          RE_Direct_Physical(light, p, n, v, cn, mat, reflected);
          float back = max(0., -dot(n, light.direction));
          float rim = 1. - saturate(dot(n, v));
          float wrap = studioThin.w * rim * rim * smoothstep(0., .15, back) * max(0., -dot(v, light.direction));
          studioBehind += light.color * max(back, wrap);
        }
        #undef RE_Direct
        #define RE_Direct studioDirect
      `).replace("#include <lights_fragment_end>", `
        #include <lights_fragment_end>
        float thinNear = 1. - smoothstep(${nearFull.toFixed(1)}, ${reachUnder(0).toFixed(1)}, length(vViewPosition));
        if(studioThinVisible) reflectedLight.directDiffuse += studioBehind * studioThin.rgb * (RECIPROCAL_PI * thinNear * (1. - metalnessFactor));
      `);
    };
  }
  if (look) {
    const tint = new T.Color(look.tint).multiplyScalar(look.strength * .01 * Math.exp(-look.thickness / look.distance));
    state.tint.set(tint.r, tint.g, tint.b, look.wrap * .01);
  }
  if (state.on !== !!look?.strength) {
    state.on = !!look?.strength;
    material.needsUpdate = true;
  }
}
