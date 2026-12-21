import type { Address } from "./atlas-editor.js";

// Keep at most one verified neighbour. This is a hint only. A missing
// neighbour never displaces the active visit or blocks explicit travel.
export class DistrictStage<T> {
  private pending?: { step: Address; stop: AbortController; result: Promise<T|undefined> };
  ready?: T;
  private along=0;
  constructor(private drift=Infinity){}
  private cx=0;
  private cz=0;
  clear(){
    this.pending?.stop.abort();
    this.pending=undefined;
    this.ready=undefined;
    this.cx=this.cz=0;
  }
  approach(x:number,z:number,read:(step:Address,signal:AbortSignal)=>Promise<T>){
    const ax=Math.abs(x),az=Math.abs(z);
    if(Math.max(ax,az)<264){
      if(this.pending)this.clear();
      return;
    }
    if(Math.abs(x-this.cx)+Math.abs(z-this.cz)<4)return;
    this.cx=x;this.cz=z;
    const prior=this.pending?.step;
    if(prior && Math.abs(this.along-(prior[0]?z:x))<this.drift && x*prior[0]+z*prior[1]>=252 && Math.max(ax,az)-x*prior[0]-z*prior[1]<12)return;
    if(Math.max(ax,az)<276)return;
    this.pending?.stop.abort();
    const stop=new AbortController(),step:Address=ax>=az?[Math.sign(x),0]:[0,Math.sign(z)];
    this.ready=undefined;
    this.along=step[0]?z:x;
    this.pending={stop,step,result:read(step,stop.signal).then(value=>{
      if(this.pending?.stop===stop&&!stop.signal.aborted)this.ready=value;
      return value;
    }).catch(()=>undefined)};
  }
  take(step:Address){
    const stage=this.pending;
    if(stage && stage.step[0]===step[0] && stage.step[1]===step[1]){
      this.pending=undefined;
      this.ready=undefined;
      return stage.result;
    }
    this.clear();
  }
}
