import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { ask72, holdDetail, readoutRow, validHz } from "./test-readout.js";

// Measure both ends with the sky off, so a slow change in temperature
// or background work favours neither side. No camera or recipe changes.
const order = [false,true,true,false];
const warmup = 1500, duration = 6000;
class Samples {
  private columns = Array.from({length:4},()=>new Float64Array(8192));
  private n=0;
  private gpu:number[]=[];
  add(gap:number, calls:number, triangles:number, work:number){
    const i=this.n++;
    if(!(gap>0) || i>=this.columns[0].length)throw Error("Invalid timing");
    this.columns[0][i]=gap;
    this.columns[1][i]=calls;
    this.columns[2][i]=triangles;
    this.columns[3][i]=work;
  }
  end(ms:number|null){ if(ms!==null)this.gpu.push(ms); }
  line(name:string){
    const col=(i:number)=>this.columns[i].subarray(0,this.n);
    const [a,b]=this.gpu;
    const r=readoutRow(name,col(0),col(1),col(2),col(3),b===undefined?null:(a+b)/2);
    return name+" · "+r.fps+" FPS · p95 "+r.p95Ms+" ms · "+r.calls+" draws"+
      (r.workP95Ms===null?"":" · page p95 "+r.workP95Ms+" ms")+
      (r.gpuMs===null?" · GPU unavailable":" · main GPU "+r.gpuMs+" ms");
  }
}

export function startSkySpeed(kit:WorldKit,f:Forge,complete:(lines:string[])=>void,scenery=false){
  const c=kit.controls;
  const recipe=f.recipe(), xr=f.inXR, play=f.playing, mode=f.previewMode.mode, light=f.previewMode.lighting;
  const baked=f.bakedGround, plants=f.blockout.planting;
  const simple=plants.lowPoly, middle=plants.middleLOD, overview=f.view.active;
  const manager=kit.editorXR?.(), session=manager?.getSession();
  const rate=()=>xr?validHz(session?.frameRate):null;
  const a=f.blockout.atmosphere;
  if(!scenery && !a.weatherAir && !a.reading().clouds && !a.skyEffectOn("front") && !a.skyEffectOn("valley")){
    c.say("Choose cloud cover, mist or a storm first.");
    return;
  }
  if(scenery && !play && mode!=="game"){
    c.say("Choose Game lighting to test far scenery.");
    return;
  }
  const hold=holdDetail(f.frameBudget,f.stream?.pressure,()=>f.widenDetail());
  const effects=scenery ? undefined : a.holdSkyTest();
  const ring=scenery ? f.skybox.holdTest() : undefined;
  const sky=effects ?? ring!, gpu=f.testClock.gpu;
  const name=scenery?"Far scenery":"Sky";
  const label=effects ? [effects.weather && "One air",effects.shade && "Cloud shadows",effects.banks && "Banks",effects.towers && "Towers",
    effects.mist && "Mist",effects.storm && "Storm overhead"].filter(Boolean).join(" + ") : name;
  const samples=[new Samples(),new Samples()];
  let phase=0, first:number|undefined, start:number|undefined, prev=0, hz:number|null|undefined, waiting=true;
  let waitFrom:number|undefined;
  const asked=session?ask72(session):undefined;
  let over=false;
  const cancel=()=>finish(name+" test interrupted");
  function finish(message:string, result:string[]=[]){
    if(over)return;
    over=true;
    document.removeEventListener("visibilitychange",cancel);
    session?.removeEventListener("end",cancel);
    session?.removeEventListener("visibilitychange",cancel);
    f.sceneFrame=undefined;
    gpu.stop();
    sky.release();
    hold.release();
    void asked?.then(async back=>{
      if(back && manager?.getSession()===session){
        try{await back();}catch{c.say("Check the headset refresh setting.");}
      }
    });
    complete(result);
    c.say(message);
  }
  document.addEventListener("visibilitychange",cancel);
  session?.addEventListener("end",cancel);
  session?.addEventListener("visibilitychange",cancel);
  gpu.stop();
  sky.show(order[0]);
  void Promise.all([sky.ready,asked]).then(()=>{waiting=false;},cancel);
  f.sceneFrame=(now,calls,triangles,work)=>{
    if((!scenery && (!f.blockout.state.atmosphere || f.blockout.state.atmosphere.space)) || f.recipe()!==recipe || f.transitioning || f.busyDrawing || !f.group.visible ||
        f.view.active!==overview || f.bakedGround!==baked || simple!==plants.lowPoly || middle!==plants.middleLOD ||
        f.benchmarkFrame || f.inXR!==xr || f.playing!==play || f.blockout.water.submerged ||
        f.previewMode.mode!==mode || f.previewMode.lighting!==light || !sky.same() ||
        (hz!==undefined && rate()!==hz))return cancel();
    try {
      waitFrom??=now;
      if(waiting || f.settling){
        if(start!==undefined || now-waitFrom>30000)cancel();
        first=undefined;
        return;
      }
      first??=now;
      if(start===undefined){
        if(now-first<warmup)return;
        if(ring && ring.drawn()!==order[phase])return finish("Scenery test interrupted. Face the scenery in Game lighting.");
        hz=rate();
        start=prev=now;
        gpu.stop();
        return;
      }
      const row=samples[+order[phase]];
      // Three resets the main render counters after the shared strip.
      const strip=Number(!!a.skyPreview?.sliceDrawn);
      row.add(now-prev,calls+strip,triangles+2*strip,work);
      prev=now;
      if(now-start<duration)return;
      row.end(gpu.take());
      if(++phase===order.length){
        finish(name+" test complete",[
          label+" · "+(xr?"VR":"Desk")+(hz?" · "+hz+" Hz":""),
          samples[1].line(name+" on"),samples[0].line(name+" off"),
        ]);
        return;
      }
      start=first=waitFrom=undefined;
      sky.show(order[phase]);
    }catch{cancel();}
  };
  kit.closeEditor?.();
  c.say("Hold the same view for 30 seconds · "+label);
  return cancel;
}
