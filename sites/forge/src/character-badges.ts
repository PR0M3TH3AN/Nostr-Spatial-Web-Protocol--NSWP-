/**
 * From above, a person on a map of 80 m is a few dots of the picture. There each of our characters has its portrait on a pin that
 * is always equally large, so that one sees who stands where, and can press it. Nearer by, where they are large enough
 * themselves, the pins are gone.
 */
import * as T from "three";

export type ChrPin = { id: number; x: number; y: number; z: number; tall: number; picture: HTMLCanvasElement | null; chosen: boolean };
/** Of the picture's height, seen from a camera of 50 degrees: how large a pin is, and below which size somebody gets one. */
const pin = 0.1, few = 0.05;
const wide = 128, high = 154;

/** The part of a picture with somebody in it: an animal whole, a person from the head to the waist. */
function face(c: HTMLCanvasElement) {
  const { width: w, height: h } = c, all = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  let left = w, right = 0, top = h, bottom = 0;
  // Its ground is one colour all over.
  for (let i = 0; i < w * h; i++) {
    if (Math.abs(all[4 * i] - all[0]) + Math.abs(all[4 * i + 1] - all[1]) + Math.abs(all[4 * i + 2] - all[2]) < 24) continue;
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right <= left) return [0, 0, w] as const;
  const side = 1.16 * Math.max(right - left, 0.5 * (bottom - top)), low = bottom - top < 1.4 * (right - left);
  return [(left + right - side) / 2, low ? (top + bottom - side) / 2 : top - 0.09 * side, side] as const;
}

export class ChrBadges {
  private readonly pins = new Map<number, { sprite: T.Sprite; map: T.CanvasTexture; of: HTMLCanvasElement | null; chosen: boolean }>();
  private readonly eye = new T.Vector3();
  private readonly up = new T.Vector3();
  private readonly turn = new T.Quaternion();
  private readonly drawn = new T.Quaternion();
  private readonly at = new T.Vector3();
  constructor(private readonly group: T.Object3D) {}
  /** Whether it is so far away that it needs one. */
  private size(p: ChrPin, camera: T.Camera) {
    const flat = (camera as T.OrthographicCamera).isOrthographicCamera ? (camera as T.OrthographicCamera) : undefined;
    const d = flat ? (flat.top - flat.bottom) / flat.zoom : this.eye.distanceTo(this.at.set(p.x, p.y, p.z));
    return p.tall < few * d ? pin * d : 0;
  }
  update(list: readonly ChrPin[], camera?: T.Camera | null, clearance = 0) {
    const gone = new Set(this.pins.keys());
    if (camera && list.length) {
      // As it was drawn last. A headset writes nothing but this matrix, so asking the camera itself would lose it.
      camera.matrixWorld.decompose(this.eye, this.drawn, this.at);
      this.group.worldToLocal(this.eye);
      this.group.getWorldQuaternion(this.turn).invert().multiply(this.drawn);
      this.up.set(0, 1, 0).applyQuaternion(this.turn);
      for (const p of list) {
        const size = p.picture ? this.size(p, camera) : 0;
        if (!size) continue;
        gone.delete(p.id);
        let v = this.pins.get(p.id);
        if (!v) {
          const map = new T.CanvasTexture(document.createElement("canvas"));
          map.colorSpace = T.SRGBColorSpace;
          const sprite = new T.Sprite(new T.SpriteMaterial({ map, toneMapped: false, fog: false, depthTest: false, depthWrite: false }));
          // It stands on its tip.
          sprite.center.set(0.5, 0);
          sprite.renderOrder = 25;
          sprite.name = "Character pin";
          sprite.raycast = () => {};
          this.group.add(sprite);
          this.pins.set(p.id, (v = { sprite, map, of: null, chosen: false }));
        }
        if (v.of !== p.picture || v.chosen !== p.chosen) {
          v.of = p.picture; v.chosen = p.chosen;
          this.paint(v.map.image as HTMLCanvasElement, p);
          v.map.needsUpdate = true;
        }
        v.sprite.position.set(p.x, p.y, p.z);
        // Move the press target with the portrait. Both eyes share this offset.
        if (p.chosen) v.sprite.position.addScaledVector(this.up, clearance);
        v.sprite.scale.set((size * wide) / high, size, 1);
      }
    }
    for (const id of gone) {
      const v = this.pins.get(id)!;
      v.sprite.removeFromParent(); v.sprite.material.dispose(); v.map.dispose();
      this.pins.delete(id);
    }
  }
  private paint(c: HTMLCanvasElement, p: ChrPin) {
    c.width = wide; c.height = high;
    const g = c.getContext("2d")!, r = wide / 2, rim = p.chosen ? "#ffd779" : "#191919";
    g.fillStyle = rim;
    g.beginPath(); g.moveTo(r - 20, wide - 12); g.lineTo(r, high); g.lineTo(r + 20, wide - 12); g.fill();
    g.beginPath(); g.arc(r, r, r - 1, 0, 2 * Math.PI); g.fill();
    g.save();
    g.beginPath(); g.arc(r, r, r - 8, 0, 2 * Math.PI); g.clip();
    const [x, y, side] = face(p.picture!);
    g.drawImage(p.picture!, x, y, side, side, 6, 6, wide - 12, wide - 12);
    g.restore();
  }
  /** The pin that this ray goes through, and how far from its middle. */
  hit(o: T.Vector3, d: T.Vector3) {
    let best: { id: number; off: number } | undefined;
    const ray = new T.Ray(o, d), at = new T.Vector3();
    for (const [id, { sprite }] of this.pins) {
      const size = sprite.scale.y, r = 0.5 * sprite.scale.x, off = ray.distanceSqToPoint(at.copy(sprite.position).addScaledVector(this.up, size - r));
      if (id && off < r * r && (!best || off < best.off)) best = { id, off };
    }
    return best?.id ?? 0;
  }
  get shown() { return [...this.pins.keys()]; }
}
