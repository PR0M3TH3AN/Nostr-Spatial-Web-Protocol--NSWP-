import type {UiAction} from "nswp-sdk/ui";
import type * as T from "three";
import type {Forge} from "./forge.js";
import {elevationControls} from "./elevation-controls.js";
import {ElevationDraft} from "./elevation-draft.js";
import {ElevationPreview} from "./elevation-preview.js";
import {identityCurve} from "./voxel/elevation-curve.js";
import {sliderStep,sliderText} from "./slider-steps.js";

type Add=(action:UiAction)=>void;
export function seaControls(add:Add,prefix:string,hidden:()=>boolean,get:()=>number|undefined,set:(level?:number)=>void,scope:()=>unknown=()=>"") {
  let last:{key:unknown;level:number}|undefined;
  add({id:prefix+"-sea",label:()=>get()===undefined?"Sea · Off":"Sea · On",on:()=>get()!==undefined,
    hidden,act(){
      const value=get(), key=scope();
      if(value!==undefined)last={key,level:value};
      set(value===undefined?(last && last.key===key ? last.level : 4000):undefined);
    }});
  const id=prefix+"-water";
  sliderStep.set(id,10);
  sliderText.set(id,v=>(v-800)/100+" m");
  add({id,kind:"slider",label:"Sea level",hidden:()=>hidden()||get()===undefined,
    slider:{max:()=>3200,value:()=>800+Math.round((get()??0)/10),text:()=>(get()??0)/1000+" m"},
    act(v){if(v&&Number.isFinite(+v))set(10*(Math.min(3200,Math.max(0,Math.round(+v)))-800));}});
}

export class ElevationEditor {
  open=false;
  hand?:number|"mouse";
  draft?:ElevationDraft;
  private generation=0;
  private preview:ElevationPreview;
  private startCount=0;
  private warning="";
  private painting=false;
  private applying=false;
  constructor(private f:Forge,private brush:T.Mesh,private refresh:()=>void){
    this.preview=new ElevationPreview(f.group,brush,()=>{
      this.warning="Preview unavailable. Discard or apply to see the result.";
      refresh();
    });
  }
  get paintingRegion(){return this.open && this.painting && !!this.draft?.local && !this.applying;}
  get radius(){return (this.draft?.radius??1000)/1000;}
  get active(){return this.preview.visible;}
  before(){this.preview.before();}
  after(){this.preview.after();}
  hit(o:T.Vector3,d:T.Vector3){return this.preview.hit(o,d);}
  private update(){
    if(this.draft)this.preview.schedule(this.draft);
  }
  reset(){
    this.generation++;
    this.cancel();
    this.preview.dispose();
    this.brush.visible=false;
    this.painting=false;
    this.warning="";
    this.draft=undefined;
    if(!this.open)return;
    const r=this.f.recipe();
    if(!r.terrain.map)this.warning="Choose a generated landscape in My Worlds → Terrain first.";
    else if(!this.f.view.active)this.warning="Switch to Overview to edit the heightmap.";
    else if(r.district || this.f.stream || this.f.team?.active || this.f.team?.blocked)
      this.warning="Edit the base on a standalone local map outside co-op. Atlas districts share one generator.";
    else if(r.studio?.motion?.ground===false)this.warning="Enable ground in Settings first.";
    else this.draft=new ElevationDraft(r);
  }
  bookmark(){
    const {draft,painting}=this;
    if(!this.open||!draft)return;
    return ()=>{
      const now=this.f.recipe();
      // Apply uses the current recipe as its base. A Build edit must never
      // be replaced with the layout from before the mode switch.
      if(now!==draft.source && JSON.stringify(now.terrain)!==JSON.stringify(draft.source.terrain)){
        this.f.refuse("The ground changed. Check the heightmap before applying.");
      }
      this.open=true;
      this.generation++;
      this.draft=now===draft.source || !now.terrain.map ? draft : Object.assign(new ElevationDraft(now),{
        layers:draft.layers,global:draft.global,selected:draft.selected,radius:draft.radius,
        sea:draft.sea===draft.source.studio?.sea?now.studio?.sea:draft.sea
      });
      this.painting=painting;
      this.update();
    };
  }
  close(){
    if(!this.open)return;
    this.open=false;
    this.reset();
  }
  begin(at:T.Vector3,hand:number|"mouse") {
    if(!this.paintingRegion || !this.f.ready)return false;
    this.hand=hand;
    this.startCount=this.draft!.local.strokes.length;
    this.draft!.join=false;
    this.extend(at);
    return true;
  }
  extend(at:T.Vector3){
    if(this.hand===undefined || !this.draft)return;
    if(this.draft.dab(at.x*1000,at.z*1000))this.update();
  }
  cancel(){
    if(this.hand===undefined)return;
    this.hand=undefined;
    const d=this.draft;
    if(d?.local) {
      d.layers[d.selected]={...d.local,strokes:d.local.strokes.slice(0,this.startCount)};
      this.update();
    }
  }
  end(){
    this.hand=undefined;
    if(this.draft?.local?.strokes.length===128)this.f.refuse("Region full. Start another region or clear this mask.");
    this.refresh();
  }
  actions(add:Add){
    const f=this.f, refresh=this.refresh;
    const hidden=()=>!this.draft || this.applying;
    const local=()=>hidden() || !this.draft?.local;
    const d=()=>this.draft!;
    const update=()=>{this.update();refresh();};
    const open=():void=>{
      if(!f.playing&&f.soon(open))return;
      if(!f.ready||f.playing)return f.refuse("Finish the current edit first.");
      f.setMode("off");
      this.open=true;
      this.reset();
      refresh();
    };
    add({id:"fg-elevation-open",label:"Heightmap",icon:"raise",hidden:()=>this.open,act:open});
    add({id:"fg-elevation-note",kind:"line",hidden:()=>!this.open,act(){},label:()=>
      this.applying?"Applying heightmap…":this.warning ||
      (this.paintingRegion?"Drag to paint the amber area. Space + drag pans.":"Preview shows base terrain, broad lifts and sea. Apply to rebuild fine detail.")});
    add({id:"fg-elevation-apply",label:"Apply heightmap",tone:"primary",hidden,act:async()=>{
      const draft=d();
      if(this.hand!==undefined || draft.layers.some(l=>!l.strokes.length))return f.refuse("Finish painting the region or remove it first.");
      this.applying=true;
      refresh();
      try{
        if(await f.applyElevation(draft.source,draft.recipe()))this.reset();
      }finally{this.applying=false;refresh();}
    }});
    add({id:"fg-elevation-discard",label:"Discard changes",hidden,act:()=>{this.reset();refresh();}});
    add({id:"fg-elevation-target",hidden:()=>hidden()||!d().layers.length,
      label:()=>d().local?"Region "+(d().selected+1)+" · Next ›":"Whole map · Next ›",
      act:()=>{this.cancel();d().selected=(d().selected+2)%(d().layers.length+1)-1;
        this.painting=false;this.brush.visible=false;update();}});
    add({id:"fg-elevation-new",label:"Paint new region",hidden:()=>hidden()||d().layers.length>=8,
      act:()=>{this.cancel();d().add();this.painting=true;update();}});
    add({id:"fg-elevation-paint",hidden:local,label:()=>this.painting?"Finish painting":"Paint region",on:()=>this.painting,
      act:()=>{this.painting=!this.painting;this.brush.visible=false;refresh();}});
    const minRadius=()=>Math.max(1,f.mapSide/64);
    add({id:"fg-elevation-radius",kind:"slider",hidden:()=>local()||!this.painting,label:"Region radius",
      slider:{value:()=>this.radius-minRadius(),max:()=>f.mapSide/2-minRadius(),text:()=>this.radius+" m"},
      act(v){if(v && Number.isFinite(+v))d().radius=1000*Math.min(f.mapSide/2,Math.max(0,Math.round(+v))+minRadius());refresh();}});
    add({id:"fg-elevation-clear",hidden:local,label:"Clear mask",act:()=>{
      this.cancel();d().layers[d().selected]={curve:d().curve,strokes:[]};this.painting=true;update();}});
    add({id:"fg-elevation-delete",hidden:local,label:"Remove region",act:()=>{
      this.cancel();d().remove();this.painting=false;this.brush.visible=false;update();}});
    elevationControls(add,{prefix:"fg-elevation",hidden,get:()=>this.draft?.curve??identityCurve(),
      set:curve=>{d().curve=curve;this.update();},refresh});
    seaControls(add,"fg-elevation",()=>hidden()||!!d().local,()=>this.draft?.sea,sea=>{d().sea=sea;update();},()=>this.generation);
  }
}
