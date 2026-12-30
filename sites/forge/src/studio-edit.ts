import { precision, Travel } from "./ux-precision.js";
import { visibleFrom, blockedByPart, choices, Neighborhood, PickBox, selecting, type Choice } from "./studio-select.js";
import { SelectionView } from "./studio-select-view.js";
import type { SelectCommand } from "./studio-select-commands.js";
import { packed, reshapeRegion, type Region, type FaceTool } from "./studio-regions.js";
import { studioChoice, studioNumber } from "./studio-controls.js";
import * as T from "three";
import { furniture, maxFaces } from "./studio-limits.js";
import { editedGeometry } from "./studio-mesh.js";
import {
  faceAt,
  validateCage,
  cage,
  elements,
  maxSteps,
  type Mode,
  type Cage,
  type Op,
  type Point,
} from "./studio-cage.js";
import type { Draft, Part } from "./studio-model.js";
import type { UiAction } from "nswp-sdk/ui";
import type { Operation, Subject } from "./transform-handles.js";

type Pick = "Object" | Mode;
type DistanceTool = { operation:number; part:Part; step:Draft["past"][number] | undefined };
type PickState = {
  selected:Set<number>; index:number;
  used?:DistanceTool; region?:DistanceTool & {spec:Region};
};
type Grab = {
  id: number;
  plane: T.Plane;
  start: T.Vector3;
  travel?: Travel[];
  inverse: T.Matrix4;
  part: Part;
  mesh: T.Mesh;
  data: Cage;
  preview: Cage;
  slots: number[];
  step?: Op;
  delta?: Point;
  before?: PickState;
  /** The tool just used: this drag sets its distance. */
  tool?: { amount: number; from: number; read: (off: T.Vector3) => number };
};
/** Tools with a distance, and where their edit keeps it. */
const distances: Partial<Record<Op[0], number>> = { Extrude: 2, Inset: 2, Bevel: 2, Chamfer: 1 };
const toolNames: Partial<Record<Op[0], string>> = { Chamfer: "Bevel all edges" };
const v = (p: Point) => new T.Vector3(...p).multiplyScalar(0.001);
const supported = (p: Part) => !p.recipe && (p.shape === "Box" || p.shape === "Plane");
const diff = new T.Vector3();
function lines(color: number, order: number) {
  const result = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: order === 1 ? 0.43 : 1,
    }),
  );
  result.renderOrder = order;
  result.frustumCulled = false;
  return result;
}
// All helpers stay on the turntable, outside Parts.compact and the model recipe.
export class MeshEdit {
  readonly root = new T.Group();
  private solid = new T.Mesh<T.BufferGeometry, T.Material | T.Material[]>(new T.BufferGeometry(), []);
  private wire = lines(0xf5faff, 1);
  private highlight = lines(0x62fff2, 2);
  private readonly cyan = new T.Color(0x62fff2);
  private readonly white = new T.Color(0xffffff);
  private dot = new T.InstancedMesh(
    new T.SphereGeometry(0.004, 10, 6),
    new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
    4 * maxFaces,
  );
  private face = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0x62fff2,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.36,
      depthTest: false,
      depthWrite: false,
    }),
  );
  private partKey = "";
  private line = -1;
  private mode: Pick = "Object";
  private index = 0;
  private selected = new Set([0]);
  private adding = false;
  private topology = "";
  private readonly marker = new T.Matrix4();
  /** A distance somebody set, and on what. Everywhere else the tools start with one that fits. */
  private own?: { on: string; mm: number };
  private axis = 1;
  private snap = 1;
  private grab?: Grab;
  constructor(
    private d: Draft,
    private refresh: () => void,
    private warn: (text: string) => void,
  ) {
    if (selecting) {
      this.d.captureEdit = () => this.capture();
      this.highlight.material.color.setHex(0xffdf75);
      this.face.material.color.setHex(0xffc335);
      this.face.material.opacity=.55;
    }
    this.root.name = "forge-studio-cage";
    this.dot.renderOrder = 3;
    this.dot.frustumCulled = false;
    this.face.renderOrder = 2;
    // Borrow only the part material. A private geometry keeps duplicates and exports untouched.
    this.solid.visible = false;
    this.solid.frustumCulled = false;
    this.solid.matrixAutoUpdate = false;
    this.root.add(this.solid);
    this.root.add(this.wire, this.highlight, this.face, this.dot);
  }
  private readonly overlay = selecting ? new SelectionView(this.root) : undefined;
  private wireOn = true;
  private through = false;
  private invisible = new Set<number>();
  private locked = new Set<number>();
  private separate = false;
  private armed = false;
  private box?: {id:number; rect:PickBox; mesh:T.Mesh; parts:readonly T.Mesh[]; add:boolean; part:Part};
  private region?: PickState["region"];
  private graph?: Neighborhood;
  private neighbors() {
    const data=this.data();
    if (this.graph?.data!==data) this.graph=new Neighborhood(data);
    return this.graph;
  }
  private capture() {
    const {partKey,mode,adding,wireOn,through,separate,own}=this;
    const before=this.grab?.before;
    const index=before?.index ?? this.index;
    const marked=[...this.d.selection.marked], extra=[...this.d.selection.extra];
    const selected=[...(before?.selected ?? this.selected)], hidden=[...this.invisible], locked=[...this.locked], depth=this.d.selection.depth;
    return () => {
      this.clearDrag();
      this.line=this.d.line; this.partKey=partKey; this.mode=mode; this.index=index; this.adding=adding;
      this.selected=new Set(selected); this.invisible=new Set(hidden); this.locked=new Set(locked);
      this.wireOn=wireOn; this.through=through; this.separate=separate; this.own=own;
      this.d.selection.depth=depth;
      this.d.selection.marked=marked;
      this.d.selection.extra=extra;
      this.topology="";
      this.armed=false;
      this.box=this.used=this.region=undefined;
    };
  }
  private remember() {
    this.d.rememberEdit();
    // A later distance may amend only the immediately preceding tool.
    this.used=this.region=undefined;
  }
  private available(i:number) {
    const g=this.neighbors();
    if (this.mode==="Face") return !this.invisible.has(i) && !g.data.faces[i].some(v=>this.locked.has(v));
    const visible=(edge:number)=>g.around[edge].some(f=>!this.invisible.has(f));
    if (this.mode==="Edge") return visible(i) && !g.edges[i].some(v=>this.locked.has(v));
    return !this.locked.has(i) && g.incident[i].some(visible);
  }
  private replace(ids:Set<number>, remember=true) {
    if (remember) this.remember();
    this.selected=ids;
    this.index=[...ids].at(-1) ?? -1;
    this.used=this.region=undefined;
    this.armed=false;
  }
  private centers(mesh?:T.Mesh) {
    const c=this.data(), size=this.d.part;
    return this.list(c).map(ids=>{
      const q=ids.reduce((p,i)=>p.add(v(c.points[i])),new T.Vector3()).divideScalar(ids.length);
      return mesh ? q.applyMatrix4(mesh.matrixWorld) : q.multiply(new T.Vector3(size.width,size.height,size.depth));
    });
  }
  get choosing() {return selecting && this.editing && (this.armed || this.adding);}
  get boxing() { return selecting && this.editing && this.armed; }
  get selectionLabel() {
    if (!selecting || !this.editing) return "";
    if (this.boxing) return "Drag a box";
    const mode=this.mode==="Vertex"?"point":this.mode.toLowerCase();
    return this.selected.size+" "+mode+(this.selected.size===1?"":"s")+" selected"+(this.locked.size?" · Locked points":"");
  }
  beginBox(id:number,ray:T.Ray,mesh:T.Mesh,parts:readonly T.Mesh[],extend:boolean,camera?:T.Camera) {
    if (!this.boxing || this.dragging) return false;
    const center=mesh.getWorldPosition(new T.Vector3()), up=new T.Vector3(0,1,0);
    if(camera) up.applyQuaternion(camera.getWorldQuaternion(new T.Quaternion()));
    const rect=new PickBox(ray,center,up,camera?.getWorldDirection(new T.Vector3()));
    this.box={id,rect,mesh,parts,add:extend||this.adding,part:this.d.part};
    return true;
  }
  private finishBox(cancel:boolean) {
    const {mesh,parts,rect,part,add}=this.box!;
    this.box=undefined;
    this.armed=false;
    if (!cancel && part===this.d.part) {
      const ids=new Set(add?this.selected:[]);
      const g=this.neighbors();
      this.centers(mesh).forEach((p,i)=>{
        if (this.available(i) && rect.contains(p) && (this.through || rect.visible(p,mesh,parts,t=>this.invisible.has(g.triangle[t])))) ids.add(i);
      });
      this.replace(ids);
    }
    this.refresh();
  }
  hit(ray:T.Raycaster, mesh:T.Mesh, parts:readonly T.Mesh[]) {
    const hits=this.through && this.overlay ? this.overlay.throughHits(ray,mesh) : ray.intersectObject(mesh,false);
    const hit=hits.find(h=>!this.invisible.has(this.neighbors().triangle[h.faceIndex??0]));
    if (hit && (this.through || !blockedByPart(ray,parts,mesh,hit.distance))) return hit;
  }
  private useFaces(kind:FaceTool, amount:number, each=this.separate) {
    const p=this.d.part;
    if (this.mode!=="Face" || !this.selected.size) throw Error("Choose faces first.");
    if (!Number.isInteger(amount) || amount<1 || amount>100) throw Error("Use 1 to 100 mm.");
    const size:Point=[p.width,p.height,p.depth];
    if (this.selected.size===1) {
      this.use([kind,this.index,amount,...size]);
    } else {
      const spec:Region={source:this.data(),ids:[...this.selected],kind,each,size,amount};
      const edits=packed(reshapeRegion(spec));
      this.d.change((_,part)=>{ part.shape="Box"; part.edits=edits; });
      this.topology="";
      this.region={...this.distanceTarget(),spec};
      this.used=undefined;
    }
  }
  // The wrist, desk rows and Workshop all enter through the same checks.
  command(input:SelectCommand) {
    if (!selecting || !supported(this.d.part)) throw Error("Choose an editable box or plane in Studio.");
    if (this.dragging || this.hidden) throw Error("Finish the current drag first.");
    const {action,ids,value,rect}=input;
    if (action==="object" || action==="face" || action==="edge" || action==="point") {
      const mode=action==="object"?"Object":action==="face"?"Face":action==="edge"?"Edge":"Vertex";
      if (this.mode!==mode) {
        this.remember();
        this.enter(mode);
      }
    } else if (action!=="status") {
      if (!this.editing) throw Error("Choose Face, Edge or Point first.");
      const mode=this.mode as Mode;
      if (choices.includes(action as Choice)) {
        this.replace(this.neighbors().choose(mode,action as Choice,this.selected,i=>this.available(i)));
      } else if (action==="pick" || action==="add") {
        const count=this.list().length;
        if (!ids?.length || ids.some(i=>!Number.isInteger(i)||i<0||i>=count||!this.available(i))) throw Error("Choose visible, unlocked elements.");
        this.replace(new Set(action==="add"?[...this.selected,...ids]:ids));
      } else if (action==="box") {
        if (rect?.length!==6 || !rect.every(Number.isFinite)) throw Error("Give the two corners of the box.");
        const box=new T.Box3(new T.Vector3().fromArray(rect),new T.Vector3().fromArray(rect,3));
        if (box.isEmpty()) throw Error("Give the lower corner first.");
        this.replace(new Set(this.centers().flatMap((p,i)=>box.containsPoint(p)&&this.available(i)?[i]:[])));
      } else if (["wire","through","separate","show","unlock","hide","lock"].includes(action)) {
        if ((action==="hide"||action==="lock") && !this.selected.size) throw Error("Choose something first.");
        this.remember();
        if (action==="wire") this.wireOn=!this.wireOn;
        if (action==="through") this.through=!this.through;
        if (action==="separate") this.separate=!this.separate;
        if (action==="show") this.invisible.clear();
        if (action==="unlock") this.locked.clear();
        if (action==="hide" || action==="lock") {
          const g=this.neighbors();
          if (action==="lock") for (const v of this.group(g.data)) this.locked.add(v);
          else for (const id of this.selected) {
            const faces=mode==="Face"?[id]:mode==="Edge"?g.around[id]:g.incident[id].flatMap(e=>g.around[e]);
            for (const f of faces) this.invisible.add(f);
          }
          this.replace(new Set(),false);
        }
      } else {
        if (!this.selected.size) throw Error("Choose something first.");
        if (action==="extrude" || action==="inset") {
          if (this.locked.size || this.invisible.size) throw Error("Show and unlock the part before changing its faces.");
          const kind=action==="extrude"?"Extrude":"Inset";
          this.useFaces(kind,value??this.next(kind),input.each);
          if (value!==undefined) this.own={on:this.picked,mm:value};
        } else if (action==="distance") {
          if (!this.tool || value===undefined || !Number.isInteger(value) || value<1 || value>100) throw Error("Choose a tool and a distance from 1 to 100 mm.");
          this.setDistance(value);
        } else {
          const op=action==="move"?input.axis:action==="turn"?"turn":action==="scale"?"size":undefined;
          if (!op || value===undefined || !Number.isFinite(value) || (op==="size" && (value<=0 || value>10)) || Math.abs(value)>4000)
            throw Error("Choose an axis and a valid amount.");
          this.place(this.moved(op,value,this.group(this.data())));
          this.used=this.region=undefined;
        }
      }
    }
    if (action!=="status" && action!=="distance") this.refresh();
    return {ok:true,part:this.d.part.id,mode:this.mode,count:this.editing?this.list().length:0,
      selected:this.editing?[...this.selected]:[],wire:this.wireOn,
      ...(action==="status" && this.editing ? {centers:this.centers().map(v=>v.toArray().map(Math.round))} : {}),
      through:this.through,hidden:[...this.invisible],lockedPoints:[...this.locked],separate:this.separate};
  }
  private cache?: { part: Part; data: Cage };
  private data() {
    const p = this.d.part;
    if (this.cache?.part !== p) this.cache = { part: p, data: cage(p.shape, p.edits) };
    return this.cache.data;
  }
  private list(data = this.data()) {
    return elements(data, this.mode === "Object" ? "Face" : this.mode);
  }
  private group(data: Cage) {
    const all = this.list(data);
    return [...new Set([...this.selected].flatMap((i) => all[i]))];
  }
  private choose(id: number, add: boolean) {
    if (!add) this.selected.clear();
    if (add && this.selected.has(id) && this.selected.size > 1) this.selected.delete(id);
    else this.selected.add(id);
    this.index = [...this.selected].at(-1)!;
  }
  private movement(delta: Point, slots: number[]): Op {
    return this.selected.size > 1 ? ["Move", ...delta, ...slots] : [this.mode as Mode, this.index, ...delta];
  }
  private enter(mode: Pick) {
    // Faces and points belong to one part, so whatever else was chosen is let go.
    if(mode!=="Object"){this.d.selection.depth=9;this.d.selection.extra=[];}
    if (selecting) {
      this.armed=false;
      this.used=this.region=undefined;
      if (this.partKey!==this.d.partKey || mode==="Object") {
        this.invisible.clear();
        this.locked.clear();
      }
    }
    this.line = this.d.line;
    this.partKey = this.d.partKey;
    this.mode = mode;
    this.adding = false;
    this.choose(0, false);
    this.topology = "";
    if (selecting && mode!=="Object" && supported(this.d.part) && !this.available(0)) this.replace(new Set(),false);
  }
  leaveMesh() {
    if (!this.editing) return;
    if (selecting) this.remember();
    this.enter("Object");
  }
  get editing() {
    return this.mode !== "Object" && supported(this.d.part);
  }
  /** What is picked, so that the arrows on the model follow it. */
  get picked() {
    return [this.d.partKey, this.mode, ...this.selected].join();
  }
  private used?: DistanceTool;
  // Consecutive distance changes amend one operation. Starting the same tool
  // again on the same selection creates a different destination for the field.
  private operations = 0;
  get distanceOperation() {
    return this.tool ? (this.region ?? this.used)!.operation : 0;
  }
  private distanceTarget(operation = ++this.operations): DistanceTool {
    return {operation,part:this.d.part,step:this.d.past.at(-1)};
  }
  /** The tool just used, for as long as nothing was done after it. A drag or a typed distance still changes it. */
  get tool() {
    const target=this.region ?? this.used;
    if (!this.editing || target?.part!==this.d.part || target.step!==this.d.past.at(-1)) return;
    if (this.region) {
      const {kind,ids,amount,size}=this.region.spec;
      return [kind,ids[0],amount,...size] as Op;
    }
    return this.d.part.edits?.at(-1);
  }
  /** The shortest edge that what is picked touches, in millimetres. */
  private get thin() {
    const data = this.data(), p = this.d.part, size = [p.width, p.height, p.depth], slots = new Set(this.group(data));
    return Math.min(...elements(data, "Edge").filter((e) => e.some((i) => slots.has(i)))
      .map(([a, b]) => Math.hypot(...data.points[a].map((n, k) => ((n - data.points[b][k]) * size[k]) / 1000))));
  }
  /** What a tool starts with: 15 mm, on something thin no more than a quarter of its thinnest side. */
  private get fitting() {
    return Math.max(1, Math.min(15, Math.floor(this.thin / 4)));
  }
  /** The distance of the tool just used, else what the next one will take. */
  private get amount() {
    const op = this.tool, own = this.own;
    if (op) return Number(op[distances[op[0]]!]);
    if (!this.editing) return own?.mm ?? 15;
    return own && (own.on === this.picked || own.mm * 2 < this.thin) ? own.mm : this.fitting;
  }
  /** The same once more, or what still fits after the cut before it. */
  private next(kind: "Extrude" | "Inset" | "Bevel" | "Chamfer") {
    const mm = this.amount;
    return kind !== "Extrude" && this.tool && mm * 2 >= this.thin ? this.fitting : mm;
  }
  private use(op: Op) {
    this.apply(op);
    this.region=undefined;
    this.used = this.distanceTarget();
  }
  private withDistance(op: Op, amount: number) {
    const next = [...op] as Op;
    next[distances[op[0]]!] = amount;
    return next;
  }
  private setDistance(amount: number) {
    const op = this.tool;
    if (op && this.region) {
      const spec={...this.region.spec,amount};
      const edits=packed(reshapeRegion(spec));
      this.d.amend((_,p)=>{p.edits=edits;});
      this.region={...this.distanceTarget(this.region.operation),spec};
      this.own={on:this.picked,mm:amount};
      this.refresh();
      return;
    }
    if (op) {
      this.d.amend((_, p) => { p.edits![p.edits!.length - 1] = this.withDistance(op, amount); });
      this.used=this.distanceTarget(this.used!.operation);
      this.refresh();
    }
    this.own = { on: this.picked, mm: amount };
  }
  private hidden?: T.Mesh;
  private clearDrag() {
    const g=this.grab;
    if (g?.before && g.part===this.d.part) Object.assign(this,g.before);
    this.grab = undefined;
    if (!this.hidden) return;
    this.hidden.visible = true;
    this.hidden = undefined;
    this.solid.visible = false;
    this.solid.material = [];
  }
  /** Shows a change that isn't made yet. The part and its undo stay as they are. */
  private preview(mesh: T.Mesh, data: Cage) {
    if (this.overlay && (this.invisible.size || this.through)) {
      this.hidden=mesh;
      this.overlay.cover(mesh,data,this.invisible,this.through);
      this.draw(mesh,data);
      return;
    }
    if (!this.hidden) {
      this.solid.geometry.dispose();
      this.solid.geometry = editedGeometry(data);
      this.solid.matrix.copy(mesh.matrix);
      this.solid.matrixWorldNeedsUpdate = true;
      this.solid.material = mesh.material;
      this.solid.visible = true;
      this.hidden = mesh;
      mesh.visible = false;
    } else {
      const geo = this.solid.geometry;
      const position = geo.attributes.position;
      let j = 0;
      for (const face of data.faces)
        for (const slot of face) {
          const [x, y, z] = data.points[slot];
          position.setXYZ(j++, x / 1000, y / 1000, z / 1000);
        }
      position.needsUpdate = true;
      geo.computeVertexNormals();
    }
    this.draw(mesh, data);
  }
  /** The middle of what is picked, in the part's own millimetres. */
  private middle(slots: number[], data = this.data()) {
    const p = this.d.part, size = [p.width, p.height, p.depth];
    return size.map((s, k) => {
      const at = slots.map((i) => data.points[i][k]);
      return ((Math.min(...at) + Math.max(...at)) / 2) * s / 1000;
    }) as Point;
  }
  /** Where every picked point goes when the arrows, the ring or the cube are used. */
  private moved(op: Operation, value: number, slots: number[], data = this.data()) {
    const p = this.d.part, size = [p.width, p.height, p.depth], c = this.middle(slots, data);
    const a = (value * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), axis = "xyz".indexOf(op);
    return new Map(slots.map((i) => {
      let q = data.points[i].map((n, k) => (n * size[k]) / 1000 - c[k]) as Point;
      if (op === "turn") q = [q[0] * cos + q[2] * sin, q[1], q[2] * cos - q[0] * sin];
      else if (op === "size") q = q.map((n) => n * value) as Point;
      else q[axis] += value;
      return [i, q.map((n, k) => Math.round(((n + c[k]) * 1000) / size[k]) || 0) as Point];
    }));
  }
  /**
   * Puts the points where they belong with the steps a saved model already knows. One step where all go the same way, else one for
   * each point. Where points would meet on the way there, the whole mesh is written once.
   */
  private place(targets: Map<number, Point>) {
    const data = this.data(), p = this.d.part, before = p.edits ?? [];
    const moves = [...targets].map(([i, to]) => [i, ...to.map((n, k) => n - data.points[i][k])] as [number, ...Point]).filter(([, ...by]) => by.some(Boolean));
    if (!moves.length) return;
    const [, ...first] = moves[0];
    if (moves.length === targets.size && moves.every(([, ...by]) => by.every((n, k) => n === first[k])))
      return this.apply(this.movement(first, [...targets.keys()]));
    const points = moves.map(([i, ...by]) => ["Vertex", i, ...by] as Op);
    const tries = [[...before, ...points], [...before, ...points.reverse()]];
    const whole = this.whole(data, targets);
    if (whole) tries.push([whole]);
    for (const edits of tries) {
      try { cage(p.shape, edits); } catch { continue; }
      this.d.change((_, part) => { part.edits = edits; });
      return;
    }
    throw Error("That folds the mesh over itself. Try a smaller step.");
  }
  /** What the arrows, the ring and the cube on the model take hold of. */
  subject(parent: T.Object3D, mesh: T.Mesh): Subject | undefined {
    if (!this.selected.size || this.boxing || !this.editing || this.dragging || this.partKey !== this.d.partKey) return;
    const selection = this.picked;
    const part = this.d.part, data = this.data(), slots = this.group(data), yaw = (part.yaw * Math.PI) / 180;
    const box = new T.Box3().setFromPoints(slots.map((i) => v(data.points[i]).multiply(mesh.scale)));
    const at = slots.map((i) => data.points[i]), upright = at.every((q) => q[0] === at[0][0] && q[2] === at[0][2]);
    return {
      parent, yaw, basis: yaw,
      center: v(this.middle(slots, data)).divide(mesh.scale).applyMatrix4(mesh.matrix),
      extent: box.getSize(new T.Vector3()).addScalar(0.001),
      axes: "xyz" + (upright ? "" : "r") + (slots.length > 1 ? "s" : ""),
      step: this.snap, angle: 15,
      preview: (op, value) => {
        if (selecting && (selection!==this.picked || part!==this.d.part)) return;
        const next = structuredClone(data);
        for (const [i, to] of this.moved(op, value, slots, data)) next.points[i] = to;
        try { validateCage(next); } catch { return; }
        this.preview(mesh, next);
      },
      restore: () => { this.clearDrag(); this.refresh(); },
      commit: (op, value) => {
        this.clearDrag();
        try { if (part === this.d.part && (!selecting || selection===this.picked)) this.place(this.moved(op, value, slots, data)); }
        catch (e) { this.warn((e as Error).message); }
        this.refresh();
      },
    };
  }
  dispose() {
    this.box=undefined;
    this.overlay?.dispose();
    this.clearDrag();
    this.solid.geometry.dispose();
    this.root.removeFromParent();
    this.dot.dispose();
    for (const h of [this.wire, this.highlight, this.face, this.dot]) {
      h.material.dispose();
      h.geometry.dispose();
    }
  }
  // Reuse small line buffers during a drag. No new draws outside mesh editing.
  private positions(node: T.Mesh | T.LineSegments, points: T.Vector3[]) {
    let g = node.geometry;
    if (!g.attributes.position || g.attributes.position.count !== points.length) {
      g.dispose();
      node.geometry = g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(points.length * 3), 3));
    }
    points.forEach((p, i) => g.attributes.position.setXYZ(i, p.x, p.y, p.z));
    g.attributes.position.needsUpdate = true;
    node.frustumCulled = false;
  }
  draw(mesh: T.Mesh, data?: Cage) {
    if (!data) {
      this.box=undefined;
      this.overlay?.clear();
      this.clearDrag();
      if (!supported(this.d.part) || (selecting && this.line!==this.d.line)) this.enter("Object");
      else if (this.partKey !== this.d.partKey) this.enter(this.mode);
    }
    this.root.visible = this.editing;
    if (!this.editing) return;
    const c = data ?? this.data(),
      all = this.list(c);
    if (!data) {
      const topology = c.faces.map((f) => f.join(",")).join("/");
      if ((this.topology && topology !== this.topology) || (this.selected.size>0 && !all[this.index])) {
        this.invisible.clear();
        this.locked.clear();
        this.choose(all[this.index] ? this.index : 0, false);
        this.adding = false;
      }
      this.topology = topology;
    }
    const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrix));
    const graph=selecting ? this.neighbors() : undefined;
    this.wire.visible=this.wireOn;
    if (this.wireOn) {
      this.wire.material.depthTest=selecting && !this.through;
      this.positions(this.wire,(graph?.edges ?? elements(c,"Edge")).flatMap((pair,i) =>
        graph && graph.around[i].every(f=>this.invisible.has(f)) ? [] : pair.map(j=>points[j])));
    }
    if (graph && this.overlay) {
      if (!data) this.overlay.cover(mesh,c,this.invisible,this.through);
      const centers=[...this.selected].map(i=>all[i].reduce((s,j)=>s.add(points[j]),new T.Vector3()).divideScalar(all[i].length));
      this.overlay.mark(centers,this.mode==="Vertex"?points.filter((_,i)=>this.available(i)):[],
        [...this.locked].map(i=>points[i]),this.through);
    }
    const strokes: T.Vector3[] = [],
      fill: T.Vector3[] = [];
    let n = 0;
    for (const id of this.selected) {
      const selected = all[id].map((i) => points[i]);
      if (selected.length <= 2) {
        if (selecting) {if(selected.length===2) strokes.push(...selected);continue;}
        this.marker.makeTranslation(...selected[0].clone().lerp(selected.at(-1)!, 0.5).toArray());
        this.dot.setColorAt(n, this.selected.size > 1 && id === this.index ? this.white : this.cyan);
        this.dot.setMatrixAt(n++, this.marker);
        if (selected.length === 2) strokes.push(...selected);
      } else {
        selected.forEach((p, i) => strokes.push(p, selected[(i + 1) % selected.length]));
        fill.push(selected[0], selected[1], selected[2]);
        if (selected.length === 4) fill.push(selected[0], selected[2], selected[3]);
      }
    }
    this.dot.count = n;
    this.dot.visible = n > 0 && !selecting;
    if (n) {
      for (const [attribute, size] of [
        [this.dot.instanceMatrix, 16],
        [this.dot.instanceColor!, 3],
      ] as const) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, n * size);
        attribute.needsUpdate = true;
      }
    }
    this.highlight.visible = !!strokes.length;
    this.face.visible = !!fill.length;
    if (fill.length) this.positions(this.face, fill);
    if (strokes.length) this.positions(this.highlight, strokes);
  }
  /** A plain press previews its pick. Only release may spend an Undo slot. */
  beginPick(id:number, ray:T.Ray, hit:T.Intersection, mesh:T.Mesh, extend:boolean, parts:readonly T.Mesh[]) {
    const before={selected:this.selected,index:this.index,used:this.used,region:this.region};
    const toggled=this.select(mesh,hit,extend,ray,parts);
    this.draw(mesh);
    if (toggled) return;
    this.start(id,ray,hit,mesh);
    if (this.grab && (before.selected!==this.selected || before.index!==this.index)) this.grab.before=before;
  }
  select(mesh: T.Mesh, hit: T.Intersection, extend = false, ray?:T.Ray, parts:readonly T.Mesh[] = []) {
    if (!this.editing) return false;
    if (this.partKey !== this.d.partKey) this.enter(this.mode);
    const c = this.data();
    if (selecting) {
      const g=this.neighbors();
      const id=this.through && ray && (this.mode==="Vertex" || this.mode==="Edge")
        ? g.through(this.mode,ray,mesh.matrixWorld,i=>this.available(i))
        : g.hit(this.mode as Mode,hit.faceIndex??0,hit.point,mesh.matrixWorld,
            ray ? point=>visibleFrom(ray.origin,point,mesh,parts,t=>this.invisible.has(g.triangle[t])) : undefined);
      if (id<0 || !this.available(id)) return true;
      const add=extend||this.adding;
      if (add || !this.selected.has(id)) {
        const next=new Set(add?this.selected:[]);
        if (next.has(id)) next.delete(id); else next.add(id);
        this.replace(next,add);
      } else this.index=id;
      return add;
    }
    const face = faceAt(c, hit.faceIndex ?? 0);
    if (face < 0) return false;
    let id = face;
    if (this.mode !== "Face") {
      // Search only the front hit face. Distances include nonuniform scaling.
      const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrixWorld));
      let best = Infinity;
      this.list(c).forEach((ids, i) => {
        if (!ids.every((j) => c.faces[face].includes(j))) return;
        const a = points[ids[0]],
          b = points[ids.at(-1)!];
        const p = ids.length === 1 ? a : new T.Line3(a, b).closestPointToPoint(hit.point, true, diff);
        const d = p.distanceToSquared(hit.point);
        if (d < best) {
          id = i;
          best = d;
        }
      });
    }
    if (this.adding || extend) {
      this.choose(id, true);
      return true;
    }
    // A drag beginning on any member moves the entire selection.
    if (!this.selected.has(id)) this.choose(id, false);
    return false;
  }
  start(id: number, ray: T.Ray, hit: T.Intersection, mesh: T.Mesh) {
    if (!this.editing || this.dragging || !this.selected.size) return;
    const data = this.data();
    this.grab = {
      id,
      mesh,
      part: this.d.part,
      data,
      preview: structuredClone(data),
      slots: this.group(data),
      plane: new T.Plane().setFromNormalAndCoplanarPoint(ray.direction, hit.point),
      start: hit.point.clone(),
      travel: precision.enabled ? [new Travel(),new Travel(),new Travel()] : undefined,
      inverse: mesh.matrixWorld.clone().invert(),
    };
    this.grab.tool = this.toolDrag(ray, hit, mesh, data);
  }
  /** A drag on the face a tool was just used on sets that tool's distance: along the face's own direction, or towards its middle. */
  private toolDrag(ray: T.Ray, hit: T.Intersection, mesh: T.Mesh, data: Cage): Grab["tool"] {
    const op = this.tool;
    if (!op) return;
    const face = data.faces[this.index] ?? data.faces[0], at = face.map((i) => v(data.points[i]).applyMatrix4(mesh.matrixWorld));
    const mm = new T.Vector3().setFromMatrixColumn(mesh.matrixWorld, 1).length() / this.d.part.height;
    const from = op[distances[op[0]]!] as number, tool = (read: (off: T.Vector3) => number) => ({ from, amount: from, read });
    if (op[0] === "Extrude") {
      const out = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize();
      // What is seen of that direction. Straight at the eye, up on the screen stands for out.
      out.addScaledVector(ray.direction, -out.dot(ray.direction));
      const seen = selecting && out.lengthSq()<.02 ? 1 : Math.max(0.1, out.lengthSq());
      if (out.lengthSq() < 0.02) out.set(0, 1, 0);
      return tool((off) => off.dot(out) / seen / mm);
    }
    const centre = at.reduce((s, p) => s.add(p), new T.Vector3()).divideScalar(at.length);
    const flat = (p: T.Vector3) => p.sub(centre).addScaledVector(ray.direction, -p.dot(ray.direction)).length();
    const start = flat(hit.point.clone());
    return tool((off) => (start - flat(hit.point.clone().add(off))) / mm);
  }
  get dragging() {
    return !!(this.grab || this.box);
  }
  active(id: number) {
    return this.grab?.id === id || this.box?.id===id;
  }
  move(id: number, ray: T.Ray, fine: boolean) {
    if (this.box?.id===id) {
      this.overlay?.rectangle(this.box.rect.move(ray));
      return;
    }
    const g = this.grab;
    if (!g || g.id !== id || g.part !== this.d.part) return;
    if (!ray.intersectPlane(g.plane, diff)) return;
    const p = this.d.part;
    diff.sub(g.start);
    if (g.tool) {
      const amount = T.MathUtils.clamp(g.tool.from + (g.travel ? g.travel[0].step(g.tool.read(diff),fine,1) : Math.round(g.tool.read(diff) * (fine ? 0.2 : 1))), 1, 100), op = this.tool;
      if (!op || amount === g.tool.amount) return;
      try {
        const data = this.region?.part===p ? reshapeRegion({...this.region.spec,amount}) :
          cage(p.shape,[...p.edits!.slice(0,-1),this.withDistance(op,amount)]);
        g.tool.amount = amount;
        this.preview(g.mesh, data);
        this.overlay?.measure(amount,g.start.clone().add(diff));
      } catch { /* It stops where the tool can go no farther. */ }
      return;
    }
    const a = g.inverse.elements;
    const delta = [0, 1, 2].map((i) => {
      const mm = [p.width, p.height, p.depth][i];
      const raw = (diff.x * a[i] + diff.y * a[4 + i] + diff.z * a[8 + i]) * mm;
      if(g.travel)return Math.round(g.travel[i].step(raw,fine,this.snap,.1)*1000/mm)||0;
      const grid = fine ? 0.1 : this.snap;
      return Math.round((Math.round((raw * (fine ? 0.1 : 1)) / grid) * grid * 1000) / mm) || 0;
    }) as Point;
    if (g.delta?.every((n, i) => n === delta[i])) return;
    g.delta = delta;
    g.step = this.movement(delta, g.slots);
    const data = g.preview;
    for (const i of g.slots) delta.forEach((n, k) => (data.points[i][k] = g.data.points[i][k] + n));
    try {
      validateCage(data);
    } catch {
      return;
    }
    this.preview(g.mesh, data);
  }
  end(id?: number, cancel = false) {
    if (this.box && (id===undefined || id===this.box.id)) return this.finishBox(cancel);
    const g = this.grab;
    if (!g || (id !== undefined && g.id !== id)) return;
    const {selected,index}=this;
    this.clearDrag();
    if (g.tool) {
      if (!cancel && g.part === this.d.part && g.tool.amount !== g.tool.from) {
        try { this.setDistance(g.tool.amount); }
        catch(e) { this.warn((e as Error).message); }
      }
    } else if (!cancel && g.part === this.d.part) {
      try {
        if (g.step && g.delta?.some(Boolean)) this.apply(g.step);
        else if (g.before) this.remember();
        if (g.before) {
          this.replace(selected,false);
          this.index=index;
        }
      } catch (e) {
        this.warn((e as Error).message);
      }
    }
    this.refresh();
  }
  /** The mesh as it stands, in the one step that says it all. Only boxes made of four-sided faces have one. */
  private whole(data: Cage, targets?: Map<number, Point>): Op | undefined {
    if (this.d.part.shape !== "Box" || data.faces.some((f) => f.length !== 4)) return;
    return ["Mesh", data.points.length, ...data.points.flatMap((q, i) => targets?.get(i) ?? q), ...data.faces.flat()];
  }
  private apply(op: Op) {
    const full = (this.d.part.edits?.length ?? 0) >= maxSteps ? this.whole(this.data()) : undefined;
    const edit=(_:unknown,p:Part) => {
      // The steps so far become one, and the work goes on.
      if (full) p.edits = [full];
      if ((p.edits?.length ?? 0) >= maxSteps) throw Error("This part has 48 edits. Undo or start another part.");
      (p.edits ??= []).push(op);
    };
    this.d.change(edit);
  }
  actions(add: (row: UiAction) => void, notify: () => void, wrist = () => false) {
    const d = this.d;
    const show = () => supported(d.part);
    const button = (key: string, name: string | (() => string), act: () => void, visible = () => this.editing) => {
      add({
        id: "fg-studio-mesh-" + key,
        label: name,
        hidden: () => !visible(),
        act: () => {
          // Controls can dispatch after the selection or its locks changed.
          if (selecting && (this.dragging || !visible())) return;
          try {
            act();
            this.refresh();
          } catch (e) {
            this.warn((e as Error).message);
          }
        },
      });
    };
    button(
      "box",
      "Add editable box",
      () => {
        d.add("Box");
        this.enter("Face");
      },
      () => !show(),
    );
    button(
      "plane",
      "Add editable plane",
      () => {
        d.add("Plane");
        this.enter("Face");
      },
      () => !show(),
    );
    for (const mode of ["Object", "Face", "Edge", "Vertex"] as const) {
      add({
        id: "fg-studio-mesh-" + mode,
        label: selecting && mode==="Vertex" ? "Point" : mode,
        hidden: () => !show(),
        act: () => {
          if (selecting && (this.dragging || this.mode===mode)) return;
          if (selecting) this.remember();
          this.enter(mode);
          this.refresh();
        },
        on: () => this.mode === mode,
      });
    }
    const clear = () => !this.invisible.size && !this.locked.size;
    if (selecting) {
      let open=false;
      const menu = () => this.editing && (!wrist() || open);
      add({id:"fg-studio-mesh-select-menu", label:()=>open?"Close selection":"Select and view ›",
        hidden:()=>!this.editing || !wrist(), on:()=>open, act:()=>{open=!open;notify();}});
      add({id:"fg-studio-mesh-select-status", kind:"line", label:()=>wrist()?this.selectionLabel:this.boxing?"Drag across the model.":"Shift-click to add or remove.",
        hidden:()=>!this.editing, act(){}});
      const row=(action:SelectCommand["action"],label:string|(()=>string),visible=()=>true,on?:()=>boolean)=>{
        add({id:"fg-studio-mesh-select-"+action,label,hidden:()=>!menu() || !visible(),on,
          act:()=>{
            if (this.dragging) return;
            try {
              if (action==="box") {this.armed=!this.armed;this.refresh();}
              else this.command({action});
            } catch(e) {this.warn((e as Error).message);}
          }});
      };
      row("box",()=>this.armed?"Cancel box":"Box select",undefined,()=>this.armed);
      for (const op of choices) row(op,op[0].toUpperCase()+op.slice(1),()=>!["loop","ring"].includes(op)||this.mode==="Edge");
      row("wire","Wireframe",undefined,()=>this.wireOn);
      row("through","See through",undefined,()=>this.through);
      row("hide","Hide selected",()=>!!this.selected.size);
      row("show","Show all",()=>!!this.invisible.size);
      row("lock","Lock selected",()=>!!this.selected.size);
      row("unlock","Unlock all",()=>!!this.locked.size);
      row("separate",()=>this.separate?"Separate faces":"Joined faces",()=>this.mode==="Face",()=>this.separate);
      for (const action of ["turn","scale"] as const) {
        const turn=action==="turn";
        add(studioNumber({id:"fg-studio-mesh-"+action,label:turn?"Turn by":"Scale to",
          hidden:()=>wrist()||!this.editing||!this.selected.size||this.group(this.data()).length<2},
          turn?-180:1,turn?180:1000,turn?"°":"%",()=>turn?0:100,
          n=>{try {this.command({action,value:turn?n:n/100});} catch(e){this.warn((e as Error).message);}},
          {relative:true,target:()=>this.picked}));
      }
    }
    button(
      "next",
      () => (this.editing ? this.mode + " " + (this.index + 1) + " / " + this.list().length + " ›" : "Select"),
      () => {
        const count=this.list().length;
        for(let i=1;i<=count;i++){
          const next=(this.index+i)%count;
          if (selecting && !this.available(next)) continue;
          if (selecting) this.remember();
          this.choose(next,this.adding);
          return;
        }
      },
    );
    add({
      id: "fg-studio-mesh-multi",
      label: () => (this.adding ? "Finish selecting · " + this.selected.size : "Select more"),
      on: () => this.adding,
      hidden: () => !this.editing,
      act: () => {
        if (selecting && (this.dragging || !this.editing)) return;
        if (selecting) this.remember();
        this.adding = !this.adding;
        this.refresh();
      },
    });
    const multiple = () => this.editing && this.selected.size > 1;
    button(
      "single",
      () => "Keep last · " + this.selected.size + " selected",
      () => {
        if (selecting) this.replace(new Set([this.index]));
        else this.choose(this.index, false);
        this.adding = false;
      },
      multiple,
    );
    for (const target of [0, 1] as const)
      button(
        target ? "last" : "merge",
        target ? "Merge at last" : "Merge",
        () => {
          const ids = this.group(this.data());
          const result = cage(d.part.shape, [...(d.part.edits ?? []), ["Merge", target, ...ids]]);
          const points = this.data().points;
          const at = target
            ? points[ids.at(-1)!]
            : [0, 1, 2].map((k) => Math.round(ids.reduce((sum, i) => sum + points[i][k], 0) / ids.length));
          const merged = result.points.findIndex((p) => p.every((n, k) => n === at[k]));
          this.apply(["Merge", target, ...ids]);
          this.enter("Vertex");
          this.choose(merged, false);
        },
        () => multiple() && clear() && this.mode === "Vertex",
      );
    add(studioNumber({id:"fg-studio-mesh-step",label:"Distance",hidden:()=>!this.editing},
      1,100," mm",()=>this.amount,mm=>{
        if (this.dragging) return;
        try { this.setDistance(mm); }
        catch (error) { this.warn((error as Error).message); }
        notify();
      },{reset:()=>this.editing ? this.fitting : 15,target:()=>this.picked + "/" + this.distanceOperation}));
    add({
      id: "fg-studio-mesh-tool", kind: "line", hidden: () => wrist() || !this.tool,
      label: () => (toolNames[this.tool?.[0] ?? "Move"] ?? this.tool?.[0] ?? "") + " · Drag the face, or type a distance.",
      act() {},
    });
    // The exact place of what is picked, where a hand isn't exact enough. Measured like the parts: from the middle of the stand.
    for (const [k, name] of ["X", "Y", "Z"].entries()) {
      const place = () => {
        const p = d.part, [x, y, z] = this.middle(this.group(this.data())), a = (p.yaw * Math.PI) / 180;
        return [p.x + x * Math.cos(a) + z * Math.sin(a), p.y + y, p.z + z * Math.cos(a) - x * Math.sin(a)][k];
      };
      add(studioNumber({ id: "fg-studio-mesh-at-" + name.toLowerCase(), label: "Position " + name, hidden: () => !this.editing || !this.selected.size }, -4000, 4000, " mm",
        () => this.editing && this.selected.size ? Math.round(place()) : 0,
        (mm) => {
          try {
            const by = mm - place(), p = d.part, a = (p.yaw * Math.PI) / 180;
            const local = [[by * Math.cos(a), 0, by * Math.sin(a)], [0, by, 0], [-by * Math.sin(a), 0, by * Math.cos(a)]][k];
            const size = [p.width, p.height, p.depth], delta = local.map((n, i) => Math.round((n * 1000) / size[i]) || 0) as Point;
            if (delta.some(Boolean)) this.apply(this.movement(delta, this.group(this.data())));
            this.refresh();
          } catch (error) { this.warn((error as Error).message); }
        }, { target: () => this.picked }));
    }
    const axis = () => ["X", "Y", "Z"][this.axis];
    button(
      "axis",
      () => "Local axis · " + axis(),
      () => {
        this.axis = (this.axis + 1) % 3;
      },
    );
    const offset = (mm: number) => {
      if (!this.selected.size) throw Error("Choose something first.");
      const delta: Point = [0, 0, 0];
      const span = [d.part.width, d.part.height, d.part.depth][this.axis];
      delta[this.axis] = Math.sign(mm) * Math.round((Math.abs(mm) * 1000) / span);
      if (!delta[this.axis]) throw Error("Move farther for a part this large.");
      this.apply(this.movement(delta, this.group(this.data())));
    };
    if(!precision.enabled)for (const dir of [-1, 1])
      button(dir > 0 ? "plus" : "minus", () => (dir > 0 ? "+ " : "− ") + axis(), () => offset(dir * this.amount),()=>this.editing && !!this.selected.size);
    const hidden = () => wrist() || !this.editing || !this.selected.size;
    add(studioChoice({id:"fg-studio-mesh-direction",label:"Local axis",hidden},
      ["X","Y","Z"], () => this.axis, n => { this.axis = n; notify(); }, true));
    add(studioNumber({id:"fg-studio-mesh-offset",label:"Move by",hidden:()=>!this.editing || !this.selected.size || (!precision.enabled && wrist())}, -100, 100, " mm", () => 0,
      mm => {
        try { offset(mm); this.refresh(); }
        catch (error) { this.warn((error as Error).message); }
      }, {relative:true, target:()=>[this.axis,this.picked].join(",")}));
    const snaps = [1,5,10];
    add(studioChoice({id:"fg-studio-mesh-grid",label:"Drag snap",hidden},
      snaps.map(n => n+" mm"), () => snaps.indexOf(this.snap), i => { this.snap = snaps[i]; notify(); }, true));
    button(
      "snap",
      () => "Drag snap · " + this.snap + " mm",
      () => {
        this.snap = this.snap === 1 ? 5 : this.snap === 5 ? 10 : 1;
      },
    );
    if (furniture) button(
      "chamfer", () => "Bevel all edges · " + this.amount + " mm",
      () => this.use(["Chamfer", this.next("Chamfer"), d.part.width, d.part.height, d.part.depth]),
      () => this.editing && clear() && d.part.shape === "Box" && !d.part.edits,
    );
    const face = () => this.editing && this.mode === "Face" && clear() && this.selected.size===1;
    for (const kind of ["Extrude", "Inset", "Bevel"] as const)
      button(
        kind,
        kind,
        () => {
          if (selecting && kind!=="Bevel") return this.useFaces(kind,this.next(kind));
          this.use([kind, this.index, this.next(kind), d.part.width, d.part.height, d.part.depth]);
        },
        () => selecting && kind!=="Bevel" ? this.editing && clear() && this.mode==="Face" && !!this.selected.size : face() && (kind !== "Bevel" || this.data().faces.length > 1),
      );
    button(
      "cut",
      "Loop cut",
      () => this.apply(["Cut", this.index]),
      () => this.editing && this.mode === "Edge" && clear() && this.selected.size===1,
    );
    button("flip", "Flip normal", () => this.apply(["Flip", this.index]), face);
    button(
      "delete",
      "Delete face",
      () => {
        this.apply(["Delete", this.index]);
        this.index = 0;
      },
      () => face() && this.data().faces.length > 1,
    );
    button(
      "reset",
      "Reset mesh",
      () => {
        d.change((_, p) => {
          delete p.edits;
        });
        this.enter("Object");
      },
      () => clear() && !d.part.recipe && !!d.part.edits,
    );
  }
}
