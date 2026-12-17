import {toPlan} from "./frame.js";
import type {Block} from "./studio.js";
import type {Recipe} from "./recipe.js";

const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v);
const reach=2000;

// Reconstruct from the room's current outline. A move, rotation or deletion
// therefore leaves no hidden terrain stroke at the previous address.
export function padsFor(blocks:Block[]){
  return blocks.flatMap(b=>{
    if(!b.blend||b.type!=="room")return [];
    const rim=(b.sketch?.points??[[0,0],[b.w,0],[b.w,b.d],[0,b.d]]).map(([u,v])=>{
      const p=toPlan(b.frame,b.x+u,b.z+v);
      return {x:Math.round(p.x),z:Math.round(p.z)};
    });
    const xs=rim.map(p=>p.x),zs=rim.map(p=>p.z);
    const y=b.y-(b.steps??b.base??50), inset=b.sketch?b.thickness/2:0, margin=inset+b.blend;
    const box=[Math.min(...xs)-margin,y-reach,Math.min(...zs)-margin,
      Math.max(...xs)+margin,y+reach,Math.max(...zs)+margin];
    return [{rim,box,y,inset,width:b.blend}];
  });
}
type Pad=ReturnType<typeof padsFor>[number];
const cache=new WeakMap<Recipe,Pad[]>();
export function foundations(r:Recipe){
  let pads=cache.get(r);
  if(!pads)cache.set(r,pads=padsFor(r.studio?.blocks??[]));
  return pads;
}

// Even-odd containment keeps courtyards and notches open on traced rooms.
export function padWeight({rim,box,inset,width}:Pad,x:number,z:number){
  if(x<box[0]||z<box[2]||x>box[3]||z>box[5])return 0;
  let inside=false, nearest=Infinity;
  let a=rim[rim.length-1];
  for(const b of rim){
    const dx=b.x-a.x,dz=b.z-a.z,u=x-a.x,v=z-a.z;
    if((a.z>z)!==(b.z>z)&&u<dx*v/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
    nearest=Math.min(nearest,(u-dx*t)**2+(v-dz*t)**2);
    a=b;
  }
  return inside?1:ease(1-(Math.sqrt(nearest)-inset)/width);
}

// Grade only nearby ground. Keep the same attenuation across the gap to
// avoid filling deep ravines or projecting an upper storey onto a cave.
export function grade(f:number,dy:number,weight:number){
  const distance=Math.max(Math.abs(dy),Math.abs(dy-f));
  return Math.round(f+(dy-f)*weight*ease((reach-distance)/1200));
}
export function gradeAt(pads:Pad[],f:number,x:number,y:number,z:number){
  for(const p of pads){
    if(Math.abs(y-p.y)>=reach)continue;
    const w=padWeight(p,x,z);
    if(w)f=grade(f,y-p.y,w);
  }
  return f;
}
