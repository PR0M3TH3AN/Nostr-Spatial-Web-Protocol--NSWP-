import type {UiAction} from "nswp-sdk/ui";
import type {WorldKit} from "../../shared/world.js";
import {openForgePage} from "./opening.js";
import {activeQuality,quality,qualityKeys,trialNames,trialPath,type QualityKey} from "./quality-trials.js";
import {pixels} from "./world-pixels.js";
import {stereoProof} from "./stereo-proof.js";

const names:Record<QualityKey,string>={
  world:"World resolution",samples:"World smoothing",stereo:"Two-view check",eyes:"Eye culling",
  batches:"Model batching",uploads:"Instance uploads",stream:"Streaming",audio:"Wind audio",
  land:"Terrain geometry",terrainShade:"Distant surfaces",plants:"Plant order",plantBudget:"Tree detail",
  plantFade:"Leaf fade",models:"Model detail",sun:"Sun shadows",materials:"Material detail",
  lights:"Room lights",torch:"Flashlight",flash:"Shot shadows",water:"Reflections",dust:"Beams and dust",
  smoke:"Soft smoke",decals:"Impact marks",glass:"Broken glass"
};
const groups:[string,QualityKey[]][]=[
  ["Preset",[]],
  ["Picture",["world","samples","stereo","eyes"]],
  ["Terrain",["land","terrainShade","plants","plantBudget","plantFade"]],
  ["Lighting",["sun","materials","lights","torch","flash"]],
  ["Effects",["water","dust","smoke","decals","glass"]],
  ["Scene",["models","batches","uploads","stream","audio"]],
];
export function qualityLine(){
  const keys=qualityKeys.filter(k=>quality[k]);
  const chosen=activeQuality!=="custom"?activeQuality:keys.length===1?names[keys[0]]+" "+quality[keys[0]]:"custom";
  return "Engine · "+chosen+((quality.world||quality.samples)?" · "+pixels.reason:"");
}
export function qualityControls(kit:WorldKit,section:string,busy:()=>boolean,inXR:()=>boolean):UiAction[]{
  const active=qualityKeys.filter(key=>quality[key]);
  const one=active.length===1?active[0]:undefined;
  let group=one?groups.findIndex(g=>g[1].includes(one)):0;
  let single=one?groups[group][1].indexOf(one):0;
  let i=one?quality[one]:Math.max(0,trialNames.findIndex(n=>n===activeQuality)),proof="";
  const key=()=>groups[group][1][single];
  const candidate=()=>trialPath(trialNames[i],key());
  const unchanged=()=>activeQuality===trialNames[i]&&(!i||!group)||(!!one&&one===key()&&i===quality[one]);
  const detail=()=>{
    if(!i)return "Native reference";
    if(!group)return i===1?"87.5% world · full-size menus":"75% world · full-size menus";
    if(key()==="world")return i===1?"87.5% world":"75% world";
    if(key()==="samples")return i===1?"Request 2× MSAA":"Single sample";
    if(key()==="stereo")return "Manual stereo check only";
    return names[key()]+" only";
  };
  const row=(id:string,label:()=>string,act:()=>void,hidden=busy):UiAction=>({
    id:"fg-quality-"+id,section,label,hidden,act(){if(!hidden()){act();kit.controls.add();}}
  });
  return [
    {id:"fg-quality-now",section,kind:"line",label:qualityLine,act(){}},
    row("preset",()=>"Next run · "+trialNames[i],()=>{i=(i+1)%3;}),
    row("group",()=>"Compare · "+groups[group][0],()=>{
      group=(group+1)%groups.length;single=0;
    },()=>busy()||!i),
    row("single",()=>"Only · "+names[key()],()=>{
      single=(single+1)%groups[group][1].length;
    },()=>busy()||!i||!group),
    {...row("apply",()=>"Reload X10 · "+detail(),()=>openForgePage(candidate(),inXR()),()=>busy()||unchanged()),tone:"primary"},
    row("proof",()=>proof||"Check both eyes · pauses briefly",()=>{
      const r=kit.drawnWith?.renderer;
      if(r&&inXR())proof=stereoProof(r,kit.scene);
    },()=>busy()||!quality.stereo||!inXR()),
  ];
}
