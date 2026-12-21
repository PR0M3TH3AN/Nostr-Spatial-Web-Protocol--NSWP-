import * as THREE from "three";
import { MAIN_DOOR_HEIGHT, MAIN_DOOR_SPRING, PORTAL_HEIGHT, PORTAL_SPRING, PORTAL_WIDTH } from "./gate-size.js";
import type { PortalGate } from "./home.js";

export interface DoorSurface {
  /** Local physical identity. Increment revision whenever a gate is rebound. */
  key: string;
  revision: number;
  /** Floor origin in the plane of the aperture, +Z front. */
  frame: THREE.Object3D;
  pane?: THREE.Object3D;
  profile: { width: number; height: number; spring: number; shape?: "arch" | "rect" };
  sides: "front" | "both";
  eligible: boolean;
  /** A solid, authored door still needs its own use action. Offset is from its center to each face. */
  useOnly?: { faceOffset: number };
}

export interface Contact {
  key: string;
  revision: number;
  side: 1 | -1;
  point: THREE.Vector3;
  u: number;
  v: number;
}

export interface Sample {
  previous: THREE.Vector3;
  current: THREE.Vector3;
  /** World eye positions and all near-plane corners. */
  nearPoints: readonly THREE.Vector3[];
  intent: "move" | "physical" | "lean" | "none";
  continuous: boolean;
  marginM: number;
  /** First unrelated obstacle as a fraction of the segment, when sweeping an unclamped step. */
  blockedAt?: number;
  dt?: number;
  missingPose?: boolean;
}

/** Reused until the next sample. Only a committed contact owns its snapshot. */
export interface Decision {
  active?: string;
  mix: number;
  cover: boolean;
  contact?: Contact;
  commit?: Contact;
}

export interface Threshold {
  sample(gates: readonly DoorSurface[], input: Sample): Decision;
  reset(reason: string): void;
  disarm(contact: Contact): void;
}

function visible(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

type History = {
  matrix: THREE.Matrix4; inverse: THREE.Matrix4; parent: THREE.Object3D | null;
  key: string; revision: number; tick: number; side: 1 | -1; covered: boolean;
  sx: number; sy: number; sz: number;
};
const sign = (z: number) => z < 0 ? -1 : 1;
const finite = (v: THREE.Vector3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

export function createPortalThreshold(): Threshold {
  const history = new WeakMap<THREE.Object3D, History>();
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const out: Decision = { mix: 0, cover: false };
  const preview: Contact = { key: "", revision: 0, side: 1, point: new THREE.Vector3(), u: 0, v: 0 };
  let tick = 0, retained: string | undefined, disarmed: string | undefined;
  return {
    reset() {
      tick++;
      retained = disarmed = undefined;
    },
    disarm(contact) { disarmed = contact.key; },
    sample(gates, input) {
      tick++;
      out.mix = 0;
      out.cover = false;
      out.active = undefined;
      out.contact = undefined;
      out.commit = undefined;
      let best = Infinity, hit = Infinity, stillNear = false;
      const invalid = !finite(input.current) || !finite(input.previous);
      const armed = !invalid && input.continuous && !input.missingPose &&
        (input.intent === "move" || input.intent === "physical");
      const margin = Math.max(0, input.marginM);
      for (const g of gates) {
        const { frame, profile } = g;
        if (!g.eligible || !visible(frame) || (g.pane && !visible(g.pane))) continue;
        const r = profile.width / 2, h = profile.height;
        if (!(r > 0 && h > 0 && Number.isFinite(r+h+profile.spring))) continue;
        frame.updateWorldMatrix(true, false);
        const m = frame.matrixWorld;
        let last = history.get(frame);
        const stable = !last || (last.tick === tick - 1 && last.key === g.key && last.revision === g.revision &&
          last.parent === frame.parent && last.matrix.equals(m));
        if (!last || !stable) {
          if (!(Math.abs(m.determinant()) > 1e-10)) continue;
          const inv = m.clone().invert(), e = inv.elements;
          // Local distances to coordinate planes -> metres, even under nonuniform nested scales.
          last = { key:g.key, revision:g.revision, tick, matrix:m.clone(), inverse:inv, parent:frame.parent, covered:false,
            side:sign(p.copy(input.previous).applyMatrix4(inv).z),
            sx:1/Math.hypot(e[0],e[4],e[8]), sy:1/Math.hypot(e[1],e[5],e[9]), sz:1/Math.hypot(e[2],e[6],e[10]) };
          history.set(frame,last);
        }
        last.tick = tick;
        const { inverse, sx, sy, sz } = last;
        if (invalid) { out.cover ||= last.covered || retained === g.key; continue; }
        a.copy(input.previous).applyMatrix4(inverse);
        b.copy(input.current).applyMatrix4(inverse);
        if (!last.covered || !input.continuous) last.side = sign(input.continuous ? a.z : b.z);
        const side = last.side;
        const z = side*b.z*sz, x = Math.max(0, Math.abs(b.x)-r)*sx;
        const allowed = side === 1 || g.sides === "both";
        const radius = g.key === retained ? 1.65 : 1.4;
        if (disarmed === g.key && (Math.abs(z)<0.35 && x<0.2 || Math.abs(a.z*sz)<0.35)) stillNear = true;
        if (!g.useOnly && armed && stable && allowed && !disarmed && a.z*side>0 && b.z*side<=0) {
          const t = a.z/(a.z-b.z);
          p.lerpVectors(a,b,t);
          const top = profile.shape === "rect" ? 0 : Math.max(0,p.y-profile.spring);
          if (p.y >= 0 && p.y <= h && p.x*p.x+top*top <= r*r && t < (input.blockedAt ?? Infinity) &&
              (t<hit || (t===hit && g.key < out.commit!.key))) {
            hit = t;
            out.commit = { key:g.key, revision:g.revision, side, u:.5+p.x/(2*r), v:p.y/h,
              point:new THREE.Vector3().lerpVectors(input.previous,input.current,t) };
          }
        }
        // A use-only panel can be thick. Approach its nearest face, without ever
        // trapping the visitor in cover if they lean or walk around the panel.
        const face = g.useOnly ? Math.abs(b.z*sz) - g.useOnly.faceOffset*sz : z;
        if (!allowed || x>radius || face>radius || b.y*sy < -radius || (b.y-h)*sy>radius) {
          last.covered = false;
          continue;
        }
        // Conservative bounds include a near polygon cutting the arch even with no corner inside it.
        // Keep the original side through a lean until the visitor has backed away.
        let left=b.x, right=b.x, low=b.y, high=b.y, nearest=z;
        for (const point of input.nearPoints) {
          p.copy(point).applyMatrix4(inverse);
          left=Math.min(left,p.x); right=Math.max(right,p.x);
          low=Math.min(low,p.y); high=Math.max(high,p.y);
          nearest=Math.min(nearest,side*p.z*sz);
        }
        const pad = margin + (last.covered ? .06 : 0);
        const risk = left<=r+pad/sx && right>=-r-pad/sx && low<=h+pad/sy && high>=-pad/sy;
        last.covered = !g.useOnly && risk && (nearest<=pad || !!input.missingPose || !Number.isFinite(nearest));
        out.cover ||= last.covered;
        const distance = Math.hypot(Math.max(0,face),x);
        const score = distance + .04*Math.abs(b.x)*sx - (retained===g.key ? .12 : 0);
        if (score<best && distance<=radius) {
          best = score;
          out.active = g.key;
          out.mix = 1-THREE.MathUtils.smoothstep(distance,.10,1.40);
          preview.key = g.key; preview.revision = g.revision; preview.side = side;
          preview.u = THREE.MathUtils.clamp(.5+b.x/(2*r),0,1);
          preview.v = THREE.MathUtils.clamp(b.y/h,0,1);
          preview.point.set(b.x,b.y,0).applyMatrix4(m);
          out.contact = preview;
        }
      }
      if (!stillNear) disarmed = undefined;
      if (out.commit) {
        disarmed = out.active = out.commit.key;
        out.cover = true;
        out.mix = 1;
      }
      retained = out.active;
      return out;
    },
  };
}

/** Call once after locomotion, before drawing either eye. The returned buffers belong to this probe. */
export function createPortalProbe() {
  const near: THREE.Vector3[] = [];
  const input: Sample = { previous:new THREE.Vector3(), current:new THREE.Vector3(), nearPoints:near, intent:"none", continuous:false, marginM:.02 };
  const start = new THREE.Vector3();
  const eyeWorld = new THREE.Matrix4();
  let valid = false, still = 0, session: XRSession | null = null;
  function reset() { valid = false; still = 0; }
  /** `world` is the view's world matrix: `unproject` is `applyMatrix4(projectionMatrixInverse)` then this. */
  function view(c: THREE.Camera, world: THREE.Matrix4, offset: number) {
    (near[offset] ??= new THREE.Vector3()).setFromMatrixPosition(world);
    for (let i=0;i<4;i++) (near[offset+i+1] ??= new THREE.Vector3()).set(i&1 ? 1 : -1, i&2 ? 1 : -1, -1)
      .applyMatrix4(c.projectionMatrixInverse).applyMatrix4(world);
  }
  return {
    reset,
    read(camera: THREE.Camera, renderer: THREE.WebGLRenderer, anchor: THREE.Vector3, intent: Sample["intent"] | "auto", dt: number): Sample {
      const xr = renderer.xr;
      const now = xr.isPresenting ? xr.getSession() : null;
      camera.updateWorldMatrix(true,false);
      if (xr.isPresenting) {
        // Each eye where `xr.updateCamera` would put it (its view pose under the rig), worked out here: that call
        // also moves the visitor's camera and every object under it, which drawing does again, and only a door
        // the visitor is at needs the camera this early (`createPortalWalk` brings it then).
        const fresh = (camera as THREE.PerspectiveCamera).isPerspectiveCamera, parent = camera.parent;
        const cameras = xr.getCamera().cameras;
        for (let i=0;i<cameras.length;i++) {
          const eye = cameras[i]!;
          if (!fresh) view(eye,eye.matrixWorld,i*5);
          else view(eye,parent ? eyeWorld.multiplyMatrices(parent.matrixWorld,eye.matrix) : eyeWorld.copy(eye.matrix),i*5);
        }
        near.length = cameras.length*5;
      } else {
        view(camera,camera.matrixWorld,0);
        near.length = 5;
      }
      input.continuous = valid && session === now;
      input.previous.copy(input.continuous ? input.current : anchor);
      input.current.copy(anchor);
      input.blockedAt = undefined;
      input.dt = dt;
      input.missingPose = !near.length || !near.every(finite);
      session = now;
      valid = finite(anchor) && !input.missingPose;
      const moved = Math.hypot(anchor.x-input.previous.x,anchor.z-input.previous.z);
      if (!input.continuous || intent!=="auto") { start.copy(anchor); still = 0; }
      else if (moved > .08*dt) still = 0;
      else if ((still+=dt)>.25) start.copy(anchor);
      // Small changes to tracked head pose alone are not evidence of a step.
      input.intent = intent!=="auto" ? intent : xr.isPresenting && Math.hypot(anchor.x-start.x,anchor.z-start.z)>=.45 ? "physical" : "lean";
      input.marginM = .02 + (input.continuous ? Math.min(.20,moved) : 0);
      return input;
    },
  };
}

/** A gate's group origin is on the floor. Host applications supply the visible gates in scene order. */
export function createPortalWalk() {
  const threshold = createPortalThreshold(), probe = createPortalProbe();
  const surfaces = new WeakMap<PortalGate,DoorSurface>();
  const list: DoorSurface[] = [];
  const last = new THREE.Vector3(), anchor = new THREE.Vector3();
  const result: { decision: Decision; index: number; active: number; surfaces: readonly DoorSurface[] } = { surfaces:list, decision:{mix:0,cover:false}, index:-1, active:-1 };
  return {
    reset() { threshold.reset("repositioned"); probe.reset(); },
    update(gates: readonly PortalGate[], camera: THREE.Camera, renderer: THREE.WebGLRenderer, rig: THREE.Object3D, dt: number, allowed: boolean, panels?: readonly DoorSurface[]) {
      const moved = rig.position.x!==last.x || rig.position.z!==last.z;
      last.copy(rig.position);
      for (let i=0;i<gates.length;i++) {
        const gate = gates[i]!;
        let surface = surfaces.get(gate);
        if (!surface) {
          surface = { key:gate.group.uuid, frame:gate.group, revision:0, sides:"both", eligible:true,
            profile:{ width:PORTAL_WIDTH, height:gate.main?MAIN_DOOR_HEIGHT:PORTAL_HEIGHT, spring:gate.main?MAIN_DOOR_SPRING:PORTAL_SPRING } };
          surfaces.set(gate,surface);
        }
        surface.eligible = !!gate.group.parent;
        list[i] = surface;
      }
      list.length = gates.length;
      if (panels) for (const surface of panels) if (surface.useOnly) list.push(surface);
      camera.getWorldPosition(anchor);
      anchor.y = Math.min(anchor.y,rig.position.y+1);
      const sample = probe.read(camera,renderer,anchor,allowed ? moved ? "move" : "auto" : "none",dt);
      const decision = threshold.sample(list,sample);
      // At a door, what acts on this decision (the crossing turning to face it, the step through) reads the
      // visitor's camera: bring it to this frame's pose, as drawing will. Anywhere else nothing reads it before then.
      if (renderer.xr.isPresenting && (camera as THREE.PerspectiveCamera).isPerspectiveCamera && (decision.cover || decision.active !== undefined))
        renderer.xr.updateCamera(camera as THREE.PerspectiveCamera);
      result.decision = decision;
      result.index = result.active = -1;
      if (decision.active) for (let i=0;i<list.length;i++) if (list[i]!.key===decision.active) {
        result.active = i;
        if (decision.commit) result.index = i;
        break;
      }
      return result;
    },
  };
}
