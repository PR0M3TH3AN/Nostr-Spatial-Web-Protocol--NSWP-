import * as T from "three";
import {finishMirrorFace} from "./mirror-depth.js";
import {mirrorOn,mirrorThings,surroundInputs} from "./mirror-light.js";
import {surfaceShader} from "./surround-light.js";
import { without } from "./light-programs.js";
import type { Site } from "./fx-data.js";

import { RoomCapture,roomCaptureUniforms,roomProjection } from "./room-capture.js";
import type { Blockout } from "./blockout.js";

function roomShader(auto:boolean){
 if(mirrorThings)return surfaceShader(auto,roomProjection);
 return `
 uniform samplerCube roomCube;
 ${auto?roomProjection:""}
 uniform mat4 roomInverse;
 uniform vec3 roomCentre,roomExtent;
 ${without("noMirrors","const bool roomReady=false;","uniform bool roomReady;")} vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky,vec3 fallback){
   if(!roomReady${auto?" && !roomAuto":""})return sky;
   vec3 eyeWorld=cameraPosition-(vec4(eyeVec,0.)*viewMatrix).xyz;
   vec3 p=(roomInverse*vec4(eyeWorld,1.)).xyz;
   vec3 dir=reflect(-normalize(eyeVec),norm);
   vec3 ray=mat3(roomInverse)*(vec4(dir,0.)*viewMatrix).xyz;
   ${auto?"if(roomAuto)return roomSample(p,ray,clamp(rough,0.,1.)*6.,sky,fallback);":""}
   vec3 offset=p-roomCentre;
   // Judged 1 cm off the surface. The zone often ends right in a wall's face, and there rounding alone would
   // say inside for one pixel and outside for the next: stripes that jump as the eye moves. It is a centimeter of
   // the level, also on a map that is zoomed out. The air's shimmer has no normal and is judged where it is.
   vec3 off=mat3(roomInverse)*(vec4(norm,0.)*viewMatrix).xyz;
   if(any(greaterThan(abs(offset+off*(.01/max(length(off),.00001))),roomExtent)))return sky;
   offset=clamp(offset,-roomExtent,roomExtent);
   vec3 edge=(roomExtent-sign(ray)*offset)/max(abs(ray),vec3(.00001));
   vec3 hit=offset+ray*min(edge.x,min(edge.y,edge.z));
   return textureLod(roomCube,hit,clamp(rough*5.,0.,5.)).rgb;
 }
 vec3 localReflection(vec3 eyeVec,vec3 norm,float rough,vec3 sky){
   return localReflection(eyeVec,norm,rough,sky,sky);
 }`;}
export const reflectionGLSL=roomShader(true);
export const roomGroundGLSL=roomShader(false);

function capture(s: Site) {
  const target = new T.WebGLCubeRenderTarget(128, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: false });
  const camera = new T.CubeCamera(0.05, 65, target);
  camera.coordinateSystem = T.WebGLCoordinateSystem;
  camera.updateCoordinateSystem();
  camera.position.set(s.x, s.y, s.z).multiplyScalar(0.001);
  camera.updateMatrixWorld();
  return { target, camera, face: 0 };
}
// Explicit allowlist, in model space. Capture never enters the visitor's scene or kit render hooks.
export class LocalReflection {
  readonly outside=mirrorOn?surroundInputs():undefined;
  readonly uniforms = {
    ...this.outside,
    ...roomCaptureUniforms(),
    roomCube: { value: null as T.Texture | null },
    roomInverse: { value: new T.Matrix4() },
    roomCentre: { value: new T.Vector3() },
    roomExtent: { value: new T.Vector3() },
    roomReady: { value: false },
  };
  private live?: T.WebGLCubeRenderTarget;
  private job?: ReturnType<typeof capture>;
  private site?: Site;
  private wait = -1;
  private scene = new T.Scene();
  private fill = new T.HemisphereLight(0xfff7e0, 0x8a8279, 1.8);
  private key = new T.DirectionalLight(0xffefcb, 1.5);
  completed = 0;
  faces = 0;
  error = false;
  constructor() {
    this.scene.matrixWorldAutoUpdate = false;
    this.key.position.set(4, 6, 3);
    this.scene.add(this.fill, this.key);
  }
  auto?:RoomCapture;
  /** Whether the walls' programs show reflections yet, and whom to tell when one is placed or taken away (coating-shader.ts). */
  carried=()=>true;
  switched=()=>{};
  /** One that somebody placed, as against a room's own. */
  get placed(){return !!this.site;}
  endRoom(){
    if(!this.auto)return;
    this.auto.dispose();
    this.auto=undefined;
    this.uniforms.roomCube.value=this.live?.texture??null;
    this.uniforms.roomReady.value=!!this.live;
  }
  room(renderer:T.WebGLRenderer,model:T.Group,b:Blockout,dt:number,objects:()=>T.Object3D[]){
    const job=b.coatings.shade.rooms.reflectionJob;
    if((job && !job.interior) || b.state.atmosphere?.space || !b.coatings.shade.contacts.sources.length){
      this.endRoom();return;
    }
    if(!job&&!this.auto)return;
    // The picture is taken once the walls can show it, and then comes up gently.
    if(!this.carried())return;
    // Neither kind of room capture may bake the outside reflection back in.
    const open=this.outside?.bankOpen,prior=open?.value;
    if(open)open.value=false;
    try{(this.auto??=new RoomCapture(this.uniforms)).step(renderer,b,model,job,dt,objects);}
    finally{if(open)open.value=!!prior;}
    if(this.uniforms.roomAuto.value)this.uniforms.roomReady.value=false;
  }
  schedule(site?: Site, reset = false) {
    if(reset)this.endRoom();
    this.job?.target.dispose();
    this.job = undefined;
    this.site = site;
    this.switched();
    this.wait = site?.kind ? 0.45 : -1;
    this.error = false;
    if (!site || reset) {
      this.live?.dispose();
      this.live = undefined;
      this.uniforms.roomReady.value = false;
      if(!this.uniforms.roomAuto.value)this.uniforms.roomCube.value = null;
    }
  }
  get hasSite() { return !!this.site; }
  get status() {
    return this.error
      ? "Sky fallback"
      : this.job
        ? "Face " + (this.job.face + 1) + " / 6"
        : this.wait >= 0
          ? "Queued"
          : this.live
            ? "Baked"
            : "Sky";
  }
  step(renderer: T.WebGLRenderer, model: T.Group, dt: number, objects: () => T.Object3D[], sky: number | T.Color) {
    if (!this.site) return;
    const u = this.uniforms;
    model.updateWorldMatrix(true, false);
    u.roomInverse.value.copy(model.matrixWorld).invert();
    if (this.wait < 0 || (this.wait -= dt) > 0) return;
    this.wait = 0;
    const target = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      level = renderer.getActiveMipmapLevel();
    const xr = renderer.xr.enabled,
      shadows = renderer.shadowMap.enabled;
    const ready = u.roomReady.value,open=this.outside?.bankOpen,prior=open?.value;
    if(open)open.value=false;
    const restore: T.Object3D[] = [];
    try {
      const j = (this.job ??= capture(this.site));
      this.key.updateMatrixWorld();
      this.scene.background = new T.Color(sky);
      this.fill.intensity = 0.5 + this.scene.background.g * 1.6;
      this.key.intensity = 0.3 + this.scene.background.r * 1.7;
      // Borrow only direct children without reparenting or copying GPU buffers.
      for (const m of objects()) {
        if (m.matrixAutoUpdate) m.updateMatrix();
        m.matrixWorld.copy(m.matrix);
        this.scene.children.push(m);
        restore.push(m);
      }
      renderer.xr.enabled = false;
      renderer.shadowMap.enabled = false;
      u.roomReady.value = false;
      j.target.texture.generateMipmaps = j.face === 5;
      renderer.setRenderTarget(j.target, j.face);
      renderer.clear();
      renderer.render(this.scene, j.camera.children[j.face] as T.Camera);
      finishMirrorFace(renderer,j.target,j.face);
      this.faces++;
      if (++j.face === 6) {
        const s = this.site;
        u.roomCentre.value.copy(j.camera.position);
        u.roomExtent.value.set(s.w, s.h, s.d).multiplyScalar(0.0005);
        this.completed++;
        this.live?.dispose();
        this.live = j.target;
        u.roomCube.value = j.target.texture;
        this.wait = -1;
        this.job = undefined;
      }
    } catch {
      this.error = true;
      this.job?.target.dispose();
      this.job = undefined;
      this.wait = -1;
    } finally {
      this.scene.children.length -= restore.length;
      for (const m of restore) m.updateMatrixWorld(true);
      renderer.setRenderTarget(target, face, level);
      renderer.xr.enabled = xr;
      renderer.shadowMap.enabled = shadows;
      u.roomReady.value = ready || !!this.live;
      if(open)open.value=!!prior;
    }
  }
}
