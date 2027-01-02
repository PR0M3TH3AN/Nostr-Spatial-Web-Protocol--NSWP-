import {quality} from "./quality-trials.js";
import {visibleAtlas} from "./mirror-atlas.js";
import {rippleBuild} from "./ripple-shader.js";
import * as T from "three";

declare const __waterMirror:boolean;
declare const __thingMirrors:boolean;
export const mirrorBuild=typeof __waterMirror!=="undefined"&&__waterMirror;
const choice=mirrorBuild && typeof location!=="undefined" && location.pathname==="/"
  ? new URLSearchParams(location.search).get("mirror"):null;
export const mirrorPlane=mirrorBuild&&choice!=="bank"&&choice!=="today";
export const mirrorPage=choice==="plane"||choice==="bank"?"1":choice;
export const mirrorOn=mirrorBuild&&mirrorPage!=="today";
// What stands around in walls, glass, metal and puddles as well. It is one
// picture more in each of their programs, and some use all sixteen that a
// headset has. Water alone never needs it.
export const mirrorThings=mirrorOn&&typeof __thingMirrors!=="undefined"&&__thingMirrors;

/**
 * A part of the water's own programs that is there only while the water shows trees and shore. With the sky alone they are, to
 * the letter, the programs without any of this. `sky` is what stands in its place then.
 */
export const mirrored=(part:string,sky="")=>mirrorPlane?"\n#ifdef FG_MIRROR\n"+part+"\n#else\n"+sky+"\n#endif\n":sky;

export function surroundInputs(){
  return {
    bankSmall:{value:false},bankSky:{value:new T.Color()},bankInverse:{value:new T.Matrix4()},
    bankLow:{value:new T.Vector3()},bankHigh:{value:new T.Vector3()},bankOpen:{value:false},bankFade:{value:0},
    bankA:{value:null as T.Texture|null},
    bankFromA:{value:new T.Vector4(0,0,0,0)},
    bankWallsA:{value:wallList()},bankWeather:{value:new T.Vector3()},
    bankPlane:{value:null as T.Texture|null},bankPlaneBlend:{value:new T.Vector2()},bankPlaneWide:{value:1},bankPlaneArea:{value:new T.Vector4(0,0,0,0)},
    bankSupports:{value:wallList()},bankPlaneVP:{value:[new T.Matrix4(),new T.Matrix4()]},
    bankPlaneCrop:{value:new T.Vector3(1,0,0)},bankPlaneEyes:{value:[new T.Vector3(),new T.Vector3()]},bankStereo:{value:false},
    bankStrength:{value:new T.Vector2()},bankEye:{value:new T.Vector3()},
  };
}

// Smooth reprojection without a second depth sampler. A cylindrical shore
// fits the trees around the pool. Near the waterline, join it continuously
// to actual wall / pier faces. No lookup coordinate depends on a texel.
export const wallList=()=>Array.from({length:4},()=>new T.Vector4(0,0,0,0));
const travelGLSL=`
float bankTravel(vec4 origin,vec3 p,vec3 ray,vec4 walls[4]){
  vec2 offset=p.xz-origin.xz;
  vec2 projected=ray.xz;
  float along=dot(offset,projected);
  float planar=max(.001,dot(projected,projected));
  float radius=origin.w*1.14;
  float t=clamp((sqrt(max(.001,along*along+planar*(radius*radius-dot(offset,offset))))-along)/planar,.01,30.);
  // A top-down ray sees a canopy or open sky, not an infinitely tall bank.
  t=min(t,10./max(.001,ray.y));
  for(int i=0;i<4;i++){
    vec4 wall=walls[i];
    if(wall.w<=0.)break;
    vec2 normal=sign(wall.xy),side=abs(normal.yx);
    float front=dot(wall.xy,normal);
    vec2 start=p.xz-origin.xz;
    float slope=dot(ray.xz,normal);
    float hit=clamp((front-dot(start,normal))/max(.0001,slope),0.,t);
    // Cover the whole angular interval between the two intersections.
    // Blending earlier folds the lookup back through the post and gives
    // it a second silhouette when viewed from along the bank.
    vec2 farPoint=start+ray.xz*t;
    float a=dot(start+ray.xz*hit,side)-wall.z;
    float b=dot(farPoint,side)*front/max(front,dot(farPoint,normal))-wall.z;
    float gap=max(min(a,b),-max(a,b))-wall.w;
    float fit=(1.-smoothstep(.08,.85,gap))*smoothstep(.01,.16,slope);
    t=mix(t,hit,fit);
  }
  return t;
}
`;
const readBank=travelGLSL+`
vec4 bankRead(samplerCube photo,vec4 origin,vec3 p,vec3 ray,float travel,float lod){
  vec3 corrected=p-origin.xyz+ray*travel;
  // Avoid an undefined direction when looking straight down over the camera.
  if(dot(corrected,corrected)<.000001)return vec4(0.);
  return textureLod(photo,corrected,lod);
}
`;
export const patchProjection=`
#ifndef FG_PATCH_PROJECTION
#define FG_PATCH_PROJECTION
#ifndef FG_WET_BANK
uniform samplerCube rainBank;
#endif
uniform vec4 rainFrom;
uniform vec3 rainBox,rainHalf;
uniform vec2 rainTurn;
vec3 patchRoom(samplerCube pic,vec3 p,vec3 dir,vec3 sky,float lod){
    mat2 axes=mat2(rainTurn.x,-rainTurn.y,rainTurn.y,rainTurn.x);
    vec3 o=p-rainBox;
    o.xz=axes*o.xz;
    if(any(greaterThan(abs(o),rainHalf+.14)))return sky;
    o=clamp(o,-rainHalf+.001,rainHalf-.001);
    dir.xz=axes*dir.xz;
    vec3 d=(rainHalf-sign(dir)*o)/max(abs(dir),vec3(.0001));
    vec3 hit=o+dir*min(d.x,min(d.y,d.z));
    hit.xz=hit.xz*axes;
    return textureLod(pic,hit+rainBox-rainFrom.xyz,lod).rgb;
  }
#endif
`;
const planePars=mirrorPlane?`
uniform sampler2D bankPlane;
uniform vec4 bankPlaneArea;
uniform mat4 bankPlaneVP[2];
uniform vec3 bankPlaneEyes[2];
uniform bool bankStereo;
uniform vec2 bankPlaneBlend;
${visibleAtlas ? "uniform vec3 bankPlaneCrop;" : "uniform float bankPlaneWide;"}
float planeShare(vec3 p,float lift,float channel){
  if(bankPlaneArea.w<=0.||bankPlaneBlend.y>1.5)return 0.;
  float river=bankPlaneBlend.y;
  float level=abs(p.y-lift-bankPlaneArea.y);
  float edge=bankPlaneArea.w-distance(p.xz,bankPlaneArea.xz);
  return bankPlaneBlend.x*(1.-abs(channel-river))*smoothstep(-.3,mix(.15,3.,river),edge)
    *(1.-smoothstep(.025+river*.04,.055+river*.12,level));
}
vec4 planeRead(vec3 p,vec3 ray,float travel,float free,float wind,float current,float rough){
  int eyeIndex=bankStereo && distance(cameraPosition,bankPlaneEyes[1])<distance(cameraPosition,bankPlaneEyes[0])?1:0;
  mat4 vp=bankPlaneVP[eyeIndex];
  vec4 q=vp*vec4(p+ray*travel,1.);
  // Never fold a downward ray into the bank. Treat a missed ray and a
  // sample behind this eye as open sky.
  if(q.w<=.0001 || ray.y<=0.)return vec4(0.);
  vec2 uv=.5+.5*q.xy/q.w;
  vec2 size=vec2(textureSize(bankPlane,0));
  if(bankStereo)size.x*=.5;${visibleAtlas ? `
  // All ray, blur and LOD math stays in the original eye's texel space.
  float bankPlaneWide=bankPlaneCrop.x;
  float storedRows=size.y;
  size.y=max(storedRows,bankPlaneCrop.z);` : ""}
  float above=p.y-bankPlaneArea.y+travel*ray.y;
  float horizon=smoothstep(0.,.044,ray.y)*mix(1.,smoothstep(0.,.06,above),free);
  // Soften the tops, leaving the join at an object's foot alone.
  float height=free*smoothstep(.08,2.7,max(0.,above));
  float scale=clamp(size.y/(450.*bankPlaneWide),.54,2.);
  float blur=free*(.16+rough*.58+wind*.46+current*.27)+height*.72;
  float span=(free*(.42+wind*1.5+current*.95)+height*3.8)*scale;
  // A thin rail must stay one line. Keep the taps no more than a
  // bilinear footprint apart, even between adjacent mip levels.
  float lod=clamp(max(blur+log2(scale),log2(max(1.,span*.65))),0.,3.);
  // The oblique running ripples under a bridge also need a two-texel
  // low pass. Keep the original sharp contact at the base of a pier.
  lod=max(lod,free*smoothstep(0.,.25,current));
  // A narrow vertical fork also needs width across the smear. Leave
  // the lower trunk clear, reaching four texels in the high branches.
  lod=max(lod,free*2.*smoothstep(2.25,3.6,above));
  if(bankPlaneBlend.y>1.5){
    // On the sea wind is the loss of detail from wave height.
    // Long vertical strokes, even on a calm lagoon. At full swell
    // use the coarsest stereo-safe level across the stroke too.
    lod=max(lod,3.*wind);
    span=max(span,(2.4+6.*wind)*scale*free);
    lod=max(lod,min(3.,log2(max(1.,span*.65))));
  }
  span=min(span,2.*max(1.,exp2(lod-1.)));
  ${quality.water?`// Three taps with the same second moment as the five-tap kernel.
  // Only on rough water, above the contact region, with overlapping footprints.
  bool broad=bankStereo && span>.55 && rough>=.4 && free>.95 && above>.72;
  if(broad)lod=min(3.,max(lod,log2(max(1.,span*.78))));`:""}
  vec2 up=vp[1].xy-vp[1].w*(q.xy/q.w);
  vec2 dy=up/max(.001,length(up))*span/size;
  // The picture is wider than the eye's view. The few rays that a steep
  // wave bends past even that read its rim. Only another camera's view,
  // far outside of this picture, has the sky.
  vec2 room=.5-abs(dy)-.5*exp2(ceil(lod))/size;
  vec2 past=abs(uv-.5)-room;
  uv=.5+clamp(uv-.5,-room,room);
  float edge=horizon*(1.-smoothstep(.03,.15,max(past.x,past.y)));
  if(edge<=0.)return vec4(0.);
  if(bankStereo){
    // Keep the whole filter footprint in this eye, even at coarse levels.
    float margin=(exp2(ceil(lod))+1.)/size.x+abs(dy.x);
    uv.x=.5*(float(eyeIndex)+clamp(uv.x,margin,1.-margin));
    dy.x*=.5;
  }
  ${visibleAtlas ? `if(storedRows!=size.y){
    uv.y=(uv.y*size.y-bankPlaneCrop.y)/storedRows;
    dy.y*=size.y/storedRows;
  }
  ` : ""}vec4 center=textureLod(bankPlane,uv,lod);
  // At a pinned contact all three taps are the same. Keep the filter weights.
  if(span==0.)return edge*(.44*center+.28*(center+center));
  vec4 wings=textureLod(bankPlane,uv-dy,lod)+textureLod(bankPlane,uv+dy,lod);
  // Two overlapping inner taps keep the vertical smear continuous
  // across the finest forks. No additional reads near the shoreline.
  ${quality.water?`if(broad){
    float wing=mix(.28,.1675,smoothstep(.55,1.,span));
    return edge*((1.-2.*wing)*center+wing*wings);
  }`:""}
  if(span>.55){
    vec4 inner=textureLod(bankPlane,uv-.5*dy,lod)+textureLod(bankPlane,uv+.5*dy,lod);
    return edge*mix(.44*center+.28*wings,.32*center+.23*inner+.11*wings,smoothstep(.55,1.,span));
  }
  return edge*(.44*center+.28*wings);
}
`:"";
// Project from the mean sheet. Projecting from the moving crest itself
// makes the entire bank slide as the crest passes the reflected foot.
export const seaScenery=mirrorPlane?`
vec4 seaScenery(vec3 p,vec3 eye,vec2 slope,vec2 detail,float lift,float foam,
    float depth,float wave,float rough,bool submerged){
  if(submerged||bankPlaneBlend.y!=2.||bankPlaneArea.w<=0.||foam>=.5)return vec4(0.);
  float offset=abs(lift);
  // The CPU samples wet cells on a grid. The fade follows the eye continuously.
  float radius=length(eye.xz);
  float loss=smoothstep(.10,.53,max(wave,offset));
  float share=bankPlaneBlend.x*(1.-smoothstep(.10,.70,offset))*(1.-.58*loss)
    *(1.-smoothstep(.0,.5,foam))*smoothstep(.015,.18,depth)
    *(1.-smoothstep(.65,1.,radius/bankPlaneArea.w));
  if(share<=0.)return vec4(0.);
  vec3 flatEye=eye+vec3(0.,lift,0.);
  if(flatEye.y<=0.)return vec4(0.);
  vec3 view=normalize(flatEye);
  vec2 along=view.xz/max(length(view.xz),.001);
  // Attenuate cross-slope motion so an upright reflection breaks
  // along its length without whipping the whole trunk sideways.
  vec2 tilt=detail-slope;
  tilt=.19*tilt+.64*along*dot(along,tilt);
  tilt*=inversesqrt(1.+55.*dot(tilt,tilt));
  vec3 ray=reflect(-view,normalize(vec3(tilt.x,1.,tilt.y)));
  float travel=clamp(.85*length(flatEye),2.,14.);
  return share*planeRead(vec3(p.x,bankPlaneArea.y,p.z),ray,travel,1.,loss,0.,rough);
}
`:"";
export const seaMirrorPars=mirrored(planePars+seaScenery);
export const seaMirrorLight=mirrored(`
        mirror*=1.-foam;
        if(mirror>0.&&bankPlaneBlend.y==2.){
          // The leading wave carries 42 percent of the specified height.
          float wave=swells[0].z*(1./.42)*swing;
          vec2 detail=vec2(a.r-.5,b.r-.5)*surface.x*(.24+.38*near);
          vec4 land=seaScenery(p,eye,slope,detail,lift,foam,depth,wave,surface.y,submerged);
          // The land takes the sky's place, by the same angle.
          sky=sky*(1.-land.a)+land.rgb*.86;
          glint*=1.-land.a;
        }
        glint*=submerged?0.:1.-foam;
        color=mix(color,sky,mirror)+skyTint*glint;
        `);
/** The water without it has mixed its sky in where it always did. */
export const seaSkyLight=mirrored("","color=mix(color,sky,mirror)+skyTint*glint;\n        ");

/** How much of a mirror water is, by the cosine between the line of sight and its upright: .02 straight down, all of it along the water. */
export const shineGLSL=`
float waterShine(float facing){
  float rim=1.-clamp(facing,0.,1.),far=rim*rim;
  return .02+.98*far*far*rim;
}
`;
/** The share of real water's mirror for the maker's 0 to 100: 0 is none, 100 all of it, and the usual 36 five sixths. */
export const mirrorStrength=(reflect:number)=>1-(1-T.MathUtils.clamp(reflect/100,0,1))**4;

export const waterMirrorPars=mirrored(travelGLSL+planePars+`
// bankTravel knows about nearby supports but skips a box containing the eye.
float roomTravel(vec2 p,vec2 ray,vec4 walls,float travel){
  vec2 gap=vec2(ray.x>0.?walls.z-p.x:p.x-walls.x,ray.y>0.?walls.w-p.y:p.y-walls.y);
  vec2 hit=max(gap,vec2(0.))/max(abs(ray),vec2(.0001));
  return min(travel,min(hit.x,hit.y));
}
vec3 mirrorAbove(vec3 sky,vec3 light,bool roof){
  if(roof)return light*.5;
  return sky;
}
// The atlas is premultiplied. Only the uncovered share takes the room's light.
vec3 mirrorOver(vec3 above,vec4 land,float calm,bool roof){
  float gain=.86;
  if(roof)gain=1.;
  return above*(1.-land.a*calm)+land.rgb*(gain*calm);
}
${patchProjection}
uniform vec4 bankSupports[4];
uniform vec2 heading;
uniform vec3 bankWeather;
uniform vec4 calmBeat;
// A growing circular slope at each drop. Clock and rate are the film's.
vec2 bankDrops(vec2 x){
  vec2 cell=floor(x);
  vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 jitter=fract((seed.xxy+seed.yzz)*seed.zyx);
  float age=fract(bankWeather.x*(.9+.7*jitter.z)+jitter.x*17.);
  vec2 q=fract(x)-(.26+.48*jitter.xy);
  float radius=length(q);
  float crest=(radius-.22*sqrt(age))*26.;
  float ring=(1.-smoothstep(.25,1.45,abs(crest)))*(1.-age);
  // Zero the slope before entering a neighboring cell. A newly
  // spawned ring must not jump straight to its maximum displacement.
  float rim=max(abs(fract(x).x-.5),abs(fract(x).y-.5));
  return q/max(.04,radius)*crest*ring*smoothstep(0.,.085,age)*(1.-smoothstep(.43,.5,rim));
}
`);
export const waterMirrorLight=mirrored(`
  // A miss includes the strip beyond the plane as well as clear texels inside it.
  // Use the same indoor base as fgRoomFill. The water ambient includes the outdoor sky.
  sky=mirrorAbove(sky,vec3(.097,.088,.078)+lampLit,roof);
  vec2 footprint=abs(dFdx(p.xz))+abs(dFdy(p.xz));
  #ifndef FG_STILL
  // At a bend the interpolated direction can change faster than the
  // water coordinates. Measure each actual phase before branching.
  vec2 acrossFlow=vec2(-flow.y,flow.x);
  vec2 dir=flow.xy+.53*acrossFlow;
  vec2 riverPhase=vec2(dot(p.xz,dir)*8.6,dot(p.xz,flow.xy-acrossFlow)*6.1);
  vec2 phaseWidth=fwidth(riverPhase);
  #endif
  float plane=rainHalf.y>0.?0.:planeShare(p,lift,channelMix);
  bool atBank=plane>0. || rainHalf.y>0.;
  if(mirror>0. && atBank){
    // The bank shows through the same shallow water on both sides of a door.
    float edge=smoothstep(.005,.155,min(coast.y*7.97,depth*1.6));
    absorb*=edge;
    mirror*=edge;
    spec*=edge;
  }
  // Opaque whitewater takes no reflected bank. Keep the shore fade and
  // all derivatives above this branch, including at a river mouth.
  float white=1.;
  if(mirror>0. && atBank && localLight>0.)
    white=max(rush,channelMix*smoothstep(1.,2.3,pattern.x)*smoothstep(.5,1.,pattern.y));
  if(white<.87){
    vec3 flatRay=vec3(-v.x,v.y,-v.z);
    float wind=max(smoothstep(.018,.23,mix(basin.x,stream.x,channelMix)),
      bankWeather.z*(.88-.45*bankWeather.y));
    float current=channelMix*clamp(pattern.x,.25,1.);
    // Grain green includes single-texel noise. Fade that part at
    // Nyquist, retaining the longer waves and both axes of the bend.
    float pixel=length(footprint);
    float grainScale=pixel*128./max(.01,wavelength);
    vec2 grainSlope=vec2(a.r-.5,b.r-.5)-
      (vec2(b.g,a.g)-.5)*(1.-smoothstep(vec2(.32),vec2(1.),grainScale*vec2(1.376,.8)));
    float ripple=fine*(1.-smoothstep(.18,.28,pixel));
    vec2 slope=grainSlope*(surface.x+.13*wind+.055*current);
    if(ripple>0.){
      vec2 d=vec2(.49,.872),crossing=vec2(.83,-.558);
      vec2 waves=d*cos(dot(p.xz,d)*11.2-seconds*8.)+
        .74*crossing*cos(dot(p.xz,crossing)*7.5-seconds*6.4);
      slope+=ripple*(1.-channelMix)*(1.-wind)*min(.016,surface.x*.2)*waves;
      #ifndef FG_STILL
      if(channelMix>0.){
        // Advect oblique crests even under a bridge, where there is
        // almost no change of colour across the reflected underside.
        // The reflected edge amplifies small slopes. Ease out before
        // a crest spans fewer than four pixels, keeping the other wave.
        vec2 resolved=1.-smoothstep(vec2(.42),vec2(1.57),phaseWidth);
        vec2 crest=resolved*cos(riverPhase-riverTime*vec2(5.8,4.3));
        slope+=ripple*current*(.027*dir*crest.x+.018*acrossFlow*crest.y);
      }
      #endif
    }
    if(basin.x>0. && channelMix<1.){
      // Analytic slopes of the two rolls in swellGLSL. A derivative of
      // the displaced mesh would give each large triangle a flat face.
      vec2 q=p.xz/basin.y,acrossWind=vec2(-heading.y,heading.x);
      vec2 roll=heading*(4.335*cos(dot(q,heading)*6.283-calmBeat.x))+
        acrossWind*(2.79*cos(dot(q,acrossWind)*9.-calmBeat.y));
      slope-=roll*(1.-channelMix)*basin.x*(1.-basin.w*.78)/basin.y;
    }
    // The width of the moving drop is ~1.2 cm. Attenuate its slope
    // when the pixel covers it, replacing unresolved drops with blur.
    float rain=clamp(bankWeather.y,0.,1.);
    if(rain>0.){
      // Downweight capillary ripples during rain. Limit each drop's
      // displacement to a fraction of a reflected texel at 450 px.
      slope*=1.-rain*.42*(1.-wind)*(1.-channelMix);
      ${rippleBuild?"":`if(detailWeight>0.)
        slope+=bankDrops(p.xz*3.1)*(.0038*rain*detailWeight*(1.-smoothstep(.008,.026,pixel)));`}
    }${rippleBuild?"slope+=rings.xy;":""}
    // Support faces pin the foot of a post. Do not switch between
    // different cylindrical probes while looking along a river.
    float travel=plane>0.?bankTravel(bankPlaneArea,p,flatRay,bankSupports):4.;
    if(roof)travel=roomTravel(p.xz,flatRay.xz,waterRoom+waterRoof.z*vec4(1.,1.,-1.,-1.),travel);
    float free=smoothstep(.015,.72,travel)*smoothstep(0.,.26,depth);
    // A steep gust should not sweep the entire bank over the pond.
    slope*=free*inversesqrt(1.+dot(slope,slope)*55.);
    vec3 bent=reflect(-v,normalize(vec3(slope.x,1.,slope.y)));
    float angle=length(bent-flatRay);
    vec4 land;
    if(rainHalf.y>0.){
      land=vec4(patchRoom(rainBank,p,bent,sky,.6+surface.y*3.),1.);
    }else{
      land=plane*planeRead(p,bent,travel,free,wind,current,surface.y+min(.24,angle)+rain*.34);
    }
    // The bank takes the sky's place in the water, by the same angle.
    float calm=(1.-smoothstep(.14,.87,white))*localLight,covered=land.a*calm;
    if(covered>0.){
      sky=mirrorOver(sky,land,calm,roof);
      spec*=1.-covered;
    }
  }
`);

// The rain patch is local. Share the nearest material probe or borrow
// the room camera already published there. Never feed water back to rooms.
export function rainInputs(){
  return {
    rainWalls:{value:wallList()},rainBank:{value:null as T.Texture|null},rainFrom:{value:new T.Vector4(0,0,0,0)},
    rainBox:{value:new T.Vector3()},rainHalf:{value:new T.Vector3()},rainTurn:{value:new T.Vector2()},
  };
}
export const rainMirrorPars=mirrorThings?readBank+`
#ifdef FG_WET_SURROUND
uniform samplerCube roomCube,bankA;
#define FG_WET_ROOM roomCube
#define FG_WET_BANK bankA
#else
uniform samplerCube rainBank;
#define FG_WET_ROOM rainBank
#define FG_WET_BANK rainBank
#endif
${patchProjection}
uniform vec4 rainWalls[4];
vec3 bankPuddle(vec3 p,vec3 dir,vec3 sky,float lod){
  if(rainHalf.y>0.)return patchRoom(FG_WET_ROOM,p,dir,sky,lod);
  float nearby=1.-smoothstep(3.,8.,distance(p,rainFrom.xyz));
  if(nearby<=0. || dir.y<=.04)return sky;
  float t=bankTravel(rainFrom,p,dir,rainWalls);
  vec4 hit=bankRead(FG_WET_BANK,rainFrom,p,dir,t,lod+2.75);
  return sky+(.86*hit.rgb-sky*hit.a)*(.52*nearby*smoothstep(.04,.2,dir.y)*(1.-smoothstep(5.,10.,t)));
}
`:"";
export const rainMirrorLight=mirrorThings?`
  if(rainFrom.w>0. && pool>0. && mirror>0.){
    sky=mix(sky,bankPuddle(p,reflected,sky,.4+rough*.92),pool);
  }
`:"";
