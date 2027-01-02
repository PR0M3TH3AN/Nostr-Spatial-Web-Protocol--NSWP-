// A disposable desktop rehearsal. Keep the original part IDs and transforms
// on private nodes, borrowing only the stand's geometry and materials.
// The draft, undo stack, placed copies and exported model never see the hinge.
import * as T from "three";
import { handFit, openCover, type HeldByMe, type PlayerHands } from "nswp-sdk/own-hands";
import { studioGrip } from "./studio-grip.js";
import type { Model } from "./studio-model.js";

export function coverPreview(model: Model, selected: number, meshes: readonly T.Mesh[], camera: T.Camera, hands: PlayerHands) {
  if (!model.grip || model.grip === selected) throw Error("Choose a moving part other than the handle.");
  const item = new T.Group();
  item.name = "forge-studio-open-cover";
  const parts = new T.Group();
  item.add(parts);
  let cover: T.Mesh | undefined;
  for (const m of meshes) {
    const copy = new T.Mesh(m.geometry, m.material);
    copy.name = m.name;
    copy.userData.part = m.userData.part;
    copy.userData.nswpNoHit = true;
    copy.raycast = () => {};
    copy.position.copy(m.position);
    copy.quaternion.copy(m.quaternion);
    copy.scale.copy(m.scale);
    parts.add(copy);
    if (copy.userData.part === selected) cover = copy;
  }
  if (!cover) throw Error("Select the cover again.");
  const box = new T.Box3().setFromObject(parts);
  const size = box.getSize(new T.Vector3()).toArray() as [number,number,number];
  const grip = studioGrip(model, parts, size);
  if (!grip) throw Error("Select a handle first.");
  const centre = box.getCenter(new T.Vector3());
  parts.position.set(-centre.x, -box.min.y, -centre.z);

  // A hinge along the back edge, expressed in the author's rotated axes.
  // The contact is attached to the front lip. Avoid inheriting mesh scale
  // on the pivot, so rotation cannot shear the cover or scale the hand.
  const bounds = cover.geometry.boundingBox!;
  const rear = bounds.getCenter(new T.Vector3());
  rear.z = bounds.min.z;
  const lip = rear.clone();
  lip.z = bounds.max.z;
  rear.multiply(cover.scale);
  lip.multiply(cover.scale);
  const mount = new T.Group(), hinge = new T.Group(), target = new T.Group();
  mount.position.copy(rear).applyQuaternion(cover.quaternion).add(cover.position);
  mount.quaternion.copy(cover.quaternion);
  cover.position.copy(rear).negate();
  cover.quaternion.identity();
  target.name = "cover-lip-" + selected;
  target.position.copy(lip).sub(rear);
  parts.add(mount);
  mount.add(hinge);
  hinge.add(cover, target);
  const held: HeldByMe = { model: item, size, grips: [grip], side: "right" };
  const release = hands.bind(() => held);
  camera.add(item);
  const radius = Math.max(.18, Math.hypot(...size) / 2 + .09);
  const offset = new T.Vector3();
  let phase = 50, shift = 0, clip = true, contact = true;
  const pose = (at = phase, mm = shift) => {
    const t = at / 100;
    hinge.rotation.x = clip ? -Math.PI * .48 * T.MathUtils.smoothstep(t, .25, .75) : 0;
    target.position.x = mm / 1000;
    held.contact = contact ? openCover(target, t) : undefined;
    item.updateWorldMatrix(true, true);
  };
  pose();
  return {
    held,
    get phase() { return phase; },
    get shift() { return shift; },
    get clip() { return clip; },
    get contact() { return contact; },
    seek(n: number) { phase = n; pose(); },
    move(n: number) { shift = n; pose(); },
    preview: pose,
    toggleClip() { clip = !clip; pose(); },
    toggleContact() { contact = !contact; pose(); },
    swap() { held.side = held.side === "left" ? "right" : "left"; },
    frame(yaw: number, pitch: number, zoom: number) {
      const p = camera.projectionMatrix.elements;
      const depth = radius * (1 + Math.max(p[5]!, p[0]! * 1.55)) / T.MathUtils.clamp(zoom, .5, 1.65);
      item.rotation.set(.2 + pitch, yaw * Math.PI / 180, 0, "XYZ");
      item.position.copy(offset.set(0,-size[1] / 2,0).applyQuaternion(item.quaternion));
      item.position.x -= .08 * depth / p[0]!;
      item.position.z -= depth;
    },
    measure() {
      if (!hands.loaded || !hands.shown) return "Gloves unavailable or loading. Item preview only.";
      const fit = handFit(hands.object, held);
      const mm = (n: number | null) => n === null ? "—" : n.toFixed(1) + " mm";
      return [fit.phase, "Palm " + mm(fit.palmMm), "Pad " + mm(fit.padMm), ...(fit.fallback ? ["Fallback"] : [])].join(" · ");
    },
    dispose() {
      release();
      item.removeFromParent();
    },
  };
}
