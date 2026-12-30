// A ridge can hide a whole region even when its bounding box touches
// the frustum. Prove one complete cross-section solid along every ray
// before dropping the region. Unknown elevations always keep the draw.
import * as T from "three";
import {STROKE_MARGIN_MM,hillRange,liftedBox,sculptedBasin} from "./voxel/field.js";
import {foundations} from "./voxel/foundations.js";
import type {Recipe} from "./voxel/recipe.js";

const identity=new T.Matrix4(),pad=.4;
type Column={bottom:number;top:number;height:number};
class Ridge{
  private readonly columns=new Map<number,Column>();
  private readonly cuts:number[][]=[];
  private readonly bed;
  constructor(private r:Recipe){
    for(const s of r.edits)if(!s.profile?.pitchMm){
      const b=liftedBox(r,s);
      if(!s.profile&&!s.skin&&!s.along&&(s.op==="dig"||s.op==="add")){
        if(s.op==="add")continue;
        const d=STROKE_MARGIN_MM-1;
        this.cuts.push([b[0]+d,b[1]+d,b[2]+d,b[3]-d,b[4]-d,b[5]-d]);
      }else this.cuts.push(b);
    }
    for(const p of foundations(r))this.cuts.push(p.box);
    this.bed=sculptedBasin(r);
  }
  private column(i:number,j:number){
    const key=i+2048*j;
    const known=this.columns.get(key);
    if(known)return known;
    // One metre of margin on either side for the nearby mesh and
    // transitions. Use both sides of a tunnel, never its filled envelope.
    const x=i-1,z=j-1;
    let height=hillRange(this.r,x,z,3)[0]/1000-.6;
    let bottom=Infinity,top=-Infinity;
    for(const b of this.cuts)if(b[0]!<=(x+3)*1000&&b[3]!>=x*1000&&b[2]!<=(z+3)*1000&&b[5]!>=z*1000){
      bottom=Math.min(bottom,b[1]!/1000-.6);
      top=Math.max(top,b[4]!/1000+.6);
    }
    if(this.bed)for(const page of this.bed.pages?.values()??[this.bed]){
      const l=Math.max(0,Math.floor((1000*x-page.minX)/250)),u=Math.min(page.size-1,Math.ceil((1000*x+3000-page.minX)/250));
      const a=Math.max(0,Math.floor((1000*z-page.minZ)/250)),b=Math.min(page.size-1,Math.ceil((1000*z+3000-page.minZ)/250));
      for(let v=a;v<=b;v++)for(let q=l;q<=u;q++){
        const cut=page.cut[v*page.size+q]!;
        if(cut!==32767)height=Math.min(height,cut/1000-.6);
      }
    }
    const column={height,bottom,top};
    if(this.columns.size>=16384)this.columns.clear();
    this.columns.set(key,column);
    return column;
  }
  hides(eye:T.Vector3,box:T.Box3,clip:number,depth=0):boolean{
    const {min:a,max:b}=box;
    if(a.y<this.r.boundsMm[1]/1000+1||box.isEmpty())return false;
    const d=box.distanceToPoint(eye);
    if(d<8)return false;
    outer:for(const t of [.65,.4,.8,.25,.55,.9,.7,.48]){
      const l=eye.x+t*(a.x-eye.x)-pad,u=eye.x+t*(b.x-eye.x)+pad;
      const v=eye.z+t*(a.z-eye.z)-pad,w=eye.z+t*(b.z-eye.z)+pad;
      if(Math.max(u-l,w-v)>12||Math.max(Math.abs(l-eye.x),Math.abs(u-eye.x),Math.abs(v-eye.z),Math.abs(w-eye.z))>32||
         l<this.r.boundsMm[0]/1000+2||u>this.r.boundsMm[3]/1000-2||v<this.r.boundsMm[2]/1000+2||w>this.r.boundsMm[5]/1000-2)continue;
      const low=eye.y+t*(a.y-eye.y)-pad,high=eye.y+t*(b.y-eye.y)+pad;
      if(low<=clip+.02)continue;
      for(let j=Math.floor(v);j<=Math.floor(w);j++)for(let i=Math.floor(l);i<=Math.floor(u);i++){
        const c=this.column(i,j);
        if(high>=c.height||high>=c.bottom&&low<=c.top)continue outer;
      }
      return true;
    }
    if(depth>=3||d>80)return false;
    const axis=(["y","x","z"] as const)[depth]!;
    const mid=(a[axis]+b[axis])*.5,low=a[axis],high=b[axis];
    b[axis]=mid;
    const left=this.hides(eye,box,clip,depth+1);
    b[axis]=high;a[axis]=mid;
    const both=left&&this.hides(eye,box,clip,depth+1);
    a[axis]=low;
    return both;
  }
}

const ridges=new WeakMap<Recipe,Ridge>();
export class TerrainCover{
  private readonly center=new T.Vector3(Infinity,0,0);
  private known=new WeakMap<T.BufferGeometry,boolean>();
  private readonly box=new T.Box3();
  private ridge?:Ridge;
  private clip=-Infinity;
  private until=0;
  begin(r:Recipe|undefined,eye:T.Vector3,clip=-Infinity){
    if(!r||r.studio?.motion?.ground===false||r.grid.cellMm>250||r.edits.length>512||
       eye.y<r.boundsMm[1]/1000+1||eye.y>r.boundsMm[4]/1000-1)return false;
    this.until=performance.now()+.3;
    let ridge=ridges.get(r);
    if(!ridge){ridge=new Ridge(r);ridges.set(r,ridge);}
    if(ridge!==this.ridge||eye.distanceToSquared(this.center)>.25**2||this.clip!==clip){
      this.known=new WeakMap();this.center.copy(eye);this.ridge=ridge;this.clip=clip;
    }
    return true;
  }
  omit(m:T.Mesh){
    const g=m.geometry,box=g.boundingBox;
    if(!box||!m.matrix.equals(identity))return false;
    const hit=this.known.get(g);
    if(hit!==undefined)return hit;
    if(performance.now()>this.until)return false;
    const hidden=this.ridge!.hides(this.center,this.box.copy(box),this.clip);
    this.known.set(g,hidden);
    return hidden;
  }
}
