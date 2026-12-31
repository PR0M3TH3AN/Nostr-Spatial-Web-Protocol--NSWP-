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

// Limit both the work after a rebuild and the number of tests per patch.
// One real, inset solid must hide the entire patch. Never join boxes over a gap.
export class LandPanels {
  private cursor=0;
  private readonly solids:T.Box3[]=[];
  private readonly center=new T.Vector3(Infinity,0,0);
  private readonly known=new WeakMap<T.BufferGeometry,{bounds:T.Box3;stamp:number;hidden:boolean}>();
  private stamp=0;
  private until=0;
  constructor(readonly walls:Walls){}
  get ready(){return this.cursor===this.walls.parts.length;}
  begin(eye:T.Vector3){
    if(!this.center.equals(eye)){this.center.copy(eye);this.stamp++;}
    this.until=performance.now()+.18;
    const until=this.until;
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
  omit(m:T.Mesh,eye:T.Vector3,margin:number){
    const g=m.geometry,box=g.boundingBox;
    if(!this.ready||!this.solids.length||!box||box.isEmpty()||!m.matrix.equals(identity))return false;
    let hit=this.known.get(g);
    if(hit?.stamp===this.stamp&&hit.bounds.equals(box))return hit.hidden;
    if(performance.now()>=this.until)return false;
    if(!hit){
      hit={bounds:new T.Box3(),stamp:-1,hidden:false};
      this.known.set(g,hit);
    }
    hit.bounds.copy(box);
    hit.stamp=this.stamp;
    hit.hidden=false;
    for(const b of this.solids)if(crosses(b,eye,box,margin,margin)){hit.hidden=true;break;}
    return hit.hidden;
  }
}
const identity=new T.Matrix4();
