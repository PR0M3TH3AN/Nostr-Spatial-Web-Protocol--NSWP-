// A box of possible eyes, not just the midpoint of a headset. Find a
// fraction along the lines at which the WHOLE bundle is in solid matter.
import * as T from "three";
import type {Blockout} from "./blockout.js";

export function panels(walls:Blockout["roomGeometry"]){
  const result:T.Box3[]=[];
  for(const p of walls.parts){
    if(p.detail||p.optional||p.ramp||p.stringer||p.sliding||p.upper)continue;
    const m=walls.plans[p.index]!.matrix,e=m.elements;
    if([0,4,8].some(i=>Math.max(Math.abs(e[i]!),Math.abs(e[i+1]!),Math.abs(e[i+2]!))<.99999999))continue;
    const b=p.box.clone().applyMatrix4(m).expandByScalar(-(.002+Math.max(.01,(p.radius??0)/1000)));
    if(!b.isEmpty())result.push(b);
  }
  return result.sort((a,b)=>area(b)-area(a));
}
function area(b:T.Box3){
  const x=b.max.x-b.min.x,y=b.max.y-b.min.y,z=b.max.z-b.min.z;
  return x*y+x*z+y*z;
}
const axes=["x","y","z"] as const;
// The rays may meet the same face at different fractions of their
// length. Perspective extrema on a box are attained at its corners.
export function crosses(b:T.Box3,eye:T.Vector3,target:T.Box3,margin:number){
  if(b.distanceToPoint(eye)<.5+margin*2)return false;
  for(const a of axes)face:for(let i=0;i<(a==="y"?2:1);i++){
    const plane=a==="y"?(i?b.max.y:b.min.y):(b.min[a]+b.max[a])/2;
    const d=plane-eye[a],lo=target.min[a]-plane,hi=target.max[a]-plane;
    if(d>margin?lo<0:d< -margin?hi>0:true)continue;
    const pad=a==="y"?.025:margin;
    const p=Math.abs(d)-pad,q=Math.abs(d)+pad;
    const near=p/(p+Math.max(Math.abs(lo),Math.abs(hi))),far=q/(q+Math.min(Math.abs(lo),Math.abs(hi)));
    for(const u of axes)if(a!==u){
      const spare=u==="y"?.025:margin,l=eye[u]-spare,h=eye[u]+spare;
      if(l+(target.min[u]-l)*near<b.min[u]||l+(target.min[u]-l)*far<b.min[u]||
         h+(target.max[u]-h)*near>b.max[u]||h+(target.max[u]-h)*far>b.max[u])continue face;
    }
    return true;
  }
  return false;
}
