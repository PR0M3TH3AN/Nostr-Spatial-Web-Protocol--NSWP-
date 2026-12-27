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
type Row=ReturnType<typeof readoutRow>&{without:Way;late:number};
export type Result={test:string;hz:number;load:Load|null;rows:Row[]};
export function summary(result:Result){
  const {rows,load,hz}=result;
  const baseline=rows.filter(r=>r.without==="All on");
  const lines=[result.test+" · All on"];
  for(const r of baseline){
    lines.push(r.name+" · "+r.fps+" pictures/s · "+r.late+"% late"+
      (r.workMs===null?"":" · "+r.workMs+" ms page work"));
  }
  lines.push("Average time each part adds per picture");
  for(const part of ways.slice(1)){
    let cost=0,work=0,samples=0;
    for(const all of baseline){
      const off=rows.find(r=>r.name===all.name&&r.without===part)!;
      cost+=1000/all.fps-1000/off.fps;
      if(all.workMs!==null&&off.workMs!==null){work+=all.workMs-off.workMs;samples++;}
    }
    lines.push(part+" · "+(cost/baseline.length).toFixed(2)+" ms"+
      (samples?" · "+(work/samples).toFixed(2)+" ms page work":""));
  }
  lines.push("Late means over one and a half frames at "+hz+" Hz.");
  lines.push("Negative means slower with that part off. Small differences can be noise.");
  if(load)lines.push(loadFigures(load));
  return lines;
}

export type Photo=(index:number,state:"on"|"off",calls:number,triangles:number)=>Promise<void>;
export class SpeedRun{
  private variant:Way|"All off"="All on";
  private hidden=new Map<Object3D,number>();
  private lamp?:SpotLight;
  private shadow=false;
  private cancelled=false;
  progress="";
  constructor(private f:Forge,private land:(p:Stop)=>Promise<void>,private short=false,private photo?:Photo){}
  cancel(){this.cancelled=true;}
  private change(next:Way|"All off"){
    for(const [mesh,mask] of this.hidden)mesh.layers.mask=mask;
    this.hidden.clear();
    if(this.lamp)this.lamp.castShadow=this.shadow;
    this.variant=next;
    const off=next==="All off";
    const f=this.f;
    f.blockout.previewSimple=off||next==="Near shapes";
    f.blockout.coatings.fine!.set(!off&&next!=="Wall detail");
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
    return new Promise<number>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error("The view did not finish lighting in time.")),Math.min(12000,until-performance.now()));
      let entered=false;
      f.sceneFrame=now=>{
        if(!this.cancelled&&session===f.headset){
          // Landing and the main draw can share a tick on the headset.
          if(!entered){entered=true;return;}
          if(!f.roomLight()||!f.previewPass!.fade.settled||f.blockout.coatings.fine!.preparing)return;
          if(!f.blockout.coatings.fine!.on){clearTimeout(timer);reject(Error("Wall detail did not load."));return;}
        }
        clearTimeout(timer);
        f.sceneFrame=undefined;
        resolve(now);
      };
    });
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
    f.frameBudget.hold();
    try{
      if(xr)load.start();
      for(const [i,p] of stops.entries()){
        check();
        this.progress=p.name+" · "+(i+1)+" of 5";
        await this.land(p);
        check();
        let last=await this.settle(until,session);
        const sequence:(Way|"All off")[]=order(seed,i);
        if(this.short&&this.photo)sequence.push("All off");
        for(const without of sequence){
          check();
          this.change(without);
          const gaps:number[]=[],calls:number[]=[],tris:number[]=[],work:number[]=[];
          await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error("The view did not finish lighting in time.")),
              Math.min(rests+measured+9000,until-performance.now()));
            let ready=0,first=0,prev=this.short?last:0;
            const finish=()=>{clearTimeout(timer);f.sceneFrame=undefined;resolve();};
            f.sceneFrame=(now,c,t,w)=>{
              if(this.cancelled||session!==f.headset)return finish();
              if(!ready){
                if(!f.roomLight()||!f.previewPass!.fade.settled||f.blockout.coatings.fine!.preparing)return;
                ready=now+rests;
              }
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
            await this.photo(i,without==="All on"?"on":"off",calls[0],tris[0]);
          if(without==="All off")continue;
          const row=this.short?{name:p.name,frames:gaps.length,fps:+(1000/gaps[0]).toFixed(1),calls:calls[0],triangles:tris[0],
            slowFrames:0,p50Ms:gaps[0],p95Ms:gaps[0],peakMs:gaps[0],workMs:null,workP95Ms:null,gpuMs:null}
            :readoutRow(p.name,gaps,calls,tris,work,null);
          const late=+(100*gaps.filter(ms=>ms>1500/hz).length/gaps.length).toFixed(1);
          result.rows.push({...row,without,late});
        }
        this.change("All on");
      }
      return result;
    }finally{
      this.change("All on");
      f.sceneFrame=undefined;
      f.frameBudget.release();
      result.load=await load.end();
    }
  }
}
