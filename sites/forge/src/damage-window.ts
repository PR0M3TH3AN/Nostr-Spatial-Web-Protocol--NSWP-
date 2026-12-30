import { Box3, Frustum, Matrix4, Vector3, type Mesh } from "three";
import { triangleBands, firstIndex, endIndex } from "./triangle-bands.js";
import type { Place } from "./damage.js";

/** Keep a contiguous part of the existing index list. Nothing is moved or
 * uploaded when a turn of the head puts either end outside the view. */
export class DamageWindow {
  private readonly bounds: Box3[];
  private readonly clip = new Matrix4();
  private readonly view = new Frustum();
  private readonly active: number[] = [];
  private readonly starts: number[] = [];
  constructor(mesh: Mesh, places: readonly Place[], kind: "index"|"lid"|"stain"|"far", indices: Uint32Array, refine=false) {
    const {position, dmgWall, dmgLift} = mesh.geometry.attributes, point = new Vector3(), normal = new Vector3();
    const bands = refine ? places.map(place => {
      const [start,count]=place[kind];
      return count>192 ? triangleBands(position!.array,indices,start,count,dmgWall?.array,dmgLift?.array) : undefined;
    }) : undefined;
    this.bounds = places.map(place => {
      const [start,count] = place[kind], box = new Box3();
      for (let i=start; i<start+count; i++) {
        const j = indices[i]!;
        box.expandByPoint(point.fromBufferAttribute(position!,j));
        // The shader moves a point anywhere between flat and full depth.
        if (dmgLift && dmgWall) box.expandByPoint(point.addScaledVector(normal.fromBufferAttribute(dmgWall,j),dmgLift.getX(j)));
      }
      return box.expandByScalar(.002);
    });
    let saved = 0;
    mesh.onBeforeRender = (_r,_s,camera) => {
      saved = mesh.geometry.drawRange.count;
      if (!saved || "isArrayCamera" in camera) return;
      this.clip.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).premultiply(camera.projectionMatrix);
      this.view.setFromProjectionMatrix(this.clip,camera.coordinateSystem,camera.reversedDepth);
      let i=0, j=this.active.length-1;
      while (i<=j && this.outside(this.active[i]!)) i++;
      while (i<j && this.outside(this.active[j]!)) j--;
      let start=this.starts[i]??saved, end=this.starts[j+1]??saved;
      if (bands && i<=j) {
        // Bounds use each place's original order. Draw offsets follow the
        // active list, which can change whenever a place fades or returns.
        const first=bands[this.active[i]!], last=bands[this.active[j]!];
        if (first) start+=firstIndex(this.view.planes,first,(this.starts[i+1]??saved)-start);
        if (last && start<end) end=this.starts[j]!+endIndex(this.view.planes,last,end-this.starts[j]!);
      }
      mesh.geometry.setDrawRange(start,Math.max(0,end-start));
    };
    mesh.onAfterRender = () => mesh.geometry.setDrawRange(0,saved);
  }
  /** The depth bias changes only clip Z. Use the four side planes alone. */
  private outside(id: number) {
    const {min,max}=this.bounds[id]!;
    for(let i=0;i<4;i++){
      const {normal:n,constant:d}=this.view.planes[i]!;
      if(n.x*(n.x>0?max.x:min.x)+n.y*(n.y>0?max.y:min.y)+n.z*(n.z>0?max.z:min.z)+d<0)return true;
    }
    return false;
  }
  reset() { this.active.length = this.starts.length = 0; }
  add(id: number, start: number) { this.active.push(id); this.starts.push(start); }
}
