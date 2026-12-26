import { studio } from "./voxel/studio.js";
import { checkArrival, defaultEntrance, type Spawn } from "./entities.js";
import { generateLandscape } from "./landscape-generation.js";
import { hillsHeight } from "./voxel/field.js";
import { normalize, type Recipe } from "./voxel/recipe.js";

export type LandscapeSettings = Parameters<typeof generateLandscape>;

// The small map's last usable sample is 23.75 m. A curve can double
// the nominal peak even though the unscaled recipe passes validation.
export function heightLimit(side:number, scale=100) {
  return side===64 ? Math.min(150, Math.floor(19749*10000/(12000*scale))) : 150;
}

// For fresh, unedited landscapes only. Keep clear of the entire bank and
// tree line so the dry terrain sample is also what a visitor stands on.
function landing(r:Recipe):Spawn|undefined {
  const half=r.boundsMm[3], sea=r.studio?.sea??-Infinity;
  const height=(x:number,z:number)=>hillsHeight(r,x,z);
  const banks=r.studio?.marks?.flatMap(m=>m.points.map(([x,z],i)=>{
    const [a,b]=m.points[Math.max(0,i-1)];
    return {x,z,reach:m.radius+Math.hypot(x-a,z-b)+1500};
  }))??[];
  const support={
    height, water:()=>sea,
    clear:(x:number,_y:number,z:number)=>!banks.some(p=>(x-p.x)**2+(z-p.z)**2<p.reach**2)
      && !r.studio?.plants?.some(p=>(x-p.x)**2+(z-p.z)**2<1500**2),
  };
  const check=(p:Spawn)=>checkArrival(p,support,half,r.boundsMm[1],r.boundsMm[4]);
  const initial=check(defaultEntrance);
  if(initial.ok)return defaultEntrance;
  let best=initial.spots[0].issue ? undefined : defaultEntrance;
  let count=best ? initial.count : 0;
  // Try the sheltered centre first, then a bounded sunflower search.
  for(let i=0;i<512;i++) {
    const radius=(half-3000)*Math.sqrt(i/512), angle=i*2.399963;
    const x=Math.round(Math.cos(angle)*radius),z=Math.round(Math.sin(angle)*radius);
    const y=height(x,z);
    if(y<sea || y>r.boundsMm[4]-2000)continue;
    // A ridge may have room for a line along it but not across it.
    for(let yaw=0;yaw<360;yaw+=45) {
      const a=yaw*Math.PI/180;
      if(best && Math.abs(height(x+Math.round(1200*Math.cos(a)),z-Math.round(1200*Math.sin(a)))-y)>450)continue;
      const candidate={...defaultEntrance,x,z,yaw};
      const result=check(candidate);
      if(result.ok)return candidate;
      if(result.spots[0].issue)break;
      if(result.count>count){best=candidate;count=result.count;}
    }
  }
  // On a small island the last guest can be just over the edge.
  // Refine near the best spot only when the broad pass fell short.
  if(best && half===32000){
    for(let ring=1;ring<=8;ring++)for(let i=0;i<12;i++){
      const angle=i*Math.PI/6;
      const x=best.x+Math.round(200*ring*Math.cos(angle));
      const z=best.z+Math.round(200*ring*Math.sin(angle));
      for(const delta of [0,15,-15,30,-30]){
        const candidate={...best,x,z,yaw:(best.yaw+delta+360)%360};
        if(check(candidate).ok)return candidate;
      }
    }
  }
  // A solo start is still usable on a steep map. The editor will flag
  // an incomplete group when it checks the entrance after opening.
  return best;
}

// Both Preview and Create use this boundary. Loading an existing recipe
// never calls it, including when the maker changes the Heightmap tool.
export function newLandscape(...args:LandscapeSettings) {
  const [seed,side,kind,relief=100,roughness,options]=args;
  const r=generateLandscape(seed,side,kind,Math.min(relief,heightLimit(side,options?.curve?.scale)),roughness,options);
  if(kind==="flat")return r;
  const spawn=landing(r);
  if(!spawn)throw Error("No clear entrance. Lower the sea or height, soften the curve or try another seed.");
  if(spawn===defaultEntrance)return r;
  return normalize({...r,studio:{...(r.studio??studio()),entities:[spawn]}});
}
