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
  /** The shape of a crest: how much of s, s² and s⁴, and what to take off so that the water keeps its level. */
  crest: Vector4;
  /** For each wave, how far it moves the water sideways toward its crests, against its height. All 0 up to 50 percent steep. */
  pull: { value: number[] };
};
/** The water gathers a little in front of the crest, by so much of a turn (in radians): the wave leans the way it goes. */
export const LEAN = 0.4;
/**
 * What makes a crest sharp is water gathered under it. If all waves together gather it by 1, the sheet folds over itself.
 * So each has its share of less than that, the long ones most of it, since theirs are the crests one sees. And no wave
 * moves the water further than so many times its height.
 */
export const GATHER = [0.5, 0.22, 0.08, 0.03, 0.01, 0] as const, FURTHEST = 6;
export const newSea = (): Sea => ({ swells: Array.from({ length: SWELLS }, () => new Vector4()), surf: new Vector4(), crest: crestShape(50, new Vector4()), pull: { value: Array(SWELLS).fill(0) } });
/** From round (0) over the sea's own shape (50) to sharp (100). Each is 1 at the top and 0 on the whole. */
export function crestShape(steep: number, out: Vector4) {
  const q = steep / 50, a = Math.max(0, 1 - q), c = Math.max(0, q - 1), b = 1 - a - c;
  const mean = a * 0.5 + b * 0.375 + c * (35 / 128), whole = 1 / (1 - mean);
  return out.set(a * whole, b * whole, c * whole, mean * whole);
}
/** Where every wave is at this time, in seconds. Real time, so everyone in a room sees the same sea. */
export function seaAt(seconds: number, w: Waves, surf: number, heading: Vector2, out: Sea, steep = 50) {
  const height = w.height / 1000, pace = w.speed / 85, side = Math.atan2(heading.y, heading.x), part = (v: number) => turn * (v - Math.floor(v));
  const sharp = Math.max(0, steep / 50 - 1);
  family.forEach(([length, tall, off], i) => {
    const k = turn / (w.size * length), a = side + (off * Math.PI) / 180;
    // Long waves outrun short ones, as in deep water. More noise gives the small ones more of the height.
    const share = i ? tall * (0.6 + w.noise / 125) : tall;
    out.swells[i].set(Math.cos(a) * k, Math.sin(a) * k, height * share, part((Math.sqrt(9.81 * k) * pace * seconds) / turn));
    out.pull.value[i] = height && sharp * Math.min(FURTHEST, GATHER[i] / (height * share * k));
  });
  crestShape(steep, out.crest);
  const apart = Math.max(5, w.size * 0.75);
  out.surf.set((surf / 100) * Math.min(1.2, 0.25 + height * 1.5), apart, part((seconds * pace * 1.1) / Math.sqrt(apart)), part(seconds * pace * 0.011));
  return out;
}
const smooth = (a: number, b: number, v: number) => MathUtils.smoothstep(v, a, b);
/** Pulls the crests together and leaves the troughs wide: 0 in the middle, up to 1 at a crest. */
const crest = (phase: number, c: Vector4) => { const s = 0.5 + 0.5 * Math.sin(phase); return s * (c.x + s * (c.y + s * s * c.z)) - c.w; };
/** A wave that comes in: steep in front, long behind. `u` runs from 0 at the front to 1 at the next front. */
const breaker = (u: number, front: number) => (u < front ? smooth(0, front, u) : ((1 - u) / (1 - front)) ** 2);
/** How far apart the points of the sheet stand near the viewer, in metres. What floats is worked out as if it were there. */
export const FINEST = 0.5;
/**
 * How much of a wave its front takes, and how much of its height is left. A front narrower than the points that draw it
 * would come out as teeth and steps, so it is as wide as they can show; a wave they can't show at all lies down.
 */
export function shoreFront(away: number, apart: number, cell: number) {
  const part = cell / (1.05 * Math.sqrt((away + 4) * (apart / 8)));
  return { front: MathUtils.clamp(1.5 * part, 0.14, 0.5), left: 1 - smooth(0.24, 0.5, part) };
}
/** How much of a wave is left over this depth, and between points that stand this far apart. */
const stands = (s: Vector4, k: number, depth: number) => s.z * smooth(0, 1, (depth * k) / 1.3) * (1 - smooth(0.9, 1.8, k * FINEST));
/** `depth` is the still water's, negative on land. `away` is the distance to land. All in metres. */
export function seaHeight(x: number, z: number, depth: number, away: number, sea: Sea) {
  return swellHeight(x, z, depth, sea) + surfHeight(x, z, depth, away, sea);
}
/** The long waves alone, at the place where the water would rest. */
export function swellHeight(x: number, z: number, depth: number, sea: Sea) {
  let open = 0;
  for (const s of sea.swells) open += crest(x * s.x + z * s.y - s.w, sea.crest) * stands(s, Math.hypot(s.x, s.y), depth);
  return open;
}
/**
 * Where the water that stands at this place now would rest. The sheet knows where it moves each of its points; what floats
 * asks the other way round. `look` tells the depth at a place, and how much of the pull is left there.
 */
export function restAt(x: number, z: number, sea: Sea, look: (x: number, z: number) => { depth: number; pull: number }) {
  let a = x, b = z;
  for (let round = 0; sea.pull.value[0] && round < 6; round++) {
    const { depth, pull } = look(a, b);
    let dx = 0, dz = 0, xx = 1, zz = 1, xz = 0;
    for (const [i, s] of sea.swells.entries()) {
      const k = Math.hypot(s.x, s.y), q = (sea.pull.value[i] * pull * stands(s, k, depth)) / k, phase = a * s.x + b * s.y - s.w - LEAN, c = q * Math.cos(phase), v = q * Math.sin(phase);
      dx += c * s.x; dz += c * s.y; xx -= v * s.x * s.x; zz -= v * s.y * s.y; xz -= v * s.x * s.y;
    }
    const offX = x - a - dx, offZ = z - b - dz, whole = xx * zz - xz * xz;
    if (Math.abs(offX) + Math.abs(offZ) < 0.002) break;
    a += (offX * zz - offZ * xz) / whole; b += (offZ * xx - offX * xz) / whole;
  }
  return { x: a, z: b };
}
/** The waves that come in, at the place where they are seen: they are not pulled. */
export function surfHeight(x: number, z: number, depth: number, away: number, sea: Sea) {
  const h = sea.surf.x;
  if (h <= 0 || away > 30) return 0;
  const { set, u } = shoreWave(x, z, away, sea.surf);
  const { front, left } = shoreFront(away, sea.surf.y, FINEST);
  return shoreRise(depth, away, h * set) * left * breaker(u, front);
}
/** Which wave of the surf this is: how strong, and how long ago its front passed. */
export function shoreWave(x: number, z: number, away: number, surf: Vector4) {
  const a = Math.sin(x * 0.071 + z * 0.043 + surf.w * 3), b = Math.sin(z * 0.067 - x * 0.039 - surf.w * 2);
  // They close up as they slow down over the shallows.
  const turns = (1.9 * Math.sqrt(away + 4) * Math.sqrt(8 / surf.y)) + (surf.z + 0.9 * a + 0.7 * b) / turn;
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
  const l = clamp(i), r = clamp(i + 1), top = clamp(j) * n, low = clamp(j + 1) * n, d = coast.data;
  const read = (c: number) => ((d[4 * (l + top) + c] * (1 - s) + d[4 * (r + top) + c] * s) * (1 - t) + (d[4 * (l + low) + c] * (1 - s) + d[4 * (r + low) + c] * s) * t) / 255;
  const out = endless ? Math.max(Math.abs(x), Math.abs(z)) - span / 2 : 0, depth = read(2), away = read(3);
  if (out <= 0) return { depth: depth * 10 - 2, away: away * 32 };
  // Outside the map there is no land. The bottom falls away from where the map left it, over 30 metres.
  return { depth: MathUtils.lerp(Math.max(depth, 0.25), 1, smooth(0, 30, out)) * 10 - 2, away: Math.min(1, away + out / 32) * 32 };
}
export const seaGLSL = `
      uniform vec4 swells[${SWELLS}];
      uniform vec4 surf,crest;
      uniform float pull[${SWELLS}];
      uniform sampler2D shoreFar;
      uniform float waterSpan;
      uniform bool ocean;
      vec2 shoreAt(vec2 at){
        vec2 s=texture2D(shoreFar,at/waterSpan+.5).ba;
        float outside=max(abs(at.x),abs(at.y))-waterSpan*.5;
        if(ocean&&outside>0.)s=vec2(mix(max(s.x,.25),1.,smoothstep(0.,30.,outside)),min(1.,s.y+outside/32.));
        return vec2(s.x*10.-2.,s.y*32.);
      }
      vec2 shoreWave(vec2 at,float away){
        float a=sin(at.x*.071+at.y*.043+surf.w*3.),b=sin(at.y*.067-at.x*.039-surf.w*2.);
        float turns=1.9*sqrt(away+4.)*sqrt(8./surf.y)+(surf.z+.9*a+.7*b)/6.2831853;
        return vec2(.72+.28*sin(at.x*.11-at.y*.087+surf.w*5.+b),fract(turns));
      }
      vec2 shoreFront(float away,float cell){
        float part=cell/(1.05*sqrt((away+4.)*(surf.y/8.)));
        return vec2(clamp(1.5*part,.14,.5),1.-smoothstep(.24,.5,part));
      }
      float shoreRise(float depth,float away,float h){
        return min(h*(1.-smoothstep(9.,30.,away)),.62*max(0.,depth)+.3*h);
      }
      // The cell is how far apart the points stand here. A wave too short for them is left out before it turns into noise.
      float seaSurf(vec2 at,vec2 shore,float cell){
        if(surf.x<=0.||shore.y>30.)return 0.;
        vec2 wave=shoreWave(at,shore.y),front=shoreFront(shore.y,cell);
        float back=(1.-wave.y)/(1.-front.x);
        return shoreRise(shore.x,shore.y,surf.x*wave.x)*front.y*(wave.y<front.x?smoothstep(0.,front.x,wave.y):back*back);
      }
      float seaHeight(vec2 at,vec2 shore,float cell){
        float open=0.;
        for(int i=0;i<${SWELLS};i++){
          vec4 w=swells[i];
          float s=.5+.5*sin(dot(at,w.xy)-w.w);
          float k=length(w.xy);
          open+=w.z*(s*(crest.x+s*(crest.y+s*s*crest.z))-crest.w)*smoothstep(0.,1.,shore.x*k/1.3)*(1.-smoothstep(.9,1.8,k*cell));
        }
        return open+seaSurf(at,shore,cell);
      }
      // The same with the water gathered under its crests: how far this point moves, and in the middle how high it stands.
      vec3 seaPoint(vec2 at,float cell,float much){
        float depth=shoreAt(at).x;
        vec3 to=vec3(0.);
        for(int i=0;i<${SWELLS};i++){
          vec4 w=swells[i];
          float turned=dot(at,w.xy)-w.w,s=.5+.5*sin(turned),k=length(w.xy);
          float high=w.z*smoothstep(0.,1.,depth*k/1.3)*(1.-smoothstep(.9,1.8,k*cell));
          to.y+=high*(s*(crest.x+s*(crest.y+s*s*crest.z))-crest.w);
          to.xz+=w.xy*(high*pull[i]*much*cos(turned-${LEAN})/k);
        }
        // The waves that come in stay where the foam looks for them.
        to.y+=seaSurf(at+to.xz,shoreAt(at+to.xz),cell);
        return to;
      }`;
