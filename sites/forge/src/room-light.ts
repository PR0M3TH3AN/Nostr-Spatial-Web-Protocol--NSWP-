import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { roomFace, roomRows, roomSide, roomSlots, roomSpan, roomStride, roomSun, type RoomJob, type RoomLamp, type RoomXYZ } from "./room-depth.js";

declare const __lightVersion:string;

// The original surface, before the roof and contact offsets. Use the view
// delta to identify the corresponding bulb even with a fire in the light
// list, the rig translated, or the whole model turned on the table.
export const roomLightPars = `
uniform highp sampler2D fgRoomDepth;
uniform mat4 fgRoomInverse;
uniform vec4 fgRoomBulbs[${roomSlots}];
uniform vec3 fgRoomU,fgRoomV,fgRoomAxis,fgRoomCentre;
uniform bool fgRoomOn,fgRoomDay;
float fgRoomSeen(ivec2 at, float distanceM) {
  vec2 bytes=texelFetch(fgRoomDepth,at,0).rg;
  return step(distanceM-.008,dot(bytes,vec2(256.,1.))*(255./512.));
}
float fgRoomSun(vec3 p) {
  vec3 t=vec3(dot(fgRoomU,p),dot(fgRoomV,p),dot(fgRoomAxis,p))-fgRoomCentre;
  vec2 uv=(t.xy/${roomSpan}.+.5)*${roomSide}.-.5;
  if(any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(${roomSide-1}.))) || abs(t.z)>60.)return 0.;
  ivec2 k=ivec2(uv);
  vec2 a=fract(uv);
  float z=64.-t.z;
  float seen=mix(mix(fgRoomSeen(k,z),fgRoomSeen(k+ivec2(1,0),z),a.x),
                 mix(fgRoomSeen(k+ivec2(0,1),z),fgRoomSeen(k+ivec2(1,1),z),a.x),a.y);
  return seen*(1.-smoothstep(.43,.5,max(abs(t.x),abs(t.y))/${roomSpan}.));
}
float fgRoomLamp(vec3 p,vec3 deltaView) {
  vec3 delta=mat3(fgRoomInverse)*(vec4(deltaView,0.)*viewMatrix).xyz;
  vec3 bulb=p-delta;
  for(int slot=0;slot<${roomSlots};slot++){
    vec4 source=fgRoomBulbs[slot];
    vec3 error=source.xyz-bulb;
    if(source.w==0. || dot(error,error)>.000001)continue;
    if(source.w<0.)return 0.;
    vec3 d=p-source.xyz;
    vec3 a=abs(d);
    int face;
    vec3 ray;
    if(a.x>=max(a.y,a.z)){face=0;ray=d.xyz;}
    else if(a.y>=a.z){face=2;ray=d.yzx;}
    else {face=4;ray=d.zxy;}
    if(ray.x<0.)face++;
    float depth=max(abs(ray.x),.00001);
    ivec2 cell=ivec2(clamp((ray.yz/depth+1.)*${roomFace/2}.,0.,${roomFace-1}.));
    return fgRoomSeen(ivec2(face*${roomFace},${roomSide}+slot*${roomFace})+cell,depth);
  }
  return 1.;
}
`;

export function roomLightChunk(lights:string) {
  const point="getPointLightInfo( pointLight, geometryPosition, directLight );";
  if (!lights.includes(point)) throw Error("The lamp shader has changed.");
  return lights.replace(point,point+`
    if(fgRoomOn)directLight.color*=fgRoomLamp(fgRoomP,geometryPosition-pointLight.position);`);
}

type RoomReply = { room:number; pixels:Uint8Array };

function roomSameLamp(a: RoomLamp | undefined, b: RoomLamp) {
  return a && a[0]===b[0] && a[1]===b[1] && a[2]===b[2] && a[3]===b[3];
}

export class RoomLight {
  private active=false;
  get enabled(){ return this.active; }
  set enabled(on:boolean) {
    this.active=on;
    if(!on){this.release();this.failed=false;}
  }
  failed=false;
  readonly uniforms={
    fgRoomOn:{value:false}, fgRoomDay:{value:false},
    fgRoomDepth:{value:null as T.DataTexture|null},
    fgRoomInverse:{value:new T.Matrix4()},
    fgRoomU:{value:new T.Vector3()}, fgRoomV:{value:new T.Vector3()}, fgRoomAxis:{value:new T.Vector3()}, fgRoomCentre:{value:new T.Vector3()},
    fgRoomBulbs:{value:Array.from({length:roomSlots},()=>new T.Vector4(0,0,0,0))},
  };
  private worker?:Worker;
  private revision=-1;
  private sequence=0;
  private gathering?:Float32Array;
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
  get ready(){ return !!this.live && this.wanted===this.live && this.uniforms.fgRoomOn.value; }

  private release(){
    this.worker?.terminate();
    this.worker=undefined;
    this.uniforms.fgRoomOn.value=this.uniforms.fgRoomDay.value=false;
    this.gateList=undefined;
    this.uniforms.fgRoomDepth.value?.dispose();
    this.uniforms.fgRoomDepth.value=null;
    this.pending=this.reply=this.live=this.wanted=this.gathering=undefined;
    this.revision=-1;
  }

  private submit(request:RoomJob) {
    try {
      if (!this.worker) {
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
      }
      this.pending=request;
      this.worker.postMessage(request,request.boxes?[request.boxes.buffer]:[]);
    } catch { this.release();this.failed=true; }
  }

  private install(request:RoomJob,pixels:Uint8Array){
    const u=this.uniforms, sun=request.sun;
    if(pixels.length!==2*roomSide*roomRows){this.release();this.failed=true;return;}
    const map=u.fgRoomDepth.value??=new T.DataTexture(pixels,roomSide,roomRows,T.RGFormat);
    map.image.data=pixels;
    map.needsUpdate=true;
    if(sun){
      u.fgRoomU.value.fromArray(sun.u);
      u.fgRoomV.value.fromArray(sun.v);
      u.fgRoomAxis.value.fromArray(sun.axis);
      u.fgRoomCentre.value.fromArray(sun.centre);
    }
    this.live=request;
  }

  // A changed layout is copied in small slices. No scene walk, recipe
  // cloning, worker creation or texture allocation on the opening path.
  render(b:Blockout,fx:Workshop,eye:T.Vector3,model:T.Group) {
    const u=this.uniforms, sources=b.coatings.shade.contacts.sources;
    if(!this.enabled || !sources.length || b.state.atmosphere?.space){
      if(this.worker || this.gathering)this.release();
      this.failed=false;
      return;
    }
    if(this.failed)return;
    if(this.revision!==b.structureRevision){
      this.revision=b.structureRevision;
      this.gathering=new Float32Array(sources.length*roomStride);
      this.cursor=0;
      // Leave the displayed texture in place until its replacement is
      // complete. Invalidate readiness even if collection takes a frame.
      this.wanted=undefined;
    }
    const boxes=this.gathering;
    if(boxes){
      const until=performance.now()+.55;
      while(this.cursor<sources.length){
        const {p,half,cos,sin}=sources[this.cursor], i=this.cursor++*roomStride;
        p.toArray(boxes,i);
        half.toArray(boxes,i+3);
        boxes[i+6]=cos;
        boxes[i+7]=sin;
        if(!(this.cursor%64) && performance.now()>until)return;
      }
    }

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
      if(!roomSameLamp(last?.lamps[i],a))moved=true;
    }
    const light=b.roomSun;
    const axis=this.aim.copy(light.position).sub(light.target.position).normalize();
    const sun=axis.y>0 && light.intensity>0 && b.hasRoof ?
      roomSun(axis.toArray(this.axis),eye.toArray(this.eye),last?.sun) : undefined;
    if(!last || moved || sun!==last.sun || this.gates!==last.gates){
      const lamps=this.lamps.slice(0,lights.length).map((a):RoomLamp=>[...a]);
      this.wanted={room:++this.sequence,boxes,gates:this.gates,lamps,sun};
    }
    const wanted=this.wanted!;
    if(this.pending && this.reply){
      if(this.pending===wanted)this.install(this.pending,this.reply.pixels);
      this.pending=this.reply=undefined;
      if(this.failed)return;
    }
    if(!this.pending && this.live!==wanted){
      this.gathering=undefined;
      this.submit(wanted);
    }
    if(!this.live)return;
    u.fgRoomInverse.value.copy(model.matrixWorld).invert();
    u.fgRoomOn.value=true;
    const before=this.live;
    u.fgRoomDay.value=!!sun && !!before.sun;
    // Keep unchanged lamps lit while the worker catches up. Never use
    // another bulb's depth, or expose an unshadowed lamp for one frame.
    u.fgRoomBulbs.value.forEach((v,i)=>{
      const next=wanted.lamps[i], old=before.lamps[i];
      if(!next?.[3])v.set(0,0,0,0);
      else v.set(next[0],next[1],next[2],roomSameLamp(old,next)?1:-1);
    });
  }
}
