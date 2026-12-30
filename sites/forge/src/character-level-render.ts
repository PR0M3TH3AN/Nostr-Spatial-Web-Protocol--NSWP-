import * as T from "three";
import { ChrActor } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import type { ChrPin } from "./character-badges.js";
import { ChrCards } from "./character-cards.js";
import { chrExample } from "./character-examples.js";
import { chrRequest } from "./character-quest.js";
import { chrHeight,chrPeople,chrRadius,type ChrAnchor,type ChrPerson } from "./character-level-data.js";
import { chrChanges,chrCircuit,chrContacts,chrGap,chrHome,chrLand,chrPath,chrRoam,chrSameWay,chrTrack,chrTravel,type ChrFloor,type ChrRoute } from "./character-level-route.js";
import { chrSame } from "./character-level-edit.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";
import type { ChrDraft } from "./character-commands.js";
import type { Forge } from "./forge.js";
import { sharedClock } from "./flicker.js";
import { OwnClock } from "./story-play.js";

class ChrTraveler {
  readonly actor;
  readonly pos;
  readonly start;
  readonly scale;
  readonly speed;
  readonly look = new T.Vector3();
  land;
  route?: ChrRoute;
  journey?: ReturnType<typeof chrCircuit>;
  pursuit?: ReturnType<typeof chrPath>;
  walking=0;
  distance=0;
  after=0;
  elapsed=0;
  tier=2;
  hidden=false;
  dirty=true;
  /** One that stays where it is turns its whole body to whoever is near, and back once they have gone (`face`). */
  attentive=false;
  private turning=false;
  /** One that walks around stands while it has a part in a scene, and walks on from there (story-play.ts). */
  private readonly walk=new OwnClock();
  private stands=false;
  /** Whom it looks at in a scene, instead of who is near. */
  toward?:ChrPoint;
  private readonly clear:ChrFloor=(x,z,y)=>this.land.clear(x,z,y);
  constructor(private f:Forge,public a:ChrAnchor,draft:ChrDraft,ghost=false){
    this.actor=new ChrActor(draft);
    this.scale=a.size/100;
    this.speed=this.actor.speed*this.scale;
    this.land=chrLand(f,a);
    this.start=chrHome(a);
    this.pos={...this.start};
    this.actor.ground=chrContacts((x,z,y)=>this.land.solid(x,z,y),this.scale,this.actor.root);
    if(!ghost){this.settle();Object.assign(this.pos,this.start);}
  }
  /** Not there yet, or no room for it. */
  get absent(){return this.hidden||!!this.journey&&!this.route;}
  private stand(x:number,z:number,y:number){
    const at=this.clear(x,z,y),{terrain}=this.f.blockout;
    if(at!==null||!terrain)return at;
    const ground=terrain(Math.round(1000*x),Math.round(1000*z))/1000;
    return Math.abs(ground-y)>.31?this.clear(x,z,ground):null;
  }
  /** Finds its place, and its way around it. One that walks already goes on until the new way is there. */
  private settle(){
    const {x,z,y}=chrHome(this.a),at=this.stand(x,z,y);
    this.journey=undefined;this.dirty=true;
    this.hidden=at===null;
    if(at===null){this.route=this.pursuit=undefined;return;}
    this.start.y=at;
    if(this.a.mode==="roam")this.journey=chrCircuit(this.a,{...this.start},this.clear);
    else if(this.a.mode==="stay")Object.assign(this.pos,this.start);
  }
  /** The level is another one now. `changed`: where its ground is. */
  renew(changed?:ReturnType<typeof chrChanges>){
    this.land=chrLand(this.f,this.a);
    if(!changed)return;
    const p=this.pos,s=this.start;
    if(changed(s.x,s.z,2+(this.a.mode==="roam"?this.a.ring/1000:0)))this.settle();
    if(this.a.mode!=="follow"||this.hidden||!changed(p.x,p.z,2))return;
    // Where it has come to by now it stays, if it can.
    const y=this.stand(p.x,p.z,p.y);
    this.route=this.pursuit=undefined;this.after=0;
    if(y===null){Object.assign(p,s);this.actor.pose.reset();}else p.y=y;
    this.dirty=true;
  }
  plan(){
    if(this.journey){
      const part=this.journey.next();
      if(part.done){
        this.journey=undefined;
        if(this.route&&chrSameWay(this.route,part.value))return;
        this.route=part.value;this.actor.pose.reset();this.dirty=true;
      }
    }else if(this.pursuit){
      const part=this.pursuit.next();
      if(part.done){
        this.route=chrTrack([{...this.pos},...part.value]);
        this.pursuit=undefined;this.walking=0;this.after=.55;
      }
    }
  }
  follow(dt:number,eye:ChrPoint){
    const p=this.pos,d=chrGap(p,eye),stop=.85+chrRadius(this.a);
    if(d<=stop+.035){
      this.route=this.pursuit=undefined;
      this.after=0;
      p.yaw=Math.atan2(eye.x-p.x,eye.z-p.z);
      return;
    }
    this.after-=dt;
    if(!this.pursuit && this.after<=0){
      const fraction=Math.min(d-stop,12)/d;
      const goal={x:p.x+(eye.x-p.x)*fraction,y:p.y,z:p.z+(eye.z-p.z)*fraction};
      this.pursuit=chrPath({...p},goal,this.clear,{...p},14);
    }
    if(this.route&&!this.pursuit){
      this.walking+=Math.min(d-stop,dt*this.speed*(d>3?1.65:1));
      chrTravel(this.route,this.walking,p);
    }
  }
  /** Turns where it stands. True until it faces that way. */
  private face(to:number,dt:number,least:number){
    // The eyes and the head do small turns alone, so the feet don't shuffle for each step beside them.
    const p=this.pos,off=Math.atan2(Math.sin(to-p.yaw),Math.cos(to-p.yaw)),step=chrTurning*Math.min(.1,dt);
    if(this.turning||=Math.abs(off)>least){
      p.yaw+=Math.max(-step,Math.min(step,off));
      this.turning=Math.abs(off)>step;
    }
    return this.turning;
  }
  /** `part`: what it does in a scene now. `stood`: for how many seconds it has stood for scenes before. */
  move(now:number,dt:number,eye:ChrPoint,follow:boolean,part?:ChrPart,stood=0){
    const p=this.pos;
    this.toward=part?.look;
    if(this.a.mode==="roam"&&this.route){
      const at=this.walk.step(dt,now,stood,!!part||this.stands);
      if(!part&&!this.stands)chrRoam(this.route,this.a,at,this.speed,p);
      else if(!part){
        // It turns back to its way first.
        chrRoam(this.route,this.a,at,this.speed,chrNext);
        this.stands=this.face(chrNext.yaw,dt,.01);
      }else this.stands=true;
    }else if(part)this.route=this.pursuit=undefined;
    else if(follow)this.follow(dt,eye);
    else if(this.a.mode==="follow"){
      if(this.route||this.pursuit||chrGap(this.start,this.pos)>.01)this.actor.pose.reset();
      this.route=this.pursuit=undefined;this.after=0;
      Object.assign(this.pos,this.start);
    }
    this.distance=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
    if(part){
      const to=part.look;
      if(to&&chrGap(p,to)>.3)this.face(Math.atan2(to.x-p.x,to.z-p.z),dt,.5);
    }else if(this.a.mode==="stay"){
      const near=this.attentive&&this.distance<4&&chrGap(p,eye)>.3;
      this.face(near?Math.atan2(eye.x-p.x,eye.z-p.z):this.start.yaw,dt,near?.5:.01);
    }
  }
}

export function chrDetail(distance:number,rank:number){
  return distance<6 && rank<4 ? 0 : distance<16 ? 1 : 2;
}
/** How fast a body turns where it stands, in radians a second. */
const chrTurning=2.2;
const chrNext={x:0,y:0,z:0,yaw:0};
/** Its part in a scene. `look`: at what, in metres. */
export type ChrPart={look?:ChrPoint};
const chrInterval=[0,1/24,1/10];
const chrWorker=()=>new Worker("./figure-worker.js",{type:"module"});

export class ChrLevelRender {
  private drafts=new Map<ChrPerson,ChrDraft>();
  private loading?:AbortController;
  private current?:ChrPerson;
  private session:number;
  private pictureCount=0;
  private slots:number[]=[];
  private failed=new Set<ChrPerson>();
  private told=new Set<ChrPerson>();
  /** Seconds until those that didn't come are asked for again, and how long it is the next time. */
  private pause=0;
  private patience=10;
  private deck?:ChrCards;
  private still: (HTMLCanvasElement|null)[]=[];
  private moving: HTMLCanvasElement[]=[];
  private batch?:ChrBatch;
  private members:ChrTraveler[]=[];
  private order:number[]=[];
  private ghost?:ChrTraveler;
  private preview?:ChrBatch;
  private recipe?:ReturnType<Forge["recipe"]>;
  private clock=0;
  private cursor=0;
  private stale=true;
  /** Goes up when the shelf has new pictures. The wrist is drawn again then, not for every step they take. */
  revision=0;
  /** Whoever plays scenes: what a character does in one now, and for how long it has stood for them (s). */
  scenes?:{part(id:number):ChrPart|undefined;stood(id:number):number};
  private queue:ChrPerson[]=[];
  private pending=0;
  private drawn=false;
  constructor(private f:Forge,private refresh:()=>void,private warn:(message:string)=>void){this.session=f.gameSession;}
  private sync(){
    if(this.session!==this.f.gameSession){
      this.clear();
      this.session=this.f.gameSession;
    }
  }
  private async fetchOne(){
    if(this.loading)return;
    const job=this.loading=new AbortController();
    let worker:Worker|undefined;
    try {
      while(!job.signal.aborted&&this.queue.length){
        const who=this.queue.shift()!;
        if(this.drafts.has(who)||this.failed.has(who))continue;
        try{
          this.current=who;
          const figure=await chrRequest(worker??=chrWorker(),who,job.signal);
          if(job.signal.aborted)return;
          const name=who==="wolf"?"dog":who==="mara"||who==="tobin"?"villager":who;
          this.drafts.set(who,chrExample(name,figure));
          if(this.f.recipe().studio?.cast?.some(a=>a.who===who))this.stale=true;
        }catch{
          if(job.signal.aborted)return;
          worker?.terminate();worker=undefined;
          this.failed.add(who);
          this.pause=this.patience;this.patience=Math.min(300,2*this.patience);
          if(!this.told.has(who)){this.told.add(who);this.warn("One of the characters didn’t load. Open Characters again to try once more.");}
        }
      }
    }finally{
      worker?.terminate();
      if(this.loading===job){
        this.current=undefined;this.loading=undefined;
        this.refresh();
      }
    }
  }
  request(who:ChrPerson,first=false){
    this.sync();
    if(this.current===who||this.drafts.has(who)||this.failed.has(who))return;
    if(!this.queue.includes(who))first?this.queue.unshift(who):this.queue.push(who);
    void this.fetchOne();
  }
  browse(){
    this.sync();
    this.failed.clear();this.told.clear();
    for(const who of chrPeople)this.request(who);
  }
  // Let the current request finish and cache it. A shelf request may
  // also be the only pending work for a resident in the drawing.
  leaveShelf(){
    const cast=this.f.recipe().studio?.cast;
    this.queue=this.queue.filter(who=>cast?.some(a=>a.who===who));
  }
  ready(who:ChrPerson){return this.drafts.has(who);}
  thumbnail(i:number,moving:boolean){
    return (moving? this.moving[i]:this.still[i])??null;
  }
  private cards(g:T.WebGLRenderer,dt:number,moving:boolean){
    if(this.loading||!this.drafts.size)return;
    this.pending+=dt;
    if(this.pending<.085)return;
    this.pending=0;
    if(this.pictureCount!==this.drafts.size){
      // Pack only successful loads into the sheet. Keep the public tile
      // indices stable across a missing figure and its later retry.
      const ready=chrPeople.filter(who=>this.drafts.has(who));
      const standing=new ChrCards(g,ready.map(who=>this.drafts.get(who)!),0);
      try{
        standing.next();
        this.still=chrPeople.map(who=>{
          const tile=standing.picture(ready.indexOf(who));
          if(tile)tile.style.width=tile.style.height="64px";
          return tile;
        });
      }finally{standing.dispose();}
      this.deck?.dispose();this.deck=undefined;
      this.slots=ready.map(who=>chrPeople.indexOf(who)).filter(i=>i<6);
      this.moving=[];this.drawn=false;
      this.pictureCount=this.drafts.size;
      this.revision++;
      this.refresh();
      return;
    }
    if(!moving||!this.slots.length)return;
    if(!this.deck){
      this.deck=new ChrCards(g,this.slots.map(i=>this.drafts.get(chrPeople[i])!));
      for(const i of this.slots){
        const c=document.createElement("canvas");c.width=c.height=144;
        c.style.width=c.style.height="64px";
        this.moving[i]=c;
      }
      this.refresh();
    }
    const first=!this.drawn;
    this.deck.next();
    for(let j=0;j<this.slots.length;j++){
      const pic=this.deck.picture(j);
      if(pic){this.moving[this.slots[j]].getContext("2d")!.drawImage(pic,0,0);this.drawn=true;}
    }
    if(first&&this.drawn){this.revision++;this.refresh();}
  }
  private rebuild(){
    const r=this.f.recipe(), list=r.studio?.cast??[];
    const actors:ChrTraveler[]=[];
    // Whoever is still the same goes on with what they do. Only where the ground changed do they look for their way again.
    const changed=this.recipe&&this.recipe!==r?chrChanges(this.recipe,r):undefined;
    for(const a of list){
      const draft=this.drafts.get(a.who);
      if(draft){
        const existing=this.members.find(v=>v.a===a||chrSame([v.a],[a]));
        if(existing){existing.a=a;if(this.recipe!==r)existing.renew(changed);}
        actors.push(existing??new ChrTraveler(this.f,a,draft));
      }
      else this.request(a.who,true);
    }
    this.preview?.dispose();this.preview=undefined;this.ghost=undefined;
    this.recipe=r;
    this.stale=false;
    if(this.batch&&actors.length===this.members.length&&actors.every((v,i)=>v===this.members[i]))return;
    for(const v of actors)v.dirty=true;
    this.batch?.dispose();
    this.batch=undefined;
    this.members=actors;
    this.order=actors.map((_,i)=>i);
    if(actors.length){
      const batch=this.batch=new ChrBatch(actors.map(v=>v.actor));
      batch.wear(this.f.blockout.coatings?.fine);
      actors.forEach((v,i)=>batch.bindings[i].frame=new T.Matrix4().makeScale(v.scale,v.scale,v.scale));
      batch.group.name="Level characters";
      this.f.group.add(batch.group);
    }
  }
  /** Whether this one turns its body to whoever comes near, for somebody one talks to. The head and the eyes always look at them. */
  face(id:number,on:boolean){const v=this.members.find(v=>v.a.id===id);if(v)v.attentive=on;return !!v;}
  blocked(id:number){return this.members.some(v=>v.a.id===id&&v.hidden);}
  at(id:number){return this.members.find(v=>v.a.id===id&&!v.absent)?.pos;}
  /** Where they stand, for the pins over the map (character-badges.ts). The one in hand has no number yet. */
  pins(chosen:number):ChrPin[]{
    const all=[...this.members.filter(v=>v.a.id!==this.ghost?.a.id),...this.preview?.group.visible&&this.ghost?[this.ghost]:[]];
    // Also whoever is still looking for a way, or has no room: at their own place.
    return all.map(v=>{
      const p=v.absent?chrHome(v.a):v.pos;
      return {id:v.a.id,x:p.x,y:p.y,z:p.z,tall:chrHeight(v.a),picture:this.thumbnail(chrPeople.indexOf(v.a.who),false),chosen:v===this.ghost||v.a.id===chosen};
    });
  }
  private pose(v:ChrTraveler, batch:ChrBatch, i:number, dt:number,eye:ChrPoint){
    const a=v.actor,p=v.pos,s=v.scale;
    a.root.x=p.x/s;a.root.y=p.y/s;a.root.z=p.z/s;a.root.yaw=p.yaw;
    const last=a.pose.walk.last;
    if(Math.hypot(last.x-a.root.x,last.z-a.root.z,last.y-a.root.y)>1.2){a.pose.reset();v.dirty=true;}
    v.elapsed+=dt;
    if(v.dirty||v.elapsed>=chrInterval[v.tier]){
      const at=v.toward??(v.distance<4?eye:undefined);
      a.input.look=at&&v.look.set(at.x/s,at.y/s,at.z/s);
      a.pose.step(a.root,Math.max(.001,Math.min(.1,v.elapsed)),a.ground,a.input);
      batch.bindings[i].solve(v.tier);
      v.elapsed=0;v.dirty=false;
    }
    batch.draw(i,v.tier);
  }
  private showGhost(p:ChrAnchor|undefined,dt:number,eye:ChrPoint){
    if(!p){
      if(this.preview){this.preview.dispose();this.preview=undefined;this.ghost=undefined;}
      return;
    }
    const draft=this.drafts.get(p.who);
    if(!draft){if(this.preview)this.preview.group.visible=false;return;}
    if(!this.ghost||this.ghost.a.who!==p.who||this.ghost.a.size!==p.size){
      this.preview?.dispose();
      const v=this.ghost=new ChrTraveler(this.f,p,draft,true);
      const batch=this.preview=new ChrBatch([v.actor]);
      batch.wear(this.f.blockout.coatings?.fine);
      batch.bindings[0].frame=new T.Matrix4().makeScale(v.scale,v.scale,v.scale);
      this.f.group.add(batch.group);
    }
    const v=this.ghost,batch=this.preview!;
    batch.group.visible=true;
    Object.assign(v.pos,chrHome(p));
    v.tier=1;
    batch.begin(eye);this.pose(v,batch,0,dt,eye);batch.finish();
  }
  update(dt:number,eye:ChrPoint,following:ReadonlySet<number>,preview:ChrAnchor|undefined,shelf?:"moving"|"still",g?:T.WebGLRenderer){
    this.sync();
    if(shelf && g)this.cards(g,dt,shelf==="moving");
    const recipe=this.f.recipe();
    if(this.failed.size&&!this.loading&&(this.pause-=dt)<=0){this.failed.clear();this.stale=true;}
    if(this.recipe!==recipe||this.stale)this.rebuild();
    this.showGhost(preview,dt,eye);
    if(!this.batch)return;
    const members=this.members;
    const limit=performance.now()+.65;
    let idle=0;
    while(idle<members.length && performance.now()<limit){
      const v=members[this.cursor++%members.length];
      if(v.journey||v.pursuit){v.plan();idle=0;}else idle++;
    }
    this.clock=sharedClock();
    for(const v of members)if(!v.hidden)
      v.move(this.clock,dt,eye,v.a.mode==="follow"&&following.has(v.a.id)&&!this.f.view.active,this.scenes?.part(v.a.id),this.scenes?.stood(v.a.id));
    this.order.sort((i,j)=>members[i].distance-members[j].distance);
    this.batch.begin(eye);
    let rank=0;
    for(const i of this.order){
      const v=members[i];
      if(v.absent || v.a.id===preview?.id)continue;
      v.tier=chrDetail(v.distance,rank++);
      this.pose(v,this.batch,i,dt,eye);
    }
    this.batch.finish();
  }
  stats(){return {pictures:!!this.moving.length,count:this.members.length,draws:this.batch?.draws??0,triangles:this.batch?.triangles??0,
    members:this.members.map(m=>({id:m.a.id,...m.pos,tier:m.tier,hidden:m.hidden,planning:!!m.journey&&!m.route}))};}
  get occupied(){return !!this.batch||!!this.preview||!!this.loading||!!this.failed.size;}
  clear(){
    this.loading?.abort();this.loading=undefined;this.current=undefined;
    this.queue.length=0;this.failed.clear();
    this.batch?.dispose();this.batch=undefined;
    this.preview?.dispose();this.preview=undefined;
    this.ghost=undefined;this.members=[];this.recipe=undefined;
  }
}
