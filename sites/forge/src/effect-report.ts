import {quality,policyCodes,activeQuality} from "./quality-trials.js";
// One aggregate for each completed group. Test-authored codes only. Never
// send scene objects, contacts, poses, asset names or individual frame logs.
import { runningBuild } from "nswp-sdk/three";
import type { WorldKit } from "../../shared/world.js";
import { freshHex, knownBuild, rateOf } from "./room-costs-body.js";
import type { CostTurn } from "./room-costs-plan.js";
import { rateBefore } from "./speed-report.js";
import { sessionOf } from "./test-readout.js";
import { goesByItself, keep, ranAs, send, type Result } from "./outbox.js";

const columns = [["fps","fps"],["frames","count"],["elapsed","ms"],["worst","ms"],["cpu","ms"],["gpu","ms"],
  ["draws","count"],["triangles","count"],["programs","count"],["first-shot","ms"]] as const;
const value = (n:number|null|undefined, scale=1) =>
  n!=null && Number.isFinite(n) && n>=0 && n*scale<=(scale===100?6000000:100000000) ? Math.round(n*scale) : null;

export function effectTable(glass:boolean, turns:readonly CostTurn<string>[], shot?:number) {
  const trial=activeQuality!=="reference";
  return {suite:(glass?"x10-window":"x10-desk")+(trial?"-trial":""),
    columns:trial?[...columns,["quality-1","count"],["quality-2","count"]] as const:columns,
    rows:turns.map(t=>[t.name==="shootGlass"?"shoot-glass":t.name,
      value(t.frames/t.seconds,100),value(t.frames),value(t.seconds*1000,100),value(t.longestMs,100),value(t.cpuMs,100),value(t.gpuMs,100),
      value(t.draws),value(t.triangles),value(t.programs),t.name===(glass?"shootGlass":"firing")?value(shot,100):null,...(trial?policyCodes(quality):[])])};
}
type Table=ReturnType<typeof effectTable>|ReturnType<typeof import("./shot-table.js").shotTable>|NonNullable<ReturnType<typeof import("./quality-table.js").qualityTable>>;
export type EffectReport = Table & {
  v:19;project:"forge";test:"metrics";synthetic:boolean;nonce:string;build:string;session:"xr"|"xr-emulated";
  ran:ReturnType<typeof ranAs>;load:null;hz:number|null;refreshSource:"session"|"declared"|null;
};
export function reportEffects(kit:WorldKit, inXR:boolean, table:Table) {
  const session=sessionOf(inXR),build=runningBuild();
  if(session==="desktop-flat"||!knownBuild(build)||!goesByItself())return;
  const body:EffectReport={v:19,project:"forge",test:"metrics",synthetic:"__xr" in globalThis,
    nonce:freshHex(),build,session,ran:ranAs(session),load:null,...rateOf(rateBefore(kit.editorXR?.(),session)),...table};
  if(JSON.stringify(body).length>4096)return;
  const result:Result={own:true,body,load:null,state:"unconfirmed"};
  keep(result);
  void send(result,()=>kit.controls.add());
  return result;
}
