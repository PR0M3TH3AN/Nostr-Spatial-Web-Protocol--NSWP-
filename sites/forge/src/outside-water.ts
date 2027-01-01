// The flat level may serve an underground room and an unrelated pond.
// Work from the actual sheet triangles, in model space. Never use a
// center sample to conclude that a whole patch is buried.
import * as T from "three";
import {hillRange,liftedBox,sculptedBasin} from "./voxel/field.js";
import {STROKE_MARGIN_MM} from "./voxel/district.js";
import {padsFor} from "./voxel/foundations.js";
import type {Recipe} from "./voxel/recipe.js";
import type {Blockout} from "./blockout.js";
import {panels,Solids} from "./solid-panels.js";
import type {Bank} from "./mirror-capture.js";

const identity=new T.Matrix4(),step=1;
type Patch={x:number;z:number;top:number};
class Floor {
  readonly half:number;
  readonly n:number;
  private readonly base:Float64Array;
  private readonly cuts:Float64Array;
  constructor(private r:Recipe){
    this.half=r.boundsMm[3]/1000;
    this.n=this.half*2/step;
    this.base=new Float64Array(this.n**2).fill(NaN);
    this.cuts=new Float64Array(this.n**2).fill(Infinity);
  }
  at(x:number){return Math.max(0,Math.min(this.n-1,Math.floor((x+this.half)/step)));}
  private lower(x:number,z:number,u:number,v:number,y:number){
    const l=this.at(x-.5),h=this.at(u+.5);
    for(let j=this.at(z-.5);j<=this.at(v+.5);j++)for(let i=l;i<=h;i++){
      const k=i+j*this.n;
      this.cuts[k]=Math.min(this.cuts[k]!,y);
    }
  }
  *prepare(){
    const r=this.r;
    for(let i=0;i<r.edits.length;i++){
      if(i%32===31)yield;
      const s=r.edits[i]!;
      if(s.profile?.pitchMm)continue; // included in hillRange
      const sphere=!s.profile&&!s.skin&&!s.along&&(s.op==="dig"||s.op==="add");
      if(sphere&&s.op==="add")continue;
      const [x,y,z,u,,v]=liftedBox(r,s);
      // The halo changes the field for normals, never the sign of solid
      // rock outside the actual subtractive brush.
      const halo=sphere?STROKE_MARGIN_MM-1:0;
      this.lower((x+halo)/1000,(z+halo)/1000,(u-halo)/1000,(v-halo)/1000,(y+halo)/1000);
    }
    for(const {box:b} of padsFor(r.studio?.blocks??[]))
      this.lower(b[0]!/1000,b[2]!/1000,b[3]!/1000,b[5]!/1000,b[1]!/1000);
    const bed=sculptedBasin(r);
    if(bed)for(const page of bed.pages?.values()??[bed]){
      for(let i=0;i<page.cut.length;i++){
        if(i%1024===1023)yield;
        const y=page.cut[i]!;
        if(y===32767)continue;
        const x=(page.minX+250*(i%page.size))/1000,z=(page.minZ+250*Math.floor(i/page.size))/1000;
        this.lower(x,z,x,z,y/1000);
      }
    }
  }
  /** Pieces of hill looked up since this was last set to nought: each takes long enough to look at the clock after it. */
  fresh=0;
  top(i:number,j:number){
    const k=i+j*this.n;
    if(Number.isNaN(this.base[k])){
      this.fresh++;
      this.base[k]=Math.min(this.cuts[k]!,
        hillRange(this.r,i*step-this.half-.5,j*step-this.half-.5,step+1)[0]/1000)-.32;
    }
    return this.base[k]!;
  }
  // One cross section whose entire footprint is inside opaque ground
  // separates both eyes from every point of the box.
  blocks(p:Patch,eye:T.Vector3,pad:number){
    for(const t of [.7,.55,.8,.4,.9,.6]){
      const y=eye.y+(p.top-eye.y)*t+pad;
      const x=eye.x+(p.x-eye.x)*t,z=eye.z+(p.z-eye.z)*t;
      const right=this.at(x+step*t+pad),end=this.at(z+step*t+pad);
      let solid=true;
      for(let j=this.at(z-pad);solid&&j<=end;j++)for(let i=this.at(x-pad);i<=right;i++){
        if(this.top(i,j)<=y){solid=false;break;}
      }
      if(solid)return true;
    }
    return false;
  }
}

function* possible(g:T.BufferGeometry,r:Recipe,level:number,lift:number){
  const floor=new Floor(r);
  yield* floor.prepare();
  const a=g.index!.array,p=g.attributes.position!,n=Math.min(a.length,g.drawRange.count);
  const cells=new Map<number,Patch>(),other=new T.Box3(),point=new T.Vector3();
  for(let k=0;k<n;k+=3){
    if(k%384===0)yield;
    const i=a[k]!,j=a[k+1]!,l=a[k+2]!;
    const high=Math.max(p.getY(i),p.getY(j),p.getY(l)),low=Math.min(p.getY(i),p.getY(j),p.getY(l));
    if(high>level+.001||low<level-.001)
      for(const q of [i,j,l])other.expandByPoint(point.fromBufferAttribute(p,q));
    if(low>level+.056||high<level-.056)continue;
    const x=Math.min(p.getX(i),p.getX(j),p.getX(l)),u=Math.max(p.getX(i),p.getX(j),p.getX(l));
    const z=Math.min(p.getZ(i),p.getZ(j),p.getZ(l)),v=Math.max(p.getZ(i),p.getZ(j),p.getZ(l));
    const top=Math.min(level+.056,high)+lift+.002;
    for(let b=floor.at(z);b<=floor.at(v);b++)for(let c=floor.at(x);c<=floor.at(u);c++){
      const key=c+b*floor.n;
      if(Math.max(Math.abs(x),Math.abs(u),Math.abs(z),Math.abs(v))>floor.half)return;
      const buried=top<floor.top(c,b);
      if(floor.fresh){floor.fresh=0;yield;}
      if(buried)continue;
      const old=cells.get(key);
      if(old)old.top=Math.max(old.top,top);
      else cells.set(key,{x:c*step-floor.half,z:b*step-floor.half,top});
      if(cells.size>1024)return; // open water
    }
  }
  if(!other.isEmpty())other.expandByScalar(lift+.01);
  return {floor,other,cells:[...cells.values()]};
}

/** How far the eyes may be from where a patch was proven covered, to the side and up or down. The wide one outlasts several steps. */
const reaches=[{side:.4,up:.12},{side:.12,up:.025}] as const;

export class OutsideWater {
  get preparing(){return !this.resting&&(!!this.work||this.waiting);}
  private walls?:Blockout["roomGeometry"];
  private solids=new Solids([]);
  private work?:ReturnType<typeof possible>;
  private map?:{floor:Floor;other:T.Box3;cells:Patch[]};
  private recipe?:Recipe;
  private resting=true;
  private original?:T.BufferGeometry;
  private source?:T.BufferGeometry;
  private level=0;
  private lift=0;
  private readonly box=new T.Box3();
  private readonly eye=new T.Vector3();
  private readonly mid=new T.Vector3();
  private readonly inverse=new T.Matrix4();
  /** Of each patch: where the eyes were when it was last looked into (x, y, z), and what came of it: 0 open, or 1 + the reach. */
  private proofs=new Float64Array(0);
  private found=new Uint8Array(0);
  /** The patch that was last seen open, for the mirror and for the eyes: while it is, nothing else need be asked. */
  private readonly seen=[0,0];
  private waiting=false;
  private forget(){this.proofs.fill(Infinity);this.found.fill(0);}
  private blocked(box:T.Box3,depth:number,reach:typeof reaches[number]):boolean{
    if(this.solids.hide(this.mid,box,reach.side,reach.up))return true;
    if(depth===0)return false;
    const axis=depth%2?"z":"x",lo=box.min[axis],hi=box.max[axis];
    box.max[axis]=(lo+hi)*.5;
    const left=this.blocked(box,depth-1,reach);
    box.min[axis]=box.max[axis];box.max[axis]=hi;
    const both=left&&this.blocked(box,depth-1,reach);
    box.min[axis]=lo;
    return both;
  }
  current(recipe:Recipe|undefined,water:Blockout["water"],walls:Blockout["roomGeometry"]){
    return !!recipe&&!this.resting&&recipe===this.recipe&&this.walls?.parts===walls.parts&&this.walls.plans===walls.plans&&
      water.stillSheet?.matrix.equals(identity)&&this.original===water.stillSheet.geometry&&
      this.level===water.stillLevel&&this.lift===water.mirrorRise-.056;
  }
  prepare(recipe:Recipe|undefined,sheet:T.Mesh|undefined,level:number|undefined,lift:number,walls?:Blockout["roomGeometry"],original?:T.BufferGeometry){
    // No drawing: the ground is being fetched or edited, as happens every few steps of a walk. Nothing is left out meanwhile, but what was
    // worked out stays, since as a rule the same drawing comes back. Any other is found out below.
    this.resting=!recipe;
    if(!recipe)return;
    this.original=original;
    if(this.walls?.parts!==walls?.parts||this.walls?.plans!==walls?.plans){
      this.walls=walls;this.solids=new Solids(walls?panels(walls).slice(0,48):[]);this.forget();
    }
    const half=recipe.boundsMm[3];
    if(!half||half>320000||half%1000||recipe.grid.cellMm>250||
       recipe.boundsMm[0]!==-half||recipe.boundsMm[2]!==-half||recipe.boundsMm[5]!==half||
       !sheet||!sheet.matrix.equals(identity)||level===undefined||recipe.studio?.motion?.ground===false||recipe.studio?.ocean||
       sheet.geometry.groups.length||!sheet.geometry.index||level-lift<recipe.boundsMm[1]/1000+.5){
      this.recipe=this.work=this.map=undefined;this.waiting=false;return;
    }
    if(this.recipe!==recipe||this.source!==sheet.geometry||level!==this.level||this.lift!==lift){
      this.recipe=recipe;this.source=sheet.geometry;this.level=level;this.lift=lift;
      this.map=undefined;this.waiting=false;
      this.work=possible(sheet.geometry,recipe,level,lift);
    }
    // Until the map exists, hidden() cannot spend its .45 ms checking
    // sight lines. Use that share for the hills as well, still yielding
    // after every new hill instead of running a whole triangle at once.
    const until=performance.now()+1;
    while(this.work){
      const v=this.work.next();
      if(v.done){
        this.map=v.value;this.work=undefined;
        const n=this.map?.cells.length??0;
        this.waiting=!!this.map;this.proofs=new Float64Array(3*n);this.found=new Uint8Array(n);this.seen.fill(0);this.forget();
        break;
      }
      if(performance.now()>=until)break;
    }
  }
  hidden(model:T.Object3D,eyes:T.Camera[],view:{intersectsBox(b:T.Box3):boolean},bank?:Bank){
    if(this.resting||!this.map||!eyes.length)return false;
    const {floor,other,cells}=this.map,area=bank?.surface,{mid,eye}=this;
    this.inverse.copy(model.matrixWorld).invert();
    mid.set(0,0,0);
    for(const e of eyes)mid.add(eye.setFromMatrixPosition(e.matrixWorld));
    mid.divideScalar(eyes.length).applyMatrix4(this.inverse);
    if(this.inverse.getMaxScaleOnAxis()>1.001||mid.y<=this.level+this.lift+.2||Math.max(Math.abs(mid.x),Math.abs(mid.z))>=floor.half-.5)return false;
    let apart=0,tilt=0;
    for(const e of eyes){
      if(!(e instanceof T.PerspectiveCamera)||e.near>.12)return false;
      eye.setFromMatrixPosition(e.matrixWorld).applyMatrix4(this.inverse);
      apart=Math.max(apart,eye.distanceTo(mid));tilt=Math.max(tilt,Math.abs(eye.y-mid.y));
    }
    if(apart>=reaches[1].side||tilt>reaches[1].up)return false;
    if(!area&&!other.isEmpty()&&view.intersectsBox(this.box.copy(other).applyMatrix4(model.matrixWorld)))return false;
    // Only what the eyes look at is asked for, and the patch first that was open before: it usually still is, and then that is
    // the answer. A patch that is covered stays so for several steps.
    const {found,proofs,box}=this,which=area?0:1,first=this.seen[which]!,until=performance.now()+.45;
    for(let n=-1;n<cells.length;n++){
      const i=n<0?first:n;
      if(i>=cells.length||n===first)continue;
      const at=3*i,kind=found[i]!;
      const far=Math.hypot(mid.x-proofs[at]!,mid.y-proofs[at+1]!,mid.z-proofs[at+2]!),rise=Math.abs(mid.y-proofs[at+1]!);
      if(kind&&far+apart<=reaches[kind-1]!.side&&rise+tilt<=reaches[kind-1]!.up)continue;
      const patch=cells[i]!;
      if(area&&(patch.x+step/2-area.x)**2+(patch.z+step/2-area.z)**2>(area.radius+1.72)**2)continue;
      box.min.set(patch.x,this.level-this.lift-.06,patch.z);box.max.set(patch.x+step,patch.top,patch.z+step);
      if(!view.intersectsBox(box.applyMatrix4(model.matrixWorld)))continue;
      if(kind||far>.08||rise>.01){
        // Bound the cost of arriving or moving. Keep the full drawing while
        // any part that shows remains untested.
        if(n>=0&&performance.now()>until){this.waiting=true;return false;}
        mid.toArray(proofs,at);
        found[i]=0;
        for(const [k,reach] of reaches.entries()){
          box.min.set(patch.x,this.level-this.lift-.06,patch.z);box.max.set(patch.x+step,patch.top,patch.z+step);
          if(floor.blocks(patch,mid,reach.side)||this.blocked(box,4,reach)){found[i]=k+1;break;}
        }
      }
      if(!found[i]){this.seen[which]=i;this.waiting=false;return false;}
    }
    this.waiting=false;
    return true;
  }
}
