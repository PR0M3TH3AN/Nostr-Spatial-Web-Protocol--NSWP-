import {buildFloors,stairPlan} from "./storeys.js";
import {fitRoom,type Bay,type Fitting,type Run} from "./fittings.js";
import {faceOf, shapeRoom, straight, type CutFace, type Shown} from "./face-cuts.js";
import {band, chips, pushed, type Shape} from "./shapes.js";
import {freeShape} from "./free-shapes.js";
import { entrance, fitted, readEntrance, riseOf, stairWidth, standardDoor, toppedRim } from "./openings.js";
import { inn, stairClearance } from "./inn.js";
import { approachPoint, intersectRims, solids, worldPoint, type Point } from "./sketch.js";
import { radians, toPlan, type Frame } from "./frame.js";
import { roomStyle } from "../catalog.js";
import { faces, pieces, stairCount, type Block, type Studio, type Face } from "./studio.js";
import { seam, sockets, opposite, type Sockets } from "./joints.js";

type Flags = {
  fitting?: Fitting;
  slide?: number;
  support?: boolean;
  accent?: boolean;
  detail?: boolean;
  glow?: boolean;
  upper?: boolean;
  level?: -1|0|1;
  landing?:boolean;
  banister?:boolean;
  nosing?:boolean;
  stringer?:{across:boolean;slope:number};
  ramp?: { axis: "x" | "z"; positive: boolean; rise: number; lead?: number };
  /** The shape of `cuts` it belongs to. */
  cut?: number;
};
export type BoxPart = Pick<Block, "x" | "y" | "z" | "w" | "h" | "d"> & Flags & {
  /** Sides of it that show the material of a cut: which of the six, and where that begins on them. */
  shown?: Shown[];
};
/**
 * What isn't a box (shapes.ts). It has no x or w of its own, so code that would take it for its box doesn't compile. Ask it for
 * its faces, or say with `hulls` that the boxes around its pieces are enough.
 */
export type ShapePart = Flags & { shape: Shape; /** The face of a room it stands in. A free shape stands in none. */ on?: CutFace };
export type Part = BoxPart | ShapePart;
/** Whether a room has anything that isn't a box. */
export const curved = (b: Block) => !b.sketch && !!(b.type === "shape" || b.doorTop || b.openings?.some((o) => o.top) || b.cuts?.some((c) => !straight(c)));
export const isBox = (p: Part): p is BoxPart => !("shape" in p);
/** Boxes that hold a part, a little too large for one that isn't a box: for keeping things clear, never for standing on or bumping into. */
export const hulls = (p: Part): BoxPart[] => {
  if (isBox(p)) return [p];
  const { shape, on: _, ...flags } = p;
  return shape.solids.map((s) => ({ ...flags, ...s.box }));
};
/** Contact shade reaches over a meter and needs no finer boxes than this, in mm. */
export const forShade = 150;
/** Boxes that follow a part to within a few centimeters: for contact shade, room light, cables and small pictures of a place. */
export const chipsOf = (p: Part, step = 60): BoxPart[] => {
  if (isBox(p)) return [p];
  const { shape, on: _, ...flags } = p;
  return chips(shape, step).map((c) => ({ ...flags, ...c }));
};
export const MAX_PARTS = 80;

// One room has at most 1 slab, 4 × (4 wall fragments + 4 trim pieces),
// 1 ceiling, up to 24 decorative pieces and 15 steps. No overlapping cutters or boolean meshes.
export function architecture(b: Block, cuts: Sockets = {}): Part[] {
  const runs:Run[]=[];
  const shell=roomParts(b,cuts,runs);
  const parts=b.cuts?shapeRoom(b,shell,MAX_PARTS):shell;
  if(b.fittings)fitRoom(b,runs,parts,MAX_PARTS);
  return b.floors?buildFloors(b,parts,MAX_PARTS,upper=>roomParts(upper,{},[],true)):parts;
}
export function wallRuns(b:Block,cuts:Sockets){
  const runs:Run[]=[];
  roomParts(b,cuts,runs);
  return runs;
}
function roomParts(b:Block,cuts:Sockets,runs:Run[],upper=false):Part[]{
  readEntrance(b); // A drag shows its walls before the world is checked.
  if (b.loft) return inn(b,cuts,MAX_PARTS);
  if (b.sketch) return [];
  if (b.type === "shape") return [{ shape: freeShape(b, b.shape!), support: true }];
  if (b.type !== "room") return [{ ...b, support: b.type === "floor" }];
  if (!b.fittings && !b.placed && !b.openings && !b.gone && !b.roof && !b.trim && !b.windows && !b.steps && !b.base && !Object.keys(cuts).length)
    return pieces(b).map((p,i) => ({ ...p, support: i === 0 }));
  const { x, y, z, w, d, h, thickness: t } = b;
  const style = roomStyle(b);
  const out: BoxPart[] = [], tops: ShapePart[] = [];
  const base = Math.max(t, b.base ?? t);
  if(!upper)out.push({ x, y: y - base, z, w, h: base, d, support: true });
  const front = b.door ?? "+Z";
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
    const door = linked ? standardDoor : entrance(b);
    const center = linked ? cuts[side]! - start : width / 2;
    const bayWidth=Math.min(span-600,side==="-Z"?2600:1800);
    const aboveWindow=side==="-Z"||side===front||b.openings?.some(o=>o.wall===side)||b.windows;
    const manual=upper ? (aboveWindow?[{width:bayWidth,center:width/2,sill:850,head:2200}]:[])
      : fitted(b,side,width,t+250,linked);
    const bays:Bay[]=manual??(passage||b.windows?[{center,...(passage&&!linked?{top:b.doorTop,rise:b.doorRise}:{}),width:passage?door.width:Math.min(style.window,span-600),
      sill:passage?0:style.sill,head:passage?door.height:style.head}]:[]);
    if(b.fittings||b.placed)runs.push({side,bays,linked});
    let cursor=inset;
    for (const [i,bay] of bays.entries()) {
      const {width:opening,sill,head,center}=bay;
      // The wall leaves a square hole. What stays of it around a round top is a shape of its own.
      const {top}=bay,rim=top&&toppedRim(bay,center-opening/2,sill,opening,head-sill);
      if(rim)tops.push({shape:pushed(rim,faceOf(b,side),-t,0,true,[true,true]),on:side});
      const spring=rim?top==="circle"?sill:head-riseOf(bay,opening,head-sill):head;
      const a = center - opening / 2, end = a + opening;
      add(cursor,0,a-cursor,h);
      cursor=end;
      if(i===bays.length-1)add(end,0,width-outset-end,h);
      add(a,head,opening,h-head);
      add(a,0,opening,sill);
      if(upper){
        add(a-65,sill,65,head-sill,55,-t-55,true);
        add(end,sill,65,head-sill,55,-t-55,true);
        add(a-65,sill-55,opening+130,55,105,-t-105,true);
        add(a-65,head,opening+130,65,60,-t-60,true);
      }
      if (b.trim && !linked) {
        const trim = style.trim;
        add(a-trim, sill, trim, spring-sill, 60, 0, true);
        add(end, sill, trim, spring-sill, 60, 0, true);
        if(rim)tops.push({shape:band(rim,faceOf(b,side),-t-60,-t,trim),on:side,detail:true,accent:true});
        else add(a-trim, head, opening+trim*2, trim, 80, 0, true);
        if (sill && top!=="circle") {
          add(a-trim, sill-trim, opening+trim*2, trim, 110, 0, true);
          if ((!upper || side===front) && (b.profile === "timber" || b.profile === "civic")) {
            add(center-23, sill, 46, head-sill, 60,-35,true);
            if(!rim)add(a,sill+(head-sill)*0.64,opening,46,55,-40,true);
          }
          if (b.profile === "hull" && !rim) {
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
        if (!upper && b.profile === "civic" && passage) add(center-door.width/2-350,door.height+50,door.width+700,125,550,0,true);
      }
    }
    }
    if (side === front && b.steps) {
      const count = stairCount(b.steps), wide = stairWidth(b);
      for (let i = 0; i < count; i++) {
        const height = b.steps - Math.round((i + 1) * b.steps / (count + 1));
        add(width/2 - wide/2, -b.steps, wide, height, 320, i*320);
        out[out.length-1].support = true;
      }
    }
  }
  if (b.roof) out.push({ x, y: y+h, z, w, d, h: 180, accent: true });
  if(out.length+tops.length>MAX_PARTS)throw Error("Room detail limit. Remove some trim or use fewer openings.");
  return tops.length?[...out,...tops]:out;
}

// For landing and headroom queries the support and solid parts agree.
// Decoration is excluded from picking and movement.
export function intersects(a: BoxPart, b: BoxPart) {
  return a.x < b.x+b.w && b.x < a.x+a.w && a.y < b.y+b.h && b.y < a.y+a.h &&
    a.z < b.z+b.d && b.z < a.z+a.d;
}
// Separating axes in the two local plans. Used only when accepting an edit.
function overlapsPlan(a: BoxPart, fa: Frame | undefined, b: BoxPart, fb: Frame | undefined) {
  if (!fa && !fb) return intersects(a,b);
  if (a.y >= b.y+b.h || b.y >= a.y+a.h) return false;
  const p = toPlan(fa,a.x+a.w/2,a.z+a.d/2), q = toPlan(fb,b.x+b.w/2,b.z+b.d/2);
  const aa = radians(fa), ab = radians(fb);
  for (const axis of [aa, ab, aa+Math.PI/2, ab+Math.PI/2]) {
    const half = (box: BoxPart, angle: number) =>
      (box.w*Math.abs(Math.cos(axis-angle))+box.d*Math.abs(Math.sin(axis-angle)))/2;
    if (Math.abs((p.x-q.x)*Math.cos(axis)+(p.z-q.z)*Math.sin(axis)) >= half(a,aa)+half(b,ab)-0.00001) return false;
  }
  return true;
}
export function passageSpace(b: Block, face: Face, center: number): BoxPart {
  const across = face.endsWith("X");
  const edge = (across ? b.x : b.z) + (face[0] === "+" ? across ? b.w : b.d : 0);
  const { width, height } = standardDoor;
  return { x: across ? edge-700 : center-width/2, y: b.y, z: across ? center-width/2 : edge-700,
    w: across ? 1400 : width, h: height, d: across ? width : 1400 };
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

// Run only on release or an explicit command. Decorative trim has no collider.
export function validateClearance(s: Studio, previous?: Studio) {
  if (!s.joints?.length && !s.blocks.some(b => b.steps || b.loft || b.floors)) return;
  const ports = sockets(s.blocks, s.joints);
  // A previously accepted building may already have trim or columns in
  // its stair clearance. Check every new or changed pair, including changes
  // to the sockets. Match duplicates once each, even after a block deletion.
  const kept = new Set<number>();
  if (previous) {
    // A material on a wall takes no room.
    const key = (b: Block, socket: Sockets) => JSON.stringify([b.skins || b.look ? { ...b, skins: undefined, look: undefined } : b, socket]);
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
    if (kept.size === s.blocks.length) return;
  }
  const changed = (a: number, b: number) => !kept.has(a) || !kept.has(b);
  const parts = s.blocks.map((b,i) => architecture(b, ports[i]).flatMap(hulls));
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
  function clear(space: BoxPart, owner: number, other?: number) {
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
  for (let i=0; i<s.blocks.length; i++) {
    const room = s.blocks[i];
    for(const dir of ["above","below"] as const)if(room.floors?.[dir])clear(stairPlan(room,dir).space,i);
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
  delete wing.steps;
  delete wing.openings;
  delete wing.gone;
  delete wing.skins;
  delete wing.cuts;
  delete wing.floors;
  delete wing.fittings;
  delete wing.placed;
  delete wing.doorWidth;
  delete wing.doorHeight;
  delete wing.doorTop;
  delete wing.doorRise;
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
      throw Error("That room would overlap another piece. Choose a free wall or make it less deep.");
  }
  if(!seam(source,wing))throw Error("Move the stairs or choose a free wall.");
  const next={...s,blocks:[...s.blocks,wing],joints:[...(s.joints??[]),[index,s.blocks.length] as [number,number]]};
  validateClearance(next,s);
  s.blocks=next.blocks;
  s.joints=next.joints;
}
