// A box of possible eyes, not just the midpoint of a headset. Find a
// fraction along the lines at which the WHOLE bundle is in solid matter.
import * as T from "three";
import type {Blockout} from "./blockout.js";

type Walls=Blockout["roomGeometry"];
function panel(walls:Walls,p:Walls["parts"][number]){
  if(p.detail||p.optional||p.ramp||p.stringer||p.sliding||p.upper)return;
  const m=walls.plans[p.index]!.matrix,e=m.elements;
  if([0,4,8].some(i=>Math.max(Math.abs(e[i]!),Math.abs(e[i+1]!),Math.abs(e[i+2]!))<.99999999))return;
  const b=p.box.clone().applyMatrix4(m).expandByScalar(-(.002+Math.max(.01,(p.radius??0)/1000)));
  if(!b.isEmpty())return b;
}
export function panels(walls:Walls){
  const result:T.Box3[]=[];
  for(const p of walls.parts){
    const b=panel(walls,p);
    if(b)result.push(b);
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
export function crosses(b:T.Box3,eye:T.Vector3,target:T.Box3,margin:number,vertical=.025){
  if(b.distanceToPoint(eye)<.5+margin*2)return false;
  for(const a of axes)face:for(let i=0;i<(a==="y"?2:1);i++){
    const plane=a==="y"?(i?b.max.y:b.min.y):(b.min[a]+b.max[a])/2;
    const d=plane-eye[a],lo=target.min[a]-plane,hi=target.max[a]-plane;
    if(d>margin?lo<0:d< -margin?hi>0:true)continue;
    const pad=a==="y"?vertical:margin;
    const p=Math.abs(d)-pad,q=Math.abs(d)+pad;
    const near=p/(p+Math.max(Math.abs(lo),Math.abs(hi))),far=q/(q+Math.min(Math.abs(lo),Math.abs(hi)));
    for(const u of axes)if(a!==u){
      const spare=u==="y"?vertical:margin,l=eye[u]-spare,h=eye[u]+spare;
      if(l+(target.min[u]-l)*near<b.min[u]||l+(target.min[u]-l)*far<b.min[u]||
         h+(target.max[u]-h)*near>b.max[u]||h+(target.max[u]-h)*far>b.max[u])continue face;
    }
    return true;
  }
  return false;
}

/**
 * Many solids, asked in a row. The middle of the bundle always runs through the solid that hides it, so one look at that single line
 * rules out nearly all of them before `crosses` has to work anything out. The answer is the same. Neighbours are mostly hidden by
 * the same wall, which is why the last one is asked first.
 */
export class Solids {
  private readonly flat:Float64Array;
  private last=0;
  constructor(readonly boxes:readonly T.Box3[]){
    this.flat=new Float64Array(boxes.length*6);
    for(const [i,b] of boxes.entries()){b.min.toArray(this.flat,6*i);b.max.toArray(this.flat,6*i+3);}
  }
  hide(eye:T.Vector3,target:T.Box3,margin:number,vertical:number){
    const {boxes,flat}=this,n=boxes.length,{min,max}=target;
    if(!n)return false;
    if(crosses(boxes[this.last]!,eye,target,margin,vertical))return true;
    const {x,y,z}=eye,u=1/((min.x+max.x)/2-x||1e-9),v=1/((min.y+max.y)/2-y||1e-9),w=1/((min.z+max.z)/2-z||1e-9),slack=1e-6;
    for(let i=0,k=0;i<n;i++,k+=6){
      const a=(flat[k]!-x)*u,b=(flat[k+3]!-x)*u,c=(flat[k+2]!-z)*w,d=(flat[k+5]!-z)*w;
      let near=a<b?a:b,far=a<b?b:a;
      if(far<0||near>1)continue;
      const l=c<d?c:d,h=c<d?d:c;
      if(l>near)near=l;
      if(h<far)far=h;
      if(near>far+slack||far<0||near>1)continue;
      const e=(flat[k+1]!-y)*v,f=(flat[k+4]!-y)*v;
      if((e<f?f:e)+slack<near||(e<f?e:f)-slack>far)continue;
      if(i!==this.last&&crosses(boxes[i]!,eye,target,margin,vertical)){this.last=i;return true;}
    }
    return false;
  }
}

// Limit the work after a rebuild.
// One real, inset solid must hide the entire patch. Never join boxes over a gap.
export class LandPanels {
  private cursor=0;
  private readonly solids:T.Box3[]=[];
  private all?:Solids;
  constructor(readonly walls:Walls){}
  get ready(){return this.cursor===this.walls.parts.length;}
  begin(){
    const until=performance.now()+.18;
    const {solids,walls}=this;
    while(!this.ready){
      const p=walls.parts[this.cursor++]!;
      // A ceiling collider can be replaced by a thinner visible cap.
      const box=!p.ceiling&&panel(walls,p);
      if(box){
        const size=area(box);
        let i=solids.length;
        while(i&&area(solids[i-1]!)<size)i--;
        if(i<128){solids.splice(i,0,box);if(solids.length>128)solids.pop();}
      }
      if(this.cursor%16===0&&performance.now()>=until)break;
    }
  }
  hides(eye:T.Vector3,box:T.Box3,margin:number){
    return this.ready&&(this.all??=new Solids(this.solids)).hide(eye,box,margin,margin);
  }
}
