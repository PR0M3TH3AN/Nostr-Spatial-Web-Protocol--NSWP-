import type { Stroke } from "./recipe.js";

type Point = Stroke["pointsMm"][number];

// On a miniature, a long straight ridge shouldn't cost a control point every
// quarter radius. Test every raw sample in the current straight run against
// the new segment, so accumulated error cannot walk a gradual bend sideways.
// Only authoring uses this fitter. Replay and zoom always use the same recipe.
export class RidgeDrag {
  private skipped:Point[]=[];
  constructor(private readonly tolerance:number){}
  static forStroke(s:Stroke,scale:number){
    if(!s.profile || s.radiusMm<=8000 || scale>=.01 || (s.op!=="add" && s.op!=="dig"))return;
    // Below one millimetre on the table, 2% of radius and half a metre.
    return new RidgeDrag(Math.min(1/scale,s.radiusMm*.02,500));
  }
  // Replace the last endpoint only while the segment continues forward.
  canExtend(points:Point[],p:Point){
    if(points.length<2)return false;
    const a=points[points.length-2], dx=p[0]-a[0], dz=p[2]-a[2], len=dx*dx+dz*dz;
    if(!len)return false;
    let prior=0;
    const fits=(v:Point)=>{
      const x=v[0]-a[0], z=v[2]-a[2], t=(x*dx+z*dz)/len;
      if(t<=prior || t>=1)return false;
      prior=t;
      return Math.abs(v[1]-a[1]-t*(p[1]-a[1]))<=125 &&
        (x-t*dx)**2+(z-t*dz)**2<=this.tolerance**2;
    };
    return this.skipped.every(fits) && fits(points[points.length-1]);
  }
  accept(last:Point,replaced:boolean) {
    if(replaced)this.skipped.push(last);
    else this.skipped.length=0;
    return this.skipped.length;
  }
}
