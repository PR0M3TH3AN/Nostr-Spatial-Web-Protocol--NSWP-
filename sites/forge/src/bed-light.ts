import { causticLens } from "./water-glass-options.js";
import * as T from "three";
import type {Blockout} from "./blockout.js";
import {weatherTile} from "./weathering.js";
import {rippleBuild} from "./ripple-shader.js";

declare const __bedLight:boolean;
export const bedLightBuild=typeof __bedLight!=="undefined"&&__bedLight;

// With CloudShadows off the dome is fixed to the viewer. Sample the
// same two cloud layers at the solar disc once for the whole sheet.
function cloud(u:number,v:number,channel=0){
  const {width:n,data}=weatherTile().image;
  const x=u*n-.5,z=v*n-.5,i=Math.floor(x),j=Math.floor(z),s=x-i,t=z-j;
  const sample=(a:number,b:number)=>data![4*((a&(n-1))+n*(b&(n-1)))+channel]/255;
  return (1-t)*((1-s)*sample(i,j)+s*sample(i+1,j))+t*((1-s)*sample(i,j+1)+s*sample(i+1,j+1));
}
function clearSky(b:Blockout,sun:T.Vector4){
  const {coverage,skyLight,formation,drift}=b.atmosphere.reflection;
  if(!coverage.value)return 1;
  const scale=skyLight.value.z/(sun.y+.12);
  const x=sun.x*scale*formation.value.y+formation.value.x,z=sun.z*scale;
  const d=drift.value,r=cloud(x-d.x,z-d.y);
  const u=x*2.52-d.x*1.43+.16*r,v=z*2.52-d.y*1.43+.16*r;
  const density=.65*r+.26*cloud(u,v)+.09*cloud(u,v,1);
  const edge=.79-.6*coverage.value;
  return 1-T.MathUtils.smoothstep(density,edge-.06,edge+.025);
}

// Four local footprints. If more overlap the water, grow the one
// needing the least extra shade. Never discard a roof on overflow.
function cover(m:number[],x:number,z:number,right:number,back:number){
  let best=0,cost=Infinity;
  for(let i=0;i<16;i+=4){
    const l=m[i],t=m[i+1],r=m[i+2],b=m[i+3];
    if(l>r){m[i]=x;m[i+1]=z;m[i+2]=right;m[i+3]=back;return;}
    const add=(Math.max(right,r)-Math.min(x,l))*(Math.max(back,b)-Math.min(z,t))-(r-l)*(b-t);
    if(add<cost){cost=add;best=i;}
  }
  m[best]=Math.min(x,m[best]);m[best+1]=Math.min(z,m[best+1]);
  m[best+2]=Math.max(right,m[best+2]);m[best+3]=Math.max(back,m[best+3]);
}
export class BedLight {
  readonly uniforms={
    causticLens,
    bedSun:{value:new T.Vector4(0,1,0,0)},
    bedEye:{value:new T.Vector3()},
    bedCover:{value:new T.Matrix4()},
    bedShade:{value:new T.Vector4(1,1,1,1)},
  };
  private work=new T.Vector3();
  private box=new T.Box3();
  private x=Infinity;
  private z=Infinity;
  private revision=-1;
  private coast=-1;
  private roofs(b:Blockout,eye:T.Vector3){
    const x=Math.round(eye.x/2)*2,z=Math.round(eye.z/2)*2;
    const coast=b.water.coast.texture.version;
    if(x===this.x&&z===this.z&&this.revision===b.structureRevision&&this.coast===coast)return;
    this.x=x;this.z=z;this.revision=b.structureRevision;this.coast=coast;
    const m=this.uniforms.bedCover.value.elements;
    for(let i=0;i<16;i+=4){m[i]=m[i+1]=1;m[i+2]=m[i+3]=-1;}
    const {plans}=b.roomGeometry;
    for(let i=0;i<plans.length;i++){
      const plan=plans[i],block=b.state.blocks[i];
      let bounds=plan.bounds;
      if(block?.sketch){
        bounds=this.box;
        bounds.min.set(block.x,block.y,block.z).multiplyScalar(.001);
        bounds.max.set(block.x+block.w,block.y+block.h,block.z+block.d).multiplyScalar(.001);
        bounds.applyMatrix4(plan.matrix);
      }
      const {min,max}=bounds;
      if(min.x>x+16||min.z>z+16||max.x<x-16||max.z<z-16||bounds.isEmpty())continue;
      const level=b.water.waterLevel((min.x+max.x)*500,(min.z+max.z)*500)/1000;
      if(max.y<level-.05&&!block?.roof)continue;
      cover(m,min.x,min.z,max.x,max.z);
    }
  }
  frame(b:Blockout,eye:T.Vector3){
    const {bedEye,bedSun,bedShade}=this.uniforms;
    const sun=bedSun.value,sky=b.atmosphere;
    sun.w=0;
    bedEye.value.copy(eye);
    if(!b.water.visible||sky.sunBeforeClouds<=0)return;
    if(!b.skyState.atmosphere){
      const a=b.state.azimuth*Math.PI/180,h=b.state.elevation*Math.PI/180;
      sun.set(Math.sin(a)*Math.cos(h),Math.sin(h),Math.cos(a)*Math.cos(h),1);
    }else{
      sun.copy(b.water.sunlight);
      if(sun.w<0){sun.w=0;return;}
    }
    const rain=Math.max(0,sky.rain.uniforms.rainPatch.value.w-1);
    sun.w=Math.min(1,sky.sunBeforeClouds*.65)*T.MathUtils.smoothstep(sun.y,.05,.55)*
      (1-T.MathUtils.smoothstep(rain,0,.2));
    if(!sun.w)return;
    if(!sky.cloudShadows&&b.skyState.atmosphere)sun.w*=clearSky(b,sun);
    if(!sun.w)return;
    // The ground's moving shadow varies on a scale of 83 m or more.
    // Interpolate its incident sunlight over the 30 m patch in recipe space.
    const shade=bedShade.value;
    for(let i=0;i<4;i++){
      this.work.set(eye.x+(i&1?15:-15),eye.y,eye.z+(i&2?15:-15));
      shade.setComponent(i,sky.sunPowerAt(this.work)/sky.sunBeforeClouds);
    }
    if(Math.max(shade.x,shade.y,shade.z,shade.w)<=.87){sun.w=0;return;}
    this.roofs(b,eye);
  }
}

export const bedLightPars=bedLightBuild?`
uniform bool causticLens;
uniform vec4 bedSun,bedShade;
uniform vec3 bedEye;
uniform mat4 bedCover;
float roofGap(vec2 at,vec4 box){
  vec2 gap=max(box.xy-at,at-box.zw);
  return max(gap.x,gap.y);
}
// Light gathers where the surface above is curved like a lens. Take the
// curvature of four waves, 19 to 61 cm long, and see how much a small square
// of light shrinks on its way down. The grain bends the waves out of line and
// lets each come and go by itself, so that no cells are left. In deep water
// the long ones remain: wider and softer. The lens is what one's own rings add.
float bedNet(vec2 site,float time,float down,float pixels,float lens){
  vec4 wide=textureLod(grain,site*.049+time*vec2(.0031,-.0023),1.6);
  vec4 near=textureLod(grain,mat2(.8,-.6,.6,.8)*site*.23+time*vec2(-.004,.005),2.5);
  vec4 fine=textureLod(grain,mat2(.28,.96,-.96,.28)*site*.61+time*vec2(.011,-.009),3.);
  vec2 q=site+1.2*(near.rb-vec2(.4,.45))+.55*(fine.rb-vec2(.4,.45));
  const vec4 k=vec4(10.3,14.1,21.7,32.7);
  vec4 turn=k*(vec4(.952,-.398,.372,-.908)*q.x+vec4(.305,.917,.928,.418)*q.y);
  vec4 wave=sin(turn+time*vec4(3.9,5.1,6.7,8.3)+vec4(0.,1.7,3.4,5.1))*vec4(.85,.85,.5,.35)*
    (.45+1.4*smoothstep(.25,.6,vec4(near.r,fine.b,near.b,fine.r)))*
    smoothstep(0.,1.,down*k*k*.0059)*exp(-.0012*k*k*down)*(1.-smoothstep(.12,.42,pixels*k*.159));
  vec3 bend=vec3(dot(wave,vec4(.907,.158,.138,.825)),dot(wave,vec4(.093,.842,.862,.175)),dot(wave,vec4(.291,-.365,.345,-.38)));
  float area=(1.+bend.x+lens)*(1.+bend.y+lens)-bend.z*bend.z;
  area=.5*(area+sqrt(area*area+.05));
  // Sharp in some places and blurred away in others. Patches with little
  // of it wander over the bed, and only one's own rings show in them.
  float blur=mix(1.1,.28,smoothstep(.3,.55,wide.b*.6+fine.r*.4))+.4*down;
  float much=.22+.78*smoothstep(.17,.47,wide.r*.7+near.r*.3);
  return clamp(max(0.,1./(area+blur)-.62)*.47*much+.5*max(0.,-lens),0.,1.);
}
// The last one is the share of the bed that the water lets through and the mirror leaves.
float bedBeam(vec3 point,vec3 view,vec3 facet,float depth,vec3 clocks,float foam,float clearWater,float pixels,float through,bool roof){
  vec3 delta=point-bedEye;
  float range2=dot(delta,delta);
  if(bedSun.w+waterLamps[0].w<=0. || range2>=225. || view.y<=.19 || depth<=.07 || depth>=6. ||
     foam>=.42 || clearWater<=.2 || pixels>.16 || through*exp(-.55*depth)<=.015)return 0.;
  vec2 patchUV=delta.xz/30.+.5;
  float direct=mix(mix(bedShade.x,bedShade.y,patchUV.x),mix(bedShade.z,bedShade.w,patchUV.x),patchUV.y);
  // Project along the eye ray through the transparent sheet. Check
  // the depth at the predicted bed before correcting the intercept.
  vec2 ray=view.xz/view.y;
  // Bend only the bed's light pattern. Reuse the water normal and the same
  // depth query. No second scene, color copy or sampling across eyes.
  float bend=0.;
  if(causticLens && depth<3.6){
    vec3 path=refract(-view,facet,1./1.333);
    bend=smoothstep(.06,.25,dot(view,facet))*smoothstep(.07,.24,depth)*(1.-smoothstep(1.4,3.6,depth))*
      smoothstep(.15,.45,-path.y)*(1.-smoothstep(.06,.15,pixels));
    ray=mix(ray,path.xz/min(-.15,path.y),bend);
  }
  vec2 guess=point.xz-ray*depth;
  vec2 there=textureLod(shoreMap,guess/waterSpan+.5,0.).rg;
  float down=there.x*8.-.25+lift;
  float mismatch=abs(depth-down)/max(.26,depth);
  if(mismatch>=.52 || down<=.07 || down>=6. || there.y<=.012)return 0.;
  vec2 hit=point.xz-ray*down;
  vec3 toBed=causticLens?delta-vec3(ray.x,1.,ray.y)*down:delta-view*(down/view.y);
  range2=max(range2,dot(toBed,toBed));
  if(max(abs(hit.x),abs(hit.y))>=waterSpan*.5 || range2>=225.)return 0.;
  float openSky=roof?0.:bedSun.w*smoothstep(.87,.987,direct);
  if(openSky>0. && bedCover[0].x<=bedCover[0].z){
    float gap=1.;
    for(int i=0;i<4;i++)
      gap=min(gap,min(roofGap(point.xz,bedCover[i]),roofGap(hit,bedCover[i])));
    openSky*=smoothstep(0.,.22,gap);
  }
  // In the shade, at night and under a roof the nearest lamp does it, softer.
  vec3 from=bedSun.xyz;
  if(openSky<=0. && waterLamps[0].w>0. && lampRoom(point.xz)){
    vec3 to=waterLamps[0].xyz-point;
    float d2=dot(to,to);
    from=to*inversesqrt(d2);
    openSky=from.y<=.1?0.:min(1.,3.*waterLamps[0].w*lampFalls(d2,waterLamps[1].w)*from.y);
  }
  float gain=openSky*
    smoothstep(.07,.22,down)*exp(-.55*down)*(1.-smoothstep(4.,6.,down))*
    smoothstep(.2,.78,clearWater)*(1.-smoothstep(.05,.42,foam))*
    smoothstep(.19,.5,view.y)*(1.-smoothstep(.16,.52,mismatch))*
    smoothstep(.012,.075,there.y)*(1.-smoothstep(121.,225.,range2))*through-.015;
  if(gain<=0.)return 0.;
  vec2 site=hit+from.xz*(down*.63);
  float lens=0.;${rippleBuild?`
  // A ring gathers the light under its crest, and leaves its hollow dark.
  vec3 bent=rippleBend(site);
  site+=bent.xy*min(1.2,down);
  lens=clamp(bent.z*.9*min(1.2,down),-.8,1.2);`:""}
  // Never mix the two clocks, only the light of both.
  float net=clocks.z<1.?bedNet(site,clocks.x,down,pixels,lens):0.;
  if(clocks.z>0.)net=mix(net,bedNet(site,clocks.y,down,pixels,lens),clocks.z);
  // Concentrate the highlights, leaving dim cells, foam and shore alone.
  if(bend>0.)net*=1.+bend*.76*smoothstep(.12,.86,net);
  return gain*net;
}
`:"";

export const bedLightApply=bedLightBuild?`
        float through=(1.-mirror)*(1.-absorb);
        if(localLight>0. && !submerged && bedSun.w+waterLamps[0].w>0. && bank<.72 && cascade<.2){
          float beam=bedBeam(p,v,facet,depth,vec3(seconds,riverTime,channelMix),foam,optics.x,length(abs(chopDx)+abs(chopDy))*.727,through,roof);
          // The water is a transparent layer. Scale the contribution by
          // transmission and the local dye to keep it below the reflection.
          // It brightens what is there, so the bed keeps its color.
          float seen=1.-through*(.65+.3*optics.x);
          c+=beam*localLight*(c*2.2+vec3(.11,.14,.12)*light)/max(.25,seen);
        }
`:"";
