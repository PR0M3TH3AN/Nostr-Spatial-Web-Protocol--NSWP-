import type { Forge } from "../forge.js";
import type { MeshJobs } from "../jobs.js";
import type { Recipe, Stroke } from "./recipe.js";
import { pitches } from "./strokes.js";
import { coarseWriter } from "../coarse-writer.js";
import type { Tile } from "./residency.js";
import { Vector3, type Mesh } from "three";
import { kinds, type Kind } from "../rock-shape.js";
import { RockTool } from "../rock-tool.js";
import { Range } from "./mountain-range.js";
import { Peak } from "./mountain-path.js";
import { MountainDraw } from "./mountain-draw.js";

export type Pass = { pull: number; stroke: Stroke; base: Recipe; peak?: Peak; range?:Range; startY?: number; shown?: Stroke };
export type LandformCommand = {
  pathMm: [number,number][];
  radiusMm: number;
  /**
   * How far apart the ground's points stand that the stroke moves: .5, 1, 2, 4, 8 or 16 m. Choose a coarse one for ridges and
   * slopes, and leave it out only where people walk. The radius is at least four and at most 128 of them.
   */
  detailM?: number;
} & ({ tool:"mountain"; heightMm?:number } | { tool:"wear" } |
     { tool:"rock"; kind:Kind; seed:number; yaw:number; group?:boolean });
type Storm = { pass: Pass; stroke: Stroke };

/** Visit-only controls. Only an ordinary, validated terrain stroke ever
 * reaches history. The live surfaces have no authorship or collision. */
export class Landforms {
  readonly draw = new MountainDraw();
  linked = true;
  private ratio = .4;
  private radius?: number;
  private height?: number;
  private setHeight?: number;
  private pass?: Pass;
  // The expanded strokes are a unit for this visit. Never infer a group
  // from adjacent strokes in an old save, even with consecutive ids.
  private readonly groups=new WeakMap<Stroke,Stroke[]>();
  group(list:Stroke[]){
    if(list.length>1){
      this.groups.set(list[0],list);
      this.groups.set(list.at(-1)!,list);
    }
  }
  stride(history:Stroke[],at:number,redo=false){
    const group=this.groups.get(history[redo?at:at-1]);
    if(!group)return 1;
    const from=redo?at:at-group.length;
    return group.every((s,i)=>s===history[from+i])?group.length:1;
  }
  private waiting?: Storm;
  private storm = false;
  private next = 0;
  readonly costs = { paintMs: 0, transportMs: 0, storms: 0 };

  readonly rocks:RockTool;
  constructor(private readonly f: Forge,refresh:()=>void) {
    this.rocks=new RockTool(f,refresh);
  }
  get mountain() {
    return this.f.form === "mountain" && this.f.mode === "add" && !this.f.volume && this.f.curve !== "level";
  }
  get peak() { return this.pass?.peak; }
  get handStarted() { return this.pass?.startY !== undefined; }
  get live() { return !!this.pass; }
  get hint() {
    if (this.rocks.active) return "Choose a picture and point to place the rock. Use the arrows, ring and gold handle to change it.";
    if (this.mountain) return this.f.inXR ? "Lift your hand for a peak. Sweep sideways for a range." :
      "Hold and turn the wheel to lift. Drag sideways for a range.";
    if (this.f.mode === "erode" && this.f.pattern === "hydraulic") return "Sweep down a slope to wear it away. Undo brings it back.";
  }

  /** Workshop can route its validated, local authoring action here. Same
   * budget, surface contacts, release, history and refusal path as a press.
   * Paths are [x,z] in millimetres. A copy names the same kind and seed. */
  async apply(command:LandformCommand) {
    const f=this.f, {pathMm,radiusMm,tool}=command;
    if (!f.ready || f.playing || f.stream || f.team?.active || f.team?.blocked || !f.view.active)
      throw Error("Finish editing and open the overview first.");
    if(!Array.isArray(pathMm)||!pathMm.length||pathMm.length>(tool==="wear"?32:64) ||
       !Number.isSafeInteger(radiusMm)||radiusMm<250||radiusMm>(tool==="rock"?12000:1000000))
      throw Error("Check the path and brush size.");
    const pitch=command.detailM===undefined ? null : command.detailM*1000;
    if(pitch!==null) {
      if(!coarseWriter.open)throw Error("This Forge can't choose the detail of a stroke yet. Leave out detailM.");
      if(tool!=="mountain")throw Error("Only a mountain takes detailM. Leave it out here.");
      if(f.mapSide<320)throw Error("Coarse detail needs a map of 320 m or more. Leave out detailM.");
      if(!pitches.includes(pitch))throw Error("Choose a detailM of "+pitches.map(p=>p/1000).join(", ")+".");
      if(radiusMm<4*pitch)throw Error("This brush is too small for that detail. Use a radius of "+4*pitch/1000+" m or more, or a finer detailM.");
      if(radiusMm>128*pitch)throw Error("This brush is too wide for that detail. Use a radius of "+128*pitch/1000+" m or less, or a coarser detailM.");
    }
    const points=pathMm.map(([x,z])=>{
      if(!Number.isSafeInteger(x)||!Number.isSafeInteger(z)||Math.max(Math.abs(x),Math.abs(z))>f.blockout.halfExtent)
        throw Error("Choose a place on the map.");
      const y=f.blockout.soil?.(x,z);
      if(y===undefined||!Number.isFinite(y))throw Error("Choose a place on the ground.");
      return new Vector3(x,y,z).multiplyScalar(.001);
    });
    f.askedPitch=pitch;
    let n=0;
    try {
      if(tool==="rock") {
        const {seed,kind,yaw,group}=command;
        if(!kinds.includes(kind)||!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff ||
            !Number.isInteger(yaw)||yaw<0||yaw>=360||(!group&&points.length>1))
          throw Error("Check the rock and its turn.");
        this.rocks.open();
        this.rocks.hold({kind,seed,yaw,radius:radiusMm,x:0,z:0},group);
      } else {
        if(tool==="wear")this.wear();
        else if(tool==="mountain")f.useForm("mountain");
        else throw Error("Choose a brush.");
        f.radiusM=radiusMm/1000;
        if(tool==="mountain" && command.heightMm!==undefined) {
          if(!Number.isSafeInteger(command.heightMm)||command.heightMm<10||command.heightMm>f.heightLimit)
            throw Error("Choose a height within the brush range.");
          f.profile.height=command.heightMm;
          this.linked=false;
        }
        f.note();
      }
      n=tool==="rock"?this.rocks.state.list.length:f.strokes;
      if(!f.begin(points[0],"mouse"))throw Error("Could not start here.");
      try {
        for(const point of points.slice(1))f.extend(point);
        await f.end();
      } catch(e) { f.cancel();throw e; }
    } finally { f.askedPitch=undefined; }
    if((tool==="rock"?this.rocks.state.list.length:f.strokes)<=n)throw Error("Nothing changed.");
  }

  choose() {
    const f = this.f;
    f.radiusM = this.radius ?? (f.mapSide >= 320 ? 24 : 4);
    f.profile.height = this.setHeight = this.height ?? Math.round(f.radiusM*400);
    this.sync();
  }
  /** The desk's existing profile slider also writes profile.height. An
   * explicit height there or on the wrist is an independent height. */
  sync() {
    if (!this.mountain) return;
    const f = this.f;
    if (this.setHeight !== undefined && f.profile.height !== this.setHeight) this.linked = false;
    if (this.linked) f.profile.height = Math.min(f.heightLimit,Math.round(f.radiusM*1000*this.ratio));
    this.setHeight = this.height = f.profile.height;
    this.radius = f.radiusM;
  }
  /** The brush has followed the zoom, its height with it: that is nobody setting a height of their own. */
  followed() {
    if (this.setHeight !== undefined) this.setHeight = this.f.profile.height;
    this.sync();
  }
  toggle() {
    this.linked = !this.linked;
    this.ratio = .4;
    this.sync();
    this.f.note();
  }
  wear() {
    const f = this.f;
    f.panel = "terrain";
    f.setMode("erode");
    f.form = undefined;
    f.pattern = "hydraulic";
    f.paintErosion = true;
    f.strength = 3;
    f.radiusM = f.radii.erode ?? 6;
    Object.assign(f.profile,{curve:"round",height:900,noise:65,scale:3000,core:45});
    f.note();
  }
  begin(stroke: Stroke, base: Recipe, pull: number) {
    if (!stroke.profile || stroke.skin) return;
    if (stroke.op === "add" && stroke.profile.form === "mountain") {
      // Co-op and streamed overlays accept one stroke per proposal.
      const range=stroke.profile.pitchMm && !this.f.team?.active && !this.f.stream ? new Range(stroke,base) : undefined;
      this.pass = {stroke,base,pull,range,peak:new Peak(stroke,this.f.group.scale.x,pull)};
    } else if (stroke.pattern === "hydraulic") {
      this.pass = {stroke,base,pull};
    }
  }
  /** Vertical translation changes only the lift. Aim through the ray
   * origin at press height so the ridge doesn't crawl away on a lift. */
  hand(y: number) {
    const p = this.pass;
    if (!p?.peak) return y;
    p.peak.lift(y);
    return p.startY ??= y;
  }
  rain() {
    const pass = this.pass;
    if (!pass || pass.peak) return;
    const s = pass.stroke;
    this.waiting = {pass,stroke:{...s,pointsMm:s.pointsMm.slice()}};
  }
  private async runoff(jobs: MeshJobs, {pass,stroke}: Storm) {
    this.storm = true;
    this.next = performance.now()+80;
    try {
      const [answer] = await jobs.run(pass.base,["transport"],false,stroke);
      if (this.pass !== pass || !answer?.flow) return;
      this.costs.storms++;
      this.costs.transportMs = Math.max(this.costs.transportMs,answer.fieldMs);
      pass.shown={...stroke,flow:answer.flow};
      this.paint(pass.base,pass.shown);
    } catch {
      // The authoritative transport on release reports any failure.
    } finally {
      this.storm = false;
    }
  }
  private paint(base: Recipe, s: Stroke, range?:Range) {
    const start = performance.now();
    this.draw.show(s.id,base,s,range);
    this.costs.paintMs = Math.max(this.costs.paintMs,performance.now()-start);
  }
  frame(jobs: MeshJobs, meshes: ReadonlyMap<string,Mesh>, brush: Mesh, tiles?: ReadonlyMap<string,Tile>) {
    this.rocks.frame();
    const b = this.f.blockout;
    this.draw.bind(b.terrainMaterial(false));
    this.draw.bind(b.terrainMaterial(true));
    if (!this.pass && this.mountain && brush.visible) {
      const f = this.f;
      this.draw.free?.prime(f.recipe(),{...f.profile,...f.brushTexture(),pitchMm:f.brushPitch},
        Math.round(f.radiusM*1000),brush.position.x,brush.position.z);
    }
    if (this.pass?.peak) this.paint(this.pass.base,this.pass.stroke,this.pass.range);
    if (this.waiting && !this.storm && performance.now() >= this.next) {
      const ask = this.waiting;
      this.waiting = undefined;
      void this.runoff(jobs,ask);
    }
    return this.draw.frame(meshes,tiles,this.f.recipe());
  }
  release() {
    const pass = this.pass;
    if (!pass) return;
    this.pass = this.waiting = undefined;
    const s = pass.stroke;
    if (pass.peak) {
      this.paint(pass.base,s,pass.range);
      // A distant press has reduced strength. Do not write that reduction
      // back into the brush and compound it on the next press.
      const height = Math.min(this.f.heightLimit,Math.round(s.profile!.height/pass.pull));
      if (s.profile!.height !== Math.max(10,Math.round(this.f.brushHeight*pass.pull))) {
        this.height = this.setHeight = this.f.profile.height = height;
        this.ratio = height/s.radiusMm;
      }
    }
    return pass;
  }
  /** Reuse only a worker answer for this exact immutable recipe and path.
   * A later point, a region swap or a pending previous edit means rerun. */
  flow(pass:Pass,r:Recipe,s:Stroke) {
    const shown=pass.shown;
    if(pass.base===r && shown && shown.pointsMm.length===s.pointsMm.length &&
        shown.pointsMm.every((p,i)=>p===s.pointsMm[i]))return shown.flow;
  }
  cancel() {
    if (this.pass) this.draw.hide(this.pass.stroke.id);
    this.pass = this.waiting = undefined;
  }
}
