import type { RoomXYZ } from "./room-depth.js";

// One glazing finish per world. The local plane has the same UVs as
// the visible fixture, including its rotation and any motion track.
export const roomPaneLimit=6;
export type RoomGlass={
  planes:number[];scale:number;lead:number;seed:number;strength:number;tint:RoomXYZ;
};

export const roomStain=`
vec3 fgPaneField(vec2 cell,float seed){
  float h=fract(sin(dot(cell,vec2(13.16,71.09))+seed)*1743.);
  return h<.3?vec3(.02,.45,.63):h<.65?vec3(.95,.28,.035):h<.85?vec3(.65,.045,.08):vec3(.48,.82,.76);
}
vec3 fgPaneDye(vec2 p,float leadWidth,float seed,float penumbra,out float lead){
  vec2 a=vec2(p.x+p.y,p.y-p.x);
  vec2 cell=floor(a),offset=fract(a)-.5;
  vec2 edge=.5-abs(offset);
  float r=penumbra+.0075;
  float w=leadWidth+.0075;
  vec2 here=smoothstep(vec2(-r),vec2(r),edge-w);
  vec2 over=smoothstep(vec2(-r),vec2(r),-edge-w);
  vec2 clear=here+over;
  lead=1.-clear.x*clear.y;
  vec3 dye=fgPaneField(cell,seed);
  // Only rays wide enough to see beyond the lead carry a second dye.
  if(over.x+over.y==0.)return dye;
  vec2 blend=over/max(clear,vec2(.00001));
  vec2 stepTo=sign(offset);
  if(over.x>0.)dye=mix(dye,fgPaneField(cell+vec2(stepTo.x,0.),seed),blend.x);
  if(over.y>0.){
    vec3 other=fgPaneField(cell+vec2(0.,stepTo.y),seed);
    if(over.x>0.)other=mix(other,fgPaneField(cell+stepTo,seed),blend.x);
    dye=mix(dye,other,blend.y);
  }
  return dye;
}
vec3 fgPaneColor(vec2 p,float leadWidth,float seed,out float lead){
  vec2 a=vec2(p.x+p.y,p.y-p.x),f=abs(fract(a)-.5);
  lead=smoothstep(.5-leadWidth-.015,.5-leadWidth,max(f.x,f.y));
  return fgPaneField(floor(a),seed);
}
`;

export const roomGlassPars=roomStain+`
uniform int fgPaneCount;
uniform vec4 fgPaneOrigin[${roomPaneLimit}],fgPaneAxes[${roomPaneLimit}];
uniform vec4 fgPaneStyle;
uniform vec3 fgPaneTint;
vec3 fgTransmitted(vec3 p,vec3 ray,float limit){
  vec3 color=vec3(1.);
  for(int i=0;i<${roomPaneLimit};i++){
    if(i>=fgPaneCount)break;
    vec4 plane=fgPaneOrigin[i],axes=fgPaneAxes[i];
    vec2 n=vec2(axes.x,plane.w);
    vec3 d=p-plane.xyz;
    float denom=dot(n,ray.xz);
    if(abs(denom)<.000001)continue;
    float t=-dot(n,d.xz)/denom;
    if(t<=0. || t>=limit)continue;
    vec3 hit=d+t*ray;
    vec2 uv=vec2(dot(hit.xz,vec2(n.y,-n.x)),hit.y)*axes.yz+.5;
    if(any(greaterThan(abs(uv-.5),vec2(.5))))continue;
    float lead;
    float radius=.00465*t*length(ray);
    float penumbra=min(.25,radius*fgPaneStyle.x*length(axes.yz)*length(ray)/abs(denom));
    vec3 dye=fgPaneDye(uv*fgPaneStyle.x,fgPaneStyle.y,fgPaneStyle.z,penumbra,lead);
    color*=mix(vec3(1.),dye*fgPaneTint,fgPaneStyle.w)*(1.-.98*lead);
  }
  return color;
}
`;

const roomDyes=[[.02,.45,.63],[.95,.28,.035],[.65,.045,.08],[.48,.82,.76]];
// Apply transmission along one finite segment in place. Reuse the
// caller's scratch RGB for both legs of a diffuse ray.
export function roomTransmit(g:RoomGlass,rgb:RoomXYZ,x:number,y:number,z:number,u:number,v:number,w:number,limit:number,diffuse=false){
  const a=g.planes;
  for(let i=0;i<a.length;i+=7){
    const c=a[i+3],s=a[i+4],denom=s*u+c*w;
    if(Math.abs(denom)<1e-6)continue;
    const dx=x-a[i],dz=z-a[i+2],t=-(s*dx+c*dz)/denom;
    if(t<=0 || t>=limit)continue;
    const p=((dx+t*u)*c-(dz+t*w)*s)*a[i+5]+.5,q=(y+t*v-a[i+1])*a[i+6]+.5;
    if(p<0 || p>1 || q<0 || q>1)continue;
    const h=(p+q)*g.scale,k=(q-p)*g.scale,m=Math.floor(h),n=Math.floor(k);
    const edge=Math.max(Math.abs(h-m-.5),Math.abs(k-n-.5));
    const ramp=Math.max(0,Math.min(1,(edge-.485+g.lead)/.015)),lead=ramp*ramp*(3-2*ramp);
    const f=Math.fround;
    const hash=f(f(Math.sin(f(f(f(m*f(13.16))+f(n*f(71.09)))+g.seed)))*1743);
    const r=hash-Math.floor(hash),dye=roomDyes[r<.3?0:r<.65?1:r<.85?2:3];
    // A diffuse lobe averages many glass cells. Preserve the lead's
    // attenuation but carry only a third of the dye into that field.
    const strength=diffuse?g.strength/3:g.strength;
    for(let j=0;j<3;j++)rgb[j]*=(1+strength*(dye[j]*g.tint[j]-1))*(1-.98*lead);
  }
}
