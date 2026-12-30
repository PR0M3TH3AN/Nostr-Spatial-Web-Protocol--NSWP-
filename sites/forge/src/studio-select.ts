import * as T from "three";
import type { Cage, Mode } from "./studio-cage.js";

declare const __studioSelect: boolean;
export const selecting = typeof __studioSelect !== "undefined" && __studioSelect;
export const choices = ["all","none","invert","grow","shrink","linked","loop","ring"] as const;
export type Choice = typeof choices[number];

// Keep cage edge ordering, including the last winding of shared edges. Do
// not use the small part's 8-bit edge key for larger meshes.
export class Neighborhood {
  readonly edges: number[][] = [];
  readonly around: number[][] = [];
  readonly sides: number[][] = [];
  readonly incident: number[][];
  readonly triangle: number[] = [];
  constructor(readonly data: Cage) {
    const ids = new Map<number, number>(), n = data.points.length;
    this.incident = data.points.map(() => []);
    data.faces.forEach((face, i) => {
      for (let k = 2; k < face.length; k++) this.triangle.push(i);
      this.sides.push(face.map((a, j) => {
        const b = face[(j+1)%face.length], key = Math.min(a,b)*n + Math.max(a,b);
        let e = ids.get(key);
        if (e === undefined) {
          ids.set(key, e = this.edges.length);
          this.incident[a].push(e);
          this.incident[b].push(e);
          this.around.push([]);
        }
        this.edges[e] = [a,b];
        this.around[e].push(i);
        return e;
      }));
    });
  }
  private neighbors(mode: Mode, id: number) {
    if (mode === "Face") return this.sides[id].flatMap(e => this.around[e]);
    if (mode === "Edge") return this.edges[id].flatMap(v => this.incident[v]);
    return this.incident[id].flatMap(e => this.edges[e]);
  }
  private strip(e: number, ring: boolean) {
    if (ring) return this.around[e].flatMap(f => {
      const sides = this.sides[f];
      return sides.length === 4 ? [sides[(sides.indexOf(e)+2)%4]] : [];
    });
    // Continue across a regular vertex. Stop at forks and poles.
    return this.edges[e].flatMap(v => {
      const next = this.incident[v].filter(o => !this.around[e].some(f => this.around[o].includes(f)));
      return next.length === 1 ? next : [];
    });
  }
  choose(mode: Mode, op: Choice, input: Set<number>, available: (id: number) => boolean) {
    const n = mode === "Face" ? this.sides.length : mode === "Edge" ? this.edges.length : this.incident.length;
    const out = new Set<number>();
    if (op === "none") return out;
    if (op === "all" || op === "invert") {
      for (let i=0;i<n;i++) if (available(i) && (op==="all" || !input.has(i))) out.add(i);
    } else if (op === "shrink") {
      for (const i of input) if (this.neighbors(mode,i).every(j => input.has(j))) out.add(i);
    } else {
      if ((op === "ring" || op === "loop") && mode !== "Edge") throw Error("Pick an edge first.");
      for (const i of input) out.add(i);
      // Set iteration visits each appended neighbor once.
      for (const i of op === "grow" ? input : out) {
        const next = op === "loop" || op === "ring" ? this.strip(i,op==="ring") : this.neighbors(mode,i);
        for (const j of next) if (available(j)) out.add(j);
      }
    }
    return out;
  }
  // In see-through mode a rear edge or point can be directly under the
  // pointer even though a different polygon caught the ray. Compare angles
  // so depth alone cannot make a closer but off-center point win.
  through(mode:"Edge"|"Vertex",ray:T.Ray,matrix:T.Matrix4,available:(id:number)=>boolean) {
    const points=this.data.points.map(p=>new T.Vector3(...p).multiplyScalar(.001).applyMatrix4(matrix));
    const sample=new T.Vector3();
    let best=Infinity, depth=Infinity, nearest=-1;
    const n=mode==="Vertex"?points.length:this.edges.length;
    for(let i=0;i<n;i++) {
      if(!available(i)) continue;
      if(mode==="Vertex") sample.copy(points[i]);
      else {
        const [a,b]=this.edges[i];
        ray.distanceSqToSegment(points[a],points[b],undefined,sample);
      }
      const along=sample.sub(ray.origin).dot(ray.direction);
      if(along<=0) continue;
      const angle=sample.lengthSq()/(along*along)-1;
      if(angle<best-1e-10 || (Math.abs(angle-best)<=1e-10 && along<depth)){
        nearest=i;
        best=angle;
        depth=along;
      }
    }
    return nearest;
  }
  // Find the nearest candidate on the hit polygon, then check that exact point once.
  hit(mode: Mode, triangle: number, at: T.Vector3, matrix: T.Matrix4, visible?: (point:T.Vector3)=>boolean) {
    const f = this.triangle[triangle];
    if (f === undefined) return -1;
    if (mode === "Face") return f;
    const point = (i: number) => new T.Vector3(...this.data.points[i]).multiplyScalar(.001).applyMatrix4(matrix);
    let nearest = -1, best = Infinity, snapped:T.Vector3|undefined;
    for (const i of mode === "Vertex" ? this.data.faces[f] : this.sides[f]) {
      const p = mode === "Vertex" ? point(i) :
        new T.Line3(point(this.edges[i][0]),point(this.edges[i][1])).closestPointToPoint(at,true,new T.Vector3());
      const d = p.distanceToSquared(at);
      if (d < best) { nearest = i; best = d; snapped = p; }
    }
    return snapped && visible && !visible(snapped) ? -1 : nearest;
  }
}

// Only stand parts can obscure a pick. The active mesh has its own face mask.
export function blockedByPart(ray:T.Raycaster, parts:readonly T.Mesh[], active:T.Mesh, distance:number) {
  return parts.some(part=>{
    if (part===active || !part.visible) return false;
    return ray.intersectObject(part,false).some(hit=>{
      const mat=Array.isArray(part.material) ? part.material[hit.face?.materialIndex ?? 0] : part.material;
      return mat?.visible && !mat.transparent && hit.distance < distance-.0001;
    });
  });
}

// A fixed rectangle in front of the item. Perspective projection from the
// starting eye or controller keeps the rectangle on the same plane in XR.
export class PickBox {
  readonly normal: T.Vector3;
  readonly right: T.Vector3;
  readonly up: T.Vector3;
  readonly start: T.Vector3;
  readonly plane: T.Plane;
  private readonly origin: T.Vector3;
  private x = 0;
  private y = 0;
  constructor(ray: T.Ray, center: T.Vector3, up: T.Vector3, normal = ray.direction) {
    this.normal = normal.clone().normalize();
    this.origin = ray.origin.clone();
    this.right = this.normal.clone().cross(up);
    if (this.right.lengthSq()<.001) this.right.set(1,0,0).projectOnPlane(this.normal);
    this.right.normalize();
    this.up = this.right.clone().cross(this.normal);
    this.plane = new T.Plane().setFromNormalAndCoplanarPoint(this.normal, center);
    this.start = ray.intersectPlane(this.plane,new T.Vector3()) ?? center;
  }
  move(ray: T.Ray) {
    const p = ray.intersectPlane(this.plane,new T.Vector3());
    if (p) {
      p.sub(this.start);
      this.x = p.dot(this.right);
      this.y = p.dot(this.up);
    }
    const across = this.start.clone().addScaledVector(this.right,this.x);
    const top = this.start.clone().addScaledVector(this.up,this.y);
    return [this.start,across,across.clone().addScaledVector(this.up,this.y),top];
  }
  contains(point: T.Vector3) {
    const p = new T.Ray(this.origin,point.clone().sub(this.origin).normalize()).intersectPlane(this.plane,new T.Vector3());
    if (!p) return false;
    p.sub(this.start);
    const x = p.dot(this.right), y = p.dot(this.up);
    return x>=Math.min(0,this.x) && x<=Math.max(0,this.x) && y>=Math.min(0,this.y) && y<=Math.max(0,this.y);
  }
  visible(point: T.Vector3, mesh: T.Mesh, parts:readonly T.Mesh[], hidden: (tri: number) => boolean) {
    return visibleFrom(this.origin,point,mesh,parts,hidden);
  }
}

// The pointer can hit an exposed patch while the snapped vertex or nearest
// point on its edge is behind something. Solid clicks and boxes agree here.
export function visibleFrom(origin:T.Vector3, point:T.Vector3, mesh:T.Mesh, parts:readonly T.Mesh[], hidden:(tri:number)=>boolean) {
  const d = point.clone().sub(origin);
  const distance=d.length(), ray = new T.Raycaster(origin,d.normalize(),0,distance-.0001);
  return !ray.intersectObject(mesh,false).some(h => !hidden(h.faceIndex ?? -1)) && !blockedByPart(ray,parts,mesh,distance);
}
