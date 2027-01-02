// A common allowance for optional in-play work, measured at the point of
// admission. Never skip a live edit, collision update or visible source mesh.
import {quality} from "./quality-trials.js";

type Owner="region"|"terrain"|"plants";
const entry=()=>({bytes:0,ms:0,items:0,skips:0,oversize:0,maxWait:0});
export class StreamBudget {
  active=false;
  private previous?:number;
  private pressure=0;
  // Only the oldest still-requested item may exceed the soft allowance,
  // after three deferrals. Tickets retain no mesh, scene or stale job.
  private waiting=new WeakMap<object,{id:number;since:number;last:number}>();
  private serial=0;
  private first=Infinity;
  private due=Infinity;
  private bytes=0;
  private ms=0;
  readonly totals={frames:0,misses:0,region:entry(),terrain:entry(),plants:entry()};
  constructor(private readonly trial:number){}
  frame(playing:boolean,hz:number,now=performance.now()){
    this.active=playing && !!this.trial;
    if(!this.active){
      if(this.previous!==undefined)this.waiting=new WeakMap();
      this.previous=undefined;this.pressure=0;this.first=this.due=Infinity;return;
    }
    this.due=this.first;
    this.first=Infinity;
    this.totals.frames++;
    if(this.previous!==undefined && now-this.previous>1500/hz){
      this.pressure=3;this.totals.misses++;
    }else this.pressure=Math.max(0,this.pressure-1);
    this.previous=now;
    const factor=(this.pressure? .5:1)*(this.trial===2? .5:1);
    this.ms=factor;
    this.bytes=512*1024*factor;
  }
  get remainingMs(){return this.active?Math.max(0,this.ms):Infinity;}
  get remainingBytes(){return this.active?Math.max(0,this.bytes):Infinity;}
  admit(owner:Owner,bytes=0,key?:object){
    if(!this.active)return true;
    if(this.ms>0 && bytes<=this.bytes){
      if(key)this.waiting.delete(key);
      return true;
    }
    const stats=this.totals[owner];
    if(key){
      const frame=this.totals.frames;
      let ticket=this.waiting.get(key);
      if(!ticket || ticket.last<frame-1){
        ticket={id:++this.serial,since:frame,last:frame};
        this.waiting.set(key,ticket);
      }
      ticket.last=frame;
      const age=frame-ticket.since;
      stats.maxWait=Math.max(stats.maxWait,age);
      if(age>=3 && ticket.id===this.due){
        stats.oversize++;
        this.waiting.delete(key);
        this.due=Infinity;
        return true;
      }
      this.first=Math.min(this.first,ticket.id);
    }
    stats.skips++;
    return false;
  }
  charge(owner:Owner,bytes:number,started:number,now=performance.now()){
    if(!this.active)return;
    const ms=Math.max(0,now-started);
    this.ms-=ms;this.bytes-=bytes;
    const stats=this.totals[owner];
    stats.items++;stats.bytes+=bytes;stats.ms+=ms;
  }
}
export const streamBudget=new StreamBudget(quality.stream);
