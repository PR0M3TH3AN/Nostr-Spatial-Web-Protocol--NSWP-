import * as T from "three";
import { original } from "../catalog.js";
import { highland } from "../geology.js";
import { groundMaterial, weatherTile } from "../weathering.js";
import { alpineGLSL } from "./mountain-surface.js";
import { MountainSheet, texels } from "./mountain-sheet.js";
import { Peak } from "./mountain-path.js";
import { Range } from "./mountain-range.js";
import { landscapeTexture } from "./forms.js";
import { DEFAULTS, WIDE_BOUNDS } from "./strokes.js";
import { valueNoise } from "./noise.js";
import type { Recipe, Stroke } from "./recipe.js";

// One metre per node. This small tabletop can keep all of its vertices
// resident. No world, worker queue, authoring history or save is opened.
const X=64, Z=44, stride=2*X+1, count=stride*(2*Z+1);
const world:Recipe={...DEFAULTS,boundsMm:WIDE_BOUNDS,seed:1,edits:[]};
const radius=32000, height=12800, pitchMm=1000;
const profile={curve:"round",core:25,form:"mountain",height,pitchMm,
  ...landscapeTexture(height,3000,60,pitchMm)} as const;

function finish(){
  const m=groundMaterial();
  m.paint({...original,geology:{...highland,soil:"talus",snow:18750}});
  const compile=m.onBeforeCompile.bind(m),textures=new Set<T.Texture>();
  m.customProgramCacheKey=()=>"forge-mountain-table-v1";
  m.onBeforeCompile=(s,renderer)=>{
    compile(s,renderer);
    // Only the noise tile belongs to the rest of Forge. Capture textures
    // created by this private weathering stack before renderer bindings.
    for(const u of Object.values(s.uniforms)){
      const texture=u.value;
      if(texture instanceof T.Texture && texture!==weatherTile())textures.add(texture);
    }
    const snow="if(forgeKinds.x>=0. && forgeClimate.x<25.)";
    s.fragmentShader=s.fragmentShader.replace(snow,
      "float vAlpine=smoothstep(2.,10.,p.y);"+alpineGLSL+snow);
  };
  m.addEventListener("dispose",()=>{for(const t of textures)t.dispose();textures.clear();});
  return m;
}

type Pull={peak:Peak; range:Range; before:Float32Array; lastHeight:number};

export class MountainTable {
  private readonly sheet=new MountainSheet(new Float32Array(texels*2));
  private readonly ground=new T.PlaneGeometry(2*X,2*Z,2*X,2*Z).rotateX(-Math.PI/2);
  private readonly edge=new Float32Array(count);
  private readonly bounds=new T.Box3(new T.Vector3(-X,-2,-Z),new T.Vector3(X,0,Z));
  private readonly hit=new T.Vector3();
  readonly mesh=new T.Mesh(this.ground,finish());
  readonly reach=X*1000;
  private bed:Float32Array=new Float32Array(count);
  private pull?:Pull;
  onChange?:()=>void;
  constructor(){
    this.mesh.name="forge-tour-valley";
    for(const a of [this.ground.attributes.position,this.ground.attributes.normal])
      if(a instanceof T.BufferAttribute)a.setUsage(T.DynamicDrawUsage);
    this.ground.setAttribute("exposureMask",new T.BufferAttribute(new Uint8Array(count),1,true));
    const blank=new T.BufferAttribute(new Uint8Array(count*4),4,true);
    this.ground.setAttribute("landWeights",blank);
    this.ground.setAttribute("landLayers",blank);
    // A rolling granite shelf, with a low pass in the foreground. Fade
    // the last few rows into the rim so a sweep can run off the edge.
    for(let z=-Z,i=0;z<=Z;z++)for(let x=-X;x<=X;x++,i++){
      const margin=Math.min(X-Math.abs(x),Z-Math.abs(z));
      const grain=valueNoise(5,x*1000,z*1000,7900,3)/65536;
      const rise=5*Math.exp(-((x+42)**2+(z+23)**2)/360);
      this.edge[i]=T.MathUtils.smoothstep(margin,0,9);
      this.bed[i]=-2+T.MathUtils.smoothstep(margin,0,4)*(4.1+rise+1.24*grain+.67*Math.sin(.13*x+.19*z));
    }
    this.write(this.bed);
  }

  get active(){return !!this.pull;}
  prime(at:T.Vector3){
    if(!this.pull)this.sheet.prime(world,profile,radius,at.x,at.z);
  }
  begin(at:T.Vector3,scale:number,y?:number){
    const s:Stroke={id:1,op:"add",radiusMm:radius,profile:{...profile},pointsMm:[this.mm(at)]};
    const peak=new Peak(s,scale);
    if(y!==undefined)peak.lift(y);
    this.pull={peak,range:new Range(s,world),before:this.bed,lastHeight:0};
    this.bed=this.bed.slice();
    this.preview();
  }
  private mm(at:T.Vector3):Stroke["pointsMm"][number]{
    return [Math.round(at.x*1000),Math.round(at.y*1000),Math.round(at.z*1000)];
  }
  move(at:T.Vector3|null,y?:number){
    const p=this.pull?.peak;
    if(!p)return;
    if(y!==undefined)p.lift(y);
    if(at){
      const path=p.move(this.mm(at));
      if(path)p.stroke.pointsMm=path;
    }
    this.preview();
  }
  wheel(steps:number){
    this.pull?.peak.turn(steps);
    this.preview();
  }
  private preview(){
    const p=this.pull;
    if(!p)return;
    const s=p.peak.stroke,h=s.profile!.height;
    if(!this.sheet.update(world,s,p.range)&&p.lastHeight===h)return;
    p.lastHeight=h;
    for(let z=-Z,i=0;z<=Z;z++)for(let x=-X;x<=X;x++,i++)
      this.bed[i]=p.before[i]+this.edge[i]*this.sheet.nodeMm(x,z,h)*.001;
    this.write(this.bed);
  }
  // Keep the displayed buffer on release. Undo/redo swap complete beds
  // by reference, avoiding drift from applying inverse displacements.
  release(){
    const before=this.pull!.before,after=this.bed;
    this.pull=undefined;
    return (redo:boolean)=>this.write(redo?after:before);
  }
  cancel(){
    if(this.pull)this.release()(false);
  }
  private write(bed:Float32Array){
    this.bed=bed;
    const p=this.ground.attributes.position,n=this.ground.attributes.normal;
    let high=0;
    for(let i=0;i<count;i++){
      const x=i%stride,y=bed[i];
      high=Math.max(high,y);
      p.setY(i,y);
      const dx=(bed[x?i-1:i]-bed[x===2*X?i:i+1])*.5;
      const dz=(bed[i<stride?i:i-stride]-bed[i>=count-stride?i:i+stride])*.5;
      const by=1/Math.sqrt(1+dx*dx+dz*dz);
      n.setXYZ(i,dx*by,by,dz*by);
    }
    p.needsUpdate=n.needsUpdate=true;
    this.bounds.max.y=high+.01;
    this.ground.boundingBox=this.bounds;
    this.ground.boundingSphere=this.bounds.getBoundingSphere(this.ground.boundingSphere??new T.Sphere());
    this.onChange?.();
  }

  // Interpolate the same diagonal used by PlaneGeometry. The ray, feet
  // and handles agree on steep faces, including after a history step.
  private height(x:number,z:number){
    const u=x+X,v=z+Z,a=Math.min(2*X-1,Math.floor(u)),b=Math.min(2*Z-1,Math.floor(v));
    const dx=u-a,dz=v-b,i=a+b*stride,h=this.bed;
    return dx+dz<=1 ? h[i]*(1-dx-dz)+dx*h[i+1]+dz*h[i+stride]
      : h[i+stride+1]*(dx+dz-1)+(1-dx)*h[i+stride]+(1-dz)*h[i+1];
  }
  soil=(x:number,z:number)=>Math.abs(x)>1000*(X-2)||Math.abs(z)>1000*(Z-2)
    ?NaN:1000*this.height(x/1000,z/1000);

  // Intersect the occupied slice of a ray, then bisect the first
  // crossing. The tabletop is at most 156 nodes across its diagonal.
  aim(ray:T.Ray){
    const p=this.hit;
    if(!this.bounds.containsPoint(ray.origin)){
      if(!ray.intersectBox(this.bounds,p))return null;
    }else p.copy(ray.origin);
    const start=p.distanceTo(ray.origin);
    for(let n=0;n<=400;n++){
      const t=start+n*.5;
      ray.at(t,p);
      if(Math.abs(p.x)>X+.001||Math.abs(p.z)>Z+.001)return null;
      if(p.y>this.height(p.x,p.z))continue;
      let lo=Math.max(start,t-.5),hi=t;
      for(let j=0;j<12;j++){
        const mid=(lo+hi)*.5;
        ray.at(mid,p);
        if(p.y>this.height(p.x,p.z))lo=mid;else hi=mid;
      }
      ray.at(hi,p);
      return Number.isFinite(this.soil(p.x*1000,p.z*1000))?p:null;
    }
    return null;
  }
}
