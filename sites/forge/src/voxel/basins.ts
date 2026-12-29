import { footprint, pondBounds, pondCells } from "./pond.js";
import type { Recipe } from "./recipe.js";
import type { Mark } from "./studio.js";
import { lengths, widening, widest } from "./mouths.js";
export const channel = (m: Mark) => m.points.length>0 && (m.kind === "pond" || (m.kind === "river" && !m.falls?.layer));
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
  const a = resolveMouths(channels(before),before.studio?.sea),
    b = resolveMouths(channels(after),after.studio?.sea);
  // The sea and explicit drains can expose or submerge channel banks.
  if (a.some(supported) || b.some(supported)) {
    const drains=(r:Recipe)=>{
      const strokes=r.studio?.marks??[];
      if(!strokes.some(m=>m.kind==="drain"))return "";
      return JSON.stringify(strokes.filter(m=>channel(m)||m.kind==="drain").map(m=>m.kind==="drain"?m:0));
    };
    if (before.studio?.sea!==after.studio?.sea || drains(before)!==drains(after)) return a.concat(b);
  }
  // Flow style and individual boulder edits never require remeshing dry land.
  const shape=(m:Mark)=>JSON.stringify({...m,falls:undefined});
  let i = 0;
  while (i < a.length && i < b.length && shape(a[i]) === shape(b[i])) i++;
  return a.slice(i).concat(b.slice(i));
}
import { aside, blendBreaks, cascade, drop, heights, limits, resolveMouths, rasterRadius, steepBank, tallWater, WaterPlan, DRY, type Heights } from "./hydrology.js";
export { aside, blendBreaks, cascade, drop, limits, resolveMouths, steepBank, tallWater, type Heights } from "./hydrology.js";
const cell = 250,
  empty = 32767;
export type Plan = Window & { rim?: Heights; cut: Heights; fill?: Heights; banks?: Uint16Array };
const cache = new WeakMap<Recipe, Plan | null>();
// Earlier worlds predate filled banks. Preserve their flat cuts, but
// steep channels also need support where they cross above the ground.
const supported = (m:Mark) => m.natural || steepBank(m);
export const apron = (m: Mark) => (supported(m) ? Math.min(2750, Math.max(500, m.radius * 0.48)) : 0);
// Taper high banks over additional samples, bounded to eight more
// cells per side. Preserve the validation budget for saved strokes.
export const blendReach = (m:Mark, base:number) => Math.max(supportReach(m,base),m.bank ?? 0);
/** How far the ground is held up around a water. A bank that slopes up into a hillside only cuts, and may reach further. */
function supportReach(m:Mark, base:number) {
  const reach=steepBank(m)?2000:m.natural?Math.min(2500,Math.max(0,m.points[0][2]-base)*.55):0;
  return Math.max(reach,apron(m))+rasterRadius(m)-m.radius;
}
/** How high a bank stands over its foot, so many mm away from the water: 45 degrees at first and steeper further up, which one can still walk up. */
export const bankRise = (away:number) => away+away*away/32000;

export function needsBanks(r: Recipe, marks: Mark[]) {
  const last = r.edits.at(-1)?.id ?? 0;
  return r.edits.some(s => s.bank) || marks.some(m => m.after !== undefined && m.after < last);
}

// One unsculpted bed per mesh worker. Only the adjusted channel geometry,
// ordered drains, sea, base height, world extent and bank allocation affect
// rasterization. Reapply all bank edits to a copy, including on Undo.
export class BasinCache {
  private previous?: { signature: string; plan: Plan; texts?: Map<number, string> };
  /** The same pages with the strokes over them, by what each was made from. Only the last world's. */
  sculpted?: Map<number, { bed: Plan; text: string; page: Plan }>;
  /** Whether the last bed was small enough to keep. */
  get keeps() { return !!this.previous; }
  read(r: Recipe) {
    const marks = channels(r);
    if (!marks.length) {
      this.previous = this.sculpted = undefined;
      return null;
    }
    const signature = JSON.stringify([r.boundsMm, r.seed, r.terrain, needsBanks(r, marks),
      r.studio?.sea, r.studio?.marks?.filter(m => channel(m) || m.kind === "drain")]);
    if (this.previous?.signature === signature) return this.previous.plan;
    const was = this.previous;
    this.previous = undefined;
    // A stroke across a stream moves the reach below it, and nothing else: the other pages stay as they are.
    const texts = r.boundsMm[3] === 320000 ? pageTexts(r) : undefined;
    const plan = basin(r, was?.texts && texts && ((key) => was.texts!.get(key) === texts.get(key) ? was.plan.pages?.get(key) : undefined))!;
    // The open recipe already holds its own bed, so keeping it here costs
    // little and saves cutting every stream again for each preview of a
    // stroke. Only a very wet map should not pin a second set of pages:
    // 16 MiB is about 100 pages of 32 m. Lantern Tarn has 28.
    let bytes = 0;
    for (const p of plan.pages?.values() ?? [plan]) {
      bytes += p.cut.byteLength + (p.fill?.byteLength ?? 0) + (p.banks?.byteLength ?? 0) + (p.rim?.byteLength ?? 0);
    }
    if (bytes <= 16 * 1024 * 1024) this.previous = { signature, plan, texts };
    else this.sculpted = undefined;
    return plan;
  }
}

// A channel is an implicit subtraction from terrain. Compute its target
// bed once per horizontal sample, never once per voxel or per frame.
export function basin(r: Recipe, kept?: (key: number) => Plan | undefined) {
  const prior = cache.get(r);
  if (prior !== undefined) return prior;
  const marks = resolveMouths(channels(r),r.studio?.sea);
  if (!marks.length) {
    cache.set(r, null);
    return null;
  }
  if(r.boundsMm[3]===320000){
    // Retain a 32 m patch only where a bed is actually cut. The halo
    // covers all three blend passes, neighbouring water and interpolation.
    // Resolve mouths once and preserve stroke ids across all windows.
    const plan=pageIndex(new Map([...bedPages(r,marks)].map(key=>[key,kept?.(key)??bedPage(r,marks,key)])));
    cache.set(r,plan);
    return plan;
  }
  // Bound worker scratch space to the wet region, including a filter halo.
  // The legacy grid keeps its exact addressing for old worlds.
  let minX=-32000,minZ=-32000,size=257;
  if(r.boundsMm[3]===160000){
    let maxX=-160000,maxZ=-160000;
    minX=minZ=160000;
    for(const m of marks){
      const d=m.radius*widest(m)+blendReach(m,r.terrain.baseMm)+8*cell;
      for(const [x,z] of m.points){
        minX=Math.min(minX,x-d); minZ=Math.min(minZ,z-d);
        maxX=Math.max(maxX,x+d); maxZ=Math.max(maxZ,z+d);
      }
    }
    minX=Math.max(-160000,Math.floor(minX/cell)*cell);
    minZ=Math.max(-160000,Math.floor(minZ/cell)*cell);
    const width=Math.ceil(Math.max(Math.min(160000,maxX)-minX,Math.min(160000,maxZ)-minZ)/cell);
    size=width+1;
    minX=Math.min(minX,160000-width*cell);
    minZ=Math.min(minZ,160000-width*cell);
  }
  const plan=raster(r,marks,minX,minZ,size);
  cache.set(r,plan);
  return plan;
}

/** The 32 m pages of a 640 m map that these resolved channels cut. */
export function bedPages(r:Recipe,marks:Mark[]) {
  const keys=new Set<number>();
  const page=(v:number)=>Math.max(0,Math.min(19,Math.floor((v+320000)/32000)));
  for(const m of marks){
    const d=m.radius*widest(m)+blendReach(m,r.terrain.baseMm)+cell;
    const footprintPoints=footprint(m);
    for(let i=0;i<footprintPoints.length;i++){
      const [x,z]=footprintPoints[i],[u,v]=footprintPoints[i-1]??footprintPoints[i];
      for(let j=page(Math.min(z,v)-d);j<=page(Math.max(z,v)+d);j++)
        for(let k=page(Math.min(x,u)-d);k<=page(Math.max(x,u)+d);k++)
          keys.add(k+j*20);
    }
  }
  return keys;
}
const pageOrigin=(i:number)=>Math.max(-320000,Math.min(284000,i*32000-322000));
/** Where a page's samples lie, in mm, halo included. */
export const pageBox=(key:number)=>{
  const x=pageOrigin(key%20), z=pageOrigin(Math.floor(key/20));
  return [x,z,x+144*cell,z+144*cell] as const;
};
/**
 * What each page's bed is made from, as a text: the pieces of the streams, lakes and drains that reach it, in their order,
 * and what holds for all of them. Two pages with the same text are the same bed to the last bit. So whatever `raster`,
 * `contain` or the water's own field comes to read has to be in here too.
 */
function pageTexts(r:Recipe) {
  const all=resolveMouths(r.studio?.marks?.filter(m=>m.points.length) ?? [],r.studio?.sea).filter(m=>channel(m)||m.kind==="drain");
  const beds=all.filter(channel), base=r.terrain.baseMm, texts=new Map<number,string>();
  const world=JSON.stringify([r.seed,r.terrain,r.boundsMm,r.studio?.sea,needsBanks(r,beds),beds.some(supported),beds.some(steepBank),all.some(m=>m.kind==="pond")]);
  // A page's halo is up to 4 m wide.
  const page=(v:number)=>Math.max(0,Math.min(19,Math.floor((v+320000)/32000)));
  let bed=0;
  for(const m of all){
    const {points,flare,...rest}=m, along=flare&&lengths(points), reach=m.radius*widest(m)+blendReach(m,base)+cell+4000;
    // The number a bank remembers its stream by, and what is asked of a stream as a whole.
    const head="\n"+JSON.stringify([m.kind==="drain"?0:++bed,rest,flare,steepBank(m),blendReach(m,base)]), seen=new Set<number>();
    const add=(from:readonly number[],to:readonly number[],text:string)=>{
      for(let j=page(Math.min(from[1],to[1])-reach);j<=page(Math.max(from[1],to[1])+reach);j++)
        for(let i=page(Math.min(from[0],to[0])-reach);i<=page(Math.max(from[0],to[0])+reach);i++){
          const key=i+j*20;
          texts.set(key,(texts.get(key)??world)+(seen.has(key)?"":head)+text);
          seen.add(key);
        }
    };
    if(m.enclosed){
      const [x,z,u,v]=pondBounds(points);
      add([x,z],[u,v],JSON.stringify(points));
    }else for(let i=points.length>1?1:0;i<points.length;i++){
      const a=points[Math.max(0,i-1)],b=points[i];
      add(a,b,";"+a+","+b+(along?","+along[Math.max(0,i-1)]+","+along[i]:""));
    }
  }
  return texts;
}
/** One page alone. No page reads another, so a preview can cut just the ones it shows. */
export const bedPage=(r:Recipe,marks:Mark[],key:number)=>
  raster(r,marks,pageOrigin(key%20),pageOrigin(Math.floor(key/20)),145);

// Keep the sampling interface common to dense and paged worlds. Empty
// typed arrays on the index identify its cut and fill in the weak cache.
export function pageIndex(pages:Map<number,Plan>):Plan{
  const plan={size:2561,minX:-320000,minZ:-320000,pages,cut:new Int16Array(0),
    fill:[...pages.values()].some(p=>p.fill)?new Int16Array(0):undefined};
  locateBed(plan);
  return plan;
}
function raster(r:Recipe,marks:Mark[],minX:number,minZ:number,size:number):Plan{
  // Only a page that high water reaches takes twice the room: the others stay the same, to the byte.
  const x1=minX+(size-1)*cell, z1=minZ+(size-1)*cell;
  const tall=marks.some(m=>{
    if(!tallWater(m))return false;
    const d=m.radius*widest(m)+blendReach(m,r.terrain.baseMm)+8*cell, [x,z,u,v]=pondBounds(m.points);
    return x-d<=x1 && u+d>=minX && z-d<=z1 && v+d>=minZ;
  });
  const none=tall ? 0x7fffffff : empty;
  const bed = heights(size * size,tall).fill(none);
  // Only needed for sculpting after the channel was cut. The upper bits
  // identify the winning stroke, the lower six its distance from the centre.
  const banks = needsBanks(r, marks)
    ? new Uint16Array(bed.length) : undefined;
  const fill = marks.some(supported) ? heights(bed.length,tall).fill(none) : undefined;
  // Reuse the scratch maps across strokes. Clear only touched samples.
  const wet = fill ? new Uint8Array(bed.length) : null;
  // At a pond/river junction keep the deeper bed. A river crossing
  // another river still belongs to the most recent stroke.
  const pools = fill && marks.some(m=>m.kind==="pond") ? new Uint8Array(bed.length) : null;
  const closest = fill ? new Float64Array(bed.length).fill(Infinity) : null;
  const localCut = heights(fill ? bed.length : 0,tall),
    localFill = heights(localCut.length,tall);
  const touched = new Uint32Array(localCut.length);
  const at = (mm: number,origin:number) => Math.min(size - 1, Math.max(0, Math.floor((mm - origin) / cell)));
  const blend=marks.some(steepBank)?new Uint8Array(bed.length):undefined;
  // Where such a water holds up nothing, smoothing its banks must not pull its bed down with them.
  const loose=blend && marks.some(m=>m.joins===2)?new Uint8Array(bed.length):undefined;
  let markId = 0;
  for (const m of marks) {
    markId++;
    const steep=steepBank(m);
    const width=rasterRadius(m), radius=m.radius+blendReach(m,r.terrain.baseMm), shoulder=m.radius+supportReach(m,r.terrain.baseMm)-width,
      depth = m.depth ?? 350, [lowest,highest] = limits(m);
    // Such a pond stands in no other water: at the sea's level it only digs, and holds up nothing.
    const open = m.joins===2, pond = open && m.kind==="pond", sea = r.studio?.sea ?? -Infinity, afloat = pond && m.points[0][2]<=sea;
    let count = 0;
    const wide = widening(m);
    for (let i = m.points.length > 1 ? 1 : 0; i < m.points.length; i++) {
      const [x, z, h] = m.points[Math.max(0, i - 1)],
        [u, v, w] = m.points[i];
      const dx = u - x,
        dz = v - z,
        len2 = dx * dx + dz * dz || 1, far = radius + m.radius * ((wide?.most(i) ?? 1) - 1);
      const x0 = at(Math.min(x, u) - far,minX),
        x1 = at(Math.max(x, u) + far,minX),
        z1 = at(Math.max(z, v) + far,minZ);
      for (let j = at(Math.min(z, v) - far,minZ); j <= z1; j++)
        for (let k = x0; k <= x1; k++) {
          const px = k * cell + minX - x,
            pz = j * cell + minZ - z;
          const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / len2));
          const t0 = t, off = Math.sqrt((px - t * dx) ** 2 + (pz - t * dz) ** 2), distance = wide ? wide.near(i, t, off) : off;
          if (distance >= radius) continue;
          const col=k+(minX+32000)/cell, row=j+(minZ+32000)/cell;
          const d = distance / width,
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
                    bank * (1 - bank) * 0.34 * (Math.sin(col * 0.29 + row * 0.13) + 0.55 * Math.sin(row * 0.47 - col * 0.21)),
                ),
              )
            : bank;
          const y = Math.round(level - depth + (depth + 180) * (shoulder ? uBank * uBank * (3 - 2 * uBank) : bank * bank));
          if (shoulder && closest && fill) {
            // A minimum bed under the wet footprint and a sloping shoulder.
            // At a bend the nearest segment owns the bank, not its end cap.
            const outside = Math.max(0, distance - width);
            const rim = Math.min(1, outside / shoulder);
            // Fade the support into nearby ground before releasing the
            // constraint. A fixed multi-metre drop over one voxel leaves teeth.
            const t=rim*rim*(3-2*rim);
            const base=r.terrain.baseMm;
            const floor = Math.round(y - (steep || y>base ? t*Math.max(0,y-base)+rim**5*1100 : Math.max(0, rim - 0.16) ** 3 * 55000));
            const ceiling = Math.round(y + (pond ? bankRise(outside) : steep ? t*Math.max(0,base-y)+rim**3*14500 : rim**3*36000));
            if (closest[id] === Infinity) touched[count++] = id;
            closest[id] = distance;
            localCut[id] = Math.max(lowest+250, Math.min(highest, ceiling));
            // In the sea a river may cut a bed, and builds no banks: they would stand there as jetties.
            localFill[id] = Math.max(lowest, Math.min(highest, floor - (wide ? Math.round(5000 * wide.out(i, t0)) : 0)));
            if (afloat || pond && outside >= shoulder || open && level <= sea) localFill[id] = lowest;
          } else {
            if (pools && y <= bed[id]) pools[id] = Number(m.kind==="pond");
            if (banks && y <= bed[id]) banks[id] = markId * 64 + Math.round(63 * d);
            bed[id] = Math.min(bed[id], Math.max(lowest+250, y));
            if (wet && fill) {
              wet[id] = 1;
              fill[id] = none;
            }
          }
        }
    }
    // The rim is the existing rounded pond brush. Fill its interior at
    // full depth, including pages where no edge segment was rasterized.
    if (m.enclosed && closest && fill) {
      const bottom=Math.max(lowest+250,m.points[0][2]-depth);
      pondCells(m.points,minX,minZ,size,cell,id=>{
        if(closest[id]===Infinity)touched[count++]=id;
        closest[id]=0;
        localCut[id]=bottom;
        localFill[id]=afloat ? lowest : bottom;
      });
    }
    if (closest && fill && wet)
      for (let n = 0; n < count; n++) {
        const i = touched[n],
          inside = closest[i] < width;
        const distance = closest[i];
        closest[i] = Infinity;
        if(blend && steep)blend[i]=1;
        // A shoulder can support a neighbouring channel, never displace its bed.
        if (!inside && (wet[i] || (fill[i] !== none && localFill[i] <= fill[i]))) continue;
        // Where two waters lie over each other the deeper bed stays, and neither keeps its edge in the other.
        if (open && inside && wet[i]) {
          if (bed[i] <= localCut[i]) continue;
          localFill[i] = Math.min(localFill[i], fill[i]);
        }
        // Preserve the deeper bed under a legacy pool at the river mouth.
        if (!m.natural && wet[i] && bed[i]<localCut[i]) continue;
        if (pools && inside) {
          const pond=Number(m.kind==="pond");
          if (wet[i] && pools[i]!==pond && bed[i] <= localCut[i]) continue;
          pools[i]=pond;
        }
        if (inside) wet[i] = 1;
        if (banks) banks[i] = markId * 64 + Math.round(63 * Math.min(1, distance/width));
        bed[i] = localCut[i];
        fill[i] = localFill[i];
        if (loose) loose[i] = Number(open);
      }
  }
  if(blend && fill){
    blendBreaks(bed,size,blend,none,true);
    blendBreaks(fill,size,blend,none,true);
    for(let i=0;i<bed.length;i++){
      if(!blend[i] || fill[i]===none)continue;
      if(wet?.[i] && !loose?.[i])bed[i]=Math.min(bed[i],fill[i]);
      fill[i]=Math.min(fill[i],bed[i]);
    }
  }
  if(tall)for(const field of [bed,fill])if(field)for(let i=0;i<field.length;i++)field[i]=field[i]===none ? empty : aside(field[i]);
  const rim=fill && banks ? heights(bed.length,tall).fill(empty) : undefined;
  if(fill)contain(r,bed,fill,size,minX,minZ,rim);
  const plan = { cut: bed, fill, banks, rim, size, minX, minZ };
  locateBed(plan);
  return plan;
}
type Window = {size:number;minX:number;minZ:number;pages?:Map<number,Plan>};
const windows=new WeakMap<Heights,Window>();
export function locateBed(plan:Window & {cut:Heights;fill?:Heights}){
  const {size,minX,minZ}=plan;
  const window={size,minX,minZ,pages:plan.pages};
  windows.set(plan.cut,window);
  if(plan.fill)windows.set(plan.fill,window);
}
export function bedAt(bed: Heights, x: number, z: number, floor = false):number {
  const win=windows.get(bed), size=win?.size??257;
  const a = (x - (win?.minX??-32000)) / cell,
    b = (z - (win?.minZ??-32000)) / cell;
  if (a < 0 || b < 0 || a > size-1 || b > size-1) return empty;
  if(win?.pages){
    const page=win.pages.get(Math.min(19,Math.floor(a/128))+20*Math.min(19,Math.floor(b/128)));
    const local=floor?page?.fill:page?.cut;
    return local?bedAt(local,x,z,floor):empty;
  }
  const i = Math.min(size-2, Math.floor(a)),
    j = Math.min(size-2, Math.floor(b)),
    k = j * size + i;
  if (a === i && b === j) return bed[k];
  const u = a - i,
    v = b - j;
  let lo = Math.min(bed[k], bed[k + 1], bed[k + size], bed[k + size + 1]);
  const tall = bed instanceof Int32Array;
  // Up there "nothing here" is no longer the highest number.
  if (tall) {
    lo = Infinity;
    for (const q of [k, k + 1, k + size, k + size + 1]) if (bed[q] !== empty) lo = Math.min(lo, bed[q]);
  }
  if (lo === empty || lo === Infinity) return empty;
  const under = tall ? Math.min(-8000, lo - 8000) : -8000;
  const h = (q: number) => (bed[q] === empty ? (floor ? under : lo + 1000) : bed[q]);
  const y = Math.round((1 - v) * ((1 - u) * h(k) + u * h(k + 1)) + v * ((1 - u) * h(k + size) + u * h(k + size + 1)));
  return tall ? aside(y) : y;
}
export function cutBed(f: number, y: number, bed: number, floor = empty) {
  if (bed === empty) return f;
  return Math.max(floor === empty ? f : Math.min(f, y - floor), Math.min(y - bed, 1000));
}

// Water occupies cells, whereas the terrain samples their corners. Both
// meshes use this same height in mm, also where two still pools meet.
export function waterCorner(h:Heights, v:Int8Array, x:number, z:number, i:number) {
  const N=Math.sqrt(h.length);
  let sum=0,n=0,still=0,quiet=0;
  for(let j=Math.max(0,z-1);j<=Math.min(N-1,z);j++)
    for(let k=Math.max(0,x-1);k<=Math.min(N-1,x);k++) {
      const a=k+j*N;
      if(h[a]===DRY)continue;
      if(!v[2*a]&&!v[2*a+1]){still+=h[a];quiet++;}
      else {sum+=h[a];n++;}
    }
  if(!n)return quiet?still/quiet:h[i];
  if(!quiet)return sum/n;
  const pool=still/quiet,delta=sum/n-pool;
  const weight=Math.min(1,Math.max(0,(delta-65)/285));
  return pool+delta*weight*n/(n+quiet);
}

// A step down along a current is a waterfall. A step across the current
// into lower standing water needs a bank, even though both cells are wet.
function across(h:Heights,v:Int8Array,a:number,b:number,axis:number) {
  if(h[a]===DRY || h[b]===DRY || Math.abs(h[a]-h[b])<450)return DRY;
  const hi=h[a]>h[b]?a:b, lo=hi===a?b:a;
  if(v[2*lo] || v[2*lo+1] || Math.abs(v[2*hi+axis])>71)return DRY;
  return h[hi];
}
// Water below -32.768 m lies under the mark for "no water" as a number.
function higher(a:number,b:number) { return a===DRY ? b : b===DRY ? a : Math.max(a,b); }
export function shoreLift(h:Heights,v:Int8Array,x:number,z:number) {
  const N=Math.sqrt(h.length);
  const a=x+N*z;
  let crest=DRY;
  if(x>0 && x<N){
    if(z>0)crest=higher(crest,across(h,v,a-N-1,a-N,0));
    if(z<N)crest=higher(crest,across(h,v,a-1,a,0));
  }
  if(z>0 && z<N){
    if(x>0)crest=higher(crest,across(h,v,a-N-1,a-1,1));
    if(x<N)crest=higher(crest,across(h,v,a-N,a,1));
  }
  return crest===DRY?0:Math.max(0,crest-waterCorner(h,v,x,z,a));
}


// The channel is drawn on cells but its banks are sculpted at corners.
// Constrain the actual perimeter, including the holes between overlapping
// strokes, instead of assuming the radius of each pass is still a shore.
let scratch:WaterPlan|undefined;
function contain(r:Recipe,cut:Heights,fill:Heights,size:number,minX:number,minZ:number,rim?:Heights) {
  const N=size-1;
  if(!scratch||scratch.side!==N||scratch.minX!==minX||scratch.minZ!==minZ)
    scratch=new WaterPlan(N,minX,minZ);
  const s=r.studio!;
  const {levels:h,flow:v,bank}=scratch.waterField(s.marks?.some(m=>!m.points.length) ? {...s,marks:s.marks.filter(m=>m.points.length)} : s);
  // No order-dependent propagation out of the clipped halo on paged beds.
  const before=r.boundsMm[3]===320000?fill.slice():fill;
  for (let z=0;z<size;z++) for(let x=0;x<size;x++) {
    const i=x+z*size;
    if(fill[i]===empty)continue;
    let dry=false,wet=-1,core=false;
    for(let j=Math.max(0,z-1);j<=Math.min(N-1,z);j++)
      for(let k=Math.max(0,x-1);k<=Math.min(N-1,x);k++){
        const q=k+j*N;
        if(h[q]===DRY)dry=true;
        else {
          wet=q;
          if((v[2*q]||v[2*q+1]) && bank[q]<130)core=true;
        }
      }
    if(wet<0)continue;
    const lift=shoreLift(h,v,x,z);
    if(!dry&&(!lift||core))continue;
    const water=waterCorner(h,v,x,z,wet);
    let top=Math.ceil(water+lift)+75;
    if(water<=24000)top=Math.min(24000,top);
    if(!dry && x && z && x<N && z<N){
      // Never dam a tributary by pushing a single point above the
      // adjoining bed. Allow a ridge only where the hillside supports it.
      const cap = Math.min(before[i-1]+before[i+1],before[i-size]+before[i+size]);
      top=Math.min(top,Math.round(cap*.5)+300);
    }
    top=aside(top);
    if(rim)rim[i]=top;
    cut[i]=Math.max(cut[i],top);
    fill[i]=Math.max(fill[i],top);
  }
}
