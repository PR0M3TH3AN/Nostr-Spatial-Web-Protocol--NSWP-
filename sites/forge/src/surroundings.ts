import * as T from "three";
import {BankCamera,bankTarget,bankBytes,type Bank,type Disc} from "./mirror-capture.js";
import {SurfaceMirrors} from "./surface-mirrors.js";
import type {LocalReflection} from "./local-reflection.js";
import type {Blockout} from "./blockout.js";
import type {Recipe} from "./voxel/recipe.js";
import {lengths} from "./voxel/mouths.js";
import {pondBounds,inPond} from "./voxel/pond.js";
import {shoreAt} from "./sea.js";
import {PlaneMirror} from "./mirror-plane.js";
import {mirrorPlane,mirrorThings,wallList,type surroundInputs,type rainInputs} from "./mirror-light.js";

type Inputs=ReturnType<typeof surroundInputs>;
type Picture={walls:T.Vector4[];from:Bank;stamp:string;target:T.WebGLCubeRenderTarget;fade:number};
type Wanted={from:Bank;stamp:string};
const distance=(a:Bank,v:T.Vector3)=>Math.hypot(a.x-v.x,a.y-v.y,a.z-v.z);
const same=(a:Bank,b:Bank)=>a.x===b.x&&a.y===b.y&&a.z===b.z&&a.radius===b.radius;

// Fixed in drawing space. Walking never drags a camera along with the eye.
export function bankPlaces(r:Recipe){
  const places:Bank[]=[];
  for(const [id,m] of (r.studio?.marks??[]).entries()){
    if(m.kind!=="pond"&&m.kind!=="river"||m.falls?.layer)continue;
    // Space cameras by length, independent of how often the hand was sampled.
    if(m.kind==="river"||(!m.enclosed&&m.points.length>1)){
      const along=lengths(m.points),span=along.at(-1)!;
      const count=Math.max(1,Math.min(64,Math.ceil(span/12500)));
      // Cover the real course with overlapping discs. A single large
      // circle around a bend includes both dry banks and can surround
      // the eye even when the entire river is behind it.
      const discs:Disc[]=[];
      const steps=Math.max(1,Math.min(256,Math.ceil(span/3000)));
      let j=1;
      for(let i=0;i<steps;i++){
        const d=span*(i+.5)/steps;
        while(j<along.length-1&&along[j]<d)j++;
        const [x,z]=m.points[j-1],[u,v]=m.points[j]??m.points[0];
        const t=(d-along[j-1])/(along[j]-along[j-1]||1);
        discs.push({x:(x+(u-x)*t)*.001,z:(z+(v-z)*t)*.001,radius:(m.radius+.5*span/steps)*.001});
      }
      j=1;
      for(let k=0;k<count;k++){
        const d=span*(k+.5)/count;
        while(j<along.length-1&&along[j]<d)j++;
        const [x,z,h]=m.points[j-1],[u,v,w]=m.points[j]??m.points[0];
        const t=(d-along[j-1])/(along[j]-along[j-1]||1);
        const px=(x+(u-x)*t)/1000,pz=(z+(v-z)*t)/1000;
        // One locally level reach. A waterfall or a steep channel keeps
        // the sky, even if its mouth shares a lake's elevation.
        const gentle=Math.abs(w-h)<=.012*(along[j]-along[j-1]||1);
        const radius=14+m.radius*.001;
        const surface=gentle&&m.radius>=1000?{id,x:px,z:pz,radius,river:m.kind==="river",
          reach:discs.filter(a=>Math.hypot(px-a.x,pz-a.z)<radius+a.radius)}:undefined;
        places.push({x:px,z:pz,y:(h+(w-h)*t)/1000+.09,surface,
          radius:Math.min(11,Math.max(2.5,m.radius*.00125))});
      }
      continue;
    }
    const [x,z,u,v]=pondBounds(m.points);
    const y=m.points[0][2]/1000+.09;
    const radius=(m.radius+Math.max(u-x,v-z)*.5)/1000;
    const a=(x+u)*.5,b=(z+v)*.5;
    const surface=radius>=1?{id,x:a/1000,z:b/1000,radius,river:false}:undefined;
    const before=places.length;
    const spacing=Math.max(12000,radius*200);
    const steps=radius>12?Math.ceil(radius*1000/spacing):0;
    for(let i=-steps;i<=steps;i++)for(let j=-steps;j<=steps;j++){
      const px=a+i*spacing,pz=b+j*spacing;
      if(m.enclosed?!inPond(m.points,px,pz):Math.hypot(px-a,pz-b)>.92*m.radius)continue;
      places.push({surface,x:px/1000,y,z:pz/1000,radius:Math.min(radius,12)});
    }
    if(places.length===before)places.push({surface,x:m.points[0][0]/1000,y,z:m.points[0][1]/1000,radius:Math.min(12,radius)});
  }
  return places;
}

// The sea has no brush path. Keep a local footprint of the wet part
// of the sheet, using the very depth and river masks drawn by the sea.
// Only the plane sees this candidate. Never create bank cubes for it.
function seaBank(b:Blockout,eye:T.Vector3,level:number):Bank|undefined{
  const coast=b.water.coast,span=b.halfExtent/500,endless=!!b.state.ocean;
  if(!coast.side||Math.abs(eye.y-level)>13)return;
  const cx=4*Math.round(eye.x/4),cz=4*Math.round(eye.z/4);
  const reach:Disc[]=[];
  let closest=Infinity,x=cx,z=cz;
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
    if(i*i+j*j>25)continue;
    const u=cx+4*i,v=cz+4*j;
    if(!endless&&Math.max(Math.abs(u),Math.abs(v))>span*.5)continue;
    if(shoreAt(coast,u,v,span,endless).depth<=.03||coast.reach.at(u,v,span).share<.5)continue;
    reach.push({x:u,z:v,radius:2.84});
    const d=Math.hypot(eye.x-u,eye.z-v);
    if(d<closest){closest=d;x=u;z=v;}
  }
  if(reach.length)return {x,z,y:level+.09,radius:2.84,
    surface:{id:-1,x:cx,z:cz,radius:22,river:false,reach}};
}

// Water that lies still at the level of the whole map has no sheet of its own: it is drawn as a pond is, and mirrors as one.
// Only where the ground really is under it, so a flooded cellar doesn't mirror from beneath the hill.
export function stillBank(level:number,span:number,eye:T.Vector3,waterLevel:(x:number,z:number)=>number):Bank|undefined{
  if(Math.abs(eye.y-level)>13)return;
  const cx=4*Math.round(eye.x/4),cz=4*Math.round(eye.z/4),reach:Disc[]=[];
  let x=cx,z=cz,closest=Infinity;
  for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
    if(i*i+j*j>25)continue;
    const u=cx+4*i,v=cz+4*j;
    if(Math.max(Math.abs(u),Math.abs(v))>span*.5||Math.abs(waterLevel(u*1000,v*1000)/1000-level)>.001)continue;
    reach.push({x:u,z:v,radius:2.84});
    const d=Math.hypot(eye.x-u,eye.z-v);
    if(d<closest){closest=d;x=u;z=v;}
  }
  if(reach.length)return {x,z,y:level+.09,radius:2.84,surface:{id:-2,x:cx,z:cz,radius:22,river:false,reach}};
}

// Compare nearby authored features once after an edit, never each face.
// A tall building can be seen over the top of a much nearer bank.
export function bankStamp(r:Recipe,at:Bank){
  const x=at.x*1000,z=at.z*1000,range=48000;
  const near=(u:number,v:number,pad=0)=>Math.abs(x-u)<=range+pad&&Math.abs(z-v)<=range+pad;
  const s=r.studio;
  function touches(points:number[][],axis:number,radius:number){
    if(!points.length)return false;
    let u=points[0][0],v=points[0][axis];
    for(const p of points){
      if(Math.max(u,p[0])+radius>=x-range&&Math.min(u,p[0])-radius<=x+range&&
         Math.max(v,p[axis])+radius>=z-range&&Math.min(v,p[axis])-radius<=z+range)return true;
      u=p[0];v=p[axis];
    }
    return false;
  }
  return JSON.stringify([r.seed,r.terrain,s?.surface,s?.paint?.grass,s?.paint?.rock,
    s?.paint?.gray,s?.paint?.orange,s?.paint?.season,s?.paint?.garden,s?.sun,s?.fill,s?.azimuth,s?.elevation,
    s?.atmosphere,s?.light,s?.sky,
    s?.motion?.ground,s?.blocks.filter(b=>near(b.x,b.z,b.w+b.d)),(s?.plants??[]).filter(p=>near(p.x,p.z)),
    (s?.marks??[]).filter(m=>touches(m.points,1,m.radius)),r.edits.filter(e=>touches(e.pointsMm,2,e.radiusMm))]);
}

// Fit the closest four supports crossing the waterline. Stored with the
// finished picture so a moved wall cannot bend the previous photograph.
export function bankWalls(r:Recipe,from:Bank){
  const walls=wallList();
  const candidates=[];
  for(const b of r.studio?.blocks??[]){
    if(b.y>from.y*1000+300||b.y+b.h<from.y*1000-100||b.w<=0||b.d<=0)continue;
    const x=(b.x+b.w*.5)/1000,z=(b.z+b.d*.5)/1000;
    const w=b.w/2000,d=b.d/2000;
    const dx=Math.abs(x-from.x)-w,dz=Math.abs(z-from.z)-d;
    if(Math.max(dx,dz)<=0)continue;
    const range=Math.hypot(Math.max(0,dx),Math.max(0,dz));
    if(range<from.radius*1.4)candidates.push({x,z,w,d,range});
  }
  candidates.sort((a,b)=>a.range-b.range);
  candidates.slice(0,walls.length).forEach(({x,z,w,d},i)=>{
    // One signed face coordinate and its transverse interval as seen
    // by the bank camera. Include the visible side of an oblique pier.
    const a=x-from.x,c=z-from.z;
    const side=Math.abs(a)-w>Math.abs(c)-d;
    const normal=side?a:c,depth=side?w:d,center=side?c:a,half=side?d:w;
    const face=normal-Math.sign(normal)*depth;
    const scale=Math.abs(face)/(Math.abs(normal)+depth);
    const low=Math.min(center-half,(center-half)*scale),high=Math.max(center+half,(center+half)*scale);
    walls[i].set(side?face:0,side?0:face,(low+high)*.5,(high-low)*.5);
  });
  return walls;
}

// Two published photographs and one scratch target. Replacing a photo
// never overwrites the one the eyes are using halfway through the cube.
export class Surroundings {
  private places:Bank[]=[];
  private pools:Bank[]=[];
  private shoreVersion=-1;
  private reachVersion=-1;
  private seaLevel?:number;
  private supportsFor?:Bank;
  private waterRoom={value:null as T.Texture|null};
  private revision?:Recipe;
  private stamped?:Recipe;
  private sure=false;
  private pendingRecipe?:Recipe;
  private wanted:Wanted[]=[];
  private photos:Picture[]=[];
  private scratch?:T.WebGLCubeRenderTarget;
  private camera?:BankCamera;
  private request?:Wanted;
  private cursor=0;
  private quiet=0;
  private last=new T.Vector3(Infinity,0,0);
  private side=0;
  trialSide?:256|512;
  private wet=false;
  private film?:ReturnType<typeof rainInputs>;
  private frame=0;
  private failed=false;
  enabled=true;
  faces=0;
  published=0;
  lastFaceMs=0;
  maxFaceMs=0;
  // Trial observer, outside the timed scene render.
  observe?:(begin:boolean)=>void;
  private surfaces?:SurfaceMirrors;
  private shiny=false;
  private boundsFor?:Picture;
  /** Whether the water shows trees and shore. Turned off, all of it is gone: the picture, its memory, its ground and its part of the water's programs. */
  private shore=false;
  /** Seconds in a world without any water. */
  private dry=0;
  get showing(){return this.shore;}
  holdMirror = false;
  get mirrorReady() { return !this.enabled || !this.shore || !!this.waterRoom.value || !this.plane?.enabled || !!this.plane.count; }
  show(on:boolean){
    if(!this.plane||on===this.shore)return;
    this.shore=on;
    this.b.water.mirrors(on);
    if(on){this.plane.renew();this.plane.arrive();}
    else{
      this.plane.dispose();
      this.pools=[];this.supportsFor=undefined;this.last.x=Infinity;
      if(!mirrorThings){this.camera?.dispose();this.camera=undefined;}
    }
  }
  readonly u:Inputs;
  readonly plane?:PlaneMirror;
  constructor(private b:Blockout,private model:T.Group,private room:LocalReflection){
    const u=this.u=room.outside!;
    if(mirrorPlane)this.plane=new PlaneMirror(u);
    // All receivers keep the same uniform objects, even when they compile
    // before a picture is available or switch material variants later.
    const {bankPlane,bankPlaneArea,bankPlaneVP,bankPlaneEyes,bankPlaneBlend,bankPlaneWide,bankPlaneCrop,bankStereo,bankSupports,bankWeather}=u;
    b.water.reflectSky({bankPlane,bankPlaneArea,bankPlaneVP,bankPlaneEyes,bankPlaneBlend,bankPlaneWide,bankPlaneCrop,bankStereo,
      bankSupports,bankWeather,...b.atmosphere.rain.mirror,rainBank:this.waterRoom});
    Object.assign(room.uniforms,b.atmosphere.rain.mirror);
    u.bankSky.value=b.water.sky;
    if(mirrorThings)this.surfaces=new SurfaceMirrors(model,room);
    this.show(true);
  }
  get bytes(){return bankBytes(this.side)*(this.photos.length+Number(!!this.scratch));}
  // step() cannot take a face while disabled or after failure. Keep the wanted
  // bank for re-enabling, but don't wait for it or copy the terrain every frame.
  get busy(){return this.enabled&&!this.failed&&(!!this.request||this.wanted.some(w=>!this.saved(w)));}
  get status(){return {faces:this.faces,published:this.published,bytes:this.bytes,side:this.side,
    busy:this.busy,settled:this.quiet>=.16,error:this.failed,maxFaceMs:this.maxFaceMs,photos:this.photos.map(p=>p.from),wanted:this.wanted.map(w=>w.from)};}
  private saved(w:Wanted){return this.photos.find(p=>same(p.from,w.from)&&p.stamp===w.stamp);}
  dispose(){
    this.plane?.dispose();
    this.resetPictures();
  }
  private resetPictures(){
    this.waterRoom.value=null;
    if(this.film){
      this.film.rainBank.value=null;
      this.film.rainFrom.value.w=0;
      this.film=undefined;
    }
    this.camera?.dispose();this.camera=undefined;
    this.scratch?.dispose();this.scratch=undefined;
    for(const p of this.photos)p.target.dispose();
    this.photos=[];this.request=undefined;this.wanted=[];this.revision=undefined;
    this.u.bankA.value=null;
    this.u.bankStrength.value.set(0,0);
    this.u.bankOpen.value=false;this.u.bankFade.value=0;this.boundsFor=undefined;
  }
  // `calm`: nothing moves any more. The waters are looked up before that as well, and once more then, at their settled
  // heights. What a photograph is taken of is only decided in calm.
  private choose(r:Recipe,eye:T.Vector3,b:Blockout,calm:boolean){
    const changed=r!==this.revision;
    if(changed){this.places=bankPlaces(r);this.revision=r;}
    const wet=b.atmosphere.rain.enabled;
    const rolls=this.plane&&b.water.rollingLevel,level=rolls??(this.plane&&b.water.stillLevel);
    const shore=b.water.coast,version=shore.texture.version,mask=shore.reach.texture.version;
    const steady=level===this.seaLevel&&(level===undefined||
      (this.shoreVersion===version&&this.reachVersion===mask&&shore.reach.turn.value>=1));
    if(steady&&!changed&&wet===this.wet&&this.shiny===!!this.surfaces?.active&&(this.sure||!calm)&&eye.distanceToSquared(this.last)<.64)return;
    this.shiny=!!this.surfaces?.active;
    this.wet=wet;
    this.sure=calm;
    // One who jumps somewhere else finds the water there as it is, like one who has just come.
    if(eye.distanceToSquared(this.last)>36)this.plane?.arrive();
    this.last.copy(eye);
    const near=this.places.filter(p=>distance(p,eye)<25);
    // Use the settled heights after a confluence or terrain edit.
    for(const p of near){
      const h=b.water.waterLevel(p.x*1000,p.z*1000);
      if(Number.isFinite(h))p.y=h*.001+.09;
    }
    near.sort((a,b)=>distance(a,eye)-distance(b,eye));
    this.pools=near.filter(p=>p.surface);
    this.seaLevel=level;
    this.shoreVersion=version;
    this.reachVersion=mask;
    if(level!==undefined){
      const sea=rolls!==undefined?seaBank(b,eye,level):stillBank(level,b.halfExtent/500,eye,(x,z)=>b.water.waterLevel(x,z));
      if(sea)this.pools.push(sea);
    }
    if(!calm)return;
    const edited=r!==this.stamped;
    this.stamped=r;
    // A plane never needs a cube to be captured first. Only materials
    // and wet ground can ask for a stored outdoor picture.
    const dry=this.shiny||Object.entries(b.state.paint?.finishes??{}).some(([slot,f])=>
      slot!=="water"&&slot!=="deep"&&f?.reflect&&(f.rough??68)<60)||b.state.effects?.some(e=>e.kind==="Glass"||e.kind==="Valve");
    if(!this.surfaces||!wet&&!dry){
      this.wanted=[];this.request=undefined;
      return;
    }
    // The rain patch follows whole cells. Keep its camera still across
    // small steps, reuse a nearby pond if possible, never one per puddle.
    // In a dry world the same budget serves shiny objects at head height.
    if(!near.length||distance(near[0],eye)>Math.max(10,near[0].radius+5)){
      let x=Math.round(eye.x/6)*6,z=Math.round(eye.z/6)*6;
      // The snapped point can land inside the building while the eye
      // is outside. Stand in front of the nearest exterior wall instead.
      for(const {bounds:{min,max}} of b.roomGeometry.plans){
        if(x<min.x-.15||x>max.x+.15||z<min.z-.15||z>max.z+.15||eye.y<min.y-1||eye.y>max.y+2)continue;
        const side=Math.min(eye.x-min.x,max.x-eye.x,eye.z-min.z,max.z-eye.z);
        if(side===eye.x-min.x)x=min.x-.35;
        else if(side===max.x-eye.x)x=max.x+.35;
        else if(side===eye.z-min.z)z=min.z-.35;
        else z=max.z+.35;
      }
      const h=b.water.waterLevel(x*1000,z*1000);
      const soil=b.soil?.(x*1000,z*1000)??NaN;
      const level=Math.max(h,soil);
      const water=h>=soil;
      if(Number.isFinite(level)&&(wet||water||dry)){
        const y=level/1000+(wet||water ? .13:1.35);
        near.unshift({x,y,z,radius:7});
      }
    }
    const chosen=near.slice(0,1).map(p=>({...p}));
    this.wanted=chosen.map(from=>{
      const old=this.wanted.find(w=>same(w.from,from));
      if(!edited&&old)return old;
      const stamp=bankStamp(r,from);
      return old?.stamp===stamp&&old.from.surface===from.surface?old:{from,stamp};
    });
    if(this.request&&!this.wanted.includes(this.request))this.request=undefined;
  }
  private bind(dt:number,b:Blockout){
    const u=this.u;
    u.bankStrength.value.set(0,0);
    for(const p of this.photos)p.fade=Math.min(1,p.fade+dt*6);
    for(let i=0;i<this.wanted.length;i++){
      const p=this.photos.find(p=>same(p.from,this.wanted[i].from));
      if(!p)continue;
      const {x,y,z,radius}=p.from;
      if(!i&&this.boundsFor!==p){
        this.boundsFor=p;
        this.surfaces?.fit(p.from,b);
      }
      u.bankWallsA.value=p.walls;
      u.bankFromA.value.set(x,y,z,radius);
      u.bankA.value=p.target.texture;
      if(this.enabled)u.bankStrength.value.setComponent(i,p.fade);
    }
  }
  private groundPicture(b:Blockout,eye:T.Vector3,room?:LocalReflection){
    const m=this.film=b.atmosphere.rain.mirror;
    if(!m)return;
    m.rainFrom.value.w=0;
    m.rainHalf.value.setScalar(0);
    m.rainBank.value=null;
    if(!this.enabled)return;
    const u=room?.uniforms;
    if(u?.roomCube.value&&(u.roomAuto.value||u.roomReady.value)){
      const automatic=u.roomAuto.value;
      const centre=automatic?u.roomBox.value:u.roomCentre.value;
      const half=automatic?u.roomHalf.value:u.roomExtent.value;
      const c=automatic?u.roomTurn.value.x:1,s=automatic?u.roomTurn.value.y:0;
      const x=eye.x-centre.x,z=eye.z-centre.z;
      if(Math.abs(c*x+s*z)<half.x&&Math.abs(c*z-s*x)<half.z&&Math.abs(eye.y-centre.y)<half.y){
        // The indoor water and floor share the existing room picture.
        m.rainBank.value=u.roomCube.value;
        m.rainHalf.value.copy(half);
        m.rainBox.value.copy(centre);
        m.rainTurn.value.set(c,s);
        m.rainFrom.value.set(centre.x,centre.y,centre.z,1);
        if(automatic){
          const off=u.roomOffsetNow.value;
          m.rainFrom.value.set(centre.x+off.x,centre.y+off.y,centre.z+off.z,1);
        }
        return;
      }
    }
    if(this.u.bankStrength.value.x>0){
      m.rainBank.value=this.u.bankA.value;
      m.rainFrom.value.copy(this.u.bankFromA.value);
      m.rainWalls.value=this.u.bankWallsA.value;
    }
  }
  private publish(job:Wanted){
    let slot=this.photos.findIndex(p=>same(p.from,job.from));
    if(slot<0&&this.photos.length>=2)
      slot=this.photos.findIndex(p=>!this.wanted.some(w=>same(p.from,w.from)));
    const previous=this.photos[slot];
    const p={walls:bankWalls(this.revision!,job.from),from:job.from,stamp:job.stamp,target:this.scratch!,fade:previous&&same(job.from,previous.from)?1:0};
    if(slot<0)this.photos.push(p);else this.photos[slot]=p;
    this.scratch=previous?.target;
    this.request=undefined;this.published++;
  }
  // The water shows what stands there now, in every picture: while the trees
  // still get theirs, while ground streams in on a walk and during a stroke.
  private reflect(renderer:T.WebGLRenderer,ground:Iterable<T.Mesh>,eye:T.Vector3,dt:number){
    const {b,model,plane,revision}=this;
    // The last pond is gone, or another world has none: a few seconds later so are the picture and the copies that were drawn into it.
    // Water that is only far away keeps them, or they would be made anew with every walk past it.
    if(this.seaLevel!==undefined||this.places.some(p=>p.surface))this.dry=0;
    else if(plane&&this.dry<3&&(this.dry+=dt)>=3){
      plane.release();
      if(!mirrorThings){this.camera?.dispose();this.camera=undefined;}
    }
    if(this.holdMirror||!this.enabled||!this.shore||!revision||!plane?.enabled||!b.water.visible||b.water.submerged||this.waterRoom.value||!this.pools.length)return;
    this.camera??=new BankCamera();
    plane.schedule(renderer,visible=>plane.select(this.pools,eye,dt,visible),this.camera,b,model,ground,revision,pool=>{
      if(pool&&pool.surface!.id!==-1&&this.supportsFor!==pool){
        const a=pool.surface!;
        this.u.bankSupports.value=bankWalls(revision,{x:a.x,y:pool.y,z:a.z,radius:a.radius});
        this.supportsFor=pool;
      }
    });
  }
  step(renderer:T.WebGLRenderer,ground:Iterable<T.Mesh>,recipe:Recipe,eye:T.Vector3,dt:number,blocked:boolean){
    if(!this.shore&&!mirrorThings)return;
    const {b,model,room}=this;
    this.plane?.clear();
    this.surfaces?.age(dt);
    this.u.bankEye.value.copy(eye);
    this.u.bankInverse.value.copy(model.matrixWorld).invert();

    if(recipe!==this.pendingRecipe){
      this.pendingRecipe=recipe;this.quiet=0;this.request=undefined;
    }
    // Forge sets its renderer and camera on the first actual scene draw.
    if(!this.frame++||!model.visible){
      this.quiet=0;this.request=undefined;return;
    }
    const weather=b.atmosphere.rain.uniforms.rainPatch.value;
    this.u.bankWeather.value.set(weather.z,Math.max(0,weather.w-1),b.wind.vector.value.z);
    if(blocked||b.settling){
      this.quiet=0;this.request=undefined;
      this.choose(recipe,eye,b,false);
      return this.reflect(renderer,ground,eye,dt);
    }
    const side=this.trialSide??(renderer.xr.isPresenting?256:512);
    if(side!==this.side){this.resetPictures();this.side=side;}
    this.quiet+=Math.min(.05,dt);
    const calm=this.quiet>=.16;
    this.choose(recipe,eye,b,calm);
    if(!calm)return this.reflect(renderer,ground,eye,dt);
    this.bind(dt,b);
    this.u.bankFade.value=this.u.bankStrength.value.x;
    this.u.bankOpen.value=this.enabled&&this.u.bankFade.value>0;
    this.groundPicture(b,eye,room);
    this.waterRoom.value=this.film?.rainHalf.value.y?this.film.rainBank.value:null;
    // Only snapshot the iterator when the material cube also needs a face.
    if(this.busy)ground=Array.from(ground);
    this.reflect(renderer,ground,eye,dt);
    // A stored photograph is taken once, so it waits for every tree's picture.
    if(!this.enabled||this.failed||b.planting.cards.taking||b.planting.generated.taking)return;
    if(!this.request){
      this.request=this.wanted.find(w=>!this.saved(w));
      if(!this.request)return;
      this.cursor=0;
    }
    const t=performance.now();
    try{
      this.scratch??=bankTarget(side);
      this.camera??=new BankCamera(this.scratch);
      this.observe?.(true);
      this.camera.face(renderer,this.scratch,this.cursor,this.request.from,b,model,ground);
      this.faces++;
      if(++this.cursor===6)this.publish(this.request);
    }catch(error){
      this.failed=true;this.resetPictures();
      console.warn("Water reflections unavailable",error);
    }finally{
      this.observe?.(false);
      this.lastFaceMs=performance.now()-t;
      this.maxFaceMs=Math.max(this.maxFaceMs,this.lastFaceMs);
    }
  }
}
