import { precision } from "./ux-precision.js";
// The optional import bench borrows the Studio turntable. Its item and edit
// history never enter the lantern draft or a saved world.
import { MODEL_BUDGET } from "@nswp/core";
import { publishItem, worldSigner } from "nswp-sdk/three";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import { account } from "./cloud.js";
import type { Forge } from "./forge.js";
import { PaintedWorkbench } from "./mesh-bench-painted.js";
import { paintedControls } from "./studio-painted-controls.js";
import { cleanName, fileName } from "./studio-names.js";
import type { PaintedModel } from "./painted-model.js";
import { publishes } from "./saving-test.js";

declare const __paintedModels: boolean;
const palette = { Ivory:0xffecbb, Gold:0xd69238, Red:0xad3425, Sea:0x25858a, Ink:0x192633 };
const axes = ["x","y","z"] as const;
type Review = { who:string; revision:number; title:string; item:Awaited<ReturnType<PaintedModel["item"]>> };

export class PaintedBench extends PaintedWorkbench {
  protected model?: PaintedModel;
  private title = "";
  private savedCopy?: { revision:number; title:string };
  protected axis = 1;
  private step = 10;
  protected painting = false;
  protected pointMode = false;
  protected ink = palette.Ivory;
  protected radius = 3;
  private discarding = false;
  private checked?: Review;
  private opening = 0;
  private status = "";
  private editVersion = 0;
  constructor(private forge:Forge, private world:WorldKit) { super(forge,world); }

  private get unsaved() {
    return this.model?.dirty && (this.savedCopy?.revision!==this.model.revision || this.savedCopy?.title!==this.title);
  }
  get safeToRefresh() { return !this.unsaved && super.safeToRefresh; }
  // Never offer a transform of a hidden native draft behind an import.
  override get canTransform() { return !this.model && super.canTransform; }
  override get canHandle() { return !this.model && super.canHandle; }
  override get selectionSize() { return this.model ? this.title || "Imported GLB" : super.selectionSize; }
  protected changed(words="") {
    this.discarding=false;
    this.checked=undefined;
    this.status=words;
    this.editVersion++;
    this.world.controls.add();
  }
  override frame() {
    super.frame();
    const view=this.view, m=this.model;
    if (!view || !this.active) {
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
    if (m.root.parent!==view.pivot) view.pivot.add(m.root);
    const pose=m.root;
    pose.matrixAutoUpdate=false;
    group.updateMatrix();
    pose.matrix.compose(pose.position,pose.quaternion,pose.scale).premultiply(group.matrix);
    pose.matrixWorldNeedsUpdate=true;
  }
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
        publishes();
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
      if (row.id==="fg-studio-zoom" || row.id==="fg-studio-orbit") return add({...row,
        hidden:()=>(row.id==="fg-studio-orbit" && !!this.model && !this.forge.inXR) || !!row.hidden?.(),
        act:(value,file)=>{
          if (!this.model || !(this.gestureActive || this.saving)) return row.act(value,file);
        }});
      add({...row,hidden:()=>!!this.model || !!row.hidden?.(), act:(value,file)=>{
        if (!this.model) return row.act(value,file);
      }});
    });
    const row=(id:string,action:Omit<UiAction,"id">)=>{
      add({...action,id:"fg-studio-import-"+id,hidden:()=>!this.model || !!action.hidden?.(),
        act:async(value,file)=>{
          if(!this.active || !this.model || this.saving || this.gestureActive || action.hidden?.())return;
          try { await action.act(value,file); }
          catch(error){ this.checked=undefined; controls.say((error as Error).message); }
          controls.add();
        }});
    };
    const button=(id:string,label:UiAction["label"],run:(m:PaintedModel)=>void,hidden?:()=>boolean)=>
      row(id,{label,hidden,act:()=>{run(this.model!); this.changed();}});
    row("status",{kind:"line",label:()=>this.saving?"Checking model…":this.status||this.model?.label||"",act(){}});
    row("name",{kind:"field",holds:()=>this.title,label:()=>this.forge.inXR && this.title?"Name · "+this.title:"Model name",does:"Name it",
      act:v=>{this.title=cleanName(v??""); this.changed();}});
    // Desk, wrist and command edits commit the same signed delta.
    paintedControls(row,{
      inXR:()=>this.forge.inXR, painting:()=>this.painting, pointMode:()=>this.pointMode,
      vertexSelected:()=>!!this.model?.vertexSelected,
      editVersion:()=>this.editVersion,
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
    if(precision.enabled)for(const [axis,label] of ["X · Width","Y · Height","Z · Depth"].entries()){
      row("axis-"+axis,{label,hidden:()=>!this.forge.inXR||editing(),on:()=>this.axis===axis,
        act:()=>{this.axis=axis;controls.add();}});
    }
    else button("axis",()=>"Along · "+["Width","Height","Depth"][this.axis],()=>{this.axis=(this.axis+1)%3;},editing);
    if(!precision.enabled)button("step",()=>"Move by · "+this.step+" mm",()=>{this.step=this.step===10?50:this.step===50?1:10;},editing);
    if(!precision.enabled)for(const dir of [-1,1]) {
      button("move-"+dir,dir>0?"Move +":"Move −",m=>m.reshape(axes[this.axis],dir*this.step),()=>editing()||this.pointMode&&!this.model?.vertexSelected);
      button("scale-"+dir,dir>0?"Stretch 10%":"Shrink 10%",m=>m.reshape(axes[this.axis],0,1+dir*.1),()=>editing()||this.pointMode);
    }
    for(const name of ["Brass","Iron","Porcelain"] as const)
      button(name.toLowerCase(),"Shared finish · "+name,m=>m.finish(name),editing);
    row("undo",{label:"Undo",act:()=>this.stepHistory(false),hidden:()=>!this.canUndo});
    row("redo",{label:"Redo",act:()=>this.stepHistory(true),hidden:()=>!this.canRedo});
    row("private",{label:"Save private copy to Files",act:()=>this.savePrivate()});
    row("download",{label:"Download edited GLB",hidden:()=>this.forge.inXR,act:()=>this.save(false)});
    row("review",{kind:"line",label:()=>"Public item · "+Math.ceil((this.checked?.item.files.model.bytes.length??0)/1000)+" KB including images. Anyone can use it.",
      hidden:()=>!this.checked,act(){}});
    row("publish",{label:()=>this.checked?"Publish "+this.checked.title:"Make public …",act:()=>this.save(true)});
    row("cancel",{label:"Cancel publishing",hidden:()=>!this.checked,act:()=>this.changed()});
    row("keep",{label:"Keep editing",hidden:()=>!this.discarding,act:()=>this.changed()});
    row("close",{label:()=>this.discarding?"Discard local edits":"Close imported model",tone:()=>this.discarding?"warn":"normal",
      act:()=>this.closeModel()});
  }
}
