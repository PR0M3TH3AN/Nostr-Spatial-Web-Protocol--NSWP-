import type { Block } from "./studio.js";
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
  if (b.type === "room") next.sketch!.entrance = entrance + Number(entrance >= i);
  return next;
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
  return reshape(b,pts);
}
