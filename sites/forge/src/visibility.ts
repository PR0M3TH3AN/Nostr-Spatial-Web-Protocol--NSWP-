import {quality} from "./quality-trials.js";
import { publishSlots } from "./instance-updates.js";
import { renderDefaults } from "./render-defaults.js";
import { viewCentre } from "./editor-eye.js";
import * as T from "three";
import { onScreen } from "./level-blend.js";

/** What a plant has besides its place and colour. */
export const perPlant = ["forgeFade", "forgeLevel"] as const;

// A tree's sphere can include metres of empty space underneath its crown.
// Group whole triangles by the first corner, then enclose ALL three corners.
// Only generated solid/middle shapes opt in. A billboard turns in its shader.
const treePlanes=new T.Frustum(), side=new T.Vector4();
function treeBoxes(g:T.BufferGeometry) {
  const p=g.getAttribute("position"), index=g.index!;
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox!, x=6/(max.x-min.x||1), y=6/(max.y-min.y||1), z=6/(max.z-min.z||1);
  const bins=new Map<number,T.Box3>(), corner=new T.Vector3();
  for(let i=0;i<index.count;i+=3){
    corner.fromBufferAttribute(p,index.getX(i));
    const cell=Math.floor((corner.x-min.x)*x)+8*Math.floor((corner.y-min.y)*y)+64*Math.floor((corner.z-min.z)*z);
    let box=bins.get(cell);
    if(!box)bins.set(cell,box=new T.Box3());
    box.expandByPoint(corner);
    box.expandByPoint(corner.fromBufferAttribute(p,index.getX(i+1)));
    box.expandByPoint(corner.fromBufferAttribute(p,index.getX(i+2)));
  }
  return [...bins.values()];
}
function treeInEye(boxes:T.Box3[], transpose:T.Matrix4, bend:number, eye:T.Frustum) {
  // Pull each world clipping plane into the plant's local frame once.
  // Horizontal wind and flutter move a vertex by at most bend at this strength.
  for(let i=0;i<6;i++){
    const {normal:n,constant:d}=eye.planes[i];
    side.set(n.x,n.y,n.z,d).applyMatrix4(transpose);
    const {x,y,z,w}=side;
    treePlanes.planes[i].setComponents(x,y,z,w+.005+(Math.abs(x)+Math.abs(z))*bend);
  }
  for(const box of boxes)if(treePlanes.intersectsBox(box))return true;
  return false;
}

// Tiles and instance batches usually store the entire pose in their vertices
// or slots. Three still composes a local matrix and multiplies it by the
// parent on every scene walk, even for invisible meshes. Only a plain
// identity leaf can inherit the current parent matrix directly.
function inheritTransform(m:T.Object3D){
  const p=m.position, q=m.quaternion, s=m.scale;
  if(!m.parent || m.children.length || !m.matrixAutoUpdate || !m.matrixWorldAutoUpdate ||
     m.pivot!==null || m.updateMatrix!==T.Object3D.prototype.updateMatrix ||
     p.x!==0 || p.y!==0 || p.z!==0 || q.x!==0 || q.y!==0 || q.z!==0 || q.w!==1 ||
     s.x!==1 || s.y!==1 || s.z!==1)return false;
  m.matrix.identity(); // A previous frame or a tool may have changed it.
  m.matrixWorld.copy(m.parent.matrixWorld);
  m.matrixWorldNeedsUpdate=false;
  return true;
}

// Test both eyes once. The light's shadow pass and all gameplay still have
// the complete batch. Only the colour draw uses the visible prefix.
export class ViewInstances extends T.InstancedMesh {
  override updateMatrixWorld(force?:boolean){
    if(!inheritTransform(this))super.updateMatrixWorld(force);
  }
  instanceRanges=quality.uploads>0 || renderDefaults.instanceRanges;
  private lastChanged=0;
  private selected = -1;
  staticStudio=false;
  get submittedCount(){ return this.selected<0 ? this.count : this.selected; }
  private original = -1;
  /** Used again at every look, so that walking leaves nothing behind to clear away. */
  private readonly own: T.InstancedBufferAttribute[] = [];
  private readonly local = new T.Matrix4();
  private readonly sphere = new T.Sphere();
  private readonly wind: number;
  private branches?: {boxes:T.Box3[]; wind:T.Vector4};
  boundTree(wind:T.Vector4) {
    if((this.geometry.index?.count??0)>=3*1000)
      this.branches={boxes:treeBoxes(this.geometry),wind};
  }
  // Local xyz + wind-expanded radius. Allocate for occupied slots, not
  // every possible plant of every form. Swaps follow the GPU slot order.
  private bounds = new Float64Array(0);
  private boundCount = -1;
  private boundVersion = -1;
  private readonly source = new T.Sphere();
  // Distant trees share one GPU batch per design. Clip whole groves
  // before testing individual wind-expanded crowns, without a draw per cell.
  private readonly cells: T.Sphere[] = [];
  private readonly cellIds = new Map<number,number>();
  private slots = new Uint32Array(0);
  private visibleCells = new Uint8Array(0);
  private cellCount = 0;
  constructor(g: T.BufferGeometry, material: T.Material | T.Material[], capacity: number,
              private readonly canopy=false, private readonly skyline=false) {
    super(g, material, capacity);
    if(skyline)this.skylineEye=new T.Vector3();
    const flex = g.getAttribute("forgeFlex");
    let margin = 0;
    // Bound the wind shader at full strength, including transverse flutter.
    if (flex) for (let i = 0; i < flex.count; i++)
      margin = Math.max(margin, 1.02 * flex.getX(i) + .029);
    this.wind = margin;
  }

  override setMatrixAt(i: number, matrix: T.Matrix4) {
    this.boundingSphere = null;
    return super.setMatrixAt(i, matrix);
  }

  override computeBoundingSphere() {
    const g = this.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    this.source.copy(g.boundingSphere!);
    const batch = (this.boundingSphere ??= new T.Sphere()).makeEmpty();
    if (this.bounds.length < this.count * 4)
      this.bounds = new Float64Array(4 * 2 ** Math.ceil(Math.log2(this.count)));
    const cluster=this.canopy && this.count>=128;
    this.cellIds.clear();
    this.cellCount=0;
    if(cluster && this.slots.length<this.count) {
      this.slots=new Uint32Array(this.bounds.length/4);
      this.visibleCells=new Uint8Array(this.slots.length);
    }
    for (let i = 0; i < this.count; i++) {
      this.getMatrixAt(i, this.local);
      this.sphere.copy(this.source);
      this.sphere.radius += this.wind;
      this.sphere.applyMatrix4(this.local);
      this.sphere.center.toArray(this.bounds, 4 * i);
      this.bounds[4 * i + 3] = this.sphere.radius;
      batch.union(this.sphere);
      if(cluster) {
        const {x,z}=this.sphere.center;
        const key=Math.floor(x/16)+Math.floor(z/16)*1024;
        let id=this.cellIds.get(key);
        if(id===undefined) {
          id=this.cellCount++;
          this.cellIds.set(key,id);
          (this.cells[id]??=new T.Sphere()).makeEmpty();
        }
        this.slots[i]=id;
        this.cells[id].union(this.sphere);
      }
    }
    this.boundCount = this.count;
    this.boundVersion = this.instanceMatrix.version;
  }

  private fogDepth=Infinity;
  private camera?:T.Camera;
  private readonly skylineEye?:T.Vector3;
  private seen(sphere:T.Sphere,view:T.Frustum | T.FrustumArray) {
    return view.intersectsSphere(sphere) && (this.fogDepth===Infinity ||
      !crownBehindHaze(sphere,this.camera!,this.fogDepth));
  }
  /** Draw near ones before far ones. For small batches whose copies cover each other many times over, such as whole trees. */
  nearFirst=false;
  private readonly from=new T.Vector3();
  // A shot belongs to a copy, even when the color pass exchanges two GPU slots.
  // Only struck copies need a handle, at most one per instance.
  private struck?: Map<number,{index:number}>;
  nswpInstanceSlot(index:number) {
    const slots=this.struck??=new Map();
    let slot=slots.get(index);
    if(!slot)slots.set(index,slot={index});
    return slot;
  }
  private exchange(a:number,b:number,own:readonly T.InstancedBufferAttribute[]) {
    if(this.instanceRanges)this.lastChanged=Math.max(this.lastChanged,a+1,b+1);
    if(this.struck){
      const x=this.struck.get(a),y=this.struck.get(b);
      if(x||y){
        this.struck.delete(a);this.struck.delete(b);
        if(x)this.struck.set(x.index=b,x);
        if(y)this.struck.set(y.index=a,y);
      }
    }
    for (let j = 0; j < 4; j++) {
      const value = this.bounds[4 * a + j];
      this.bounds[4 * a + j] = this.bounds[4 * b + j];
      this.bounds[4 * b + j] = value;
    }
    if(this.cellCount){
      const cell=this.slots[a];
      this.slots[a]=this.slots[b];
      this.slots[b]=cell;
    }
    swap(this.instanceMatrix, a, b);
    if (this.instanceColor) swap(this.instanceColor, a, b);
    for (const attr of own) swap(attr, a, b);
  }
  private range(i:number) {
    const b=this.bounds,p=this.from;
    return Math.hypot(b[4*i]-p.x,b[4*i+1]-p.y,b[4*i+2]-p.z);
  }
  /** Orders the first ones by their distance to the viewer, and answers the first slot that changed. */
  private order(end:number,camera:T.Camera,own:readonly T.InstancedBufferAttribute[]) {
    viewCentre(camera,this.from);
    this.from.applyMatrix4(this.local.copy(this.matrixWorld).invert());
    let first=this.count;
    // Half a metre of slack, so that two trees as far away as each other don't change places at every step.
    for(let i=1;i<end;i++)for(let j=i;j>0&&this.range(j)+.5<this.range(j-1);j--){
      this.exchange(j,j-1,own);
      first=Math.min(first,j-1);
    }
    return first;
  }
  private inView(i:number, scale:number, view:T.Frustum | T.FrustumArray) {
    if(this.cellCount && !this.visibleCells[this.slots[i]])return false;
    this.sphere.center.fromArray(this.bounds, i * 4).applyMatrix4(this.matrixWorld);
    this.sphere.radius = this.bounds[i * 4 + 3] * scale;
    // A render-only skyline can never substitute for nearby geometry,
    // even under interrupted delivery or a misleading distant file.
    if(this.skylineEye && this.camera && this.sphere.distanceToPoint(this.skylineEye)<12*scale)return false;
    if(!this.seen(this.sphere,view))return false;
    const tree=this.branches;
    if(!tree || this.count>48)return true;
    this.getMatrixAt(i,this.local);
    // Planting uses yaw and equal horizontal scales. Keep unfamiliar transforms.
    const a=this.local.elements;
    if(a[0]!==a[10] || a[2]!==-a[8] || !a[0]&&!a[2])return true;
    this.local.premultiply(this.matrixWorld).transpose();
    const bend=this.wind*tree.wind.z;
    if(view instanceof T.Frustum)return treeInEye(tree.boxes,this.local,bend,view);
    for(let j=0,eye=view.getFrustum(j);eye;eye=view.getFrustum(++j))
      if(treeInEye(tree.boxes,this.local,bend,eye))return true;
    return false;
  }

  // Plant and Studio instance indices are render slots. Paint, motion,
  // physics and collision use stable identities in their original lists.
  select(view: T.Frustum | T.FrustumArray, camera?:T.Camera, fogDepth=Infinity) {
    // Only fogged canopy and skyline batches opt in. A disabled fog
    // material (including the editor preview) must keep its instances.
    const fogged=(this.skyline || this.canopy) && camera && fogDepth<Infinity &&
      !Array.isArray(this.material) && "fog" in this.material && this.material.fog;
    this.fogDepth=fogged ? fogDepth : Infinity;
    this.camera=this.skyline || fogged ? camera : undefined;
    this.selected = -1;
    if (!this.frustumCulled || !this.visible) return this.count;
    const g = this.geometry;
    // Preview uses direct array edits and bypasses selection. The version
    // catches those edits on restore, even before the whole-batch test.
    if (!this.boundingSphere || this.boundCount !== this.count ||
        this.boundVersion !== this.instanceMatrix.version ||
        !g.boundingSphere || !this.source.equals(g.boundingSphere)) this.computeBoundingSphere();
    if (!view.intersectsObject(this)) return this.selected = 0;
    if (this.count < 2 && !this.branches && !this.skyline && this.fogDepth===Infinity) return this.count;
    if(this.skylineEye && camera)viewCentre(camera,this.skylineEye);
    const scale = this.matrixWorld.getMaxScaleOnAxis();
    // A single transformed sphere encloses all members even for a tilted
    // or scaled tabletop. Keep a cell visible if either eye can see it.
    for(let i=0;i<this.cellCount;i++)
      this.visibleCells[i]=Number(this.seen(this.sphere.copy(this.cells[i]).applyMatrix4(this.matrixWorld),view));
    const own = this.own;
    own.length = 0;
    for (const name of perPlant) { const attr = g.getAttribute(name) as T.InstancedBufferAttribute | undefined; if (attr) own.push(attr); }
    this.lastChanged=0;
    let end = this.count, first = end;
    for (let i=0; i<end;) {
      if (this.inView(i, scale, view)) { i++; continue; }
      // Skip invisible tail slots without reshuffling or uploading them.
      while (--end > i && !this.inView(end, scale, view)) { /* skipped */ }
      if (end === i) break;
      first = Math.min(first, i);
      this.exchange(i,end,own);
      i++;
    }
    if(this.nearFirst && camera && end>1)first=Math.min(first,this.order(end,camera,own));
    if (first < this.count) {
      const send=this.instanceRanges?publishSlots:upload;
      send(this.instanceMatrix,this.count,first,this.lastChanged);
      this.boundVersion = this.instanceMatrix.version;
      if (this.instanceColor) send(this.instanceColor,this.count,first,this.lastChanged);
      for (const attr of own) send(attr,this.count,first,this.lastChanged);
    }
    return this.selected = end;
  }
  override onBeforeRender(renderer?: T.WebGLRenderer, _scene?: T.Scene, camera?: T.Camera) {
    onScreen(renderer, camera, this.matrixWorld.getMaxScaleOnAxis());
    if (this.selected < 0) return;
    this.original = this.count;
    this.count = this.selected;
  }
  override onAfterRender() {
    if (this.original >= 0) this.count = this.original;
    this.original = -1;
  }
  resetView() { this.selected = -1; }
  /** Whether this holds for the bounds of any copy, in the batch's own frame. */
  some(test:(bound:T.Sphere)=>boolean) {
    if (!this.boundingSphere || this.boundCount !== this.count || this.boundVersion !== this.instanceMatrix.version) this.computeBoundingSphere();
    for (let i = 0; i < this.count; i++) {
      this.sphere.center.fromArray(this.bounds, i * 4);
      this.sphere.radius = this.bounds[i * 4 + 3]!;
      if (test(this.sphere)) return true;
    }
    return false;
  }
}

function swap(attr: T.InstancedBufferAttribute, a: number, b: number) {
  const data = attr.array, n = attr.itemSize;
  for (let j=0; j<n; j++) {
    const v = data[a*n+j];
    data[a*n+j] = data[b*n+j]!;
    data[b*n+j] = v;
  }
}
function upload(attr: T.InstancedBufferAttribute, count: number) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, count * attr.itemSize);
  attr.needsUpdate = true;
}

// Three's exponential fog uses forward depth, not Euclidean distance.
// Test the nearest corner for each eye so a wide patch at the edge of the
// field of view survives until even its nearest part contributes < 0.1%.
export function behindHaze(box:T.Box3, camera:T.Camera, depth:number) {
  const cameras=(camera as T.ArrayCamera).cameras;
  if(cameras) {
    for (const c of cameras) if(!behindHaze(box,c,depth))return false;
    return !!cameras.length;
  }
  const m=camera.matrixWorldInverse.elements;
  return -(m[2]*(m[2]>0?box.max.x:box.min.x)+m[6]*(m[6]>0?box.max.y:box.min.y)+
    m[10]*(m[10]>0?box.max.z:box.min.z)+m[14])>depth;
}

// Use the same circumscribed cube as the frustum pass without constructing
// and copying a box per crown. Each eye can have a different forward axis.
function crownBehindHaze(s:T.Sphere, camera:T.Camera, depth:number):boolean {
  const cameras=(camera as T.ArrayCamera).cameras;
  if(cameras) {
    for(const c of cameras) if(!crownBehindHaze(s,c,depth))return false;
    return cameras.length>0;
  }
  const m=camera.matrixWorldInverse.elements, p=s.center;
  const reach=s.radius*(Math.abs(m[2])+Math.abs(m[6])+Math.abs(m[10]));
  return -(m[2]*p.x+m[6]*p.y+m[10]*p.z+m[14]) > depth+reach;
}

// Play and unrotated editor tables need only scale and translation. Tilted,
// mirrored and rotating tables keep Three's general eight-corner transform.
export function worldBounds(out:T.Box3, box:T.Box3, matrix:T.Matrix4) {
  const m=matrix.elements;
  if(m[1] || m[2] || m[4] || m[6] || m[8] || m[9] || m[0]<0 || m[5]<0 || m[10]<0)
    return out.copy(box).applyMatrix4(matrix);
  const a=box.min,b=box.max;
  out.min.set(m[0]*a.x+m[12],m[5]*a.y+m[13],m[10]*a.z+m[14]);
  out.max.set(m[0]*b.x+m[12],m[5]*b.y+m[13],m[10]*b.z+m[14]);
  return out;
}

export class Visibility {
  private hidden:TerrainMesh[]=[];
  private bounds=new T.Box3();
  private readonly single = new T.Frustum();
  private readonly pair = new T.FrustumArray();
  private readonly matrix = new T.Matrix4();
  readonly stats = { total: 0, selected: 0 };
  begin(group: T.Group, camera: T.Camera, fogDepth=Infinity) {
    const view = (camera as T.ArrayCamera).isArrayCamera
      ? this.pair.setFromArrayCamera(camera as T.ArrayCamera)
      : this.single.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
          camera.coordinateSystem, camera.reversedDepth);
    this.stats.total = this.stats.selected = 0;
    for (const m of group.children) if (m instanceof ViewInstances && m.visible) {
      this.stats.total += m.count;
      this.stats.selected += m.select(view,camera,fogDepth);
    } else if(fogDepth<Infinity && m.visible && m instanceof TerrainMesh && m.geometry.boundingBox &&
      behindHaze(worldBounds(this.bounds,m.geometry.boundingBox,m.matrixWorld),camera,fogDepth)) {
      this.hidden.push(m);
      m.visible=false;
    }
    return view;
  }
  end(group: T.Group) {
    for(const m of this.hidden)m.visible=true;
    this.hidden.length=0;
    for (const m of group.children) if (m instanceof ViewInstances) m.resetView();
  }
}

// The full chunk sphere still controls LOD. A much thinner box can reject
// empty space above a slope without having to change detail distances.
export class TerrainMesh extends T.Mesh {
  override updateMatrixWorld(force?:boolean){
    if(!inheritTransform(this))super.updateMatrixWorld(force);
  }
  private readonly box = new T.Box3();
  constructor(geometry?: T.BufferGeometry, material?: T.Material | T.Material[]) {
    super(geometry, material);
    // Baked ground draws terrain alone (ground-bake.ts BAKE_LAYER).
    this.layers.enable(7);
  }
  override intersectsFrustum(view: T.Frustum | T.FrustumArray) {
    const box = this.geometry.boundingBox;
    return box ? view.intersectsBox(worldBounds(this.box,box,this.matrixWorld)) : super.intersectsFrustum(view);
  }
}
