import type { Part } from "./studio-model.js";

// Estimate the silhouette change of a round part from the maximum sagitta
// of the coarser ring. The segment counts match Parts.distant. Spheres
// and capsules also have latitude rings. Edited cages have no such bound.
export function roundError(parts:readonly Part[],far:boolean){
  let worst=0;
  const miss=1-Math.cos(Math.PI/(far?8:12));
  for(const p of parts){
    if(p.edits || p.shape==="Ring")return Infinity;
    if(p.shape==="Plane" || p.shape==="Box")continue;
    const round=p.shape==="Sphere" || p.shape==="Capsule";
    const diameter=Math.max(p.width,p.depth,round?p.height:0)*.001;
    worst=Math.max(worst,diameter*.5*miss*(round?2:1));
  }
  return worst;
}

// Keep reference transitions if the estimated silhouette shift exceeds
// 1 or 2 milliradians at the nearest point, with view sampling headroom.
export function modelRange(radius:number,error:number,far:boolean,trial:number){
  const base=radius*(far?32:12);
  if(!trial || radius>.75)return base;
  const target=radius*(far?(trial===1?26:22):(trial===1?10:8));
  return Math.min(base,Math.max(target,radius+.3+error*(trial===1?1000:500)));
}

// The body alone swaps tiers. Its glass, probe and contact keep the full
// 15/17 m range. Preserve a metre of hysteresis under all three policies.
export function nearVanBody(distance:number,wasNear:boolean,trial:number){
  return distance<(trial===1?4:trial===2?3:6)+(wasNear?1:0);
}
