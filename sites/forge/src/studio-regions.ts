import * as T from "three";
import { validateCage, type Cage, type Point, type Op } from "./studio-cage.js";
import { Neighborhood } from "./studio-select.js";

export type FaceTool = "Extrude" | "Inset";
export type Region = { source: Cage; ids: number[]; kind: FaceTool; each: boolean; size: Point; amount: number };
const vector = (p: Point) => new T.Vector3(...p);

// Intersect the offset planes at a shared corner. Repeated parallel sides
// contribute just once. A flat run therefore has no seam or inner wall.
function offset(directions: T.Vector3[], amount: number) {
  const step = new T.Vector3();
  for (let i=0;i<12;i++) for (const n of directions) step.addScaledVector(n,amount-step.dot(n));
  if (step.length()>amount*4 || directions.some(n=>step.dot(n)<amount*.75))
    throw Error("Those faces turn back on each other. Try Separate.");
  return step;
}

// Face numbers stay on the caps. Walls are appended in boundary order.
// Work in actual millimeters and round once at the existing cage boundary.
export function reshapeRegion(r: Region): Cage {
  const { source, ids, each, kind, size, amount } = r;
  if (!Number.isInteger(amount) || amount<1 || amount>100) throw Error("Use 1 to 100 mm.");
  const graph = new Neighborhood(source), dimensions = vector(size);
  const mm = source.points.map(p=>vector(p).multiply(dimensions).multiplyScalar(.001));
  const points = source.points.slice(), faces = source.faces.slice();
  const normalAt = (id:number) => {
    const f=source.faces[id];
    if(f.length===3) return mm[f[1]].clone().sub(mm[f[0]]).cross(mm[f[2]].clone().sub(mm[f[0]])).normalize();
    return mm[f[2]].clone().sub(mm[f[0]]).cross(mm[f[3]].clone().sub(mm[f[1]])).normalize();
  };
  const taken = new Set(points.map(p=>p.join()));
  for (const selection of each ? ids.map(i=>[i]) : [ids]) {
    const chosen = new Set(selection);
    const directions = new Map<number,T.Vector3[]>(), rim: [number,number][] = [];
    const add = (i:number,n:T.Vector3) => {
      const list = directions.get(i) ?? [];
      if (!list.some(d=>d.dot(n)>.999999)) list.push(n);
      directions.set(i,list);
    };
    for (const id of selection) {
      const f = source.faces[id];
      const normal = normalAt(id);
      f.forEach((a,j)=>{
        const b = f[(j+1)%f.length], edge = graph.sides[id][j];
        if (kind==="Extrude") add(a,normal);
        if (graph.around[edge].some(i=>i!==id && chosen.has(i))) return;
        rim.push([a,b]);
        if (kind==="Inset") {
          const inward = normal.clone().cross(mm[b].clone().sub(mm[a])).normalize();
          add(a,inward);
          add(b,inward);
        }
      });
    }
    if (!directions.size) throw Error("Leave a border around the faces to inset.");
    const cap = new Map<number,number>();
    const center = each ? source.faces[selection[0]].reduce((s,i)=>s.add(mm[i]),new T.Vector3()).divideScalar(source.faces[selection[0]].length) : undefined;
    for (const [i,n] of directions) {
      const p = mm[i].clone().add(offset(n,amount)).divide(dimensions).multiplyScalar(1000).round();
      // Independent, coplanar caps otherwise produce duplicate vertices,
      // forbidden by the existing reader. Open a one-unit split on the seam.
      if (center && kind==="Extrude" && ids.some(f=>f!==selection[0] && source.faces[f].includes(i) && normalAt(f).dot(n[0])>.999999)) {
        const split=center.clone().sub(mm[i]).divide(dimensions);
        p.add(new T.Vector3(...split.toArray().map(x=>Math.abs(x)<1e-6?0:Math.sign(x))));
      }
      const q = p.toArray() as Point;
      if (taken.has(q.join())) throw Error("Two corners would meet. Try a different distance.");
      taken.add(q.join());
      cap.set(i,points.push(q)-1);
    }
    for (const id of selection) {
      const f = source.faces[id], next = f.map(i=>cap.get(i) ?? i);
      faces[id] = next;
      if (kind==="Inset") for (let j=0;j<f.length;j++) {
        const a = (j+1)%f.length;
        if (vector(points[next[a]]).sub(vector(points[next[j]])).dot(vector(points[f[a]]).sub(vector(points[f[j]])))<=0)
          throw Error("Use a smaller inset.");
      }
    }
    for (const [a,b] of rim) faces.push([a,b,cap.get(b)!,cap.get(a)!]);
  }
  const used = new Set(faces.flat()), remap = new Map<number,number>();
  const kept = points.filter((_,i)=>{ if (!used.has(i)) return false; remap.set(i,remap.size); return true; });
  const result = {points: kept, faces: faces.map(f=>f.map(i=>remap.get(i)!))};
  validateCage(result);
  return result;
}

// The original Mesh step starts from quads. On a mixed surface split
// one side of each triangle and weld that midpoint back to its endpoint
// with the existing Merge step. Work backwards so point IDs stay stable.
// The ordinary draft reader still checks every intermediate step.
export function packed(c: Cage): Op[] {
  const points=c.points.slice(), taken=new Set(points.map(p=>p.join()));
  const welds:Op[]=[];
  const faces=c.faces.map(f=>{
    if(f.length===4) return f;
    const [a,b,d]=f;
    for (const fraction of [.5,1/3,2/3,.25,.75]) {
      const mid=vector(points[b]).lerp(vector(points[d]),fraction).round().toArray() as Point;
      if(taken.has(mid.join())) continue;
      taken.add(mid.join());
      const i=points.push(mid)-1;
      welds.push(["Merge",1,i,d]);
      return [a,b,i,d];
    }
    throw Error("A triangle is too small to split. Try a different distance.");
  });
  validateCage({points,faces});
  return [["Mesh",points.length,...points.flat(),...faces.flat()], ...welds.reverse()];
}
