import * as T from "three";
import type { PlateOptions } from "./plate-options.js";
import { PlateFracture, type Cell, type Pt } from "./plate-fracture.js";
import { facingPlate, plateGeometry, plateMaterials } from "./plate-geometry.js";
import type { PlateDebris } from "./plate-debris.js";
import type { LocalReflection } from "./local-reflection.js";

// Keep the fixture's identity, transform and original pane. The SDK's
// projectile cache holds the mesh, so holes take effect on the next ray.
export class PlateWindow {
  private readonly original: T.BufferGeometry;
  private readonly face: T.Material;
  private readonly materials: T.Material[];
  private readonly fracture: PlateFracture;
  private readonly settings: PlateOptions;
  private readonly width: number;
  private readonly height: number;
  private readonly point=new T.Vector3();
  private readonly kick=new T.Vector3();
  private readonly inverse=new T.Quaternion();
  private tests=0;
  private unhook?:()=>void;

  constructor(private readonly pane:T.Mesh, private readonly debris:PlateDebris,
      probe:LocalReflection, sky:T.Color, settings:PlateOptions, makeFace:()=>T.Material) {
    this.width=pane.scale.x;
    this.height=pane.scale.y;
    this.original=pane.geometry;
    this.face=pane.material as T.Material;
    this.settings={...settings};
    this.fracture=new PlateFracture(this.width,this.height,this.settings);
    this.materials=plateMaterials(makeFace(),probe,sky);
  }
  /** Model-space point and direction. A moving pane carries the frame and
   * its cracks, but any released glass remains in the world. */
  strike(at:T.Vector3,direction:T.Vector3) {
    const local=this.point.copy(at).sub(this.pane.position).applyQuaternion(this.inverse.copy(this.pane.quaternion).invert());
    const p={x:local.x,y:local.y};
    if (!Number.isFinite(p.x+p.y) || !this.fracture.contains(p)) return false;
    this.kick.copy(direction).normalize().multiplyScalar(2.2);
    const pieces=this.fracture.hit(p);
    this.release(pieces,at);
    this.patch();
    return true;
  }
  private toModel(p:Pt) {
    return new T.Vector3(p.x,p.y,0).applyQuaternion(this.pane.quaternion).add(this.pane.position);
  }
  /** Work around an opening for repeatable editor strikes, including on
   * a pane with no hit channel or weapon equipped. */
  test() {
    for(let i=0;i<32;i++){
      const n=this.tests++, a=n*2.4, radius=Math.min(.41,.12*Math.sqrt(n));
      const p=n===1 ? {x:Math.min(.31,this.width*.22),y:Math.min(.06,this.height*.08)}
        : {x:radius*Math.cos(a)*this.width,y:radius*Math.sin(a)*this.height};
      if(this.fracture.contains(p))return this.toModel(p);
    }
  }
  tick(dt:number) {
    const loose=this.fracture.tick(dt);
    if (!loose.length) return;
    this.kick.set(0,-.25,0);
    this.release(loose,this.pane.position);
    this.patch();
  }
  private geometry(cells:Cell[],cracks=this.fracture.cracks) {
    return plateGeometry(cells,cracks,this.width,this.height,this.settings.thickness*.001);
  }
  private patch(){
    const g=this.geometry(this.fracture.cells), s=this.pane.scale;
    g.scale(1/s.x,1/s.y,1/s.z);
    if(this.pane.geometry!==this.original)this.pane.geometry.dispose();
    this.unhook??=facingPlate(this.pane);
    this.pane.geometry=g;
    this.pane.material=this.materials;
  }
  private release(groups:Cell[][], at:T.Vector3) {
    for(const group of groups) {
      // Tiny impact chips are already covered by the instanced Shards
      // response. Reserve independent meshes for larger pieces.
      if(!group.length || area(group)<.006)continue;
      const shard=this.shard(group,this.pane,new T.Vector3(),this.settings.secondary);
      this.debris.drop(shard,at,this.kick,this.settings.secondary,this.settings.persistent);
    }
  }
  private shard(cells:Cell[],parent:T.Mesh,origin:T.Vector3,split:boolean,lines=this.fracture.cracks):T.Mesh {
    const g=this.geometry(cells,lines);
    g.computeBoundingBox();
    const mid=g.boundingBox!.getCenter(new T.Vector3());
    g.translate(-mid.x,-mid.y,-mid.z);
    const piece=new T.Mesh(g,this.materials);
    facingPlate(piece);
    piece.name="forge-plate-fragment";
    piece.userData.nswpNoHit=true;
    piece.quaternion.copy(parent.quaternion);
    piece.position.subVectors(mid,origin).applyQuaternion(piece.quaternion).add(parent.position);
    if(split && cells.length>1) {
      // A secondary break follows existing seams. Store the original
      // damage generation so later shots cannot change a fallen shard.
      const cracks=this.fracture.cracks.slice();
      const halve=(part:Cell[])=>this.shard(part,piece,mid,false,cracks);
      piece.userData.splitPlate=()=>{
        const ordered=cells.slice().sort((a,b)=>a[0]!.x-b[0]!.x);
        const cut=Math.floor(ordered.length/2);
        return [halve(ordered.slice(0,cut)),halve(ordered.slice(cut))];
      };
    }
    return piece;
  }
  restore() {
    this.unhook?.();this.unhook=undefined;
    if(this.pane.geometry!==this.original)this.pane.geometry.dispose();
    this.pane.geometry=this.original;
    this.pane.material=this.face;
    for(const m of this.materials)m.dispose();
  }
}

function area(cells:Cell[]) {
  let sum=0;
  for(const cell of cells){
    let a=cell[cell.length-1]!;
    for(const b of cell){sum+=a.x*b.y-a.y*b.x;a=b;}
  }
  return Math.abs(sum)*.5;
}
