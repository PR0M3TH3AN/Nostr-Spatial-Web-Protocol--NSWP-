/**
 * Where something to write on stands in a headset: right in front of the person, a little below the eyes and facing them
 * squarely. It goes along as a stick walks or turns them. Turned or stepped away from with their own body, it comes
 * after them; the small ways a head moves while it reads and types leave it where it is.
 */
import * as THREE from "three";

export const IN_FRONT = {
  /** Metres from the eyes, and how far under straight ahead, in degrees: where the field meets the keys. */
  away: 0.66, below: 14,
  /** Turned this far from it, in degrees, or this many metres off its distance, it comes after them, until so near its place. */
  turned: 40, off: 0.3, there: 0.02,
  /** Seconds it takes to come forward. */
  comes: 0.3,
} as const;

export interface InFront {
  /** It is wanted there from now on: at once, or eased from where it is. */
  begin(eased: boolean): void;
  /** Each frame. `thing` stands in the room itself, not in something that moves. */
  update(dt: number, camera: THREE.Camera, thing: THREE.Object3D): void;
}

export function createInFront(): InFront {
  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const want = new THREE.Vector3();
  const lies = new THREE.Quaternion();
  const turn = new THREE.Matrix4();
  const moved = new THREE.Quaternion();
  const was = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  const down = (IN_FRONT.below * Math.PI) / 180;
  let coming = Infinity;
  let known = false;
  let after = false;
  let atOnce = true;
  return {
    begin(eased) {
      atOnce = !eased;
      coming = 0;
      known = after = false;
    },
    update(dt, camera, thing) {
      // A stick moves what carries the head: this goes with it, as if they carried it too.
      const body = camera.parent;
      if (body) {
        body.updateWorldMatrix(true, false);
        if (known && !was.equals(body.matrixWorld)) {
          turn.copy(body.matrixWorld).multiply(was.invert());
          thing.position.applyMatrix4(turn);
          thing.quaternion.premultiply(moved.setFromRotationMatrix(turn));
        }
        was.copy(body.matrixWorld);
        known = true;
      }
      camera.getWorldPosition(eye);
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
      ahead.normalize();
      want.copy(eye).addScaledVector(ahead, Math.cos(down) * IN_FRONT.away);
      want.y = Math.max(0.45, eye.y - Math.sin(down) * IN_FRONT.away);
      lies.setFromRotationMatrix(turn.lookAt(eye, want, UP));
      coming += dt;
      if (!atOnce && coming >= IN_FRONT.comes && !after) {
        const x = thing.position.x - eye.x;
        const z = thing.position.z - eye.z;
        const far = Math.sqrt(x * x + z * z) || 1;
        const cos = (x * ahead.x + z * ahead.z) / far;
        after = cos < Math.cos((IN_FRONT.turned * Math.PI) / 180) || Math.abs(far - Math.cos(down) * IN_FRONT.away) > IN_FRONT.off || Math.abs(thing.position.y - want.y) > IN_FRONT.off;
        if (!after) return;
      }
      const share = atOnce ? 1 : 1 - Math.exp(-dt * 14);
      atOnce = false;
      thing.position.lerp(want, share);
      thing.quaternion.slerp(lies, share);
      if (after && thing.position.distanceTo(want) < IN_FRONT.there) after = false;
    },
  };
}
