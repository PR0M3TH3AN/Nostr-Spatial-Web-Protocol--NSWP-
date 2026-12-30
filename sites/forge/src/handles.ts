import * as THREE from "three";
import { knots, knotHeights, isStrip } from "./voxel/sketch.js";
import { radians, toPlan } from "./voxel/frame.js";
import { canClip, corners, clipCorner, pullEdge } from "./voxel/face-edit.js";
import { settle } from "./voxel/skins.js";
import type { Block, Face } from "./voxel/studio.js";
import type { TransformTool } from "./transform-handles.js";
import { sizeShape, standing } from "./voxel/shape-edit.js";
import { SHAPE_HIGH } from "./voxel/free-shapes.js";

export type Handle = Face | "up" | "turn";
const clamp = THREE.MathUtils.clamp;
/** The most beads at once: a path of some 15 km, all of it chosen. */
const most = 1280;

// Deltas are relative to the accepted brush, never the last event. Keep the
// opposite edge fixed and preserve off-grid dimensions until a full snap.
export function pull(b: Block, side: Exclude<Handle,"turn">, delta: number, half=32000, tall=false): Block {
  if (b.shape) {
    const size = side === "up" ? "h" : side.endsWith("X") ? "w" : "d", way = side.startsWith("-") ? 1 : -1;
    // The far side stays, however it leans. The world's edge and height are asked when it is let go.
    return sizeShape(b, { [size]: clamp(b[size] + (side.startsWith("-") ? -delta : delta), 100, size === "h" ? SHAPE_HIGH : 2 * half) }, size === "h" ? [0, -1, 0] : size === "w" ? [way, 0, 0] : [0, 0, way]);
  }
  if (side === "up") {
    const ceiling=tall?384000:24000;
    if (b.type === "floor") return { ...b, y: clamp(b.y + delta, tall?-128000:-8000, ceiling - b.h) };
    return { ...b, h: clamp(b.h + delta, b.type === "room" ? 2500 : 100, Math.min(12000, ceiling - b.y)) };
  }
  const axis = side.endsWith("X") ? "x" : "z";
  const size = axis === "x" ? "w" : "d";
  const min = b.type === "room" ? 3000 : 100;
  const start = b[axis], end = start + b[size];
  if (b.frame) {
    const length = Math.max(min,b[size]+(side.startsWith("+") ? delta : -delta));
    return settle(b, { ...b, [size]: length, [axis]: side.startsWith("+") ? start : end-length });
  }
  if (side.startsWith("+")) return { ...b, [size]: clamp(b[size] + delta, min, half - start) };
  const next = clamp(start + delta, -half, end - min);
  return settle(b, { ...b, [axis]: next, [size]: end - next });
}

// Selection beads in one draw. The same centres and pick radii serve both eyes,
// controller rays, desktop and touch. Hidden outside Select.
export class Handles {
  focus?:import("./build-mode.js").Part;
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7),
    new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }), most);
  private readonly points = Array.from({length: most}, () => new THREE.Vector3());
  private readonly sides: (Handle | number)[] = [];
  private readonly transform = new THREE.Matrix4();
  private readonly amber = new THREE.Color(0xffbd62);
  private readonly mint = new THREE.Color(0x82f5cb);
  private readonly lilac = new THREE.Color(0xc4a0ff);
  private readonly blue = new THREE.Color(0x46b8ff);
  private readonly coral = new THREE.Color(0xff7654);
  // Only this selection can be clipped. A successful revision, deselection
  // or tool change retires the mode, keeping the next edit predictable.
  clip?: Block;
  get clipping(){return !!this.clip;}
  private angle = 0;
  private readonly leaning = new THREE.Quaternion();
  private readonly pivot = new THREE.Vector3();
  private readonly white = new THREE.Color(0xffffff);
  private readonly plane = new THREE.Plane();
  private readonly dir = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private readonly temp = new THREE.Vector3();
  private radius = 0;
  private hover = -1;
  active: Handle | number | "move" | undefined;
  /** Whose point each numbered bead of a path is: the piece, and which of its points. */
  beads: { index: number; knot: number }[] = [];

  constructor() {
    this.mesh.visible = false;
    this.mesh.renderOrder = 8;
    this.mesh.frustumCulled = false;
  }
  /** `tool`: only the beads that go with it. Move keeps the points of a drawn line, scale has the sides and the top, rotate none. */
  show(b: Block | undefined, scale: number, canTurn = true, tool?: TransformTool, path: { index: number; block: Block }[] = [], persistent = false) {
    const turning = tool === "rotate" && this.focus !== "Edge" && this.focus !== "Point";
    const pulls = !turning && persistent || !tool || tool === "scale", points = pulls || tool === "move";
    this.hover = -1;
    this.sides.length = this.beads.length = 0;
    this.mesh.visible = !!b;
    if (this.clip && (this.clip!==b || !canClip(b,!canTurn))) this.clip=undefined;
    if (!b) return;
    const x = (b.x + b.w / 2) / 1000, y = (b.y + b.h) / 1000, z = (b.z + b.d / 2) / 1000;
    this.radius = clamp(0.024 / scale, 0.09, Math.min(0.82,
      (b.type === "wall" ? Math.max(b.w,b.d) : Math.min(b.w,b.d))/6000));
    this.angle = radians(b.frame);
    this.pivot.set(b.frame ? b.frame.x/1000 : x, y, b.frame ? b.frame.z/1000 : z);
    const upright = !b.shape;
    this.leaning.copy(standing(b));
    const add = (side: Handle | number, dx: number, dz: number, dy=0) => {
      const i = this.sides.length;
      if (i >= most) return;
      this.sides.push(side);
      const at = toPlan(b.frame, (x + (upright ? dx : 0))*1000, (z + (upright ? dz : 0))*1000);
      const p = this.points[i].set(at.x/1000,y+dy,at.z/1000);
      if (!upright) p.setY(y-b.h/2000).add(this.temp.set(dx,dy,dz).applyQuaternion(this.leaning));
      const edge=typeof side==="number"?side<0:side!=="up"&&side!=="turn";
      const emphasis=persistent&&(this.focus==="Edge"&&edge||this.focus==="Point"&&typeof side==="number"&&!edge);
      const r = this.radius * (emphasis?1.4:side === "up" ? 1.18 : 1);
      this.mesh.setMatrixAt(i, this.transform.makeScale(r,r,r).setPosition(p));
      this.mesh.setColorAt(i, this.color(i));
    };
    if (this.clipping) {
      this.radius=Math.min(this.radius,0.36);
      corners(b).forEach(([u,v],i)=>add(i,u/1000-x,v/1000-z));
    } else if (path.length && points) {
      // Every piece of a long path. Where two of them meet there is no bead: nobody has to know there is a joint.
      this.radius = Math.min(this.radius, 0.36);
      path.forEach(({ index, block }, k) => {
        const heights = knotHeights(block), pts = knots(block);
        pts.forEach(([u, v], knot) => {
          if ((k && knot < 2) || (k < path.length - 1 && knot >= pts.length - 2) || this.beads.length >= most - 2) return;
          this.beads.push({ index, knot });
          add(this.beads.length - 1, u / 1000 - x, v / 1000 - z, heights[knot] / 1000);
        });
      });
    } else if (b.sketch && points) {
      this.radius=Math.min(this.radius,0.36);
      const heights=knotHeights(b);
      const pts=knots(b);
      pts.forEach(([u,v],i)=>add(i,u/1000-x,v/1000-z,heights[i]/1000));
      // Negative handles drag a whole edge. Leave short edges free for
      // their corner beads when viewing an entire district at once.
      if (pulls && !isStrip(b)) pts.forEach(([u,v],i)=>{
        const [a,c]=pts[(i+1)%pts.length];
        if (Math.hypot(u-a,v-c)>this.radius*4200)
          add(-i-1,(u+a)/2000-x,(v+c)/2000-z);
      });
    } else if (pulls && b.shape) {
      // In the middle of each side. A wedge has its foot at the low end and its top edge at the high one.
      const wedge = b.shape.kind === "wedge", w = b.w/2000, h = b.h/2000, d = b.d/2000;
      add("-X", -w, 0, wedge ? -h : 0);
      add("+X", w, 0, wedge ? -h/3 : 0);
      add("-Z", wedge ? w/3 : 0, -d, wedge ? -h/3 : 0);
      add("+Z", wedge ? w/3 : 0, d, wedge ? -h/3 : 0);
      add("up", wedge ? w : 0, 0, h);
    } else if (pulls && !b.sketch && (b.type !== "wall" || b.w >= b.d)) {
      add("-X", -b.w / 2000, 0);
      add("+X", b.w / 2000, 0);
    }
    if (pulls && !this.clipping && !b.sketch && !b.shape && (b.type !== "wall" || b.d > b.w)) {
      add("-Z", 0, -b.d / 2000);
      add("+Z", 0, b.d / 2000);
    }
    if (pulls && !this.clipping && !b.shape) add("up", 0, b.sketch ? -b.d/2000-this.radius*3 : 0);
    if (!tool && canTurn && !this.clipping) add("turn", b.w/2000 + this.radius, -b.d/2000 - this.radius*2, b.shape ? b.h/2000 : 0);
    this.mesh.count = this.sides.length;
    this.mesh.visible = !!this.sides.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; // None until a first bead was drawn.
  }
  private color(i: number) {
    const side=this.sides[i];
    if(this.clipping || this.focus==="Point"&&typeof side==="number"&&side>=0)return this.coral;
    if(this.focus==="Edge"&&side!=="turn"&&side!=="up"&&(typeof side!=="number"||side<0))return this.blue;
    if(typeof side==="number" && side<0)return this.blue;
    return this.sides[i] === "turn" ? this.lilac : this.sides[i] === "up" ? this.mint : this.amber;
  }
  /** The same reach as `hit`, and nothing lit. */
  meets(ray: THREE.Ray) {
    for (let i = 0; i < this.sides.length; i++) if (ray.distanceSqToPoint(this.points[i]) < (this.radius * 1.65) ** 2) return true;
    return false;
  }
  hit(ray: THREE.Ray, out: THREE.Vector3) {
    let best = (this.radius * 1.65) ** 2, next = -1;
    for (let i = 0; i < this.sides.length; i++) {
      const distance = ray.distanceSqToPoint(this.points[i]);
      if (distance < best) { next = i; best = distance; }
    }
    if (next !== this.hover) {
      if (this.hover !== -1) this.mesh.setColorAt(this.hover, this.color(this.hover));
      if (next !== -1) this.mesh.setColorAt(next, this.white);
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; // None until a first bead was drawn.
      this.hover = next;
    }
    return next === -1 ? null : ray.closestPointToPoint(this.points[next], out);
  }
  begin(ray: THREE.Ray, at: THREE.Vector3, screenUp?: THREE.Vector3) {
    if (this.hover < 0 || !this.mesh.visible) return false;
    const side = this.sides[this.hover];
    if (side === "turn" || typeof side === "number") {
      if (Math.abs(ray.direction.y) < 0.12) return false;
      this.plane.set(this.temp.set(0,1,0),-this.points[this.hover].y);
      if (!ray.intersectPlane(this.plane,this.anchor)) return false;
      this.active = side;
      this.mesh.visible = false;
      return true;
    }
    this.dir.set(0,0,0);
    this.dir[side === "up" ? "y" : side.endsWith("X") ? "x" : "z"] = 1;
    this.dir.applyQuaternion(this.leaning);
    // At the tabletop the height axis points straight at the camera. Pull
    // towards screen top instead. Lock this mapping for the entire gesture.
    if (Math.abs(ray.direction.dot(this.dir)) > 0.86) {
      if (screenUp) this.dir.copy(screenUp);
      else if (side === "up") this.dir.set(0,0,-1);
      else this.dir.set(0,1,0);
      this.dir.addScaledVector(ray.direction, -ray.direction.dot(this.dir));
      if (this.dir.lengthSq() < 0.01) {
        this.dir.set(0,0,-1);
        if (Math.abs(ray.direction.z) > 0.86) this.dir.set(0,1,0);
        this.dir.addScaledVector(ray.direction, -ray.direction.dot(this.dir));
      }
      this.dir.normalize();
    }
    const normal = this.temp.copy(ray.direction).addScaledVector(this.dir, -ray.direction.dot(this.dir)).normalize();
    this.plane.setFromNormalAndCoplanarPoint(normal, at);
    this.anchor.copy(at);
    this.active = side;
    this.mesh.visible = false;
    return true;
  }
  reshapeFace(b:Block, side:number, at:THREE.Vector3, step:number){
    const dx=(at.x-this.anchor.x)*1000,dz=(at.z-this.anchor.z)*1000;
    if (this.clipping) return clipCorner(b,side,Math.round(Math.hypot(dx,dz)/step)*step);
    const c=Math.cos(this.angle),s=Math.sin(this.angle);
    return pullEdge(b,-side-1,c*dx+s*dz,c*dz-s*dx,step);
  }
  stationary(at: THREE.Vector3, scale: number) {
    return at.distanceTo(this.anchor)*scale < 0.004;
  }
  slide(ray: THREE.Ray, at: THREE.Vector3) {
    if (Math.abs(ray.direction.y) < 0.12) return false;
    this.plane.set(this.temp.set(0,1,0), -at.y);
    this.active = "move";
    this.mesh.visible = false;
    return true;
  }
  project(ray: THREE.Ray, out: THREE.Vector3) {
    return Math.abs(ray.direction.dot(this.plane.normal)) < 0.12 ? null : ray.intersectPlane(this.plane, out);
  }
  delta(at: THREE.Vector3, snap: number) {
    if (this.active === "turn") {
      const bearing = (p: THREE.Vector3) => Math.atan2(p.z-this.pivot.z,p.x-this.pivot.x);
      return Math.round((bearing(at)-bearing(this.anchor))*18000/Math.PI);
    }
    return Math.round(this.temp.subVectors(at, this.anchor).dot(this.dir) * 1000 / snap) * snap;
  }
}
