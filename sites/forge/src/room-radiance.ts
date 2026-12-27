import { H, W } from "./probe-grid.js";
import { roomPitch } from "./room-depth.js";

// Six directional slabs followed by the original grid's cell dividers.
// Never bias the lookup past a divider. If two splits compete, retain
// the navigation floor in this cell.
export const roomRadiancePars = `
uniform highp sampler3D fgRoomFlux;
uniform vec3 fgRoomOrigin;
uniform bool fgRoomIndirect;
vec3 fgRoomLobe(vec3 uv,float slab) {
  vec4 flux=textureLod(fgRoomFlux,vec3(uv.xy,(uv.z+slab)/7.),0.);
  vec3 rgb=flux.rgb/max(flux.a,.01);
  return rgb*rgb*smoothstep(.02,.45,flux.a);
}
vec4 fgRoomBounce(vec3 p,vec3 n) {
  vec3 dims=vec3(${W}.,${H}.,${W}.);
  vec3 q=(p-fgRoomOrigin)/${roomPitch};
  vec3 g=q+dims*.5-.5;
  if(any(lessThan(g,vec3(0.)))||any(greaterThanEqual(g,dims-1.)))return vec4(0.);
  vec3 cell=floor(g);
  vec4 divider=round(texelFetch(fgRoomFlux,ivec3(cell)+ivec3(0,0,${6*W}),0)*255.);
  vec3 cut=divider.rgb;
  if(any(greaterThan(cut,vec3(254.))))return vec4(0.);
  vec3 side=step(cut-1.,fract(g)*252.);
  vec3 receiver=mix(g,cell+side,greaterThan(cut,vec3(.5)));
  if(divider.a>0.){
    // Only an outward-facing return past the end may interpolate
    // along this edge. Both selected probes lie beyond the panel.
    int axis=cut.x>0.?2:0;
    float high=step(128.,divider.a),signOut=2.*high-1.;
    float endAt=(divider.a-1.-128.*high)/126.;
    if(n[axis]*signOut>.99 && (fract(g[axis])-endAt)*signOut>=0.){
      receiver=g;
      receiver[axis]=cell[axis]+high;
    }
  }
  vec3 uv=(receiver+.5)/dims;
  vec3 w=n*n;
  vec3 light=w.x*fgRoomLobe(uv,n.x>=0.?0.:1.)+
             w.y*fgRoomLobe(uv,n.y>=0.?2.:3.)+
             w.z*fgRoomLobe(uv,n.z>=0.?4.:5.);
  float edge=1.-smoothstep(4.,5.5,max(abs(q.x),abs(q.z)));
  return vec4(light,edge);
}
void fgRoomFill(inout vec3 ambient,vec3 albedo,vec3 p,vec3 n,float inside,float openness) {
  if(inside<=0. || (!fgRoomOn&&!fgRoomIndirect))return;
  float gain=roomShade.x*inside*mix(.65,1.,openness);
  vec3 base=vec3(.05,.055,.065)*gain;
  ambient=max(ambient,albedo*base);
  if(fgRoomIndirect){
    vec4 incoming=fgRoomBounce(p+n*.01,n);
    ambient=mix(ambient,albedo*(base+incoming.rgb*openness),incoming.a*gain);
  }
}
`;
