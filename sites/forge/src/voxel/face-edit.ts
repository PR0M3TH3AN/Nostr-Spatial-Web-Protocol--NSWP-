import { walls, type Host } from "./openings.js";
import type { Block } from "./studio.js";
import { goOn, isFlat, settle } from "./skins.js";
import { distance, isStrip, knots, lerp, MAX_KNOTS, reshape, type Point } from "./sketch.js";

export function canClip(b: Block | undefined, linked: boolean) {
  return !!b && !linked && !b.loft && !isStrip(b) && (b.sketch?.points.length ?? 4) < MAX_KNOTS;
}

// Rectangular rooms store the outside of a wall, traces its centre line.
// Preserve the original wall envelope within one millimetre on conversion.
export function corners(b: Block): Point[] {
  if (b.sketch) return knots(b);
  const inset = b.type === "room" ? Math.round(b.thickness / 2) : 0;
  const x = b.x + inset, z = b.z + inset, X = b.x + b.w - inset, Z = b.z + b.d - inset;
  return [[x,z],[X,z],[X,Z],[x,Z]];
}

const edgeOf = (wall: Host) => typeof wall === "number" ? wall : walls.indexOf(wall);
const mm = (p: Point): Point => [Math.round(p[0]), Math.round(p[1])];

// Replace a corner by a bevel. Entrance belongs to the original outgoing
// edge, never the new bevel. Work on a copy even during the drag preview.
export function clipCorner(b: Block, i: number, amount: number) {
  if (!canClip(b,false)) throw Error("Choose a plain room or a closed floor with fewer than 24 corners.");
  if (!amount) return b;
  const pts = corners(b), n = pts.length, start = pts[i];
  const entrance = b.sketch?.entrance ?? ["-Z","+X","+Z","-X"].indexOf(b.door ?? "+Z");
  const bevel = (end: Point) => {
    const length = distance(start,end);
    if (amount < 0 || amount > length - 100) throw Error("Drag less to keep both sides of the corner.");
    return mm(lerp(start,end,amount / length));
  };
  pts.splice(i,1,bevel(pts[(i+n-1)%n]),bevel(pts[(i+1)%n]));
  const next = reshape(b,pts);
  delete next.door;
  if(b.openings)next.openings=b.openings.map(cut=>{
    const edge=typeof cut.wall==="number"?cut.wall:walls.indexOf(cut.wall);
    // The +Z and -X rectangle walls run backwards on a traced perimeter.
    const dir=!b.sketch&&edge>=2?-1:1;
    const move=edge===i?-amount:(edge+1)%n===i?amount:0;
    return {...cut,wall:edge+Number(edge>=i),offset:Math.round(dir*cut.offset+move/2)};
  });
  if(b.gone)next.gone=b.gone.map(w=>edgeOf(w)).map(edge=>edge+Number(edge>=i));
  if (b.type === "room") next.sketch!.entrance = entrance + Number(entrance >= i);
  return settle(b, next, on => isFlat(on) ? [on] : [edgeOf(on) + Number(edgeOf(on) >= i)]);
}

// Drag one wall parallel to itself. Slide its two endpoints along their
// neighbouring edges. Reject crossing an adjacent corner before validation
// so a long drag cannot invert a thin section into a different valid room.
export function pullEdge(b: Block, i: number, dx: number, dz: number, snap: number) {
  if (!b.sketch || isStrip(b)) throw Error("Choose an edge on a closed outline.");
  const pts = knots(b), n = pts.length, j = (i+1)%n, a = pts[i], c = pts[j];
  const length = distance(a,c);
  const nx = (c[1]-a[1])/length, nz = (a[0]-c[0])/length;
  const shift = Math.round((dx*nx+dz*nz)/snap)*snap;
  if (!shift) return b;
  function slide(p: Point, q: Point) {
    const extent = (q[0]-p[0])*nx+(q[1]-p[1])*nz;
    if (Math.abs(extent)<1) throw Error("Move the gold point to separate these aligned edges first.");
    if (shift/extent >= 1) throw Error("Keep the wall short of the next corner.");
    return mm(lerp(p,q,shift/extent));
  }
  pts[i]=slide(a,pts[(i+n-1)%n]);
  pts[j]=slide(c,pts[(j+1)%n]);
  return settle(b,reshape(b,pts));
}

// Extrude the middle of a free wall in plan space. Preserve the central
// face's attachments and remap subsequent edges past the four new corners.
export function bay(b:Block,i:number,width:number,depth:number){
  if(b.type!=="room"||b.loft||!canClip(b,false))throw Error("Choose a single-storey room.");
  if(b.gone?.some(w=>edgeOf(w)===i))throw Error("Choose a wall that is still there.");
  const pts=corners(b),n=pts.length;
  if(n+4>MAX_KNOTS)throw Error("The outline needs four free corners.");
  const a=pts[i],c=pts[(i+1)%n],length=distance(a,c);
  if(width<1500 || length-width<2*(b.thickness+250) || Math.abs(depth)<b.thickness+250)
    throw Error("Leave space at both corners and pull at least half a metre.");
  const sign=Math.sign(pts.reduce((v,[x,z],k)=>v+x*pts[(k+1)%n][1]-z*pts[(k+1)%n][0],0));
  const shift=(p:Point)=>mm([p[0]+sign*depth*(c[1]-a[1])/length,p[1]-sign*depth*(c[0]-a[0])/length]);
  const u=mm(lerp(a,c,(length-width)/(2*length))),v=mm(lerp(a,c,(length+width)/(2*length)));
  pts.splice(i+1,0,u,shift(u),shift(v),v);
  const next=reshape(b,pts);
  const remap=(k:number)=>k<i?k:k===i?k+2:k+4;
  next.sketch!.entrance=remap(b.sketch?.entrance??walls.indexOf(b.door??"+Z"));
  delete next.door;
  if(b.gone)next.gone=b.gone.map(w=>remap(edgeOf(w)));
  if(b.openings)next.openings=b.openings.map(cut=>{
    const k=typeof cut.wall==="number"?cut.wall:walls.indexOf(cut.wall);
    return {...cut,wall:remap(k),offset:!b.sketch&&k>=2?-cut.offset:cut.offset};
  });
  // What is left of the wall on both sides keeps its material, and it goes on round the two new corners.
  const kept=settle(b,next,on=>isFlat(on)?[on]:edgeOf(on)===i?[i,i+2,i+4]:[remap(edgeOf(on))]);
  return goOn(goOn(kept,i,i+1),i+4,i+3);
}
