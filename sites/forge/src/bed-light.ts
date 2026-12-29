import * as T from "three";
import type {Blockout} from "./blockout.js";
import {weatherTile} from "./weathering.js";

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
    if(!b.water.visible||sky.sunBeforeClouds<=0)return;
    if(!b.state.atmosphere){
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
    if(!sky.cloudShadows&&b.state.atmosphere)sun.w*=clearSky(b,sun);
    if(!sun.w)return;
    // The ground's moving shadow varies on a scale of 83 m or more.
    // Interpolate its incident sunlight over the 30 m patch in recipe space.
    const shade=bedShade.value;
    for(let i=0;i<4;i++){
      this.work.set(eye.x+(i&1?15:-15),eye.y,eye.z+(i&2?15:-15));
      shade.setComponent(i,sky.sunPowerAt(this.work)/sky.sunBeforeClouds);
    }
    if(Math.max(shade.x,shade.y,shade.z,shade.w)<=.87){sun.w=0;return;}
    bedEye.value.copy(eye);
    this.roofs(b,eye);
  }
}

export const bedLightPars=bedLightBuild?`
uniform vec4 bedSun,bedShade;
uniform vec3 bedEye;
uniform mat4 bedCover;
float roofGap(vec2 at,vec4 box){
  vec2 gap=max(box.xy-at,at-box.zw);
  return max(gap.x,gap.y);
}
// Light gathers where the surface above is curved like a lens. Take the
// curvature of four short waves, 20 to 39 cm long, and see how much a small
// square of light shrinks on its way down: soft bands, bright where they meet.
float bedNet(vec2 site,float time,float down,float pixels){
  vec2 q=site+.16*(textureLod(grain,site*.33,2.6).rb-.5);
  const vec4 k=vec4(16.1,20.3,25.1,31.4);
  vec4 turn=k*(vec4(.955,-.049,-.924,.582)*q.x+vec4(.296,.999,.382,.813)*q.y);
  // Too shallow to gather yet; deeper, the short ones blur first.
  vec4 wave=sin(turn+time*vec4(6.28,7.05,7.84,8.77)+vec4(0.,1.7,3.4,5.1))*vec4(.6,.55,.47,.4)*
    smoothstep(0.,.45,down+.12)*exp(-.032*k*max(0.,down-.45))*(1.-smoothstep(.12,.42,pixels*k*.159));
  vec3 bend=vec3(dot(wave,vec4(.912,.002,.854,.339)),dot(wave,vec4(.088,.998,.146,.661)),dot(wave,vec4(.283,-.049,-.353,.473)));
  float area=abs((1.+bend.x)*(1.+bend.y)-bend.z*bend.z);
  return clamp((1./(area+.25)-.7)*.3,0.,1.);
}
// The last one is the share of the bed that the water lets through and the mirror leaves.
float bedBeam(vec3 point,vec3 view,float depth,vec3 clocks,vec2 rings,float foam,float clearWater,float pixels,float through){
  vec3 delta=point-bedEye;
  float range2=dot(delta,delta);
  if(bedSun.w<=0. || range2>=225. || view.y<=.19 || depth<=.07 || depth>=6. ||
     foam>=.42 || clearWater<=.2 || pixels>.16 || through*exp(-.55*depth)<=.015)return 0.;
  vec2 patchUV=delta.xz/30.+.5;
  float direct=mix(mix(bedShade.x,bedShade.y,patchUV.x),mix(bedShade.z,bedShade.w,patchUV.x),patchUV.y);
  if(direct<=.87)return 0.;
  // Project along the eye ray through the transparent sheet. Check
  // the depth at the predicted bed before correcting the intercept.
  vec2 ray=view.xz/view.y;
  vec2 guess=point.xz-ray*depth;
  vec2 there=textureLod(shoreMap,guess/waterSpan+.5,0.).rg;
  float down=there.x*8.-.25+lift;
  float mismatch=abs(depth-down)/max(.26,depth);
  if(mismatch>=.52 || down<=.07 || down>=6. || there.y<=.012)return 0.;
  vec2 hit=point.xz-ray*down;
  vec3 toBed=delta-view*(down/view.y);
  range2=max(range2,dot(toBed,toBed));
  if(max(abs(hit.x),abs(hit.y))>=waterSpan*.5 || range2>=225.)return 0.;
  float openSky=1.;
  if(bedCover[0].x<=bedCover[0].z){
    float gap=1.;
    for(int i=0;i<4;i++)
      gap=min(gap,min(roofGap(point.xz,bedCover[i]),roofGap(hit,bedCover[i])));
    openSky=smoothstep(0.,.22,gap);
  }
  float gain=bedSun.w*openSky*smoothstep(.87,.987,direct)*
    smoothstep(.07,.22,down)*exp(-.55*down)*(1.-smoothstep(4.,6.,down))*
    smoothstep(.2,.78,clearWater)*(1.-smoothstep(.05,.42,foam))*
    smoothstep(.19,.5,view.y)*(1.-smoothstep(.16,.52,mismatch))*
    smoothstep(.012,.075,there.y)*(1.-smoothstep(121.,225.,range2))*through-.015;
  if(gain<=0.)return 0.;
  vec2 site=hit+bedSun.xz*(down*.63)+rings*min(1.2,down);
  // Never mix the two clocks, only the light of both.
  float net=clocks.z<1.?bedNet(site,clocks.x,down,pixels):0.;
  if(clocks.z>0.)net=mix(net,bedNet(site,clocks.y,down,pixels),clocks.z);
  return gain*net*(1.+min(1.,length(rings)*6.));
}
`:"";

export const bedLightApply=(ripples:boolean)=>bedLightBuild?`
        float through=(1.-mirror)*(1.-absorb);
        if(!submerged && bedSun.w>0. && bank<.72 && cascade<.2){
          float clarity=optics.x;
          #ifdef STREAM_RECIPE
          clarity=mix(clarity,clearRun,recipeWeight);
          #endif
          float beam=bedBeam(p,v,depth,vec3(seconds,riverTime,channelMix),${ripples?"rings.xy":"vec2(0.)"},
            foam,clarity,length(abs(chopDx)+abs(chopDy))*.727,through);
          // The water is a transparent layer. Scale the contribution by
          // transmission and the local dye to keep it below the reflection.
          // It brightens what is there, so the bed keeps its color.
          float seen=1.-through*(.65+.3*optics.x);
          c+=beam*(c*2.2+vec3(.11,.14,.12)*light)/max(.25,seen);
        }
`:"";

