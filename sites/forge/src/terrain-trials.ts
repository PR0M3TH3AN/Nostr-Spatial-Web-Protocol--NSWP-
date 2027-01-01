import { x10Try } from "./address.js";
import { renderDefaults } from "./render-defaults.js";

export type TerrainOptions = Readonly<{ farCuts:boolean; leanRules:boolean }>;

// One policy for the lifetime of the mesh workers and renderer. Changing
// these defaults applies to every world without touching a saved recipe.
const defaults:TerrainOptions=Object.freeze({farCuts:renderDefaults.farCuts,leanRules:renderDefaults.leanRules});

export function terrainTrialsFor(trial:boolean,search:string,policy=defaults):TerrainOptions{
  if(!trial)return policy;
  const params=new URLSearchParams(search);
  const enabled=(key:string,value:string)=>{
    const choices=params.getAll(key);
    return choices.length===1 && choices[0]===value;
  };
  return Object.freeze({
    farCuts:policy.farCuts || enabled("landCuts","far"),
    leanRules:policy.leanRules || enabled("landRules","lean"),
  });
}
export const terrainTrials=terrainTrialsFor(x10Try,typeof location==="undefined"?"":location.search);
