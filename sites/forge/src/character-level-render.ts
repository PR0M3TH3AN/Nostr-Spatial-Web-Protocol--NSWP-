import * as T from "three";
import { ChrActor } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { ChrCards } from "./character-cards.js";
import { chrExample } from "./character-examples.js";
import { chrRequest } from "./character-quest.js";
import { chrPeople,chrRadius,type ChrAnchor,type ChrPerson } from "./character-level-data.js";
import { chrCircuit,chrContacts,chrGap,chrHome,chrLand,chrPath,chrRoam,chrTrack,chrTravel,type ChrRoute } from "./character-level-route.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";
import type { ChrDraft } from "./character-commands.js";
import type { Forge } from "./forge.js";
import { sharedClock } from "./flicker.js";

class ChrTraveler {
  readonly actor;
  readonly pos;
  readonly start;
  readonly land;
  readonly scale;
  readonly speed;
  readonly look = new T.Vector3();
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
  constructor(f:Forge,readonly a:ChrAnchor,draft:ChrDraft,ghost=false){
    this.actor=new ChrActor(draft);
    this.scale=a.size/100;
    this.speed=this.actor.speed*this.scale;
    this.land=chrLand(f,a);
    this.start=chrHome(a);
    let home=this.land.clear(this.start.x,this.start.z,this.start.y);
    if(home===null&&!ghost&&f.blockout.terrain){
      const ground=f.blockout.terrain(a.x,a.z)/1000;
      if(Math.abs(ground-this.start.y)>.31)home=this.land.clear(this.start.x,this.start.z,ground);
    }
    if(home===null && !ghost)this.hidden=true;
    else this.start.y=home??this.start.y;
    this.pos={...this.start};
    this.actor.ground=chrContacts(this.land.solid,this.scale,this.actor.root);
    if(!this.hidden&&!ghost&&a.mode==="roam")this.journey=chrCircuit(a,this.start,this.land.clear);
  }
  plan(){
    if(this.journey){
      const part=this.journey.next();
      if(part.done){this.route=part.value;this.journey=undefined;this.actor.pose.reset();this.dirty=true;}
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
      this.pursuit=chrPath({...p},goal,this.land.clear,{...p},14);
    }
    if(this.route&&!this.pursuit){
      this.walking+=Math.min(d-stop,dt*this.speed*(d>3?1.65:1));
      chrTravel(this.route,this.walking,p);
    }
  }
  move(now:number,dt:number,eye:ChrPoint,follow:boolean){
    if(this.a.mode==="roam"&&this.route)chrRoam(this.route,this.a,now,this.speed,this.pos);
    else if(follow)this.follow(dt,eye);
    else if(this.a.mode==="follow"){
      if(this.route||this.pursuit||chrGap(this.start,this.pos)>.01)this.actor.pose.reset();
      this.route=this.pursuit=undefined;this.after=0;
      Object.assign(this.pos,this.start);
    }
    const p=this.pos;
    this.distance=Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
  }
}

export function chrDetail(distance:number,rank:number){
  return distance<6 && rank<4 ? 0 : distance<16 ? 1 : 2;
}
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
          this.failed.add(who);this.warn("Couldn’t load "+who+". Open Characters again to retry.");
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
    this.failed.clear();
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
  private cards(g:T.WebGLRenderer,dt:number){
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
    if(!this.slots.length)return;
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
    for(const a of list){
      const draft=this.drafts.get(a.who);
      if(draft){
        // A worker finishing the next figure must not restart a walk
        // already in progress on this very same level.
        const existing=this.recipe===r&&this.members.find(v=>v.a===a);
        const traveler=existing||new ChrTraveler(this.f,a,draft);
        traveler.dirty=true;
        actors.push(traveler);
      }
      else this.request(a.who,true);
    }
    this.preview?.dispose();this.preview=undefined;this.ghost=undefined;
    this.recipe=r;
    this.stale=false;
    this.batch?.dispose();
    this.batch=undefined;
    this.members=actors;
    this.order=actors.map((_,i)=>i);
    if(actors.length){
      const batch=this.batch=new ChrBatch(actors.map(v=>v.actor));
      actors.forEach((v,i)=>batch.bindings[i].frame=new T.Matrix4().makeScale(v.scale,v.scale,v.scale));
      batch.group.name="Level characters";
      this.f.group.add(batch.group);
    }
  }
  blocked(id:number){return this.members.some(v=>v.a.id===id&&v.hidden);}
  at(id:number){return this.members.find(v=>v.a.id===id&&!v.hidden&&!v.journey)?.pos;}
  private pose(v:ChrTraveler, batch:ChrBatch, i:number, dt:number,eye:ChrPoint){
    const a=v.actor,p=v.pos,s=v.scale;
    a.root.x=p.x/s;a.root.y=p.y/s;a.root.z=p.z/s;a.root.yaw=p.yaw;
    const last=a.pose.walk.last;
    if(Math.hypot(last.x-a.root.x,last.z-a.root.z,last.y-a.root.y)>1.2){a.pose.reset();v.dirty=true;}
    v.elapsed+=dt;
    if(v.dirty||v.elapsed>=chrInterval[v.tier]){
      a.input.look=v.distance<4?v.look.set(eye.x/s,eye.y/s,eye.z/s):undefined;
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
      batch.bindings[0].frame=new T.Matrix4().makeScale(v.scale,v.scale,v.scale);
      this.f.group.add(batch.group);
    }
    const v=this.ghost,batch=this.preview!;
    batch.group.visible=true;
    Object.assign(v.pos,chrHome(p));
    v.tier=1;
    batch.begin();this.pose(v,batch,0,dt,eye);batch.finish();
  }
  update(dt:number,eye:ChrPoint,following:ReadonlySet<number>,preview:ChrAnchor|undefined,browsing:boolean,g?:T.WebGLRenderer){
    this.sync();
    if(browsing && g)this.cards(g,dt);
    const recipe=this.f.recipe();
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
      v.move(this.clock,dt,eye,v.a.mode==="follow"&&following.has(v.a.id)&&!this.f.view.active);
    this.order.sort((i,j)=>members[i].distance-members[j].distance);
    this.batch.begin();
    let rank=0;
    for(const i of this.order){
      const v=members[i];
      if(v.hidden || v.journey || v.a.id===preview?.id)continue;
      v.tier=chrDetail(v.distance,rank++);
      this.pose(v,this.batch,i,dt,eye);
    }
    this.batch.finish();
  }
  stats(){return {pictures:!!this.moving.length,count:this.members.length,draws:this.batch?.draws??0,triangles:this.batch?.triangles??0,
    members:this.members.map(m=>({id:m.a.id,...m.pos,tier:m.tier,hidden:m.hidden,planning:!!m.journey}))};}
  get occupied(){return !!this.batch||!!this.preview||!!this.loading||!!this.failed.size;}
  clear(){
    this.loading?.abort();this.loading=undefined;this.current=undefined;
    this.queue.length=0;this.failed.clear();
    this.batch?.dispose();this.batch=undefined;
    this.preview?.dispose();this.preview=undefined;
    this.ghost=undefined;this.members=[];this.recipe=undefined;
  }
}
