// The flat level may serve an underground room and an unrelated pond.
// Work from the actual sheet triangles, in model space. Never use a
// center sample to conclude that a whole patch is buried.
import * as T from "three";
import {hillRange,liftedBox,sculptedBasin} from "./voxel/field.js";
import {STROKE_MARGIN_MM} from "./voxel/district.js";
import {padsFor} from "./voxel/foundations.js";
import type {Recipe} from "./voxel/recipe.js";
import type {Blockout} from "./blockout.js";
import {panels,crosses} from "./solid-panels.js";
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
  top(i:number,j:number){
    const k=i+j*this.n;
    if(Number.isNaN(this.base[k]))this.base[k]=Math.min(this.cuts[k]!,
      hillRange(this.r,i*step-this.half-.5,j*step-this.half-.5,step+1)[0]/1000)-.32;
    return this.base[k]!;
  }
  // One cross section whose entire footprint is inside opaque ground
  // separates both eyes from every point of the box.
  blocks(p:Patch,eye:T.Vector3){
    for(const t of [.7,.55,.8,.4,.9,.6]){
      const y=eye.y+(p.top-eye.y)*t+.12;
      const x=eye.x+(p.x-eye.x)*t,z=eye.z+(p.z-eye.z)*t;
      const right=this.at(x+step*t+.12),end=this.at(z+step*t+.12);
      let solid=true;
      for(let j=this.at(z-.12);solid&&j<=end;j++)for(let i=this.at(x-.12);i<=right;i++){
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
      if(top<floor.top(c,b))continue;
      const old=cells.get(key);
      if(old)old.top=Math.max(old.top,top);
      else cells.set(key,{x:c*step-floor.half,z:b*step-floor.half,top});
      if(cells.size>1024)return; // open water
    }
  }
  if(!other.isEmpty())other.expandByScalar(lift+.01);
  return {floor,other,cells:[...cells.values()]};
}

export class OutsideWater {
  get preparing(){return !!this.work||!!this.map&&this.cursor<this.map.cells.length;}
  private walls?:Blockout["roomGeometry"];
  private solids:T.Box3[]=[];
  private work?:ReturnType<typeof possible>;
  private map?:{floor:Floor;other:T.Box3;cells:Patch[]};
  private recipe?:Recipe;
  private original?:T.BufferGeometry;
  private source?:T.BufferGeometry;
  private level=0;
  private lift=0;
  private readonly box=new T.Box3();
  private readonly center=new T.Vector3(Infinity,0,0);
  private readonly eye=new T.Vector3();
  private readonly mid=new T.Vector3();
  private readonly inverse=new T.Matrix4();
  private readonly open:Patch[]=[];
  private cursor=0;
  private blocked(box:T.Box3,depth:number):boolean{
    for(const s of this.solids)if(crosses(s,this.center,box,.12))return true;
    if(depth===0)return false;
    const axis=depth%2?"z":"x",lo=box.min[axis],hi=box.max[axis];
    box.max[axis]=(lo+hi)*.5;
    const left=this.blocked(box,depth-1);
    box.min[axis]=box.max[axis];box.max[axis]=hi;
    const both=left&&this.blocked(box,depth-1);
    box.min[axis]=lo;
    return both;
  }
  current(recipe:Recipe|undefined,water:Blockout["water"],walls:Blockout["roomGeometry"]){
    return !!recipe&&recipe===this.recipe&&this.walls?.parts===walls.parts&&this.walls.plans===walls.plans&&
      water.stillSheet?.matrix.equals(identity)&&this.original===water.stillSheet.geometry&&
      this.level===water.stillLevel&&this.lift===water.mirrorRise-.056;
  }
  prepare(recipe:Recipe|undefined,sheet:T.Mesh|undefined,level:number|undefined,lift:number,walls?:Blockout["roomGeometry"],original?:T.BufferGeometry){
    this.original=original;
    if(this.walls?.parts!==walls?.parts||this.walls?.plans!==walls?.plans){
      this.walls=walls;this.solids=walls?panels(walls).slice(0,48):[];this.center.x=Infinity;
    }
    const half=recipe?.boundsMm[3];
    if(!recipe||!half||half>320000||half%1000||recipe.grid.cellMm>250||
       recipe.boundsMm[0]!==-half||recipe.boundsMm[2]!==-half||recipe.boundsMm[5]!==half||
       !sheet||!sheet.matrix.equals(identity)||level===undefined||recipe.studio?.motion?.ground===false||recipe.studio?.ocean||
       sheet.geometry.groups.length||!sheet.geometry.index||level-lift<recipe.boundsMm[1]/1000+.5){
      this.recipe=this.work=this.map=undefined;return;
    }
    if(this.recipe!==recipe||this.source!==sheet.geometry||level!==this.level||this.lift!==lift){
      this.recipe=recipe;this.source=sheet.geometry;this.level=level;this.lift=lift;
      this.map=undefined;this.center.x=Infinity;
      this.work=possible(sheet.geometry,recipe,level,lift);
    }
    const until=performance.now()+.55;
    while(this.work){
      const v=this.work.next();
      if(v.done){this.map=v.value;this.work=undefined;break;}
      if(performance.now()>=until)break;
    }
  }
  hidden(model:T.Object3D,eyes:T.Camera[],view:{intersectsBox(b:T.Box3):boolean},bank?:Bank){
    if(!this.map||!eyes.length)return false;
    const {floor,other,cells}=this.map,area=bank?.surface;
    this.inverse.copy(model.matrixWorld).invert();
    this.mid.set(0,0,0);
    for(const eye of eyes)this.mid.add(this.eye.setFromMatrixPosition(eye.matrixWorld));
    this.eye.copy(this.mid).divideScalar(eyes.length).applyMatrix4(this.inverse);
    if(this.inverse.getMaxScaleOnAxis()>1.001||this.eye.y<=this.level+this.lift+.2||Math.max(Math.abs(this.eye.x),Math.abs(this.eye.z))>=floor.half-.5)return false;
    if(this.eye.distanceToSquared(this.center)>.08**2||Math.abs(this.eye.y-this.center.y)>.01){
      this.center.copy(this.eye);
      this.open.length=this.cursor=0;
    }
    // Bound the cost of arriving or moving. Keep the full drawing while
    // any part remains untested. Looking around reuses the same proof.
    if(this.cursor<cells.length){
      const until=performance.now()+.45;
      while(this.cursor<cells.length){
        if(!(this.cursor%16)&&performance.now()>until)return false;
        const patch=cells[this.cursor++]!;
        if(floor.blocks(patch,this.center))continue;
        this.box.min.set(patch.x,this.level-this.lift-.06,patch.z);
        this.box.max.set(patch.x+step,patch.top,patch.z+step);
        if(!this.blocked(this.box,4))this.open.push(patch);
      }
    }
    for(const eye of eyes)if(!(eye instanceof T.PerspectiveCamera)||eye.near>.12||
      this.eye.setFromMatrixPosition(eye.matrixWorld).applyMatrix4(this.inverse).distanceToSquared(this.center)>.12**2||Math.abs(this.eye.y-this.center.y)>.025)return false;
    if(!area&&!other.isEmpty()&&view.intersectsBox(this.box.copy(other).applyMatrix4(model.matrixWorld)))return false;
    for(const {x,z,top} of this.open){
      if(area&&(x+step/2-area.x)**2+(z+step/2-area.z)**2>(area.radius+1.72)**2)continue;
      this.box.min.set(x,this.level-this.lift-.06,z);this.box.max.set(x+step,top,z+step);
      if(view.intersectsBox(this.box.applyMatrix4(model.matrixWorld)))return false;
    }
    return true;
  }
}
