// Intersect the water with the view pyramid, then with each successive
// opening. Work in the first room's coordinates, independently for each eye.
import * as T from "three";
import type { Cell, Hole, Rooms } from "./room-view.js";
import type { Bank } from "./mirror-capture.js";

type Polygon = T.Vector3[];
type Axis = "x" | "y" | "z";
const axes = ["x", "y", "z"] as const;
const empty: Polygon = [];

// Keep n.p + c >= 0. Allow for every height the surface could have at p.
// An all-in or all-out cut needs no new vertices.
function cut(poly: Polygon, n: T.Vector3, c: number, rise: number) {
  c += Math.abs(n.y)*rise + 1e-7;
  let inside = 0;
  for (const p of poly) if (n.dot(p)+c >= 0) inside++;
  if (!inside) return empty;
  if (inside === poly.length) return poly;
  const out: Polygon = [];
  let prev = poly[poly.length-1]!, a = n.dot(prev)+c;
  for (const p of poly) {
    const b = n.dot(p)+c;
    if ((a<0) !== (b<0)) out.push(prev.clone().lerp(p, a/(a-b)));
    if (b>=0) out.push(p);
    prev=p; a=b;
  }
  return out;
}

// Five half spaces. For a solid leaf, keep the union of the OUTSIDE
// pieces instead. Only subtract points occluded over the entire wave.
function through(poly: Polygon, eye: T.Vector3, h: Hole, rise: number, outside?: Polygon[]) {
  const a=h.axis, at=h.min[a], s=h.far?1:-1, depth=s*(at-eye[a]);
  if (depth < 0) return empty;
  const n=new T.Vector3(), pad=outside ? 0 : .022;
  const trim=(c: number) => {
    if (outside) {
      const rest=cut(poly,n.negate(),-c,rise);
      if (rest.length) outside.push(rest);
      n.negate();
    }
    poly=cut(poly,n,c,rise);
  };
  n[a]=s;
  trim(-s*at+pad);
  for (const u of axes) if (u!==a) for (const side of [-1,1]) {
    if (!poly.length) return empty;
    n.set(0,0,0);
    n[a]=s*(side*((side>0?h.max:h.min)[u]-eye[u])+pad);
    n[u]=-side*depth;
    trim(-n.dot(eye));
  }
  return poly;
}

// Only a real opaque rectangular leaf can close an opening. Inscribe a
// rectangle in the live box, ignoring tilted, beveled or missing edges.
function leaves(rooms: Rooms, model: T.Object3D, into: T.Matrix4) {
  const boxes: T.Box3[] = [];
  const add=(local: T.Box3, transform: T.Matrix4, inset: number) => {
    const e=transform.elements;
    for (const i of [0,4,8]) {
      if ([i,i+1,i+2].filter(j=>Math.abs(e[j]!)>1e-8).length!==1) return;
    }
    const box=local.clone().applyMatrix4(transform).expandByScalar(-inset);
    if (!box.isEmpty()) boxes.push(box);
  };
  for (const p of rooms.leaves) add(p.box,new T.Matrix4().multiplyMatrices(into,rooms.walls.plans[p.index]!.matrix),p.radius/1000+.001);
  const effects=model.children.find(o=>o.name==="forge-effects");
  if (effects?.visible) for (const m of effects.children) {
    if (m.name!=="forge-gate" || !(m instanceof T.Mesh) || !(m.geometry instanceof T.BoxGeometry) ||
        !m.visible || !m.layers.isEnabled(0) || !m.material.visible || m.material.transparent ||
        m.material.wireframe || !m.material.depthWrite || m.material.alphaTest) continue;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    add(m.geometry.boundingBox!,into.clone().multiply(effects.matrix).multiply(m.matrix),.001);
  }
  return boxes;
}

function subtract(poly: Polygon[], eye: T.Vector3, box: T.Box3, rise: number, near: number) {
  const axis=box.max.x-box.min.x < box.max.z-box.min.z ? "x":"z";
  const at=(box.min[axis]+box.max[axis])/2;
  if (Math.abs(at-eye[axis])<near) return poly;
  const min=box.min.clone(), max=box.max.clone(), rest: Polygon[]=[];
  min[axis]=max[axis]=at;
  const face={axis,far:at>eye[axis],min,max} as Hole;
  for (const piece of poly) {
    if (!through(piece,eye,face,rise).length) rest.push(piece);
    else through(piece,eye,face,rise,rest);
  }
  return rest;
}

function inRoom(poly: Polygon, cell: Cell, eye: T.Vector3, rise: number, entry?: Hole) {
  const { box, deck }=cell, y=poly[0]!.y;
  if (y+rise<box.min.y || y-rise>box.max.y) return [];
  const n=new T.Vector3();
  for (const a of ["x","z"] as const) {
    n.set(0,0,0); n[a]=1;
    poly=cut(poly,n,-box.min[a] + .01,rise);
    poly=cut(poly,n.negate(),box.max[a] + .01,rise);
    if (!poly.length) return [];
  }
  if (deck && y+rise<deck.at && eye.y>deck.at && (!entry || entry.min.y>=deck.at))
    return deck.gaps.map(g=>through(poly,eye,g,rise)).filter(p=>p.length);
  return [poly];
}

export type WaterWindows = { pieces: Polygon[][]; rise: number };
export function waterWindows(rooms: Rooms, cell: Cell, model: T.Object3D, eyes: T.Camera[], bank: Bank | T.Box3, rise: number): WaterWindows | undefined {
  const plan=rooms.walls.plans[cell.block]!, from=new T.Matrix4().multiplyMatrices(model.matrixWorld,plan.matrix);
  const into=from.clone().invert(), scale=into.getMaxScaleOnAxis();
  const area=bank instanceof T.Box3?undefined:bank.surface!;
  const center=bank instanceof T.Box3?bank.getCenter(new T.Vector3()):new T.Vector3(area!.x,bank.y-.09,area!.z);
  if(bank instanceof T.Box3)rise+=(bank.max.y-bank.min.y)/2;
  if (!Number.isFinite(rise) || Math.abs(plan.matrix.elements[5]!-1)>1e-7 || !from.determinant()) return;
  center.applyMatrix4(plan.inverse);
  // The 4 m samples in stillBank select a sheet, they don't bound it.
  // Circumscribe the actual planeShare disc including its 30 cm fade.
  // Main-view water can extend well past the local mirror footprint.
  const sheet=bank instanceof T.Box3 ? [bank.min.x,bank.max.x].flatMap((x,i)=>
    (i?[bank.max.z,bank.min.z]:[bank.min.z,bank.max.z]).map(z=>
      new T.Vector3(x,(bank.min.y+bank.max.y)/2,z).applyMatrix4(plan.inverse))) :
    outline.map(v=>v.clone().multiplyScalar(area!.radius+.301).add(center));
  const pieces: Polygon[][]=[];
  let doors: T.Box3[] | undefined;
  for (const camera of eyes) {
    if (!(camera instanceof T.PerspectiveCamera)) return;
    const eye=new T.Vector3().setFromMatrixPosition(camera.matrixWorld).applyMatrix4(into);
    const near=Math.max(.1,4*camera.near*scale);
    if (!cell.box.clone().expandByScalar(-near).containsPoint(eye) || eye.y<=center.y+rise+near) return;
    // Widen the actual asymmetric projection ahead of a head turn.
    const vp=new T.Matrix4().makeScale(.85,.85,1).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(from);
    const view=new T.Frustum().setFromProjectionMatrix(vp,camera.coordinateSystem,camera.reversedDepth);
    let poly=sheet;
    for (const plane of view.planes) poly=cut(poly,plane.normal,plane.constant,rise);
    let seen: Polygon[]=[];
    let work=0;
    const walk=(here: Cell, piece: Polygon, depth: number, entry?: Hole) => {
      seen.push(...inRoom(piece,here,eye,rise,entry));
      for (const h of here.holes) {
        const next=through(piece,eye,h,rise);
        if (!next.length) continue;
        // An unresolved room, an exit outdoors or a long chain leaves the
        // whole remaining slice possible. Never discard on a work limit.
        const room=depth<8 && ++work<=32 ? rooms.behind(cell.block,h) : null;
        if (room) walk(room,next,depth+1,h);
        else seen.push(next);
      }
    };
    if (poly.length) walk(cell,poly,0);
    if (seen.length) {
      doors ??= leaves(rooms,model,plan.inverse);
      for (const box of doors) {
        if (!seen.length || seen.length>32) break;
        seen=subtract(seen,eye,box,rise,near);
      }
    }
    pieces.push(seen.map(p=>p.map(v=>v.clone().applyMatrix4(plan.matrix))));
  }
  return {pieces,rise};
}
const outline=Array.from({length:16},(_,i)=>{
  const a=i*Math.PI/8;
  return new T.Vector3(Math.cos(a),0,Math.sin(a)).divideScalar(Math.cos(Math.PI/16));
});

// Bound where the shader can READ, in the original mirror projection.
// With flat water p + travel*flatRay lies on the ray from the mirrored
// eye through p. Moving the surface by h changes that construction by
// at most 2h. The slope limit in mirror-light.ts bounds |bent-flatRay|
// by 2/sqrt(56). Scale back along the ray by d/(d+travel) so the error
// fits a ball of radius .27*d + 2h about p, independent of travel.
export function reflectedWindow(pieces: Polygon[], rise: number, vp: T.Matrix4, camera: T.Camera, w: number, h: number) {
  const result=new T.Box2();
  if (!pieces.length) return result;
  const e=vp.elements, eye=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
  const points=pieces.flat().map(p=>{
    const q=new T.Vector4(p.x,p.y,p.z,1).applyMatrix4(vp);
    // p itself may be above or below the nominal sheet.
    return {q,r:.27*p.distanceTo(eye)+3.3*rise};
  });
  const edge=(axis:"x"|"y", row:number, sign:number, size:number) => {
    let lo=-1, hi=1;
    for (let i=0;i<7;i++) {
      const mid=(lo+hi)*.5;
      const length=Math.hypot(sign*e[row]!-mid*e[3]!,sign*e[row+4]!-mid*e[7]!,sign*e[row+8]!-mid*e[11]!);
      if (points.some(({q,r})=>sign*q[axis]-mid*q.w+r*length>=0)) lo=mid;
      else hi=mid;
    }
    // Clamped rim, taps up to 8 pixels away, mip 3 bilinear footprint
    // and the stereo seam margin. Always keep the edge for offscreen rays.
    return sign*Math.min(1,hi+72/size);
  };
  result.min.set(edge("x",0,-1,w),edge("y",1,-1,h));
  result.max.set(edge("x",0,1,w),edge("y",1,1,h));
  return result;
}
