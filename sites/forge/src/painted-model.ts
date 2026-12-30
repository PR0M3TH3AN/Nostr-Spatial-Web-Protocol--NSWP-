// Session-only imported item. No world changes, draft changes or network reads.
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { makeItem } from "@nswp/core";
import { bytesToHex } from "@noble/hashes/utils.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { Parts } from "./studio-mesh.js";
import { lantern } from "./studio-model.js";
import { openFile, type Finish, type Primitive } from "./painted-model-file.js";
import { movePoint } from "./painted-model-point.js";
import { components, Sheet, vertices } from "./painted-model-paint.js";

type Mesh = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Change = { redo():void; undo():void; bytes:number };
type Selection = { mesh: Mesh; face: number; ids: Uint32Array; point: boolean };
type Source = ReturnType<typeof openFile>;
type Axis = "x" | "y" | "z";
export type Metal = "Brass" | "Iron" | "Porcelain";
const point = new T.Vector3();

function dispose(group: T.Group) {
  const textures = new Set<T.Texture>();
  group.traverse(o=>{
    if (!(o instanceof T.Mesh)) return;
    o.geometry.dispose();
    for (const material of Array.isArray(o.material)?o.material:[o.material]) {
      for (const field of Object.values(material)) if (field instanceof T.Texture) textures.add(field);
      material.dispose();
    }
  });
  const images=new Set<ImageBitmap>();
  for (const texture of textures) {
    texture.dispose();
    const image=texture.image as ImageBitmap|undefined;
    if (typeof image?.close==="function") images.add(image);
  }
  images.forEach(image=>image.close());
  group.removeFromParent();
}

// Read the actual Studio finishes, so their linear colors and PBR values match.
function studioFinish(name: Metal): Finish {
  const parts = new Parts(), model=lantern();
  model.parts = [{...model.parts[0],finish:name}];
  try {
    parts.draw(model);
    const m = parts.meshes[0].material;
    return { color:m.color.toArray(), metal:m.metalness, rough:m.roughness };
  } finally {
    parts.dispose();
  }
}

export class PaintedModel {
  readonly root = new T.Group();
  readonly meshes: Mesh[] = [];
  readonly outline = new T.Box3Helper(new T.Box3(),0xffd47b);
  private readonly original = new Map<Mesh,Primitive>();
  private readonly pieces = new Map<Mesh,Int32Array>();
  private readonly geometry = new Map<Primitive,T.BufferGeometry>();
  private readonly finishes = new Map<number,Finish>();
  private readonly paint = new Map<number,Sheet>();
  private readonly past: Change[] = [];
  private readonly future: Change[] = [];
  private selected?: Selection;
  private stroke?: { mesh: Mesh; face:number; last?:T.Vector2; sheet:Sheet; changes:Change[]; color:number; radius:number; bytes:number };
  private state = 0;
  private pruned = false;
  get dragSelection(){return this.selected;}
  get revision(){return this.state;}
  get vertexSelected(){return !!this.selected?.point;}
  get canUndo(){return this.past.length>0;}
  get canRedo(){return this.future.length>0;}
  get dirty(){return !!this.stroke || this.pruned || this.past.length>0;}
  get count(){return this.source.count;}
  get label(){
    if (!this.selected) return "Point at a piece";
    const {mesh,ids} = this.selected;
    return (mesh.name || "Mesh")+" · "+(this.vertexSelected?"Point":ids.length+" vertices")+" · "+(mesh.material.name || "Standard")+(mesh.material.map?" + image":"");
  }

  static async open(input: Uint8Array) {
    const file = openFile(input);
    const gltf = await new GLTFLoader().parseAsync(file.bytes.buffer,"");
    try {
      const model = new PaintedModel(file, gltf.scene);
      gltf.scene.traverse(node=>{
        if (!(node instanceof T.Mesh)) return;
        const ref = gltf.parser.associations.get(node);
        if (ref?.meshes===undefined || ref.primitives===undefined || !(node.material instanceof T.MeshStandardMaterial))
          throw Error("Expected a standard triangle mesh.");
        const p = file.doc.meshes[ref.meshes].primitives[ref.primitives];
        const mat = p.material===undefined ? undefined : file.doc.materials?.[p.material];
        const pbr = mat?.pbrMetallicRoughness;
        if ((pbr?.baseColorTexture && !node.material.map) ||
            (pbr?.metallicRoughnessTexture && (!node.material.roughnessMap || !node.material.metalnessMap)) ||
            (mat?.normalTexture && !node.material.normalMap) || (mat?.occlusionTexture && !node.material.aoMap) ||
            (mat?.emissiveTexture && !node.material.emissiveMap))
          throw Error("One of the embedded images could not be opened.");
        const g: T.BufferGeometry=node.geometry;
        for (const a of Object.values(g.attributes)) {
          for(let i=0;i<a.count;i++) for(let j=0;j<a.itemSize;j++)
            if(!Number.isFinite(a.getComponent(i,j))) throw Error("The mesh has invalid coordinates.");
        }
        g.computeBoundingBox();
        g.computeBoundingSphere();
        model.meshes.push(node);
        model.original.set(node,p);
      });
      if (model.meshes.length!==file.count.meshes) throw Error("Incomplete scene.");
      const box=new T.Box3().setFromObject(gltf.scene);
      const span=Math.max(...box.getSize(point).toArray());
      if (!Number.isFinite(span) || span<1e-6) throw Error("Empty or invalid model.");
      const factor=.43/span;
      model.root.scale.setScalar(factor);
      model.root.position.copy(box.getCenter(point)).multiplyScalar(-factor);
      model.root.position.y=-box.min.y*factor;
      model.select(0,0);
      return model;
    } catch (error) {
      dispose(gltf.scene);
      throw error;
    }
  }
  private constructor(private source:Source, private scene:T.Group) {
    this.root.add(scene,this.outline);
    this.outline.visible=false;
    this.root.name="forge-imported-model";
  }
  private highlight(){
    if (!this.selected) return;
    const {mesh,ids}=this.selected;
    this.root.updateWorldMatrix(true,true);
    const local=this.root.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
    const box=this.outline.box.makeEmpty();
    const pos=mesh.geometry.getAttribute("position");
    for(const i of ids) box.expandByPoint(point.fromBufferAttribute(pos,i).applyMatrix4(local));
    if (this.vertexSelected) box.expandByScalar(.005/this.root.scale.x);
    this.outline.visible=true;
  }
  select(meshIndex:number, face:number, corner?:number) {
    const mesh=this.meshes[meshIndex];
    if (!mesh || !Number.isInteger(meshIndex)) throw Error("Choose a mesh.");
    let parts=this.pieces.get(mesh);
    if (!parts) {
      parts=components(mesh.geometry);
      this.pieces.set(mesh,parts);
    }
    if (!Number.isInteger(face) || face<0 || face>=parts.length) throw Error("Choose a face.");
    const g=mesh.geometry;
    let ids=vertices(g,parts,face);
    if(corner!==undefined){
      if(![0,1,2].includes(corner)) throw Error("Choose a triangle corner.");
      const pos=g.getAttribute("position"), index=face*3+corner;
      const v=g.index?g.index.getX(index):index;
      ids=ids.filter(i=>pos.getX(i)===pos.getX(v)&&pos.getY(i)===pos.getY(v)&&pos.getZ(i)===pos.getZ(v));
    }
    this.selected={mesh,face,ids,point:corner!==undefined};
    this.highlight();
  }
  selectPiece() {
    const {mesh,face}=this.selected!;
    this.select(this.meshes.indexOf(mesh),face);
  }
  pick(ray:T.Raycaster, brush?:{color:number;radius:number},pickPoint=false){
    this.root.updateWorldMatrix(true,true);
    const hit=ray.intersectObjects(this.meshes,false)[0];
    if (hit?.faceIndex==null) return false;
    const mesh=hit.object as Mesh;
    let corner:number|undefined;
    if (pickPoint && !brush && hit.face) {
      const distance=[hit.face.a,hit.face.b,hit.face.c].map(id=>point.fromBufferAttribute(mesh.geometry.getAttribute("position"),id)
        .applyMatrix4(mesh.matrixWorld).distanceToSquared(hit.point));
      corner=distance.indexOf(Math.min(...distance));
    }
    this.select(this.meshes.indexOf(mesh),hit.faceIndex,corner);
    if (brush) {
      if (!hit.uv) throw Error("This part has no paint coordinates.");
      this.dab(hit.uv,brush.color,brush.radius);
    }
    return true;
  }

  private commit(change:Change, applied=false) {
    if(this.stroke) throw Error("Finish the stroke first.");
    if(!applied)change.redo();
    this.past.push(change);
    this.future.length=0;
    let size=this.past.reduce((n,c)=>n+c.bytes,0);
    while (this.past.length>1 && (this.past.length>32 || size>8*1024*1024)) {
      size-=this.past.shift()!.bytes;
      this.pruned=true;
    }
    this.state++;
    this.highlight();
  }
  history(redo:boolean) {
    if(this.stroke)return;
    const change=(redo?this.future:this.past).pop();
    if (!change) return;
    if (redo) change.redo(); else change.undo();
    (redo?this.past:this.future).push(change);
    this.state++;
    this.highlight();
  }

  // Millimetres in the source mesh's axes. Scale about the selected piece,
  // transforming normals by the inverse transpose. Seams move together.
  reshape(axis: Axis, mm: number, scale=1) {
    if (!["x","y","z"].includes(axis) || !Number.isFinite(mm) || Math.abs(mm)>1000 || !(scale>=.1 && scale<=10))
      throw Error("Use a smaller shape change.");
    if (mm === 0 && scale === 1) return;
    const {mesh,ids}=this.selected!, g=mesh.geometry, p=this.original.get(mesh)!;
    if (this.vertexSelected) {
      if(scale!==1) throw Error("Select a whole piece to stretch it.");
      const was=this.geometry.has(p), edit=movePoint(g,ids,axis,mm);
      this.commit({bytes:edit.bytes,redo:()=>{edit.apply(true);this.geometry.set(p,g);},
        undo:()=>{edit.apply(false);if(!was)this.geometry.delete(p);}});
      return;
    }
    const pos=g.getAttribute("position"), box=new T.Box3();
    for(const i of ids) box.expandByPoint(point.fromBufferAttribute(pos,i));
    const pivot=box.getCenter(point)[axis];
    const was=this.geometry.has(p);
    const changes=["position","normal","tangent"].flatMap(key=>{
      const a=g.getAttribute(key);
      if (!a || (key!=="position" && scale===1)) return [];
      const before=new Float32Array(ids.length*3), after=new Float32Array(ids.length*3);
      ids.forEach((i,j)=>{
        point.fromBufferAttribute(a,i).toArray(before,j*3);
        if(key==="position"){
          point[axis]=pivot+(point[axis]-pivot)*scale+mm*.001;
          if(!Number.isFinite(point[axis]) || Math.abs(point[axis])>10000) throw Error("Shape change is out of range.");
        } else {
          point[axis]*=key==="normal"?1/scale:scale;
          point.normalize();
        }
        point.toArray(after,j*3);
      });
      return [{a,before,after}];
    });
    const apply=(redo:boolean)=>{
      for(const {a,before,after} of changes) {
        const values=redo?after:before;
        ids.forEach((i,j)=>a.setXYZ(i,values[3*j],values[3*j+1],values[3*j+2]));
        a.needsUpdate=true;
      }
      g.computeBoundingBox();
      g.computeBoundingSphere();
      if (redo || was) this.geometry.set(p,g); else this.geometry.delete(p);
    };
    this.commit({redo:()=>apply(true),undo:()=>apply(false),bytes:changes.length*ids.length*24+ids.byteLength});
  }

  // A material is a slot. Update all render variants of that slot together.
  // Retain the artist's color when there is an image or a vertex tint.
  finish(name:Metal){
    const index=this.original.get(this.selected!.mesh)!.material;
    if (index===undefined) throw Error("Give this mesh a material slot before changing its finish.");
    const users=this.meshes.filter(m=>this.original.get(m)!.material===index);
    const mats=[...new Set(users.map(m=>m.material))];
    const old=this.finishes.get(index);
    const previous={color:mats[0].color.toArray(),rough:mats[0].roughness,metal:mats[0].metalness};
    const next=studioFinish(name);
    if (users.some(m=>m.material.map || m.material.vertexColors)) next.color=previous.color;
    if (old && old.rough===next.rough && old.metal===next.metal &&
        old.color.every((c,i)=>c===next.color[i])) return;
    const apply=(f:Finish,value?:Finish)=>{
      for(const m of mats){
        m.color.fromArray(f.color);
        m.roughness=f.rough;
        m.metalness=f.metal;
      }
      if(value)this.finishes.set(index,value); else this.finishes.delete(index);
    };
    this.commit({redo:()=>apply(next,next),undo:()=>apply(previous,old),bytes:128});
  }

  private sheet(uv:T.Vector2,color:number,radius:number){
    if(!Number.isInteger(radius)||radius<1||radius>12||!Number.isInteger(color)||color<0||color>0xffffff ||
       !(uv.x>=0&&uv.x<=1&&uv.y>=0&&uv.y<=1)) throw Error("Invalid brush.");
    const {mesh}=this.selected!, id=this.original.get(mesh)!.material;
    if (id===undefined) throw Error("Choose a painted part.");
    const image=this.source.paintSource(id);
    let sheet=this.paint.get(image);
    if(!sheet) { sheet=new Sheet(mesh); this.paint.set(image,sheet); }
    return sheet;
  }
  dab(uv:T.Vector2,color:number,radius:number){
    this.commit(this.sheet(uv,color,radius).dab(this.selected!.face,uv,color,radius));
  }
  beginStroke(ray:T.Raycaster,color:number,radius:number) {
    if(this.stroke)return false;
    this.root.updateWorldMatrix(true,true);
    const hit=ray.intersectObjects(this.meshes,false)[0];
    if(hit?.faceIndex==null)return false;
    if(!hit.uv)throw Error("This model has no paint coordinates.");
    const mesh=hit.object as Mesh, face=hit.faceIndex;
    this.select(this.meshes.indexOf(mesh),face);
    const sheet=this.sheet(hit.uv,color,radius);
    const first=sheet.dab(face,hit.uv,color,radius);
    first.redo();
    this.stroke={mesh,face,sheet,changes:[first],color,radius,bytes:first.bytes,last:hit.uv};
    return true;
  }
  dragStroke(ray:T.Raycaster) {
    const s=this.stroke;
    if(!s)return;
    this.root.updateWorldMatrix(true,true);
    const hit=ray.intersectObjects(this.meshes,false)[0];
    if(hit?.object!==s.mesh || !hit.uv || hit.faceIndex==null || !s.sheet.same(s.face,hit.faceIndex)){
      s.last=undefined;
      return;
    }
    const distance=s.last?s.sheet.distance(s.last,hit.uv):Infinity;
    if(distance<Math.max(.7,s.radius*.4))return;
    // Do not draw a diagonal across the sheet when the ray jumps or wraps.
    const steps=distance>Math.max(16,s.radius*8)?1:Math.ceil(distance/s.radius);
    for(let i=1;i<=steps;i++){
      if (s.changes.length>=1024 || s.bytes>=1024*1024) throw Error("Stroke limit reached. Start a new stroke.");
      const uv=i===steps?hit.uv:s.last!.clone().lerp(hit.uv,i/steps);
      const edit=s.sheet.dab(s.face,uv,s.color,s.radius);
      edit.redo();
      s.changes.push(edit);
      s.bytes+=edit.bytes;
    }
    s.last=hit.uv;
  }
  endStroke(cancel=false) {
    const s=this.stroke;
    this.stroke=undefined;
    if(!s)return;
    const undo=()=>{ for(let i=s.changes.length-1;i>=0;i--)s.changes[i].undo(); };
    if(cancel){undo();return;}
    this.commit({bytes:s.bytes,undo,redo:()=>s.changes.forEach(c=>c.redo())},true);
  }
  async bytes(){
    if(this.stroke)throw Error("Finish the stroke first.");
    const at=this.state, images=new Map<number,Uint8Array>();
    for (const [id,sheet] of this.paint) {
      const png=await sheet.png();
      if (png) images.set(id,png);
    }
    if (at!==this.state || this.stroke) throw Error("Model changed. Review it again.");
    return this.source.write(this.geometry,this.finishes,images);
  }
  async item(title:string) {
    const bytes=await this.bytes();
    const made=makeItem(bytes,{title,kind:"placed",d:"studio-"+bytesToHex(sha256(bytes)).slice(0,32)});
    if(!made.ok) throw Error(made.words);
    return made;
  }
  dispose() {
    this.paint.forEach(sheet=>sheet.dispose());
    dispose(this.scene);
    this.outline.dispose();
    this.root.removeFromParent();
  }
}
