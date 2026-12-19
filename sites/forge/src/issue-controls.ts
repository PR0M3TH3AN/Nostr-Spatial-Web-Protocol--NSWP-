import { arrivesUnseen } from "nswp-sdk/menu";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { allowed, ErrorSharing } from "./editor-errors.js";
import { publicSampleUrl } from "./stress-share.js";

// Mounted only in an editor build with a matching collector. Keep consent
// separate from visits, performance tests and the document being edited.
export function installErrorSharing(kit:WorldKit,f:Forge) {
  const current=()=>{
    try {
      const sample=f.editorSample;
      if(!sample || f.playing || f.hydrating || f.team?.active || f.team?.blocked ||
        f.stream || f.pen.enabled || f.bench?.active || f.panel==="comments" || f.panel==="team" ||
        !allowed(window) || arrivesUnseen())return;
      const xr=kit.editorXR?.();
      if(xr?.isPresenting && xr.getSession()?.visibilityState!=="visible")return;
      return publicSampleUrl(location.href,sample.test,false) ? sample : undefined;
    }catch{return;}
  };
  const sharing=new ErrorSharing(current);
  f.issues.share=sharing.send;
  f.issues.stopSharing=()=>sharing.stop();
  const stop=()=>{sharing.stop();kit.controls.add();};
  window.addEventListener("pagehide",stop);
  window.addEventListener("storage",e=>{
    if(!e.key||e.key==="bitpulse.usage.v1"||e.key==="nswp:unseen")stop();
  });
  kit.controls.add({
    id:"fg-access-share-issues",section:"world-settings",hidden:()=>!current(),
    label:()=>sharing.enabled?"Stop sharing editor errors":"Share editor errors with BitPulse for this session",
    on:()=>sharing.enabled, act:()=>{sharing.toggle();kit.controls.add();},
  },{
    id:"fg-access-issue-fields",section:"world-settings",kind:"line",hidden:()=>!current(),
    label:"Stays on through edits. Only tool, action, reason and outcome. No text or map data. Network providers see your IP.",
    act(){},
  });
}
