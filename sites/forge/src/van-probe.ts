import {site} from "./fx-data.js";
import type {Van} from "./van-placement.js";
import {vanDetailLimit} from "./van-placement.js";

// One existing cube. Track its scheduled position, since the uniforms
// still describe the last completed cube while a replacement is pending.
const half=16000,vertical=5000;
export const vanSite=(v:Van)=>({...site("Probe"),x:v.x,y:v.y+1650,z:v.z,w:half*2,h:vertical*2,d:half*2});

export function reflectionVan(current:Van,vans:readonly Van[],eye:{x:number;y:number;z:number}){
  if(vans.length<2)return current;
  let nearest=current,best=vanDetailLimit,covered=Infinity;
  for(const v of vans){
    const distance=Math.hypot(eye.x-v.x*.001,eye.y-v.y*.001-1.16,eye.z-v.z*.001);
    if(distance>=vanDetailLimit)continue;
    // Leave room for the entire turned body (2.64 m half diagonal)
    // and for the glass on a slope above and below the capture height.
    if(Math.max(Math.abs(v.x-current.x),Math.abs(v.z-current.z))<=half-2800 &&
       Math.abs(v.y-current.y)<=vertical-2000)covered=Math.min(covered,distance);
    if(distance<best){nearest=v;best=distance;}
  }
  // Head movement near a tie must not restart the six faces each frame.
  return covered<=best+.4?current:nearest;
}
