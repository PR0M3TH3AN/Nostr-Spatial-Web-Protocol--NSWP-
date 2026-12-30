// A distant sample is the same vertical cut as the 25 cm mesher. Keep
// horizontal projection (the expensive part for long strokes) outside the
// height search and never use this render-only proxy for walking or edits.
import { bedAt, cutBed } from "./basins.js";
import { foundations, gradeAt } from "./foundations.js";
import { columnFrom, hillsHeight, laterLift, sculptedBasin, strokeBox, verticalReach, type Waves } from "./field.js";
import { pathContact } from "./path-contact.js";
import { BAND, FEW, STEP, UNKNOWN, type KeptHeights } from "./kept-heights.js";
import type { Recipe, Stroke } from "./recipe.js";

type Entry = { s: Stroke; box: ReturnType<typeof strokeBox> };
const profiles = new WeakMap<Recipe, Entry[]>();

/** `applyProfile` for one stroke: `dy` over its target, `far` its reach, `w` its weight, and its change or NaN for a blend. */
function apply(f: number, dy: number, far: number, w: number, delta: number) {
  const reach = Math.max(Math.abs(dy),Math.abs(dy-f));
  if (reach>=far) return f;
  const t = Math.min(1,2-2*reach/far), by = w*(t*t*(3-2*t));
  return by ? Math.max(-32767,Math.min(32767,Math.round(f+by*(delta===delta?delta:dy-f)))) : f;
}

/** With `keep`, what the older strokes made of this piece is remembered for the next stroke on it. With `ahead` nobody draws yet, and only that is made ready. */
export function profileHeight(r: Recipe, x: number, z: number, span: number, keep?: KeptHeights, ahead = false): (u:number,v:number)=>number {
  let strokes = profiles.get(r);
  if (!strokes) {
    strokes = r.edits.filter(s => s.profile && !s.profile.pitchMm).map(s => ({s,box:strokeBox(s)}));
    profiles.set(r, strokes);
  }
  // Include the normal halo and endpoints of neighbouring edge segments.
  const margin = span * 1000 / 16;
  const over = strokes.filter(({box:b}) =>
    b[0] <= (x+span)*1000+margin && b[3] >= x*1000-margin &&
    b[2] <= (z+span)*1000+margin && b[5] >= z*1000-margin);
  const kept = keep?.piece(r,x,z,span,over.map(({s})=>s),ahead);
  // Long strokes may span the district, but only a few segments can affect a patch.
  const reaching = (some: Entry[]) => some.map(({s,box})=>({s,box,near:pathContact(s,x*1000-margin,z*1000-margin,span*1000+2*margin)!,
      reach:verticalReach(s),blend:s.op==="smooth"||s.profile!.curve==="level"}))
    .filter(entry=>entry.near);
  const local = kept ? [] : reaching(over);
  const pads = foundations(r).filter(({box:b}) =>
    b[0] <= (x+span)*1000+margin && b[3] >= x*1000-margin &&
    b[2] <= (z+span)*1000+margin && b[5] >= z*1000-margin);
  const basin = sculptedBasin(r);
  const bed = basin && basin.minX<=(x+span)*1000+margin && basin.minX+250*basin.size>=x*1000-margin &&
    basin.minZ<=(z+span)*1000+margin && basin.minZ+250*basin.size>=z*1000-margin ? basin : undefined;
  if (!over.length && !pads.length && !bed) return (u:number,v:number) => hillsHeight(r,u,v);

  if (kept) {
    // A seam can ask for extra columns after the storage limit is
    // reached. Read those straight from the recipe.
    let plain: ((u:number,v:number)=>number) | undefined;
    return keptHeight(r,over,kept,keep!,reaching,pads,bed ?? null,ahead,
      (u,v)=>(plain ??= profileHeight(r,x,z,span))(u,v));
  }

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

type Reaching = { s: Stroke; box: Entry["box"]; near: NonNullable<ReturnType<typeof pathContact>>; reach: number; blend: boolean };
/** The same search over what is kept. A column that is new, or whose ground moved to heights nobody asked for yet, is worked out whole. */
function keptHeight(r: Recipe, over: Entry[], p: NonNullable<ReturnType<KeptHeights["piece"]>>, counts: KeptHeights,
  reaching: (some: Entry[]) => Reaching[], pads: ReturnType<typeof foundations>, bed: ReturnType<typeof sculptedBasin>, ahead: boolean,
  uncached:(u:number,v:number)=>number) {
  const total = over.length, older = total-1, bottom = r.boundsMm[1], top = r.boundsMm[4], depth = p.depth;
  const waves: Waves = {size:-1,x:0,z:0,warp:0,wide:0,grain:0}, single = new Map<number, Reaching | undefined>();
  const one = (n: number) => { if (!single.has(n)) single.set(n,reaching([over[n]!])[0]); return single.get(n); };
  let all: Reaching[] | undefined;
  const active = new Float64Array(total*5), late = new Float64Array(5);
  /** Its five numbers for this column, or false where it doesn't touch it. */
  const put = (e: Reaching | undefined, u: number, v: number, into: Float64Array, at: number) => {
    if (!e || u<e.box[0] || u>e.box[3] || v<e.box[2] || v>e.box[5]) return false;
    const hit = e.near(u,v), col = hit && columnFrom(r,e.s,hit,u,v,waves);
    if (!col) return false;
    into[at]=laterLift(r,e.s,u,v); into[at+1]=col.target; into[at+2]=col.weight; into[at+3]=e.blend?NaN:col.delta; into[at+4]=e.reach;
    return true;
  };
  const clamp = (n: number) => Math.max(-32767,Math.min(32767,n));
  return (u: number, v: number) => {
    const c = p.column(u,v);
    if(c<0)return uncached(u,v);
    let known = p.done[c]!==UNKNOWN, end = -1;
    if (ahead && known && p.done[c]===total) return 0;
    // Whole millimetres, as every step of the ground is.
    if (!known) p.base[c] = hillsHeight(r,u,v);
    const base = p.base[c]!, P = c*depth, B = c*BAND;
    // What older strokes left here gets the ones that came since, all but a moving tip.
    if (known) for (let n=p.done[c]!; n<(ahead ? total : older); n++) {
      p.done[c] = n+1;
      if (!put(one(n),u,v,late,0)) continue;
      const lift = late[0]!+late[1]!, far = late[4]!, w = late[2]!, delta = late[3]!;
      for (let i=0; i<depth; i++) p.found[P+i] = apply(p.found[P+i]!,bottom+p.at[P+i]!*STEP-late[0]!-late[1]!,far,w,delta);
      for (let i=0; i<p.wide[c]!; i++) p.band[B+i] = apply(p.band[B+i]!,bottom+(p.from[c]!+i)*STEP-late[0]!-late[1]!,far,w,delta);
      const k = p.aside[c]!;
      if (k && p.wide2[k]) {
        for (let i=k*depth; i<(k+1)*depth; i++) p.found2[i] = apply(p.found2[i]!,bottom+p.at2[i]!*STEP-late[0]!-late[1]!,far,w,delta);
        for (let i=0; i<p.wide2[k]!; i++) p.band2[k*BAND+i] = apply(p.band2[k*BAND+i]!,bottom+(p.from2[k]!+i)*STEP-late[0]!-late[1]!,far,w,delta);
      }
      p.low[c] = Math.min(p.low[c]!,Math.floor(lift-far-1)); p.high[c] = Math.max(p.high[c]!,Math.ceil(lift+far+1));
    }
    // After an Undo the newest stroke can be in what is kept. It stays there: what was put aside has it too.
    const upto = ahead || known && p.done[c]===total ? total : older;
    let newest = upto<total && put(one(older),u,v,late,0);
    const cut = bed ? bedAt(bed.cut,u,v) : 32767, floor = bed?.fill ? bedAt(bed.fill,u,v,true) : 32767;
    /** The older strokes over this column, for when a height is asked that isn't kept. */
    const whole = () => {
      all ??= reaching(over.slice(0,older));
      end = 0;
      let low = 2147483647, high = -2147483648;
      const last = upto===total ? one(older) : undefined;
      for (let i=0; i<=all.length; i++) if (put(i<all.length ? all[i] : last,u,v,active,end)) {
        const at = active[end]!+active[end+1]!, far = active[end+4]!;
        low = Math.min(low,Math.floor(at-far-1)); high = Math.max(high,Math.ceil(at+far+1));
        end += 5;
      }
      p.low[c] = low; p.high[c] = high; p.done[c] = upto;
    };
    const again = known;
    const left = (k: number) => {
      const y = bottom+k*STEP;
      let f = clamp(y-base);
      if (y>p.low[c]! && y<p.high[c]!) for (let i=0; i<end; i+=5) f = apply(f,y-active[i]!-active[i+1]!,active[i+4]!,active[i+2]!,active[i+3]!);
      return f;
    };
    const found = (k: number) => { for (let i=depth-1; i>=0; i--) if (p.at[P+i]===k) return p.found[P+i]!; return left(k); };
    const after = (f: number, k: number) => {
      const y = bottom+k*STEP;
      if (newest) f = apply(f,y-late[0]!-late[1]!,late[4]!,late[2]!,late[3]!);
      if (pads.length) f = gradeAt(pads,f,u,y,v);
      return cutBed(f,y,cut,floor);
    };
    for (;;) {
      if (!known) {
        // A new column, or one whose kept heights don't reach: all older strokes, once.
        if (again && p.roomy) p.putAside(c); else p.drop(c);
        whole();
        newest = upto<total && put(one(older),u,v,late,0);
        counts.misses++;
      } else counts.hits++;
      if (p.low[c]!>p.high[c]! && !newest && !pads.length && cut===32767) {
        if (!known) p.done[c] = UNKNOWN;
        return base;
      }
      let lo = 0, hi = (top-bottom)/STEP, a = NaN, b = NaN, missing = false;
      const ask = (k: number, i: number) => {
        if (!known) { const f = left(k); if (i<depth) { p.at[P+i] = k; p.found[P+i] = f; } return f; }
        if (i<depth && p.at[P+i]===k) return p.found[P+i]!;
        const n = k-p.from[c]!;
        if (n>=0 && n<p.wide[c]!) return p.band[B+n]!;
        const y = bottom+k*STEP;
        if (y<=p.low[c]! || y>=p.high[c]!) return clamp(y-base);
        const other = p.aside[c]!;
        if (other && p.wide2[other]) {
          if (i<depth && p.at2[other*depth+i]===k) return p.found2[other*depth+i]!;
          const n = k-p.from2[other]!;
          if (n>=0 && n<p.wide2[other]!) return p.band2[other*BAND+n]!;
        }
        missing = true;
        return 0;
      };
      for (let i=0; hi-lo>1; i++) {
        const mid = (hi+lo)/2, f = after(ask(mid,i),mid);
        if (missing) break;
        if (f<0) { lo = mid; a = f; } else { hi = mid; b = f; }
      }
      // The search has already been at both, unless it never moved one of them.
      if (!missing && a!==a) a = after(ask(lo,depth),lo);
      if (!missing && b!==b) b = after(ask(hi,depth),hi);
      if (missing) { known = false; continue; }
      // A band around the ground costs as much again as the search: a few heights at first, all once somebody comes back.
      if (!known) {
        const many = again || ahead ? BAND : FEW, from = p.from[c] = Math.max(0,lo-many/2+1);
        p.wide[c] = many;
        for (let i=0; i<many; i++) p.band[B+i] = found(from+i);
      }
      const from = bottom+lo*STEP;
      return a>=0 ? from : b<0 ? bottom+hi*STEP : from+STEP*a/(a-b);
    }
  };
}
