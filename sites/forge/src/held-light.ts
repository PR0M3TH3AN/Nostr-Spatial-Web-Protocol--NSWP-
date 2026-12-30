// The place's own light on what a visitor holds. The rooms' light is finished ahead of time and only the Forge's own
// programs draw it, so an item, which has a plain material, was left with next to none: its steel was nearly black. Here
// the light of the air in front of the visitor is read from the same picture and given to the kit (sdk item-light.ts).
import * as T from "three";
import { itemLight } from "nswp-sdk/three";
import type { PlaceLight } from "./place-light.js";

/** What is held is this far below and in front of the eye, in metres. */
const below = .25, ahead = .35;
/** Seconds in which the light follows them through a doorway. */
const follows = .18;

export class HeldLight {
  private readonly to = itemLight();
  private readonly light = new Float32Array(18);
  private readonly lamp = new Float32Array(18);
  private readonly at = new T.Vector3();
  private readonly way = new T.Vector3();
  private readonly glint = new T.Color();
  private last = 0;

  /** Once a frame. `eye`: the visitor's, in the place; `looks`: the way they look, in the world. */
  follow(place: Pick<PlaceLight, "air" | "lampOf">, fill: T.HemisphereLight, eye: T.Vector3, looks: T.Vector3, model: T.Object3D, now = performance.now()) {
    const { to, light, lamp, at, way } = this, inPlace = to.turn.setFromMatrix4(model.matrixWorld);
    // Its columns are the place's axes in the world.
    const e = inPlace.elements;
    for (let k = 0; k < 9; k += 3) { const far = Math.hypot(e[k]!, e[k + 1]!, e[k + 2]!) || 1; e[k]! /= far; e[k + 1]! /= far; e[k + 2]! /= far; }
    way.copy(looks).applyMatrix3(this.back.copy(inPlace).transpose());
    at.copy(eye).addScaledVector(way, ahead);
    at.y = eye.y + Math.max(-.3, way.y * ahead) - below;
    let room = place.air(at, light, lamp);
    // Their hands may be in a wall while they themselves are not.
    if (room < 0) room = place.air(eye, light, lamp);
    this.glint.setRGB(0, 0, 0);
    if (room >= 0) {
      const from = place.lampOf(room);
      way.set(from.x - at.x, from.y - at.y, from.z - at.z).normalize();
      // What of the lamp's light arrives on a face turned to it: none where something stands between.
      const n = [way.x, way.y, way.z] as const;
      const seen = (c: number) => n.reduce((sum, v, k) => sum + v * v * lamp[3 * (2 * k + (v > 0 ? 0 : 1)) + c]!, 0);
      this.glint.setRGB(seen(0), seen(1), seen(2));
      way.applyMatrix3(inPlace);
    } else {
      // Under the open sky three's own lights are right; only what steel reflects of the sky is missing there.
      const up = [fill.color.r, fill.color.g, fill.color.b], down = [fill.groundColor.r, fill.groundColor.g, fill.groundColor.b], bright = fill.visible ? fill.intensity / Math.PI : 0;
      for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) light[3 * k + c] = bright * (k === 2 ? up[c]! : k === 3 ? down[c]! : (up[c]! + down[c]!) / 2);
      way.set(0, 1, 0);
    }
    const mix = to.on ? 1 - Math.exp(-Math.min(.5, (now - this.last) / 1000) / follows) : 1;
    this.last = now;
    for (let i = 0; i < 18; i++) to.from[i]! += (light[i]! - to.from[i]!) * mix;
    to.glint.lerp(this.glint, mix);
    to.way.lerp(way, mix).normalize();
    to.on = 1;
  }
  private readonly back = new T.Matrix3();
}
