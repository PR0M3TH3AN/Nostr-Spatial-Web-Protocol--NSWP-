import {roomWindowPars,type RoomWindow} from "./room-window.js";
import { roomAperturePars,type RoomAperture } from "./room-aperture.js";
import { roomGlassPars,roomPaneLimit,type RoomGlass } from "./room-glass.js";
import { sameGlass,stainedGlass } from "./stained.js";
import * as T from "three";
import { carries,without } from "./light-programs.js";
import {radians,toPlan} from "./voxel/frame.js";
import {RoomMask,roomMaskPars,roomShareVertex,maskDark,maskLive} from "./room-mask.js";
import {RoomNear} from "./room-near.js";
import {original} from "./catalog.js";
import {PlaceLight,pictured,placeChunk,placeFirst,placePars,placeVertex} from "./place-light.js";
import { H, W, SITES } from "./probe-grid.js";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { roomContains,roomWide,roomNear,roomFine,roomLayout,roomFit,type RoomBounds,roomPitch, roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, roomSun, type RoomBounce, type RoomJob, type RoomLamp, type RoomXYZ, type RoomSky } from "./room-depth.js";

declare const __lightVersion:string;
declare const __questTour:boolean;
// Steady while one walks, and one lamp hands over to the next without a jump: every room without a finished light, in every world.
const roomTour=typeof __questTour!=="undefined" && __questTour;
/** How a program lights rooms. What a room has decides, when its shader is made: no page's address does. */
export type RoomWay="live"|"finished"|"oldShadows";
export const roomWay=(shader:Parameters<typeof carries>[0]):RoomWay=>carries(shader,"finished")?"finished":carries(shader,"oldShadows")?"oldShadows":"live";
const fieldBytes=28*SITES,fieldDepth=(roomTour?14:7)*W;

// The display sky can vary its direct gain with the viewer's cloud
// cover. Use incident power for the cached diffuse solution.
function roomIncident(b:Blockout) {
  return roomTour && "sunBeforeClouds" in b.atmosphere && typeof b.atmosphere.sunBeforeClouds==="number"
    ? b.atmosphere.sunBeforeClouds : b.roomSun.intensity;
}

// The original surface, before the roof and contact offsets. Use the view
// delta to identify the corresponding bulb even with a fire in the light
// list, the rig translated, or the whole model turned on the table.
const livePars = (roomTour?"\n#define FG_TOUR_LIGHT\n":"") + roomGlassPars;
const lampPars = `
uniform highp sampler2D fgRoomDepth;
uniform mat4 fgRoomInverse;
uniform vec3 fgRoomHeld[${roomSlots}];
#ifdef FG_TOUR_LIGHT
uniform vec4 fgRoomGain;
#endif
uniform vec4 fgRoomBulbs[${roomSlots}];
uniform vec3 fgRoomU,fgRoomV,fgRoomAxis,fgRoomCentre;
uniform bool fgRoomOn,fgRoomDay;
${without("noMirrors","const bool fgRoomCapture=false;","uniform bool fgRoomCapture;")}uniform float fgRoomFade;
// Red/green give distance along the sampled ray. Solar blue/alpha give the
// horizontal components of the inward normal, with two codes for ±Y.
vec3 fgRoomNormal(vec2 ba) {
  vec2 n=round(ba*255.)-127.;
  return dot(n,n)<2. ? vec3(0.,n.y,0.) : vec3(n.x,0.,n.y)/127.;
}
float fgRoomDepthM(vec2 rg) {
  return dot(rg,vec2(256.,1.))*(255./512.);
}
uniform vec4 fgRoomFit;
uniform vec4 fgRoomCeiling,fgRoomSize;
vec3 fgRoomLocal(vec3 p){
  vec3 d=p-fgRoomCeiling.xyz;
  d.xz=mat2(fgRoomCeiling.w,-fgRoomSize.w,fgRoomSize.w,fgRoomCeiling.w)*d.xz;
  return d;
}
bool fgRoomUnder(vec3 p){
  return all(lessThan(abs(fgRoomLocal(p)),fgRoomSize.xyz));
}
${roomAperturePars}
${roomWindowPars}
uniform vec3 fgRoomDetail;
uniform vec2 fgRoomFaces[${roomSlots}];
ivec2 fgRoomAddress(int index){
  return ivec2(index%${roomSide},index/${roomSide});
}
float fgRoomProject(vec3 t,vec2 span,int size,int start){
  vec2 uv=(t.xy/span+.5)*float(size)-.5;
  ivec2 k=ivec2(uv+.5);
  if(any(lessThan(k,ivec2(1))) || any(greaterThanEqual(k,ivec2(size-1))) || abs(t.z)>60.)return 0.;
  #ifdef FG_TOUR_LIGHT
  ivec2 base=ivec2(floor(uv));
  vec2 f=uv-vec2(base);
  float seen=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    ivec2 cell=base+ivec2(i,j);
    float weight=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y);
  #else
  // Quadratic B-spline, continuous across texel boundaries.
  vec2 a=uv-vec2(k);
  vec2 lo=.5*(.5-a)*(.5-a), hi=.5*(.5+a)*(.5+a);
  vec3 wx=vec3(lo.x,1.-lo.x-hi.x,hi.x), wy=vec3(lo.y,1.-lo.y-hi.y,hi.y);
  float seen=0.;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
    ivec2 cell=k+ivec2(i-1,j-1);
    float weight=wx[i]*wy[j];
  #endif
    vec4 tex=texelFetch(fgRoomDepth,fgRoomAddress(start+cell.y*size+cell.x),0);
    vec2 offset=(uv-vec2(cell))*(span/float(size));
    vec3 diff=fgRoomU*offset.x+fgRoomV*offset.y+fgRoomAxis*(t.z-64.+fgRoomDepthM(tex.rg));
    seen+=weight*(tex.b==1. ? 1. : step(dot(diff,fgRoomNormal(tex.ba)),.005));
  }
  return seen;
}
float fgRoomSun(vec3 p) {
  vec3 t=vec3(dot(fgRoomU,p),dot(fgRoomV,p),dot(fgRoomAxis,p));
  vec3 wide=t-fgRoomCentre;
  float blend=0.,light=0.;
  if(fgRoomDetail.x>0.){
    vec3 local=vec3(t.xy-fgRoomFit.xy,wide.z);
    vec2 margin=.5*fgRoomFit.zw-abs(local.xy);
    blend=fgRoomDetail.x*smoothstep(.06,.18,min(margin.x,margin.y));
    float passage=1.;
    if(fgRoomSlab>0. || fgWall.z>0.){
      vec3 q=fgRoomLocal(p);
      // The full map still includes the exterior and the reveal itself.
      if(any(greaterThanEqual(abs(q+vec3(0.,.001,0.)),fgRoomSize.xyz)) ||
         dot(q.xz,fgWall.xy)>fgWall.z+.0005)blend=0.;
      else {
        if(fgRoomSlab>0.)passage*=fgRoomAperture(p);
        if(fgWall.z>0.)passage*=fgRoomWindow(q);
      }
    }
    if(blend>0. && passage>0.)light=passage*fgRoomProject(local,fgRoomFit.zw,${roomNear},${roomWide**2});
  }
  if(blend>=1.)return light;
  float farLight=fgRoomProject(wide,vec2(${roomSpan}.),int(fgRoomDetail.z),0);
  farLight*=1.-smoothstep(.43,.5,max(abs(wide.x),abs(wide.y))/${roomSpan}.);
  return mix(farLight,light,blend);
}
// Of what stands in the way, how far along the ray from the lamp the nearest is: 0 at the lamp, 1 at what is lit.
float fgRoomCaster=1.;
float fgRoomCompare(vec4 tex,int size,ivec2 cell,int face,vec3 d,float depth,vec3 n) {
  if(tex.b==1.)return 1.;
  #ifdef FG_TOUR_LIGHT
  if(size!=${roomFace} && tex.r>.25){
    float packedDepth=fgRoomDepthM(tex.rg);
    int axis=int(floor((packedDepth+.0005)/32.));
    float plane=packedDepth-32.*float(axis);
    float along=axis==1?abs(d.x):axis==2?abs(d.y):abs(d.z);
    if(along-plane>.005)fgRoomCaster=min(fgRoomCaster,plane/max(along,.001));
    return 1.-smoothstep(.005,.045,along-plane);
  }
  #endif
  float inset=size==${roomFace}?.5:0.;
  vec3 ray=vec3((face%2)==0?1.:-1.,(vec2(cell)+inset)*2./(float(size)-1.+2.*inset)-1.);
  ray=face<2?ray:face<4?ray.zxy:ray.yzx;
  float packedZ=fgRoomDepthM(tex.rg);
  float shade=size==${roomFace}?0.:floor((packedZ+.0005)/32.);
  float z=packedZ-32.*shade;
  float lit=1.-.17*shade*(1.-smoothstep(.06,.25,abs(z-depth)));
  // At a projecting corner a neighbouring sample may be on the far
  // side of the receiving plane. Only blockers between it and the bulb
  // can intercept the light.
  vec3 diff=d-ray*z;

  // For square construction keep all three visible face distances
  // in the same tap, including the underside of the lintel.
  int bits=int(round(tex.b*255.))*256+int(round(tex.a*255.));
  float gap;
  if(bits<32768){
    ivec3 code=ivec3(bits>>10,(bits>>5)&31,bits&31);
    vec3 g=diff*sign(ray)+mix(vec3(code)*.01,vec3(128.),equal(code,ivec3(31)));
    gap=min(g.x,min(g.y,g.z));
  }else{
    if(dot(diff,n)>=-.0015)return 1.;
    vec2 ba=round(tex.ba*255.)-vec2(191.,127.);
    vec3 axis=dot(ba,ba)<2.?vec3(0.,ba.y,0.):vec3(ba.x/63.,0.,ba.y/127.);
    gap=dot(diff,axis);
  }
  if(gap<=.005)return lit;
  #ifdef FG_TOUR_LIGHT
  fgRoomCaster=min(fgRoomCaster,z/max(depth,.001));
  return 1.-smoothstep(.005,.045,gap);
  #else
  // Expand coverage close to contact, with a smaller allowance at grazing
  // angles. Apply the weight before filtering so it vanishes at a tap edge.
  float weight=bits>=32768 && size!=${roomFace}?2.:1.;
  float blocked=-6.*clamp((.48-depth+z)/.28,0.,1.)-weight*(1.-smoothstep(.125,.32,gap));
  if(size==${roomFace})return blocked;
  float width=min(.066,.024+.10*max(0.,depth-z));
  return lit*(1.-smoothstep(.005,width,gap))+blocked*smoothstep(.024,.075,gap);
  #endif
}
float fgRoomTap(ivec2 info,ivec2 cell,int face,vec3 d,float depth,vec3 n){
  int index=info.x+(face*info.y+cell.y)*info.y+cell.x;
  vec4 tex=texelFetch(fgRoomDepth,fgRoomAddress(index),0);
  return fgRoomCompare(tex,info.y,cell,face,d,depth,n);
}
#ifdef FG_TOUR_LIGHT
float fgRoomSeen(ivec2 info,vec2 uv,int face,vec3 d,float depth,vec3 n){
  ivec2 base=min(ivec2(uv),ivec2(info.y-2));
  int index=info.x+(face*info.y+base.y)*info.y+base.x;
  vec4 first=texelFetch(fgRoomDepth,fgRoomAddress(index),0);
  float a0=fgRoomCompare(first,info.y,base,face,d,depth,n);
  if(info.y!=${roomFace} && first.r>.25)return a0;
  vec2 f=uv-vec2(base);
  float a1=fgRoomTap(info,base+ivec2(1,0),face,d,depth,n);
  float b0=fgRoomTap(info,base+ivec2(0,1),face,d,depth,n);
  float b1=fgRoomTap(info,base+ivec2(1),face,d,depth,n);
  return mix(mix(a0,a1,f.x),mix(b0,b1,f.x),f.y);
}
#endif
#ifndef FG_TOUR_LIGHT
// Change resolution with at most four comparisons. Split each coarse
// square on its diagonal, insert the centre, then each side midpoint.
// Each subdivision replaces the linear estimate at just one node.
vec4 fgRoomWeights(vec2 uv,float level,out ivec2 a,out ivec2 b,out ivec2 c,out ivec2 e){
  bool fine=level>=.8;
  int stride=fine?1:2;
  ivec2 base=min(ivec2(uv/float(stride)),ivec2(${roomFine-1}/stride-1));
  vec2 f=uv/float(stride)-vec2(base);
  ivec2 o=base*stride;
  if(level<=.2||fine){
    a=o;b=o+ivec2(stride,0);c=o+ivec2(0,stride);e=o+ivec2(stride);
    float corner=fine&&((base.x+base.y)%2==1)?max(0.,f.x+f.y-1.):min(f.x,f.y);
    float last=mix(f.x*f.y,corner,fine?5.*(1.-level):5.*level);
    return vec4(1.-f.x-f.y+last,f.x-last,f.y-last,last);
  }
  bool horiz=abs(f.y-.5)>=abs(f.x-.5);
  vec2 q=horiz?f:f.yx;
  bool high=q.y>.5;
  ivec2 dir=horiz?ivec2(1,0):ivec2(0,1);
  a=o+(high?2*dir.yx:ivec2(0));b=a+2*dir;
  c=o+ivec2(1);
  float m=min(q.y,1.-q.y);
  vec2 edge=vec2(1.-q.x,q.x)-m;
  if(level<.5){
    e=o+ivec2(high?0:2);
    float t=(level-.2)/.3;
    return vec4(edge+(high?vec2(0.,1.):vec2(1.,0.))*m*(1.-t),2.*m*t,m*(1.-t));
  }
  e=a+dir;
  float l=min(edge.x,edge.y)*(level-.5)/.3;
  return vec4(edge-l,2.*m,2.*l);
}
uniform vec4 fgRoomBox[${roomSlots}],fgRoomHalf[${roomSlots}];
// Separating axes of the finite light segment and the oriented box.
// The projected edge has a signed distance even between cube texels.
float fgRoomSolid(int slot,vec3 bulb,vec3 d){
  vec4 box=fgRoomBox[slot],extent=fgRoomHalf[slot];
  vec3 h=extent.xyz;
  if(h.x==0.)return 1.;
  mat2 turn=mat2(box.w,extent.w,-extent.w,box.w);
  vec3 o=bulb-box.xyz;
  o.xz=turn*o.xz;
  d.xz=turn*d.xz;
  vec3 a=abs(d);
  vec3 endGap=abs(o+.5*d)-.5*a-h;
  float end=max(endGap.x,max(endGap.y,endGap.z));
  if(end>=-.001)return 1.;
  vec3 gap=abs(cross(o,d))-h.yzx*a.zxy-h.zxy*a.yzx;
  vec3 scale=a.yzx*a.yzx+a.zxy*a.zxy;
  gap=mix(vec3(-1.),gap*inversesqrt(max(scale,vec3(1e-8))),greaterThan(scale,vec3(1e-8)));
  float dist=max(gap.x,max(gap.y,gap.z));
  float r=min(.075,.012+.1*length(max(abs(o+d)-h,vec3(0.))));
  return max(smoothstep(-r,r,dist),smoothstep(-.018,-.001,end));
}
#endif
float fgRoomLamp(vec3 p,vec3 receiver,vec3 position,vec3 n) {
  vec3 deltaView=receiver-position;
  vec3 delta=mat3(fgRoomInverse)*(vec4(deltaView,0.)*viewMatrix).xyz;
  vec3 bulb=p-delta;
  for(int slot=0;slot<${roomSlots};slot++){
    vec4 source=fgRoomBulbs[slot];
    vec3 error=source.xyz-bulb;
    // Two centimetres: no two lamps are as near, and a point a few millimetres off its surface must not count as lit by a lamp nobody knows.
    if(source.w==0. || dot(error,error)>.0004)continue;
    #ifdef FG_ROOM_MASK
    // Ahead of the live map's own state: a lamp that takes over a slot needs no new map here, so it is never dark.
    int baked=fgMaskCode[slot];
    if(baked==${maskDark})return 0.;
    if(baked>=0){
      float seen=fgMaskChannel(baked);
      return seen>0. ? seen*fgMaskMoving(source.xyz,p) : 0.;
    }
    #endif
    if(source.w<0.)return 0.;
    vec3 d=p-source.xyz;
    if(source.w>1.5){
      // The lamp moves. Its light goes along at once; only what stands in its way is asked of the last picture, from where it hung then.
      d=mat3(fgRoomInverse)*(vec4(receiver-(viewMatrix*vec4(fgRoomHeld[slot],1.)).xyz,0.)*viewMatrix).xyz;
    }
    vec3 a=abs(d);
    int face;
    vec3 ray;
    if(a.x>=max(a.y,a.z)){face=0;ray=d.xyz;}
    else if(a.y>=a.z){face=2;ray=d.yzx;}
    else {face=4;ray=d.zxy;}
    if(ray.x<0.)face++;
    float depth=max(abs(ray.x),.00001);
    ivec2 info=ivec2(fgRoomFaces[slot]);
    float inset=info.y==${roomFace}?.5:0.;
    vec2 uv=clamp((ray.yz/depth+1.)*.5*(float(info.y)-1.+2.*inset)-inset,0.,float(info.y-1));
    #ifdef FG_TOUR_LIGHT
    fgRoomCaster=1.;
    float seen=fgRoomSeen(info,uv,face,d,depth,n);
    // A lamp is as wide as a hand. The further off what casts it, the wider a shadow's edge, inward from where it begins: at the very
    // edge half of a ring around the spot is lit, and a ring's width inside none of it.
    if(seen<.995 && fgRoomCaster<.97){
      float ring=min(4.5,.055*(1.-fgRoomCaster)/max(fgRoomCaster,.12)/depth*.5*float(info.y-1));
      if(ring>.35){
        float lit=0.,most=float(info.y-1);
        for(int k=0;k<8;k++){
          float turn=.3927+.7854*float(k),wide=(k&1)==0?ring:.55*ring;
          lit+=fgRoomSeen(info,clamp(uv+wide*vec2(cos(turn),sin(turn)),0.,most),face,d,depth,n);
        }
        seen=max(seen,min(1.,.25*lit));
      }
    }
    return fgRoomGain[slot]*seen;
    #else
    ivec2 i0,i1,i2,i3;
    vec4 weights;
    if(info.y==${roomFine} && fgRoomDetail.y<1.){
      weights=fgRoomWeights(uv,fgRoomDetail.y,i0,i1,i2,i3);
    }else{
      i0=min(ivec2(uv),ivec2(info.y-2));
      i1=i0+ivec2(1,0);i2=i0+ivec2(0,1);i3=i0+ivec2(1);
      vec2 f=uv-vec2(i0);
      weights=vec4(1.-f.x,f.x,1.-f.x,f.x)*vec4(1.-f.y,1.-f.y,f.y,f.y);
    }
    float light=dot(weights,vec4(fgRoomTap(info,i0,face,d,depth,n),fgRoomTap(info,i1,face,d,depth,n),
                                fgRoomTap(info,i2,face,d,depth,n),fgRoomTap(info,i3,face,d,depth,n)));
    return max(0.,light)*fgRoomSolid(slot,p-d,d);
    #endif
  }
  return 1.;
}
`;

// The baked light of all lamps, less what the chosen one gave, and with what gets through from it now. That one is worked
// out along the wall's own relief too, so grooves near by keep their shade.
/** Light in the guard room's new look is bent from here on, so that a wall beside a lamp keeps its colour. */
export const lampSoft=.62;
const litWalls=`
#if defined(LAMBERT) && NUM_POINT_LIGHTS > 0
if(fgLit){
  vec3 lit=fgLitDirect;
  if(fgNearLane>=0){
    vec3 toLamp=fgNear.xyz-fgRoomP;
    float away=length(toLamp),facing=dot(toLamp,fgRoomN)/max(away,.001);
    int code=fgMaskCode[fgNearLane];
    if(code>=0 && facing>0. && away<fgLitLamp.w && (fgNearW>0. || (fgNearBody>0. && fgMaskBodies[0]>0) || (fgBlink.x!=1. && int(fgBlink.y)==fgNearLane))){
      float then=fgMaskChannel(code);
      if(then>.004){
        float moving=1.;
        if(fgNearBody>0. && fgMaskBodies[0]>0)moving=mix(1.,fgMaskMoving(fgNear.xyz,fgRoomP),fgNearBody);
        float now=then*moving;
        if(fgNearW>0. && min(then,moving)<.996)now=mix(now,fgNearSeen(fgRoomP,fgRoomN),fgNearW);
        vec3 full=fgLitLamp.rgb*getDistanceAttenuation(away,fgLitLamp.w,2.);
        vec3 view=(viewMatrix*vec4(transpose(mat3(fgRoomInverse))*toLamp,0.)).xyz;
        float relief=mix(facing,max(0.,dot(geometryNormal,view)/away),fgNearW);
        if(int(fgBlink.y)==fgNearLane)now*=fgBlink.x;
        lit+=full*(relief*now-facing*then);
      }
    }
  }
  if(fgBlink.x!=1. && int(fgBlink.y)!=fgNearLane){
    int slot=int(fgBlink.y),code=fgMaskCode[slot];
    vec3 toLamp=fgRoomBulbs[slot].xyz-fgRoomP;
    float away=length(toLamp),facing=dot(toLamp,fgRoomN)/max(away,.001);
    if(code>=0 && facing>0. && away<fgBlinkLamp.w)
      lit+=fgBlinkLamp.rgb*getDistanceAttenuation(away,fgBlinkLamp.w,2.)*facing*fgMaskChannel(code)*(fgBlink.x-1.);
  }
  reflectedLight.directDiffuse+=max(lit,vec3(0.))*BRDF_Lambert(material.diffuseColor);
}
#endif
`;
/** For the vertex shader of whatever the lamps' shares were baked for. */
export const roomShares=(way:RoomWay)=>way==="finished"?placeVertex:way==="oldShadows"?roomShareVertex:"";
export const roomLightFirst=(way:RoomWay,fragment:string,at:string)=>way==="finished"?placeFirst(fragment,at):fragment;
export const roomLightPars=(way:RoomWay)=>way==="finished"?placePars:livePars+(way==="oldShadows"?"\n#define FG_ROOM_MASK\n"+roomMaskPars:"")+lampPars;
export function roomLightChunk(lights:string,way:RoomWay) {
  if(way==="finished")return placeChunk(lights);
  const roomMask=way==="oldShadows";
  const point="getPointLightInfo( pointLight, geometryPosition, directLight );";
  if (!lights.includes(point)) throw Error("The lamp shader has changed.");
  if(roomTour)lights=lights.replace("if (any(notEqual(pointLight.color,vec3(0.))) &&",
    "if ("+(roomMask?"!fgLit && ":"")+"dot(deltaLight,geometryNormal)>0. && any(notEqual(pointLight.color,vec3(0.))) &&");
  if(roomMask){
    // A trial's: the walls' program without any lamp or bounced light worked out for a pixel, as if all of it were baked.
    const loop="#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )";
    if(!lights.includes(loop))throw Error("The lamp shader has changed.");
    lights="if(fgRoomOn)fgMaskRead(fgRoomP,fgRoomN);\n"+lights.replace(loop,loop+" && !defined( FG_LIT_ONLY )")+litWalls;
  }
  return lights.replace(point,`{
    float visibility=1.;
    ${roomMask?`if(fgRoomOn){
      int lane=fgMaskLane[UNROLLED_LOOP_INDEX],baked=lane<0?${maskLive}:fgMaskCode[lane];
      if(baked==${maskDark})visibility=0.;
      else if(baked>=0){
        visibility=fgMaskChannel(baked);
        if(visibility<=.004)visibility=0.;
        else{
          float moving=1.;
          if(fgNearBody>0. && fgMaskBodies[fgMaskRoom]>0)moving=mix(1.,fgMaskMoving(fgRoomBulbs[lane].xyz,fgRoomP),fgNearBody);
          // Nothing fixed and nothing moving is near the line to this lamp: a sharp shadow says the same.
          if(lane==fgNearLane && fgNearW>0. && min(visibility,moving)<.996)visibility=mix(visibility*moving,fgNearSeen(fgRoomP,fgRoomN),fgNearW);
          else visibility*=moving;
        }
      }else visibility=fgRoomLamp(fgRoomP,geometryPosition,pointLight.position,fgRoomN);
    }`:"if(fgRoomOn)visibility=fgRoomLamp(fgRoomP,geometryPosition,pointLight.position,fgRoomN);"}
    ${point}
    directLight.color*=mix(1.,visibility,fgRoomFade);
    if(fgRoomOn && fgPaneCount>0 && visibility>0. && directLight.visible){
      vec3 ray=mat3(fgRoomInverse)*(vec4(pointLight.position-geometryPosition,0.)*viewMatrix).xyz;
      directLight.color*=mix(vec3(1.),fgTransmitted(fgRoomP,ray,1.),fgRoomFade);
    }
  }`);
}

type RoomReply = { room:number; aperture?:RoomAperture; window?:RoomWindow; captureAt?:RoomXYZ; compact?:Float32Array; pixels:Uint8Array; bounce?:Uint8Array };

// Compare physics props to the last submitted box, so slow travel
// accumulates. Bound corner displacement by one depth unit (1/512 m).
function retainPose(next:number[],old:number[],i:number){
  if(i+roomStride>old.length)return;
  const delta=(k:number)=>next[i+k]-old[i+k];
  const shift=Math.hypot(delta(0),delta(1),delta(2));
  if(shift>1/512)return;
  const resize=Math.hypot(delta(3),delta(4),delta(5));
  const turn=Math.hypot(delta(6),delta(7))*Math.hypot(old[i+3],old[i+5]);
  if(shift+resize+turn<=1/512)for(let j=i;j<i+roomStride;j++)next[j]=old[j];
}

/** Never quite off: a lamp without any power would count as switched, and the room would be worked out anew. */
export function flickerAt(pattern:string,ms:number){
  return Math.max(.02,(pattern.charCodeAt(Math.floor(ms/100)%pattern.length)-97)/12);
}

function roomSameLamp(a: RoomLamp | undefined, b: RoomLamp) {
  return a && a[0]===b[0] && a[1]===b[1] && a[2]===b[2] && a[3]===b[3];
}

/** How long until the light is asked for again once it failed, ms. */
const roomAgain=[2000,8000,30000];
/** How long an answer may take, ms of drawn time, and twice as long after each time that none came. */
const roomPatience=8000;
/** So many pictures in a row may put a step off because their time was up. A device that is always late would never have its light. */
const roomPutOff=30;

export class RoomLight {
  // The detail layout shares one atlas with the fixed-resolution layout.
  detail=true;
  private nextTourJob=0;
  private tourWaiting=false;
  private ramp=new Float32Array(roomSlots).fill(1);
  private rampTime=0;
  private fading=false;
  // On from the start, in every world. A visitor can have it off.
  private active=true;
  private indirect=true;
  /** A trial's page that holds the shadows baked there against the live ones says so before it is built. */
  compare=false;
  /** Whether the probes say what comes back from the walls, here as outside. Then no room works out a field of its own as well. */
  spread=()=>false;
  private experiment?:boolean;
  private reflectTest=false;
  get testing(){ return this.experiment!==undefined; }
  private coming=false;
  /** A place that switches the light on as soon as it is in place says so before it is built: its walls are then made once. */
  expect(){this.coming=true;this.switched();}
  /** Whether the walls are to carry the light. A comparison keeps it through its dark side too, or it would measure the change. */
  get needed(){return this.testing || this.coming || !!this.running;}
  // A temporary A/B override. Omit the argument to poll the current
  // side, or pass null to restore the visit controls.
  preview(b:Blockout,on?:boolean|null,reflection=false){
    if(on!==undefined && (this.experiment!==(on??undefined) || this.reflectTest!==reflection)){
      this.experiment=on??undefined;
      this.coming=false;
      this.reflectTest=reflection;
      this.switched();
      if(!this.reflections)b.coatings.reflection?.endRoom();
      if(!this.running)this.settle();
      else {this.failed=false;this.tries=0;if(!this.worker)this.warm(b);}
      if(!this.enabled)this.uniforms.fgRoomOn.value=false;
      if(!this.bounce)this.uniforms.fgRoomIndirect.value=false;
    }
    if(!this.running || !this.serves(b))return true;
    if(this.revision!==b.structureRevision || (this.bounce && this.skyRevision!==b.atmosphere.roomRevision))return false;
    const probe=b.coatings.reflection;
    return this.ready && this.uniforms.fgRoomFade.value===1 && (!this.reflections || !this.live?.interior ||
      (probe?.auto?.published===this.reflectionJob && probe?.uniforms.roomMix.value===1));
  }
  private reflect=false;
  get reflections(){return this.testing?!!this.experiment && this.reflectTest:this.reflect;}
  /** Whether the walls are to be able to show them. A comparison keeps that through both its sides. */
  get mirrors(){return this.reflect || this.testing;}
  set reflections(on:boolean){
    this.reflect=on;
    this.switched();
    if(!this.running)this.settle();
  }
  // Shadow-only poses share the last completed diffuse solution. A
  // floating object can move continuously while a cube is being drawn.
  get reflectionJob(){
    return this.ready || (this.wanted?.holdField && this.live?.holdField) ? this.solved : undefined;
  }
  /** Whether there is anything here for it: a wall, or a lamp out in the open, which a bench or a rock stands in the light of too. */
  serves(b:Blockout){ return !b.state.atmosphere?.space && (b.coatings.shade.contacts.sources.length>0 || b.lampTotal>0); }
  get running(){ return this.experiment??(this.active || this.indirect || this.reflect); }
  get bounce(){ return !this.spread() && (this.experiment??this.indirect); }
  /** Asked for, whoever works it out. */
  get bounceAsked(){ return this.indirect; }
  set bounce(on:boolean){
    if(on===this.indirect)return;
    this.indirect=on;
    this.switched();
    if(!this.bounce)this.uniforms.fgRoomIndirect.value=false;
    if(!this.running)this.settle();
  }
  get enabled(){ return this.experiment??this.active; }
  set enabled(on:boolean) {
    if(!on && this.refused){this.refused=false;this.plain(0);}
    if(this.active===on)return;
    this.active=on;
    this.switched();
    if(this.reflections && !this.testing)this.wanted=undefined;
    if(!this.enabled)this.uniforms.fgRoomOn.value=false;
    if(!this.running)this.settle();
  }
  /** Its light can't be worked out just now. `trying`: it is asked for again by itself. */
  failed=false;
  get trying(){return this.failed && this.again<Infinity;}
  private tries=0;
  private again=0;
  private waited=0;
  private beat=0;
  private put=0;
  /** This device's graphics chip can't draw it (cant-draw.ts). */
  refused=false;
  refuse(){
    this.enabled=this.bounce=false;
    this.refused=true;
    this.plain(1);
  }
  /** How much plain light a room gets that was to have this light and hasn't: 1 all, 0 none. Without either it would stand black. */
  plain=(_share:number)=>{};
  private settle(){
    this.release();
    this.failed=false;
    this.tries=0;
    this.plain(this.refused?1:0);
  }
  /** Nothing of it is drawn from here on. Asked for again after a while, three times. */
  private fail(){
    this.release();
    this.failed=true;
    this.again=performance.now()+(roomAgain[this.tries++]??Infinity);
  }
  readonly mask=new RoomMask(()=>this.newWorker());
  readonly near=new RoomNear();
  readonly place=new PlaceLight();
  /** The shadows baked from real shapes, with a sharp one near by. It stands on `baked`. */
  get sharp(){return this.baked && this.mask.shaped;}
  set sharp(on:boolean){this.mask.shaped=this.near.wanted=this.compare && on;this.mask.uniforms.fgSoft.value=this.compare && on?lampSoft:1;if(on)this.baked=true;}
  /** Baked lamp shadows instead of live ones. Only in the guard room's tour stop. */
  get baked(){return this.compare && this.mask.wanted;}
  set baked(on:boolean){this.mask.wanted=this.compare && on;}
  private fixed?:Float32Array;
  private fixedColors?:Uint32Array;
  // Furniture at rest and all that may move, from the last sampled poses.
  private stillAt:number[]=[];
  private still:number[]=[];
  private astir:number[]=[];
  private sorted?:number[];
  /** Whether the walls' programs carry this light yet, and what to do when it is switched. The walls themselves say so (shade.ts). */
  carried=()=>true;
  switched=()=>{};
  readonly uniforms={
    ...this.mask.uniforms,
    ...this.near.uniforms,
    ...this.place.shaderUniforms,
    fgPaneCount:{value:0},fgPaneStyle:{value:new T.Vector4()},fgPaneTint:{value:new T.Vector3()},
    fgPaneOrigin:{value:Array.from({length:roomPaneLimit},()=>new T.Vector4())},
    fgPaneAxes:{value:Array.from({length:roomPaneLimit},()=>new T.Vector4())},
    fgRoomFlux:{value:null as T.Data3DTexture|null},
    fgRoomPrior:{value:new T.Vector4(0,0,0,0)},
    fgRoomIndirect:{value:false}, fgRoomOrigin:{value:new T.Vector3()},
    fgRoomOn:{value:false}, fgRoomDay:{value:false}, fgRoomCapture:{value:false}, fgRoomFade:{value:0},
    fgRoomDepth:{value:null as T.DataTexture|null},
    fgRoomInverse:{value:new T.Matrix4()},
    fgRoomU:{value:new T.Vector3()}, fgRoomV:{value:new T.Vector3()}, fgRoomAxis:{value:new T.Vector3()}, fgRoomCentre:{value:new T.Vector3()},
    fgRoomCeiling:{value:new T.Vector4()},fgRoomSize:{value:new T.Vector4(0,0,0,0)},
    fgRoomFit:{value:new T.Vector4()},
    fgWall:{value:new T.Vector4()},fgClear:{value:new T.Vector4()},fgBars:{value:new T.Vector4()},
    fgRoomHole:{value:new T.Vector4()},fgRoomSlab:{value:0},
    fgRoomDetail:{value:new T.Vector3(0,1,roomSide)},
    fgRoomBox:{value:Array.from({length:roomSlots},()=>new T.Vector4())},
    fgRoomHalf:{value:Array.from({length:roomSlots},()=>new T.Vector4())},
    fgRoomFaces:{value:Array.from({length:roomSlots},()=>new T.Vector2())},
    fgRoomHeld:{value:Array.from({length:roomSlots},()=>new T.Vector3())},
    fgRoomGain:{value:new T.Vector4(1,1,1,1)},
    fgRoomBulbs:{value:Array.from({length:roomSlots},()=>new T.Vector4(0,0,0,0))},
  };
  private worker?:Worker;
  private revision=-1;
  private sequence=0;
  private gathering?:Float32Array;
  private colors?:Uint32Array;
  private cursor=0;
  private pending?:RoomJob;
  private reply?:RoomReply;
  private live?:RoomJob;
  private wanted?:RoomJob;
  private axis:RoomXYZ=[0,0,0];
  private eye:RoomXYZ=[0,0,0];
  private lamps:RoomLamp[]=Array.from({length:roomSlots},()=>[0,0,0,0]);
  private aim=new T.Vector3();
  private gateList?: Workshop["list"];
  private gates:number[]=[];
  private glass?:RoomGlass;
  private nextGate=0;
  private refresh=0;
  private solved?:RoomJob;
  private motionStart=0;
  private lastCapture=-Infinity;
  get ready(){
    if(this.place.ready)return true;
    const u=this.uniforms,live=this.live;
    return this.carried() && !this.tourWaiting && !this.fading && this.fieldProgress===1 && !!live && this.wanted===live && this.detail===(live.focus!==undefined) &&
      (!live.holdField || this.lastFrame-this.motionStart>=600) &&
      (!live.fit || u.fgRoomDetail.value.x===1) && u.fgRoomDetail.value.y===1 &&
      !!live.bounce===this.bounce && (!this.enabled||u.fgRoomOn.value) && (!this.bounce||u.fgRoomIndirect.value);
  }

  private firstLight=0;
  private release(){
    this.tourWaiting=this.fading=false;
    this.nextTourJob=this.rampTime=0;
    this.ramp.fill(1);
    this.fieldProgress=1;
    this.uniforms.fgRoomPrior.value.w=0;
    this.targetFlux=undefined;
    this.uniforms.fgRoomGain.value.setScalar(1);
    this.uniforms.fgRoomFade.value=0;
    this.lastCapture=-Infinity;
    this.worker?.terminate();
    this.worker=undefined;
    this.uniforms.fgRoomOn.value=this.uniforms.fgRoomDay.value=false;
    this.uniforms.fgRoomIndirect.value=false;
    this.uniforms.fgRoomFlux.value?.dispose();
    this.uniforms.fgRoomFlux.value=null;
    this.spareMap=this.spareFlux=undefined;
    this.colors=undefined;
    this.gateList=undefined;this.glass=undefined;this.uniforms.fgPaneCount.value=0;
    this.uniforms.fgRoomDepth.value?.dispose();
    this.uniforms.fgRoomDepth.value=null;
    this.pending=this.reply=this.solved=this.live=this.wanted=this.gathering=undefined;
    this.revision=-1;
    // A finished bake outlasts this: it checks for itself whether the room is still the one it was made of.
    this.fixed=undefined;
  }

  // Start once at the settings press, independently of collecting the
  // layout, sending it and uploading the answer on subsequent frames.
  warm(b:Blockout){
    if(this.place.ready)return;
    if(this.running && !this.failed && !this.worker && this.serves(b)){
      try { this.start(); } catch { this.fail(); }
    }
  }

  private newWorker(){
    const url=new URL("./light-worker.js",document.baseURI);
    if(typeof __lightVersion!=="undefined")url.searchParams.set("v",__lightVersion);
    return new Worker(url,{type:"module"});
  }

  private start(){
    const worker=this.worker=this.newWorker();
    worker.onerror=worker.onmessageerror=()=>{
      if(this.worker===worker)this.fail();
    };
    // Install only in a main frame, after checking the current scene again.
    worker.onmessage=({data}:MessageEvent<RoomReply>)=>{
      if(worker===this.worker && data.room===this.pending?.room)this.reply=data;
    };
    return worker;
  }

  private sameField(request:RoomJob) {
    const old=this.live;
    if(request.staticRoom && request.holdField && request.bounce && old?.bounce===request.bounce)return true;
    return old && request.bounce && old.bounce===request.bounce && request.host===old.host &&
      (request.holdField || (!old.holdField && old.gates===request.gates && old.glass===request.glass)) && old.sun===request.sun &&
      request.lamps.every((lamp,i)=>roomSameLamp(old.lamps[i],lamp));
  }

  private submit(request:RoomJob) {
    try {
      const worker=this.worker??this.start();
      this.pending=request;
      const transfer:Transferable[]=[];
      if(request.boxes)transfer.push(request.boxes.buffer);
      if(request.colors)transfer.push(request.colors.buffer);
      // Switching between two lamp resolutions leaves irradiance alone.
      worker.postMessage(this.sameField(request)?{...request,bounce:undefined}:request,transfer);
    } catch { this.fail(); }
  }

  // Prepare empty texture handles while the worker is busy. Data and
  // uniforms still change together on the frame that accepts the result.
  private spareMap?:T.DataTexture;
  private spareFlux?:T.Data3DTexture;
  private prepare(){
    const u=this.uniforms;
    if(!u.fgRoomDepth.value && !this.spareMap){
      this.spareMap=new T.DataTexture(null,roomSide,roomRows,T.RGBAFormat);
      return;
    }
    if(this.bounce && !u.fgRoomFlux.value && !this.spareFlux){
      this.spareFlux=new T.Data3DTexture(null,W,H,fieldDepth);
    }
  }

  private fieldProgress=1;
  private fieldTime=0;
  private targetFlux?:Uint8Array;

  private publishField(flux:T.Data3DTexture,bounce:Uint8Array,request:RoomJob) {
    const u=this.uniforms,centre=request.bounce!.centre;
    const page=flux.image.data as Uint8Array|null;
    const prior=u.fgRoomPrior.value;
    prior.w=0;
    this.fieldProgress=1;
    this.targetFlux=undefined;
    if(!roomTour)flux.image.data=bounce;
    else if(!page || !this.live?.bounce || request.boxes || request.gates!==this.live.gates){
      const data=page??new Uint8Array(2*fieldBytes);
      data.set(bounce);
      flux.image.data=data;
    }else{
      const origin=u.fgRoomOrigin.value;
      const same=origin.x===centre[0] && origin.y===centre[1] && origin.z===centre[2];
      if(same){
        const a=new Uint32Array(page.buffer,page.byteOffset,fieldBytes/4);
        const b=new Uint32Array(bounce.buffer,bounce.byteOffset,fieldBytes/4);
        let i=0;
        while(i<a.length && a[i]===b[i])i++;
        if(i===a.length)return;
      }
      page.copyWithin(fieldBytes,0,fieldBytes);
      if(same){
        // Shared coordinates. Blend only the six lobes on the CPU.
        // Divider words and validity bits always belong to a real solve.
        this.targetFlux=bounce;
        page.set(bounce.subarray(24*SITES),24*SITES);
      }else{
        page.set(bounce);
        prior.set(origin.x,origin.y,origin.z,1);
      }
      this.fieldProgress=0;
      this.fieldTime=performance.now();
    }
    flux.needsUpdate=true;
    u.fgRoomOrigin.value.fromArray(centre);
  }

  private advanceField(){
    const now=performance.now(),u=this.uniforms;
    this.fieldProgress=Math.min(1,this.fieldProgress+T.MathUtils.clamp(now-this.fieldTime,0,50)/350);
    this.fieldTime=now;
    const t=T.MathUtils.smoothstep(this.fieldProgress,0,1),target=this.targetFlux;
    if(!target){u.fgRoomPrior.value.w=1-t;return;}
    const flux=u.fgRoomFlux.value!,data=flux.image.data as Uint8Array;
    if(this.fieldProgress===1){
      data.set(target);
      this.targetFlux=undefined;
    }else{
      for(let i=0;i<24*SITES;i+=4){
        const j=fieldBytes+i;
        data[i]=data[j]*(1-t)+target[i]*t+.5;
        data[i+1]=data[j+1]*(1-t)+target[i+1]*t+.5;
        data[i+2]=data[j+2]*(1-t)+target[i+2]*t+.5;
        data[i+3]=target[i+3];
      }
    }
    flux.needsUpdate=true;
  }

  private install(request:RoomJob,{pixels,bounce,compact,captureAt,aperture,window}:RoomReply){
    const u=this.uniforms, sun=request.sun;
    if(pixels.length!==4*roomSide*roomRows){this.fail();return;}
    const map=u.fgRoomDepth.value??=this.spareMap??new T.DataTexture(pixels,roomSide,roomRows,T.RGBAFormat);
    this.spareMap=undefined;
    map.image.data=pixels;
    map.needsUpdate=true;
    const detail=u.fgRoomDetail.value, fit=request.fit;
    const g=request.glass;
    u.fgPaneCount.value=g?g.planes.length/7:0;
    if(g){
      u.fgPaneStyle.value.set(g.scale,g.lead,g.seed,g.strength);
      u.fgPaneTint.value.fromArray(g.tint);
      for(let i=0;i<u.fgPaneCount.value;i++){
        u.fgPaneOrigin.value[i].fromArray(g.planes,i*7);
        u.fgPaneAxes.value[i].set(g.planes[i*7+4],g.planes[i*7+5],g.planes[i*7+6],0);
      }
    }
    const host=request.interior;
    if(host){
      u.fgRoomCeiling.value.set(...host.centre,host.cos);
      u.fgRoomSize.value.set(...host.half,host.sin);
    }else u.fgRoomSize.value.setScalar(0);
    if(window){
      u.fgWall.value.fromArray(window.wall);
      u.fgClear.value.fromArray(window.clear);
      u.fgBars.value.fromArray(window.bars);
    }else u.fgWall.value.setScalar(0);
    u.fgRoomSlab.value=aperture?.thickness??0;
    if(aperture)u.fgRoomHole.value.set(aperture.x,aperture.z,aperture.w,aperture.d);
    if(fit)u.fgRoomFit.value.set(fit.u,fit.v,fit.width,fit.height);
    if(!this.live || request.focus===undefined || this.live.focus===undefined){
      detail.set(fit?1:0,1,this.detail?roomWide:roomSide);
    }else{
      if(!fit)detail.x=0;
      if(!this.live.fit && fit)detail.x=0;
    }
    for(let i=0;i<roomSlots;i++){
      const {start,size}=roomLayout(i,request.focus);
      u.fgRoomFaces.value[i].set(start,size);
      const k=i*roomStride;
      if(compact){
        u.fgRoomBox.value[i].set(compact[k],compact[k+1],compact[k+2],compact[k+6]);
        u.fgRoomHalf.value[i].set(compact[k+3],compact[k+4],compact[k+5],compact[k+7]);
      }else u.fgRoomHalf.value[i].set(0,0,0,0);
    }
    if(sun){
      u.fgRoomU.value.fromArray(sun.u);
      u.fgRoomV.value.fromArray(sun.v);
      u.fgRoomAxis.value.fromArray(sun.axis);
      u.fgRoomCentre.value.fromArray(sun.centre);
    }
    if(request.bounce && !this.sameField(request)){
      if(!bounce || bounce.length!==7*SITES*4){this.fail();return;}
      const flux=u.fgRoomFlux.value??=this.spareFlux??new T.Data3DTexture(null,W,H,fieldDepth);
      this.spareFlux=undefined;
      flux.minFilter=flux.magFilter=T.LinearFilter;
      this.publishField(flux,bounce,request);
    }
    request.captureAt=captureAt;
    if(!request.holdField)this.solved=request;
    else if(!this.live?.holdField)this.motionStart=performance.now();
    if(!this.live)this.firstLight=performance.now();
    this.live=request;
    this.tries=0;
  }

  private host=-1;
  private bounds?:RoomBounds;
  private looking=0;
  private searchAt=new T.Vector3(Infinity,0,0);
  // The building preview tags deck and roof pieces by level. Use the
  // model-space faces of those slabs, including their actual thickness.
  private storeys=new Map<number,{lower?:number;deck?:number;upper?:number;roof?:number}>();
  private locate(b:Blockout,eye:T.Vector3){
    const prev=this.bounds;
    if(prev){
      if(roomContains(prev,eye.x,eye.y,eye.z)){
        this.looking=0;
        return true;
      }
    }else if(!this.looking && this.searchAt.distanceToSquared(eye)<.01)return true;
    const list=b.state.blocks, stop=Math.min(this.looking+16,list.length);
    for(;this.looking<stop;this.looking++){
      const r=list[this.looking];
      if(r.type!=="room" || r.sketch)continue;
      const levels=this.storeys.get(this.looking);
      let floor=r.y/1000,roof=(r.y+r.h)/1000,level=0;
      if(levels && eye.y>roof && levels.upper!==undefined && levels.roof!==undefined){
        level=1;floor=levels.upper;roof=levels.roof;
      }else if(levels && eye.y<floor && levels.lower!==undefined && levels.deck!==undefined){
        level=2;floor=levels.lower;roof=levels.deck;
      }
      // Use the adjoining room through the thickness of a stair opening.
      if(eye.y<(level===1?(r.y+r.h)/1000:floor) || eye.y>(level===2?r.y/1000:roof) || roof<=floor)continue;
      const local=toPlan(r.frame,eye.x*1000,eye.z*1000,true);
      if(local.x<r.x || local.x>r.x+r.w || local.z<r.z || local.z>r.z+r.d)continue;
      // An open courtyard has no indoor light. A roof assembled from
      // floor panels can leave a real aperture between those panels.
      if(!r.roof && !list.some(p=>p.type==="floor" && p.y===r.y+r.h &&
        p.x<r.x+r.w && p.x+p.w>r.x && p.z<r.z+r.d && p.z+p.d>r.z &&
        p.frame?.angle===r.frame?.angle && p.frame?.x===r.frame?.x && p.frame?.z===r.frame?.z))continue;
      const centre=toPlan(r.frame,r.x+r.w/2,r.z+r.d/2),theta=radians(r.frame);
      this.bounds={centre:[centre.x/1000,(floor+roof)*.5,centre.z/1000],
        half:[r.w/2000,(roof-floor)*.5,r.d/2000],cos:Math.cos(theta),sin:Math.sin(theta)};
      this.host=this.looking+level*list.length;
      this.looking=0;
      return true;
    }
    if(this.looking<list.length)return false;
    this.host=-1;this.bounds=undefined;this.looking=0;
    this.searchAt.copy(eye);
    return true;
  }

  private lastFrame=0;
  private sky?:RoomSky;
  private skyRevision=-1;
  /** The sky and the land as a room's window shows them, fitted to the light of a room. */
  skyNow(b:Blockout):RoomSky{
    const a=b.atmosphere,{zenith,coverage,cloudTint}=a.reflection;
    const cloud=coverage.value*.72, horizon=a.roomHorizon;
    // Area-average the sky dome. Sunlight lands on the world's own
    // ground palette before entering through a low opening.
    const upper=zenith.value.clone().lerp(cloudTint.value,cloud);
    const lower=horizon.clone().lerp(cloudTint.value,cloud*.45);
    const paint=b.state.paint??original, surface=b.state.surface;
    const soil=new T.Color();
    if(surface!=="natural")soil.setHex(paint.finishes?.[surface]?.color??paint[surface]);
    else if(paint.finishes?.grass?.color!==undefined)soil.setHex(paint.finishes.grass.color);
    else soil.fromArray(paint.grass).multiplyScalar(.001);
    const sun=b.roomSun;
    const height=this.aim.copy(sun.position).sub(sun.target.position).normalize().y;
    const ground=lower.clone().lerp(upper,.55).add(
      sun.color.clone().multiplyScalar(roomIncident(b)*Math.max(0,height)/Math.PI));
    // Adapt diffuse daylight to the room. The sun and the lamp retain
    // their own chromaticity. Leave moonlight and twilight alone.
    const day=T.MathUtils.smoothstep(height,.02,.37);
    const expose=(c:T.Color,warmth:number):RoomXYZ=>{
      const y=.213*c.r+.715*c.g+.072*c.b;
      const white=new T.Color(y*(1+warmth),y,y*(1-warmth));
      return c.lerp(white,day*.88).multiplyScalar(1+day*2.65).toArray() as RoomXYZ;
    };
    return {horizon:expose(lower.multiplyScalar(2),.016),zenith:expose(upper.multiplyScalar(2),0),
      soil:expose(ground.multiply(soil).multiplyScalar(1.65),.105)};
  }
  private skyLight(b:Blockout){
    this.sky=this.skyNow(b);
    this.skyRevision=b.atmosphere.roomRevision;
  }

  private energy(b:Blockout,eye:T.Vector3,scale:number,last?:RoomBounce):RoomBounce {
    const snap=(v:number,prior?:number)=>{
      const step=roomTour?4*roomPitch:roomPitch;
      if(roomTour && prior!==undefined && Math.abs(v-prior)<step*.65)return prior;
      return Math.round(v/step)*step;
    };
    const room=this.bounds;
    const reach=roomTour?W*roomPitch/2:3.6;
    const x=room && room.half[0]<=reach ? room.centre[0]:snap(eye.x,last?.centre[0]);
    const z=room && room.half[2]<=reach ? room.centre[2]:snap(eye.z,last?.centre[2]);
    const y=room && room.half[1]<=2 ? room.centre[1]:Math.round(eye.y/roomPitch)*roomPitch;
    const sun=b.roomSun, lights=b.roomLamps;
    // Crossfades between occupied slots still drive the direct lamps.
    // Use the owning fixture's power for the static indirect field.
    const power=(l:T.PointLight,i:number)=>{
      if(roomTour && l.intensity){
        const owner=b.state.lights[b.roomOwners[i]];
        if(owner)return owner.power;
      }
      return l.intensity/(scale*scale);
    };
    const same=(a:RoomXYZ,l:T.Light,power:number)=>a[0]===l.color.r*power && a[1]===l.color.g*power && a[2]===l.color.b*power;
    if(last && last.sky===this.sky && last.centre[0]===x && last.centre[1]===y && last.centre[2]===z &&
      same(last.sun,sun,roomIncident(b)) && last.bulbs.length===lights.length &&
      lights.every((l,i)=>same(last.bulbs[i],l,power(l,i))))return last;
    const rgb=(l:T.Light,power:number):RoomXYZ=>[l.color.r*power,l.color.g*power,l.color.b*power];
    return {sky:this.sky,centre:[x,y,z],sun:rgb(sun,roomIncident(b)),bulbs:lights.map((l,i)=>rgb(l,power(l,i)))};
  }

  /** The building at rest as rows of eight, all at once. For what is worked out ahead of time (place-job.ts). */
  standing(b:Blockout){
    const sources=b.coatings.shade.contacts.sources,count=sources.length+b.roomGeometry.parts.length,boxes=new Float32Array(count*roomStride);
    this.colors=new Uint32Array(count);
    this.details=this.extras=this.cursor=this.moving.length=0;
    while(!this.collect(b,boxes));
    const still={boxes:this.gathering!.slice(),colors:this.colors.slice(),structureCount:sources.length};
    this.gathering=this.colors=undefined;this.revision=-1;
    return still;
  }
  sunNow(b:Blockout){return roomIncident(b);}

  private details=0;
  private extras=0;
  private moving:number[]=[];
  private collect(b:Blockout,boxes:Float32Array){
    const sources=b.coatings.shade.contacts.sources, until=performance.now()+.16, stop=Math.min(this.cursor+64,sources.length);
    while(this.cursor<stop){
      if(this.colors)this.colors[this.cursor]=sources[this.cursor].tint;
      const {p,half,cos,sin}=sources[this.cursor], i=this.cursor++*roomStride;
      p.toArray(boxes,i);
      half.toArray(boxes,i+3);
      boxes[i+6]=cos;
      boxes[i+7]=sin;
      if(!(this.cursor%8) && performance.now()>until)return false;
    }
    if(this.cursor<sources.length)return false;
    const {parts,plans}=b.roomGeometry;
    const end=Math.min(parts.length,this.details+96);
    while(this.details<end){
      const index=this.details++,part=parts[index];
      if("level" in part && !part.detail && !part.ramp && (part.floor || part.ceiling)){
        const {box,index,level}=part;
        const levels=this.storeys.get(index)??{};
        if(level===1 && part.ceiling)levels.roof=box.min.y;
        if(level===1 && part.floor)levels.upper=Math.min(levels.upper??Infinity,box.max.y);
        if(level===-1 && part.floor)levels.lower=Math.min(levels.lower??Infinity,box.max.y);
        if(level===0 && part.floor && Math.abs(box.max.y-b.state.blocks[index].y/1000)<.001)levels.deck=box.min.y;
        this.storeys.set(index,levels);
      }
      if("sliding" in part && part.sliding){this.moving.push(index);continue;}
      if(!part.detail)continue;
      const {box}=part,m=plans[part.index].matrix;
      const at=sources.length+this.extras++,i=at*roomStride;
      box.getCenter(this.aim).applyMatrix4(m).toArray(boxes,i);
      box.getSize(this.aim).multiplyScalar(.5).toArray(boxes,i+3);
      boxes[i+6]=m.elements[0];boxes[i+7]=m.elements[8];
      this.colors![at]=0x805638;
      if(this.details<parts.length && !(this.extras%8) && performance.now()>until)return false;
    }
    if(this.details<parts.length)return false;
    this.colors=this.colors!.subarray(0,sources.length+this.extras);
    this.gathering=boxes.subarray(0,(sources.length+this.extras)*roomStride);
    return true;
  }

  /** A pattern for the lamp that can blink, ten letters a second: a is dark, m as built, z twice that. Empty: steady. */
  flicker="";
  private fluxSeen=-1;
  private fluxId=0;
  private dimmed?:{light:T.PointLight;full:number;now:number};
  /** Before anything is left out of the frame as out of view. */
  sharpen(renderer:T.WebGLRenderer,scene:T.Scene,b:Blockout,fx:Workshop,eye:T.Vector3,model:T.Group){
    if(!this.compare)return;
    this.near.frame(renderer,scene,model,b,fx,this.mask,eye,this.gates);
    const flux=this.uniforms.fgRoomFlux.value, still=this.bounce && this.ready && flux && this.uniforms.fgRoomPrior.value.w===0 &&
      // A lamp was changed just now: the field there is still the old one's.
      this.energy(b,eye,model.scale.x,this.live!.bounce)===this.live!.bounce;
    if(still && this.fluxSeen!==flux.version){
      this.fluxSeen=flux.version;
      const words=new Uint32Array((flux.image.data as Uint8Array).buffer,(flux.image.data as Uint8Array).byteOffset,fieldBytes>>2);
      this.fluxId=words.reduce((h,w)=>Math.imul(h^w,16777619),5);
    }
    this.mask.relight(b,renderer,still?{id:this.fluxId,flux:(flux.image.data as Uint8Array).subarray(0,fieldBytes),origin:this.uniforms.fgRoomOrigin.value,colors:this.fixedColors,request:this.live!}:undefined,
      this.near.owner,this.uniforms.fgPaneCount.value>0 || this.uniforms.fgRoomFade.value<1);
    // Everything that isn't a wall takes the lamp as three has it. Put back first what the last frame changed.
    if(this.dimmed && this.dimmed.light.intensity===this.dimmed.now)this.dimmed.light.intensity=this.dimmed.full;
    this.dimmed=undefined;
    const step=this.flicker?flickerAt(this.flicker,performance.now()):1, slot=this.mask.blink(b,step), light=b.roomLamps[slot];
    if(light && step!==1 && light.intensity){
      this.dimmed={light,full:light.intensity,now:light.intensity*step};
      light.intensity=this.dimmed.now;
    }
  }

  /** Whether its shadows are of the walls that stand now, so that following a lamp takes no look at the building. */
  stands(b:Blockout){return !!this.live && !this.gathering && this.revision===b.structureRevision;}

  /** Whether the walls' other programs may take their place in this picture: with a light that came late, only once the live lamps are down. */
  turn() {
    if(!this.place.coming)return true;
    if(!this.place.sunk())return false;
    this.place.come();
    const u=this.uniforms;
    u.fgRoomOn.value=u.fgRoomIndirect.value=true;
    u.fgRoomFade.value=0;
    return true;
  }

  // A changed layout is copied in small slices. No scene walk, recipe
  // cloning, worker creation or texture allocation on the opening path.
  render(b:Blockout,fx:Workshop,eye:T.Vector3,model:T.Group) {
    if(this.place.wrongSun(b)){
      this.place.why="The sun has moved since this light was made.";
      this.place.dispose();
      b.resumeLamps();
      this.settle();
      this.switched();
    }
    // A lamp goes down before the light that came late takes its place.
    if(this.place.live<1)for(const l of b.roomLamps)l.intensity*=this.place.live;
    if(this.place.ready){
      const u=this.uniforms;
      this.place.frame(b,fx);
      // These are in the picture. They go on shining on what isn't: the ground outside, leaves, water.
      for(const l of b.roomLamps)l.decay=pictured;
      u.fgRoomInverse.value.copy(model.matrixWorld).invert();
      u.fgRoomOn.value=u.fgRoomIndirect.value=this.place.ready;
      u.fgRoomFade.value=this.place.risen();
      // A room that the picture has left has no light from its walls but this.
      this.plain(this.place.left?1:0);
      return;
    }
    for(const l of b.roomLamps)l.decay=2;
    if(this.fieldProgress<1)this.advanceField();
    this.update(b,fx,eye,model);
    this.plain(this.refused ? 1 : (this.enabled || this.bounce) && !b.state.atmosphere?.space && b.coatings.shade.contacts.sources.length ? 1-this.uniforms.fgRoomFade.value : 0);
    // Lookup and collection can span several frames. Always match the
    // current Three light on those frames, even while its atlas is stale.
    if(roomTour && this.live)this.syncSlots(b,model,this.live);
    if(this.compare){
      if(this.gates!==this.sorted){
        this.sorted=this.gates;
        this.still=[];this.astir=[];
        for(let i=0;i<this.gates.length;i+=roomStride)
          (this.stillAt.includes(i)?this.still:this.astir).push(...this.gates.slice(i,i+roomStride));
      }
      this.mask.update(b,eye,this.live && this.enabled?this.fixed:undefined,b.coatings.shade.contacts.sources.length,this.still,this.astir,()=>fx.models?.roomShapes()??{triangles:new Float32Array(),starts:[],origins:[]});
      this.mask.slots(b.roomOwners,this.lamps);
      this.mask.order(model.parent??model,b.roomLamps);
    }
  }

  private update(b:Blockout,fx:Workshop,eye:T.Vector3,model:T.Group) {
    const u=this.uniforms, sources=b.coatings.shade.contacts.sources;
    if(!this.running || !this.serves(b)){
      if(this.worker || this.gathering)this.release();
      this.failed=false;
      this.tries=0;
      return;
    }
    const start=performance.now();
    if(this.failed){
      if(start<this.again)return;
      this.failed=false;
    }
    // An answer can be lost for good. Only drawn time counts: a page that was asleep has waited for nothing.
    this.waited=this.pending && !this.reply ? this.waited+Math.min(100,start-this.beat) : 0;
    this.beat=start;
    if(this.waited>roomPatience*2**this.tries){this.fail();return;}
    const late=(ms:number)=>performance.now()-start>ms && this.put++<roomPutOff;
    if(this.revision!==b.structureRevision){
      this.revision=b.structureRevision;
      const count=sources.length+b.roomGeometry.parts.length;
      this.gathering=new Float32Array(count*roomStride);
      this.colors=new Uint32Array(count);
      this.storeys.clear();
      this.details=this.extras=this.moving.length=0;
      this.cursor=0;
      this.looking=0;
      this.bounds=undefined;
      this.searchAt.x=Infinity;
      // Leave the displayed texture in place until its replacement is
      // complete. Invalidate readiness even if collection takes a frame.
      this.wanted=undefined;
      this.fixed=undefined;
    }
    if(this.gathering && (this.cursor<sources.length || this.details<b.roomGeometry.parts.length) &&
      (!this.collect(b,this.gathering) || performance.now()-start>.24))return;
    const boxes=this.gathering;
    // The worker takes the rows themselves. The bake may be asked for later.
    if(this.compare && boxes && !this.fixed){this.fixed=boxes.slice();this.fixedColors=this.colors?.slice();}
    // Separate weather changes from the room lookup, four lamp colors
    // and postMessage. Never pass a half-updated set to the worker.
    if(this.bounce && this.skyRevision!==b.atmosphere.roomRevision){
      this.skyLight(b);
      this.wanted=undefined;
      return;
    }

    if(!this.locate(b,eye) || late(.45))return;

    // Sample an animated gate at most once per 80 ms. Between poses
    // keep the last complete shadows. A new layout skips this interval.
    const now=performance.now();
    // Finish one sampled pose before requesting another. An authored
    // change (a new layout or fixture list) always supersedes a pose.
    if(boxes || fx.list!==this.gateList || (now>=this.nextGate && (!this.pending || this.pending!==this.wanted))){
      this.gateList=fx.list;
      const sampleGap=now-this.nextGate+80;
      this.nextGate=now+80;
      const gates:number[]=[],panes:T.Object3D[]=[];
      const pane=b.state.paint?.effects?.glass;
      for(const [id,m] of fx.fixtures){
        const site=fx.list[id];
        if(m.visible && site?.kind==="Glass" && pane?.style==="Stained")panes.push(m);
        if(!m.visible || !site || site.studioBody || (site.kind!=="Gate" && site.kind!=="Lift" && site.kind!=="Crate"))continue;
        const p=m.position, h=m.scale;
        gates.push(p.x,p.y,p.z,h.x*.5,h.y*.5,h.z*.5,Math.cos(m.rotation.y),Math.sin(m.rotation.y));
        if(site.kind==="Crate")retainPose(gates,this.gates,gates.length-roomStride);
      }
      if(this.moving.length){
        const {parts,plans}=b.roomGeometry;
        for(const i of this.moving){
          const {box,index}=parts[i],m=plans[index].matrix;
          box.getCenter(this.aim).applyMatrix4(m);
          gates.push(this.aim.x,this.aim.y,this.aim.z);
          box.getSize(this.aim).multiplyScalar(.5);
          gates.push(this.aim.x,this.aim.y,this.aim.z,m.elements[0],m.elements[8]);
        }
      }
      const props=gates.length;
      if(this.compare)this.stillAt.length=0;
      fx.models?.roomCasters(gates,this.compare?this.stillAt:undefined,!this.compare);
      for(let i=props;i<gates.length;i+=roomStride)retainPose(gates,this.gates,i);
      if(pane && panes.length){
        if(panes.length>roomPaneLimit){
          panes.sort((a,b)=>a.position.distanceToSquared(eye)-b.position.distanceToSquared(eye));
          panes.length=roomPaneLimit;
          panes.sort((a,b)=>a.id-b.id);
        }
        const glass=stainedGlass(pane,panes);
        if(!sameGlass(this.glass,glass)){
          this.glass=glass;
          this.refresh=now+135;
        }
      }else this.glass=undefined;
      if(gates.length!==this.gates.length || gates.some((n,i)=>Math.abs(n-this.gates[i])>1e-5)){
        this.gates=gates;
        // Allow one slow frame at the turning point of an oscillation.
        this.refresh=now+T.MathUtils.clamp(1.5*sampleGap,135,500);
      }
    }

    // Only allocate a job when the inputs change. At rest there is no
    // serialization, postMessage or upload. Ignore the bulb's gain ramp.
    const lights=b.roomLamps, last=this.wanted;
    let moved=last?.lamps.length!==lights.length, handover=false, slid=!moved;
    let nearest=-1,best=Infinity;
    for(let i=0;i<lights.length;i++){
      const light=lights[i], a=this.lamps[i];
      light.position.toArray(a);
      a[3]=light.visible && light.intensity ? Math.round(light.distance/model.scale.x*1000)/1000 : 0;
      if(a[3]){
        const d=light.position.distanceToSquared(eye)*(last?.focus===i ? .92 : 1);
        if(d<best){best=d;nearest=i;}
      }
      if(roomTour && last && a[3] && (!last.lamps[i]?.[3] || last.owners?.[i]!==b.roomOwners[i]))handover=true;
      if(!roomSameLamp(last?.lamps[i],a) || last?.owners?.[i]!==b.roomOwners[i]){
        moved=true;
        const was=last?.lamps[i];
        if(!was?.[3] || was[3]!==a[3] || last!.owners?.[i]!==b.roomOwners[i])slid=false;
      }
    }
    slid&&=moved && roomTour && !boxes;
    if(slid){
      // A lamp on the move: its shadows alone, one drawing after the other, each of them shown. Asked for anew with every step,
      // none was ever the newest when it came, and the shadow stood still until the lamp did.
      this.refresh=now+250;
      // Once the last drawing has come, the next is asked for in the same picture.
      if(this.pending===last && !this.reply)moved=false;
    }
    const light=b.roomSun;
    const axis=this.aim.copy(light.position).sub(light.target.position).normalize();
    const anchor=roomTour && this.bounds && Math.max(this.bounds.half[0],this.bounds.half[2])<=6 ?
      this.bounds.centre:eye.toArray(this.eye);
    const sun=axis.y>0 && roomIncident(b)>0 && (b.hasRoof || this.bounds) ?
      roomSun(axis.toArray(this.axis),anchor,last?.sun) : undefined;
    const bounce=this.bounce ? this.energy(b,eye,model.scale.x,last?.bounce) : undefined;
    const focus=this.detail?(roomTour?0:nearest):undefined;
    // During travel update direct shadows first. Settle the diffuse
    // field at rest without starving the renderer on a long motion.
    const probe=b.coatings.reflection;
    const capturing=this.reflections && probe?.auto && !probe.auto.error &&
      (probe.auto.published!==this.solved || probe.uniforms.roomMix.value<1);
    if(capturing)this.lastCapture=now;
    const sampling=!!this.pending?.holdField && this.pending===last;
    const holdField=!!bounce && (sampling || now<this.refresh) && this.live?.bounce===bounce &&
      this.live.host===this.host && this.live.sun===sun && (!moved || slid) &&
      (sampling || !this.live.holdField || now-this.motionStart<2400 || now-this.lastCapture<500) &&
      (this.gates!==this.live.gates || this.glass!==this.live.glass || slid || !!last?.holdField || !!this.live.holdField);
    // Coalesce rapid pose and lamp handovers. Layout and sky changes
    // clear wanted above, and never wait behind this interval.
    const changed=!last || moved || bounce!==last.bounce || sun!==last.sun ||
      this.gates!==last.gates || this.glass!==last.glass || last.focus!==focus ||
      last.host!==this.host || holdField!==last.holdField;
    this.tourWaiting=roomTour && !!last && changed && ((!!this.pending && !(slid && this.reply)) || (!handover && now<this.nextTourJob));
    if(changed && !this.tourWaiting){
      const lamps=this.lamps.slice(0,lights.length).map((a):RoomLamp=>[...a]);
      const fit=this.detail && sun && this.bounds ? roomFit(sun,this.bounds) : undefined;
      // Don't strand a newly occupied slot behind another diffuse solve.
      // Keep the installed field until the handover has stopped changing.
      const carry=handover && bounce && !boxes ? this.live?.bounce : undefined;
      this.wanted={room:++this.sequence,staticRoom:roomTour,fit,focus,holdField:!!carry || holdField,host:this.host,interior:this.bounds,glass:this.glass,structureCount:sources.length,boxes,colors:this.colors,bounce:carry??bounce,gates:this.gates,lamps,sun,owners:Array.from(b.roomOwners)};
    }
    const wanted=this.wanted!;
    // Hand over through the shared lattice while the next job runs.
    // Hold the old map if it finishes before the fade.
    const detail=u.fgRoomDetail.value;
    const step=Math.min(.25,(now-this.lastFrame)/140);
    this.lastFrame=now;
    const switching=this.live && this.live.focus!==undefined && wanted.focus!==undefined;
    const changeSun=switching && this.live!.host!==wanted.host && this.live!.fit;
    const changeLamp=switching && this.live!.focus!==wanted.focus;
    if(this.live?.fit)detail.x=T.MathUtils.clamp(detail.x+(changeSun?-step:step),0,1);
    detail.y=T.MathUtils.clamp(detail.y+(changeLamp?-step:step),0,1);
    const holding=this.pending===wanted && ((changeSun && detail.x>0)||(changeLamp && detail.y>0));
    if(this.pending && !this.reply && performance.now()-start<.3)this.prepare();
    if(this.pending && this.reply && !holding && (!this.reply.bounce || this.fieldProgress===1)){
      if(late(.45))return;
      this.put=0;
      if(this.pending===wanted || slid)this.install(this.pending,this.reply);
      this.pending=this.reply=undefined;
      if(this.failed)return;
    }
    if(!this.pending && this.live!==wanted){
      if(late(.35))return;
      this.put=0;
      this.colors=undefined;
      this.gathering=undefined;
      // A moving lamp's shadows are drawn without the light that comes back, so they may come often.
      if(roomTour)this.nextTourJob=now+(slid || wanted.holdField && now<this.refresh?40:350);
      this.submit(wanted);
    }
    if(!this.live)return;
    // It comes up gently from the first picture that can show it.
    if(!this.carried() && u.fgRoomFade.value<1)this.firstLight=now;
    if(u.fgRoomFade.value<1)u.fgRoomFade.value=T.MathUtils.smoothstep(now-this.firstLight,0,500);
    u.fgRoomInverse.value.copy(model.matrixWorld).invert();
    u.fgRoomOn.value=this.enabled;
    u.fgRoomIndirect.value=this.bounce && !!this.live.bounce;
    const before=this.live;
    u.fgRoomDay.value=!!sun && !!before.sun;
    if(!roomTour)this.syncSlots(b,model,before);
  }

  private syncSlots(b:Blockout,model:T.Group,before:RoomJob){
    const u=this.uniforms, lights=b.roomLamps;
    const now=roomTour?performance.now():0;
    const dt=Math.max(0,Math.min(50,now-this.rampTime));
    this.rampTime=now;
    this.fading=false;
    // An edited lamp keeps its last complete pose and depth together.
    // A reassigned slot must wait for its own shadow.
    u.fgRoomBulbs.value.forEach((v,i)=>{
      const next=i<lights.length?this.lamps[i]:undefined, old=before.lamps[i];
      if(roomTour && next){
        const light=lights[i];
        light.position.toArray(next);
        next[3]=light.visible && light.intensity ? Math.round(light.distance/model.scale.x*1000)/1000 : 0;
      }
      if(!next?.[3])v.set(0,0,0,0);
      else if(roomSameLamp(old,next))v.set(next[0],next[1],next[2],1);
      else if(old?.[3] && before.owners?.[i]===b.roomOwners[i]){
        u.fgRoomHeld.value[i].fromArray(old).applyMatrix4(model.matrixWorld);
        v.set(next[0],next[1],next[2],2);
      }else v.set(next[0],next[1],next[2],-1);
      if(roomTour){
        // The fixture's gain may already be full by the time its depth
        // arrives. Fade from zero there, without lifting other shadows.
        if(v.w<=0)this.ramp[i]=0;
        else this.ramp[i]=Math.min(1,this.ramp[i]+dt/300);
        u.fgRoomGain.value.setComponent(i,T.MathUtils.smoothstep(this.ramp[i],0,1));
        if(v.w!==0 && this.ramp[i]<1)this.fading=true;
      }
    });
  }
}
