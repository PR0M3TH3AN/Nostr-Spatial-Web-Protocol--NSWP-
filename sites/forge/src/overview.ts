import {toPlan,radians} from "./voxel/frame.js";
import type {Block} from "./voxel/studio.js";
import {bedroom,deck,cellar} from "./voxel/storeys.js";
import * as THREE from "three";

const up = new THREE.Vector3(0, 1, 0);
const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
export const clampScale = (s: number, side=64) => THREE.MathUtils.clamp(s, 0.006*64/side, 1);

// Three gives the XR array camera a world matrix that includes the player rig,
// but the camera itself has no parent. Its getters recompute that matrix from
// the headset-local pose, losing the rig translation and heading.
export function cameraPose(camera: THREE.Camera, position: THREE.Vector3, rotation: THREE.Quaternion) {
  if (camera instanceof THREE.ArrayCamera) {
    position.setFromMatrixPosition(camera.matrixWorld);
    rotation.setFromRotationMatrix(camera.matrixWorld);
  } else {
    camera.getWorldPosition(position);
    camera.getWorldQuaternion(rotation);
  }
}

const side = new THREE.Vector3(), about = new THREE.Quaternion();
/** Which way on the map is right on the screen. */
export function screenRight(camera: THREE.Camera, model: THREE.Object3D) {
  cameraPose(camera, side, about);
  side.set(1, 0, 0).applyQuaternion(about).applyQuaternion(model.getWorldQuaternion(about).invert());
  return { x: side.x, z: side.z };
}

/** How near the camera comes to what is under the pointer, in the world's metres. */
export const CLOSEST=.15;
/** Where the map rests before the camera, in metres of the room. */
const REST=2;
/** From above, a map stops short of its own horizon. The larger it is shown, the further one may look along the ground and up from under it. */
const flattest=(scale:number)=>Math.PI*(.42+.5*THREE.MathUtils.smoothstep(scale,.04,.5));

/** Move the model around a fixed point in its own coordinates. No edits, jobs or camera transforms. */
export class Overview {
  side=64;
  relief=0;
  active = false;
  landing = false;
  private mask = 0;
  private arrival = -1;
  private readonly start = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private pitch=0;
  private screenRight=new THREE.Vector3();
  get inclination(){return this.pitch;}
  /** How a chosen thing is looked at first: as the map stands, but a map seen from straight above is tipped a little. */
  get frames(){return this.pitch<.5?.8:this.pitch;}
  // Tip the tabletop towards the viewer about its own centre. A second tap
  // levels it even after a two-hand turn. Never move the viewer's camera.
  tiltTable() {
    if (!this.active) return;
    this.stopArrival();
    const m = this.model;
    const pivot = m.localToWorld(new THREE.Vector3(0, 4, 0));
    if (!this.pitch) {
      this.screenRight.set(1,0,0).applyQuaternion(m.quaternion);
    } else {
      const normal = new THREE.Vector3(0,1,0).applyQuaternion(m.quaternion);
      this.screenRight.crossVectors(up, normal).normalize();
    }
    const next = this.pitch ? 0 : Math.PI / 5;
    m.rotateOnWorldAxis(this.screenRight, next - this.pitch);
    this.pitch = next;
    this.place(this.local.set(0,4,0), pivot, m.scale.x);
    this.reset();
    m.updateMatrixWorld();
  }
  // Orbit the model, never the visitor. Keep the point below the cursor fixed.
  orbit(anchor:THREE.Vector3,turn:number,tiltBy:number){
    if(!this.active)return;
    // What was reached close by isn't taken back by going away from it.
    const next=THREE.MathUtils.clamp(this.pitch+tiltBy,0,Math.max(this.pitch,flattest(this.model.scale.x)));
    const m=this.model;
    m.worldToLocal(this.local.copy(anchor));
    m.rotateOnWorldAxis(this.screenRight,this.pitch-next);
    m.rotateY(turn);
    this.pitch=next;
    this.place(this.local,anchor,m.scale.x);
    m.updateMatrixWorld();
  }
  /**
   * How large things look, as a scale: the map's own while it is smaller than life, and further on how much nearer the camera
   * came. A brush keeps its size in the hand by it.
   */
  grain=1;
  /** One step of the wheel or of a pinch: what is at `at` looks larger by `ratio`, wherever one began. Answers how far it is then. */
  approach(eye:THREE.Vector3,at:THREE.Vector3,ratio:number){
    const s=this.model.scale.x,d=eye.distanceTo(at);
    if(!this.active||!(d>1e-6)||!(ratio>0))return d;
    let scale=s,far=d;
    if(ratio>1){
      const step=Math.min(ratio,Math.max(1,d/s/CLOSEST)),larger=Math.min(step,1/s);
      scale=s*larger;
      far=d*larger/step;
      // Enlarging the world round the eye changes nothing to see, but keeps what is near from being cut off.
      if(scale<1&&far<.5){const more=Math.min(1/scale,.5/far);scale*=more;far*=more;}
    }else{
      const back=s<1?1:Math.min(1/ratio,Math.max(1,REST/d));
      far=d*back;
      scale=clampScale(s*ratio*back,this.side);
    }
    this.grain*=scale/far/(s/d);
    this.model.worldToLocal(this.local.copy(at));
    this.place(this.local,this.middle.copy(at).sub(eye).multiplyScalar(far/d).add(eye),scale);
    this.model.updateMatrixWorld();
    return far;
  }
  /** Brings a place of the map before the camera, so that `size` metres round it fit the view, seen from this high up, or from a part of the way. */
  frame(camera:THREE.Camera,at:THREE.Vector3,size:number,pitch=this.frames,part=1){
    if(!this.active)return;
    this.reset();
    const p=camera.projectionMatrix.elements,eye=new THREE.Vector3(),q=new THREE.Quaternion();
    cameraPose(camera,eye,q);
    const far=Math.max(CLOSEST*2,size*Math.max(p[0],p[5])*.8*part),scale=clampScale(REST/far,this.side),away=far*scale;
    const spot=new THREE.Vector3(0,0,-away).applyQuaternion(q).add(eye);
    if(this.pitch!==pitch){this.model.rotateOnWorldAxis(this.screenRight,this.pitch-pitch);this.pitch=pitch;}
    this.place(this.local.copy(at),spot,scale);
    this.grain=scale*REST/away;
    this.model.updateMatrixWorld();
  }
  /** The view as it stands, to go back to when a step would end inside something. */
  keep(){
    const m=this.model,at=m.position.clone(),turn=m.quaternion.clone(),scale=m.scale.x,{pitch,grain}=this;
    return()=>{m.position.copy(at);m.quaternion.copy(turn);m.scale.setScalar(scale);this.pitch=pitch;this.grain=grain;m.updateMatrixWorld();};
  }
  /** Shows the map this large, with one point of it staying where it is before them, or standing where another one (`over`) is now. */
  zoom(x: number, y: number, z: number, scale: number, over: readonly [number, number, number] = [x, y, z]) {
    if (!this.active) return;
    this.reset();
    this.place(this.local.set(x, y, z), this.model.localToWorld(this.middle.set(...over)), scale);
    this.grain = this.model.scale.x;
    this.model.updateMatrixWorld();
  }
  private readonly middle = new THREE.Vector3();
  private readonly local = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly tmp = new THREE.Vector3();
  private span = 0;
  private angle = 0;
  private scale = 1;

  constructor(private model: THREE.Group) {}
  /** The scale a flat map of 64 m is shown at here: what the first brush is measured by. */
  small = .017;
  fit(camera: THREE.Camera, xr: boolean, head?: THREE.Vector3) {
    this.reset();
    this.active = true;
    const m = this.model;
    this.small = xr ? .017 : 3.24 / (64 * Math.max(1.24*camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]));
    this.arrival = -1;
    cameraPose(camera, m.position, m.quaternion);
    this.pitch=0;
    this.screenRight.set(1,0,0).applyQuaternion(m.quaternion);
    if (xr) {
      // Keep the table anchored to the kit's head, independent of eye separation.
      if (head) m.position.copy(head);
      const forward = this.tmp.set(0, 0, -1).applyQuaternion(m.quaternion).setY(0);
      if (forward.lengthSq() < 0.01) forward.set(0, 0, -1);
      m.position.addScaledVector(forward.normalize(), 0.86);
      m.position.y -= 0.55;
      m.quaternion.setFromAxisAngle(up, Math.atan2(-forward.x, -forward.z));
      m.scale.setScalar(Math.min(0.017*64/this.side,.45/Math.max(1,this.relief)));
    } else {
      m.position.add(this.tmp.set(0, 0, -2).applyQuaternion(m.quaternion));
      m.quaternion.multiply(tilt);
      const p = camera.projectionMatrix.elements;
      // Reserve depth for the highest visible summit in a top-down fit.
      const datumScale=3.24 / (this.side * Math.max(1.24*p[0], p[5]));
      m.scale.setScalar(clampScale(datumScale/(1+.5*this.relief*datumScale),this.side));
    }
    m.position.add(this.tmp.set(0, -4 * m.scale.x, 0).applyQuaternion(m.quaternion));
    this.grain = m.scale.x;
    m.updateMatrixWorld();
  }
  frameBuilding(camera:THREE.Camera,b:TableBounds,xr:boolean,narrow:boolean,head?:THREE.Vector3){
    if(!xr){
      this.active=true;
      return this.frameFloor(camera,b,0,false,narrow);
    }
    this.fit(camera,true,head);
    const p=toPlan(b.frame,b.x+b.w/2,b.z+b.d/2);
    this.place(new THREE.Vector3(p.x,b.y,p.z).multiplyScalar(.001),
      this.model.localToWorld(new THREE.Vector3(0,4,0)),600/Math.max(b.w,b.d,b.h));
    this.model.updateMatrixWorld();
  }
  frameFloor(camera:THREE.Camera,b:TableBounds,level:number,xr:boolean,narrow:boolean,head?:THREE.Vector3){
    if(!this.active)return;
    this.fit(camera,xr,head);
    const m=this.model,centre=toPlan(b.frame,b.x+b.w/2,b.z+b.d/2);
    const height=(level>0?bedroom:level<0?cellar-deck:b.h)/1000;
    const floor=(b.y+(level>0?b.h+deck:level<0?-cellar:0))/1000;
    const anchor=new THREE.Vector3(centre.x/1000,floor+height/2,centre.z/1000);
    this.pitch=.43;
    m.rotateX(xr?Math.PI/2-this.pitch:-this.pitch);
    m.rotateY(radians(b.frame)-.21);
    if(xr){
      const pivot=m.localToWorld(new THREE.Vector3(0,4,0));
      pivot.y+=.19;
      this.place(anchor,pivot,.68/Math.max(b.w/1000,b.d/1000,height));
    }else{
      // Fit all eight projected corners into the space clear of the inspector.
      const p=camera.projectionMatrix.elements;
      const nx=narrow?0:-.16,ny=narrow?.29:0;
      const sx=narrow?.87:.5,sy=narrow?.43:.72;
      const eye=new THREE.Vector3(),q=new THREE.Quaternion();
      cameraPose(camera,eye,q);
      const pivot=new THREE.Vector3(2*nx/p[0],2*ny/p[5],-2).applyQuaternion(q).add(eye);
      const turn=q.invert().multiply(m.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(up,-radians(b.frame)));
      let scale=1;
      for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
        const v=new THREE.Vector3(x*b.w/2000,y*height/2,z*b.d/2000).applyQuaternion(turn);
        const bound=v.z+Math.max(Math.abs(v.x*p[0]+nx*v.z)/sx,Math.abs(v.y*p[5]+ny*v.z)/sy);
        if(bound>0)scale=Math.min(scale,2/bound);
      }
      this.place(anchor,pivot,scale);
    }
    this.grain=m.scale.x;
    m.updateMatrixWorld();
  }
  /** The chamber doors are 1.86 m from the centre. Keep the entire square beyond
   * the sill, even when the visitor leans or looks sideways before it opens. */
  atDoor(origin: THREE.Vector3, forward: THREE.Vector3, eyeHeight: number) {
    this.reset();
    this.active = true;
    this.landing = false;
    this.pitch = 0;
    const m = this.model;
    const direction = this.tmp.copy(forward).setY(0);
    if (direction.lengthSq() < .01) direction.set(0, 0, -1);
    m.scale.setScalar(.017*64/this.side);
    this.grain = m.scale.x;
    this.arrival = 0;
    m.position.copy(origin).addScaledVector(direction.normalize(), 2.58);
    m.position.y = Math.max(.45, eyeHeight - .75) - 4 * m.scale.x;
    m.quaternion.setFromAxisAngle(up, Math.atan2(-direction.x, -direction.z));
    this.screenRight.set(1, 0, 0).applyQuaternion(m.quaternion);
    m.updateMatrixWorld();
  }
  /** Only after the chamber clears. Sample the head once, never follow it. */
  settle(head: THREE.Vector3, dt: number, motion: boolean) {
    if (this.arrival < 0) return;
    const m = this.model;
    if (!this.arrival) {
      this.start.copy(m.position);
      this.target.subVectors(this.start, head).setY(0).clampLength(0, .86).add(head);
      this.target.y = head.y - .55 - 4*m.scale.x;
    }
    const t = motion ? Math.min(1, this.arrival + Math.min(dt,.05) / .55) : 1;
    m.position.lerpVectors(this.start, this.target, t*t*(3-2*t));
    m.updateMatrixWorld();
    this.arrival = t === 1 ? -1 : t;
  }
  stopArrival() { this.arrival = -1; }
  exit(height: number) {
    this.stopArrival();
    this.reset();
    this.active = this.landing = false;
    this.model.position.set(0, -height, 0);
    this.model.quaternion.identity();
    this.model.scale.setScalar(1);
    this.model.updateMatrixWorld();
  }
  reset() {
    this.mask = 0;
  }
  private place(anchor: THREE.Vector3, at: THREE.Vector3, scale: number) {
    const m = this.model;
    m.scale.setScalar(clampScale(scale,this.side));
    m.position.copy(at).sub(this.tmp.copy(anchor).multiplyScalar(m.scale.x).applyQuaternion(m.quaternion));
  }
  // Re-anchor when either hand joins/leaves. Clamp absolute scale while retaining the grabbed point.
  grab(a: THREE.Vector3 | null, b: THREE.Vector3 | null) {
    const mask = (a ? 1 : 0) | (b ? 2 : 0);
    if (!mask) {
      this.reset();
      return false;
    }
    this.stopArrival();
    const both = a && b;
    const span = both ? a!.distanceTo(b!) : 1;
    if (span < 0.065) {
      this.reset();
      return true;
    }
    const at = this.middle.copy((a ?? b)!);
    if (both) at.lerp(b!, 0.5);
    const horizontal = both && Math.hypot(b!.x - a!.x, b!.z - a!.z) > 0.06;
    const angle = horizontal ? Math.atan2(b!.x - a!.x, b!.z - a!.z) : 0;
    const key = mask + (horizontal ? 4 : 0);
    if (key !== this.mask) {
      this.mask = key;
      this.model.worldToLocal(this.local.copy(at));
      this.rotation.copy(this.model.quaternion);
      this.span = span;
      this.scale = this.model.scale.x;
      this.angle = angle;
    } else {
      this.model.quaternion.setFromAxisAngle(up, angle - this.angle).multiply(this.rotation);
      this.place(this.local, at, (this.scale * span) / this.span);
      this.grain = this.model.scale.x;
    }
    return true;
  }
  /** Two screen points on a plane parallel to the display, as far away as what was taken. */
  drag(from: THREE.Vector3, to: THREE.Vector3, angle: number) {
    this.model.worldToLocal(this.local.copy(from));
    this.model.rotateY(-angle);
    this.place(this.local, to, this.model.scale.x);
    this.model.updateMatrixWorld();
  }
}

export type TableBounds=Pick<Block,"frame"|"x"|"y"|"z"|"w"|"d"|"h">;
