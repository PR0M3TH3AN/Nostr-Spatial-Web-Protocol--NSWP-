import * as T from "three";
import type { WorldKit } from "../../shared/world.js";
import type { Blockout } from "./blockout.js";
import { radians, toPlan } from "./voxel/frame.js";
import type { Studio } from "./voxel/studio.js";

// Weather normally checks only the viewer's head. Clip individual drops under the
// inn as well, including while crossing a threshold between two shelter samples.
// The hall and its adjoining side room each need two uniforms, no new texture or pass.
export function roof(s: Studio) {
  const p=s.signs?.find(v=>v.id===s.ranger?.actor?.station);
  if (!p || s.climate?.kind!=="Rain") return;
  for(const b of s.blocks) {
    if(b.type!=="room"||!b.roof) continue;
    const local=toPlan(b.frame,p.x,p.z,true);
    if (local.x<b.x || local.x>b.x+b.w || local.z<b.z || local.z>b.z+b.d) continue;
    const center=toPlan(b.frame,b.x+b.w/2,b.z+b.d/2), a=radians(b.frame);
    const next=s.blocks.find(r=>r.type==="room"&&r.roof&&r!==b&&!b.frame&&!r.frame&&r.y===b.y&&
      (r.x===b.x+b.w||r.x+r.w===b.x)&&r.z<b.z+b.d&&r.z+r.d>b.z);
    const annex=next?new T.Vector4((next.x+next.w/2)/1000,(next.z+next.d/2)/1000,next.w/2000+.08,next.d/2000+.08):undefined;
    return {annex,ceiling:next?(next.y+next.h)/1000+.4:0,bounds:new T.Vector4(center.x/1000,center.z/1000,b.w/2000+.08,b.d/2000+.08),
      plane:new T.Vector3(Math.cos(a),Math.sin(a),(b.y+b.h)/1000+.4)};
  }
}

export function prepareRain(kit:WorldKit,b:Blockout,s:Studio,offset:number) {
  if(!s.climate || !roof(s) || !kit.controls.theme?.motion) return;
  const batch=()=>kit.scene.getObjectByName("forge-weather") as T.Mesh<T.BufferGeometry,T.ShaderMaterial> | undefined;
  // Allocate the real batch muted and hide it in the same task, while the sky is still clear.
  if(!batch() && !b.state.climate) {
    b.weather.update(kit,0,{...s.climate,sound:0},b,false,offset);
    b.weather.update(kit,0,undefined,b,true,offset);
  }
  const mesh=batch();
  if (!mesh) return;
  const mat=mesh.material;
  if(mat.uniforms.innBounds)return mesh;
  const bounds=new T.Vector4(0,0,-1,-1), plane=new T.Vector3();
  const annex=bounds.clone(), ceiling={value:0};
  const marker="vec4 view=modelViewMatrix*vec4(p,1.);";
  if(!mat.vertexShader.includes(marker))throw Error("The rain shader changed. Check the roof before building.");
  mat.vertexShader="uniform vec4 innBounds; uniform vec3 innPlane; uniform vec4 annex; uniform float annexTop;\n"+mat.vertexShader.replace(marker,`
     vec2 delta=p.xz-innBounds.xy;
     vec2 room=vec2(dot(delta,innPlane.xy),dot(delta,vec2(-innPlane.y,innPlane.x)));
     if(p.y+groundOffset<innPlane.z && all(lessThan(abs(room),innBounds.zw))) fade=0.;
     if(p.y+groundOffset<annexTop && all(lessThan(abs(p.xz-annex.xy),annex.zw))) fade=0.;
     ${marker}`);
  mat.uniforms.innBounds={value:bounds};
  mat.uniforms.annex={value:annex};
  mat.uniforms.annexTop=ceiling;
  mat.uniforms.innPlane={value:plane};
  mat.needsUpdate=true;
  let last:Studio|undefined;
  const before=mesh.onBeforeRender;
  mesh.onBeforeRender=function(...args){
    before.apply(this,args);
    if (last===b.state)return;
    const r=roof(last=b.state);
    if(r?.annex){annex.copy(r.annex);ceiling.value=r.ceiling;}
    else annex.set(0,0,-1,-1);
    if(r){ bounds.copy(r.bounds); plane.copy(r.plane); }
    else bounds.set(0,0,-1,-1);
  };
  return mesh;
}
