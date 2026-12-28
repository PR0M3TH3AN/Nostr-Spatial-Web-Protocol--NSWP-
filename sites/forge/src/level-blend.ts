import * as T from "three";
import { noise, noiseSide } from "./blend-noise.js";

/**
 * One detail level blends into the next over a stretch of the way, not over a time. In front of each border both levels are drawn, and every
 * pixel belongs to exactly one of them. How many belong to which follows the distance alone. So who stands still in the stretch sees it hold,
 * and who turns back sees the same pictures backward.
 */

/** The part of the way before a border in which the finer level gives way. */
export const band = .2;

/**
 * Where the finer level begins to give way and where it is gone: by its distance (x, y), and by its rank among all that share one allowance of
 * triangles (z, w). A distance is in a plant's own sizes. The rank is the distance too, but counts what is looked at as nearer and what is
 * behind the visitor as farther. The stricter of the two holds.
 */
export type Border = T.Vector4;
export const border = (range: number, rank = Infinity, out = new T.Vector4()): Border =>
  rank < Infinity ? out.set(range * (1 - band), range, rank * (1 - band), rank) : out.set(range * (1 - band), range, 1e8, 2e8);
const down = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (to - at) / (to - from)));
/** How much of the finer level is there, 1 to 0: the pixel program's `forgeShare`. */
export const share = (b: Border, range: number, rank = range) => Math.min(down(range, b.x, b.y), down(rank, b.z, b.w));

/** What is looked at is worth more triangles than what is beside it, and what is behind the visitor is worth none. `along` is how far it lies ahead. */
export const rankOf = (range: number, along: number) => range - .34 * along + 3 * Math.max(0, -along - 2);

/** The numbers of the borders. A level that gives way to a coarser one has the border's number, the coarser one the same with a minus. */
export const enum Edge { None, Tree, TreeFar, Cover, CoverFar, Low, LowFar }
export const edges = 7;

const steps = 128;
/**
 * Shares a number of triangles among all that want some, so that nothing jumps while the visitor moves. The answer is the rank at which the
 * allowance is used up. Everything is counted before the first pixel of it is drawn, and gradually as it comes nearer. So the answer glides
 * where one that takes or leaves whole trees would hop from tree to tree.
 */
export class Allowance {
  private readonly bends = new Float64Array(steps + 2);
  constructor(readonly reach: number) {}
  clear() { this.bends.fill(0); }
  private bend(at: number, by: number) {
    const i = Math.floor(at);
    if (i > steps) return;
    this.bends[i]! += by * (1 - at + i);
    this.bends[i + 1]! += by * (at - i);
  }
  add(rank: number, cost: number) {
    const whole = Math.max(1, rank * .985 * steps / this.reach - .7), from = whole * .94 - .5, rate = cost / (whole - from);
    this.bend(from, rate); this.bend(whole, -rate);
  }
  /** The rank up to which `room` lasts, at most `reach`, and what is used up to there. */
  spend(room: number) {
    // A little of the room goes with the rank itself. Without it the answer would leap over a stretch where nothing stands.
    const idle = room * .05;
    let used = 0, rate = idle / steps;
    for (let i = 0; i <= steps; i++) {
      rate += this.bends[i]!;
      if (used + rate > room) return { rank: Math.max(.05, (i + (room - used) / rate) * this.reach / steps), used: room - idle * i / steps };
      used += rate;
    }
    return { rank: this.reach, used: used - idle };
  }
}

const texture = () => {
  const text = atob(noise), t = new T.DataTexture(Uint8Array.from(text, (c) => c.charCodeAt(0)), noiseSide, noiseSide, T.RedFormat);
  t.needsUpdate = true;
  return { value: t };
};
let dots: ReturnType<typeof texture> | undefined;
/** Where on the picture this eye is drawn. Shared by all, and set before each draw (visibility.ts). */
export const screen = { value: new T.Vector4(0, 0, 1, 1) };
export const onScreen = (renderer?: T.WebGLRenderer) => { renderer?.getCurrentViewport?.(screen.value); };

/** Gives a program what the lines below need. `eye` is the visitor's head and `ahead` where it looks, both in the plants' own space. */
export function blendUniforms(uniforms: Record<string, T.IUniform>, eye: T.IUniform<T.Vector3>, ahead: T.IUniform<T.Vector3>, borders: T.IUniform<Border[]>) {
  uniforms.forgeEye = eye;
  uniforms.forgeAhead = ahead;
  uniforms.forgeBorder = borders;
  uniforms.forgeScreen = screen;
  uniforms.forgeDots = dots ??= texture();
}
/** For a program's first lines. `forgeLevel`: its border with a sign, its size, and its height. */
export const blendVertexPars = `attribute vec3 forgeLevel;
uniform vec3 forgeEye, forgeAhead; uniform vec4 forgeBorder[${edges}], forgeScreen;
flat varying vec4 vForgeFade;
float forgeShare(vec3 foot) {
  vec3 to = foot - forgeEye;
  // To its stem, not to its middle: whoever stands beside a tall tree is near it.
  to.y = max(to.y, 0.) + min(to.y + forgeLevel.z, 0.);
  to /= forgeLevel.y;
  vec4 b = forgeBorder[int(abs(forgeLevel.x) + .5)];
  float range = length(to), along = dot(to, forgeAhead), rank = range - .34 * along + 3. * max(0., -along - 2.);
  vec2 left = clamp((b.yw - vec2(range, rank)) / (b.yw - b.xz), 0., 1.);
  return min(left.x, left.y);
}
/** Which of the ${256} steps of the pattern are its own, from and up to. The pattern goes along with its foot, so it lies still on it, and at the same place for both eyes. */
bool forgePart(vec2 part, vec3 foot) {
  if (forgeLevel.x != 0.) {
    float cut = mix(part.x, part.y, forgeShare(foot));
    if (forgeLevel.x > 0.) part.y = cut; else part.x = cut;
  }
  part = floor(part * 256. + .5);
  vec4 at = projectionMatrix * (modelViewMatrix * vec4(foot, 1.));
  vForgeFade = vec4(part, at.w > .01 ? floor(forgeScreen.xy + clamp(at.xy / at.w * .5 + .5, -9., 9.) * forgeScreen.zw) : vec2(0.));
  return part.x < part.y;
}
`;
export const blendFragmentPars = `flat varying vec4 vForgeFade; uniform sampler2D forgeDots;\n`;
export const blendFragment = `if (vForgeFade.x > 0. || vForgeFade.y < 256.) {
  float threshold = floor(texelFetch(forgeDots, (ivec2(gl_FragCoord.xy) - ivec2(vForgeFade.zw)) & ${noiseSide - 1}, 0).r * 255. + .5) + .5;
  if (threshold < vForgeFade.x || threshold > vForgeFade.y) discard;
}`;

let sun: T.MeshDepthMaterial | undefined;
/** For the sun's shadow of a coarser level: where a finer one stands in the same place, that one throws the shadow alone. */
export const loneShadow = () => {
  if (sun) return sun;
  sun = new T.MeshDepthMaterial();
  sun.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute vec3 forgeLevel;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nif (forgeLevel.x < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }");
  };
  sun.customProgramCacheKey = () => "forge-lone-shadow";
  return sun;
};
