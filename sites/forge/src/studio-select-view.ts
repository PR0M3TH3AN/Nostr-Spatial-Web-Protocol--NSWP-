import * as T from "three";
import type { Cage } from "./studio-cage.js";
import { editedGeometry } from "./studio-mesh.js";

const overlay = { depthTest:false, depthWrite:false, transparent:true, toneMapped:false };
const marks = (color:number, size:number, order:number) => {
  const points = new T.Points(new T.BufferGeometry(),new T.PointsMaterial({...overlay,color,size,sizeAttenuation:false}));
  points.frustumCulled = false;
  points.renderOrder = order;
  return points;
};

// Helpers belong to the stand alone. A dark rim and bright core remain
// legible on both very light and very dark materials without color cues.
export class SelectionView {
  private border = marks(0x100d09,12,6);
  private centers = marks(0xffef96,7,7);
  private locks = marks(0xffaa68,7,5);
  private vertices = marks(0xf8ffff,4,4);
  private frame = new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({...overlay,color:0xfff18e}));
  private ghost = new T.MeshBasicMaterial({...overlay, color:0xb3d8ed, opacity:.16, side:T.DoubleSide});
  private mask = new T.Mesh<T.BufferGeometry,T.Material|T.Material[]>(new T.BufferGeometry(),[]);
  private covered?: T.Mesh;
  private label?: T.Sprite;
  private context?: CanvasRenderingContext2D;
  constructor(private root:T.Group) {
    this.frame.frustumCulled = false;
    this.frame.visible = this.mask.visible = false;
    this.frame.renderOrder = 9;
    this.mask.matrixAutoUpdate = false;
    root.add(this.border,this.centers,this.locks,this.vertices,this.frame,this.mask);
  }
  // The drawn mask omits hidden faces, so raycast the original triangles
  // with the mask's two-sided material to preserve their cage indices.
  throughHits(ray:T.Raycaster, mesh:T.Mesh) {
    const proxy=new T.Mesh(mesh.geometry,this.ghost);
    proxy.matrixWorld.copy(mesh.matrixWorld);
    proxy.layers.mask=mesh.layers.mask;
    return ray.intersectObject(proxy,false);
  }
  private set(node:T.Points|T.LineLoop, list:T.Vector3[]) {
    node.visible = !!list.length;
    if (!node.visible) return;
    if (node.geometry.attributes.position?.count !== list.length) {
      node.geometry.dispose();
      node.geometry = new T.BufferGeometry().setFromPoints(list);
    } else node.geometry.setFromPoints(list);
  }
  mark(selected:T.Vector3[], vertices:T.Vector3[], locks:T.Vector3[], through:boolean) {
    this.set(this.border,selected);
    this.set(this.centers,selected);
    this.set(this.locks,locks);
    this.vertices.material.depthTest = !through;
    this.set(this.vertices,vertices);
  }
  rectangle(corners:T.Vector3[]) {
    this.set(this.frame,corners.map(p=>this.root.worldToLocal(p.clone())));
  }
  measure(mm:number, at:T.Vector3) {
    if (!this.label) {
      if (typeof document==="undefined") return;
      const canvas = document.createElement("canvas");
      canvas.width=256; canvas.height=80;
      const context = canvas.getContext("2d");
      if (!context) return;
      this.context = context;
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      this.label = new T.Sprite(new T.SpriteMaterial({...overlay,map}));
      this.label.renderOrder=12;
      this.root.add(this.label);
    }
    const ctx=this.context!;
    ctx.fillStyle="#12191e";ctx.fillRect(0,0,256,80);
    ctx.font="bold 46px sans-serif";ctx.textAlign="center";ctx.fillStyle="#fff6b0";
    ctx.fillText(mm+" mm",128,56);
    this.label.material.map!.needsUpdate=true;
    this.label.visible=true;
    this.label.position.copy(this.root.worldToLocal(at.clone()));
    const s=.1/this.root.getWorldScale(new T.Vector3()).x;
    this.label.scale.set(s,s*80/256,1);
    this.label.position.y+=s*.45;
  }
  clear() {
    if (this.covered) this.covered.visible=true;
    this.covered=undefined;
    this.mask.visible=this.frame.visible=false;
    this.mask.material=[];
    if (this.label) this.label.visible=false;
  }
  cover(mesh:T.Mesh,c:Cage,hide:Set<number>,through:boolean) {
    if (!hide.size && !through) return;
    const faces=c.faces.filter((_,i)=>!hide.has(i));
    if (this.covered===mesh) {
      // Only the points move during a preview. Keep the index and buffers.
      const position=this.mask.geometry.attributes.position;
      let j=0;
      for(const face of faces) for(const i of face) {
        const [x,y,z]=c.points[i];
        position.setXYZ(j++,x/1000,y/1000,z/1000);
      }
      position.needsUpdate=true;
      if (!through) this.mask.geometry.computeVertexNormals();
    } else {
      this.mask.geometry.dispose();
      this.mask.geometry=editedGeometry({points:c.points,faces});
    }
    this.mask.frustumCulled=false;
    this.mask.material=through ? this.ghost : mesh.material;
    this.mask.matrix.copy(mesh.matrix);
    this.mask.matrixWorldNeedsUpdate=true;
    this.mask.visible=true;
    this.covered=mesh;
    mesh.visible=false;
  }
  dispose() {
    this.clear();
    for(const n of [this.border,this.centers,this.locks,this.vertices,this.frame]) {
      n.geometry.dispose();
      n.material.dispose();
    }
    this.mask.geometry.dispose();
    this.ghost.dispose();
    this.label?.material.map?.dispose();
    this.label?.material.dispose();
  }
}
