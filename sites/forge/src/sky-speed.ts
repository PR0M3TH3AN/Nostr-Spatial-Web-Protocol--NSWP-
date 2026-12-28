import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";

export function skySpeed(kit:WorldKit, f:Forge){
  const c=kit.controls;
  let stop:(()=>void)|undefined, last:WeakRef<ReturnType<Forge["recipe"]>>|undefined;
  let lines:string[]=[];
  const available=()=>{
    const sky=f.blockout.state?.atmosphere;
    return !!sky && !sky.space;
  };
  const toggle=()=>{
    if(stop)return stop();
    if(!available() || f.sceneFrame || f.benchmarkFrame || !f.ready || f.transitioning ||
        f.busyDrawing || !f.group.visible || document.hidden || f.blockout.water.submerged){
      c.say("Stand in the open and finish loading or stop the other test first.");
      return;
    }
    const recipe=f.recipe();
    last=new WeakRef(recipe);
    lines=[];
    // Reserve the same clock as the map test during the optional import.
    const pending=()=>{};
    f.sceneFrame=pending;
    const complete=(result:string[])=>{
      if(f.sceneFrame===pending){
        f.sceneFrame=undefined;
        f.testClock.gpu.stop();
      }
      stop=undefined;
      lines=result;
      c.add();
    };
    const cancel=()=>complete([]);
    stop=cancel;
    c.add();
    return import("./sky-run.js").then(({startSkySpeed})=>{
      if(stop!==cancel)return;
      if(f.sceneFrame!==pending || f.benchmarkFrame || recipe!==f.recipe() || !available() || document.hidden ||
          !f.ready || !f.group.visible || f.transitioning || f.busyDrawing || f.blockout.water.submerged)return cancel();
      stop=startSkySpeed(kit,f,complete);
      if(!stop)cancel();
    },()=>{
      if(stop!==cancel)return;
      cancel();
      c.say("The sky test couldn’t load. Try again.");
    });
  };
  return {
    get active(){return !!stop;},
    rows(section:string,prefix:string,hidden:()=>boolean):UiAction[]{
      const id=prefix+"-sky";
      return [{
        id,section,label:()=>stop?"Stop sky test":"Sky on, sky off",
        hidden:()=>hidden() || (!stop && (!available() || !!f.sceneFrame || !!f.benchmarkFrame)), act:toggle,
      },...[0,1,2].map(i=>({
        id:id+"-"+i,section,kind:"line" as const,label:()=>lines[i]??"",act(){},
        hidden:()=>hidden() || !!f.sceneFrame || !lines[i] || last?.deref()!==f.recipe(),
      }))];
    },
  };
}
