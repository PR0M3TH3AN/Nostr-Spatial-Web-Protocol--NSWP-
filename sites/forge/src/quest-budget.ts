// One fixed configuration for the lifetime of the shaders and XR layer.
// Switching profiles starts a fresh X10 page. No saved preferences or world fields.
import { x10Try, x10Menu } from "./address.js";
import { terrainTrials } from "./terrain-trials.js";
import { renderDefaults } from "./render-defaults.js";

export const profiles = {
  full: { name:"Full quality", scale:1 },
  native: { name:"Optimized · full size", scale:1 },
  "72": { name:"72 Hz target", scale:.75 },
  fast: { name:"Speed priority", scale:.6 },
  half: { name:"Half size test", scale:.5 },
  stress: { name:"Clarity limit test", scale:.4 },
} as const;
export type QuestPace = keyof typeof profiles;

export function paceFor(trial:boolean, search:string, fallback:QuestPace):QuestPace {
  if(!trial)return fallback;
  const choices=new URLSearchParams(search).getAll("pace");
  return choices.length===1 && Object.hasOwn(profiles, choices[0]) ? choices[0] as QuestPace : fallback;
}
export const questPace=paceFor(x10Try,typeof location==="undefined"?"":location.search,x10Menu ? "native" : renderDefaults.questPace);
export const questBudget=questPace!=="full";
// The optional full-resolution trial reuses the heightfield worker cuts
// without changing the XR layer, mask sampling or shader pressure.
export const fullSizeCuts=terrainTrials.farCuts && profiles[questPace].scale===1;
export const reducedTerrain=fullSizeCuts || profiles[questPace].scale<1;
// Both lower-bound trials use the same terrain rules as speed priority.
// They isolate pixel cost without lowering terrain detail another step.
export const speedTerrain=fullSizeCuts || profiles[questPace].scale<=profiles.fast.scale;
export function configureEyes(xr:{isPresenting:boolean;setFramebufferScaleFactor(n:number):void}, pace=questPace){
  const {scale}=profiles[pace];
  if(scale<1&&!xr.isPresenting)xr.setFramebufferScaleFactor(scale);
}
export function profileLine(pace:QuestPace,width:number|null,height:number|null){
  const {name,scale}=profiles[pace];
  return name+" · "+Math.round(scale*100)+"% requested"+(width&&height?" · "+width+" × "+height+" per eye":" · Size available in VR");
}

// Share the allowance with the horizon cut. The 512 KiB creation and
// upload limit stays independent. No larger individual transfers.
export function packetLimit(sourceBytes:number,horizonBytes:number,enabled=questBudget){
  const ceiling=(enabled?8:5)*1024*1024;
  const share=enabled ? .80 : .145;
  return Math.max(0,Math.min(ceiling,Math.max(512*1024,Math.floor(sourceBytes*share))-horizonBytes));
}

export function paceSummary(rows:readonly {fps?:number;tail?:{p95:number}}[]){
  if(!rows.length)return "No samples yet.";
  const onTime=rows.filter(r=>r.fps!==undefined && r.fps>=71.5 && r.tail && r.tail.p95<=1000/72+.25);
  return onTime.length+" of "+rows.length+" stops near 72 fps · page timing only (≥71.5 fps and p95 ≤14.14 ms).";
}

// A milliradian at full resolution and the equivalent footprint on the
// smaller layers. Never exceed the ordinary pressure cap of 1.39 mrad.
// The near radius, topology locks and exact paint exclusions still apply.
export function terrainPressure(level:number, inXR:boolean, pace=questPace){
  return inXR ? Math.max(level,Math.min(2,(1-profiles[pace].scale)/.14)) : level;
}
