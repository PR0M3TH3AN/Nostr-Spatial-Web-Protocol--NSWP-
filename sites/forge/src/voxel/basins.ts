import type { Recipe } from "./recipe.js";
import type { Mark } from "./studio.js";
export const channel = (m: Mark) => m.kind === "pond" || (m.kind === "river" && !m.falls?.layer);
export const channels = (r: Recipe) => r.studio?.marks?.filter(channel) ?? [];
// A peer can undo the last sculpt after another peer painted water.
// Never reuse that number on the wrong side of a watercourse's history.
export function nextStrokeId(r:Recipe) {
  let last = r.edits.at(-1)?.id ?? 0;
  for (const m of r.studio?.marks ?? []) if (m.after !== undefined) last = Math.max(last,m.after);
  return last+1;
}
// Crossings follow the paint order, including repeated identical strokes.
export function changedChannels(before: Recipe, after: Recipe) {
  const a = resolveMouths(channels(before)),
    b = resolveMouths(channels(after));
  // Flow style and individual boulder edits never require remeshing dry land.
  const shape=(m:Mark)=>JSON.stringify({...m,falls:undefined});
  let i = 0;
  while (i < a.length && i < b.length && shape(a[i]) === shape(b[i])) i++;
  return a.slice(i).concat(b.slice(i));
}
export const drop = (dy: number, run: number) => dy > Math.max(420, run * 0.8);
const size = 257,
  cell = 250,
  empty = 32767;
type Plan = { cut: Int16Array; fill?: Int16Array; banks?: Uint16Array };
const cache = new WeakMap<Recipe, Plan | null>();
// Earlier worlds predate filled banks. Preserve their flat cuts, but
// steep channels also need support where they cross above the ground.
const supported = (m:Mark) => m.natural || steepBank(m);
export const apron = (m: Mark) => (supported(m) ? Math.min(2750, Math.max(500, m.radius * 0.48)) : 0);
// Water and ground use the same short-range filter. A constant slope
// (including a cliff) has no second difference. Only sharp kinks move.
// Read the previous pass so changing the order of traversal can't move a seam.
export function blendBreaks(field:Int16Array, width:number, active:Uint8Array, absent:number, bed=false){
  const next=field.slice();
  for(let pass=0;pass<3;pass++){
    const src=pass===1?next:field,dst=pass===1?field:next;
    for(let i=width+1;i<src.length-width-1;i++){
      if(!active[i] || i%width===0 || i%width===width-1 || src[i]===absent)continue;
      const v=src[i],left=src[i-1],right=src[i+1],up=src[i-width],down=src[i+width];
      const dx=left===absent||right===absent?0:left+right-2*v;
      const dz=up===absent||down===absent?0:up+down-2*v;
      const amount=Math.min(1,Math.max(0,(Math.max(Math.abs(dx),Math.abs(dz))-150)/480));
      // Favour the lower route at a confluence. Filling an abrupt trough as
      // aggressively as we trim a ridge can dam the centre of a narrow stream.
      dst[i]=Math.round(v+(dx+dz)*((bed ? dx+dz>0 : dx+dz<0) ? .08 : .19)*amount);
    }
  }
  field.set(next);
}
export function steepBank(m:Mark){
  return m.kind==="river" && m.points.some((p,i)=>i && drop(m.points[i-1][2]-p[2],Math.hypot(m.points[i-1][0]-p[0],m.points[i-1][1]-p[1])));
}
// Grow a wider transition only for steep drops. Keep the original recipe
// validation budget for saved strokes. This adds at most eight cells per side.
export const blendReach=(m:Mark)=>steepBank(m)?Math.max(2000,apron(m)):apron(m);

// The visible stream, underwater test and cut bed share the same descent.
// A steep sheet accelerates off the lip. Preserve the eased spline for
// gentler chutes. Both curves are monotone and keep the endpoints fixed.
export function cascade(t: number, side: number, slope = 1) {
  const offset = .044 * Math.sin(side * .0033) + .018 * Math.sin(side * .0091);
  const u = t + 4 * t * (1 - t) * offset;
  const chute = u * (.36 + .64 * u * (3 - 2 * u));
  return chute + (u*u - chute) * Math.min(1, Math.max(0, (slope-1.25)*1.25));
}

// If a stroke finishes on the bank of a pond, settle its outlet to the
// pool instead of leaving the round end of the brush hovering above it.
// Never lift a submerged outlet or change the author's saved control points.
export function resolveMouths(marks: Mark[]) {
  const pools = marks.filter(m=>m.kind==="pond");
  if (!pools.length) return marks;
  return marks.map(m=>{
    if (m.kind!=="river" || m.falls?.layer || m.points.length<2) return m;
    const [x,z,y] = m.points.at(-1)!;
    for (let i=pools.length-1; i>=0; i--) {
      const pool=pools[i], level=pool.points[0][2];
      if (y<=level || y-level>Math.max(600, m.depth??350)) continue;
      for(let k=0;k<pool.points.length;k++){
        const [a,b]=pool.points[Math.max(0,k-1)], [u,v]=pool.points[k];
        const dx=u-a,dz=v-b;
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
        if ((x-a-t*dx)**2+(z-b-t*dz)**2 > pool.radius**2) continue;
        const points=m.points.slice();
        points[points.length-1]=[x,z,level];
        return {...m,points};
      }
    }
    return m;
  });
}

// A channel is an implicit subtraction from terrain. Compute its target
// bed once per horizontal sample, never once per voxel or per frame.
export function basin(r: Recipe) {
  const prior = cache.get(r);
  if (prior !== undefined) return prior;
  const marks = resolveMouths(channels(r));
  if (!marks.length) {
    cache.set(r, null);
    return null;
  }
  const bed = new Int16Array(size * size).fill(empty);
  // Only needed for sculpting after the channel was cut. The upper bits
  // identify the winning stroke, the lower six its distance from the centre.
  const last = r.edits.at(-1)?.id ?? 0;
  const banks = r.edits.some(s => s.bank) || marks.some(m => m.after !== undefined && m.after < last)
    ? new Uint16Array(bed.length) : undefined;
  const fill = marks.some(supported) ? new Int16Array(bed.length).fill(empty) : undefined;
  // Reuse the scratch maps across strokes. Clear only touched samples.
  const wet = fill ? new Uint8Array(bed.length) : null;
  // At a pond/river junction keep the deeper bed. A river crossing
  // another river still belongs to the most recent stroke.
  const pools = fill && marks.some(m=>m.kind==="pond") ? new Uint8Array(bed.length) : null;
  const closest = fill ? new Float64Array(bed.length).fill(Infinity) : null;
  const localCut = new Int16Array(fill ? bed.length : 0),
    localFill = new Int16Array(localCut.length);
  const touched = new Uint32Array(localCut.length);
  const at = (mm: number) => Math.min(size - 1, Math.max(0, Math.floor((mm + 32000) / cell)));
  const blend=marks.some(steepBank)?new Uint8Array(bed.length):undefined;
  let markId = 0;
  for (const m of marks) {
    markId++;
    const steep=steepBank(m);
    const shoulder = blendReach(m), radius = m.radius + shoulder,
      depth = m.depth ?? 350;
    let count = 0;
    for (let i = m.points.length > 1 ? 1 : 0; i < m.points.length; i++) {
      const [x, z, h] = m.points[Math.max(0, i - 1)],
        [u, v, w] = m.points[i];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1;
      const x0 = at(Math.min(x, u) - radius),
        x1 = at(Math.max(x, u) + radius),
        z1 = at(Math.max(z, v) + radius);
      for (let j = at(Math.min(z, v) - radius); j <= z1; j++)
        for (let k = x0; k <= x1; k++) {
          const px = k * cell - 32000 - x,
            pz = j * cell - 32000 - z;
          const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / len2));
          const distance = Math.sqrt((px - t * dx) ** 2 + (pz - t * dz) ** 2);
          if (distance >= radius) continue;
          const d = distance / m.radius,
            id = j * size + k;
          if (shoulder && closest && closest[id] <= distance) continue;
          const fall = drop(h - w, Math.sqrt(len2));
          const level = h + (w - h) * (fall ? cascade(t, (px * dz - pz * dx) / Math.sqrt(len2), (h-w)/Math.sqrt(len2)) : t);
          // A raised lip of uncut soil hides the perimeter of the level sheet.
          const bank = Math.min(1, Math.max(0, (d - 0.32) / 0.68));
          // Vary the shelf, leaving an unbroken rim above the still water.
          const uBank = shoulder
            ? Math.max(
                0,
                Math.min(
                  1,
                  (d - 0.14) / 0.86 +
                    bank * (1 - bank) * 0.34 * (Math.sin(k * 0.29 + j * 0.13) + 0.55 * Math.sin(j * 0.47 - k * 0.21)),
                ),
              )
            : bank;
          const y = Math.round(level - depth + (depth + 180) * (shoulder ? uBank * uBank * (3 - 2 * uBank) : bank * bank));
          if (shoulder && closest && fill) {
            // A minimum bed under the wet footprint and a sloping shoulder.
            // At a bend the nearest segment owns the bank, not its end cap.
            const outside = Math.max(0, distance - m.radius);
            const rim = Math.min(1, outside / shoulder);
            // Fade the support into nearby ground before releasing the
            // constraint. A fixed multi-metre drop over one voxel leaves teeth.
            const t=rim*rim*(3-2*rim);
            const base=r.terrain.baseMm;
            const floor = Math.round(y - (steep ? t*Math.max(0,y-base)+rim**5*1100 : Math.max(0, rim - 0.16) ** 3 * 55000));
            const ceiling = Math.round(y + (steep ? t*Math.max(0,base-y)+rim**3*14500 : rim**3*36000));
            if (closest[id] === Infinity) touched[count++] = id;
            closest[id] = distance;
            localCut[id] = Math.max(-7750, Math.min(24000, ceiling));
            localFill[id] = Math.max(-8000, Math.min(24000, floor));
          } else {
            if (pools && y <= bed[id]) pools[id] = Number(m.kind==="pond");
            if (banks && y <= bed[id]) banks[id] = markId * 64 + Math.round(63 * d);
            bed[id] = Math.min(bed[id], Math.max(-7750, y));
            if (wet && fill) {
              wet[id] = 1;
              fill[id] = empty;
            }
          }
        }
    }
    if (closest && fill && wet)
      for (let n = 0; n < count; n++) {
        const i = touched[n],
          inside = closest[i] < m.radius;
        const distance = closest[i];
        closest[i] = Infinity;
        if(blend && steep)blend[i]=1;
        // A shoulder can support a neighbouring channel, never displace its bed.
        if (!inside && (wet[i] || (fill[i] !== empty && localFill[i] <= fill[i]))) continue;
        // Preserve the deeper bed under a legacy pool at the river mouth.
        if (!m.natural && wet[i] && bed[i]<localCut[i]) continue;
        if (pools && inside) {
          const pond=Number(m.kind==="pond");
          if (wet[i] && pools[i]!==pond && bed[i] <= localCut[i]) continue;
          pools[i]=pond;
        }
        if (inside) wet[i] = 1;
        if (banks) banks[i] = markId * 64 + Math.round(63 * Math.min(1, distance/m.radius));
        bed[i] = localCut[i];
        fill[i] = localFill[i];
      }
  }
  if(blend && fill){
    blendBreaks(bed,size,blend,empty,true);
    blendBreaks(fill,size,blend,empty,true);
    for(let i=0;i<bed.length;i++){
      if(!blend[i] || fill[i]===empty)continue;
      if(wet?.[i])bed[i]=Math.min(bed[i],fill[i]);
      fill[i]=Math.min(fill[i],bed[i]);
    }
  }
  const plan = { cut: bed, fill, banks };
  cache.set(r, plan);
  return plan;
}
export function bedAt(bed: Int16Array, x: number, z: number, floor = false) {
  const a = (x + 32000) / cell,
    b = (z + 32000) / cell;
  if (a < 0 || b < 0 || a > 256 || b > 256) return empty;
  const i = Math.min(255, Math.floor(a)),
    j = Math.min(255, Math.floor(b)),
    k = j * size + i;
  if (a === i && b === j) return bed[k];
  const u = a - i,
    v = b - j;
  const lo = Math.min(bed[k], bed[k + 1], bed[k + size], bed[k + size + 1]);
  if (lo === empty) return empty;
  const h = (q: number) => (bed[q] === empty ? (floor ? -8000 : lo + 1000) : bed[q]);
  return Math.round((1 - v) * ((1 - u) * h(k) + u * h(k + 1)) + v * ((1 - u) * h(k + size) + u * h(k + size + 1)));
}
export function cutBed(f: number, y: number, bed: number, floor = empty) {
  if (bed === empty) return f;
  return Math.max(floor === empty ? f : Math.min(f, y - floor), Math.min(y - bed, 1000));
}
