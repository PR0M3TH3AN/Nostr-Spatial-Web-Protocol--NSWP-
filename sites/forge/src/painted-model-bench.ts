// The optional import bench borrows the Studio turntable. Its item and edit
// history never enter the lantern draft or a saved world.
import { MODEL_BUDGET } from "@nswp/core";
import { publishItem, worldSigner } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import { account } from "./cloud.js";
import type { Forge } from "./forge.js";
import { Workbench } from "./studio-bench.js";
import { paintedControls } from "./studio-painted-controls.js";
import { cleanName, fileName } from "./studio-names.js";
import type { PaintedModel } from "./painted-model.js";

declare const __paintedModels: boolean;
const palette = { Ivory:0xffecbb, Gold:0xd69238, Red:0xad3425, Sea:0x25858a, Ink:0x192633 };
const axes = ["x","y","z"] as const;
type Review = { who:string; revision:number; title:string; item:Awaited<ReturnType<PaintedModel["item"]>> };

export class PaintedBench extends Workbench {
  private model?: PaintedModel;
  private title = "";
  private savedCopy?: { revision:number; title:string };
  private axis = 1;
  private step = 10;
  brushPointer?:number;
  private painting = false;
  private pointMode = false;
  private ink = palette.Ivory;
  private radius = 3;
  private discarding = false;
  private checked?: Review;
  private opening = 0;
  private status = "";
  constructor(private forge:Forge, private world:WorldKit) { super(forge,world); }

  private get unsaved() {
    return this.model?.dirty && (this.savedCopy?.revision!==this.model.revision || this.savedCopy?.title!==this.title);
  }
  get safeToRefresh() { return !this.unsaved && super.safeToRefresh; }
  // Never offer a transform of a hidden native draft behind an import.
  override get canTransform() { return !this.model && super.canTransform; }
  override get selectionSize() { return this.model ? this.title || "Imported GLB" : super.selectionSize; }
  get editHint() {
    return this.painting ? "Drag on the model to paint · Release to finish" :
      this.pointMode ? "Select a corner · Use Move to adjust it" : "Select a piece · Drag background to turn · Scroll to zoom";
  }
  get importedHistory(): Pick<PaintedBench,"editHint"|"canUndo"|"canRedo"|"stepHistory"> | undefined { return this.model ? this : undefined; }
  get canUndo() { return !this.saving && this.brushPointer===undefined && !!this.model?.canUndo; }
  get canRedo() { return !this.saving && this.brushPointer===undefined && !!this.model?.canRedo; }
  stepHistory(redo:boolean) {
    if (redo?this.canRedo:this.canUndo) { this.model?.history(redo); this.changed(); }
  }
  private changed(words="") {
    this.discarding=false;
    this.checked=undefined;
    this.status=words;
    this.world.controls.add();
  }
  override frame() {
    super.frame();
    const view=this.view, m=this.model;
    if (!view || !this.active) {
      if(this.brushPointer!==undefined)this.release(this.brushPointer,true);
      if(this.saving)this.opening++;
      this.checked=undefined;
      this.discarding=false;
      m?.root.removeFromParent();
      return;
    }
    if (!m) return;
    const group=view.parts.group;
    group.visible=false;
    // Keep the stand's pan, yaw and zoom. Its native furniture might be
    // fitted down to table size. Imported models already have their own fit.
    group.scale.setScalar(this.zoom);
    view.base.scale.set(this.zoom,1,this.zoom);
    view.grid.scale.setScalar(this.zoom);
    if (m.root.parent!==view.root) view.root.add(m.root);
    const pose=m.root;
    pose.matrixAutoUpdate=false;
    group.updateMatrix();
    pose.matrix.compose(pose.position,pose.quaternion,pose.scale).premultiply(group.matrix);
    pose.matrixWorldNeedsUpdate=true;
  }
  override pick(ray:T.Raycaster,id:number,extend=false,fine=false,enter=false) {
    if(!this.model) return super.pick(ray,id,extend,fine,enter);
    if(this.saving || this.brushPointer!==undefined) return true;
    try {
      if (this.painting) {
        if (!this.model.beginStroke(ray,this.ink,this.radius))return false;
        this.brushPointer=id;
      } else if(!this.model.pick(ray,undefined,this.pointMode)) return false;
      this.changed();
    } catch(error) { this.forge.warning((error as Error).message); }
    return true;
  }
  dragPaint(ray:T.Raycaster) {
    if (this.brushPointer===undefined)return;
    try { this.model?.dragStroke(ray); }
    catch(error) {
      this.release(this.brushPointer);
      this.forge.warning((error as Error).message);
    }
  }
  override release(id:number,cancel=false){
    if (this.brushPointer!==id) return super.release(id,cancel);
    this.brushPointer=undefined;
    this.model?.endStroke(cancel);
    this.changed();
  }
  override grab(...args: Parameters<Workbench["grab"]>) {
    if(args[3] && this.brushPointer!==undefined)this.release(this.brushPointer,true);
    return this.model ? false : super.grab(...args);
  }

  private get busyHands(){ return !!this.mesh || this.transform.active || this.edit.dragging || this.view?.parts.group.visible===false; }

  // Same path for an in-memory programmatic GLB and a chosen local file.
  async openModel(file:Blob) {
    return this.loadModel(async()=>file);
  }
  private async loadModel(get:()=>Promise<Blob>) {
    if (this.saving || this.model || !this.active || this.busyHands) throw Error("Finish the current edit first.");

    const ticket=++this.opening;
    this.saving=true;
    this.world.controls.add();
    try {
      const file=await get();
      if (!file.size || file.size>MODEL_BUDGET.bytes) throw Error("Choose a GLB of 2 MB or less.");
      // Gate the import itself. Otherwise the bundler still emits a dormant
      // editing chunk on ordinary builds, even if this bench is eliminated.
      const module=typeof __paintedModels==="undefined" || __paintedModels ? await import("./painted-model.js") : undefined;
      if (!module) throw Error("This build does not include imported model editing.");
      const next=await module.PaintedModel.open(new Uint8Array(await file.arrayBuffer()));
      if (ticket!==this.opening || !this.active || this.world.crossingActive?.() ||
          this.busyHands) {
        next.dispose();
        return;
      }
      this.update(); // invalidate a pending review of the native draft
      this.title=cleanName((file as File).name?.replace(/\.glb$/i,"") ?? "");
      this.model=next;
      this.savedCopy=undefined;
      this.pointMode=this.painting=false;
      this.frame();
      this.changed("Local copy · Select a piece on the stand");
    } finally {
      this.saving=false;
      this.world.controls.add();
    }
  }
  private closeModel() {
    if (!this.model) return;
    if (this.unsaved && !this.discarding) {
      this.changed("Save a copy before closing.");
      this.discarding=true;
      this.world.controls.add();
      return;
    }
    this.model.dispose();
    this.model=undefined;
    if (this.view) this.view.parts.group.visible=true;
    this.changed();
    this.update();
  }
  private async savePrivate() {
    const model=this.model!, signer=worldSigner(), who=account(signer);
    if (!who) throw Error("Sign in to save a private copy.");
    const revision=model.revision, title=this.title, ticket=this.opening;
    this.saving=true;
    this.changed();
    try {
      const bytes=await model.bytes();
      if (ticket!==this.opening || !this.active || model!==this.model || account(worldSigner())!==who ||
          revision!==model.revision || title!==this.title) throw Error("Account or model changed. Save the copy again.");
      const saved=await signer.saveFile({name:fileName(title||"Model"),type:"model/gltf-binary",private:true,bytes});
      if (!saved?.private || saved.size!==bytes.byteLength || account(worldSigner())!==who) {
        this.status="Private save not confirmed.";
        return;
      }
      this.savedCopy={revision,title};
      this.status="Private copy saved · "+saved.name;
    } finally { this.saving=false; this.world.controls.add(); }
  }
  private async save(publicItem:boolean) {
    const m=this.model;
    if (!m || !this.active || this.saving) return;
    const title=this.title, signer=publicItem?worldSigner():undefined, who=signer?account(signer):null, revision=m.revision;
    if (publicItem && (!title || !who)) throw Error(!title?"Name this item first.":"Sign in to publish an item.");
    const review=this.checked;
    this.changed();
    this.saving=true;
    this.world.controls.add();
    try {
      if (publicItem && signer && review) {
        if (review.revision!==revision || review.who!==who || review.title!==title)
          throw Error("Account or model changed. Review the item again.");
        const result=await publishItem(signer,review.item);
        if(!result.ok) throw Error(result.words);
        this.status="Published · "+result.event.id.slice(0,12);
        return;
      }
      if (publicItem) {
        const item=await m.item(title);
        if (this.active && this.model===m && title===this.title && who===account(worldSigner()) && revision===m.revision)
          this.checked={who:who!,revision,title,item};
      } else {
        const bytes=await m.bytes();
        if (!this.active || this.model!==m || revision!==m.revision) return;
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([bytes],{type:"model/gltf-binary"}));
        a.download=fileName((title||"Model")+" edited");
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        this.status="Download requested · "+Math.ceil(bytes.length/1000)+" KB";
      }
    } finally {
      this.saving=false;
      this.world.controls.add();
    }
  }

  override actions(add:(row:UiAction)=>void) {
    if (this.mesh) return super.actions(add);
    const controls=this.world.controls;
    add({ id:"fg-studio-import", kind:"file", label:()=>this.saving?"Opening…":"Open model · GLB",
      hidden:()=>!!this.model || this.forge.inXR,
      act:async(_,file)=>{
        try {
          if (!file) throw Error("Choose a local GLB before entering VR.");
          await this.openModel(file);
        } catch(e) { controls.say((e as Error).message); }
      } });
    add({id:"fg-studio-import-files",label:"Open model from Files",hidden:()=>!!this.model||this.saving,
      act:async()=>{
        try {
          const signer=worldSigner(), who=account(signer);
          if (!who) throw Error("Sign in to open a model from Files.");
          await this.loadModel(async()=>{
            const file=await signer.pickFile();
            if (!file || who!==account(worldSigner())) throw Error("No model opened.");
            if (file.bytes.byteLength>MODEL_BUDGET.bytes) throw Error("Choose a GLB of 2 MB or less.");
            return new File([file.bytes.slice()],file.name,{type:"model/gltf-binary"});
          });
        } catch(e) { controls.say((e as Error).message); }
      }});
    add({id:"fg-studio-example-tidekeeper", label:"Try Tidekeeper", hidden:()=>!!this.model||this.saving,
      act:async()=>{
        try {
          await this.loadModel(async()=>{
            const response=await fetch("/Tidekeeper.glb",{mode:"same-origin",redirect:"error",credentials:"omit"});
            if(!response.ok) throw Error("The example could not be opened.");
            return new File([await response.blob()],"Tidekeeper.glb",{type:"model/gltf-binary"});
          });
          if (this.model && !this.forge.inXR) {
            this.yaw=0;
            this.zoom=1.24;
            this.wheel(0);
          }
        } catch(e) { controls.say((e as Error).message); }
      }});
    super.actions(row=>{
      if (row.id==="fg-studio-zoom") return add(row);
      if (row.id==="fg-studio-orbit") return add({...row,
        hidden:()=>!!this.model && !this.forge.inXR || !!row.hidden?.()});
      add({...row,hidden:()=>!!this.model || !!row.hidden?.(), act:(value,file)=>{
        if (!this.model) return row.act(value,file);
      }});
    });
    const row=(id:string,action:Omit<UiAction,"id">)=>{
      add({...action,id:"fg-studio-import-"+id,hidden:()=>!this.model || !!action.hidden?.(),
        act:async(value,file)=>{
          if(!this.active || !this.model || this.saving || this.brushPointer!==undefined || action.hidden?.())return;
          try { await action.act(value,file); }
          catch(error){ this.checked=undefined; controls.say((error as Error).message); }
          controls.add();
        }});
    };
    const button=(id:string,label:UiAction["label"],run:(m:PaintedModel)=>void,hidden?:()=>boolean)=>
      row(id,{label,hidden,act:()=>{run(this.model!); this.changed();}});
    row("status",{kind:"line",label:()=>this.saving?"Checking model…":this.status||this.model?.label||"",act(){}});
    row("name",{kind:"field",label:()=>this.title?"Name · "+this.title:"Model name",holds:()=>this.title,does:"Name it",
      act:v=>{this.title=cleanName(v??""); this.changed();}});
    // The inspector commits one signed delta per gesture. Wrist and command
    // actions below keep their existing step semantics and the same undo stack.
    paintedControls(row,{
      inXR:()=>this.forge.inXR, painting:()=>this.painting, pointMode:()=>this.pointMode,
      vertexSelected:()=>!!this.model?.vertexSelected,
      axis:()=>this.axis, setAxis:n=>{this.axis=n;},
      yaw:()=>this.yaw, turn:n=>{this.yaw=n; this.wheel(0);},
      radius:()=>this.radius, brush:n=>{this.radius=n;},
      reshape:(axis,mm,scale)=>{this.model!.reshape(axis,mm,scale); this.changed();}
    });
    row("paint",{label:()=>this.painting?"Paint · Tap to stop":"Paint on the model",on:()=>this.painting,
      act:()=>{this.painting=!this.painting; this.pointMode=false; this.model!.selectPiece(); this.changed(this.painting?"Draw on the model. Release to finish.":"");}});
    for(const [name,rgb] of Object.entries(palette)) row("color-"+name.toLowerCase(),{
      kind:"swatch",label:name,color:"#"+rgb.toString(16).padStart(6,"0"),on:()=>this.ink===rgb,
      hidden:()=>!this.painting,act:()=>{this.ink=rgb;this.changed();}});
    button("size",()=>"Brush · "+this.radius+" px",()=>{this.radius=this.radius===3?7:this.radius===7?1:3;},()=>!this.painting);
    const editing=()=>this.painting;
    row("point",{label:()=>this.pointMode?"Select whole pieces":"Edit points",on:()=>this.pointMode,hidden:editing,
      act:()=>{this.pointMode=!this.pointMode;this.model!.selectPiece();this.changed(this.pointMode?"Tap near a corner":"");}});
    button("axis",()=>"Along · "+["Width","Height","Depth"][this.axis],()=>{this.axis=(this.axis+1)%3;},editing);
    button("step",()=>"Move by · "+this.step+" mm",()=>{this.step=this.step===10?50:this.step===50?1:10;},editing);
    for(const dir of [-1,1]) {
      button("move-"+dir,dir>0?"Move +":"Move −",m=>m.reshape(axes[this.axis],dir*this.step),()=>editing()||this.pointMode&&!this.model?.vertexSelected);
      button("scale-"+dir,dir>0?"Stretch 10%":"Shrink 10%",m=>m.reshape(axes[this.axis],0,1+dir*.1),()=>editing()||this.pointMode);
    }
    for(const name of ["Brass","Iron","Porcelain"] as const)
      button(name.toLowerCase(),"Shared finish · "+name,m=>m.finish(name),editing);
    button("undo","Undo",m=>m.history(false),()=>!this.model?.canUndo);
    button("redo","Redo",m=>m.history(true),()=>!this.model?.canRedo);
    row("private",{label:"Save private copy to Files",act:()=>this.savePrivate()});
    row("download",{label:"Download edited GLB",hidden:()=>this.forge.inXR,act:()=>this.save(false)});
    row("review",{kind:"line",label:()=>"Public item · "+Math.ceil((this.checked?.item.files.model.bytes.length??0)/1000)+" KB including images. Anyone can use it.",
      hidden:()=>!this.checked,act(){}});
    row("publish",{label:()=>this.checked?"Publish "+this.checked.title:"Review public item",act:()=>this.save(true)});
    row("cancel",{label:"Cancel publishing",hidden:()=>!this.checked,act:()=>this.changed()});
    row("keep",{label:"Keep editing",hidden:()=>!this.discarding,act:()=>this.changed()});
    row("close",{label:()=>this.discarding?"Discard local edits":"Close imported model",tone:()=>this.discarding?"warn":"normal",
      act:()=>this.closeModel()});
  }
}
