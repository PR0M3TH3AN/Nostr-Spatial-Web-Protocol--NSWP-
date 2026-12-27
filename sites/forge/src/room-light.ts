import * as T from "three";
import {radians,toPlan} from "./voxel/frame.js";
import {original} from "./catalog.js";
import { H, W, SITES } from "./probe-grid.js";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { roomWide,roomNear,roomFine,roomLayout,roomFit,type RoomBounds,roomPitch, roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, roomSun, type RoomBounce, type RoomJob, type RoomLamp, type RoomXYZ, type RoomSky } from "./room-depth.js";

declare const __lightVersion:string;

// The original surface, before the roof and contact offsets. Use the view
// delta to identify the corresponding bulb even with a fire in the light
// list, the rig translated, or the whole model turned on the table.
export const roomLightPars = `
uniform highp sampler2D fgRoomDepth;
uniform mat4 fgRoomInverse;
uniform vec3 fgRoomHeld[${roomSlots}];
uniform vec4 fgRoomBulbs[${roomSlots}];
uniform vec3 fgRoomU,fgRoomV,fgRoomAxis,fgRoomCentre;
uniform bool fgRoomOn,fgRoomDay;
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
uniform vec3 fgRoomDetail;
uniform vec2 fgRoomFaces[${roomSlots}];
ivec2 fgRoomAddress(int index){
  return ivec2(index%${roomSide},index/${roomSide});
}
float fgRoomProject(vec3 t,vec2 span,int size,int start){
  vec2 uv=(t.xy/span+.5)*float(size)-.5;
  ivec2 k=ivec2(uv+.5);
  if(any(lessThan(k,ivec2(1))) || any(greaterThanEqual(k,ivec2(size-1))) || abs(t.z)>60.)return 0.;
  // Quadratic B-spline, continuous across texel boundaries.
  vec2 a=uv-vec2(k);
  vec2 lo=.5*(.5-a)*(.5-a), hi=.5*(.5+a)*(.5+a);
  vec3 wx=vec3(lo.x,1.-lo.x-hi.x,hi.x), wy=vec3(lo.y,1.-lo.y-hi.y,hi.y);
  float seen=0.;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
    ivec2 cell=k+ivec2(i-1,j-1);
    vec4 tex=texelFetch(fgRoomDepth,fgRoomAddress(start+cell.y*size+cell.x),0);
    vec2 offset=(uv-vec2(cell))*(span/float(size));
    vec3 diff=fgRoomU*offset.x+fgRoomV*offset.y+fgRoomAxis*(t.z-64.+fgRoomDepthM(tex.rg));
    seen+=wx[i]*wy[j]*(tex.b==1. ? 1. : step(dot(diff,fgRoomNormal(tex.ba)),.005));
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
    if(blend>0.)light=fgRoomProject(local,fgRoomFit.zw,${roomNear},${roomWide**2});
  }
  if(blend>=1.)return light;
  float farLight=fgRoomProject(wide,vec2(${roomSpan}.),int(fgRoomDetail.z),0);
  farLight*=1.-smoothstep(.43,.5,max(abs(wide.x),abs(wide.y))/${roomSpan}.);
  return mix(farLight,light,blend);
}
float fgRoomTap(ivec2 layoutInfo,ivec2 cell,int face,vec3 d,float depth,vec3 n) {
  int size=layoutInfo.y;
  int index=layoutInfo.x+(face*size+cell.y)*size+cell.x;
  vec4 tex=texelFetch(fgRoomDepth,fgRoomAddress(index),0);
  if(tex.b==1.)return 1.;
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
  // Expand coverage close to contact, with a smaller allowance at grazing
  // angles. Apply the weight before filtering so it vanishes at a tap edge.
  float weight=bits>=32768 && size!=${roomFace}?2.:1.;
  float blocked=-6.*clamp((.48-depth+z)/.28,0.,1.)-weight*(1.-smoothstep(.125,.32,gap));
  if(size==${roomFace})return blocked;
  float width=min(.066,.024+.10*max(0.,depth-z));
  return lit*(1.-smoothstep(.005,width,gap))+blocked*smoothstep(.024,.075,gap);
}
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
float fgRoomLamp(vec3 p,vec3 receiver,inout vec3 position,vec3 n) {
  vec3 deltaView=receiver-position;
  vec3 delta=mat3(fgRoomInverse)*(vec4(deltaView,0.)*viewMatrix).xyz;
  vec3 bulb=p-delta;
  for(int slot=0;slot<${roomSlots};slot++){
    vec4 source=fgRoomBulbs[slot];
    vec3 error=source.xyz-bulb;
    if(source.w==0. || dot(error,error)>.000001)continue;
    if(source.w<0.)return 0.;
    vec3 d=p-source.xyz;
    if(source.w>1.5){
      position=(viewMatrix*vec4(fgRoomHeld[slot],1.)).xyz;
      d=mat3(fgRoomInverse)*(vec4(receiver-position,0.)*viewMatrix).xyz;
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
    return max(0.,light);
  }
  return 1.;
}
`;

export function roomLightChunk(lights:string) {
  const point="getPointLightInfo( pointLight, geometryPosition, directLight );";
  if (!lights.includes(point)) throw Error("The lamp shader has changed.");
  return lights.replace(point,`{
    float visibility=1.;
    if(fgRoomOn)visibility=fgRoomLamp(fgRoomP,geometryPosition,pointLight.position,fgRoomN);
    ${point}
    directLight.color*=visibility;
  }`);
}

type RoomReply = { room:number; pixels:Uint8Array; bounce?:Uint8Array };

function roomSameLamp(a: RoomLamp | undefined, b: RoomLamp) {
  return a && a[0]===b[0] && a[1]===b[1] && a[2]===b[2] && a[3]===b[3];
}

export class RoomLight {
  // The local picture trial can isolate the two resolutions.
  detail=true;
  private active=false;
  private indirect=false;
  get running(){ return this.active || this.indirect; }
  get bounce(){ return this.indirect; }
  set bounce(on:boolean){
    if(on===this.indirect)return;
    this.indirect=on;
    if(!on)this.uniforms.fgRoomIndirect.value=false;
    if(!this.running){this.release();this.failed=false;}
  }
  get enabled(){ return this.active; }
  set enabled(on:boolean) {
    this.active=on;
    if(!on)this.uniforms.fgRoomOn.value=false;
    if(!this.running){this.release();this.failed=false;}
  }
  failed=false;
  readonly uniforms={
    fgRoomFlux:{value:null as T.Data3DTexture|null},
    fgRoomIndirect:{value:false}, fgRoomOrigin:{value:new T.Vector3()},
    fgRoomOn:{value:false}, fgRoomDay:{value:false},
    fgRoomDepth:{value:null as T.DataTexture|null},
    fgRoomInverse:{value:new T.Matrix4()},
    fgRoomU:{value:new T.Vector3()}, fgRoomV:{value:new T.Vector3()}, fgRoomAxis:{value:new T.Vector3()}, fgRoomCentre:{value:new T.Vector3()},
    fgRoomFit:{value:new T.Vector4()},
    fgRoomDetail:{value:new T.Vector3(0,1,roomSide)},
    fgRoomFaces:{value:Array.from({length:roomSlots},()=>new T.Vector2())},
    fgRoomHeld:{value:Array.from({length:roomSlots},()=>new T.Vector3())},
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
  private nextGate=0;
  get ready(){ return !!this.live && this.wanted===this.live && this.detail===(this.live.focus!==undefined) &&
    (!this.live.fit || this.uniforms.fgRoomDetail.value.x===1) && this.uniforms.fgRoomDetail.value.y===1 && !!this.live.bounce===this.bounce && (!this.enabled||this.uniforms.fgRoomOn.value) && (!this.bounce||this.uniforms.fgRoomIndirect.value); }

  private release(){
    this.worker?.terminate();
    this.worker=undefined;
    this.uniforms.fgRoomOn.value=this.uniforms.fgRoomDay.value=false;
    this.uniforms.fgRoomIndirect.value=false;
    this.uniforms.fgRoomFlux.value?.dispose();
    this.uniforms.fgRoomFlux.value=null;
    this.spareMap=this.spareFlux=undefined;
    this.colors=undefined;
    this.gateList=undefined;
    this.uniforms.fgRoomDepth.value?.dispose();
    this.uniforms.fgRoomDepth.value=null;
    this.pending=this.reply=this.live=this.wanted=this.gathering=undefined;
    this.revision=-1;
  }

  // Start once at the settings press, independently of collecting the
  // layout, sending it and uploading the answer on subsequent frames.
  warm(b:Blockout){
    if(!this.worker && !b.state.atmosphere?.space && b.coatings.shade.contacts.sources.length){
      try { this.start(); } catch { this.release();this.failed=true; }
    }
  }

  private start(){
    const url=new URL("./light-worker.js",document.baseURI);
    if(typeof __lightVersion!=="undefined")url.searchParams.set("v",__lightVersion);
    const worker=this.worker=new Worker(url,{type:"module"});
    worker.onerror=worker.onmessageerror=()=>{
      if(this.worker===worker){this.release();this.failed=true;}
    };
    // Install only in a main frame, after checking the current scene again.
    worker.onmessage=({data}:MessageEvent<RoomReply>)=>{
      if(worker===this.worker && data.room===this.pending?.room)this.reply=data;
    };
    return worker;
  }

  private sameField(request:RoomJob) {
    const old=this.live;
    return old && request.bounce && old.bounce===request.bounce &&
      old.gates===request.gates && old.sun===request.sun &&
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
    } catch { this.release();this.failed=true; }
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
      this.spareFlux=new T.Data3DTexture(null,W,H,7*W);
    }
  }

  private install(request:RoomJob,{pixels,bounce}:RoomReply){
    const u=this.uniforms, sun=request.sun;
    if(pixels.length!==4*roomSide*roomRows){this.release();this.failed=true;return;}
    const map=u.fgRoomDepth.value??=this.spareMap??new T.DataTexture(pixels,roomSide,roomRows,T.RGBAFormat);
    this.spareMap=undefined;
    map.image.data=pixels;
    map.needsUpdate=true;
    const detail=u.fgRoomDetail.value, fit=request.fit;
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
    }
    if(sun){
      u.fgRoomU.value.fromArray(sun.u);
      u.fgRoomV.value.fromArray(sun.v);
      u.fgRoomAxis.value.fromArray(sun.axis);
      u.fgRoomCentre.value.fromArray(sun.centre);
    }
    if(request.bounce && !this.sameField(request)){
      if(!bounce || bounce.length!==7*SITES*4){this.release();this.failed=true;return;}
      const flux=u.fgRoomFlux.value??=this.spareFlux??new T.Data3DTexture(bounce,W,H,7*W);
      this.spareFlux=undefined;
      flux.minFilter=flux.magFilter=T.LinearFilter;
      flux.image.data=bounce;
      flux.needsUpdate=true;
      u.fgRoomOrigin.value.fromArray(request.bounce.centre);
    }
    this.live=request;
  }

  private host=-1;
  private bounds?:RoomBounds;
  private looking=0;
  private searchAt=new T.Vector3(Infinity,0,0);
  private locate(b:Blockout,eye:T.Vector3){
    const prev=this.bounds;
    if(prev){
      const x=eye.x-prev.centre[0],z=eye.z-prev.centre[2];
      if(Math.abs(x*prev.cos+z*prev.sin)<=prev.half[0] &&
         Math.abs(z*prev.cos-x*prev.sin)<=prev.half[2] &&
         Math.abs(eye.y-prev.centre[1])<=prev.half[1]){
        this.looking=0;
        return true;
      }
    }else if(!this.looking && this.searchAt.distanceToSquared(eye)<.01)return true;
    const list=b.state.blocks, stop=Math.min(this.looking+16,list.length);
    for(;this.looking<stop;this.looking++){
      const r=list[this.looking];
      if(r.type!=="room" || !r.roof || r.sketch || eye.y*1000<r.y || eye.y*1000>r.y+r.h)continue;
      const local=toPlan(r.frame,eye.x*1000,eye.z*1000,true);
      if(local.x<r.x || local.x>r.x+r.w || local.z<r.z || local.z>r.z+r.d)continue;
      const centre=toPlan(r.frame,r.x+r.w/2,r.z+r.d/2),theta=radians(r.frame);
      this.bounds={centre:[centre.x/1000,(r.y+r.h/2)/1000,centre.z/1000],
        half:[r.w/2000,r.h/2000,r.d/2000],cos:Math.cos(theta),sin:Math.sin(theta)};
      this.host=this.looking;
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
  private skyLight(b:Blockout){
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
      sun.color.clone().multiplyScalar(sun.intensity*Math.max(0,height)/Math.PI));
    this.sky={horizon:lower.multiplyScalar(2).toArray() as RoomXYZ,zenith:upper.multiplyScalar(2).toArray() as RoomXYZ,
      soil:ground.multiply(soil).multiplyScalar(1.35).toArray() as RoomXYZ};
    this.skyRevision=a.roomRevision;
  }

  private energy(b:Blockout,eye:T.Vector3,scale:number,last?:RoomBounce):RoomBounce {
    const snap=(v:number)=>Math.round(v/roomPitch)*roomPitch;
    const room=this.bounds;
    const x=room && room.half[0]<=3.6 ? room.centre[0]:snap(eye.x);
    const z=room && room.half[2]<=3.6 ? room.centre[2]:snap(eye.z);
    const y=room && room.half[1]<=2 ? room.centre[1]:snap(eye.y);
    const sun=b.roomSun, lights=b.roomLamps;
    const same=(a:RoomXYZ,l:T.Light,power:number)=>a[0]===l.color.r*power && a[1]===l.color.g*power && a[2]===l.color.b*power;
    if(last && last.sky===this.sky && last.centre[0]===x && last.centre[1]===y && last.centre[2]===z &&
      same(last.sun,sun,sun.intensity) && last.bulbs.length===lights.length &&
      lights.every((l,i)=>same(last.bulbs[i],l,l.intensity/(scale*scale))))return last;
    const rgb=(l:T.Light,power:number):RoomXYZ=>[l.color.r*power,l.color.g*power,l.color.b*power];
    return {sky:this.sky,centre:[x,y,z],sun:rgb(sun,sun.intensity),bulbs:lights.map(l=>rgb(l,l.intensity/(scale*scale)))};
  }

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
    return this.cursor===sources.length;
  }

  // A changed layout is copied in small slices. No scene walk, recipe
  // cloning, worker creation or texture allocation on the opening path.
  render(b:Blockout,fx:Workshop,eye:T.Vector3,model:T.Group) {
    const u=this.uniforms, sources=b.coatings.shade.contacts.sources;
    if(!this.running || !sources.length || b.state.atmosphere?.space){
      if(this.worker || this.gathering)this.release();
      this.failed=false;
      return;
    }
    if(this.failed)return;
    const start=performance.now();
    if(this.revision!==b.structureRevision){
      this.revision=b.structureRevision;
      this.gathering=new Float32Array(sources.length*roomStride);
      this.colors=new Uint32Array(sources.length);
      this.cursor=0;
      this.looking=0;
      this.bounds=undefined;
      this.searchAt.x=Infinity;
      // Leave the displayed texture in place until its replacement is
      // complete. Invalidate readiness even if collection takes a frame.
      this.wanted=undefined;
    }
    const boxes=this.gathering;
    if(boxes && this.cursor<sources.length && (!this.collect(b,boxes) || performance.now()-start>.24))return;
    // Separate weather changes from the room lookup, four lamp colors
    // and postMessage. Never pass a half-updated set to the worker.
    if(this.bounce && this.skyRevision!==b.atmosphere.roomRevision){
      this.skyLight(b);
      this.wanted=undefined;
      return;
    }

    if(!this.locate(b,eye) || performance.now()-start>.45)return;

    // Sample an animated gate at most once per 80 ms. Between poses
    // keep the last complete shadows. A new layout skips this interval.
    const now=performance.now();
    if(boxes || fx.list!==this.gateList || now>=this.nextGate){
      this.gateList=fx.list;
      this.nextGate=now+80;
      const gates:number[]=[];
      for(const [id,m] of fx.fixtures){
        if(fx.list[id]?.kind!=="Gate")continue;
        const p=m.position, h=m.scale;
        gates.push(p.x,p.y,p.z,h.x*.5,h.y*.5,h.z*.5,Math.cos(m.rotation.y),Math.sin(m.rotation.y));
      }
      if(gates.length!==this.gates.length || gates.some((n,i)=>n!==this.gates[i]))this.gates=gates;
    }

    // Only allocate a job when the inputs change. At rest there is no
    // serialization, postMessage or upload. Ignore the bulb's gain ramp.
    const lights=b.roomLamps, last=this.wanted;
    let moved=last?.lamps.length!==lights.length;
    let nearest=-1,best=Infinity;
    for(let i=0;i<lights.length;i++){
      const light=lights[i], a=this.lamps[i];
      light.position.toArray(a);
      a[3]=light.visible && light.intensity ? Math.round(light.distance/model.scale.x*1000)/1000 : 0;
      if(a[3]){
        const d=light.position.distanceToSquared(eye)*(last?.focus===i ? .92 : 1);
        if(d<best){best=d;nearest=i;}
      }
      if(!roomSameLamp(last?.lamps[i],a) || last?.owners?.[i]!==b.roomOwners[i])moved=true;
    }
    const light=b.roomSun;
    const axis=this.aim.copy(light.position).sub(light.target.position).normalize();
    const sun=axis.y>0 && light.intensity>0 && b.hasRoof ?
      roomSun(axis.toArray(this.axis),eye.toArray(this.eye),last?.sun) : undefined;
    const bounce=this.bounce ? this.energy(b,eye,model.scale.x,last?.bounce) : undefined;
    const focus=this.detail?nearest:undefined;
    if(!last || moved || bounce!==last.bounce || sun!==last.sun || this.gates!==last.gates ||
        last.focus!==focus || last.host!==this.host){
      const lamps=this.lamps.slice(0,lights.length).map((a):RoomLamp=>[...a]);
      const fit=this.detail && sun && this.bounds ? roomFit(sun,this.bounds) : undefined;
      this.wanted={room:++this.sequence,fit,focus,host:this.host,boxes,colors:this.colors,bounce,gates:this.gates,lamps,sun,owners:Array.from(b.roomOwners)};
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
    if(this.pending && this.reply && !holding){
      if(performance.now()-start>.45)return;
      if(this.pending===wanted)this.install(this.pending,this.reply);
      this.pending=this.reply=undefined;
      if(this.failed)return;
    }
    if(!this.pending && this.live!==wanted){
      if(performance.now()-start>.35)return;
      this.colors=undefined;
      this.gathering=undefined;
      this.submit(wanted);
    }
    if(!this.live)return;
    u.fgRoomInverse.value.copy(model.matrixWorld).invert();
    u.fgRoomOn.value=this.enabled;
    u.fgRoomIndirect.value=this.bounce && !!this.live.bounce;
    const before=this.live;
    u.fgRoomDay.value=!!sun && !!before.sun;
    // An edited lamp keeps its last complete pose and depth together.
    // A reassigned slot must wait for its own shadow.
    u.fgRoomBulbs.value.forEach((v,i)=>{
      const next=wanted.lamps[i], old=before.lamps[i];
      if(!next?.[3])v.set(0,0,0,0);
      else if(roomSameLamp(old,next))v.set(next[0],next[1],next[2],1);
      else if(old?.[3] && before.owners?.[i]===wanted.owners?.[i]){
        u.fgRoomHeld.value[i].fromArray(old).applyMatrix4(model.matrixWorld);
        v.set(next[0],next[1],next[2],2);
      }else v.set(next[0],next[1],next[2],-1);
    });
  }
}
