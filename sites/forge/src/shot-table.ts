import type {WorldKit} from "../../shared/world.js";
import type {Forge} from "./forge.js";
import {policyCodes,quality} from "./quality-trials.js";

// A warm-up or a prior round may have used the torch. Difference the two
// counters around each scripted shot instead of treating the page's first
// shadow as the first shot in this test.
export function shotState(kit:WorldKit,forge:Forge){
  const info=kit.drawnWith?.renderer.info;
  const {firstShot:a,repeatShots:b}=forge.torch.depthStats;
  return {checks:a.checks+b.checks,cache:a.cacheMs+b.cacheMs,submits:a.submits+b.submits,
    shadow:a.submitMs+b.submitMs,programs:info?.programs?.length??0,
    meshes:info?.memory.geometries??0,textures:info?.memory.textures??0};
}
type State=ReturnType<typeof shotState>;
export function shotReading(before:State,after:State,delay:number,draws:number,triangles:number){
  const added=(key:keyof State)=>Math.max(0,after[key]-before[key]);
  return {delay,draws,triangles,submits:added("submits"),
    shadow:added("submits")?added("shadow"):null,cache:added("checks")?added("cache"):null,
    programs:added("programs"),meshes:added("meshes"),textures:added("textures")};
}
type Reading=ReturnType<typeof shotReading>;
export function shotTable(glass:boolean,shots:Reading[]){
  const columns=[["quality-1","count"],["quality-2","count"],["shots","count"],["delay","ms"],
    ["shadow-cpu","ms"],["shadow-work","ms"],["shadow-draws","count"],["draws","count"],
    ["triangles","count"],["programs","count"],["mesh","count"],["textures","count"]] as const;
  const rows=[shots.slice(0,1),shots.slice(1)].filter(group=>group.length).map((group,index)=>{
    const mean=(k:keyof Reading,scale=1)=>{
      const ns=group.map(g=>g[k]).filter((v):v is number=>v!==null && Number.isFinite(v));
      if(!ns.length)return null;
      const n=Math.round(ns.reduce((a,b)=>a+b,0)*scale/ns.length);
      return n>=0 && n<=(scale===1?1e8:6e6)?n:null;
    };
    return [index?"average-shot":"first-shot",...policyCodes(quality),group.length,mean("delay",100),
      mean("shadow",100),mean("cache",100),mean("submits"),mean("draws"),mean("triangles"),
      mean("programs"),mean("meshes"),mean("textures")];
  });
  return {suite:glass?"x10-window-shot":"x10-desk-shot",columns,rows};
}
