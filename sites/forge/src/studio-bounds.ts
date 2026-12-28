import { cage, type Cage, type Point } from "./studio-cage.js";
import { finishOf, type Model, type Part } from "./studio-model.js";
import { frame, hiddenAtRest } from "./studio-frame.js";
import { meshOf } from "./studio-mesh-data.js";

const box = [-.5, .5].flatMap(x => [-.5, .5].flatMap(y => [-.5, .5].map((z): Point => [x, y, z])));
/** Points no part of the shape lies outside of, in the part's own box from -0.5 to 0.5. A turned shape takes its whole box. */
export function corners(p: Part, checked?: ReadonlyMap<Part, Cage>): Point[] {
  if (p.mesh) {
    const [w, h, d] = p.mesh.size;
    return meshOf(p.mesh, finishOf(p)).shown.points.flatMap((v): Point[] => v ? [[v[0] / w, v[1] / h, v[2] / d]] : []);
  }
  if (p.edits) return (checked?.get(p) ?? cage(p.shape, p.edits)).points.map((v): Point => [v[0] / 1000, v[1] / 1000, v[2] / 1000]);
  return p.shape === "Plane" ? box.map((v): Point => [v[0], v[1], 0]) : box;
}

// A single oriented box per loose copy. Use the authored dimensions at every
// LOD and in workers. A thin plane still needs a stable contact thickness.
export function bodyBounds(model: Model, scale: number, checked?: ReadonlyMap<Part, Cage>) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of model.parts) {
    if (hiddenAtRest(model, p)) continue;
    if (p.mesh || p.tilt || p.nudge) {
      const at = frame(p);
      for (const corner of corners(p, checked)) at(corner).forEach((n, i) => { min[i] = Math.min(min[i], n); max[i] = Math.max(max[i], n); });
      continue;
    }
    const angle = p.yaw * Math.PI / 180;
    if(p.edits){
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for(const [x,y,z] of (checked?.get(p) ?? cage(p.shape,p.edits)).points){
        const point=[p.x+(p.width*x*cos+p.depth*z*sin)/1000,p.y+p.height*y/1000,p.z+(-p.width*x*sin+p.depth*z*cos)/1000];
        point.forEach((n,i)=>{min[i]=Math.min(min[i],n);max[i]=Math.max(max[i],n)});
      }
      continue;
    }
    const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
    const w = p.width, d = p.shape === "Plane" ? 0 : p.depth;
    const round = p.shape !== "Box" && p.shape !== "Plane" && p.shape !== "Ring";
    const span = (x: number, z: number) => round ? Math.hypot(x, z) : x + z;
    const extents = [span(w*c, d*s), p.height, span(w*s, d*c)];
    [p.x,p.y,p.z].forEach((value,i) => {
      min[i] = Math.min(min[i], value - extents[i]/2);
      max[i] = Math.max(max[i], value + extents[i]/2);
    });
  }
  const [x,y,z] = max.map((v,i) => (v + min[i]) * scale / 200);
  const [w,h,d] = max.map((v,i) => Math.max(100, Math.ceil((v-min[i])*scale/100 - 1e-6)));
  if (Math.max(w,h,d) > 4000) throw Error("Keep the Studio model within four metres per side.");
  return {x,y,z,w,h,d};
}
