import * as T from "three";
import { H, W, SITES } from "./probe-grid.js";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { roomPitch, roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, roomSun, type RoomBounce, type RoomJob, type RoomLamp, type RoomXYZ } from "./room-depth.js";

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
float fgRoomSun(vec3 p) {
  vec3 t=vec3(dot(fgRoomU,p),dot(fgRoomV,p),dot(fgRoomAxis,p))-fgRoomCentre;
  vec2 uv=(t.xy/${roomSpan}.+.5)*${roomSide}.-.5;
  ivec2 k=ivec2(uv+.5);
  if(any(lessThan(k,ivec2(1))) || any(greaterThanEqual(k,ivec2(${roomSide-1}))) || abs(t.z)>60.)return 0.;
  // Quadratic B-spline, continuous across texel boundaries.
  vec2 a=uv-vec2(k);
  vec2 lo=.5*(.5-a)*(.5-a), hi=.5*(.5+a)*(.5+a);
  vec3 wx=vec3(lo.x,1.-lo.x-hi.x,hi.x), wy=vec3(lo.y,1.-lo.y-hi.y,hi.y);
  float seen=0.;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
    ivec2 cell=k+ivec2(i-1,j-1);
    vec4 tex=texelFetch(fgRoomDepth,cell,0);
    vec2 offset=(uv-vec2(cell))*(${roomSpan}./${roomSide}.);
    vec3 diff=fgRoomU*offset.x+fgRoomV*offset.y+fgRoomAxis*(t.z-64.+fgRoomDepthM(tex.rg));
    seen+=wx[i]*wy[j]*(tex.b==1. ? 1. : step(dot(diff,fgRoomNormal(tex.ba)),.005));
  }
  return seen*(1.-smoothstep(.43,.5,max(abs(t.x),abs(t.y))/${roomSpan}.));
}
float fgRoomTap(ivec2 origin,ivec2 cell,int face,vec3 d,float depth,vec3 n) {
  vec4 tex=texelFetch(fgRoomDepth,origin+cell,0);
  if(tex.b==1.)return 1.;
  vec3 ray=vec3((face%2)==0?1.:-1.,(vec2(cell)+.5)/${roomFace/2}.-1.);
  ray=face<2?ray:face<4?ray.zxy:ray.yzx;
  float z=fgRoomDepthM(tex.rg);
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
  if(gap<=.005)return 1.;
  // Expand coverage close to contact, with a smaller allowance at grazing
  // angles. Apply the weight before filtering so it vanishes at a tap edge.
  return -6.*clamp((.48-depth+z)/.28,0.,1.)-(1.-smoothstep(.125,.32,gap));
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
    vec2 uv=clamp((ray.yz/depth+1.)*${roomFace/2}.-.5,0.,${roomFace-1}.);
    ivec2 cell=min(ivec2(uv),ivec2(${roomFace-2}));
    ivec2 origin=ivec2(face*${roomFace},${roomSide}+slot*${roomFace});
    vec2 f=uv-vec2(cell);
    float aa=fgRoomTap(origin,cell,face,d,depth,n);
    float ab=fgRoomTap(origin,cell+ivec2(1,0),face,d,depth,n);
    float ba=fgRoomTap(origin,cell+ivec2(0,1),face,d,depth,n);
    float bb=fgRoomTap(origin,cell+ivec2(1,1),face,d,depth,n);
    float light=mix(mix(aa,ab,f.x),mix(ba,bb,f.x),f.y);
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
  private active=false;
  private indirect=false;
  get running(){ return this.active || this.indirect; }
  get bounce(){ return this.indirect; }
  set bounce(on:boolean){
    if(on===this.indirect)return;
    this.indirect=on;
    if(on)this.revision=-1;
    else this.uniforms.fgRoomIndirect.value=false;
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
  get ready(){ return !!this.live && this.wanted===this.live && !!this.live.bounce===this.bounce && (!this.enabled||this.uniforms.fgRoomOn.value) && (!this.bounce||this.uniforms.fgRoomIndirect.value); }

  private release(){
    this.worker?.terminate();
    this.worker=undefined;
    this.uniforms.fgRoomOn.value=this.uniforms.fgRoomDay.value=false;
    this.uniforms.fgRoomIndirect.value=false;
    this.uniforms.fgRoomFlux.value?.dispose();
    this.uniforms.fgRoomFlux.value=null;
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

  private submit(request:RoomJob) {
    try {
      const worker=this.worker??this.start();
      this.pending=request;
      const transfer:Transferable[]=[];
      if(request.boxes)transfer.push(request.boxes.buffer);
      if(request.colors)transfer.push(request.colors.buffer);
      worker.postMessage(request,transfer);
    } catch { this.release();this.failed=true; }
  }

  private install(request:RoomJob,{pixels,bounce}:RoomReply){
    const u=this.uniforms, sun=request.sun;
    if(pixels.length!==4*roomSide*roomRows){this.release();this.failed=true;return;}
    const map=u.fgRoomDepth.value??=new T.DataTexture(pixels,roomSide,roomRows,T.RGBAFormat);
    map.image.data=pixels;
    map.needsUpdate=true;
    if(sun){
      u.fgRoomU.value.fromArray(sun.u);
      u.fgRoomV.value.fromArray(sun.v);
      u.fgRoomAxis.value.fromArray(sun.axis);
      u.fgRoomCentre.value.fromArray(sun.centre);
    }
    if(request.bounce){
      if(!bounce || bounce.length!==7*SITES*4){this.release();this.failed=true;return;}
      const flux=u.fgRoomFlux.value??=new T.Data3DTexture(bounce,W,H,7*W);
      flux.minFilter=flux.magFilter=T.LinearFilter;
      flux.image.data=bounce;
      flux.needsUpdate=true;
      u.fgRoomOrigin.value.fromArray(request.bounce.centre);
    }
    this.live=request;
  }

  private energy(b:Blockout,eye:T.Vector3,scale:number,last?:RoomBounce):RoomBounce {
    const snap=(v:number)=>Math.round(v/roomPitch)*roomPitch;
    // Keep the full grid still through a walk in an ordinary room. For
    // long halls and turned plans stay near the eye. Bound this lookup
    // even on a landscape with thousands of structural pieces.
    let x=snap(eye.x), y=snap(eye.y), z=snap(eye.z);
    const blocks=b.state.blocks;
    for(let i=0;i<Math.min(64,blocks.length);i++){
      const r=blocks[i];
      if(r.type!=="room" || r.frame || r.sketch ||
        eye.x*1000<r.x || eye.x*1000>r.x+r.w || eye.z*1000<r.z || eye.z*1000>r.z+r.d ||
        eye.y*1000<r.y || eye.y*1000>r.y+r.h)continue;
      if(r.w<=7200)x=(r.x+r.w/2)/1000;
      if(r.d<=7200)z=(r.z+r.d/2)/1000;
      if(r.h<=4000)y=(r.y+r.h/2)/1000;
      break;
    }
    const sun=b.roomSun, lights=b.roomLamps;
    const same=(a:RoomXYZ,l:T.Light,power:number)=>a[0]===l.color.r*power && a[1]===l.color.g*power && a[2]===l.color.b*power;
    if(last && last.centre[0]===x && last.centre[1]===y && last.centre[2]===z &&
      same(last.sun,sun,sun.intensity) && last.bulbs.length===lights.length &&
      lights.every((l,i)=>same(last.bulbs[i],l,l.intensity/(scale*scale))))return last;
    const rgb=(l:T.Light,power:number):RoomXYZ=>[l.color.r*power,l.color.g*power,l.color.b*power];
    return {centre:[x,y,z],sun:rgb(sun,sun.intensity),bulbs:lights.map(l=>rgb(l,l.intensity/(scale*scale)))};
  }

  private collect(b:Blockout,boxes:Float32Array){
    const sources=b.coatings.shade.contacts.sources, until=performance.now()+.3;
    while(this.cursor<sources.length){
      if(this.colors)this.colors[this.cursor]=sources[this.cursor].tint;
      const {p,half,cos,sin}=sources[this.cursor], i=this.cursor++*roomStride;
      p.toArray(boxes,i);
      half.toArray(boxes,i+3);
      boxes[i+6]=cos;
      boxes[i+7]=sin;
      if(!(this.cursor%32) && performance.now()>until)return false;
    }
    return true;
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
    if(this.revision!==b.structureRevision){
      this.revision=b.structureRevision;
      this.gathering=new Float32Array(sources.length*roomStride);
      this.colors=this.bounce?new Uint32Array(sources.length):undefined;
      this.cursor=0;
      // Leave the displayed texture in place until its replacement is
      // complete. Invalidate readiness even if collection takes a frame.
      this.wanted=undefined;
    }
    const boxes=this.gathering;
    if(boxes && !this.collect(b,boxes))return;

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
    for(let i=0;i<lights.length;i++){
      const light=lights[i], a=this.lamps[i];
      light.position.toArray(a);
      a[3]=light.visible && light.intensity ? Math.round(light.distance/model.scale.x*1000)/1000 : 0;
      if(!roomSameLamp(last?.lamps[i],a) || last?.owners?.[i]!==b.roomOwners[i])moved=true;
    }
    const light=b.roomSun;
    const axis=this.aim.copy(light.position).sub(light.target.position).normalize();
    const sun=axis.y>0 && light.intensity>0 && b.hasRoof ?
      roomSun(axis.toArray(this.axis),eye.toArray(this.eye),last?.sun) : undefined;
    const bounce=this.bounce ? this.energy(b,eye,model.scale.x,last?.bounce) : undefined;
    if(!last || moved || bounce!==last.bounce || sun!==last.sun || this.gates!==last.gates){
      const lamps=this.lamps.slice(0,lights.length).map((a):RoomLamp=>[...a]);
      this.wanted={room:++this.sequence,boxes,colors:this.colors,bounce,gates:this.gates,lamps,sun,owners:Array.from(b.roomOwners)};
    }
    const wanted=this.wanted!;
    if(this.pending && this.reply){
      if(this.pending===wanted)this.install(this.pending,this.reply);
      this.pending=this.reply=undefined;
      if(this.failed)return;
    }
    if(!this.pending && this.live!==wanted){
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
