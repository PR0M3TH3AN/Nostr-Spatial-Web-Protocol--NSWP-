// A sea that rolls: several waves from large to small, that feel the bottom, close up as they come in, break, and run up the
// beach. The page works out the same height as the graphics card, from the same numbers, so that things can float on it.
import { MathUtils, Vector4, type Vector2 } from "three";
import type { Coast } from "./coast.js";
import type { Waves } from "./environment.js";

export const SWELLS = 6;
const turn = 2 * Math.PI;
// Length and height against the largest wave, and how far each comes from the side, in degrees. No length fits into another.
const family = [[1, 0.42, 0], [0.69, 0.25, 23], [0.47, 0.16, -34], [0.33, 0.1, 51], [0.24, 0.065, -62], [0.175, 0.045, 11]] as const;
export type Sea = {
  /** For each wave: how many turns a metre holds along x and z, its height, and where it is in its turn now. */
  swells: Vector4[];
  /** Waves near the shore: height, distance from one to the next, where they are now, and where the slow changes are. */
  surf: Vector4;
};
export const newSea = (): Sea => ({ swells: Array.from({ length: SWELLS }, () => new Vector4()), surf: new Vector4() });
/** Where every wave is at this time, in seconds. Real time, so everyone in a room sees the same sea. */
export function seaAt(seconds: number, w: Waves, surf: number, heading: Vector2, out: Sea) {
  const height = w.height / 1000, pace = w.speed / 85, side = Math.atan2(heading.y, heading.x), part = (v: number) => turn * (v - Math.floor(v));
  family.forEach(([length, tall, off], i) => {
    const k = turn / (w.size * length), a = side + (off * Math.PI) / 180;
    // Long waves outrun short ones, as in deep water. More noise gives the small ones more of the height.
    const share = i ? tall * (0.6 + w.noise / 125) : tall;
    out.swells[i].set(Math.cos(a) * k, Math.sin(a) * k, height * share, part((Math.sqrt(9.81 * k) * pace * seconds) / turn));
  });
  const apart = Math.max(5, w.size * 0.75);
  out.surf.set((surf / 100) * Math.min(1.2, 0.25 + height * 1.5), apart, part((seconds * pace * 1.1) / Math.sqrt(apart)), part(seconds * pace * 0.011));
  return out;
}
const smooth = (a: number, b: number, v: number) => MathUtils.smoothstep(v, a, b);
/** Pulls the crests together and leaves the troughs wide: 0 in the middle, up to 1 at a crest. */
const crest = (phase: number) => { const s = 0.5 + 0.5 * Math.sin(phase); return s * s * 1.6 - 0.6; };
/** A wave that comes in: steep in front, long behind. `u` runs from 0 at the front to 1 at the next front. */
const breaker = (u: number) => (u < 0.14 ? smooth(0, 0.14, u) : ((1 - u) / 0.86) ** 2);
/** `depth` is the still water's, negative on land. `away` is the distance to land. All in metres. */
export function seaHeight(x: number, z: number, depth: number, away: number, sea: Sea) {
  let open = 0;
  for (const s of sea.swells) open += s.z * crest(x * s.x + z * s.y - s.w) * smooth(0, 1, (depth * Math.hypot(s.x, s.y)) / 1.3);
  const h = sea.surf.x;
  if (h <= 0 || away > 30) return open;
  const { set, u } = shoreWave(x, z, away, sea.surf);
  return open + shoreRise(depth, away, h * set) * breaker(u);
}
/** Which wave of the surf this is: how strong, and how long ago its front passed. */
export function shoreWave(x: number, z: number, away: number, surf: Vector4) {
  const a = Math.sin(x * 0.071 + z * 0.043 + surf.w * 3), b = Math.sin(z * 0.067 - x * 0.039 - surf.w * 2);
  // They close up as they slow down over the shallows.
  const turns = (1.9 * Math.sqrt(away + 1.5) * Math.sqrt(8 / surf.y)) + (surf.z + 0.9 * a + 0.7 * b) / turn;
  return { set: 0.72 + 0.28 * Math.sin(x * 0.11 - z * 0.087 + surf.w * 5 + b), u: turns - Math.floor(turns) };
}
/** A wave can't stand taller than the water under it allows. What is left of it runs up the beach. */
export function shoreRise(depth: number, away: number, h: number) {
  return Math.min(h * (1 - smooth(9, 30, away)), 0.62 * Math.max(0, depth) + 0.3 * h);
}
/** The still water's depth and the distance to land at a point, read the way the graphics card reads them. */
export function shoreAt(coast: Coast, x: number, z: number, span: number, endless: boolean) {
  const n = coast.side, u = (x / span + 0.5) * n - 0.5, v = (z / span + 0.5) * n - 0.5;
  const i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, clamp = (k: number) => Math.min(n - 1, Math.max(0, k));
  const l = clamp(i), r = clamp(i + 1), top = clamp(j) * n, low = clamp(j + 1) * n, d = coast.far;
  const read = (c: number) => ((d[2 * (l + top) + c] * (1 - s) + d[2 * (r + top) + c] * s) * (1 - t) + (d[2 * (l + low) + c] * (1 - s) + d[2 * (r + low) + c] * s) * t) / 255;
  const out = endless ? smooth(0, 5, Math.max(Math.abs(x), Math.abs(z)) - span / 2) : 0;
  return { depth: MathUtils.lerp(read(0), 1, out) * 10 - 2, away: MathUtils.lerp(read(1), 1, out) * 32 };
}
export const seaGLSL = `
      uniform vec4 swells[${SWELLS}];
      uniform vec4 surf;
      uniform sampler2D shoreFar;
      uniform float waterSpan;
      uniform bool ocean;
      vec2 shoreAt(vec2 at){
        vec2 s=texture2D(shoreFar,at/waterSpan+.5).rg;
        if(ocean)s=mix(s,vec2(1.),smoothstep(0.,5.,max(abs(at.x),abs(at.y))-waterSpan*.5));
        return vec2(s.x*10.-2.,s.y*32.);
      }
      vec2 shoreWave(vec2 at,float away){
        float a=sin(at.x*.071+at.y*.043+surf.w*3.),b=sin(at.y*.067-at.x*.039-surf.w*2.);
        float turns=1.9*sqrt(away+1.5)*sqrt(8./surf.y)+(surf.z+.9*a+.7*b)/6.2831853;
        return vec2(.72+.28*sin(at.x*.11-at.y*.087+surf.w*5.+b),fract(turns));
      }
      float shoreRise(float depth,float away,float h){
        return min(h*(1.-smoothstep(9.,30.,away)),.62*max(0.,depth)+.3*h);
      }
      // The cell is how far apart the points stand here. A wave too short for them is left out before it turns into noise.
      float seaHeight(vec2 at,vec2 shore,float cell){
        float open=0.;
        for(int i=0;i<${SWELLS};i++){
          vec4 w=swells[i];
          float s=.5+.5*sin(dot(at,w.xy)-w.w);
          float k=length(w.xy);
          open+=w.z*(s*s*1.6-.6)*smoothstep(0.,1.,shore.x*k/1.3)*(1.-smoothstep(1.2,2.4,k*cell));
        }
        if(surf.x<=0.||shore.y>30.)return open;
        vec2 wave=shoreWave(at,shore.y);
        float back=(1.-wave.y)/.86;
        return open+shoreRise(shore.x,shore.y,surf.x*wave.x)*(wave.y<.14?smoothstep(0.,.14,wave.y):back*back);
      }`;
