/**
 * What a figure wears close by: weave and seams on cloth (character-cloth.ts), hair on fur (character-fur.ts). Both lie on the
 * figure as it was modelled, in metres, and are worked out once from its points. The figure's own file stays as it is.
 */
import type * as T from "three";
import type { ChrFigure, ChrLevel } from "./character-skin.js";

/** `sheets`: the walls' fine and close sheets (close-tiles.ts), shared. `hair`: one small sheet for all fur. */
export type ChrFine = { sheets?: T.DataArrayTexture; hair?: T.DataTexture; /** Layers of fur on the animal nearest to the eye: 6, or 3 where drawing is dear. */ skins?: number };

// Catalog palettes carry names even through the figure worker. GLB slots
// are arbitrary: infer only a rendering label, never rewrite the palette.
const labels=["plain","light","medium","deep","leather","wool","linen","fur","brass","flame","enamel"];
export function chrFinishId(m:ChrFigure["materials"][number]){
  const known=m?.name ? labels.indexOf(m.name.toLowerCase()) : -1;
  if(known>=0)return known;
  if(!m || (m.metalness??0)>.15 || (m.emissive??0)>0)return 0;
  const r=m.roughness??.7;
  if(r>=.89)return 5;
  if(r>=.845)return 7;
  if(r>=.76)return 6;
  if(r>=.44 && r<.515)return 4;
  if(r>=.515 && r<=.60)return r<.545 ? 3 : r<.555 ? 2 : 1;
  return 0;
}

/** Points that lie on each other: colour and finish split them. */
export function chrWeld({ position }: ChrLevel) {
  const seen = new Map<string, number>(), n = position.length / 3;
  return Uint32Array.from({ length: n }, (_, i) => {
    const key = [0, 1, 2].map((k) => Math.round(position[3 * i + k] * 2e4)).join();
    if (!seen.has(key)) seen.set(key, i);
    return seen.get(key)!;
  });
}
/** One direction for all points that lie on each other. */
export function chrSmooth(level: ChrLevel, weld: Uint32Array) {
  const sum = new Float32Array(level.normal.length);
  for (let i = 0; i < weld.length; i++) for (let k = 0; k < 3; k++) sum[3 * weld[i] + k] += level.normal[3 * i + k];
  const out = new Float32Array(sum.length);
  for (let i = 0; i < weld.length; i++) {
    const a = 3 * weld[i], l = Math.hypot(sum[a], sum[a + 1], sum[a + 2]) || 1;
    for (let k = 0; k < 3; k++) out[3 * i + k] = sum[a + k] / l;
  }
  return out;
}
/** The joint that holds a point most. */
export function chrHolder(level: ChrLevel, i: number) {
  let best = 4 * i;
  for (let k = best + 1; k < 4 * i + 4; k++) if (level.weight[k] > level.weight[best]) best = k;
  return level.joint[best];
}
/** 1 in a hollow, -1 on an edge, over about 4 cm. */
export function chrHollow(level: ChrLevel, weld: Uint32Array, normal: Float32Array) {
  const sum = new Float32Array(weld.length), count = new Float32Array(weld.length), p = level.position;
  for (let t = 0; t < level.index.length; t++) {
    const next = t % 3 === 2 ? t - 2 : t + 1;
    for (const [i, j] of [[level.index[t], level.index[next]], [level.index[next], level.index[t]]]) {
      const dx = p[3 * j] - p[3 * i], dy = p[3 * j + 1] - p[3 * i + 1], dz = p[3 * j + 2] - p[3 * i + 2], d = dx * dx + dy * dy + dz * dz;
      if (d < 1e-8) continue;
      sum[weld[i]] += (dx * normal[3 * i] + dy * normal[3 * i + 1] + dz * normal[3 * i + 2]) / Math.max(d, 1e-4);
      count[weld[i]]++;
    }
  }
  return Float32Array.from(weld, (w) => Math.max(-1, Math.min(1, (0.04 * sum[w]) / Math.max(1, count[w]) + 0.12)));
}

/**
 * The level with `size` more numbers at each corner. `of` gets a triangle's three points and gives the numbers for each: a round
 * thing's two ends meet somewhere, and a point there has other numbers for each side. No answer leaves the triangle out.
 */
export function chrCorners(level: ChrLevel, size: number, of: (t: number, points: readonly [number, number, number]) => readonly (readonly number[])[] | undefined) {
  const from: number[] = [], extra: number[] = [], index: number[] = [], seen = new Map<string, number>();
  for (let t = 0; t < level.index.length; t += 3) {
    const points = [level.index[t], level.index[t + 1], level.index[t + 2]] as const, all = of(t / 3, points);
    if (!all) continue;
    for (let c = 0; c < 3; c++) {
      const key = points[c] + ":" + all[c].map((v) => v.toFixed(5)).join();
      let slot = seen.get(key);
      if (slot === undefined) {
        slot = from.push(points[c]) - 1;
        extra.push(...all[c]);
        seen.set(key, slot);
      }
      index.push(slot);
    }
  }
  if (extra.length !== from.length * size) throw Error("Give " + size + " numbers for each corner.");
  const pick = <A extends Float32Array | Uint8Array>(a: A, n: number) => {
    const out = new (a.constructor as new (n: number) => A)(from.length * n);
    for (let i = 0; i < from.length; i++) for (let k = 0; k < n; k++) out[n * i + k] = a[n * from[i] + k];
    return out;
  };
  return {
    level: {
      position: pick(level.position, 3), normal: pick(level.normal, 3), color: pick(level.color, 3), surface: pick(level.surface, 1),
      joint: pick(level.joint, 4), weight: pick(level.weight, 4), index: from.length < 65536 ? new Uint16Array(index) : new Uint32Array(index),
    } satisfies ChrLevel,
    extra: new Float32Array(extra),
    from,
  };
}
/** Angles of one triangle, none of them more than half a turn from the first. */
export const chrTurns = (a: number[]) => a.map((v) => v + 2 * Math.PI * Math.round((a[0] - v) / (2 * Math.PI)));

/** How the surface leans by `slope` (rise per metre along the two directions of `at`). */
export const chrLean = `
vec3 chrLean(vec3 n,vec2 at,vec2 slope){
  vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),a=cross(py,n),b=cross(n,px);
  vec2 ux=dFdx(at),uy=dFdy(at);
  vec3 u=a*ux.x+b*uy.x,v=a*ux.y+b*uy.y;
  float most=max(dot(u,u),dot(v,v));
  return most<=0.?n:normalize(n-(u*slope.x+v*slope.y)*inversesqrt(most));
}
`;
