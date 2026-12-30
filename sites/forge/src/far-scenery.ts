import { Vector3, MathUtils } from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import type { Entry } from "./library.js";
import type { Backdrop } from "./voxel/studio.js";
import type { Operation, Subject } from "./transform-handles.js";
import { sliderStep, sliderText } from "./slider-steps.js";

type Shelf = {
  rows(): Entry[];
  name(row: Entry): string;
  image(row: Entry): HTMLCanvasElement;
  use(row: Entry, current: () => boolean): Promise<void>;
};
const count = 3;

// The saved origin is a point in the small model. Moving the model right moves
// that origin left. The grips are aligned with the rotated model's own axes.
export function moved(v: Backdrop, op: Operation, delta: number, scale: number): Backdrop {
  if (op === "turn") return { ...v, yaw: MathUtils.euclideanModulo(v.yaw + delta, 360) };
  if (op === "size") return { ...v, scale: MathUtils.clamp(Math.round(v.scale * delta), 4, 12) };
  const [min,max] = op === "y" ? [-8000,24000] : [-16000,16000];
  return { ...v, [op]: MathUtils.clamp(v[op] - Math.round(delta / scale), min, max) };
}

export class FarScenery {
  shelf?: Shelf;
  moving = false;
  private selection?: { value: Backdrop; root: string | null; subject: Subject };
  private page?: Entry[];
  private start = 0;

  close() {
    this.page = undefined;
    this.moving = false;
    this.selection = undefined;
  }

  private async change(f: Forge, next?: Backdrop) {
    if (!f.ready || f.playing) return;
    const s = { ...f.blockout.state };
    if (next) s.backdrop = next;
    else delete s.backdrop;
    try { await f.change(s); }
    catch (e) { f.refuse((e as Error).message); }
  }

  // Let the normal pointer, touch and trigger paths own capture and cancellation.
  sync(f: Forge, covered: boolean) {
    const v = f.blockout.state.backdrop, camera = f.editorCamera;
    if (!this.moving || !v || !camera || !f.view.active || f.panel !== "lighting" || f.playing || f.blockout.tool) {
      if (this.moving) this.close();
      if (f.handles.source?.heightDot && camera) f.handles.show(undefined,camera,f.inXR);
      return false;
    }
    const h = f.handles;
    if (covered || f.transitioning || f.team?.active || f.stream || (!f.ready && !h.dragging)) {
      h.show(undefined,camera,f.inXR);
      return true;
    }
    if (this.selection?.value !== v || this.selection.root !== f.root) {
      const r = f.recipe(), root = f.root, yaw = v.yaw * Math.PI / 180;
      const scale = v.scale * (v.fit ? r.boundsMm[3]/32000 : 1);
      const current = () => f.root === root && f.blockout.state.backdrop === v;
      const restore = () => { if (current()) f.skybox.place(r,v); };
      const subject: Subject = {
        parent:f.group, center:new Vector3(0,r.terrain.baseMm/1000,0),
        extent:new Vector3(), yaw, basis:yaw, axes:"xyzr", heightDot:true, step:50, angle:1,
        preview(op,d) { if (current()) f.skybox.place(r,moved(v,op,d,scale)); },
        restore,
        commit:(op,d)=>{
          restore();
          if (!current() || !this.moving || f.panel !== "lighting" || !f.view.active) return;
          const next = moved(v,op,d,scale);
          if (next.yaw !== v.yaw || next.x !== v.x || next.y !== v.y || next.z !== v.z)
            void this.change(f,next);
        },
      };
      this.selection = { value:v, root, subject };
    }
    h.show(this.selection.subject,camera,f.inXR);
    return true;
  }

  controls(f: Forge, add: (row: UiAction) => void, update: () => void) {
    const value = () => f.blockout.state.backdrop;
    const absent = () => !value();
    const list = () => this.page ?? [];
    const tile = (i:number) => list()[this.start+i];
    add({ id:"fg-far-use", icon:"folder", label:()=>this.page?"Close world list":"Use one of my worlds",
      hidden:()=>!this.shelf, act:()=>{
        if (this.page) this.page=undefined;
        else {
          this.start=0;
          this.page=this.shelf?.rows();
        }
        update();
      } });
    add({ id:"fg-far-help", kind:"line", hidden:()=>!this.page,
      label:()=>list().length?"Choose a 64 m world. A copy stays here.":"Save a 64 m world in My Worlds first.", act(){} });
    for (let i=0;i<count;i++) add({ id:"fg-far-tile-"+i, kind:"tile", hidden:()=>!tile(i),
      picture:()=>tile(i)?this.shelf!.image(tile(i)):null, label:()=>tile(i)?this.shelf!.name(tile(i)):"",
      act:async()=>{
        const row=tile(i);
        if (!row || !this.shelf) return;
        const page = this.page;
        await this.shelf.use(row, () => this.page === page && tile(i) === row);
      } });
    for (const back of [true,false]) add({id:back?"fg-far-back":"fg-far-more",label:back?"Previous worlds":"More worlds",
      hidden:()=>!this.page || (back?this.start===0:this.start+count>=list().length),
      act:()=>{this.start+=back?-count:count;update();}});
    add({ id:"fg-far-move", icon:"pin", hidden:absent, label:()=>this.moving?"Done moving":"Move on the table",
      on:()=>this.moving, act:()=>{
        if (!f.ready || !value() || f.playing) return;
        if (f.stream || f.team?.active) return f.refuse("Use a full copy outside co-op to move scenery.");
        if (this.moving) this.close();
        else {
          const start = () => {
            if (!f.view.active || !value()) return;
            f.setMode("off");
            f.panel="lighting";
            this.moving=true;
            update();
          };
          if (f.view.active) start();
          else f.toggleView(true,undefined,false,start);
        }
        update();
      } });
    add({id:"fg-far-hint",kind:"line",hidden:()=>absent()||!this.moving,
      label:"Drag the ring to turn, the green dot to lift, or an arrow to shift.",act(){}});
    sliderStep.set("fg-far-size",1);
    sliderText.set("fg-far-size",n=>(n+4)+"×");
    add({ id:"fg-far-size", kind:"slider", label:"Distance and size", hidden:absent,
      slider:{value:()=>(value()?.scale??4)-4,max:()=>8,text:()=>(value()?.scale??4)+"×"},
      act:t=>{
        const v=value(), scale=Number(t)+4;
        if (v && t && Number.isInteger(scale) && scale>=4 && scale<=12 && scale!==v.scale)
          return this.change(f,{...v,scale});
      } });
    add({id:"fg-far-clear",icon:"close",hidden:absent,label:"Remove far scenery",
      act:()=>{if (value()) return this.change(f);}});
  }
}
