import * as T from "three";
import { desktop } from "./panel-layout.js";
import { sliderText } from "./slider-steps.js";
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { sameAgain } from "./held-choice.js";
import type { Operation, Subject } from "./transform-handles.js";
import { chrBehavior, chrHeight, chrLevelCards, chrLimit, chrPeople, chrRadius, chrWrites, type ChrAnchor, type ChrBehavior, type ChrPerson } from "./character-level-data.js";
import { chrApply, chrShare, ChrVisit, type ChrEdit } from "./character-level-edit.js";
import { ChrBadges } from "./character-badges.js";
import { storyWrites } from "./story-edit.js";
import { StoryTools } from "./story-tools.js";
import { chrHome, chrLand } from "./character-level-route.js";
import type { ChrLevelRender } from "./character-level-render.js";

type ChrCard=typeof chrLevelCards[number];
type ChrTool="choose"|"place"|"move"|"ring";
/** One picture each. Those that are made to walk begin with a walk, the others stand where they are put. */
const chrShelf=chrPeople.map(who=>chrLevelCards.find(c=>c.who===who)!);
const chrGold=0xffd779,chrCoral=0xff7654;
/** As far beside a thing as a press still takes it, for each meter between the eye and it. */
const chrReach=.012;
const chrLabel=(a:ChrAnchor)=>chrLevelCards.find(c=>c.who===a.who)!.title;
const chrMm=(v:number)=>Math.round(v*1000);
const chrFull="This world has "+chrLimit+" characters. Remove one first.";
/** Half turns and more come back into the circle. */
const chrAngle=(degrees:number)=>((Math.round(degrees)%360)+360)%360;

export class ChrLevel {
  readonly writable=chrWrites;
  active=false;
  dragging=false;
  private loading=false;
  /** Seconds until the drawing part is asked for again when it didn't come. */
  private pause=0;
  private view?:ChrLevelRender;
  private eye=new T.Vector3();
  private badges?:ChrBadges;
  private session=-1;
  private local?:ChrVisit;
  private readonly none:ChrAnchor[]=[];
  private choice?:ChrCard;
  /** The one that a copy is made of: the next has its size, its distance and what it does. */
  private like?:ChrAnchor;
  /** How far the one in hand was turned with the key or the stick, in degrees. */
  private extra=0;
  private stick=false;
  private selected=0;
  /** A change made here is on its way in. */
  private changing=false;
  private tool:ChrTool="choose";
  private hit=0;
  /** What the pointer is on behind a character: a drag goes over the ground, not over its back. */
  private under=new T.Vector3();
  private reach=.12;
  /** The character in hand: where its feet were, and where on the ground it was taken. */
  private held?:{at:T.Vector3;from:T.Vector3;moved:boolean};
  private preview?:ChrAnchor;
  /** What was let go stays in sight until the drawing has it. */
  private settling?:ChrAnchor;
  private ring?:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  private subject?:Subject;
  private axes="";
  private grips?:readonly [ChrAnchor,number];
  private pressed?:ChrAnchor;
  private last?:ChrAnchor;
  private width=1;
  /** What the chosen one says. */
  readonly says?:StoryTools;
  constructor(private kit:WorldKit,private f:Forge){if(storyWrites)this.says=new StoryTools(kit,f,()=>this.active?this.current:undefined);}
  private refresh=()=>this.kit.controls.add();
  private say=(s:string)=>this.kit.controls.say(s);
  private get list(){return this.f.recipe().studio?.cast??this.none;}
  private get current(){return this.list.find(a=>a.id===this.selected);}
  private get browsing(){return this.active&&!this.current;}
  /** Somebody to put down is at the pointer, and turns there like a model in hand (model-in-hand.ts). */
  get inHand(){return !!this.choice;}
  /** Whoever plays scenes with them (story-show.ts). */
  scenes?:ChrLevelRender["scenes"];
  /** Where one is now, at its feet. Nowhere before it is drawn, or where it has no room. */
  where(id:number){return this.view?.at(id);}
  /** The Library shows our characters: their pictures are drawn while it does. */
  private shown=false;
  get showing(){return this.shown;}
  set showing(on:boolean){
    if(this.shown===on)return;
    this.shown=on;
    if(on){this.load();this.view?.browse();}
    else if(!this.browsing)this.view?.leaveShelf();
  }
  /** Somebody's picture, standing. None before it is drawn. */
  portrait(who:ChrPerson){return this.view?.thumbnail(chrPeople.indexOf(who),false)??null;}
  floor(a:ChrAnchor){return chrLand(this.f,a).clear(a.x/1000,a.z/1000,a.y/1000);}
  get visit(){
    if(!this.local||this.session!==this.f.gameSession){
      this.session=this.f.gameSession;
      this.local=new ChrVisit(this.refresh);
      this.pause=0;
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
    if(this.loading||this.view)return;
    this.loading=true;
    import("./character-level-render.js").then(({ChrLevelRender})=>{
      this.view=new ChrLevelRender(this.f,this.refresh,s=>{if(this.writable)this.say(s);});
      if(this.browsing||this.shown)this.view.browse();
      if(this.choice)this.view.request(this.choice.who,true);
    }).catch(()=>{this.pause=10;if(this.active)this.say("Characters couldn’t open. Try again.");}).finally(()=>{this.loading=false;});
  }
  open(){
    if(!this.writable)return;
    if(this.f.stream||this.f.published){
      this.say("Open a full copy of the world to place characters.");return;
    }
    this.close();
    this.f.exploring=false;
    this.f.panel="entities";
    this.active=true;
    this.f.setMode("off",null,false,false,true);
    this.load();
    this.view?.browse();
    this.refresh();
  }
  putCopyAway(){
    if(!this.active||!this.like)return false;
    const source=this.like;
    this.select(this.list.includes(source)?source.id:0);
    return true;
  }
  close(){
    this.active=false;this.select(0);
    this.last=undefined;
    this.ring?.removeFromParent();
    this.ring?.geometry.dispose();this.ring?.material.dispose();this.ring=undefined;
  }
  cancel(){this.dragging=false;this.preview=this.pressed=this.held=undefined;if(this.tool!=="place")this.tool="choose";}
  private selectionRevision=0;
  private select(id:number,tool:ChrTool="choose"){
    this.selectionRevision++;
    this.cancel();this.hit=0;this.choice=this.like=undefined;this.extra=0;this.selected=id;this.tool=tool;
    if(this.browsing)this.view?.browse();
    else if(!this.shown)this.view?.leaveShelf();
    if(this.active)this.refresh();
  }
  /**
   * As with a chosen piece (blockout.ts): after somebody else's edit the same character stays chosen, or none. Its number alone
   * doesn't say who it is, another one can have it by then. After a change of one's own it does.
   */
  holdChoice(own=false){
    const b=this.f.blockout,was=b.state.cast,mine=own||this.changing;
    return ()=>{
      const id=this.selected,now=b.state.cast??[],at=(list:readonly ChrAnchor[]=[])=>list.findIndex(a=>a.id===id);
      if(!id||mine&&at(now)>=0)return;
      if(sameAgain(was,now,at(was))<0)this.select(0);
    };
  }
  /** From the Library: the same as a press on the shelf. */
  chooseCard(who:ChrPerson){
    const card=chrShelf.find(item=>item.who===who);
    if(!card||!this.writable)return false;
    if(this.list.length>=chrLimit){this.say(chrFull);return false;}
    if(!this.active)this.open();
    if(!this.active)return false;
    if(this.choice!==card)this.choose(card);
    return this.choice===card;
  }
  private choose(card:ChrCard,like?:ChrAnchor){
    if(this.choice===card){this.select(0);return;}
    if(this.list.length>=chrLimit){this.say(chrFull);return;}
    this.select(0,"place");this.choice=card;this.like=like;
    this.view?.request(card.who,true);
    this.f.clearMap?.();
    this.refresh();
  }
  /** Over the map. On a phone the choices lie behind a press on the character. */
  get hint(){return this.words(!this.f.inXR&&!!globalThis.matchMedia&&!matchMedia(desktop).matches);}
  private words(closed:boolean){
    if(this.choice)return this.choice.title+" · Press the ground to place. Drag to turn.";
    if(this.current){
      if(this.view?.blocked(this.current.id))return chrLabel(this.current)+" needs a clear spot on dry ground. Drag to move.";
      const mode=this.behavior(this.current);
      if(closed)return chrLabel(this.current)+" · Press to choose: stay, walk or follow. Drag to move.";
      return chrLabel(this.current)+" · "+(mode==="follow"?"Follows you on foot in Explore, just this visit.":
        mode==="roam"?"Drag to move. Pull the ring to walk farther.":"Drag to move.");
    }
    return this.list.length?"Choose a picture to place. Press a character to change it, or drag it.":"Choose a picture, then press the ground.";
  }
  /** For the wrist: another number, other pictures on the shelf. */
  get pictures(){return this.active?this.view?.revision??0:0;}
  /** What is chosen, for the one Delete of the Forge. */
  get chosen(){
    const a=this.active?this.current:undefined;
    return a&&{name:a.who==="mara"||a.who==="tobin"?"character":chrLabel(a).toLowerCase()};
  }
  /** Looks for a character under the pointer. What stands nearer hides it. */
  seek(o:T.Vector3,d:T.Vector3,ground:T.Vector3|null){
    this.hit=0;
    const list=this.list;
    if(!list.length||!this.view)return;
    // Over the map its pin is what one sees, and presses.
    if((this.hit=this.badges?.hit(o,d)??0))return;
    const ray=new T.Ray(o,d),end=ground?o.distanceTo(ground):Infinity,at=new T.Vector3(),box=new T.Box3();
    let best=Infinity;
    for(const a of list){
      const p=this.view.at(a.id);
      if(!p)continue;
      const r=chrRadius(a),h=chrHeight(a),pad=chrReach*Math.hypot(p.x-o.x,p.y-o.y,p.z-o.z);
      box.min.set(p.x-r,p.y,p.z-r);box.max.set(p.x+r,p.y+h,p.z+r);box.expandByScalar(pad);
      if(!ray.intersectBox(box,at)||o.distanceTo(at)>end+pad)continue;
      const off=ray.distanceSqToPoint(at.set(p.x,p.y+h/2,p.z));
      if(off<best){best=off;this.hit=a.id;}
    }
  }
  aim(o:T.Vector3,d:T.Vector3,ground:T.Vector3|null){
    if(ground){this.under.copy(ground);this.reach=Math.max(.12,chrReach*o.distanceTo(ground));}
    this.hit=0;
    if(this.choice||this.dragging)return ground;
    this.seek(o,d,ground);
    if(!this.hit||ground)return ground;
    // Against the sky there is still the character itself.
    const p=this.view!.at(this.hit)!;
    return this.under.set(p.x,p.y,p.z).clone();
  }
  hover(point:T.Vector3|null){
    if(this.dragging||this.f.handles.dragging)return;
    const c=this.choice;
    this.preview=point&&c?{size:100,ring:3000,mode:c.mode,...this.like,id:0,who:c.who,x:chrMm(point.x),y:chrMm(point.y),z:chrMm(point.z),
      turn:this.facing(point)}:undefined;
  }
  /** Whoever is put down looks at the person who does it, turned by what they turned it. */
  private facing(point:T.Vector3){
    // In a headset the eye is the head's.
    const eye=this.f.editorCamera&&!this.f.inXR?this.f.group.worldToLocal(this.f.editorCamera.getWorldPosition(new T.Vector3())):this.eye;
    return chrAngle(15*Math.round(180*Math.atan2(eye.x-point.x,eye.z-point.z)/Math.PI/15)+this.extra);
  }
  /** The stick, a step for each push. The key pushes it once. */
  turn(axis:number){
    if(!this.choice)return false;
    if(Math.abs(axis)<.3)this.stick=false;
    if(Math.abs(axis)>.7&&!this.stick){
      this.stick=true;
      const by=15*Math.sign(axis);
      this.extra=(this.extra+by)%360;
      if(this.preview)this.preview.turn=chrAngle(this.preview.turn+by);
    }
    return true;
  }
  /** With Select in hand, a press on a character takes it, and its own tool opens. Not in Build: that is for the building. */
  taken(at:T.Vector3){
    const id=this.hit;
    if(!id||!this.writable||this.f.blockout.building||this.f.stream||this.f.published)return false;
    this.open();
    if(!this.active)return false;
    this.under.copy(at);
    return this.take(id);
  }
  private take(id:number){
    const p=this.view?.at(id);
    if(!p)return false;
    if(this.selected!==id)this.select(id);
    this.tool="move";this.dragging=true;this.pressed=this.current;
    this.held={at:new T.Vector3(p.x,p.y,p.z),from:this.under.clone(),moved:false};
    return true;
  }
  begin(at:T.Vector3){
    const a=this.current;
    if(this.choice){
      this.hover(at);
      if(!this.view?.ready(this.choice.who)){this.say("The picture is still loading. Try again in a moment.");return false;}
      this.dragging=true;
      return true;
    }
    if(this.hit)return this.take(this.hit);
    if(a?.mode==="roam"&&Math.abs(Math.hypot(at.x-a.x/1000,at.z-a.z/1000)-a.ring/1000)<Math.max(.24,this.reach)){
      this.tool="ring";this.dragging=true;this.pressed=a;this.preview={...a};
      return true;
    }
    this.select(0);
    return false;
  }
  extend(at:T.Vector3){
    if(!this.dragging)return;
    const h=this.held;
    if(h&&this.pressed){
      const dx=at.x-h.from.x,dz=at.z-h.from.z;
      if(!h.moved&&Math.hypot(dx,dz)<this.reach)return;
      h.moved=true;
      this.preview={...this.pressed,x:chrMm(h.at.x+dx),y:chrMm(at.y),z:chrMm(h.at.z+dz)};
      return;
    }
    const a=this.preview;
    if(!a)return;
    const dx=chrMm(at.x)-a.x,dz=chrMm(at.z)-a.z,d=Math.hypot(dx,dz);
    if(this.tool==="ring")a.ring=Math.max(1000,Math.min(10000,Math.round(d/100)*100));
    else if(d>1000*this.reach)a.turn=chrAngle(180*Math.atan2(dx,dz)/Math.PI);
  }
  private async apply(step:ChrEdit){
    if(step.character!==undefined)step.character=this.visit.handle(step.character);
    this.changing=true;
    const {f}=this,team=f.team,page=f.workshopPage(),pick=this.selectionRevision;
    // While people build together it stands once the host has taken it. Where it doesn't, the co-op has said why.
    const result=await (team?.active?chrShare(page,[step],async s=>{await f.change(s);await team.settled();}):
      chrApply(page,[step])).finally(()=>{this.changing=false;});
    if(!result.ok){
      if(result.error)this.say(result.error);
      this.refresh();return;
    }
    if(result.also)this.say(result.also as string);
    if(this.active && pick===this.selectionRevision){
      this.select(this.list.find(a=>this.visit.handle(a.id)===(result.ids as number[])[0])?.id??0);
      if(step.do==="place"&&this.current)this.say(chrLabel(this.current)+" placed · Drag to move.");
    }
  }
  /** Puts it where it was let go. Its picture stays there meanwhile. */
  private async settle(a:ChrAnchor){
    this.settling=a;
    try{
      await this.apply({...(a.id?{do:"change",character:a.id}:{do:"place",who:a.who,mode:a.mode}),
        x:a.x/1000,y:a.y/1000,z:a.z/1000,turn:a.turn,size:a.size,ring:a.ring/1000});
    }finally{if(this.settling===a)this.settling=undefined;}
  }
  async end(){
    const a=this.preview,h=this.held,valid=this.pressed===this.current;
    this.cancel();
    if(!valid){this.select(0);return;}
    // A press without a drag only chooses it, and its choices open.
    if(h&&!h.moved){
      if(this.f.inXR)this.f.wrist.open();
      else this.f.openInspector?.(undefined,true);
      return;
    }
    if(a)await this.settle(a);
  }
  /** Where its feet are if it goes there: the floor it stands on, or else the ground. */
  private stood(a:ChrAnchor){
    const y=this.floor(a)??this.floor({...a,y:Math.round(this.f.blockout.terrain!(a.x,a.z))});
    return y===null?a:{...a,y:chrMm(y)};
  }
  /** The arrows, the ring and the cube that every chosen thing has. Move, Scale and Rotate come and go with them. */
  handles(blocked:boolean){
    this.grip(blocked);
    const axes=this.f.handles.source?.axes??"";
    if(axes!==this.axes){this.axes=axes;this.refresh();}
  }
  private grip(blocked:boolean){
    const f=this.f,camera=f.editorCamera,a=this.current;
    if(!camera)return;
    if(blocked||!this.active||!a||this.dragging||this.settling){f.handles.show(undefined,camera,f.inXR);return;}
    const step=f.blockout.interval;
    if(!this.subject||this.grips?.[0]!==a||this.grips[1]!==step){
      this.grips=[a,step];
      const r=chrRadius(a),h=chrHeight(a);
      const pose=(op:Operation,v:number)=>{
        if(op==="turn")return {...a,turn:chrAngle(a.turn+v)};
        if(op==="size")return {...a,size:Math.max(50,Math.min(200,Math.round(a.size*v)))};
        return op==="y"?a:this.stood({...a,[op]:a[op]+v});
      };
      this.subject={parent:f.group,center:new T.Vector3(a.x/1000,a.y/1000,a.z/1000),extent:new T.Vector3(2*r,h,2*r),rise:h/2,
        yaw:a.turn*Math.PI/180,axes:a.mode==="roam"?"xzs":"xzrs",step,angle:f.blockout.free?1:15,
        preview:(op,v)=>{this.preview=pose(op,v);},restore:()=>{this.preview=undefined;},
        commit:(op,v)=>{
          this.preview=undefined;
          const next=pose(op,v);
          if(f.ready&&this.current===a&&next!==a)return this.settle(next);
        }};
    }
    f.handles.show(this.subject,camera,f.inXR);
  }
  /** The ring on the ground: how far it walks, or where it stands and which way it faces. Coral where it can't stand. */
  private showRing(){
    const a=this.preview??this.settling??this.current;
    if(!this.active||!a){if(this.ring)this.ring.visible=false;this.last=undefined;return;}
    const n=64;
    if(!this.ring){
      const g=new T.BufferGeometry(),index:number[]=[];
      g.setAttribute("position",new T.BufferAttribute(new Float32Array((2*n+3)*3),3));
      for(let i=0;i<n;i++){const j=(i+1)%n;index.push(2*i,2*i+1,2*j,2*j,2*i+1,2*j+1);}
      index.push(2*n,2*n+1,2*n+2);
      g.setIndex(index);
      this.ring=new T.Mesh(g,new T.MeshBasicMaterial({color:chrGold,depthTest:false,transparent:true,opacity:.9,side:T.DoubleSide,toneMapped:false}));
      this.ring.name="Character ring";this.ring.frustumCulled=false;this.ring.renderOrder=26;this.ring.raycast=()=>{};
      this.f.group.add(this.ring);
    }
    this.ring.visible=true;
    const center=chrHome(a);
    // Two or three points wide on every screen, from close by and over the whole map.
    const wide=Math.max(.02,Math.min(.5,.0032*Math.hypot(this.eye.x-center.x,this.eye.y-center.y,this.eye.z-center.z)));
    const p=this.last;
    if(p&&Math.abs(this.width/wide-1)<.15&&p.x===a.x&&p.y===a.y&&p.z===a.z&&p.ring===a.ring&&p.size===a.size&&p.mode===a.mode&&p.who===a.who&&p.turn===a.turn)return;
    this.last={...a};this.width=wide;
    const r=a.mode==="roam"?a.ring/1000:chrRadius(a)+wide,floor=chrLand(this.f,a),at=this.ring.geometry.attributes.position;
    const put=(i:number,x:number,z:number)=>at.setXYZ(i,x,(floor.solid(x,z,center.y)??center.y)+.04,z);
    for(let i=0;i<n;i++){
      const c=Math.cos(2*Math.PI*i/n),s=Math.sin(2*Math.PI*i/n);
      put(2*i,center.x+(r-wide/2)*c,center.z+(r-wide/2)*s);put(2*i+1,center.x+(r+wide/2)*c,center.z+(r+wide/2)*s);
    }
    // A point on the ring, the way it faces.
    const c=Math.cos(center.yaw),s=Math.sin(center.yaw),q=5*wide,tip=(i:number,out:number,side:number)=>
      put(2*n+i,center.x+(r+out)*s+side*c,center.z+(r+out)*c-side*s);
    tip(0,q,0);tip(1,wide,.6*q);tip(2,wide,-.6*q);
    if(a.mode==="roam")for(let i=1;i<3;i++)at.setXYZ(2*n+i,at.getX(2*n),at.getY(2*n),at.getZ(2*n));
    at.needsUpdate=true;
    this.ring.material.color.setHex(floor.clear(center.x,center.z,center.y)===null?chrCoral:chrGold);
  }
  update(dt:number){
    const {following}=this.visit, list=this.list;
    if(this.selected&&!this.current)this.select(0);
    if(!this.active&&!list.length&&!this.shown){
      this.badges?.update([]);
      if(this.view?.occupied)this.view.clear();return;
    }
    if(!this.view){if((this.pause-=dt)<=0)this.load();return;}
    this.f.group.worldToLocal(this.eye.copy(this.kit.head));
    this.showRing();
    const map=this.writable&&this.f.view.active&&!this.f.playing;
    this.view.scenes=this.scenes;
    this.view.update(dt,this.eye,following,this.preview??this.settling,
      this.browsing?"moving":this.shown||map?"still":undefined,this.kit.drawnWith?.renderer);
    if(map)(this.badges??=new ChrBadges(this.f.group)).update(this.view.pins(this.active?this.selected:0),this.f.inXR?this.kit.drawnWith?.renderer.xr.getCamera():this.f.editorCamera,this.f.handles?.clearance);
    else this.badges?.update([]);
  }
  stats(){return {active:this.active,tool:this.tool,selected:this.selected,preview:this.preview,ready:this.choice&&this.view?.ready(this.choice.who),
    characters:this.list,pins:this.badges?.shown??[],...this.view?.stats()};}
  actions(add:(a:UiAction)=>void){
    if(!this.writable)return;
    const closed=()=>!this.active,editing=()=>closed()||!this.current||!!this.says?.open;
    const change=(values:Partial<ChrEdit>)=>this.apply({do:"change",character:this.selected,...values});
    add({id:"fg-cast-open",label:"Characters",hidden:()=>this.active||!!this.f.blockout.building,act:()=>this.open()});
    add({id:"fg-cast-help",kind:"line",hidden:()=>closed()||!!this.says?.open,label:()=>this.words(false),act(){}});
    add({id:"fg-cast-back",label:"All characters",hidden:()=>!this.active||this.browsing||!!this.says?.open,act:()=>this.select(0)});
    for(const card of chrShelf)add({id:"fg-cast-"+card.id,kind:"tile",label:card.title,
      hidden:()=>!this.browsing,on:()=>this.choice===card,act:()=>this.choose(card),
      picture:()=>this.view?.thumbnail(chrPeople.indexOf(card.who),card.shelf==="moving")??null});
    for(let i=0;i<chrLimit;i++)add({id:"fg-cast-pick-"+i,hidden:()=>!this.browsing||!this.list[i],
      label:()=>{const a=this.list[i];return a?chrLabel(a)+" · "+chrBehavior[this.behavior(a)]:"";},
      act:()=>this.select(this.list[i]?.id??0)});
    for(const mode of Object.keys(chrBehavior) as ChrBehavior[])
      add({id:"fg-cast-mode-"+mode,label:chrBehavior[mode],hidden:editing,on:()=>!!this.current&&this.behavior(this.current)===mode,
        act:()=>change({mode})});
    // Half meters, from 1 to 10.
    const far=(v:number)=>(2+Number(v))/2;
    sliderText.set("fg-cast-ring",v=>far(v)+" m");
    add({id:"fg-cast-ring",label:"Walking distance",kind:"slider",hidden:()=>editing()||this.current?.mode!=="roam",slider:{
      value:()=>(this.preview??this.current)?((this.preview??this.current)!.ring/500-2):0,max:()=>18,
      text:()=>((this.preview??this.current)?.ring??0)/1000+" m"},act:v=>change({ring:far(Number(v))})});
    // From half as large to twice as large, 5 % at a time.
    const large=(v:number)=>50+5*Number(v);
    sliderText.set("fg-cast-size",v=>large(v)+" %");
    add({id:"fg-cast-size",label:"Size",kind:"slider",hidden:editing,slider:{
      value:()=>((this.preview??this.current)?.size??100)/5-10,max:()=>30,
      text:()=>((this.preview??this.current)?.size??100)+" %"},act:v=>change({size:large(Number(v))})});
    this.says?.actions(add);
    add({id:"fg-cast-copy",label:"Duplicate",hidden:editing,act:()=>{
      const a=this.current;
      if(a)this.choose(chrShelf.find(c=>c.who===a.who)!,a);
    }});
    add({id:"fg-cast-remove",label:"Delete",tone:"warn",hidden:editing,act:()=>this.apply({do:"remove",character:this.selected})});
  }
}
