import * as T from "three";
import type { V } from "./mesh/core.js";
import type { Mark, Picture } from "./mesh-bench-session.js";
import type { Study } from "./mesh-bench-studies.js";
import { brush } from "./mesh-hands.js";
import type { HandDriver } from "./mesh-hands-driver.js";

const light = { color: 0xffd364, depthTest: false, depthWrite: false, transparent: true, toneMapped: false };

export class BenchView {
  readonly stage = new T.Group();
  readonly model = new T.Group();
  readonly skin = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({
    vertexColors: true, side: T.DoubleSide, roughness: .65, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  }));
  readonly lines = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({
    color: 0x9af6ff, transparent: true, opacity: .68, depthWrite: false, toneMapped: false,
  }));
  private readonly outline = new T.LineLoop(new T.BufferGeometry(), new T.LineBasicMaterial(light));
  private readonly fill = new T.Mesh(new T.BufferGeometry(),
    new T.MeshBasicMaterial({ ...light, opacity: .32, side: T.DoubleSide }));
  private readonly edge = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 6), new T.MeshBasicMaterial(light));
  private readonly dot = new T.Mesh(new T.SphereGeometry(1, 10, 6), new T.MeshBasicMaterial(light));
  private readonly ring = new T.Mesh(new T.RingGeometry(.98, 1, 48), new T.MeshBasicMaterial({ ...light, side: T.DoubleSide }));
  private readonly twin = new T.Mesh(this.ring.geometry, this.ring.material.clone());
  private readonly direction = new T.Vector3();
  private readonly axis = new T.Vector3();
  private shown?: Picture;
  private name?: Study;
  mark?: Mark;

  constructor() {
    this.stage.name = "forge-mesh-bench";
    this.skin.name = "forge-mesh-surface";
    this.model.add(this.skin, this.lines, this.outline, this.dot, this.ring, this.twin, this.edge, this.fill);
    this.twin.material.opacity = .56;
    this.stage.add(this.model);
    this.outline.geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(3 * 32), 3));
    this.fill.geometry.setAttribute("position", this.outline.geometry.getAttribute("position"));
    this.fill.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    for (const part of this.model.children) {
      part.visible = part.frustumCulled = false;
      if (part !== this.skin && part !== this.lines) part.renderOrder = 30;
    }
  }

  centre(picture: Picture) {
    const scale = .42 / picture.span;
    this.model.scale.setScalar(scale * 1000);
    this.model.position.set(...picture.centre).multiplyScalar(-scale);
    this.stage.scale.setScalar(1);
    this.stage.position.set(0, .224, 0);
    if (this.name === "Mug") this.stage.rotation.set(.43, -.08, 0, "XYZ");
    else this.stage.rotation.set(this.name === "Hand" ? .72 : 0, .36, 0, "YXZ");
  }

  show(picture: Picture, name?: Study) {
    if (this.shown === picture) return;
    if (name !== this.name) {
      this.name = name;
      this.centre(picture);
    }
    // No surface traversal, buffer copies, or normal/bounds calculations here.
    const { skin, wire } = picture;
    const surface = new T.BufferGeometry();
    surface.setAttribute("position", new T.BufferAttribute(skin.position, 3));
    surface.setAttribute("normal", new T.BufferAttribute(skin.normal, 3));
    surface.setAttribute("color", new T.BufferAttribute(skin.color, 3, true));
    surface.setIndex(new T.BufferAttribute(skin.index, 1));
    const cage = new T.BufferGeometry();
    cage.setAttribute("position", new T.BufferAttribute(wire.position, 3));
    cage.setIndex(new T.BufferAttribute(wire.index, 1));
    // Three also consults the sorting sphere with frustum culling off.
    surface.boundingSphere = new T.Sphere(new T.Vector3(...picture.centre).multiplyScalar(.001), picture.span * .001);
    cage.boundingSphere = surface.boundingSphere;
    this.skin.geometry.dispose();
    this.lines.geometry.dispose();
    this.skin.geometry = surface;
    this.lines.geometry = cage;
    this.skin.visible = true;
    this.shown = picture;
  }

  highlight(hands: HandDriver, mark?: Mark) {
    this.mark = mark;
    const clay = brush(hands.tool);
    this.lines.visible = !!this.shown && !clay;
    this.edge.visible = !!mark && !clay && mark.selection.kind === "edge";
    this.outline.visible = !!mark && !clay && mark.selection.kind === "face";
    this.fill.visible = !!mark && this.outline.visible && mark.outline.length <= 4;
    this.dot.visible = !!mark && !clay && mark.selection.kind === "point";
    this.ring.visible = !!mark && clay;
    this.twin.visible = !!mark && clay && hands.mirror && Math.abs(mark.at[0]) > .1;
    if (!mark) return;
    if (clay) {
      this.ring.quaternion.setFromUnitVectors(this.axis.set(0, 0, 1), this.direction.set(...mark.normal));
      this.ring.scale.setScalar(hands.radius * .001);
      this.twin.quaternion.setFromUnitVectors(this.axis, this.direction.setX(-mark.normal[0]));
      this.twin.scale.copy(this.ring.scale);
    } else if (this.outline.visible) {
      const attr = this.outline.geometry.getAttribute("position");
      const count = Math.min(attr.count, mark.outline.length);
      for (let i = 0; i < count; i++) {
        const [x, y, z] = mark.outline[i];
        attr.setXYZ(i, .001 * x, .001 * y, .001 * z);
      }
      attr.needsUpdate = true;
      this.outline.geometry.setDrawRange(0, count);
      this.fill.geometry.setDrawRange(0, count === 3 ? 3 : 6);
    } else {
      const unit = 1 / (this.model.scale.x * this.stage.scale.x);
      this.dot.scale.setScalar(.006 * unit);
      if (this.edge.visible) {
        const d = this.direction.set(...mark.outline[1]).sub(this.axis.set(...mark.outline[0]));
        this.edge.scale.set(.0025 * unit, d.length() * .001, .0025 * unit);
        this.edge.quaternion.setFromUnitVectors(this.axis.set(0, 1, 0), d.normalize());
      }
    }
    this.guide(hands, [0, 0, 0]);
  }

  // The hand's target follows it immediately, independently of how long
  // smoothing takes. The surface itself always comes from the worker.
  guide(hands: HandDriver, delta: V) {
    const mark = this.mark;
    if (!mark) return;
    const offset = this.direction.set(...delta).multiplyScalar(.001);
    if (this.ring.visible) {
      this.ring.position.set(...mark.at).multiplyScalar(.001);
      if (hands.tool === "grab") this.ring.position.add(offset);
      const strength = Math.min(1, Math.hypot(...delta) / (hands.radius * .65));
      this.ring.material.color.setRGB(1, .65 + .35 * strength, .13 + .87 * strength);
      this.ring.material.opacity = .72 + strength * .28;
      this.twin.position.copy(this.ring.position).setX(-this.ring.position.x);
    } else if (this.dot.visible) {
      this.dot.position.set(...mark.outline[0]).multiplyScalar(.001).add(offset);
    } else if (this.edge.visible) {
      this.edge.position.set(...mark.outline[0]).lerp(this.axis.set(...mark.outline[1]), .5)
        .multiplyScalar(.001).add(offset);
    } else {
      this.outline.position.copy(offset);
      this.fill.position.copy(offset);
    }
  }

  dispose() {
    this.stage.removeFromParent();
    this.twin.material.dispose();
    for (const part of [this.skin, this.lines, this.outline, this.dot, this.ring, this.fill, this.edge]) {
      part.geometry.dispose();
      part.material.dispose();
    }
  }
}
