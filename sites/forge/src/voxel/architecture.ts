import { fitted } from "./openings.js";
import { inn, stairClearance } from "./inn.js";
import { approachPoint, intersectRims, solids, worldPoint, type Point } from "./sketch.js";
import { radians, toPlan, type Frame } from "./frame.js";
import { roomStyle } from "../catalog.js";
import { faces, pieces, stairCount, type Block, type Studio, type Face } from "./studio.js";
import { ends, overlap, pierced, stairHoles, stairPlans, stairSpaces } from "./stairs.js";
import { seam, sockets, opposite, type Sockets } from "./joints.js";

export type Part = Pick<Block, "x" | "y" | "z" | "w" | "h" | "d"> & {
  support?: boolean;
  accent?: boolean;
  detail?: boolean;
  glow?: boolean;
  upper?: boolean;
  ramp?: { axis: "x" | "z"; positive: boolean; rise: number; lead?: number };
};
export const MAX_PARTS = 80;

// One room has at most 1 slab, 4 × (4 wall fragments + 4 trim pieces),
// 1 ceiling, up to 24 decorative pieces and 15 steps. No overlapping cutters or boolean meshes.
export function architecture(b: Block, cuts: Sockets = {}): Part[] {
  if (b.loft) return inn(b,cuts,MAX_PARTS);
  if (b.sketch) return [];
  if (b.type !== "room") return [{ ...b, support: b.type === "floor" }];
  if (!b.openings && !b.gone && !b.roof && !b.trim && !b.windows && !b.steps && !b.base && !b.closed && !b.lid && !Object.keys(cuts).length)
    return pieces(b).map((p,i) => ({ ...p, support: i === 0 }));
  const { x, y, z, w, d, h, thickness: t } = b;
  const style = roomStyle(b);
  const out: Part[] = [];
  const base = Math.max(t, b.base ?? t);
  out.push({ x, y: y - base, z, w, h: base, d, support: true });
  const front = b.closed ? undefined : b.door ?? "+Z";
  for (const side of faces) {
    const across = side.endsWith("X"), sign = side[0] === "+" ? 1 : -1;
    const width = across ? d : w, start = across ? z : x;
    const edge = (across ? x : z) + (sign > 0 ? across ? w : d : 0);
    // The X walls stand between the Z walls. Where one of those is gone they run on to the edge of the floor.
    const inset = across && !b.gone?.includes("-Z") ? t : 0, outset = across && !b.gone?.includes("+Z") ? t : 0;
    const span = width - inset - outset;
    const add = (u: number, bottom: number, length: number, height: number, depth = t, offset = -t, detail = false) => {
      if (length <= 0 || height <= 0) return;
      const v = sign > 0 ? edge + offset : edge - offset - depth;
      out.push({ x: across ? v : start + u, z: across ? start + u : v, y: y + bottom,
        w: across ? depth : length, d: across ? length : depth, h: height, detail, accent: detail });
    };
    const gone = !!b.gone?.includes(side);
    if (!gone) {
    const linked = cuts[side] !== undefined;
    const passage = linked || side === front;
    const center = linked ? cuts[side]! - start : width / 2;
    const manual=fitted(b,side,width,t+250,linked);
    const bays=manual??(passage||b.windows?[{center,width:passage?1500:Math.min(style.window,span-600),
      sill:passage?0:style.sill,head:passage?2200:style.head}]:[]);
    let cursor=inset;
    for (const [i,bay] of bays.entries()) {
      const {width:opening,sill,head,center}=bay;
      const a = center - opening / 2, end = a + opening;
      add(cursor,0,a-cursor,h);
      cursor=end;
      if(i===bays.length-1)add(end,0,width-outset-end,h);
      add(a,head,opening,h-head);
      add(a,0,opening,sill);
      if (b.trim && !linked) {
        const trim = style.trim;
        add(a-trim, sill, trim, head-sill, 60, 0, true);
        add(end, sill, trim, head-sill, 60, 0, true);
        add(a-trim, head, opening+trim*2, trim, 80, 0, true);
        if (sill) {
          add(a-trim, sill-trim, opening+trim*2, trim, 110, 0, true);
          if (b.profile === "timber" || b.profile === "civic") {
            add(center-23, sill, 46, head-sill, 60,-35,true);
            add(a,sill+(head-sill)*0.64,opening,46,55,-40,true);
          }
          if (b.profile === "hull") {
            for (const u of [a+opening/4,end-opening/4]) add(u-32,sill,64,head-sill,95,-75,true);
          }
        }
      }
    }
    if(!bays.length)add(inset,0,span,h);
    if (b.trim && !linked) {
      const band = b.profile === "hull" ? 180 : b.profile === "civic" ? 125 : 70;
      add(inset,h-band,span,band,105,0,true);
      if (b.profile === "tower") out[out.length-1].glow = true;
      if (b.profile) {
        const post = b.profile === "timber" ? 155 : b.profile === "civic" ? 250 : 120;
        const gap = b.profile === "hull" ? Math.min(230,span/12) : 0;
        for (const u of [inset+gap,width-outset-post-gap]) {
          add(u,0,post,h-band,85,0,true);
          if (b.profile === "tower") out[out.length-1].glow = true;
        }
        if (b.profile === "timber" || b.profile === "hull") {
          let start=inset;
          for(const bay of bays)if(!bay.sill){
            add(start,0,bay.center-bay.width/2-start,180,90,0,true);
            start=bay.center+bay.width/2;
          }
          add(start,0,width-outset-start,180,90,0,true);
        }
        if (b.profile === "civic" && passage) add(center-1100,2250,2200,125,550,0,true);
      }
    }
    }
    if (side === front && b.steps) {
      const count = stairCount(b.steps);
      for (let i = 0; i < count; i++) {
        const height = b.steps - Math.round((i + 1) * b.steps / (count + 1));
        add(width/2 - 900, -b.steps, 1800, height, 320, i*320);
        out[out.length-1].support = true;
      }
    }
  }
  if (b.roof) out.push({ x, y: y+h, z, w, d, h: 180, accent: true });
  if (b.lid) out.push({ x, y: y+h, z, w, d, h: b.lid, support: true });
  if(out.length>MAX_PARTS)throw Error("Room detail limit. Remove some trim or use fewer openings.");
  return out;
}

// For landing and headroom queries the support and solid parts agree.
// Decoration is excluded from picking and movement.
export function intersects(a: Part, b: Part) {
  return a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h &&
    a.z < b.z+b.d && b.z < a.z+a.d;
}
// Separating axes in the two local plans. Used only when accepting an edit.
export function overlapsPlan(a: Part, fa: Frame | undefined, b: Part, fb: Frame | undefined) {
  if (!fa && !fb) return intersects(a,b);
  if (a.y >= b.y+b.h || b.y >= a.y+a.h) return false;
  const p = toPlan(fa,a.x+a.w/2,a.z+a.d/2), q = toPlan(fb,b.x+b.w/2,b.z+b.d/2);
  const aa = radians(fa), ab = radians(fb);
  for (const axis of [aa, ab, aa+Math.PI/2, ab+Math.PI/2]) {
    const half = (box: Part, angle: number) =>
      (box.w*Math.abs(Math.cos(axis-angle))+box.d*Math.abs(Math.sin(axis-angle)))/2;
    if (Math.abs((p.x-q.x)*Math.cos(axis)+(p.z-q.z)*Math.sin(axis)) >= half(a,aa)+half(b,ab)-0.00001) return false;
  }
  return true;
}
export function passageSpace(b: Block, face: Face, center: number): Part {
  const across = face.endsWith("X");
  const edge = (across ? b.x : b.z) + (face[0] === "+" ? across ? b.w : b.d : 0);
  return { x: across ? edge-700 : center-750, y: b.y, z: across ? center-750 : edge-700,
    w: across ? 1400 : 1500, h: 2200, d: across ? 1500 : 1400 };
}

export function connection(s: Studio, index: number, face: Face) {
  const current = s.joints?.find(pair => pair.includes(index) &&
    seam(s.blocks[index], s.blocks[pair[0] === index ? pair[1] : pair[0]])?.face === face);
  if (current) return { remove: current };
  const room = s.blocks[index];
  let match = -1;
  for (let i = 0; i < s.blocks.length; i++) {
    if (i === index || seam(room, s.blocks[i])?.face !== face) continue;
    if (match !== -1) return;
    match = i;
  }
  if (match !== -1) return { target: match };
}

export function toggleConnection(s: Studio, index: number, face: Face) {
  const choice = connection(s,index,face);
  if (!choice) throw Error("Choose one level neighbour with a shared wall.");
  if (choice.remove) {
    s.joints = s.joints!.filter(pair => pair !== choice.remove);
    return;
  }
  const before = { ...s, joints: s.joints?.slice() };
  (s.joints ??= []).push([index,choice.target!]);
  validateClearance(s, before);
}

function doorways(b: Block, ports: Sockets) {
  if (b.sketch) return [];
  const front = b.door ?? "+Z", along = front.endsWith("X") ? b.z+b.d/2 : b.x+b.w/2;
  return [...(Object.entries(ports) as [Face, number][]).map(([face,center]) => passageSpace(b,face,center)),
    ...(b.closed || ports[front] !== undefined ? [] : [passageSpace(b,front,along)])];
}

// Run only on release or an explicit command. Decorative trim has no collider.
export function validateClearance(s: Studio, previous?: Studio) {
  if (!s.joints?.length && !s.stairs?.length && !s.blocks.some(b => b.steps || b.loft)) return;
  const ports = sockets(s.blocks, s.joints);
  // A previously accepted building may already have trim or columns in
  // its stair clearance. Check every new or changed pair, including changes
  // to the sockets. Match duplicates once each, even after a block deletion.
  const kept = new Set<number>();
  if (previous) {
    // Neither a material on a wall nor a lasting number says anything about where things stand.
    const key = (b: Block, socket: Sockets) => JSON.stringify([{ ...b, id: undefined, skins: undefined }, socket]);
    const old = sockets(previous.blocks, previous.joints);
    const counts = new Map<string, number>();
    previous.blocks.forEach((b,i) => {
      const k = key(b, old[i]);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
    s.blocks.forEach((b,i) => {
      const k = key(b, ports[i]), n = counts.get(k) ?? 0;
      if (n) {
        kept.add(i);
        counts.set(k, n - 1);
      }
    });
    // A stair that is new or moved asks again in both its rooms.
    const flight = (t: Studio) => ends(t.blocks,t.stairs).map((at,i) => JSON.stringify([{ ...t.stairs![i], from: 0, to: 0 }, ...at.map(j => ({ ...t.blocks[j], id: undefined }))]));
    const had = new Set(flight(previous)), at = ends(s.blocks,s.stairs);
    flight(s).forEach((k,i) => { if (!had.has(k)) for (const j of at[i]) kept.delete(j); });
    if (kept.size === s.blocks.length) return;
  }
  const changed = (a: number, b: number) => !kept.has(a) || !kept.has(b);
  const plans = stairPlans(s.blocks, s.stairs), holes = stairHoles(s.blocks, s.stairs, plans);
  const parts = s.blocks.map((b,i) => pierced(architecture(b, ports[i]), b, holes[i]));
  const sketches = s.blocks.flatMap((b,owner)=>!b.sketch ? [] : solids(b).filter(p=>p.role!=='trim' && p.role!=='band').map(p=>{
    const rim=p.rim.map(q=>worldPoint(b,q)), xs=rim.map(p=>p[0]), zs=rim.map(p=>p[1]);
    return {...p, owner, rim, left:Math.min(...xs),right:Math.max(...xs),front:Math.min(...zs),back:Math.max(...zs)};
  }));
  for (const step of sketches) {
    if(step.role!=="step") continue;
    const blocked=(p:Point[],low:number,high:number)=> low<step.top+2100 && high>step.bottom && intersectRims(step.rim,p);
    // The first tread shares an edge with its own jambs and foundation.
    // Leave their boundary out of the test while still checking a return wall.
    const inset=step.rim.map(([x,z],i):Point=>{
      const [u,v]=step.rim[(i+2)%4];
      return [x+(u-x)*.001,z+(v-z)*.001];
    });
    if(sketches.some(p=>{
      if(!changed(step.owner,p.owner)) return false;
      if(p.left>step.right || p.right<step.left || p.front>step.back || p.back<step.front) return false;
      if(p.owner!==step.owner) return blocked(p.rim,p.bottom,p.top);
      return p.role!=="step" && p.bottom<step.top+2100 && p.top>step.bottom && intersectRims(p.rim,inset);
    }) ||
       parts.some((pieces,i)=>changed(step.owner,i) && pieces.some(p=>{
         if (p.detail || p.y>=step.top+2100 || p.y+p.h<=step.bottom) return false;
         const {x,z,w,d}=p;
         const rim:Point[]=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
         return blocked(rim.map(q=>worldPoint(s.blocks[i],q)),p.y,p.y+p.h);
       }))) throw Error("Keep entrances and stairs clear.");
  }
  function clear(space: Part, owner: number, other?: number) {
    if (sketches.length) {
      const { x,z,w,d }=space;
      const corners: Point[]=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
      const rim=corners.map(p=>worldPoint(s.blocks[owner],p));
      if (sketches.some(p=>changed(owner,p.owner) && p.bottom<space.y+space.h && p.top>space.y && intersectRims(p.rim,rim)))
        throw Error("Keep entrances and stairs clear.");
    }
    if (parts.some((pieces,i) => i !== owner && i !== other && changed(owner,i) &&
      pieces.some(p => !p.detail && overlapsPlan(p,s.blocks[i].frame,space,s.blocks[owner].frame)))) throw Error("Keep entrances and stairs clear.");
  }
  for (const [a,b] of s.joints ?? []) {
    const { face, center } = seam(s.blocks[a],s.blocks[b])!;
    clear(passageSpace(s.blocks[a],face,center),a,b);
  }
  ends(s.blocks,s.stairs).forEach(([from,to],i) => {
    for (const space of stairSpaces(plans[i],s.blocks[from])) clear(space,from,to);
    if (changed(from,to)) for (const [room,taken] of [[from,plans[i].footprint],[to,plans[i].holes]] as const)
      if (doorways(s.blocks[room],ports[room]).some(p => taken.some(r => overlap(p,r)))) throw Error("Keep the doors free. Stand the stairs further from them.");
  });
  for (let i=0; i<s.blocks.length; i++) {
    const room = s.blocks[i];
    if (room.loft) for(const space of stairClearance(room)) clear(space,i);
    if (!room.steps) continue;
    for (const p of parts[i]) if (p.support && p.y < room.y && p.y + p.h < room.y) {
      clear({ ...p, h: p.h + 2100 },i);
    }
  }
}

export function outside(b: Block, distance: number) {
  if(b.sketch) {
    const [x,z]=approachPoint(b,distance);
    return {x:x/1000,z:z/1000};
  }
  const face = b.door ?? "+Z";
  const across = face.endsWith("X"), sign = face.startsWith("+") ? 1 : -1;
  const p = toPlan(b.frame,b.x+b.w/2 + (across ? sign*(b.w/2+distance) : 0),
    b.z+b.d/2 + (across ? 0 : sign*(b.d/2+distance)));
  return { x:p.x/1000, z:p.z/1000 };
}

// A wing is an ordinary, independently selectable room. The inherited
// frame keeps both halves of the passage coincident after a group turn.
export function extendRoom(s:Studio,index:number,side:Face,depth:number){
  const source=s.blocks[index];
  if(source.type!=="room"||source.sketch||depth<3000||!Number.isSafeInteger(depth))
    throw Error("Choose a rectangular room and at least 3 m of depth.");
  if(source.gone?.includes(side))throw Error("Choose a side that still has its wall.");
  if(source.openings?.some(o=>o.wall===side)||connection(s,index,side))
    throw Error("Choose a free wall without fitted openings.");
  const wing:Block={...source,door:side===(source.door??"+Z")?side:opposite[side]};
  delete wing.id;
  delete wing.steps;
  delete wing.openings;
  delete wing.gone;
  delete wing.skins;
  if(wing.loft){wing.h-=wing.loft.rise;delete wing.loft;}
  const alongX=side.endsWith("X");
  if(alongX){wing.x+=side==="+X"?source.w:-depth;wing.w=depth;}
  else {wing.z+=side==="+Z"?source.d:-depth;wing.d=depth;}
  const corners:Point[]=[[wing.x,wing.z],[wing.x+wing.w,wing.z],[wing.x+wing.w,wing.z+wing.d],[wing.x,wing.z+wing.d]];
  const footprint=corners.map(([x,z])=>worldPoint(wing,[x<wing.x+wing.w/2?x+1:x-1,z<wing.z+wing.d/2?z+1:z-1]));
  for(const other of s.blocks){
    if(source===other || other.y+other.h<=wing.y || other.y>=wing.y+wing.h)continue;
    const rims=other.sketch ? solids(other).map(p=>p.rim) : [[[other.x,other.z],[other.x+other.w,other.z],
      [other.x+other.w,other.z+other.d],[other.x,other.z+other.d]] as Point[]];
    if(rims.some(rim=>intersectRims(footprint,rim.map(p=>worldPoint(other,p)))))
      throw Error("That wing would overlap another brush. Choose a free wall or reduce its depth.");
  }
  if(!seam(source,wing))throw Error("Move the stairs or choose a free wall.");
  const next={...s,blocks:[...s.blocks,wing],joints:[...(s.joints??[]),[index,s.blocks.length] as [number,number]]};
  validateClearance(next,s);
  s.blocks=next.blocks;
  s.joints=next.joints;
}
