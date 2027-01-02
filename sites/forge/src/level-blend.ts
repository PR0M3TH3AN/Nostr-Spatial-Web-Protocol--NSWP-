import { quality } from "./quality-trials.js";
import * as T from "three";

/**
 * One detail level blends into the next over a stretch of the way, not over a time. In front of each border both levels are drawn, and each
 * pixel shows one of them. How many show which follows the distance alone. So who stands still in the stretch sees it hold, and who turns
 * back sees the same pictures backward.
 */

/** The part of the way before a border in which the finer level gives way. */
export const band = [ .2, .175, .15 ][quality.plantFade];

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
/** At what distance each finer level is gone, in a plant's own sizes. Only the ranks beside it move, with the triangles there are. */
export const reach = [1, 20, 42, 5.6, 14.5, 5.6, 14.5] as const;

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
  /** What was used up to the last answer. */
  used = 0;
  /** The rank up to which `room` lasts, at most `reach`. */
  spend(room: number) {
    // A little of the room goes with the rank itself. Without it the answer would leap over a stretch where nothing stands.
    const idle = room * .05;
    let used = 0, rate = idle / steps;
    for (let i = 0; i <= steps; i++) {
      rate += this.bends[i]!;
      if (used + rate > room) { this.used = room - idle * i / steps; return Math.max(.05, (i + (room - used) / rate) * this.reach / steps); }
      used += rate;
    }
    this.used = used - idle;
    return this.reach;
  }
}

/** How many pixels go into a tangent of 1, and how far this camera is from the head, in the plants' own metres. Shared by all, and set before each draw (visibility.ts). */
export const lens = { value: new T.Vector2(500, 0) };
/** Where the head is that chose the levels, in the world's metres. */
export const seenFrom = new T.Vector3(Infinity, 0, 0);
const view = new T.Vector4();
const between = (a: T.Matrix4, b: T.Vector3) => Math.hypot(a.elements[12] - b.x, a.elements[13] - b.y, a.elements[14] - b.z);
const first = new T.Vector3();
export function onScreen(renderer?: T.WebGLRenderer, camera?: T.Camera, scale = 1) {
  if (!renderer?.getCurrentViewport || !camera) return;
  const eyes = renderer.xr?.isPresenting ? renderer.xr.getCamera().cameras : undefined, both = eyes && eyes.length > 1 && eyes.includes(camera as (typeof eyes)[number]);
  // Both eyes have to come to the very same numbers. Any other camera, such as one that takes a picture from the side, is as far off as it is.
  const off = both ? between(eyes[1]!.matrixWorld, first.setFromMatrixPosition(eyes[0]!.matrixWorld)) / 2 : between(camera.matrixWorld, seenFrom);
  lens.value.set(renderer.getCurrentViewport(view).w * (both ? eyes[0]! : camera).projectionMatrix.elements[5]! * .5, Math.min(1e6, off / scale));
}

/**
 * How much of its way the finer level keeps and the coarser one already has, by the finer one's share. At the desk both see the pattern along
 * the same rays, and every pixel belongs to exactly one. An eye beside the head sees two surfaces, one behind the other, through different
 * dots. So there the coarser one comes a little before the finer one goes, by as much as the dots can be apart, or one would look through.
 * `apart`: in pixels, for the front of the crown before the stem.
 */
export const overlap = (share: number, apart: number) => { const by = Math.min(share, 1 - share) * Math.min(1, 4 * apart); return [share + by, share - by] as const; };
/** The pixel program's `forgeApart`: how far the dots of a plant's front are from those of its middle, for one eye. */
export const apart = (pixels: number, gap: number, tall: number, distance: number) => pixels * gap * .5 * tall / (distance * distance);

/** Gives a program what the lines below need. `eye` is the visitor's head and `ahead` where it looks, both in the plants' own space. `trees` and `cover`: the ranks of the inner and the outer border. */
export function blendUniforms(uniforms: Record<string, T.IUniform>, eye: T.IUniform<T.Vector3>, ahead: T.IUniform<T.Vector3>, trees: T.IUniform<T.Vector4>, cover: T.IUniform<T.Vector4>) {
  uniforms.forgeEye = eye;
  uniforms.forgeAhead = ahead;
  uniforms.forgeTrees = trees;
  uniforms.forgeCover = cover;
  uniforms.forgeLens = lens;
}
const metres = (v: number) => v.toFixed(3);
/** For a program's first lines. `forgeLevel`: its border with a sign, its size, and its height. */
export const blendVertexPars = `attribute vec3 forgeLevel;
uniform vec3 forgeEye, forgeAhead; uniform vec4 forgeTrees, forgeCover; uniform vec2 forgeLens;
flat varying vec2 vForgeFade; varying vec3 vForgeDot;
vec2 forgeShares(vec3 foot) {
  vec3 to = foot - forgeEye;
  // To its stem, not to its middle: whoever stands beside a tall tree is near it.
  to.y = max(to.y, 0.) + min(to.y + forgeLevel.z, 0.);
  float apart = forgeLens.x * forgeLens.y * .5 * forgeLevel.z / max(dot(to, to), 1e-6);
  to /= forgeLevel.y;
  float edge = floor(abs(forgeLevel.x) + .5), range = length(to), along = dot(to, forgeAhead), rank = range - .34 * along + 3. * max(0., -along - 2.);
  bool outer = mod(edge, 2.) < .5, tree = edge < 2.5;
  vec4 ranks = tree ? forgeTrees : forgeCover;
  vec2 last = edge > 4.5 ? vec2(1e8, 2e8) : outer ? ranks.zw : ranks.xy;
  float end = tree ? (outer ? ${metres(reach[2])} : ${metres(reach[1])}) : (outer ? ${metres(reach[4])} : ${metres(reach[3])});
  vec2 left = clamp((vec2(end, last.y) - vec2(range, rank)) / vec2(end * ${metres(band)}, last.y - last.x), 0., 1.);
  float share = min(left.x, left.y), by = min(share, 1. - share) * min(1., 4. * apart);
  return vec2(share + by, share - by);
}
/**
 * Which of the ${256} steps of the pattern are its own, from and up to. The last number, 1 to 0: how much of its picture is still to come, where that arrived
 * while the whole shape stood in for it.
 */
bool forgePart(vec2 part, vec3 foot, float late) {
  if (abs(forgeLevel.x) > .5) {
    vec2 cut = mix(vec2(part.x), vec2(part.y), forgeShares(foot));
    if (forgeLevel.x > 0.) part.y = mix(cut.x, part.y, late); else part.x = mix(cut.y, part.y, late);
  } else if (forgeLevel.x != 0.) part.x = mix(part.x, part.y, late);
  vForgeFade = floor(part * 256. + .5);
  return vForgeFade.x < vForgeFade.y;
}
/**
 * Where in the pattern a point of the plant lies, counted from the plant's middle as the head sees it. It is the same for both eyes, does not
 * change as the head turns, and a dot is as large as a pixel.
 */
vec3 forgeDot(vec3 at, vec3 foot) {
  vec3 ahead = normalize(foot + vec3(0., .5 * forgeLevel.z, 0.) - forgeEye);
  float level = length(ahead.xz);
  vec3 side = level > .001 ? vec3(-ahead.z, 0., ahead.x) / level : vec3(1., 0., 0.);
  at -= forgeEye;
  return vec3(dot(at, side) * forgeLens.x, dot(at, cross(side, ahead)) * forgeLens.x, dot(at, ahead));
}
`;
export const blendFragmentPars = `flat varying vec2 vForgeFade; varying vec3 vForgeDot;\n`;
export const blendFragment = `if (vForgeFade.x > 0. || vForgeFade.y < 256.) {
  // Interleaved gradient noise in fixed point. Both materials and both eyes get the same
  // 8-bit threshold without a texture unit, including at negative coordinates.
  ivec2 cell = ivec2(floor(vForgeDot.xy / vForgeDot.z)) & 65535;
  int stripe = (cell.x * 4398 + cell.y * 383) & 65535;
  float threshold = float(((stripe * 13563) >> 16) & 255) + .5;
  if (threshold < vForgeFade.x || threshold > vForgeFade.y) discard;
}`;

/** For the sun's shadow of a coarser level: where a finer one stands in the same place, that one throws the shadow alone. One for each material, for its leaves' holes. */
const suns = new WeakMap<T.Material, T.MeshDepthMaterial>();
export const loneShadow = (material: T.Material) => {
  let sun = suns.get(material);
  if (sun) return sun;
  suns.set(material, sun = new T.MeshDepthMaterial());
  sun.onBeforeCompile = (shader) => {
    shader.vertexShader = "attribute vec3 forgeLevel;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nif (forgeLevel.x < 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }");
  };
  sun.customProgramCacheKey = () => "forge-lone-shadow";
  const gone = () => { material.removeEventListener("dispose", gone); sun.dispose(); suns.delete(material); };
  material.addEventListener("dispose", gone);
  return sun;
};
