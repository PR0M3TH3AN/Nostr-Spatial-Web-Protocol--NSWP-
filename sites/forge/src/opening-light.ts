import * as T from "three";
import type { Blockout } from "./blockout.js";
import { flicker } from "./effect-births.js";
import type { FullEffect } from "./effect-style.js";
import type { FireEnvelope } from "./light-lod.js";
import type { Site } from "./fx-data.js";

// The finished light has every gate shut. Project only the light that
// crosses the missing leaf. Keep it off the already full wall program.
// Coordinates are model metres. The second ray endpoint is in the leaf's
// original plane, which makes changing a sliding door two uniform values.
export interface Aperture {
  at:T.Vector3; right:T.Vector3; normal:T.Vector3; w:number; h:number;
  gate?:T.Object3D;
}
type Emitter={id:number;point:T.Vector3;style:FullEffect;site:Site;bright?:boolean};
type Source={at:T.Vector3;color:T.Color;power:number;range:number};
function lamps(b:Blockout,a:Aperture) {
  const best:[Source?,Source?]=[], scores=[0,0], v=new T.Vector3();
  b.roomFixtures.forEach((l,i)=>{
    const point=b.roomPoints[i];
    if(!point?.visible || !l.power)return;
    const at=point.position, range=l.range*.001;
    v.subVectors(at,a.at);
    const d=v.length(),z=v.dot(a.normal),side=z>0?1:0;
    if(Math.abs(z)<.14 || d>=range || (!a.gate && z>0))return;
    const score=l.power/(1+d*d);
    if(score<=scores[side] || b.obstructed(at,a.at))return;
    scores[side]=score;
    best[side]={at,color:new T.Color(l.color),power:l.power,range};
  });
  return best;
}

export function gateOpening(s:Site,gate:T.Object3D):Aperture{
  const angle=s.yaw*Math.PI/180, c=Math.cos(angle),d=Math.sin(angle);
  return {at:new T.Vector3(s.x,s.y,s.z).multiplyScalar(.001),right:new T.Vector3(c,0,-d),
    normal:new T.Vector3(d,0,c),w:s.w*.001,h:s.h*.001,gate};
}

// Sample existing horizontal receivers only. Never create a floating quad
// over a stairwell. Amortize visibility tests over successive frames.
export function* openingPatch(b:Blockout,a:Aperture,fire?:Source) {
  const lights=fire ? (fire.at.clone().sub(a.at).dot(a.normal)>0 ? [undefined,fire] : [fire]) : lamps(b,a), {parts,plans}=b.roomGeometry;
  const sun=b.roomSun, toward=sun.position.clone().sub(sun.target.position).normalize();
  const positions:number[]=[], rays:number[]=[], colors:number[]=[], indices:number[]=[];
  const p=new T.Vector3(), q=new T.Vector3(), v=new T.Vector3(), delta=new T.Vector3(), color=new T.Color();
  const box=new T.Box3(), window= !a.gate;
  const bottom=a.at.y-a.h/2;
  if(!fire && window && (b.roomLamps.length || b.coatings.shade.rooms.place.hasOutsideLight || !lights.length))return;
  let budget=0;
  for(const part of parts) {
    if(!part.floor || part.detail || part.ramp || part.sliding)continue;
    const {matrix,inverse}=plans[part.index];
    if(Math.abs(matrix.elements[5]-1)>.00001)continue;
    box.copy(part.box).applyMatrix4(matrix);
    if(box.max.y>bottom+.18 || box.max.y<bottom-2.6 || box.distanceToPoint(a.at)>6)continue;
    const centre=q.copy(a.at).applyMatrix4(inverse);
    const loX=Math.max(centre.x-5,part.box.min.x),hiX=Math.min(centre.x+5,part.box.max.x);
    const loZ=Math.max(centre.z-5,part.box.min.z),hiZ=Math.min(centre.z+5,part.box.max.z);
    if(loX>=hiX || loZ>=hiZ)continue;
    const nx=Math.ceil((hiX-loX)/.22),nz=Math.ceil((hiZ-loZ)/.22);
    for(const mode of [0,1,2]) {
      if(mode===0 && !lights.length || mode!==0 && (window || fire) || mode===2 && (toward.y<.02 || sun.intensity<=0))continue;
      const start=positions.length/3;
      if(start+(nx+1)*(nz+1)>12000)break;
      for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
        if(++budget===96){budget=0;yield;}
        p.set(loX+(hiX-loX)*ix/nx,part.box.max.y,loZ+(hiZ-loZ)*iz/nz).applyMatrix4(matrix);
        const i=positions.length/3;
        positions.push(p.x,p.y,p.z);
        p.y+=.025;
        const z=v.subVectors(p,a.at).dot(a.normal);
        let gain=0;
        color.setRGB(0,0,0);
        if(mode===0) {
          const l=lights[z>0?0:1];
          if(l){
            const d=delta.subVectors(l.at,p).length();
            if(d<l.range && delta.y>0 && Math.abs(z)>.01){
              q.copy(p).addScaledVector(delta,-z/delta.dot(a.normal));
              const fall=1-(d/l.range)**4;
              gain=l.power*fall*fall*delta.y/(Math.PI*d*d*d);
              color.copy(l.color);
            }
          }
        } else if(mode===1){
          // Broad sky enters through the upper half of an exposed opening.
          q.copy(a.at);q.y+=a.h*.24;
          delta.subVectors(q,p);
          const d=delta.length();
          if(d>.12 && delta.y>0 && Math.abs(z)>.04){
            gain=Math.min(.7,a.w*a.h*Math.abs(z)*delta.y/(Math.PI*d**4));
            color.copy(b.roomFill.color);
            delta.multiplyScalar(1+10/d);
          }
        } else if(z*toward.dot(a.normal)<0) {
          q.copy(p).addScaledVector(toward,-z/toward.dot(a.normal));
          gain=toward.y;
          color.copy(sun.color);
          delta.copy(toward).multiplyScalar(45);
        }
        const x=v.subVectors(q,a.at).dot(a.right),y=q.y-a.at.y;
        if(gain>0 && (Math.abs(x)>a.w*.5 || Math.abs(y)>a.h*.5 ||
            b.obstructed(p,delta.add(p))))gain=0;
        // Outside surfaces already receive the sun and sky. Only permit
        // incoming daylight on the indoor side of the baked wall.
        if(gain>0 && !fire) {
          const inside=b.coatings.shade.rooms.place.finishedAt(p);
          if(mode!==0 ? !inside : !inside && (window && b.coatings.shade.rooms.place.hasOutsideLight || b.roomLamps.length))gain=0;
          if(window && inside)gain=0;
        }
        rays.push(x,y,mode);
        colors.push(color.r*gain,color.g*gain,color.b*gain);
        if(ix && iz) {
          const j=i-nx-1;
          if([i,i-1,j,j-1].some(k=>colors[3*k]+colors[3*k+1]+colors[3*k+2]>.0001))
            indices.push(j-1,i-1,j,j,i-1,i);
        }
      }
    }
  }
  if(!indices.length)return;
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  for(const [name,data] of [["position",positions],["light",colors],["aperture",rays]] as const)
    g.setAttribute(name,new T.Float32BufferAttribute(data,3));
  return g;
}

export function openingMesh(a:Aperture,geometry:T.BufferGeometry) {
  const material=new T.ShaderMaterial({
    uniforms:{size:{value:new T.Vector2(a.w*.5,a.h*.5)}, shift:{value:new T.Vector2()}, gain:{value:new T.Vector3()}},
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-3,
    blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,toneMapped:false,
    vertexShader:`
      attribute vec3 light,aperture;
      uniform vec2 size,shift;
      uniform vec3 gain;
      varying vec3 extra;
      void main(){
        vec2 d=abs(aperture.xy-shift)-size;
        float open=smoothstep(-.035,.065,max(d.x,d.y));
        float k=aperture.z<.5?gain.x:aperture.z<1.5?gain.y:gain.z;
        extra=min(vec3(.93),light*(open*k));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 extra;void main(){gl_FragColor=vec4(extra,0.);}`,
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name="forge-opening-light";
  mesh.userData.nswpNoHit=true;
  mesh.renderOrder=3;
  mesh.raycast=()=>{};
  return mesh;
}

type Entry={a:Aperture;fire?:Source;emitter?:Emitter;mesh?:ReturnType<typeof openingMesh>;job?:ReturnType<typeof openingPatch>;done?:boolean};
export class OpeningLight {
  visible=false;
  private entries:Entry[]=[];
  private version?:unknown;
  private emitterList?:readonly Emitter[];
  private temp=new T.Vector3();
  constructor(private root:T.Group){}
  clear(){
    for(const {mesh} of this.entries) if(mesh){
      mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();
    }
    this.entries=[];this.version=undefined;this.emitterList=undefined;this.visible=false;
  }
  private setup(b:Blockout,sites:readonly Site[],fixtures:Map<number,T.Object3D>,emitters:readonly Emitter[]){
    this.clear();
    this.version=b.state;
    this.emitterList=emitters;
    sites.forEach((s,i)=>{
      const gate=fixtures.get(i);
      if(s.kind==="Gate" && gate && s.track)this.entries.push({a:gateOpening(s,gate)});
    });
    // Legacy bakes without an outdoor volume omit even the lamp patch
    // outside a static window. Never stack this on a live lamp or a gate.
    if(!emitters.length && (b.roomLamps.length || b.coatings.shade.rooms.place.hasOutsideLight))return;
    for(const room of b.state.blocks){
      if(room.type!=="room" || room.frame || room.sketch)continue;
      for(const o of room.openings??[]){
        if(typeof o.wall!=="string" || this.entries.length>=32)continue;
        const x=o.wall.endsWith("X"),sign=o.wall.startsWith("+")?1:-1;
        const normal=new T.Vector3(x?sign:0,0,x?0:sign),right=new T.Vector3(x?0:1,0,x?1:0);
        const at=new T.Vector3(room.x+room.w/2,room.y+o.sill+o.height/2,room.z+room.d/2)
          .addScaledVector(normal,((x?room.w:room.d)-room.thickness)/2).addScaledVector(right,o.offset).multiplyScalar(.001);
        if(!this.entries.some(e=>e.a.gate && e.a.at.distanceTo(at)<1.2))
          this.entries.push({a:{at,right,normal,w:o.width*.001,h:o.height*.001}});
      }
    }
    // Fire already lights the world directly when chosen by sampleHeat.
    // Cache a separate masked fallback for a fixed emitter around a corner.
    for(const {a} of this.entries.slice()){
      let best=0, entry:Entry|undefined;
      for(const e of emitters) {
        const l=e.style.light;
        if(!l?.power || e.site.kind!=="Emitter" || e.site.track || e.site.support || e.site.mode!=="Loop")continue;
        const at=e.point.clone();at.y+=l.height/100;
        const range=l.reach/10,power=l.power/10,d2=a.at.distanceToSquared(at);
        if(d2>=range*range || power/(1+d2)<=best || b.obstructed(at,a.at))continue;
        best=power/(1+d2);
        entry={a,emitter:e,fire:{at,range,color:new T.Color(l.tint),power}};
      }
      if(entry)this.entries.push(entry);
    }
  }
  frame(b:Blockout,sites:readonly Site[],fixtures:Map<number,T.Object3D>,eye:T.Vector3,
      emitters:readonly Emitter[]=empty,live?:Pick<FireEnvelope,"owner"|"gain">,seconds=0,fireGain=1,enabled=true){
    this.visible=false;
    const rooms=b.coatings.shade.rooms;
    if(!enabled || !rooms.place.ready || !rooms.uniforms.fgRoomOn.value){
      if(this.version)this.clear();
      return;
    }
    if(this.version!==b.state || emitters!==this.emitterList)this.setup(b,sites,fixtures,emitters);
    let worked=false;
    for(const e of this.entries){
      const {a}=e, away=eye.distanceToSquared(a.at);
      const moved=a.gate ? this.temp.subVectors(a.gate.position,a.at) : this.temp.set(0,0,0);
      const x=a.gate ? moved.dot(a.right):a.w*2,y=moved.y;
      // Crossfade with the actual point light, including its old owner
      // while that light is fading out during a handoff.
      const spill=e.emitter && live?.owner===e.emitter.id ? 1-live.gain : 1;
      const visible=(!e.emitter || e.emitter.bright && fireGain*spill>0) && away<196 && (!a.gate || Math.abs(x)+Math.abs(y)>.002);
      if(!e.done && !worked && away<144 && (visible || away<64)){
        e.job??=openingPatch(b,a,e.fire);
        worked=true;
        const progress=e.job.next();
        if(progress.done) {
          e.done=true;
          if(progress.value)this.root.add(e.mesh=openingMesh(a,progress.value));
          e.job=undefined;
        }
      }
      if(!e.mesh)continue;
      e.mesh.visible=!!visible;
      if(visible) {
        this.visible=true;
        const u=e.mesh.material.uniforms;
        u.shift.value.set(x,y);
        const gain=rooms.uniforms.fgRoomFade.value*(1-T.MathUtils.smoothstep(away,121,196));
        if(e.emitter)u.gain.value.set(2.3*fireGain*spill*gain*flicker(e.emitter.style.light!,seconds),0,0);
        else u.gain.value.set(2.3,b.roomFill.intensity*.65,b.roomSun.visible?b.roomSun.intensity*.65:0).multiplyScalar(gain);
      }
    }
  }
}

const empty: readonly Emitter[]=[];
