import * as T from "three";
import { sliderText } from "./slider-steps.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { chrBehavior, chrHeight, chrLevelCards, chrLimit, chrPeople, chrRadius, chrWrites, type ChrAnchor, type ChrBehavior } from "./character-level-data.js";
import { chrApply, ChrVisit, type ChrEdit } from "./character-level-edit.js";
import { chrHome, chrLand } from "./character-level-route.js";
import type { ChrLevelRender } from "./character-level-render.js";

type ChrCard=typeof chrLevelCards[number];
type ChrTool="choose"|"place"|"move"|"turn"|"ring";
const chrLabel=(a:ChrAnchor)=>chrLevelCards.find(c=>c.who===a.who)!.title;
const chrMm=(v:number)=>Math.round(v*1000);

export class ChrLevel {
  readonly writable=chrWrites;
  active=false;
  dragging=false;
  private loading=false;
  private loadFailed=false;
  private view?:ChrLevelRender;
  private eye=new T.Vector3();
  private session=-1;
  private local?:ChrVisit;
  private readonly none:ChrAnchor[]=[];
  private shelf:ChrCard["shelf"]="moving";
  private choice?:ChrCard;
  private selected=0;
  private tool:ChrTool="choose";
  private hit=0;
  private preview?:ChrAnchor;
  private ring?:T.LineLoop<T.BufferGeometry,T.LineBasicMaterial>;
  private pressed?:ChrAnchor;
  private last?:ChrAnchor;
  constructor(private kit:WorldKit,private f:Forge){}
  private refresh=()=>this.kit.controls.add();
  private say=(s:string)=>this.kit.controls.say(s);
  private get list(){return this.f.recipe().studio?.cast??this.none;}
  private get current(){return this.list.find(a=>a.id===this.selected);}
  private get browsing(){return this.active&&!this.current&&!this.choice;}
  floor(a:ChrAnchor){return chrLand(this.f,a).clear(a.x/1000,a.z/1000,a.y/1000);}
  get visit(){
    if(!this.local||this.session!==this.f.gameSession){
      this.session=this.f.gameSession;
      this.local=new ChrVisit(this.refresh);
      this.loadFailed=false;
    }
    return this.local;
  }
  followed(id:number){return this.visit.following.has(id);}
  exchanged(before?:ChrAnchor[],after?:ChrAnchor[]){
    const visit=this.visit, restore=visit.exchange(before,after);
    if(!restore)return;
    const apply=(redo:boolean)=>{
      if(this.visit!==visit)return;
      restore(redo);
      this.select(0);
    };
    apply(true);
    return apply;
  }
  private behavior(a:ChrAnchor){return a.mode==="follow"&&!this.followed(a.id)?"stay":a.mode;}
  private load(){
    if(this.loading||this.view||this.loadFailed)return;
    this.loading=true;
    import("./character-level-render.js").then(({ChrLevelRender})=>{
      this.view=new ChrLevelRender(this.f,this.refresh,this.say);
      if(this.browsing)this.view.browse();
      else if(this.choice)this.view.request(this.choice.who,true);
    }).catch(()=>{this.loadFailed=true;this.say("Characters couldn’t open. Try again.");}).finally(()=>{this.loading=false;});
  }
  open(){
    if(!this.writable)return;
    if(this.f.stream||this.f.team?.active||this.f.published){
      this.say("Open a full copy of the level to place characters.");return;
    }
    this.close();
    this.f.exploring=false;
    this.f.panel="entities";
    this.active=true;
    this.loadFailed=false;
    this.f.setMode("off",null,false,false,true);
    this.load();
    this.view?.browse();
    this.refresh();
  }
  close(){
    this.active=false;this.select(0);
    this.last=undefined;
    this.ring?.removeFromParent();
    this.ring?.geometry.dispose();this.ring?.material.dispose();this.ring=undefined;
  }
  cancel(){this.dragging=false;this.preview=this.pressed=undefined;}
  private select(id:number,tool:ChrTool="choose"){
    this.cancel();this.hit=0;this.choice=undefined;this.selected=id;this.tool=tool;
    if(this.browsing&&tool==="choose")this.view?.browse();
    else this.view?.leaveShelf();
    if(this.active)this.refresh();
  }
  // A Library card can arm the same gesture as a shelf tile.
  chooseCard(id:string){
    const card=chrLevelCards.find(item=>item.id===id);
    if(!card||!this.writable)return false;
    if(!this.active)this.open();
    if(!this.active)return false;
    this.choose(card);
    return this.choice===card;
  }
  private choose(card:ChrCard){
    if(this.list.length>=chrLimit){this.say("This level has 12 characters. Remove one first.");return;}
    this.select(0,"place");this.choice=card;
    this.view?.request(card.who,true);
    this.refresh();
  }
  get hint(){
    if(this.choice)return this.choice.title+" · Press the ground to place. Drag to turn.";
    if(this.tool==="ring")return "Drag the edge of the ring to set walking distance.";
    if(this.tool==="turn")return "Point where the character should face.";
    if(this.tool==="move")return "Press a new spot. Drag to turn.";
    if(this.current){
      if(this.view?.blocked(this.current.id))return chrLabel(this.current)+" needs a clear spot. Choose Move to put it on dry ground.";
      const mode=this.behavior(this.current);
      return chrLabel(this.current)+" · "+chrBehavior[mode]+(mode==="follow"?" on foot, just this visit.":"");
    }
    return "Choose a picture to place, or point at a character to edit.";
  }
  aim(o:T.Vector3,d:T.Vector3,ground:T.Vector3|null){
    this.hit=0;
    if(this.tool!=="choose"||this.dragging)return ground;
    const ray=new T.Ray(o,d);
    let distance=ground?o.distanceTo(ground):Infinity;
    for(const a of this.list){
      const p=this.view?.at(a.id);
      if(!p)continue;
      const r=chrRadius(a),h=chrHeight(a);
      const hit=ray.intersectBox(new T.Box3(new T.Vector3(p.x-r,p.y,p.z-r),new T.Vector3(p.x+r,p.y+h,p.z+r)),new T.Vector3());
      if(hit&&o.distanceTo(hit)<distance){distance=o.distanceTo(hit);this.hit=a.id;ground=hit;}
    }
    return ground;
  }
  hover(point:T.Vector3|null){
    if(this.dragging)return;
    if(!point||this.tool==="choose"){this.preview=undefined;return;}
    const c=this.choice;
    if(c)this.preview={id:0,who:c.who,mode:c.mode,x:chrMm(point.x),y:chrMm(point.y),z:chrMm(point.z),size:100,turn:0,ring:3000};
    else if(this.tool==="move"&&this.current)this.preview={...this.current,x:chrMm(point.x),y:chrMm(point.y),z:chrMm(point.z)};
  }
  begin(at:T.Vector3){
    const current=this.current;
    if(this.tool==="choose"&&!this.hit&&current?.mode==="roam"&&
       Math.abs(Math.hypot(at.x-current.x/1000,at.z-current.z/1000)-current.ring/1000)<.24)this.tool="ring";
    if(this.tool==="choose"){
      this.select(this.hit);
      if(this.f.inXR)this.f.wrist.open();
      else this.f.openInspector?.(undefined,true);
      return false;
    }
    this.hover(at);
    const a=this.preview??this.current;
    if(!a)return false;
    if(!this.view?.ready(a.who)){this.say("The picture is still loading. Try again in a moment.");return false;}
    this.dragging=true;
    this.pressed=this.current;
    this.preview={...a};
    this.extend(at);
    return true;
  }
  extend(at:T.Vector3){
    const a=this.preview;
    if(!a||!this.dragging)return;
    const dx=chrMm(at.x)-a.x,dz=chrMm(at.z)-a.z,d=Math.hypot(dx,dz);
    if(this.tool==="ring")a.ring=Math.max(1000,Math.min(10000,Math.round(d/100)*100));
    else if(d>80)a.turn=(360+Math.round(180*Math.atan2(dx,dz)/Math.PI))%360;
  }
  private async apply(step:ChrEdit){
    if(step.character!==undefined)step.character=this.visit.handle(step.character);
    const result=await chrApply(this.f.workshopPage(),[step]);
    if(!result.ok){this.say(result.error??"Choose another spot.");this.refresh();return;}
    if(this.active)this.select(this.list.find(a=>this.visit.handle(a.id)===(result.ids as number[])[0])?.id??0);
  }
  async end(){
    const a=this.preview,valid=this.pressed===this.current;
    this.cancel();
    if(!valid||!a){this.select(0);return;}
    await this.apply({...(a.id?{do:"change",character:a.id}:{do:"place",who:a.who,mode:a.mode}),
      x:a.x/1000,y:a.y/1000,z:a.z/1000,turn:a.turn,ring:a.ring/1000});
  }
  private showRing(){
    const a=this.preview??this.current;
    if(!this.active||!a){if(this.ring)this.ring.visible=false;this.last=undefined;return;}
    if(!this.ring){
      this.ring=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xffd779,depthTest:false}));
      this.ring.frustumCulled=false;this.ring.renderOrder=400;
      this.f.group.add(this.ring);
    }
    this.ring.visible=true;
    const r=(a.mode==="roam"?a.ring/1000:chrRadius(a));
    const p=this.last;
    if(p&&p.x===a.x&&p.y===a.y&&p.z===a.z&&p.ring===a.ring&&p.size===a.size&&p.mode===a.mode&&p.who===a.who)return;
    this.last={...a};
    const center=chrHome(a),floor=chrLand(this.f,a).solid;
    const points=Array.from({length:48},(_,i)=>{
      const t=2*Math.PI*i/48,x=center.x+r*Math.cos(t),z=center.z+r*Math.sin(t);
      return new T.Vector3(x,(floor(x,z,center.y)??center.y)+.04,z);
    });
    this.ring.geometry.setFromPoints(points);
    this.ring.geometry.computeBoundingSphere();
  }
  update(dt:number){
    const {following}=this.visit, list=this.list;
    if(this.selected&&!this.current)this.select(0);
    if(!this.active&&!list.length){
      if(this.view?.occupied)this.view.clear();return;
    }
    if(!this.view){this.load();return;}
    this.showRing();
    this.f.group.worldToLocal(this.eye.copy(this.kit.head));
    this.view.update(dt,this.eye,following,this.preview,this.browsing,this.kit.drawnWith?.renderer);
  }
  stats(){return {active:this.active,tool:this.tool,selected:this.selected,preview:this.preview,ready:this.choice&&this.view?.ready(this.choice.who),
    characters:this.list,...this.view?.stats()};}
  actions(add:(a:UiAction)=>void){
    if(!this.writable)return;
    const closed=()=>!this.active,editing=()=>closed()||!this.current;
    const change=(values:Partial<ChrEdit>)=>this.apply({do:"change",character:this.selected,...values});
    add({id:"fg-cast-open",label:"Characters",hidden:()=>this.active,act:()=>this.open()});
    add({id:"fg-cast-help",kind:"line",hidden:closed,label:()=>this.hint,act(){}});
    add({id:"fg-cast-back",label:"All characters",hidden:()=>!this.active||this.browsing,act:()=>this.select(0)});
    for(const shelf of ["moving","standing"] as const)
      add({id:"fg-cast-"+shelf,label:shelf==="moving"?"Moving":"Standing",hidden:()=>!this.browsing,
        on:()=>this.shelf===shelf,act:()=>{this.shelf=shelf;this.refresh();}});
    for(const card of chrLevelCards)add({id:"fg-cast-"+card.id,kind:"tile",label:card.title,
      hidden:()=>!this.browsing||this.shelf!==card.shelf,act:()=>this.choose(card),
      picture:()=>this.view?.thumbnail(chrPeople.indexOf(card.who),card.shelf==="moving")??null});
    for(let i=0;i<chrLimit;i++)add({id:"fg-cast-pick-"+i,hidden:()=>!this.browsing||!this.list[i],
      label:()=>{const a=this.list[i];return a?chrLabel(a)+" · "+chrBehavior[this.behavior(a)]:"";},
      act:()=>this.select(this.list[i]?.id??0)});
    for(const mode of Object.keys(chrBehavior) as ChrBehavior[])
      add({id:"fg-cast-"+mode,label:chrBehavior[mode],hidden:editing,on:()=>!!this.current&&this.behavior(this.current)===mode,
        act:()=>change({mode})});
    for(const [tool,label] of [["ring","Walking ring"],["move","Move"],["turn","Turn"]] as const)
      add({id:"fg-cast-"+tool,label:()=>tool==="ring"?label+" · "+((this.preview??this.current)?.ring??0)/1000+" m":label,
        hidden:()=>editing()||tool==="ring"&&this.current?.mode!=="roam",on:()=>this.tool===tool,
        act:()=>this.select(this.selected,this.tool===tool?"choose":tool)});
    sliderText.set("fg-cast-size",v=>(50+5*v)+"%");
    add({id:"fg-cast-size",label:"Size",kind:"slider",hidden:editing,slider:{
      value:()=>((this.current?.size??100)-50)/5,max:()=>30,text:()=>(this.current?.size??100)+"%"},
      act:v=>change({size:50+Number(v)*5})});
    add({id:"fg-cast-remove",label:"Remove",hidden:editing,act:()=>this.apply({do:"remove",character:this.selected})});
  }
}
