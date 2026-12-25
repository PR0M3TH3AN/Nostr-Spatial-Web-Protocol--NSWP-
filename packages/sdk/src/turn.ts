import * as THREE from "three";

/**
 * Turn the visitor on the spot, in one step. A turn in one step is the
 * comfortable kind; a slow spin of the whole view makes people ill. It is also
 * the only way to face the other way for someone seated who can't turn round.
 */
export function turnVisitor(rig: THREE.Object3D, camera: THREE.Camera, degrees: number): void {
  turnAbout(rig, camera.getWorldPosition(new THREE.Vector3()), THREE.MathUtils.degToRad(degrees));
}

/** Turn the rig by `radians` about the world point `head` (+Y, to the left), so that point stays where it is. */
export function turnAbout(rig: THREE.Object3D, head: { x: number; z: number }, radians: number): void {
  const dx = rig.position.x - head.x;
  const dz = rig.position.z - head.z;
  rig.position.x = head.x + dx * Math.cos(radians) + dz * Math.sin(radians);
  rig.position.z = head.z - dx * Math.sin(radians) + dz * Math.cos(radians);
  rig.rotation.y += radians;
}

/** Which way a head with this orientation looks, about +Y: 0 along -Z, positive to the left. Radians. */
export function headYaw(q: { x: number; y: number; z: number; w: number }): number {
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w));
  return Math.atan2(-ahead.x, -ahead.z);
}

/**
 * Where somebody stands and which way they face, for `createStay` to keep: `yaw` in degrees. On a flat screen that is the
 * rig's. In a headset it is their head's: they have turned and stepped about in their own room since the session began,
 * and the rig knows nothing of it.
 */
export function whereTheyStand(rig: THREE.Object3D, camera: THREE.Camera, presenting: boolean): { x: number; z: number; yaw: number } {
  if (!presenting) return { x: rig.position.x, z: rig.position.z, yaw: THREE.MathUtils.radToDeg(rig.rotation.y) };
  const head = camera.getWorldPosition(new THREE.Vector3());
  return { x: head.x, z: head.z, yaw: THREE.MathUtils.radToDeg(headYaw(camera.getWorldQuaternion(new THREE.Quaternion()))) };
}

/**
 * Back in a headset after a refresh there, with the rig where `whereTheyStand` had them: as `faceAsMeant`, and their head
 * comes over the rig's own place too. So they stand and look as before, however they have turned or stepped in their own
 * room, and whatever the headset takes for its middle now. Returns the turn, in degrees.
 */
export function standAsBefore(rig: THREE.Object3D, head: Parameters<typeof faceAsMeant>[1]): number {
  const { x, z } = rig.position;
  const turned = faceAsMeant(rig, head);
  const at = rig.localToWorld(new THREE.Vector3(head.position.x, head.position.y, head.position.z));
  rig.position.x += x - at.x;
  rig.position.z += z - at.z;
  rig.updateMatrixWorld(true);
  return turned;
}

/**
 * Arriving through a door in a headset (docs/backlog/arrive-facing-the-room.md): a world faces its arrival place
 * along the rig's -Z, but the visitor faces wherever they faced in the world before, carried through the door. With
 * the head seen in the rig's own space (the reference space's pose), the rig is turned about the head by the head's
 * yaw taken away: the visitor looks the way the world meant, the room ahead and the door behind, and doesn't move.
 * Returns the turn, in degrees.
 */
export function faceAsMeant(rig: THREE.Object3D, head: { position: { x: number; y: number; z: number }; orientation: { x: number; y: number; z: number; w: number } }): number {
  const yaw = headYaw(head.orientation);
  rig.updateMatrixWorld(true);
  const at = rig.localToWorld(new THREE.Vector3(head.position.x, head.position.y, head.position.z));
  turnAbout(rig, at, -yaw);
  rig.updateMatrixWorld(true);
  return Math.round(THREE.MathUtils.radToDeg(-yaw) * 10) / 10;
}
