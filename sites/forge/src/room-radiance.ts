import { H, W } from "./probe-grid.js";
import { roomOffset, roomStep } from "./room-support.js";
import { roomPitch } from "./room-depth.js";
import type { RoomWay } from "./room-light.js";
import { placeFill, placeSoft } from "./place-light.js";

// Six cosine lobes followed by the six packed reach limits per site.
// Fade individual probe weights at dividers, then normalize the
// surviving weights. A corner never switches an entire cell on or off.
const field = `
uniform highp sampler3D fgRoomFlux;
uniform vec3 fgRoomOrigin;
#ifdef FG_TOUR_LIGHT
uniform vec4 fgRoomPrior;
#endif
uniform bool fgRoomIndirect;
vec4 fgRoomLobe(ivec3 p,int slab) {
  return texelFetch(fgRoomFlux,p+ivec3(0,0,slab*${W}),0);
}
vec3 fgRoomWeight(ivec4 bytes,vec3 delta,vec3 offset){
  int pos=bytes.x+256*bytes.y,neg=bytes.z+256*bytes.w;
  // Only the interpolation weights use the normal offset. Visibility
  // is tested at the actual receiver, including at thin partitions.
  vec3 v=(delta-offset)*${roomPitch};
  ivec3 word=ivec3(v.x<0.?neg:pos,v.y<0.?neg:pos,v.z<0.?neg:pos);
  vec3 reach=vec3((word>>ivec3(0,5,10))&ivec3(31))*${roomStep};
  return (1.-abs(delta))*smoothstep(vec3(0.),vec3(.05),reach-abs(v));
}
vec4 fgRoomLinear(vec3 uv,float slab){
  #ifdef FG_TOUR_LIGHT
  return textureLod(fgRoomFlux,vec3(uv.xy,(uv.z+slab)/14.),0.);
  #else
  return textureLod(fgRoomFlux,vec3(uv.xy,(uv.z+slab)/7.),0.);
  #endif
}
vec4 fgRoomBounce(vec3 p,vec3 n,vec3 origin,int page) {
  vec3 dims=vec3(${W}.,${H}.,${W}.);
  vec3 q=(p-origin)/${roomPitch};
  vec3 offset=n*(${roomOffset}/${roomPitch});
  vec3 g=q+offset+dims*.5-.5;
  if(any(lessThan(g,vec3(0.)))||any(greaterThanEqual(g,dims-1.)))return vec4(0.);
  ivec3 cell=ivec3(floor(g));
  cell.z+=page*${7*W};
  vec3 f=fract(g),axes=n*n;
  vec4 flux=vec4(0.);
  ivec4 first=ivec4(round(fgRoomLobe(cell,6)*255.));
  if(first.y>=128){
    ivec4 last=ivec4(round(fgRoomLobe(cell+ivec3(1),6)*255.));
    vec3 lo=fgRoomWeight(first,f,offset), hi=fgRoomWeight(last,f-1.,offset);
    vec3 w=lo+hi;
    vec3 uv=(vec3(cell)+.5+hi/max(w,vec3(.00001)))/dims;
    if(axes.x>.0001)flux+=fgRoomLinear(uv,n.x>=0.?0.:1.)*axes.x;
    if(axes.y>.0001)flux+=fgRoomLinear(uv,n.y>=0.?2.:3.)*axes.y;
    if(axes.z>.0001)flux+=fgRoomLinear(uv,n.z>=0.?4.:5.)*axes.z;
    flux*=w.x*w.y*w.z;
  }else for(int i=0;i<8;i++){
    ivec3 o=ivec3(i&1,(i>>1)&1,i>>2);
    ivec3 site=cell+o;
    ivec4 bytes=i==0?first:ivec4(round(fgRoomLobe(site,6)*255.));
    vec3 w=fgRoomWeight(bytes,f-vec3(o),offset);
    float weight=w.x*w.y*w.z;
    if(weight<=0.)continue;
    if(axes.x>.0001)flux+=fgRoomLobe(site,n.x>=0.?0:1)*(weight*axes.x);
    if(axes.y>.0001)flux+=fgRoomLobe(site,n.y>=0.?2:3)*(weight*axes.y);
    if(axes.z>.0001)flux+=fgRoomLobe(site,n.z>=0.?4:5)*(weight*axes.z);
  }
  vec3 rgb=flux.rgb/max(flux.a,.01);
  float edge=1.-smoothstep(4.,5.5,max(abs(g.x-5.5),abs(g.z-5.5)));
  edge*=1.-smoothstep(2.1,2.5,abs(g.y-2.5));
  return vec4(rgb*rgb*smoothstep(.0,.19,flux.a),edge);
}
`;
const fill = (probes: boolean) => `
// Roll off strong indoor light before output clipping. A single gain
// preserves material hue and contrast between the wood fibres.
// What the probes gave to the ambient light.
vec3 fgSpill=vec3(0.);
void fgRoomFill(inout vec3 ambient,inout vec3 direct,vec3 albedo,vec3 p,vec3 n,float inside,float openness) {
  if(inside<=0. || (!fgRoomOn&&!fgRoomIndirect))return;
  vec3 prior=ambient;
  float gain=roomShade.x*inside*mix(.86,1.,openness);
  vec3 base=vec3(.097,.088,.078)*gain*(1.+.23*n.y);
${probes ? `  // One light that comes back, indoors and out: it lies on top of the least that a room has.
  ambient=max(ambient-fgSpill,albedo*base)+fgSpill;
` : `  ambient=max(ambient,albedo*base);
  if(fgRoomIndirect){
    #ifdef FG_ROOM_MASK
    vec4 incoming=fgLitBack;
    #ifndef FG_LIT_ONLY
    if(!fgLit){incoming=fgRoomBounce(p,n,fgRoomOrigin,0);incoming.rgb*=1.+(fgBlink.x-1.)*fgBlink.z;}
    #endif
    #else
    vec4 incoming=fgRoomBounce(p,n,fgRoomOrigin,0);
    #endif
    vec3 indirect=incoming.rgb*incoming.a;
    #if defined(FG_TOUR_LIGHT) && !defined(FG_LIT_ONLY)
    // Keep the two grids in their own model coordinates. Test each
    // grid's reach before blending radiance, including at the border.
    if(fgRoomPrior.w>0.
      #ifdef FG_ROOM_MASK
      && !fgLit
      #endif
      ){
      vec4 priorField=fgRoomBounce(p,n,fgRoomPrior.xyz,1);
      indirect=mix(indirect,priorField.rgb*priorField.a,fgRoomPrior.w);
      incoming.a=mix(incoming.a,priorField.a,fgRoomPrior.w);
    }
    #endif
    ambient=mix(ambient,albedo*base,incoming.a*gain)+albedo*indirect*(mix(.78,1.,openness)*gain);
  }
`}  if(n.y<-.5){
    vec3 energy=(ambient+direct)/max(albedo,vec3(.08));
    float peak=max(energy.r,max(energy.g,energy.b));
    float excess=max(0.,peak-.43);
    float roll=(.43+excess/(1.+excess/.44))/max(.43,peak);
    float scale=mix(1.,roll,inside*smoothstep(.5,.95,-n.y));
    direct*=mix(1.,scale,fgRoomFade);
    ambient*=scale;
  }
  #ifdef FG_ROOM_MASK
  // Where a lamp stands close, the reddest channel would be cut off at 1 and the others go on: warm paint turns white.
  // One gain for all three keeps the paint's own colour and bends only what is brighter than fgSoft.
  else if(fgSoft<1.){
    vec3 seen=ambient+direct;
    float peak=max(seen.r,max(seen.g,seen.b)),excess=max(0.,peak-fgSoft);
    float scale=mix(1.,(fgSoft+excess/(1.+excess/(1.-fgSoft)))/max(fgSoft,peak),inside*fgRoomFade);
    direct*=scale;ambient*=scale;
  }
  #else
  else{
    // As in a finished picture: a wall beside a lamp keeps its paint's colour, and bends only what is brighter than this.
    vec3 seen=ambient+direct;
    float peak=max(seen.r,max(seen.g,seen.b)),excess=max(0.,peak-${placeSoft});
    float scale=mix(1.,(${placeSoft}+excess/(1.+excess/${(1 - placeSoft).toFixed(2)}))/max(${placeSoft},peak),inside*fgRoomFade);
    direct*=scale;ambient*=scale;
  }
  #endif
  ambient=mix(prior,ambient,fgRoomFade);
}
`;
/** `probes`: whether the program carries those. Then the room has no field of its own, and its picture stays out of the program. */
export const roomRadiancePars = (way: RoomWay, probes: boolean) => (way === "finished" ? placeFill : (probes ? "uniform bool fgRoomIndirect;\n" : field) + fill(probes));
