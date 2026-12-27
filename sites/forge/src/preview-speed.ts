import {SpotLight,type Object3D} from "three";
import {HeadsetLoad,loadFigures,type Load} from "./headset-load.js";
import {readoutRow,validHz} from "./test-readout.js";
import {furnitureTitle} from "./furniture-labels.js";
import type {Forge} from "./forge.js";
import type {Level} from "./preview-levels.js";

export type Stop={level:Level;name:string;x:number;y:number;z:number;yaw:number};
export const stops:Stop[]=[
  {level:"cabin",name:"Hearth",x:-2,y:.1,z:-.85,yaw:80},
  {level:"cabin",name:"Dining table",x:1.65,y:.1,z:-1.35,yaw:312},
  {level:"cabin",name:"Bedroom",x:-2,y:3.28,z:-2.95,yaw:0},
  {level:"bunker",name:"Guard desk",x:4.2,y:0,z:6.6,yaw:270},
  {level:"bunker",name:"Passage",x:0,y:0,z:-4,yaw:35}
];
const ways=["All on","Furniture","Near shapes","Lamp shadows","Daylight in rooms","Reflections","Wall detail"] as const;
type Way=typeof ways[number];
export function order(seed:number,i:number){
  // Each condition occupies five different time slots across the five views.
  return [0,1,6,2,5,3,4].map(n=>ways[(seed+n+i)%ways.length]);
}
const noLight="Room light didn't start here";
type Row=ReturnType<typeof readoutRow>&{without:Way;late:number;warning?:string;missingDetail?:boolean};
export type Result={test:string;hz:number;load:Load|null;rows:Row[]};
export function summary(result:Result){
  const {rows,load,hz}=result;
  const baseline=rows.filter(r=>r.without==="All on");
  const lines=[result.test+(baseline.some(r=>r.warning||r.missingDetail)?" · Available effects":" · All on")];
  for(const r of baseline){
    lines.push(r.name+" · "+r.fps+" pictures/s · "+r.late+"% late"+
      (r.workMs===null?"":" · "+r.workMs+" ms page work")+(r.warning?" · "+r.warning:"")+(r.missingDetail?" · Wall detail unavailable":""));
  }
  lines.push("Average time each part adds per picture");
  for(const part of ways.slice(1)){
    let cost=0,work=0,samples=0,views=0;
    for(const all of baseline){
      if(all.missingDetail&&part==="Wall detail")continue;
      if(all.warning&&(part==="Daylight in rooms"||part==="Reflections"||part==="Lamp shadows"))continue;
      views++;
      const off=rows.find(r=>r.name===all.name&&r.without===part)!;
      cost+=1000/all.fps-1000/off.fps;
      if(all.workMs!==null&&off.workMs!==null){work+=all.workMs-off.workMs;samples++;}
    }
    if(!views){lines.push(part+" · No views to compare");continue;}
    lines.push(part+" · "+(cost/views).toFixed(2)+" ms"+
      (samples?" · "+(work/samples).toFixed(2)+" ms page work":"")+(views===baseline.length?"":" · "+views+(part==="Wall detail"?" views":" lit views")));
  }
  lines.push("Late means over one and a half frames at "+hz+" Hz.");
  lines.push("Negative means slower with that part off. Small differences can be noise.");
  if(load)lines.push(loadFigures(load));
  return lines;
}

export type Photo=(index:number,state:"on"|"off",calls:number,triangles:number,warning?:string)=>Promise<void>;
export class SpeedRun{
  private variant:Way|"All off"="All on";
  private hidden=new Map<Object3D,number>();
  private lamp?:SpotLight;
  private shadow=false;
  private cancelled=false;
  private skipDetail=false;
  progress="";
  onProgress?:(message:string)=>void;
  private interrupt?:()=>void;
  get stopped(){return this.cancelled;}
  constructor(private f:Forge,private land:(p:Stop)=>Promise<void>,private short=false,private photo?:Photo){}
  cancel(){this.cancelled=true;this.interrupt?.();}
  private change(next:Way|"All off"){
    for(const [mesh,mask] of this.hidden)mesh.layers.mask=mask;
    this.hidden.clear();
    if(this.lamp)this.lamp.castShadow=this.shadow;
    this.variant=next;
    const off=next==="All off";
    const f=this.f;
    f.blockout.previewSimple=off||next==="Near shapes";
    f.blockout.coatings.fine!.set(!this.skipDetail&&!off&&next!=="Wall detail");
    f.previewPass!.omit=next==="Lamp shadows"||next==="Daylight in rooms"||next==="Reflections"||next==="All off"?next:undefined;
    if(off||next==="Furniture"){
      f.group.traverse(o=>{
        if(o.name==="studio-contact"||o.name.startsWith("forge-object-")&&furnitureTitle(o.name.slice(13))){
          this.hidden.set(o,o.layers.mask);
          o.layers.disableAll();
        }
      });
    }
    this.lamp=f.fx.root.children.find((o):o is SpotLight=>o instanceof SpotLight);
    this.shadow=this.lamp?.castShadow??false;
  }
  frame(){
    // The stock lamp updates its shadow flag each frame before rendering.
    if((this.variant==="Lamp shadows"||this.variant==="All off")&&this.lamp)this.lamp.castShadow=false;
  }
  // Prepare the complete view *before* picking the first omission. Otherwise a
  // missing table can get baked into the reflection for every run at this stop.
  private settle(until:number,session:Forge["headset"]){
    const f=this.f;
    return new Promise<{last:number;warning?:string}>(resolve=>{
      const finish=(last:number,warning?:string)=>{
        clearTimeout(timer);
        f.sceneFrame=this.interrupt=undefined;
        resolve({last,warning});
      };
      // One deadline per place. A late worker must not switch the light
      // halfway through a comparison or delay the other six conditions.
      const timer=setTimeout(()=>{
        if(!lightReady){
          f.roomLight(false);
          f.previewPass!.fade.clear();
        }
        finish(performance.now(),lightReady?undefined:noLight);
      },Math.min(3000,until-performance.now()));
      this.interrupt=()=>finish(0);
      let entered=false,lightReady=false;
      f.sceneFrame=now=>{
        if(this.cancelled||session!==f.headset)return finish(now);
        if(!entered){entered=true;return;}
        lightReady=f.roomLight()&&f.previewPass!.fade.settled;
        if(!lightReady||f.blockout.coatings.fine!.preparing)return;
        finish(now);
      };
    });
  }
  private async bounded(action:()=>Promise<void>,until:number){
    // Load and editor callbacks can outlive an interrupted run. The menu
    // also checks stopped before applying a deferred landing.
    let timer:ReturnType<typeof setTimeout>|undefined;
    const stop=new Promise<void>((_,reject)=>{
      this.interrupt=()=>reject(Error("Test stopped."));
      timer=setTimeout(()=>this.cancel(),Math.min(18000,until-performance.now()));
    });
    try{await Promise.race([action(),stop]);}
    finally{clearTimeout(timer);this.interrupt=undefined;}
  }
  async run():Promise<Result>{
    const f=this.f,session=f.headset,xr=!!session;
    const hz=validHz(session?.frameRate)??(xr?72:60);
    const result:Result={test:this.short?"Trial only":xr?"Headset speed test":"Short screen test",hz,load:null,rows:[]};
    const rests=this.short?0:xr?1000:350,measured=this.short?0:xr?5000:1200;
    const load=new HeadsetLoad(),seed=Math.floor(Math.random()*ways.length),until=performance.now()+235000;
    const check=()=>{
      if(this.cancelled||session!==f.headset||performance.now()>until)throw Error("Test stopped. Start again when ready.");
    };
    let disabled=false;
    f.frameBudget.hold();
    try{
      if(xr)load.start();
      for(const [i,p] of stops.entries()){
        check();
        this.progress=(i+1)+" of "+stops.length+" · "+p.name;
        this.onProgress?.(this.progress);
        await this.bounded(()=>this.land(p),until);
        check();
        if(disabled)f.roomLight(true,true);
        let {last,warning}=await this.settle(until,session);
        this.skipDetail=!f.blockout.coatings.fine!.on;
        disabled=!!warning;
        const sequence:(Way|"All off")[]=order(seed,i);
        if(this.short&&this.photo)sequence.push("All off");
        for(const without of sequence){
          check();
          this.change(without);
          const gaps:number[]=[],calls:number[]=[],tris:number[]=[],work:number[]=[];
          await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error("No picture arrived. Test stopped.")),
              Math.min(rests+measured+9000,until-performance.now()));
            let ready=0,first=0,prev=this.short?last:0;
            const finish=()=>{clearTimeout(timer);f.sceneFrame=this.interrupt=undefined;resolve();};
            this.interrupt=finish;
            f.sceneFrame=(now,c,t,w)=>{
              if(this.cancelled||session!==f.headset)return finish();
              if(!ready)ready=now+rests;
              if(now<ready)return;
              if(!prev){prev=first=now;return;}
              if(now<=prev)return;
              last=now;
              gaps.push(now-prev);calls.push(c);tris.push(t);work.push(w);prev=now;
              if(now-first>=measured&&gaps.length>=(this.short?1:3))finish();
            };
          });
          check();
          // Only the local picture trial counts one complete draw per setting.
          if(this.short&&this.photo&&(without==="All on"||without==="All off"))
            await this.bounded(()=>this.photo!(i,without==="All on"?"on":"off",calls[0],tris[0],warning),until);
          if(without==="All off")continue;
          const row=this.short?{name:p.name,frames:gaps.length,fps:+(1000/gaps[0]).toFixed(1),calls:calls[0],triangles:tris[0],
            slowFrames:0,p50Ms:gaps[0],p95Ms:gaps[0],peakMs:gaps[0],workMs:null,workP95Ms:null,gpuMs:null}
            :readoutRow(p.name,gaps,calls,tris,work,null);
          const late=+(100*gaps.filter(ms=>ms>1500/hz).length/gaps.length).toFixed(1);
          result.rows.push({...row,without,late,warning,missingDetail:this.skipDetail||undefined});
        }
        this.skipDetail=false;
        this.change("All on");
      }
      return result;
    }finally{
      this.skipDetail=false;
      this.change("All on");
      f.sceneFrame=this.interrupt=undefined;
      if(disabled)f.roomLight(true,true);
      f.frameBudget.release();
      result.load=await load.end();
    }
  }
}
