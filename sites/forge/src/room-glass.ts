import type { RoomXYZ } from "./room-depth.js";

// One glazing finish per world. The local plane has the same UVs as
// the visible fixture, including its rotation and any motion track.
export const roomPaneLimit=6;
export type RoomGlass={
  planes:number[];scale:number;lead:number;seed:number;strength:number;tint:RoomXYZ;
};

export const roomStain=`
vec3 fgPaneDye(vec2 p,float leadWidth,float seed,float penumbra,out float lead){
  vec2 a=vec2(p.x+p.y,p.y-p.x);
  vec2 f=abs(fract(a)-.5);
  float edge=max(f.x,f.y);
  lead=smoothstep(.5-leadWidth-.015-penumbra,.5-leadWidth+penumbra,edge);
  // A distant lead line subtends only a fraction of the sun.
  lead*=min(1.,(leadWidth+.0075)/max(.0001,penumbra));
  float h=fract(sin(dot(floor(a),vec2(13.16,71.09))+seed)*1743.);
  return h<.3?vec3(.02,.45,.63):h<.65?vec3(.95,.28,.035):h<.85?vec3(.65,.045,.08):vec3(.48,.82,.76);
}
vec3 fgPaneColor(vec2 p,float leadWidth,float seed,out float lead){
  return fgPaneDye(p,leadWidth,seed,0.,lead);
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
