import * as T from "three";
import {DRY,type Landscape} from "./landscape.js";
import type {Forge} from "./forge.js";
import type {Water} from "./water.js";
import type {SeaLakes} from "./own-bodies.js";
import type {Coast} from "./coast.js";
import {RippleContacts,maxTicks} from "./ripple-contacts.js";
import {rippleStep,limit} from "./ripple-shader.js";

export function rippleGrid(xr:boolean,width:8|16=8){
  const side=xr?128:256, span=xr?width:16;
  return {side,span,cell:span/side};
}
type Grid=ReturnType<typeof rippleGrid>;
type Origin={x:number;z:number};
export function rippleOrigin(g:Grid,x:number,z:number,old?:Origin){
  const left=Math.floor(x/g.cell)*g.cell-g.span/2, top=Math.floor(z/g.cell)*g.cell-g.span/2;
  const dx=old?(left-old.x)/g.cell:g.side, dz=old?(top-old.z)/g.cell:g.side;
  return {x:left,z:top,dx,dz,reset:Math.max(Math.abs(dx),Math.abs(dz))>=g.side};
}
const elapsed=(dt:number)=>Math.min(maxTicks,Math.max(0,dt*60));
export class RippleClock {
  time=0;
  tick=0;
  private end=0;
  wake(){this.end=this.tick+240;}
  get awake(){return this.tick<this.end;}
  advance(dt:number,step:(tick:number)=>void){
    this.time+=elapsed(dt);
    while(this.tick+1<=this.time+1e-7)step(++this.tick);
  }
}
type Shore=Pick<Coast,"side"|"data">&{texture:{version:number};reach?:{lakes?:SeaLakes}};
// Match the quarter-metre channel raster with a metre of spare room at
// each edge. Cache until a metre boundary or shore revision changes.
// RG velocity in 1/64 m/s, BA water elevation in cm (zero means dry).
export class RippleBed {
  readonly side:number;
  readonly area=new T.Vector3();
  readonly texture:T.DataTexture;
  private data:Uint8Array;
  private plan?:Landscape;
  private version=-1;
  private lakes?:SeaLakes;
  invalidate(){this.plan=undefined;}
  wet=false;
  constructor(span:number){
    this.side=(span+2)*4;
    this.data=new Uint8Array(this.side*this.side*4);
    this.texture=new T.DataTexture(this.data,this.side,this.side);
  }
  at(x:number,z:number){
    const i=Math.floor((x-this.area.x)*4), j=Math.floor((z-this.area.y)*4);
    if(i<0||j<0||i>=this.side||j>=this.side)return;
    const k=(i+j*this.side)*4,d=this.data;
    if(d[k+2]||d[k+3])return {x:(d[k]-128)/64,z:(d[k+1]-128)/64};
  }
  follow(plan:Landscape,c:Shore,x:number,z:number){
    const span=this.side/4,left=Math.round(x)-span/2,top=Math.round(z)-span/2;
    const lakes=c.reach?.lakes;
    const changed=this.plan!==plan||c.texture.version!==this.version||this.lakes!==lakes;
    this.lakes=lakes;
    if(!changed&&this.area.x===left&&this.area.y===top)return false;
    this.plan=plan;
    this.version=c.texture.version;
    this.area.set(left,top,span);
    const d=this.data,n=c.side,scale=n/plan.side;
    this.wet=false;
    d.fill(0);
    for(let j=0,k=0;j<this.side;j++)for(let i=0;i<this.side;i++,k+=4){
      const a=(left+plan.half/1000)*4+i,b=(top+plan.half/1000)*4+j;
      if(a<0||b<0||a>=plan.side||b>=plan.side)continue;
      const p=plan.channel(a+b*plan.side);
      if(!p)continue;
      const at=a-p.x+p.halo+(b-p.z+p.halo)*p.side,h=p.levels[at];
      if(h===DRY)continue;
      if(plan.sea===h&&!p.flow[2*at]&&!p.flow[2*at+1]){
        if(!lakes)continue;
        const ratio=lakes.side/plan.side;
        if(!lakes.ids[Math.floor(a*ratio)+Math.floor(b*ratio)*lakes.side])continue;
      }
      // Same bilinear signed depth as the water shader. The plan alone
      // can place water under a raised bank.
      const u=(a+.5)*scale-.5,v=(b+.5)*scale-.5,l=Math.floor(u),r=Math.floor(v);
      const x0=Math.max(0,l),x1=Math.min(n-1,l+1),z0=Math.max(0,r)*n,z1=Math.min(n-1,r+1)*n;
      const s=u-l,t=v-r,m=c.data;
      const depth=(m[4*(x0+z0)]*(1-s)+m[4*(x1+z0)]*s)*(1-t)+(m[4*(x0+z1)]*(1-s)+m[4*(x1+z1)]*s)*t;
      if(!(depth>255*.25/8))continue;
      const mark=p.rivers[(p.reach?.[at]??0)-1];
      const speed=Math.min(1.6,(.36+1.1*p.grade[at]/255)*(mark?.stream?.speed??mark?.falls?.rate??100)/100);
      d[k]=128+Math.round(p.flow[2*at]*speed*.64);
      d[k+1]=128+Math.round(p.flow[2*at+1]*speed*.64);
      const cm=32768+Math.round(h/10);
      d[k+2]=cm>>8;d[k+3]=cm&255;
      this.wet=true;
    }
    this.texture.needsUpdate=true;
    return changed;
  }
}

const target=(n:number)=>new T.WebGLRenderTarget(n,n,{
  format:T.RGFormat,type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,
  depthBuffer:false,stencilBuffer:false,generateMipmaps:false,
});

class Patch {
  read:T.WebGLRenderTarget;
  write:T.WebGLRenderTarget;
  bed:RippleBed;
  origin?:Origin;
  constructor(readonly grid:Grid){
    this.read=target(grid.side);
    this.write=target(grid.side);
    this.bed=new RippleBed(grid.span);
  }
  dispose(){
    this.read.dispose();
    this.write.dispose();
    this.bed.texture.dispose();
  }
}

export class Ripples {
  readonly uniforms={
    rippleMap:{value:null as T.Texture|null},
    rippleArea:{value:new T.Vector4()},
    rippleRain:{value:new T.Vector2()},
  };
  private clock=new RippleClock();
  private contacts=new RippleContacts();
  private pending=new Map<unknown,number[]>();
  private patch?:Patch;
  private hand=new T.Vector3();
  private scene=new T.Scene();
  private camera=new T.Camera();
  private inputs={
    history:{value:null as T.Texture|null}, bedMap:{value:null as T.Texture|null}, roof:{value:null as T.Texture|null},
    roofCenter:{value:new T.Vector2()},bedArea:{value:new T.Vector3()},grid:{value:new T.Vector4()},
    hits:{value:Array.from({length:limit},()=>new T.Vector4())},count:{value:0},
    shift:{value:new T.Vector2()},shower:{value:new T.Vector2()},
  };
  private failed=false;
  private draws=0;
  private pulses=0;
  private enabled=false;
  private local=new Set<unknown>();
  private readonly width=typeof location!=="undefined"&&new URLSearchParams(location.search).get("ripples")==="16"?16:8;
  constructor(private water:Water){
    const material=new T.ShaderMaterial({uniforms:this.inputs,depthTest:false,depthWrite:false,
      vertexShader:"void main(){gl_Position=vec4(position.xy,0.,1.);}",fragmentShader:rippleStep});
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),material);
    quad.frustumCulled=false;
    this.scene.add(quad);
  }
  get status(){
    return {tick:this.clock.tick,draws:this.draws,pulses:this.pulses,failed:this.failed,active:this.uniforms.rippleArea.value.z>0,
      grid:this.patch?.grid,area:this.uniforms.rippleArea.value.toArray(),rain:this.uniforms.rippleRain.value.y};
  }
  invalidate(){this.patch?.bed.invalidate();}
  covers(x:number,z:number){
    return this.uniforms.rippleRain.value.y>0 && !!this.patch?.bed.at(x,z);
  }
  private level=(x:number,z:number)=>this.water.surfaceLevel(x*1000,z*1000)/1000;
  // Queue only the latest pose per rendered frame, including when
  // several physics steps, carries or actor updates preceded this tick.
  body(id:unknown,x:number,y:number,z:number,width:number,height:number,mass:number){
    if(this.enabled && (this.pending.size<128 || this.local.has(id)))this.pending.set(id,[x,y,z,width,height,mass]);
  }
  private queue=(x:number,z:number,radius:number,strength:number)=>{
    const u=this.inputs;
    if(!this.patch?.bed.at(x,z)||strength<=0)return;
    let i=u.count.value;
    if(i===limit){
      i=0;
      for(let j=1;j<limit;j++)if(u.hits.value[j].w<u.hits.value[i].w)i=j;
      if(u.hits.value[i].w>=strength)return;
    }else u.count.value++;
    u.hits.value[i].set(x,z,radius,strength);
  };
  // Only local, already reported world impacts. Do not change what
  // projectiles collide with or report another event to the room.
  shot(eye:T.Vector3,travel:T.Vector3){
    if(!this.enabled||this.level(eye.x,eye.z)>=eye.y)return;
    const hit=this.water.hit(eye,travel.clone().normalize(),Math.min(12,travel.length()+.01));
    if(hit)this.stir(hit.x,hit.z,.125,.022);
  }
  /** Local impulse in recipe metres, also usable by a trigger. */
  stir(x:number,z:number,radius=.16,strength=.016){
    if(!this.enabled || !Number.isFinite(x+z+radius+strength))return;
    this.queue(x,z,T.MathUtils.clamp(radius,.08,.8),Math.min(.04,strength));
  }
  private clear(){
    this.uniforms.rippleArea.value.set(0,0,0,0);
    this.uniforms.rippleMap.value=null;
    if(this.patch)this.patch.origin=undefined;
  }
  private stop(){
    this.clear();
    this.enabled=false;
    this.pending.clear();
    this.local.clear();
    this.contacts.clear();
    this.inputs.count.value=0;
    this.inputs.roof.value=this.inputs.history.value=this.inputs.bedMap.value=null;
    this.clock=new RippleClock();
  }
  frame(f:Forge,r:T.WebGLRenderer,dt:number,motion:boolean,hands:readonly (XRInputSource|null)[]){
    const {blockout:b,localEye:eye}=f,plan=b.plan;
    const rain=b.atmosphere.rain.uniforms,film=rain.rainPatch.value;
    const rate=motion?Math.max(0,film.w-1):0;
    this.uniforms.rippleRain.value.set(film.z,rate);
    if(!motion||!f.group.visible||!plan?.wet||!this.water.visible||this.failed){
      if(this.enabled)this.stop();
      if(!plan?.wet&&this.patch){
        this.patch.dispose();
        this.patch=undefined;
      }
      return;
    }
    const xr=r.xr.isPresenting;
    if(!this.patch || this.patch.grid.side!==(xr?128:256)){
      if(!r.extensions.has("EXT_color_buffer_float")&&!r.extensions.has("EXT_color_buffer_half_float")){
        this.failed=true;
        return;
      }
      this.stop();
      this.patch?.dispose();
      this.patch=new Patch(rippleGrid(xr,this.width));
    }
    const patch=this.patch,bed=patch.bed;
    const changed=bed.follow(plan,this.water.coast,eye.x,eye.z);
    if(changed || (patch.origin&&rippleOrigin(patch.grid,eye.x,eye.z,patch.origin).reset))this.stop();
    if(!bed.wet){if(this.enabled)this.stop();return;}
    this.enabled=true;
    const stance=f.standing;
    this.local.clear();
    if(stance){
      this.local.add("legs");
      this.local.add("head");
      this.body("legs",stance.x,stance.y,stance.z,.32,Math.max(.4,stance.head-.18),37);
      this.body("head",eye.x,eye.y-.14,eye.z,.19,.26,6);
      if(xr)for(let i=0;i<hands.length;i++){
        const src=hands[i];
        if(!src)continue;
        const grip=src.hand?r.xr.getHand(i).joints["index-finger-tip"]:r.xr.getControllerGrip(i);
        if(!grip?.visible)continue;
        const p=f.group.worldToLocal(grip.getWorldPosition(this.hand));
        this.local.add(src);
        this.body(src,p.x,p.y-.06,p.z,.11,.15,1);
      }
    }
    const time=this.clock.time+elapsed(dt);
    for(const [id,[x,y,z,w,h,m]] of this.pending){
      if(Math.max(Math.abs(x-eye.x),Math.abs(z-eye.z))<patch.grid.span/2)
        this.contacts.sample(id,time,x,y,z,w,h,m,this.level);
    }
    this.pending.clear();
    const u=this.inputs;
    u.roof.value=rain.rainMap.value;
    u.roofCenter.value.set(film.x,film.y);
    const splash=(id:unknown,x:number,z:number,y:number)=>{
      if(this.local.has(id)&&bed.at(x,z))f.fx.hit(new T.Vector3(x,y,z),new T.Vector3(0,1,0),"Water");
    };
    try{
      this.clock.advance(dt,t=>{
        this.contacts.tick(t,this.queue,splash);
        if(t%6===0)for(const fall of this.water.spray.impacts){
          const {x,y,z}=fall.end;
          if(Math.hypot(x-eye.x,z-eye.z)<patch.grid.span/2 && bed.at(x,z)&&Math.abs(this.level(x,z)-y)<.36)
            this.queue(x,z,.2,fall.rate*(.002+.006*fall.force));
        }
        if(u.count.value||rate>0)this.clock.wake();
        if(!this.clock.awake){
          if(patch.origin)this.clear();
          return;
        }
        this.draw(r,patch,eye,rate,t);
      });
    }catch(error){
      this.failed=true;
      this.stop();
      patch.dispose();
      this.patch=undefined;
      console.warn("Water ripples unavailable",error);
    }
  }
  private draw(r:T.WebGLRenderer,p:Patch,eye:T.Vector3,rate:number,t:number){
    const u=this.inputs,g=p.grid,o=rippleOrigin(g,eye.x,eye.z,p.origin);
    u.grid.value.set(o.x,o.z,g.cell,g.side);
    u.shift.value.set(o.dx,o.dz);
    u.bedMap.value=p.bed.texture;
    u.bedArea.value.copy(p.bed.area);
    u.history.value=p.read.texture;
    u.shower.value.set(rate,t%65536);
    const target=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
    const xr=r.xr.enabled,auto=r.autoClear;
    try{
      r.xr.enabled=r.autoClear=false;
      r.setRenderTarget(p.write);
      r.render(this.scene,this.camera);
    }finally{
      try{r.setRenderTarget(target,face,level);}
      finally{r.xr.enabled=xr;r.autoClear=auto;}
    }
    this.draws++;
    this.pulses+=u.count.value;
    u.count.value=0;
    const read=p.read;p.read=p.write;p.write=read;
    p.origin=o;
    this.uniforms.rippleMap.value=p.read.texture;
    this.uniforms.rippleArea.value.set(o.x+g.span/2,o.z+g.span/2,g.span,g.cell);
  }
}
