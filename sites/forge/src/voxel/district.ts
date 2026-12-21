import type { Stroke } from "./recipe.js";

// Local brush coordinates stay small. Only procedural noises sample this
// translated frame. A signed 32-bit district times this stride remains a
// safe integer in millimetres (even in the doubled domain of strata).
export const DISTRICT_MM=640000;
export const STROKE_MARGIN_MM=1000;
export function strokeReach(s:Pick<Stroke,"op"|"profile"|"radiusMm">) {
  // A cell interpolates all four corners, even across a district boundary.
  return s.radiusMm+Math.ceil(Math.SQRT2*(s.profile?.pitchMm??0))+(s.profile || s.op==="erode" || s.op==="smooth"?0:STROKE_MARGIN_MM);
}

// True capsule vs square, including tangencies. Bounding boxes alone let
// diagonal strokes that miss the corner consume a neighbouring file.
export function touchesDistrict(points:Stroke["pointsMm"],radius:number) {
  const h=DISTRICT_MM/2;
  for(let i=0;i<points.length;i++){
    const [x,,z]=points[i];
    if(Math.max(0,Math.abs(x)-h)**2+Math.max(0,Math.abs(z)-h)**2<=radius*radius)return true;
    if(!i)continue;
    const [a,,b]=points[i-1],dx=x-a,dz=z-b;
    // Crossing either face reaches the square even when both endpoints
    // lie beyond the radius. A parallel segment needs only the corner test.
    for(const side of [-h,h]){
      if(dx && (x-side)*(a-side)<=0 && Math.abs(b*dx+(side-a)*dz)<=h*Math.abs(dx))return true;
      if(dz && (z-side)*(b-side)<=0 && Math.abs(a*dz+(side-b)*dx)<=h*Math.abs(dz))return true;
      for(const edge of [-h,h]){
        const u=side-a,v=edge-b,length=dx*dx+dz*dz;
        const dot=u*dx+v*dz;
        if(dot>0 && dot<length && (u*dz-v*dx)**2<=radius*radius*length)return true;
      }
    }
  }
  return false;
}
