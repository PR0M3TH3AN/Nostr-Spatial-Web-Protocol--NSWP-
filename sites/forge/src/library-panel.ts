import { canUndoMine, editMine, mineCard, modelPicture } from "./mine-cards.js";
import { myModels, snapshot, type ModelShelf } from "./my-models.js";
import { cleanName } from "./studio-names.js";
import { writingModels } from "./library-switch.js";
import type { UiAction, WorldSheet } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { treeTools } from "./tree-tools.js";
import { desktop } from "./panel-layout.js";
import { portraits } from "./plant-pictures.js";
import { bursts } from "./fx-data.js";
import { samples } from "./library-art.js";
import { inHandWords, ModelInHand } from "./model-in-hand.js";
import { noRoom } from "./library-models.js";
import { Browse, catalog, plantGroups, libraryTabs as sections, type Card } from "./library-list.js";
import { showDestination } from "./library-switch.js";
import { desktopLibrary, wristLibrary } from "./library-views.js";

const key = "forge.library.1";
const load = () => { try { return localStorage.getItem(key); } catch { return null; } };

export class Library {
  readonly browse = new Browse(load());
  private cards: Card[] = [];
  private shelf?:ModelShelf;
  private unwatch?:()=>void;
  private portraits=new Map<string,HTMLCanvasElement>();
  detail?:Card;
  get mineMessage(){
    return this.shelf?.message||(!writingModels?"Mine is read-only in this update.":!this.shelf?.who?"Kept on this device":"");
  }
  get writable(){return writingModels;}
  get undoMine(){return !this.f.team?.active&&canUndoMine(this.f);}
  undoCard(){if(this.undoMine)void this.f.undo();}
  private modelsChanged(){
    if(!this.active||!this.shelf?.current)return;
    const current=this.shelf.cards;
    this.cards=this.cards.filter(c=>!c.mine);
    for(const m of current)this.cards.push(mineCard(m,this.f.blockout.state.models,this.f.blockout.halfExtent));
    if(this.detail)this.detail=this.cards.find(c=>c.id===this.detail!.id);
    this.list();
  }
  async modelAction(key:string,name?:string){
    const c=this.detail, m=c?.mine, shelf=this.shelf, f=this.f;
    if(!c||!m||!shelf?.current||!this.active||this.choosing||!shelf.cards.some(x=>x.rev===m.rev))return;
    if(key==="back"){this.detail=undefined;this.list();return;}
    if(key==="place")return this.choose(c,true);
    if(!writingModels||!f.ready||f.playing||f.transitioning||f.busyDrawing)return;
    if(key==="change"){
      if(!f.editModel||f.bench?.importedHistory)return f.refuse("Finish the current edit first.");
      if(c.editLimit)return f.refuse("This model needs a larger Studio to edit it.");
      const asset={hash:m.hash,model:structuredClone(m.model),poses:[],mine:m};
      this.close();
      f.editModel(asset);
      return;
    }
    if(key==="rename"&&!cleanName(name))return f.refuse("Give the model a name first.");
    if(!["duplicate","rename","delete"].includes(key))return;
    this.choosing=true;
    try{
      const next=key==="delete"?undefined:snapshot(m.model,key==="duplicate"?"Copy of "+m.name:cleanName(name));
      if(key==="rename"&&next?.name===m.name)return;
      await editMine(f,shelf,key==="duplicate"?undefined:m,next);
      if(this.active&&this.shelf===shelf){this.detail=undefined;this.filter("Mine");}
    }catch(e){f.warning((e as Error).message);}
    finally{this.choosing=false;}
  }
  private byId: Map<string,UiAction>;
  private desktop?: ReturnType<typeof desktopLibrary>;
  private plants = portraits(()=>{if(this.active && this.f.inXR)this.refresh();});
  private sample?: ReturnType<typeof samples>;
  private photos = new Map<string,HTMLCanvasElement>();
  /** The characters on this page. Their pictures come from the world's own drawing, a moment later. */
  private people: {canvas:HTMLCanvasElement;who:NonNullable<Card["cast"]>;drawn:boolean}[] = [];
  private hand: ModelInHand;
  private finish?: Card;
  get painting(){return !!this.finish;}
  private choosing = false;
  active = false;
  onWrist = false;
  revision = 0;
  page: ReturnType<Browse["page"]> = {recent:[],items:[],total:0};
  get size(){return this.f.inXR?8:20;}
  get visible(){return [...this.page.recent,...this.page.items];}
  /** Beside the models and at the front: nobody looking for a brick wants a way out of their level. */
  get destination(){return showDestination && !!this.visit && (this.browse.front || !this.browse.query.trim() && this.browse.section==="Models");}
  constructor(private f:Forge, private kit:WorldKit, rows:UiAction[], private hasSurface:()=>boolean, private picker?:ReturnType<typeof treeTools>,
    private visit?:()=>void) {
    this.byId=new Map(rows.map(r=>[r.id,r]));
    this.hand=new ModelInHand(f);
  }
  private save(){try{localStorage.setItem(key,JSON.stringify(this.browse));}catch{/* Still remember within this visit. */}}
  private refresh(){this.revision++;this.kit.controls.add();}
  private list(){
    this.plants.reset();
    this.people=[];
    this.page=this.browse.page(this.cards,this.size);
    for(const hash of this.portraits.keys())if(!this.visible.some(c=>c.mine?.hash===hash))this.portraits.delete(hash);
    if(this.f.cast)this.f.cast.showing=this.visible.some(c=>c.cast);
    this.desktop?.paint();
    this.refresh();
  }
  /** Only where there are more plants than a page or two. */
  get grouped(){return !!this.picker&&this.browse.section==="Plants"&&!this.browse.query.trim();}
  filter(section:string,query="",group="All"){
    this.detail=undefined;
    if(section==="Mine"&&this.browse.section!==section)void this.shelf?.refresh();
    this.browse.select(section,query,group);
    this.list();
  }
  move(step:number){
    const start=this.browse.offset+step*this.size;
    if(start<0||start>=this.page.total)return;
    this.browse.offset=start;
    this.browse.scroll=0;
    this.list();
  }
  picture(c:Card,slot:number){
    if(c.mine){
      const hash=c.mine.hash;
      if(!this.portraits.has(hash))this.portraits.set(hash,modelPicture(c.mine));
      return this.portraits.get(hash)!;
    }
    if(c.piece)return this.photo(c.piece.picture);
    if(c.cast)return this.person(c.cast,slot);
    if(c.plant)return this.plants.picture([[c.plant,1]],false,0,String(slot));
    if(c.section==="Materials")return this.byId.get(c.action)?.picture?.()??null;
    return this.sample?.(c)??null;
  }
  private person(who:NonNullable<Card["cast"]>,slot:number){
    const has=this.people[slot];
    if(has?.who===who)return has.canvas;
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=144;
    this.people[slot]={canvas,who,drawn:false};
    this.meet();
    return canvas;
  }
  /** Draws whoever has come by now. */
  private meet(){
    let came=false;
    for(const p of this.people){
      const picture=p&&!p.drawn?this.f.cast?.portrait(p.who):undefined;
      if(!picture)continue;
      p.canvas.getContext("2d")!.drawImage(picture,0,0);
      p.drawn=came=true;
    }
    return came;
  }
  /** A piece of ours, as the build drew it. */
  private photo(name:string){
    let canvas=this.photos.get(name);
    if(canvas)return canvas;
    canvas=document.createElement("canvas");
    canvas.width=320;canvas.height=240;
    canvas.dataset.loaded="false";
    this.photos.set(name,canvas);
    const image=new Image(),at=canvas;
    const done=()=>{at.dataset.loaded="true";if(this.active&&this.f.inXR)this.refresh();};
    image.onload=()=>{at.getContext("2d")!.drawImage(image,0,0,320,240);done();};
    // Asked for again the next time the Library opens. The name stands under it either way.
    image.onerror=()=>{this.photos.delete(name);done();};
    image.src=new URL("./shelf/"+name+".png",document.baseURI).href;
    return canvas;
  }
  open(){
    const f=this.f;
    if(this.active||this.choosing)return;
    if(!f.playing&&f.soon(()=>this.open()))return;
    if(!f.ready||f.transitioning||f.playing||f.busyDrawing||f.guest?.building)return f.refuse("Finish the current edit first.");
    if(f.stream){ f.refuse("Open a full copy in Worlds to use the Library.");return; }
    this.finish=undefined;
    this.cards=catalog(f.blockout.state,!!this.picker);
    this.sample=samples(f);
    this.onWrist=f.inXR;
    this.active=true;
    const shelf=this.shelf=myModels();
    this.unwatch=shelf.watch(()=>this.modelsChanged());
    void shelf.open().then(()=>{if(this.active&&this.shelf===shelf&&this.browse.section==="Mine")return shelf.refresh();})
      .catch(()=>f.warning("Couldn’t read Mine on this device."));
    if(!f.inXR)this.desktop=desktopLibrary(this);
    this.list();
  }
  close(){
    if(!this.active)return;
    this.active=false;
    this.unwatch?.();this.unwatch=undefined;this.shelf=undefined;
    this.portraits.clear();this.detail=undefined;
    this.cards=[];
    this.page={recent:[],items:[],total:0};
    this.desktop?.close();
    this.desktop=undefined;
    this.plants.reset();
    this.sample=undefined;
    this.people=[];
    if(this.f.cast)this.f.cast.showing=false;
    this.save();
    this.refresh();
  }
  reset(){this.finish=undefined;this.close();}
  frame(covered:boolean){
    const f=this.f;
    // Saving a card can span frames. Keep the picker alive only for its
    // same-world edit, so a refusal leaves the same search available.
    // Building together nobody goes elsewhere: what the others change goes in while it stays open.
    const leaving=f.transitioning && !f.team?.active && !(this.choosing && f.applyingLayout);
    if(this.shelf&&!this.shelf.current||this.onWrist!==f.inXR || f.playing || leaving || f.guest?.building || (!f.inXR && covered))this.close();
    else if(this.meet()&&f.inXR)this.refresh();
  }
  back(){this.close();if(this.f.inXR){this.f.wrist.home();this.refresh();}}
  destinationPress(){if(this.destination){this.close();this.visit?.();}}
  /** What one does with whatever is in hand now, on this device. A finger turns a character as it is put down. */
  private async run(id:string){
    const action=this.byId.get(id);
    if(!action)throw Error("This tool is unavailable.");
    // Some editor actions report failure through Forge.refuse and resolve.
    const before=this.f.refusalCount;
    await action.act();
    return before===this.f.refusalCount;
  }
  async applyToRoom(){
    const c=this.finish;
    if(!c)return false;
    const f=this.f;
    if(!this.hasSurface())return false;
    f.panel="build";
    if(this.byId.get(c.action)?.hidden?.())return false;
    this.finish=undefined;
    if(!await this.run(c.action))return false;
    this.browse.used(c);
    this.save();
    return true;
  }
  async choose(c:Card,place=false){
    const f=this.f,b=f.blockout;
    if(!this.active||this.choosing||!this.visible.includes(c))return;
    if(c.mine&&!place){this.detail=c;this.list();return;}
    if(!f.playing&&!f.stream&&f.soon(()=>this.choose(c,place)))return;
    if(!f.ready||f.transitioning||f.busyDrawing||f.playing||f.stream||f.guest?.building)return f.refuse("Finish the current edit first.");
    const sky=c.section==="Sky and weather";
    const previous=f.panel;
    this.choosing=true;
    try {
      if(c.piece){
        const page=this.page,session=f.gameSession;
        const current=()=>this.active && this.page===page && f.gameSession===session;
        const model=await c.piece.load(),own=c.piece.own;
        if(!current())return;
        const look=await own?.art();
        if(!current()||c.mine&&(!this.shelf?.current||this.detail?.mine?.rev!==c.mine.rev))return look?.dispose();
        const no=own?.full(b.state);
        if(no){look?.dispose();return f.refuse(no);}
        const full=own?undefined:noRoom(b.state.models,model,b.halfExtent);
        if(full)return f.refuse(full);
        // Taking it in hand puts every other tool away, and this panel with it.
        if(!(own?this.hand.takeOwn(model,own,look!):this.hand.take(model,c.piece.scale,true)))return;
        this.kit.controls.say(inHandWords(f,c.title));
      } else if(c.cast){
        if(!f.cast)return f.refuse("Characters couldn’t open. Try again.");
        // As with a model: this puts every other tool away, and this panel with it.
        if(!f.cast.chooseCard(c.cast))return;
        this.kit.controls.say(inHandWords(f,c.title,true));
      } else if(c.section==="Materials"){
        f.panel="build";
        if(this.hasSurface() && !this.byId.get(c.action)?.hidden?.()){
          if(!await this.run(c.action) || !this.active)return;
        } else {
          f.setMode("off","select");
          this.finish=c;
          this.kit.controls.say("Choose a room wall, floor or ceiling for "+c.title+".");
        }
      } else if(c.plant){
        f.panel="terrain";
        if(this.picker){
          if(!await this.picker.fromLibrary(c.plant))return;
        }else if(b.tool!=="plant"||b.seed!==c.plant.kind||b.pickPlant||b.selectedPlant){
          if(!await this.run(c.action))return;
        }
      } else if(c.action.startsWith("fg-fx-")){
        f.panel="entities";
        if(!await this.run(c.action))return;
        // Only cycle the new brush. The same button on a selection edits the world.
        if(c.burst)for(let i=0;i<bursts.length && f.fx.draft.burst!==c.burst;i++){
          if(f.fx.selected>=0)throw Error("Select a new effect first.");
          if(!await this.run("fg-fx-burst"))return;
        }
      } else {
        f.panel="lighting";
        if((c.id!=="light"||b.tool!=="light")&&!await this.run(c.action))return;
        if(sky){
          if(!this.active)return;
          f.setMode("off");
        }
      }
      this.close();
      if(!this.finish)this.browse.used(c);
      this.save();
      if(f.inXR){
        f.wrist.open(sky?"sky":c.plant?"plants":undefined);
        if(!sky)this.kit.controls.signal("hide:forge");
      }else if(!this.finish && !c.piece && matchMedia(desktop).matches)f.openInspector?.(sky?"Sky":undefined,!sky);
      // On a phone the settings would cover the sky just chosen, and Undo with it.
      else if(sky)this.kit.controls.say(c.title+" · Undo takes it back.");
    }catch(e){f.refuse((e as Error).message);}
    finally{
      if(this.active)f.panel=previous;
      this.choosing=false;
      this.refresh();
    }
  }
  actions():UiAction[]{
    const row=(id:string,label:UiAction["label"],act:UiAction["act"],hidden=()=>false):UiAction=>({
      id:"fg-library-"+id,label,section:"forge",act,
      hidden:()=>!this.active||!this.f.inXR||this.f.wrist.focused||!!this.f.guest?.building||hidden(),
    });
    return [
      row("mine-undo","Undo",()=>this.undoCard(),()=>!this.undoMine),
      ...["Back","Place","Change","Duplicate","Delete"].map(label=>row("mine-"+label.toLowerCase(),label,()=>this.modelAction(label.toLowerCase()),()=>!this.detail||!writingModels&&!["Back","Place"].includes(label))),
      {...row("mine-rename","Rename",name=>this.modelAction("rename",name),()=>!this.detail||!writingModels),kind:"field",holds:()=>this.detail?.title??"",does:"Rename"},
      row("close","All tools",()=>this.back()),
      row("destination","See our models, characters and rooms",()=>this.destinationPress(),()=>!this.destination),
      {...row("search","Search the Library",v=>this.filter(this.browse.section,v??"")),kind:"field",holds:()=>this.browse.query,does:"Search"},
      row("clear","Clear search",()=>this.filter(this.browse.section),()=>!this.browse.query),
      ...["All",...sections].map((s,i)=>row("section-"+i,s,()=>this.filter(s))),
      ...plantGroups.map((g,i)=>row("group-"+i,g==="All"?"All plants":g,()=>this.filter("Plants","",g),()=>!this.grouped)),
      row("previous","Back",()=>this.move(-1),()=>!this.browse.offset),
      row("next","Next",()=>this.move(1),()=>this.browse.offset+this.size>=this.page.total),
      ...Array.from({length:12},(_,i)=>row("card-"+i,()=>this.visible[i]?.title??"",()=>{
        const c=this.visible[i];if(c)return this.choose(c);
      },()=>!this.visible[i])),
    ];
  }
  sheet():WorldSheet{return wristLibrary(this);}
}
