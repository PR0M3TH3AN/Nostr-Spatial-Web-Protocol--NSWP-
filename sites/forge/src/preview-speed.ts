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
const ways=["All on","Furniture","Near shapes","Lamp shadows"] as const;
type Way=typeof ways[number];
export function order(seed:number,i:number){
  const sequence=[0,1,3,2];
  return sequence.map(n=>ways[(seed+n+i)%4]);
}
type Row=ReturnType<typeof readoutRow>&{without:Way;late:number};
export type Result={test:string;hz:number;load:Load|null;rows:Row[]};
export function summary(result:Result){
  const {rows,load,hz}=result;
  const lines=[result.test,"Late means over one and a half frames at "+hz+" Hz."];
  for(const all of rows.filter(r=>r.without==="All on")){
    lines.push(all.name+" · "+all.fps+" pictures/s · "+all.late+"% late · "+all.calls+" draws · "+all.triangles+" triangles");
    lines.push("Cost in ms per picture · "+ways.slice(1).map(w=>{
      const off=rows.find(r=>r.name===all.name&&r.without===w)!;
      return w+" "+(1000/all.fps-1000/off.fps).toFixed(2);
    }).join(" · "));
  }
  lines.push("Negative means slower with that part off. Small differences can be noise.");
  if(load)lines.push(loadFigures(load));
  return lines;
}

export class SpeedRun{
  private variant:Way="All on";
  private hidden=new Map<Object3D,number>();
  private lamp?:SpotLight;
  private shadow=false;
  private cancelled=false;
  progress="";
  constructor(private f:Forge,private land:(p:Stop)=>Promise<void>,private short=false){}
  cancel(){this.cancelled=true;}
  private change(next:Way){
    for(const [mesh,mask] of this.hidden)mesh.layers.mask=mask;
    this.hidden.clear();
    if(this.variant==="Lamp shadows"&&this.lamp)this.lamp.castShadow=this.shadow;
    this.variant=next;
    this.f.blockout.previewSimple=next==="Near shapes";
    if(next==="Furniture"){
      this.f.group.traverse(o=>{
        if(o.name.startsWith("forge-object-")&&furnitureTitle(o.name.slice(13))){
          this.hidden.set(o,o.layers.mask);
          o.layers.disableAll();
        }
      });
    }
    this.lamp=this.f.fx.root.children.find((o):o is SpotLight=>o instanceof SpotLight);
    this.shadow=this.lamp?.castShadow??false;
  }
  frame(){
    // The stock lamp updates its shadow flag each frame before rendering.
    if(this.variant==="Lamp shadows"&&this.lamp)this.lamp.castShadow=false;
  }
  async run():Promise<Result>{
    const f=this.f,session=f.headset,xr=!!session;
    const hz=validHz(session?.frameRate)??(xr?72:60);
    const result:Result={test:this.short?"Trial only":xr?"Headset speed test":"Short screen test",hz,load:null,rows:[]};
    const rests=this.short?20:xr?1000:500,measured=this.short?40:xr?5000:1800;
    const load=new HeadsetLoad(),seed=Math.floor(Math.random()*4),until=performance.now()+170000;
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
        for(const without of order(seed,i)){
          check();
          this.change(without);
          const gaps:number[]=[],calls:number[]=[],tris:number[]=[],work:number[]=[];
          await new Promise<void>((resolve,reject)=>{
            const timer=setTimeout(()=>reject(Error("No frames to measure.")),rests+measured+4500);
            let ready=0;
            let first=0,prev=0;
            f.sceneFrame=(now,c,t,w)=>{
              if(!ready)ready=now+rests;
              if(now<ready)return;
              if(!prev){prev=first=now;return;}
              gaps.push(now-prev);calls.push(c);tris.push(t);work.push(w);prev=now;
              if((now-first>=measured&&gaps.length>=(this.short?1:3))||this.cancelled){
                clearTimeout(timer);f.sceneFrame=undefined;resolve();
              }
            };
          });
          check();
          // Software XR in the local trial can take longer than the short sample itself.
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
