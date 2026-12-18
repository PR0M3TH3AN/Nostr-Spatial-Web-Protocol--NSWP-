import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import stops from "./benchmark-route.json";

const seconds=3;
const route=stops as [string,number,number,number][];
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function q(xs:number[],p:number){
  return +xs.sort((a,b)=>a-b)[Math.ceil(p*xs.length)-1].toFixed(2);
}
export function sampleView(name:string,frames:number[][],split:number){
  const steady=frames.slice(split);
  if(!split || steady.length<3 || steady.some(f=>!f[1] || !f[2]))throw Error("Incomplete view");
  const gaps=steady.map(f=>f[0]);
  return {name,frames:gaps.length,p50Ms:q(gaps,.5),p95Ms:q(gaps,.95),peakMs:q(gaps,1),
    transitionPeakMs:q(frames.slice(0,split).map(f=>f[0]),1),calls:q(steady.map(f=>f[1]),.5),
    triangles:q(steady.map(f=>f[2]),.5),slowPct:100*gaps.filter(g=>g>1500/72).length/gaps.length};
}

// Private on-device file. This never enters either analytics or BitPulse's report flow.
export function installBenchmark(kit:WorldKit,forge:Forge,sharing:()=>boolean,save:(data:object,name:string)=>void){
  const xr=kit.editorXR?.();
  const {controls}=kit;
  let confirm=false, running=false, status="", result:object|undefined, aborted=false;
  const available=()=>!!xr?.isPresenting && !!forge.stream?.bundled && forge.published && !forge.team?.active &&
    forge.performanceSample?.test==="bellwater640" && !sharing();
  const lowPoly=()=>forge.blockout.planting.lowPoly;
  const stop=()=>{if(running)aborted=true;};
  const hide=()=>{if(document.hidden)stop();};
  function refresh(){
    const hz=xr?.getSession()?.frameRate;
    return hz && Number.isFinite(hz) && hz>0 && hz<=500 ? hz : null;
  }
  async function start(declared=false){
    const session=xr?.getSession(), stream=forge.stream, build=runningBuild();
    if(!available() || lowPoly() || !session || running || !confirm || !build || result)return;
    confirm=false;
    running=true;
    aborted=false;
    // A declaration is never substituted for an observed refresh rate.
    const reported=refresh(), hz=reported ?? (declared?72:null);
    const refreshSource=reported?"session":declared?"declared":"unknown";
    const valid=()=>!aborted && !document.hidden && available() && !lowPoly() && stream===forge.stream && xr?.getSession()===session &&
      refresh()===reported && (!session.visibilityState||session.visibilityState==="visible") &&
      !kit.editingBlocked?.() && !kit.crossingActive?.();
    const guard=()=>{if(!valid())throw Error("Interrupted");};
    const rows=[];
    let view="";
    try{
      controls.add();
      kit.closeEditor?.();
      document.addEventListener("visibilitychange",hide);
      session.addEventListener("visibilitychange",stop);
      session.addEventListener("end",stop);
      await wait(450);
      for(const [name,x,z,yaw] of route){
        view=name;
        const frames:number[][]=[];
        let prev=performance.now(), measuring=false;
        const inPlace=()=>Math.hypot(kit.head.x-x,kit.head.z-z)<=1;
        const deadline=prev+45000;
        forge.benchmarkFrame=(now,calls,triangles)=>{
          if(!valid() || (measuring && !inPlace()) || frames.length>=12000){stop();return;}
          frames.push([now-prev,calls,triangles]);
          prev=now;
        };
        const settle=async(landed:boolean)=>{
          for(;;){
            guard();
            const a=forge.adaptiveReading();
            if(a.failed || a.stream?.failures || performance.now()>deadline)throw Error("Loading failed");
            if(!a.busy && (!landed || (a.focus && Math.hypot(a.focus.x-x,a.focus.z-z)<9 && inPlace())))return;
            await wait(60);
          }
        };
        await settle(false);
        if(!await forge.benchmarkLanding(x,z,yaw,valid))throw Error("Landing unavailable");
        await wait(450);
        await settle(true);
        measuring=true;
        await wait(250);
        guard();
        const split=frames.length;
        await wait(seconds*1000);
        guard();
        forge.benchmarkFrame=undefined;
        const a=forge.adaptiveReading();
        if(a.busy||a.failed||a.stream?.failures||!inPlace())throw Error("View changed");
        rows.push(sampleView(name,frames,split));
      }
      result={version:1,route:"bellwater640-1",device:"quest_3s",profile:"quest3s-default",build,hz,refreshSource,seconds,rows};
      status="9 views complete · Save JSON in View";
    } catch {
      status="Comparison stopped"+(view?" at "+view:"")+" · discarded";
    }finally{
      forge.benchmarkFrame=undefined;
      document.removeEventListener("visibilitychange",hide);
      session.removeEventListener("visibilitychange",stop);
      session.removeEventListener("end",stop);
      running=false;
      controls.add();
      controls.say(status);
    }
  }
  const section="view";
  controls.add(
    {id:"forge-route",section,hidden:()=>!available()||!!result,label:()=>running?"Stop comparison":confirm?"Cancel comparison":"Quest 3S · Compare locally",
     act(){if(running)stop();else{confirm=!confirm;status="";controls.add();}}},
    {id:"forge-route-profile",section,kind:"line",hidden:()=>!available()||!confirm||!lowPoly(),
      label:"For a matching comparison, turn off Low-poly trees in Travel.",act(){}},
    {id:"forge-route-notice",section,kind:"line",hidden:()=>!available()||!confirm||lowPoly(),
      label:"9 automatic teleports with turns. Stay still and look ahead. Open menu to stop. Local timings and draw counts only.",act(){}},
    {id:"forge-route-start",section,hidden:()=>!available()||!confirm||lowPoly(),
      label:()=>refresh()?"Start on Quest 3S · "+refresh()+" Hz":"Start · Unknown Hz, no estimate",act:()=>{void start();}},
    {id:"forge-route-start72",section,hidden:()=>!available()||!confirm||lowPoly()||refresh()!==null,
      label:"I confirm 72 Hz · Start",act:()=>{void start(true);}},
    {id:"forge-route-status",section,kind:"line",hidden:()=>!status||running,label:()=>status,act(){}},
    {id:"forge-route-save",section,hidden:()=>!result,label:"Save comparison JSON",act(){if(result)save(result,"forge-quest3s-640.json");}},
    {id:"forge-route-discard",section,hidden:()=>!result,label:"Discard comparison",act(){result=undefined;status="";controls.add();}}
  );
  return ()=>running;
}
