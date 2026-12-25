// A distant sample is the same vertical cut as the 25 cm mesher. Keep
// horizontal projection (the expensive part for long strokes) outside the
// height search and never use this render-only proxy for walking or edits.
import { bedAt, cutBed } from "./basins.js";
import { foundations, gradeAt } from "./foundations.js";
import { columnFrom, hillsHeight, laterLift, sculptedBasin, strokeBox, verticalReach, type Waves } from "./field.js";
import { pathContact } from "./path-contact.js";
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
    // Long strokes may span the district, but only a few segments can affect a patch.
    .map(({s,box})=>({s,box,near:pathContact(s,x*1000-margin,z*1000-margin,span*1000+2*margin)!,
      reach:verticalReach(s),blend:s.op==="smooth"||s.profile!.curve==="level"}))
    .filter(entry=>entry.near);
  const pads = foundations(r).filter(({box:b}) =>
    b[0] <= (x+span)*1000+margin && b[3] >= x*1000-margin &&
    b[2] <= (z+span)*1000+margin && b[5] >= z*1000-margin);
  const basin = sculptedBasin(r);
  const bed = basin && basin.minX<=(x+span)*1000+margin && basin.minX+250*basin.size>=x*1000-margin &&
    basin.minZ<=(z+span)*1000+margin && basin.minZ+250*basin.size>=z*1000-margin ? basin : undefined;
  if (!local.length && !pads.length && !bed) return (u:number,v:number) => hillsHeight(r,u,v);

  // The strokes that touch one column, five numbers each: how far they are lifted, their target, weight, change and reach.
  const active = new Float64Array(local.length*5), waves: Waves = {size:-1,x:0,z:0,warp:0,wide:0,grain:0};
  return (u:number,v:number) => {
    const base = hillsHeight(r,u,v);
    let end = 0, low = Infinity, high = -Infinity;
    for (const {s,box:b,near,reach,blend} of local) {
      if (u<b[0] || u>b[3] || v<b[2] || v>b[5]) continue;
      const hit = near(u,v), col = hit && columnFrom(r,s,hit,u,v,waves);
      if (!col) continue;
      const lift = laterLift(r,s,u,v), at = col.target+lift;
      active[end]=lift; active[end+1]=col.target; active[end+2]=col.weight;
      active[end+3]=blend?NaN:col.delta; active[end+4]=reach;
      end += 5;
      low = Math.min(low,at-reach-1); high = Math.max(high,at+reach+1);
    }
    const cut = bed ? bedAt(bed.cut,u,v) : 32767;
    const floor = bed?.fill ? bedAt(bed.fill,u,v,true) : 32767;
    if (!end && !pads.length && cut===32767) return base;
    const sample = (y:number) => {
      let f = Math.max(-32767,Math.min(32767,y-base));
      // `applyProfile`, stroke after stroke. Beyond the reach of all of them nothing changes.
      if (y>low && y<high) for (let i=0; i<end; i+=5) {
        const dy = y-active[i]!-active[i+1]!, reach = Math.max(Math.abs(dy),Math.abs(dy-f)), far = active[i+4]!;
        if (reach>=far) continue;
        const t = Math.min(1,2-2*reach/far), w = active[i+2]!*(t*t*(3-2*t));
        if (!w) continue;
        const delta = active[i+3]!;
        f = Math.max(-32767,Math.min(32767,Math.round(f+w*(delta===delta?delta:dy-f))));
      }
      if (pads.length) f=gradeAt(pads,f,u,y,v);
      return cutBed(f,y,cut,floor);
    };
    // Only profile-only edges reach this path. Match the original vertical grid.
    let lo = r.boundsMm[1], hi = r.boundsMm[4], a = NaN, b = NaN;
    while (hi-lo>250) {
      const mid=(hi+lo)/2, f=sample(mid);
      if (f<0) { lo=mid; a=f; }
      else { hi=mid; b=f; }
    }
    // The search has already been at both, unless it never moved one of them.
    if (a!==a) a=sample(lo);
    if (b!==b) b=sample(hi);
    return a>=0?lo:b<0?hi:lo+250*a/(a-b);
  };
}
