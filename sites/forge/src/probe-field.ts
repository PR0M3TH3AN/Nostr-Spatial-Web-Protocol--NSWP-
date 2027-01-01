// The bounced light around whoever looks: two grids of places in the air, the wide one four times as coarse. Each place keeps six
// lobes, one a direction, and how far it can see along the axes. Both lie one behind the other in one picture, as a room's own field
// does (room-radiance.ts). Every place lies on a lattice that stands still in the world, so a grid that goes along with somebody
// says the same of the same spot as before.
import { x10Try } from "./address.js";
import { renderDefaults } from "./render-defaults.js";
import type { Point as PlanPoint } from "./voxel/outline.js";
import type { Frame } from "./voxel/frame.js";
import type { RoomSky } from "./room-depth.js";
import type { RGB } from "./probe-grid.js";
import type { RoomGlass } from "./room-glass.js";

export const across = 16, high = 8, sites = across * across * high, slabs = 7;
/** The coarse grid's step against the fine one's. */
export const coarse = 4;
/**
 * How finely a place's sight is told, in parts of a step. 31 says that nothing stands within it. It has to go beyond a step and a quarter,
 * as far off as the last spot that asks: when it ended sooner, a place dropped out at once at the edge of a cell, and one saw the cell on the wall.
 */
export const sight = 24;
export type Point = readonly [number, number, number];
/** Where the middle of each grid is, on its own lattice, and the fine one's step in metres. */
export type Field = { pitch: number; near: Point; far: Point };
export type Source = { x: number; y: number; z: number; rgb: RGB; range: number; cone?: number };
/** What falls on the world, beside its walls: all that a place's light is reckoned from. */
export type Light = { sun: RGB; axis: RGB; sky: RGB; terrain: RGB; lamps: Source[]; /** Stained panes. */ glass?: RoomGlass;
  /** The sky and the land as one sees them from under a roof. */ day?: RoomSky };
/** The roofed volumes that lose outdoor sky in Shade.cover, in plan millimetres. */
export type ProbeRoom = {
  x: number; y: number; z: number; w: number; h: number; d: number;
  frame?: Frame; rim?: PlanPoint[];
};
/** `heights`: the ground under each column of either grid, NaN where nobody knows. `walls`: only when they are others than last time. */
export type ProbeJob = { probes: Field; id: number; heights: Float32Array; light: Light; walls?: Float32Array; rooms?: readonly ProbeRoom[] };
export type ProbeAnswer = { id: number; data: Uint8Array; live: number; fresh: number; workerMs: number };
/** Numbers a wall takes: its middle, its halves, its turn and its colour. */
export const wallSize = 11;

const on = (v: number, p: number) => Math.round(v / p) * p;
export const fieldAt = (x: number, y: number, z: number, pitch: number): Field =>
  ({ pitch, near: [on(x, pitch), on(y, pitch), on(z, pitch)], far: [on(x, coarse * pitch), on(y, coarse * pitch), on(z, coarse * pitch)] });
export const stepOf = (f: Field, level: number) => f.pitch * (level ? coarse : 1);
/** Where a place is, in recipe metres. */
export function siteAt(f: Field, level: number, i: number): [number, number, number] {
  const at = level ? f.far : f.near, p = stepOf(f, level);
  return [at[0] + p * (i % across - (across - 1) / 2), at[1] + p * (Math.floor(i / across) % high - (high - 1) / 2), at[2] + p * (Math.floor(i / (across * high)) - (across - 1) / 2)];
}
/** The column of a place, for its ground. */
export const columnOf = (level: number, i: number) => level * across * across + i % across + across * Math.floor(i / (across * high));
/** Where a lobe of a place begins in the picture. Lobe 6 holds its sight. */
export const byteOf = (level: number, lobe: number, i: number) => 4 * ((level * slabs + lobe) * sites + i);
export const bytes = 4 * 2 * slabs * sites;
/** Nothing found: the light stays as it is without. */
export function neutral(data = new Uint8Array(bytes)) {
  for (let level = 0; level < 2; level++) for (let k = byteOf(level, 0, 0); k < byteOf(level, 6, 0); k += 4) { data[k] = data[k + 1] = data[k + 2] = 0; data[k + 3] = 255; }
  return data;
}

/**
 * What the places of `old` say of the same spots, as `next` begins with it. A place that `old` hasn't takes the coarse grid's word.
 * `data`: `next`'s own, of which only the sight is kept.
 */
export function carryOver(old: Field, was: Uint8Array, next: Field, data: Uint8Array) {
  const from = (level: number, p: Point): number => {
    const at = level ? old.far : old.near, step = stepOf(old, level);
    const i = Math.round((p[0] - at[0]) / step + (across - 1) / 2), j = Math.round((p[1] - at[1]) / step + (high - 1) / 2), k = Math.round((p[2] - at[2]) / step + (across - 1) / 2);
    if (i < 0 || j < 0 || k < 0 || i >= across || j >= high || k >= across) return -1;
    const site = i + across * (j + high * k), s = byteOf(level, 6, site);
    // Two top bits are marks for the cell, not sight (ProbeSolver.clear): a place in the soil has them too.
    return was[s] || was[s + 1]! & 127 || was[s + 2] || was[s + 3]! & 127 ? site : -1;
  };
  for (let level = 0; level < 2; level++) for (let i = 0; i < sites; i++) {
    const p = siteAt(next, level, i);
    let l = level, site = from(level, p);
    if (site < 0) site = from(l = 1 - level, p);
    for (let lobe = 0; lobe < 6; lobe++) {
      const to = byteOf(level, lobe, i), k = byteOf(l, lobe, site);
      for (let c = 0; c < 4; c++) data[to + c] = site < 0 ? c === 3 ? 255 : 0 : was[k + c]!;
    }
  }
  return data;
}

// Comes after air-volume.ts's part. Weigh the eight places around a spot by how near they are and whether they see it, and share out what is left. So a wall's far side
// says nothing, and no whole cell goes out at once.
export function probeProgram(exactAxes:boolean){
  // Squared components are nonnegative. Skip only a zero term, never
  // approximate a direction or reassociate the three contributions.
  // Both samplers use explicit level zero, even on a divergent edge.
  const lobes=(read:string)=>["x","y","z"].map(axis=>{
    const term=`${read},side.${axis})*axes.${axis}`;
    return exactAxes?`(axes.${axis}>0.?${term}:vec4(0.))`:term;
  }).join("+");
  return `
uniform vec4 fgProbeNear,fgProbeFar,fgProbeEye;
// near: a spot this near to a wall, in steps, is still on this side of it. Without it every corner had a dark seam, as wide as the sight was rounded.
vec3 fgProbeWeight(ivec4 b,vec3 delta,vec3 offset,float near){
  int pos=b.x+256*b.y,neg=b.z+256*b.w;
  vec3 v=delta-offset;
  ivec3 word=ivec3(v.x<0.?neg:pos,v.y<0.?neg:pos,v.z<0.?neg:pos);
  vec3 reach=vec3((word>>ivec3(0,5,10))&ivec3(31))/${sight}.;
  return (1.-abs(delta))*smoothstep(0.,.06,reach-abs(v)+near);
}
// rgb: what comes back from there. a: how much of the open sky and land is left. share: how sure.
vec4 fgProbeField(vec3 p,vec3 n,vec4 grid,int page,out float share){
  const vec3 dims=vec3(${across}.,${high}.,${across}.);
  vec3 offset=n*.25,g=(p-grid.xyz)/grid.w+offset+dims*.5-.5;
  share=0.;
  if(any(lessThan(g,vec3(0.)))||any(greaterThanEqual(g,dims-1.)))return vec4(0.,0.,0.,1.);
  ivec3 cell=ivec3(floor(g));
  vec3 f=fract(g),axes=n*n;
  ivec3 side=ivec3(n.x>=0.?0:1,n.y>=0.?2:3,n.z>=0.?4:5)+page*${slabs};
  ivec4 first=ivec4(round(fgProbeAt(cell,page*${slabs}+6)*255.));
  // All eight have found nothing: the light stays as it is.
  if(first.w>=128){share=1.;return vec4(0.,0.,0.,1.);}
  vec4 sum=vec4(0.);
  if(first.y>=128){
    sum=${lobes("fgProbeSmooth(g")};
    share=1.;
  }else{
    for(int i=0;i<8;i++){
      ivec3 o=ivec3(i&1,(i>>1)&1,i>>2),site=cell+o;
      vec3 w=fgProbeWeight(i==0?first:ivec4(round(fgProbeAt(site,page*${slabs}+6)*255.)),f-vec3(o),offset,.09/grid.w);
      float weight=w.x*w.y*w.z;
      if(weight<=0.)continue;
      share+=weight;
      sum+=weight*(${lobes("fgProbeAt(site")});
    }
    sum/=max(share,.0001);
    share=smoothstep(0.,.12,share);
  }
  return vec4(sum.rgb*sum.rgb,sum.a);
}
// Both grids thin out around a point that goes along smoothly, not around their own middles, which go in steps.
float fgProbeFade(vec3 p,float pitch,vec4 across_){
  vec3 d=abs(p-fgProbeEye.xyz)/pitch;
  return (1.-smoothstep(across_.x,across_.y,max(d.x,d.z)))*(1.-smoothstep(across_.z,across_.w,d.y));
}
vec4 fgProbeLight(vec3 p,vec3 n){
  vec4 seen=vec4(0.,0.,0.,1.);
  float share,near=fgProbeFade(p,fgProbeNear.w,vec4(4.3,6.,1.7,2.6));
  vec4 fine=near>0.?fgProbeField(p,n,fgProbeNear,0,share):vec4(0.);
  near=near>0.?near*share:0.;
  if(near<1.){
    float wide=fgProbeFade(p,fgProbeFar.w,vec4(4.6,6.3,1.8,2.7));
    if(wide>0.){vec4 far=fgProbeField(p,n,fgProbeFar,1,share);seen=mix(seen,far,wide*share);}
  }
  return mix(seen,fine,near);
}
`;
}
// Select once before the first material compiles. No extra texture,
// per-draw uniform or alternate program in the normal path.
export let probePars=probeProgram(renderDefaults.probeAxes||x10Try&&typeof location!=="undefined"&&
  new URLSearchParams(location.search).get("probeAxes")==="exact");
export function selectProbeAxes(exactAxes:boolean){probePars=probeProgram(exactAxes);}

/** `p` and `n`: a spot a hand's breadth off the surface, and the way it faces, in recipe metres. */
export const probeChunk = (p: string, n: string, spill: string, finished = false) => `
if(fgProbeEye.w>0.${finished ? " && !(fgPlaceHit && fgPlaceK<8 && fgRoomFade>=1. && fgProbeEye.w==1.)" : ""}){
  vec4 fgSeen=fgProbeLight(${p},${n});
  vec3 fgBack=fgSeen.rgb*diffuseColor.rgb*openness;
  reflectedLight.indirectDiffuse*=1.-daylight*.55*(1.-fgSeen.a);
  reflectedLight.indirectDiffuse+=fgBack;
  ${spill}
  if(fgProbeEye.w>3.5)reflectedLight.indirectDiffuse=vec3(0.);
  else if(fgProbeEye.w>2.5){reflectedLight.indirectDiffuse=fgBack;reflectedLight.directDiffuse=vec3(0.);}
  else if(fgProbeEye.w>1.5){
    reflectedLight.indirectDiffuse=mix(vec3(.045),mix(vec3(.9,.29,.05),vec3(.025,.72,.42),fgProbeFade(${p},fgProbeNear.w,vec4(4.3,6.,1.7,2.6))),fgProbeFade(${p},fgProbeFar.w,vec4(4.6,6.3,1.8,2.7)));
    reflectedLight.directDiffuse=vec3(0.);
  }
}
`;
