import * as T from "three";
import type { Forge } from "./forge.js";
import type { Model } from "./studio-model.js";
import type { Pose } from "./studio-assets.js";
import { Parts } from "./studio-mesh.js";
import type { Piece } from "./library-models.js";
import { desktop } from "./panel-layout.js";
import { releaseWord } from "./workspace.js";

/** What to do with it now, said as it is taken in hand. A character turns with a drag on a phone. */
export const inHandWords = (f: Forge, title: string, character = false) => title + " · " + (f.inXR ? "The trigger puts it down, the stick turns it, " + releaseWord(f) + " puts it away." :
  matchMedia("(pointer:coarse)").matches ? "Tap to put it down. " + (character ? "Drag" : "Turn") + " turns it, " + (matchMedia(desktop).matches ? releaseWord(f) : "Done") + " puts it away." : "Click to put it down. R turns it, Escape puts it away.");

/**
 * A model at the pointer, as large as it will stand, until it is put away (the Library, the Store). It hangs on the
 * editor's ordinary pointer, so it follows the same hits, hides with it and shrinks with the overview.
 */
export class ModelInHand {
  private shown?: { group: T.Group; dispose(): void };
  private art?: () => { group: T.Group; dispose(): void };
  private brush?: T.Mesh;
  private turned = false;
  private extra = 0;
  private facing = false;
  constructor(private f: Forge) {}
  get held() { return !!this.shown; }
  /** `scale` in percent. `facing`: its front looks at whoever holds it, along the axis of the level nearest to that. */
  take(model: Model, scale = 100, facing = false): boolean {
    const f = this.f;
    f.placeModel(model, 0, scale, false, facing);
    if (f.placing?.model !== model) return false;
    f.modelInHand = this;
    this.facing = facing;
    this.show(model);
    return true;
  }
  /** The same for something with a place of its own in a level (library-models.ts). `model` only stands in for it. */
  takeOwn(model: Model, own: NonNullable<Piece["own"]>, look: { group: T.Group; dispose(): void }): boolean {
    const f = this.f;
    f.placeModel(model, 0, 100, false, true);
    if (f.placing?.model !== model) { look.dispose(); return false; }
    f.placing.own = own;
    f.modelInHand = this;
    this.facing = true;
    // Kept through a change of view: only putting it away lets go of it.
    this.art = () => look;
    this.shown = look;
    return true;
  }
  /** One that stands in the level once more, with its size, its turn and all else that was set on it. */
  again(model: Model, like: Pose, loose = false): boolean {
    const f = this.f;
    f.placeModel(model, like.yaw, like.scale, loose, true, true);
    if (f.placing?.model !== model) return false;
    f.placing.like = like;
    f.modelInHand = this;
    this.facing = false;
    this.show(model);
    return true;
  }
  private show(model: Model) {
    if (this.art) { this.shown = this.art(); return; }
    const parts = this.shown = new Parts();
    parts.draw(model);
    for (const mesh of parts.meshes) mesh.raycast = () => {};
  }
  /** Changing the view puts it down: call the result to have it in hand again, turned as it was. */
  keep() {
    const { extra, facing, art, f: { placing } } = this;
    if (!this.shown || !placing) return;
    return () => {
      this.drop(!!art);
      this.art = art;
      this.extra = extra;
      this.facing = facing;
      this.show(placing.model);
    };
  }
  aim(brush: T.Mesh) {
    const placing = this.f.placing;
    if (!this.shown || !placing) return;
    if (this.brush !== brush) {
      this.brush = brush;
      (brush.material as T.Material).visible = false;
      brush.add(this.shown.group);
    }
    const camera = this.f.editorCamera;
    if (this.facing && camera) {
      const eye = this.f.group.worldToLocal(camera.getWorldPosition(new T.Vector3())).sub(brush.position);
      placing.yaw = (Math.round(Math.atan2(eye.x, eye.z) / (Math.PI / 2)) * 90 + this.extra + 720) % 360;
    }
    this.shown.group.scale.setScalar(placing.scale / 100 / brush.scale.x);
    this.shown.group.rotation.y = placing.yaw * Math.PI / 180;
  }
  turn(axis: number) {
    const placing = this.f.placing;
    if (!this.shown || !placing) return false;
    if (Math.abs(axis) < .3) this.turned = false;
    if (Math.abs(axis) > .7 && !this.turned) {
      this.turned = true;
      this.turnBy(Math.sign(axis) * 15);
    }
    return true;
  }
  /** In degrees, one to the next copy as well. */
  turnBy(by: number) {
    const placing = this.f.placing;
    if (!this.shown || !placing) return;
    this.extra = (this.extra + by) % 360;
    placing.yaw = (placing.yaw + by + 360) % 360;
    if (this.brush) this.aim(this.brush);
  }
  drop(again = false) {
    if (this.shown) {
      this.shown.group.removeFromParent();
      if (!again) this.shown.dispose();
      this.art = undefined;
      if (this.brush) (this.brush.material as T.Material).visible = true;
      this.shown = this.brush = undefined;
    }
    this.turned = false;
    this.extra = 0;
  }
}
