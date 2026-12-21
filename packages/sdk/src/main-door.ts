/**
 * The door to the visitor's main place, drawn as no other door is (docs/plans/the-cyberspace-door.md). The owner,
 * 2026-12-08: "a cyber art-deco hyperspace door", "with the warm neon".
 *
 * Which door: the one whose address is the main place the kit already offers as the Travel tab's first row
 * (`arrival.mainPlace()`: the client's, as its arrival said, or this world's own `configure({ defaultMain })`). The kit
 * never names a client: whatever a client's main place is gets this door, wherever a door leads there.
 *
 * What it is: a round arch of brushed metal, 1.25 times as tall as a standard door (`MAIN_DOOR_SCALE`), with a lower
 * arch standing either side of it like wings and three stepped spires on its crown, every edge a line of warm neon.
 * Inside, hyperspace: streaks of blue-white light rushing out of a dark centre. The tunnel is drawn as depth behind the
 * opening, found along each eye's own line through it, so walking round the door turns the tunnel, and in a headset
 * the depth is each eye's own.
 */
import * as THREE from "three";
import { MAIN_DOOR_HEIGHT, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_SPRING, PORTAL_WIDTH } from "./gate-size.js";
import { MAIN_DOOR_NEON } from "./gate-size.js";
import { MeshBuilder } from "./mesh.js";
import { addMainDoorFrame } from "./models.js";
import { resolveTheme } from "./ui/theme.js";
import { createAlloy } from "./alloy.js";
import { leadsToMainPlace } from "./main-place.js";

export { leadsToMainPlace };
export { MAIN_DOOR_HEIGHT, MAIN_DOOR_HYPERSPACE, MAIN_DOOR_NEON, MAIN_DOOR_SCALE, MAIN_DOOR_SIGN_HEIGHT, MAIN_DOOR_SPRING } from "./gate-size.js";

/** How much of the tunnel is drawn: `full` at a desk and in a headset, `light` on a phone (fewer streaks, the same look). */
export type MainDoorDetail = "full" | "light";

/** A phone's touch screen with nothing to hover: the lighter tunnel, unless in a headset. */
export function mainDoorDetail(presenting = false): MainDoorDetail {
  if (presenting) return "full";
  try {
    return globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches ? "light" : "full";
  } catch {
    return "full";
  }
}

let frameGeometry: THREE.BufferGeometry | null = null;
/**
 * The main place's door frame, built once and shared (`addMainDoorFrame`, models.ts): one shape, with its neon as the
 * alloy's lights, so the whole frame is one draw. Draw it in alloy (alloy.ts), lit warm.
 */
export function mainDoorFrameGeometry(): THREE.BufferGeometry {
  if (frameGeometry) return frameGeometry;
  const b = new MeshBuilder().at();
  addMainDoorFrame(b);
  frameGeometry = b.geometry();
  return frameGeometry;
}

/** Both the main doorway and the view inside its particle field use this exact distribution.
 * The opening casts from the pane, the surrounding view from each tracked eye. */
export const hyperspaceField = `
      float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      vec3 hyperspace(vec3 D, vec2 o, float axial, bool surrounding){
        float into = abs(D.z) + 1e-4;
        vec2 dxy = D.xy;
        vec3 c = uBlue * 0.05;
        float a = dot(dxy, dxy) + 1e-6;
        for (int i = 0; i < 3; i++) {
          if (float(i) >= uLayers) break;
          float fi = float(i);
          float R = 1.5 + fi * 0.75;
          float b = dot(o, dxy);
          float cc = dot(o, o) - R * R;
          float t = (-b + sqrt(max(b * b - a * cc, 0.0))) / a;
          vec2 q = o + dxy * t;
          // Signed distance keeps the same particles continuous through the side view.
          float w = surrounding ? axial + t * D.z : t * into;
          float ang = atan(q.y, q.x) / 6.2831853 + 0.5;
          float N = 70.0 + fi * 40.0;
          float cell = floor(ang * N);
          float h = hash(cell + fi * 101.0);
          float across = abs(fract(ang * N) - 0.5);
          float line = 1.0 - smoothstep(0.0, 0.18, across);
          float seg = fract(w * (0.07 + 0.05 * h) + uTime * (0.55 + 0.6 * h) + h * 9.0);
          float streak = (1.0 - smoothstep(0.0, 0.42, seg)) * smoothstep(0.0, 0.03, seg) * step(0.35, h);
          float fade = exp(-abs(w) * 0.045);
          if (!surrounding) fade *= smoothstep(0.0, 1.2, w);
          vec3 tint = mix(uBlue * 1.25, vec3(0.85, 0.94, 1.0), streak * streak * 0.6 + 0.1 * h);
          c += tint * line * streak * fade * (1.1 - fi * 0.22);
          // Diffuse blue light only. No opaque surface at the particle radii.
          c += uBlue * 0.05 * fade * (1.0 - fi * 0.3);
        }
        // Far away, down the axis: a dark heart with a few still stars.
        float far = 1.0 - smoothstep(0.0, 0.35, length(dxy) / into);
        vec2 sp = D.xy / into * 45.0;
        vec2 sc = floor(sp);
        float star = step(0.9, hash(sc.x + sc.y * 57.0)) * (1.0 - smoothstep(0.0, 0.12, length(fract(sp) - 0.5)));
        c = mix(c, vec3(0.0, 0.005, 0.02) + star * vec3(0.55, 0.7, 1.0) * 0.5, far * 0.85);
        return c;
      }`;

/** Shared only while the physical gate is alive. Carry its exact phase into the crossing. */
export const hyperspaceClocks = new WeakMap<THREE.Object3D, () => number>();

/**
 * Hyperspace, for the opening (a plane `PORTAL_WIDTH` by `MAIN_DOOR_HEIGHT`, centred on its own origin): streaks of
 * light on the inside of a tunnel behind it, found along the eye's line through each point, so the tunnel turns as the
 * visitor walks round and runs away from whichever side they look from. Its uniforms: `uTime` (held while the visitor
 * wants things still), `uAim`, and `uLayers`, how many walls of streaks (3 full, 2 light).
 */
export function hyperspaceMaterial(detail: MainDoorDetail = "full"): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAim: { value: 0 },
      uLayers: { value: detail === "light" ? 2 : 3 },
      uBlue: { value: new THREE.Color(MAIN_DOOR_HYPERSPACE) },
      uH: { value: MAIN_DOOR_HEIGHT },
      uSpring: { value: MAIN_DOOR_SPRING },
    },
    // Where the eye is, in the opening's own space, from the view it is drawn for: each eye's own in a headset.
    vertexShader: `varying vec3 vP; varying vec3 vEye;
      void main(){
        vP = position;
        vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `uniform float uTime; uniform float uAim; uniform float uLayers; uniform vec3 uBlue; uniform float uH; uniform float uSpring;
      varying vec3 vP; varying vec3 vEye;
      ${hyperspaceField}
      void main(){
        // The opening: straight sides, then the round head.
        vec2 p = vec2(vP.x, vP.y + uH * 0.5);
        float half_ = ${(PORTAL_WIDTH / 2).toFixed(3)};
        float d = p.y < uSpring ? half_ - abs(p.x) : half_ - length(p - vec2(0.0, uSpring));
        if (d < 0.0) discard;
        // The eye's line through this point, with the tunnel running away from the eye, whichever side it is on.
        vec3 D = normalize(vP - vEye);
        vec3 c = hyperspace(D, vP.xy, 0.0, false);
        // Light along the rim of the opening, and the blue glow where it meets the floor.
        c += uBlue * (exp(-d * 22.0) * 0.45 + exp(-p.y * 7.0) * 0.6);
        c *= 1.0 + uAim * 0.45;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

let oneDrawGeometry: THREE.BufferGeometry | null = null;
/**
 * The frame with its neon and the opening, as one geometry, so the door is drawn in one call where it was two (the
 * orchestrator, 2026-12-15: a door the kit stands in every world should cost as little as it can). A vertex attribute,
 * `part`, says which: 0 the frame, 1 the opening (a plane `PORTAL_WIDTH` by `MAIN_DOOR_HEIGHT`, standing on the floor).
 * Drawn in `mainDoorMaterial`. Built once and shared.
 */
export function mainDoorGeometry(): THREE.BufferGeometry {
  if (oneDrawGeometry) return oneDrawGeometry;
  const frame = mainDoorFrameGeometry();
  const n = frame.getAttribute("position").count;
  const w = PORTAL_WIDTH / 2;
  const h = MAIN_DOOR_HEIGHT;
  // Two triangles, facing +Z, its foot on the floor.
  const plane = [-w, 0, 0, w, 0, 0, w, h, 0, -w, 0, 0, w, h, 0, -w, h, 0];
  const join = (name: string, size: number, extra: number[]) => {
    const was = frame.getAttribute(name).array as ArrayLike<number>;
    const out = new Float32Array(n * size + extra.length);
    out.set(was as Float32Array, 0);
    out.set(extra, n * size);
    return new THREE.Float32BufferAttribute(out, size);
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", join("position", 3, plane));
  g.setAttribute("normal", join("normal", 3, Array.from({ length: 6 }, () => [0, 0, 1]).flat()));
  g.setAttribute("tone", join("tone", 3, new Array(18).fill(0)));
  g.setAttribute("glow", join("glow", 1, new Array(6).fill(0)));
  g.setAttribute("flow", join("flow", 1, new Array(6).fill(0)));
  g.setAttribute("color", join("color", 3, new Array(18).fill(0)));
  const part = new Float32Array(n + 6);
  part.fill(1, n);
  g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1));
  g.computeBoundingSphere();
  oneDrawGeometry = g;
  return g;
}

/**
 * The main place's door in one material: the frame in alloy (alloy.ts, lit warm, its neon pulsing), the opening in
 * hyperspace (`hyperspaceMaterial`), chosen by `part` (`mainDoorGeometry`). Its uniforms are both of theirs, the
 * hyperspace's clock as `uHyperTime` (held while the visitor wants things still) beside the alloy's `uTime`, and one
 * `uAim` for both. Drawn on both sides, as the opening is.
 */
export function mainDoorMaterial(detail: MainDoorDetail = "full"): THREE.ShaderMaterial {
  const alloy = createAlloy(MAIN_DOOR_NEON, { gloss: 0.9 });
  const hyper = hyperspaceMaterial(detail);
  const alloyBody = alloy.fragmentShader
    .replace("void main(){", "vec4 alloyColor(){")
    .replace(/gl_FragColor = vec4\(c, uOpacity\);\s*#include <colorspace_fragment>/, "return vec4(c, uOpacity);");
  const hyperBody = hyper.fragmentShader
    // Its time is its own (still when the visitor wants things still, while the frame's neon runs on); its aim is the alloy's.
    .replace("uniform float uTime; uniform float uAim; ", "uniform float uHyperTime; ")
    .replace(/\buTime\b/g, "uHyperTime")
    .replace("void main(){", "vec4 hyperColor(){")
    .replace(/gl_FragColor = vec4\(c, 1\.0\);\s*#include <colorspace_fragment>/, "return vec4(c, 1.0);");
  if (alloyBody === alloy.fragmentShader || !alloyBody.includes("vec4 alloyColor(){") || !alloyBody.includes("return vec4(c, uOpacity);")) throw new Error("mainDoorMaterial: the alloy's shader isn't as expected");
  if (!hyperBody.includes("vec4 hyperColor(){") || !hyperBody.includes("return vec4(c, 1.0);") || hyperBody.includes("uniform float uTime") || !hyperBody.includes("uniform float uHyperTime;")) throw new Error("mainDoorMaterial: hyperspace's shader isn't as expected");
  alloy.dispose();
  hyper.dispose();
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(alloy.uniforms), ...THREE.UniformsUtils.clone(hyper.uniforms), uHyperTime: { value: 0 } },
    vertexShader: `
      attribute vec3 tone; attribute float glow; attribute float flow; attribute float part;
      uniform float uH;
      varying vec3 vWorld; varying vec3 vNormal; varying vec3 vTone; varying float vGlow; varying float vFlow;
      varying vec3 vP; varying vec3 vEye; varying float vPart;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vTone = tone; vGlow = glow; vFlow = flow; vPart = part;
        // The opening's own space, centred on it, as hyperspace has it; and where the eye is in that space.
        vec3 mid = vec3(0.0, uH * 0.5, 0.0);
        vP = position - mid;
        vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - mid;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${alloyBody}
      ${hyperBody}
      varying float vPart;
      void main(){
        gl_FragColor = vPart < 0.5 ? alloyColor() : hyperColor();
        #include <colorspace_fragment>
      }`,
  });
}

/** Whether the visitor wants things still (`prefers-reduced-motion`, or the motion setting in their look): asked a few times a second at most. */
export function mainDoorStill(): () => boolean {
  let asked = -Infinity;
  let still = false;
  return () => {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - asked > 1000) {
      asked = now;
      try {
        still = !resolveTheme().motion;
      } catch {
        still = false;
      }
    }
    return still;
  };
}

/** The warm neon, as a colour. */
export const mainDoorNeon = (): THREE.Color => new THREE.Color(MAIN_DOOR_NEON);
