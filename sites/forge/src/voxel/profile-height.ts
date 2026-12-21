// A distant sample is the same vertical cut as the 25 cm mesher. Keep
// horizontal projection (the expensive part for long strokes) outside the
// height search and never use this render-only proxy for walking or edits.
import { bedAt, cutBed } from "./basins.js";
import { foundations, gradeAt } from "./foundations.js";
import { applyProfile, hillsHeight, laterLift, profileColumn, profileSegments, sculptedBasin, strokeBox } from "./field.js";
import type { Recipe, Stroke } from "./recipe.js";

type Entry = { s: Stroke; box: ReturnType<typeof strokeBox> };
const profiles = new WeakMap<Recipe, Entry[]>();

export function profileHeight(r: Recipe, x: number, z: number, span: number) {
  let strokes = profiles.get(r);
  if (!strokes) {
    strokes = r.edits.filter(s => s.profile && !s.profile.pitchMm).map(s => ({s,box:strokeBox(s)}));
    profiles.set(r, strokes);
  }
  // Include the normal halo and endpoints of neighbouring edge segments.
  const margin = span * 1000 / 16;
  const local = strokes.filter(({box:b}) =>
    b[0] <= (x+span)*1000+margin && b[3] >= x*1000-margin &&
    b[2] <= (z+span)*1000+margin && b[5] >= z*1000-margin)
    // Long strokes may span the district, but only a few segments can
    // affect a patch. Retain their original indices for contact ties.
    .map(({s,box})=>({s,box,segments:s.pointsMm.length<8 ? undefined :
      profileSegments(s,x*1000-margin,z*1000-margin,span*1000+2*margin)}))
    .filter(entry=>entry.segments?.length!==0);
  const pads = foundations(r).filter(({box:b}) =>
    b[0] <= (x+span)*1000+margin && b[3] >= x*1000-margin &&
    b[2] <= (z+span)*1000+margin && b[5] >= z*1000-margin);
  const basin = sculptedBasin(r);
  const bed = basin && basin.minX<=(x+span)*1000+margin && basin.minX+250*basin.size>=x*1000-margin &&
    basin.minZ<=(z+span)*1000+margin && basin.minZ+250*basin.size>=z*1000-margin ? basin : undefined;
  if (!local.length && !pads.length && !bed) return (u:number,v:number) => hillsHeight(r,u,v);

  const active: {s:Stroke; lift:number; col:NonNullable<ReturnType<typeof profileColumn>>}[] = [];
  return (u:number,v:number) => {
    const base = hillsHeight(r,u,v);
    active.length = 0;
    for (const {s,box:b,segments} of local) {
      if (u<b[0] || u>b[3] || v<b[2] || v>b[5]) continue;
      const col = profileColumn(r,s,u,v,segments);
      if (col) active.push({s,col,lift:laterLift(r,s,u,v)});
    }
    const cut = bed ? bedAt(bed.cut,u,v) : 32767;
    const floor = bed?.fill ? bedAt(bed.fill,u,v,true) : 32767;
    if (!active.length && !pads.length && cut===32767) return base;
    const sample = (y:number) => {
      let f = Math.max(-32767,Math.min(32767,y-base));
      for (const {s,col,lift} of active) f=applyProfile(s,col,f,y-lift);
      if (pads.length) f=gradeAt(pads,f,u,y,v);
      return cutBed(f,y,cut,floor);
    };
    // Only profile-only edges reach this path. Match the original vertical grid.
    let lo = r.boundsMm[1], hi = r.boundsMm[4];
    while (hi-lo>250) {
      const mid=(hi+lo)/2;
      if (sample(mid)<0) lo=mid;
      else hi=mid;
    }
    const a=sample(lo), b=sample(hi);
    return a>=0?lo:b<0?hi:lo+250*a/(a-b);
  };
}
