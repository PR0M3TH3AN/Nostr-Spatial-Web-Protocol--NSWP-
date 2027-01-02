// A build can promote individual switches for every Forge scene. Only the
// dedicated test build accepts overrides. Never serialize this into a world.
import {x10Try} from "./address.js";
import {renderDefaults} from "./render-defaults.js";

export const qualityKeys = [
  "world","samples","stereo","eyes","batches","uploads","stream","audio",
  "land","terrainShade","plants","plantBudget","plantFade","models",
  "sun","materials","lights","torch","flash","water","dust","smoke","decals","glass",
] as const;
export type QualityKey=typeof qualityKeys[number];
export type Level=0|1|2;
export type QualityPolicy=Readonly<Record<QualityKey,Level>>;
export const trialNames=["reference","balanced","lean"] as const;
export type TrialName=typeof trialNames[number];
export function qualityFor(test:boolean,search:string,defaults:Partial<QualityPolicy>={}){
  const params=new URLSearchParams(test?search:"");
  const single=(key:string)=>{
    const all=params.getAll(key);
    return all.length===1?all[0]:undefined;
  };
  const pick=single("quality");
  const preset=trialNames.find(n=>n===pick);
  const options={} as Record<QualityKey,Level>;
  for(const k of qualityKeys){
    // Transport, MSAA and aggressive thinning are independent experiments.
    // The presets always preserve full-resolution foreground and controls.
    const isolated=k==="land"||k==="samples"||k==="stereo"||k==="plantFade"||k==="plantBudget";
    const level:Level=preset===undefined?defaults[k]??0:
      isolated||preset==="reference"?0:preset==="balanced"?1:2;
    const value=single("q."+k);
    options[k]=value==="0"?0:value==="1"?1:value==="2"?2:level;
  }
  return Object.freeze(options);
}
const search=typeof location==="undefined"?"":location.search;
export const quality=qualityFor(x10Try,search,renderDefaults.quality);
export function qualityName(policy:QualityPolicy):string{
  for(const preset of trialNames){
    const check=qualityFor(true,"?quality="+preset);
    if(qualityKeys.every(k=>policy[k]===check[k]))return preset;
  }
  return "custom";
}
export const activeQuality=qualityName(quality);

// Stable numeric identifiers for compact, opt-in measurement groups. Two
// groups of twelve base-three digits fit in a BitPulse count without loss.
export function policyCodes(policy:QualityPolicy){
  return [0,12].map(offset=>qualityKeys.slice(offset,offset+12)
    .reduce((sum,key,i)=>sum+policy[key]*3**i,0));
}
export type QualityPath=`/x10/?quality=${TrialName}`|`/x10/?quality=reference&q.${QualityKey}=${1|2}`;
export function trialPath(preset:TrialName,key?:QualityKey):QualityPath{
  if(key && preset!=="reference")return `/x10/?quality=reference&q.${key}=${preset==="balanced"?1:2}`;
  return `/x10/?quality=${preset}`;
}
