import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import { cage, elements, type Op } from "./studio-cage.js";
import { placesOf, setPlaces } from "./mesh/places.js";
import { openMesh, saveMesh } from "./studio-mesh-data.js";
import { standPart } from "./studio-mesh.js";
import { decodeDraft, finishOf, limit, type Draft, type Part } from "./studio-model.js";
import { sliderStep } from "./slider-steps.js";

declare const __studioRepeat: boolean;
export const repeatEnabled = () => typeof __studioRepeat !== "undefined" && __studioRepeat;
type Axis = "x" | "y" | "z";
type Pattern =
  | { mode: "row"; axis: Axis; step: number; copies: number }
  | { mode: "mirror"; axis: "x" | "z" };

/** The saved mesh the other way round in its own x, with every face still looking out. */
function mirrored(p: Part) {
  const own = finishOf(p), m = openMesh(p.mesh!, own);
  m.points = m.points.map(v => v && [-v[0] || 0, v[1], v[2]]);
  m.faces = m.faces.map(f => {
    if (!f) return f;
    const at = placesOf(f.v), v = [...f.v].reverse();
    if (at) setPlaces(v, v.flatMap((_, i) => at.slice(2 * (v.length - 1 - i), 2 * (v.length - i))));
    return { ...f, v };
  });
  return saveMesh(m, own, p.mesh!.size).mesh;
}

// Reflect in local X, then turn the stock to match the selected world axis.
// Keep the actual edited shape, not just the location of the part's centre.
function reflect(p: Part, axis: "x" | "z") {
  p[axis] = -p[axis] || 0;
  p.yaw = ((axis === "x" ? 360 : 540) - p.yaw) % 360;
  if (p.stamp) {
    p.stamp[1] *= -1;
    if (p.stamp[4] >= 0) p.stamp[4] = (3600-p.stamp[4])%3600;
  }
  // The mirror image of a turn: the same round x, the other way round y and z.
  if (p.tilt) p.tilt = [p.tilt[0], -p.tilt[1] || 0, -p.tilt[2] || 0];
  if (p.nudge) p.nudge = p.nudge.map((n, i) => i === (axis === "x" ? 0 : 2) ? -n || 0 : n) as Part["nudge"];
  if (p.mesh) p.mesh = mirrored(p);
  if (!p.edits) return;
  const base: Op[] = p.edits[0][0] === "Chamfer" ? [p.edits[0]] : [];
  const moves = p.edits.slice(base.length);
  if (!moves.length) return;
  // Symmetric stock retains the bevel and numbered selections.
  if (moves.every(op => ["Move","Face","Edge","Vertex"].includes(op[0]))) {
    const source = cage(p.shape,base);
    const pair = source.points.map(([x,y,z]) =>
      source.points.findIndex(([a,b,c]) => a === -x && b === y && c === z));
    p.edits = [...base, ...moves.map((op): Op => {
      if (op[0] === "Move")
        return ["Move",-op[1],op[2],op[3],...(op.slice(4) as number[]).map(i => pair[i])];
      if (op[0] === "Face" || op[0] === "Edge" || op[0] === "Vertex") {
        const ids = elements(source,op[0])[op[1]].map(i => pair[i]);
        return ids.length === 1 ? ["Vertex",ids[0],-op[2],op[3],op[4]] : ["Move",-op[2],op[3],op[4],...ids];
      }
      throw Error("Select a different part to mirror.");
    })];
    return;
  }
  // Preserve each quad's diagonal while reversing its winding.
  const {points,faces} = cage(p.shape,p.edits);
  if (p.shape !== "Box" || faces.some(f => f.length !== 4))
    throw Error("Mirror needs a box, bevel or quad mesh. Try Repeat instead.");
  p.edits = [["Mesh",points.length,...points.flatMap(([x,y,z]) => [-x,y,z]),...faces.flatMap(([a,b,c,d]) => [a,d,c,b])]];
}

// Make a checked candidate without touching the live model or its undo stack.
export function copies(d: Draft, pattern: Pattern) {
  const selected = d.members;
  const count = pattern.mode === "row" ? pattern.copies : 1;
  if (pattern.mode === "row" && (!Number.isInteger(count) || count < 1 ||
      !Number.isInteger(pattern.step) || !pattern.step)) throw Error("Choose a whole number of copies and a spacing.");
  if (d.model.parts.length + count*selected.length > limit) throw Error("Too many parts. Choose fewer copies.");
  if (selected.some(p => p.recipe)) throw Error("Expand live solids before making a row or mirror.");
  const next = structuredClone(d.model);
  let index = d.index;
  for (let i=1;i<=count;i++) {
    const groups = new Map<number,number>();
    for (const source of selected) {
      const p = structuredClone(source);
      p.id = next.next++;
      // Preserve enclosing parents, but give each new group its own subtree.
      p.path?.forEach((id,j,path) => {
        if (j+1 < d.selection.depth) return;
        if (!groups.has(id)) groups.set(id,next.next++);
        path[j] = groups.get(id)!;
      });
      if (pattern.mode === "row") p[pattern.axis] += i * pattern.step;
      else reflect(p,pattern.axis);
      if (d.part === source) index = next.parts.length;
      next.parts.push(p);
    }
  }
  return { model: decodeDraft(JSON.stringify(next)), index, source: d.model, anchor: d.part, depth: d.selection.depth };
}

const directions = [
  ["x",1,"Right"], ["x",-1,"Left"], ["z",1,"Front"], ["z",-1,"Back"], ["y",1,"Up"], ["y",-1,"Down"],
] as const;

export class RepeatTool {
  private direction = 0;
  private count = 1;
  private gap = 0;
  private mode?: Pattern["mode"];
  private pending?: ReturnType<typeof copies>;
  private material = new T.MeshBasicMaterial({color:0x79e2dc,transparent:true,opacity:.55,depthWrite:false});
  private preview = new T.Group();
  private issue = "";
  get active() { return !!this.mode; }
  constructor(private d: Draft) { this.preview.name = "studio-repeat-preview"; }

  clear() {
    this.mode = this.pending = undefined;
    this.preview.removeFromParent();
    this.preview.clear();
  }
  dispose() { this.clear(); this.material.dispose(); }

  // Ghosts share the visible stock geometry. They cannot be picked, placed,
  // saved or exported. Refit only the turntable while the row is visible.
  draw(group: T.Group, meshes: T.Mesh[], bounds: T.Box3) {
    if (!this.mode) return;
    this.pending = undefined;
    this.preview.clear();
    const d = this.d, source = d.members.map(p => meshes[d.model.parts.indexOf(p)]);
    const box = new T.Box3(), part = new T.Box3();
    for (const m of source) box.union(part.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix));
    const [axis,sign] = directions[this.direction];
    const span = Math.max(1,Math.ceil(box.getSize(new T.Vector3())[axis]*1000-.0001));
    const pattern: Pattern = this.mode === "mirror" ?
      {mode:"mirror",axis:this.direction ? "z" : "x"} :
      {mode:"row",axis,step:sign*(span+this.gap),copies:this.count};
    try {
      this.pending = copies(d,pattern);
      this.issue = "";
    } catch (error) {
      this.issue = (error as Error).message;
      return;
    }
    group.add(this.preview);
    this.pending.model.parts.slice(d.model.parts.length).forEach((p,i) => {
      const origin = source[i%source.length];
      const m = new T.Mesh(origin.geometry,this.material);
      standPart(m, p);
      if (pattern.mode === "mirror") { m.scale.x *= -1; m.updateMatrix(); }
      m.raycast = () => {};
      bounds.union(part.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix));
      this.preview.add(m);
    });
  }

  actions(add: (row: UiAction) => void, editing: () => boolean, redraw: () => void, commit: () => void) {
    const d = this.d;
    const row = (a: UiAction) => add({...a,id:"fg-studio-group-repeat-"+a.id});
    const start = (mode: Pattern["mode"]) => {
      this.direction = this.gap = 0;
      this.mode = mode;
      this.count = 1;
      redraw();
    };
    const unavailable = () => this.active || editing() || !d.selection.depth;
    row({id:"row",label:"Repeat",hidden:unavailable,act:()=>start("row")});
    row({id:"mirror",label:"Mirror",hidden:unavailable,act:()=>start("mirror")});
    row({id:"direction",hidden:()=>!this.active,
      label:()=>this.mode==="row" ? "Direction · "+directions[this.direction][2] :
        this.direction ? "Mirror front to back" : "Mirror left to right",
      act:()=>{ this.direction=(this.direction+1)%(this.mode==="row"?directions.length:2); redraw(); }});
    for (const id of ["copies","gap"] as const) {
      sliderStep.set("fg-studio-group-repeat-"+id,1);
      const max = id === "copies" ? 11 : 500;
      row({id,kind:"slider",label:id==="copies"?"New copies":"Gap",hidden:()=>this.mode!=="row",
        slider:{max:()=>max,value:()=>id==="copies"?this.count-1:this.gap,
          text:()=>id==="copies"?String(this.count):this.gap+" mm"},
        act:value=>{
          const n=Number(value);
          if(!Number.isInteger(n)||n<0||n>max)return;
          if(id==="copies")this.count=n+1;else this.gap=n;
          redraw();
        }});
    }
    row({id:"issue",kind:"line",label:()=>this.issue,hidden:()=>!this.active||!this.issue,act(){}});
    row({id:"apply",label:()=>this.mode==="mirror"?"Add mirror":this.count===1?"Add copy":"Add "+this.count+" copies",
      hidden:()=>!this.pending,act:()=>{
        const result = this.pending;
        if (!result) return;
        if (result.source !== d.model || result.anchor !== d.part || result.depth !== d.selection.depth) return commit();
        d.change(model=>{ Object.assign(model,result.model); return result.index; });
        d.selection.marked=[];
        commit();
      }});
    row({id:"cancel",label:"Cancel preview",hidden:()=>!this.active,act:commit});
  }
}
