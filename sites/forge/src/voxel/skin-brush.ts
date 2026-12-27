import {patchFace} from "./skin-code.js";
import {columnFrom, influence, valueNoise} from "./field.js";
import {limit,physical} from "./flow.js";
import type {BrushProfile,Recipe,Stroke} from "./recipe.js";
import {axes, faceAt, COUNT, EMPTY, MID, pitch, SIDE, stamp, trace} from "./skin.js";
import {route} from "./transport.js";

type Point=Stroke["pointsMm"][number];
type Field=(x:number,y:number,z:number)=>number;

/** Freeze the original samples once per press/drag contact. Level follows
 * the plane picked on press. All the other tools follow the surface round
 * a corner, with solid always on the negative side of the local axis. */
export function brushPatch(r:Recipe,g:Field,s:Stroke,profile:BrushProfile,p:Point,index=s.pointsMm.length) {
  const first=s.skin?.patches.length?patchFace(s.skin.patches[0]):undefined, level=profile.curve==="level";
  const axis=level && first ? first : faceAt(g,p);
  let grid=trace(g,p,s.radiusMm,axis);
  if(!grid && !(level && first)){
    // At a crease a central difference may point exactly between two faces.
    for(const candidate of [2,-2,1,-1,3,-3]){
      if(candidate===axis)continue;
      grid=trace(g,p,s.radiusMm,candidate);
      if(grid)break;
    }
  }
  if(!grid)return;
  const {face,h,offsets}=grid,{w,u,v,sign}=axes(face);
  const last=s.skin?.patches.length?patchFace(s.skin.patches.at(-1)!):undefined;
  if(last===-face)return;
  const prev=s.pointsMm[index-1];
  if(prev && last && (Math.abs(p[w]-prev[w])>Math.hypot(p[u]-prev[u],p[v]-prev[v])*2+500))return;
  const step=pitch(s.radiusMm);
  const brush={...s,profile};
  const weight=(i:number,j:number)=>influence(Math.hypot(i,j)*step/s.radiusMm,profile.core,profile.curve);
  let flow:number[]|undefined;
  if(physical(s.pattern)){
    const heights=new Float64Array(COUNT).fill(NaN),water=new Float32Array(COUNT),grain=new Float32Array(COUNT),active:number[]=[];
    h.forEach((height,k)=>{
      if(height===EMPTY)return;
      const i=k%SIDE-MID,j=Math.floor(k/SIDE)-MID;
      heights[k]=height;
      water[k]=weight(i,j);
      grain[k]=valueNoise(r.seed,p[u]+i*step,p[v]+j*step,Math.max(300,Math.round(profile.scale*.42)),18)/65536;
      active.push(k);
    });
    flow=route(r,brush,{dx:step,dz:step},SIDE,active,heights,water,grain,new Int16Array(COUNT),limit(s.radiusMm));
  }
  return stamp(g,p,grid,s.radiusMm,(k,i,j)=>{
    const power=weight(i,j);
    if(flow)return power*flow[k];
    if(level)return power*((s.pointsMm[0][w]-p[w])*sign-h[k]);
    if(s.op==="smooth")return power*offsets[k]*s.strength!/3;
    const hit={target:p[w]+sign*h[k],side:i*step/s.radiusMm,best:(i*i+j*j)*step*step,weight:power};
    const col=columnFrom(r,brush,hit,p[u]+i*step,p[v]+j*step);
    return col ? -power*col.delta : 0;
  });
}
