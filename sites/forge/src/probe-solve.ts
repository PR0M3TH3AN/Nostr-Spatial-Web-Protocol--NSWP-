// What comes back to places in the air from walls and ground around them. Cast against structural boxes in recipe metres. Rotate rays
// about Y into each box's own frame, including hinges and openings represented by separate wall pieces.
import { toPlan } from "./voxel/frame.js";
import { contains } from "./voxel/outline.js";
import { renderDefaults } from "./render-defaults.js";
import { roomSkyLight } from "./room-sky.js";
import type { Box, RGB } from "./probe-grid.js";
import { across, high, sites, slabs, sight, bytes, byteOf, columnOf, siteAt, stepOf, wallSize, type Light, type ProbeAnswer, type ProbeJob, type ProbeRoom, type Source } from "./probe-field.js";
import { roomTransmit } from "./room-glass.js";
const epsilon=.001;
function inside(b:Box,x:number,y:number,z:number) {
  x-=b.x;z-=b.z;
  return Math.abs(y-b.y)<=b.h && Math.abs(b.c*x-b.s*z)<=b.w && Math.abs(b.s*x+b.c*z)<=b.d;
}

function inRoom(room: ProbeRoom, x: number, y: number, z: number) {
  if (y * 1000 < room.y || y * 1000 > room.y + room.h) return false;
  const { x: u, z: v } = toPlan(room.frame, x * 1000, z * 1000, true);
  return u >= room.x && u <= room.x + room.w && v >= room.z && v <= room.z + room.d &&
    (!room.rim || contains(room.rim, u, v));
}

export function probeTracer(boxes:Box[],dense=false) {
  // Most rays are axis-aligned. Reject boxes outside their two fixed
  // coordinates before paying for rotation and three slab intersections.
  const bounds=boxes.map(b=>({
    b,dx:Math.abs(b.c)*b.w+Math.abs(b.s)*b.d+epsilon,
    dz:Math.abs(b.s)*b.w+Math.abs(b.c)*b.d+epsilon,
  }));
  // Room light casts many oblique rays. Minimize the sum of each
  // child's surface area times its population so a slab spanning a
  // storey need not enlarge the bounds of every stair and fitting.
  function split(list:typeof bounds){
    const n=list.length, cost=new Float64Array(n);
    let best=Infinity, cut=n>>1, axis:"x"|"y"|"z"="x";
    for(const key of ["x","y","z"] as const){
      list.sort((a,b)=>a.b[key]-b.b[key]);
      for(const reverse of [false,true]){
        let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
        for(let i=1;i<n;i++){
          const {b,dx,dz}=list[reverse?n-i:i-1];
          x=Math.min(x,b.x-dx);y=Math.min(y,b.y-b.h);z=Math.min(z,b.z-dz);
          X=Math.max(X,b.x+dx);Y=Math.max(Y,b.y+b.h);Z=Math.max(Z,b.z+dz);
          const w=X-x,h=Y-y,d=Z-z,score=i*(w*h+w*d+h*d);
          if(!reverse)cost[i]=score;
          else if(i*16>=n && (n-i)*16>=n && score+cost[n-i]<best){
            best=score+cost[n-i];cut=n-i;axis=key;
          }
        }
      }
    }
    list.sort((a,b)=>a.b[axis]-b.b[axis]);
    return cut;
  }
  // Binary bounds in depth-first order. A missed node skips its whole
  // subtree without a stack or allocation for each ray.
  const nodes:{x:number;y:number;z:number;w:number;h:number;d:number;end:number;start:number;stop:number}[]=[];
  function build(list:typeof bounds,start:number) {
    let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity;
    for(const {b,dx,dz} of list){
      x=Math.min(x,b.x-dx);y=Math.min(y,b.y-b.h);z=Math.min(z,b.z-dz);
      X=Math.max(X,b.x+dx);Y=Math.max(Y,b.y+b.h);Z=Math.max(Z,b.z+dz);
    }
    const node={x:(x+X)/2,y:(y+Y)/2,z:(z+Z)/2,w:(X-x)/2,h:(Y-y)/2+epsilon,d:(Z-z)/2,end:0,start,stop:start};
    nodes.push(node);
    if(list.length<=(dense?2:4)){
      for(const item of list)bounds[node.stop++]=item;
    }else{
      const axis=node.w>=Math.max(node.h,node.d)?"x":node.h>=node.d?"y":"z";
      if(!dense)list.sort((a,b)=>a.b[axis]-b.b[axis]);
      const mid=dense?split(list):list.length>>1;
      build(list.slice(0,mid),start);
      build(list.slice(mid),start+mid);
    }
    node.end=nodes.length;
  }
  if(bounds.length)build(bounds.slice(),0);
  // Reuse scratch storage in the inner loop.
  const o=[0,0,0], d=[0,0,0], extent=[0,0,0];
  const hit={nx:0,ny:0,nz:0, t:0, box:null as Box|null};
  return (x:number,y:number,z:number,u:number,v:number,w:number,limit:number)=>{
    hit.t=limit;hit.box=null;
    const ix=1/(u||1e-15),iy=1/(v||1e-15),iz=1/(w||1e-15);
    for(let k=0;k<nodes.length;){
      const n=nodes[k++];
      const a=(n.x-x)*ix,bx=(n.y-y)*iy,c=(n.z-z)*iz;
      const da=n.w*Math.abs(ix),db=n.h*Math.abs(iy),dc=n.d*Math.abs(iz);
      if(Math.max(0,a-da,bx-db,c-dc)>Math.min(hit.t,a+da,bx+db,c+dc)){
        k=n.end;
        continue;
      }
      for(let j=n.start;j<n.stop;j++){
        const {b,dx,dz}=bounds[j];
        if(!v && Math.abs(y-b.y)>b.h)continue;
        const px=x-b.x,pz=z-b.z;
        if((!u&&Math.abs(px)>dx)||(!w&&Math.abs(pz)>dz))continue;
        o[0]=b.c*px-b.s*pz;o[1]=y-b.y;o[2]=b.s*px+b.c*pz;
        d[0]=b.c*u-b.s*w;d[1]=v;d[2]=b.s*u+b.c*w;
        extent[0]=b.w;extent[1]=b.h;extent[2]=b.d;
        let near=0,far=hit.t,axis=-1;
        for(let a=0;a<3;a++){
          if(Math.abs(d[a])<1e-8){
            if(Math.abs(o[a])>extent[a]){far=-1;break;}
            continue;
          }
          const t=-o[a]/d[a],s=extent[a]/Math.abs(d[a]);
          if(t-s>near){near=t-s;axis=a;}
          far=Math.min(far,t+s);
          if(far<near)break;
        }
        if(far<near || axis<0 || near>=hit.t)continue;
        hit.box=b;hit.t=near;
        const sign=d[axis]>0?-1:1;
        hit.nx=sign*(axis===0?b.c:axis===2?b.s:0);
        hit.ny=axis===1?sign:0;
        hit.nz=sign*(axis===2?b.c:axis===0?-b.s:0);
      }
    }
    return hit;
  };
}

// Twenty-six ways to look from a place, weighted so that a smooth sky comes out exact.
const ways: [number, number, number, number][] = [];
for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) {
  const n = Math.abs(x) + Math.abs(y) + Math.abs(z), l = Math.sqrt(n);
  if (n) ways.push([x / l, y / l, z / l, n === 1 ? 1 / 21 : n === 2 ? 4 / 105 : 9 / 280]);
}
/** What each way gives to each of the six lobes: together one, for a lobe that sees the same everywhere. */
const lobes = ways.map(([x, y, z, w]) => [x, -x, y, -y, z, -z].map(c => 4 * w * Math.max(0, c)));
const whole = lobes.reduce((sum, l) => sum.map((v, i) => v + l[i]!), [0, 0, 0, 0, 0, 0]);
/** Nothing further off than this shades a place, in metres. */
const beyond = 64;
type Kept = { ground: number; bytes: Uint8Array };

/** Whether nothing stands between a lamp and this place. The glass the bulb itself sits in doesn't count, as in room-raster.ts. */
export function lampReaches(trace: ReturnType<typeof probeTracer>, l: { x: number; y: number; z: number }, x: number, y: number, z: number) {
  const dx = l.x - x, dy = l.y - y, dz = l.z - z, far = Math.hypot(dx, dy, dz), box = trace(x, y, z, dx / far, dy / far, dz / far, far).box;
  if (!box) return true;
  const u = l.x - box.x, v = l.z - box.z;
  if (Math.abs(l.y - box.y) >= box.h || Math.abs(box.c * u - box.s * v) >= box.w || Math.abs(box.s * u + box.c * v) >= box.d) return false;
  // From the bulb outwards a box it starts in stops nothing.
  return !trace(l.x, l.y, l.z, -dx / far, -dy / far, -dz / far, far - 2 * epsilon).box;
}

// Only lamps can vary between uses. Snapshot values rather than references:
// the worker can receive another grid or a different pane on any job.
function skyKey({ probes: f, light }: ProbeJob) {
  const { day, glass } = light;
  if (!day) return;
  const key = [f.pitch, ...f.near, ...f.far, ...light.sun, ...light.axis, ...light.sky, ...light.terrain,
    ...day.horizon, ...day.zenith, ...day.soil];
  if (glass) key.push(glass.scale, glass.lead, glass.seed, glass.strength, ...glass.tint, ...glass.planes);
  return key.every(Number.isFinite) ? key : undefined;
}

// One grid pair only. Independent of the output buffer transferred to the page.
// Allocate the 308 KiB payload only on the first eligible indoor sample.
class SkyCache {
  readonly valid = new Uint8Array(2 * sites);
  readonly heights = new Float32Array(2 * sites);
  readonly values = new Float32Array(2 * sites * 18);
}

/** Keeps what it reckoned: a grid that goes along with somebody asks only for the places it hasn't had. */
export class ProbeSolver {
  private boxes: Box[] = [];
  private rooms?: readonly ProbeRoom[];
  private trace = probeTracer([]);
  private lit = "";
  private kept = [new Map<number, Kept>(), new Map<number, Kept>()];
  private pitch = 0;
  private sky?: SkyCache;
  private key?: number[];
  /** Places in the soil: 1, and 2 or 3 once they have a neighbour's word. */
  private readonly buried = new Uint8Array(sites);
  constructor(private readonly options: Pick<typeof renderDefaults, "giPacking" | "skyReuse"> = renderDefaults) {}

  private walls(list: Float32Array) {
    this.boxes = [];
    for (let i = 0; i < list.length; i += wallSize) this.boxes.push({ x: list[i]!, y: list[i + 1]!, z: list[i + 2]!, w: list[i + 3]!, h: list[i + 4]!, d: list[i + 5]!, c: list[i + 6]!, s: list[i + 7]!, tint: [list[i + 8]!, list[i + 9]!, list[i + 10]!] });
    this.trace = probeTracer(this.boxes);
  }

  solve(job: ProbeJob): ProbeAnswer {
    const start = performance.now(), { probes: f, light } = job, lit = JSON.stringify(light);
    if (job.walls) { this.walls(job.walls); this.rooms = job.rooms; }
    if (job.walls || lit !== this.lit || f.pitch !== this.pitch) for (const k of this.kept) k.clear();
    this.lit = lit; this.pitch = f.pitch;
    if (this.options.skyReuse) {
      const next = skyKey(job), last = this.key;
      if (!next) this.sky = undefined;
      else if (job.walls || job.rooms || !last || next.length !== last.length || next.some((n,i) => !Object.is(n,last[i])))
        this.sky?.valid.fill(0);
      this.key = next;
    }
    const data = new Uint8Array(bytes);
    let live = 0, fresh = 0;
    for (let level = 0; level < 2; level++) {
      const p = stepOf(f, level), kept = this.kept[level]!, now = new Map<number, Kept>();
      const reach = 3 * across * p, at = level ? f.far : f.near;
      const lamps = light.lamps.filter(l => Math.hypot(l.x - at[0], l.z - at[2]) < reach + beyond + (Number.isFinite(l.range) ? l.range : 1e6));
      for (let i = 0; i < sites; i++) {
        const [x, y, z] = siteAt(f, level, i), ground = job.heights[columnOf(level, i)]!;
        const key = ((Math.round(x / p - .5) + 4096) * 8192 + Math.round(z / p - .5) + 4096) * 8192 + Math.round(y / p - .5) + 4096;
        let site = kept.get(key);
        if (!site || !Object.is(site.ground, ground)) { site = { ground, bytes: this.site(x, y, z, p, ground, light, lamps, level * sites + i) }; fresh++; }
        now.set(key, site);
        if (this.options.giPacking) {
          // Four explicit bytes per slab, including sight. No temporary
          // view for each of 28,672 copies, no alignment or endian assumption.
          const from = site.bytes;
          for (let lobe = 0; lobe < slabs; lobe++) {
            const a = 4 * lobe, b = byteOf(level, lobe, i);
            data[b] = from[a]!; data[b+1] = from[a+1]!; data[b+2] = from[a+2]!; data[b+3] = from[a+3]!;
          }
        } else for (let lobe = 0; lobe < slabs; lobe++) data.set(site.bytes.subarray(4 * lobe, 4 * lobe + 4), byteOf(level, lobe, i));
        if (site.bytes[24]! + site.bytes[25]!) live++;
      }
      // A step back and forth asks for the same again. Far more than two grids' worth is never kept.
      if (kept.size > 6 * sites) this.kept[level] = now; else for (const [k, v] of now) kept.set(k, v);
      this.clear(data, level);
    }
    return { id: job.id, data, live, fresh, workerMs: performance.now() - start };
  }

  /**
   * Marks each cell whose places all see across it: there the chip may blend by itself. A place in the soil says nothing, and no wall
   * hides it from the ones above: it takes on what they say, so a cell that the land runs through blends like any other. Out of doors
   * that is nearly every cell somebody looks at. Where all eight have found nothing at all the chip needn't even ask.
   */
  private clear(data: Uint8Array, level: number) {
    const open = (i: number, side: number, axis: number) => { const k = byteOf(level, 6, i) + 2 * side; return ((data[k]! + 256 * (data[k + 1]! & 127)) >> 5 * axis & 31) > sight; };
    const { buried } = this, step = [1, across, across * high] as const, size = [across, high, across] as const;
    for (let i = 0; i < sites; i++) { const k = byteOf(level, 6, i); buried[i] = data[k]! | data[k + 1]! | data[k + 2]! | data[k + 3]! ? 0 : 1; }
    const sum = new Float64Array(4 * 6);
    // Twice: what the first round filled says it on to a second place straight below or beside it.
    for (let round = 0; round < 2; round++) for (let i = 0; i < sites; i++) {
      if (buried[i] !== 1) continue;
      const at = [i % across, Math.floor(i / across) % high, Math.floor(i / (across * high))];
      let n = 0;
      sum.fill(0);
      for (let axis = 0; axis < 3; axis++) for (let side = 0; side < 2; side++) {
        const to = at[axis]! + (side ? 1 : -1), j = i + (side ? step[axis]! : -step[axis]!);
        // The neighbour on the far side (side 1) looks this way along the negative axis, which is its second word.
        if (to < 0 || to >= size[axis]! || buried[j] === 1 || buried[j] === 2 + round || !buried[j] && !open(j, side, axis)) continue;
        n++;
        for (let lobe = 0; lobe < 6; lobe++) { const k = byteOf(level, lobe, j); for (let c = 0; c < 4; c++) sum[4 * lobe + c]! += data[k + c]!; }
      }
      if (!n) continue;
      buried[i] = 2 + round;
      for (let lobe = 0; lobe < 6; lobe++) { const k = byteOf(level, lobe, i); for (let c = 0; c < 4; c++) data[k + c] = Math.round(sum[4 * lobe + c]! / n); }
    }
    for (let z = 0; z < across - 1; z++) for (let y = 0; y < high - 1; y++) for (let x = 0; x < across - 1; x++) {
      const first = x + across * (y + high * z);
      let all = true, seen = 0, nothing = true;
      for (let o = 0; all && o < 8; o++) {
        const i = first + (o & 1) + across * ((o >> 1 & 1) + high * (o >> 2));
        // One in the soil that none of its neighbours could tell anything leaves the cell to the slow way.
        if (buried[i]) { all = buried[i]! > 1; } else { seen++; all = open(i, o & 1, 0) && open(i, o >> 1 & 1, 1) && open(i, o >> 2, 2); }
        for (let lobe = 0; nothing && lobe < 6; lobe++) { const k = byteOf(level, lobe, i); nothing = !data[k] && !data[k + 1] && !data[k + 2] && data[k + 3]! > 253; }
      }
      if (!all || !seen) continue;
      data[byteOf(level, 6, first) + 1]! |= 128;
      if (nothing) data[byteOf(level, 6, first) + 3]! |= 128;
    }
  }

  private site(x: number, y: number, z: number, pitch: number, ground: number, light: Light, lamps: readonly Source[], slot: number) {
    if (this.sky && !Object.is(this.sky.heights[slot], ground)) this.sky.valid[slot] = 0;
    const out = new Uint8Array(4 * slabs), { trace, boxes } = this;
    if (boxes.some(b => inside(b, x, y, z))) return out;
    // Under the land: a cellar or a bunker has a ceiling between itself and the soil. Without one the place is buried.
    const under = y <= ground;
    if (under && !trace(x, y, z, 0, 1, 0, Math.min(beyond, ground - y)).box) return out;
    const sums = new Float64Array(24), { glass } = light, dye: RGB = [1, 1, 1];
    // How much of what arrives here comes off walls, times what they throw back. Light goes to and fro between them, by that much less each time.
    let shut = 0;
    ways.forEach(([dx, dy, dz], way) => {
      const soil = dy < 0 && !under && Number.isFinite(ground), far = soil ? Math.min(beyond, (y - ground) / -dy) : beyond;
      const { nx, ny, nz, t, box } = trace(x, y, z, dx, dy, dz, far), share = lobes[way]!;
      // What finds no wall down there ends in the soil, not in the sky.
      let red = 0, green = 0, blue = 0, open = under ? 0 : 1;
      if (box || soil && far < beyond) {
        const a = box ? nx : 0, b = box ? ny : 1, c = box ? nz : 0, tint = box?.tint ?? light.terrain;
        // Off what was hit, and a little back the way it came: right in a corner the wall beside it would be no wall any more, and the sun came in.
        const to = Math.max(0, t - 2 * epsilon), px = x + dx * to + a * epsilon, py = y + dy * to + b * epsilon, pz = z + dz * to + c * epsilon;
        const sky = b > -.99 && !trace(px, py, pz, 0, 1, 0, beyond).box ? .5 + .5 * b : 0;
        // The world's own light from below already says what open land throws back: only what is different there counts.
        open = box ? 0 : sky;
        const [su, sv, sw] = light.axis;
        let sun = Math.max(0, a * su + b * sv + c * sw);
        if (sun && (!light.sun.some(v => v > 0) || trace(px, py, pz, su, sv, sw, beyond).box)) sun = 0;
        if (open) sun = 0;
        const above = box ? sky : 0;
        if (box) shut += ways[way]![3] * (.2126 * tint[0] + .7152 * tint[1] + .0722 * tint[2]);
        // Light that came through a stained pane has some of its colour, the sun's on the way in and a lamp's too.
        const dyed = (u: number, v: number, w: number, limit: number) => { dye.fill(1); if (glass) roomTransmit(glass, dye, px, py, pz, u, v, w, limit, true); };
        if (sun) dyed(su, sv, sw, beyond); else dye.fill(1);
        red = light.sun[0] * sun * dye[0] + light.sky[0] * above; green = light.sun[1] * sun * dye[1] + light.sky[1] * above; blue = light.sun[2] * sun * dye[2] + light.sky[2] * above;
        for (const l of lamps) {
          const u = l.x - px, v = l.y - py, w = l.z - pz, dist = Math.hypot(u, v, w);
          if (dist < epsilon || dist >= l.range || l.cone !== undefined && v / dist < l.cone) continue;
          const slant = (a * u + b * v + c * w) / dist;
          if (slant <= 0 || !lampReaches(trace, l, px, py, pz)) continue;
          const k = slant * (1 - (dist / l.range) ** 4) ** 2 / Math.max(.25, dist * dist);
          dyed(u / dist, v / dist, w / dist, dist);
          red += k * l.rgb[0] * dye[0]; green += k * l.rgb[1] * dye[1]; blue += k * l.rgb[2] * dye[2];
        }
        // And once more what comes back through a pane to this place.
        dye.fill(1);
        if (glass) { roomTransmit(glass, dye, x, y, z, dx, dy, dz, t, true); red *= dye[0]; green *= dye[1]; blue *= dye[2]; }
        red = Math.min(1, red * tint[0] / Math.PI); green = Math.min(1, green * tint[1] / Math.PI); blue = Math.min(1, blue * tint[2] / Math.PI);
      }
      for (let i = 0; i < 6; i++) if (share[i]) { sums[4 * i]! += share[i]! * red; sums[4 * i + 1]! += share[i]! * green; sums[4 * i + 2]! += share[i]! * blue; sums[4 * i + 3]! += share[i]! * open; }
    });
    // Under a roof the world's own light from the sky is taken away, all but a trace (shade.ts). What the windows let in is counted here:
    // the sky and the land seen from this place, and what the walls throw back of them. The same as in a room's own field and in its finished light.
    let day: Float32Array = new Float32Array(18), start = 0;
    // A lintel, balcony or gutter can block the vertical ray outdoors too.
    // Restore sky only where the room took it away in the first place.
    if (light.day && !under && trace(x, y, z, 0, 1, 0, beyond).box &&
        (!this.rooms || this.rooms.some(room => inRoom(room, x, y, z)))) {
      const cache = this.key && (this.sky ??= new SkyCache());
      if (cache?.valid[slot]) {
        day = cache.values;
        start = 18 * slot;
      } else {
        roomSkyLight(light.day, trace, day, 1, glass)(x, y, z, 0);
        if (cache) {
          cache.values.set(day, 18 * slot);
          cache.heights[slot] = ground;
          cache.valid[slot] = 1;
        }
      }
    }
    const again = 1 / (1 - Math.min(.6, shut));
    for (let i = 0; i < 6; i++) {
      for (let c = 0; c < 3; c++) out[4 * i + c] = Math.round(255 * Math.sqrt(Math.min(1, again * sums[4 * i + c]! / whole[i]! + day[start + 3 * i + c]!)));
      out[4 * i + 3] = Math.round(255 * Math.min(1, sums[4 * i + 3]! / whole[i]!));
    }
    // How far it sees along each axis, for whoever asks what stands between a wall and this place.
    const see = (u: number, v: number, w: number) => { const { t, box } = trace(x, y, z, u, v, w, 1.3 * pitch); return box ? Math.min(30, Math.floor(t / pitch * sight)) : 31; };
    const pos = see(1, 0, 0) | see(0, 1, 0) << 5 | see(0, 0, 1) << 10, neg = see(-1, 0, 0) | see(0, -1, 0) << 5 | see(0, 0, -1) << 10;
    out.set([pos & 255, pos >> 8, neg & 255, neg >> 8], 24);
    return out;
  }
}
