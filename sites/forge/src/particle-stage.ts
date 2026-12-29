import * as T from "three";
import { Births, flicker } from "./effect-births.js";
import { shimmer } from "./effect-haze.js";
import { usualHaze, type FullEffect } from "./effect-style.js";
import type { LocalReflection } from "./local-reflection.js";
import { cameraPose } from "./overview.js";
import { Particles } from "./particles.js";

export const backdrops = { Dark: 0x131417, Dusk: 0x4a4a5c, Day: 0x8fb0c8 } as const;
const ahead = new T.Vector3(0, 0, -1);
export type Backdrop = keyof typeof backdrops;
/** Where the preview shows on a flat screen, as shares of the whole picture from its top left corner. */
export type Hole = { x: number; y: number; w: number; h: number };

/** How tall a view has to be to see this effect at work, in metres. */
export function heightOf(style: FullEffect) {
  let top = 0.5;
  for (const l of style.layers) {
    const life = l.life / 1000, start = (l.lift + (l.shape === "Point" || l.shape === "Disc" ? 0 : l.high)) / 1000;
    const slowed = l.drag ? (1 - Math.exp(-l.drag * 0.03 * life)) / (l.drag * 0.03) : life;
    // As fast as the quick ones among them. Reckoned with the usual ones, the tips of a tall fire were cut off at the edge.
    const up = l.aim > 100 ? 0 : (l.speed / 1000) * (l.gravity < 0 ? 1 : 1.2);
    const rise = l.gravity < 0 ? Math.min(up * slowed, (up * up) / (2 * -l.gravity)) : up * slowed + 0.5 * l.gravity * life * life * 0.5;
    top = Math.max(top, start + rise + Math.max(l.start, l.end) / 1000, (l.area / 1000) * 0.8);
  }
  return Math.min(8, top * 1.25);
}

/**
 * A small floor with one effect on it, drawn by the world's own renderer and played by the same code as in a world. On a flat
 * screen it stands behind the hole in the panel, in a headset in front of the visitor. The world itself rests meanwhile.
 */
export class ParticleStage {
  readonly root = new T.Group();
  readonly batch = new Particles();
  private births?: Births;
  private seq = 0;
  private started = false;
  private light = new T.PointLight(0xffffff, 0, 1);
  private clock = { value: 0 };
  private gain = { value: 0 };
  private heat: ReturnType<typeof shimmer>;
  private floor = new T.Mesh(new T.CylinderGeometry(1, 1, 0.02, 64), new T.MeshStandardMaterial({ color: 0x56595f, roughness: 0.92, fog: false }));
  private grid = new T.PolarGridHelper(1, 8, 4, 64, 0x8a8d95, 0x7c7f87);
  private sky = new T.Mesh(new T.SphereGeometry(60, 24, 12), new T.MeshBasicMaterial({ color: backdrops.Dark, side: T.BackSide, fog: false, toneMapped: false, depthWrite: false }));
  private fill = new T.HemisphereLight(0xe8ecff, 0x55504a, 1.6);
  private tall = 2;
  private wide = 1;
  paused = false;
  wind = false;
  backdrop: Backdrop = "Dark";
  yaw = 0.5; pitch = 0.14; zoom = 1;

  constructor(probe: LocalReflection) {
    this.root.name = "forge-particle-stage";
    this.heat = shimmer(probe, this.clock, this.gain);
    this.floor.position.y = -0.011;
    (this.grid.material as T.LineBasicMaterial).fog = false;
    this.root.add(this.floor, this.grid, this.light, this.fill, this.heat, this.batch.mesh);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
  }
  /** Shows this effect from now on. What is already in the air flies on as it was born. */
  play(style: FullEffect, again = false, warm = false) {
    if (this.births?.style === style && !again) return;
    const next = new Births(style);
    // Wide enough for what falls on it.
    const tall = heightOf(style), wide = Math.max(0.42 * tall, ...style.layers.map((l) => (l.area / 1000) * (l.shape === "Box" ? 0.6 : 1.05)));
    if (again || !this.births) { this.batch.reset(); this.started = false; this.need = { tall, wide }; this.frame(1); }
    // A change shows at the size it was looked at. Only what would leave the picture takes the view back a little.
    else { next.follow(this.births); const { need } = this; this.need = { tall: tall > need.tall * 1.03 ? tall : need.tall, wide: wide > need.wide * 1.03 ? wide : need.wide }; }
    this.births = next;
    if (warm) this.warm(style);
  }
  /** Snow takes a while to reach the ground. One who opens it sees it falling, not the first flakes. What comes in puffs starts with one. */
  private warm(style: FullEffect) {
    const longest = Math.max(...style.layers.map((l) => (l.puff ? 0 : l.life / 1000)));
    this.batch.configureView(null);
    for (let t = 0; t < Math.min(9, longest); t += 0.05) { this.bear(0.05); this.batch.tick(0.05, 0, 0); }
  }
  private bear(step: number) {
    this.seq = this.births!.tick(this.batch, step, { loop: true, started: !this.started, amount: 1, lod: 1, scale: 1, fade: 1, seq: this.seq, point: this.foot, front: 0 });
    this.started = true;
  }
  private foot = new T.Vector3();
  private need = { tall: 2, wide: 1 };
  private frame(share: number) {
    this.tall += (this.need.tall - this.tall) * share;
    const wide = this.wide += (this.need.wide - this.wide) * share;
    this.floor.scale.set(wide, 1, wide);
    this.grid.scale.set(wide, 1, wide);
  }
  turn(dx: number, dy: number) {
    this.yaw += dx * 0.008;
    this.pitch = T.MathUtils.clamp(this.pitch + dy * 0.006, -0.05, 1.5);
  }
  nearer(by: number) { this.zoom = T.MathUtils.clamp(this.zoom * by, 0.35, 6); }
  look() { this.yaw = 0.5; this.pitch = 0.14; this.zoom = 1; }

  private turned = new T.Quaternion();
  private way = new T.Vector3();
  private offset = new T.Vector3();
  private stands = false;
  /** Forget where it stood in the headset, to stand in front of the visitor the next time. */
  lift() { this.stands = false; }
  place(camera: T.Camera, head: T.Vector3, xr: boolean, hole: Hole) {
    const m = this.root;
    this.sky.visible = !xr;
    this.sky.material.color.setHex(backdrops[this.backdrop]);
    if (xr) {
      if (this.stands) return;
      this.stands = true;
      cameraPose(camera, m.position, m.quaternion);
      this.way.set(0, 0, -1).applyQuaternion(m.quaternion).setY(0);
      if (this.way.lengthSq() < 0.01) this.way.set(0, 0, -1);
      this.way.normalize();
      // At its true size, unless it is taller than a person.
      const scale = Math.min(1, 2.2 / this.tall);
      m.position.copy(head).addScaledVector(this.way, 1.5 + 0.4 * this.tall * scale);
      m.position.y = head.y - 1.25;
      m.quaternion.setFromAxisAngle(this.way.set(0, 1, 0), Math.atan2(m.position.x - head.x, m.position.z - head.z) + Math.PI);
      m.scale.setScalar(scale);
      return;
    }
    this.stands = false;
    const p = camera.projectionMatrix.elements, far = 4;
    cameraPose(camera, m.position, m.quaternion);
    this.sky.position.copy(m.position);
    // Fill the hole with it, whichever side of the hole is the short one.
    const wide = (2 * far * hole.w) / p[0], high = (2 * far * hole.h) / p[5];
    const scale = Math.min((high * 0.76) / this.tall, (wide * 0.44) / this.wide) * this.zoom;
    this.way.set(((hole.x + hole.w / 2) * 2 - 1) * (far / p[0]), (1 - (hole.y + hole.h / 2) * 2) * (far / p[5]), -far);
    m.position.add(this.offset.copy(this.way).applyQuaternion(m.quaternion));
    // Beside the middle of the view it would lean and show its side: turn it to be seen as if it were straight ahead.
    m.quaternion.multiply(this.turned.setFromUnitVectors(ahead, this.way.normalize())).multiply(this.turned.setFromEuler(new T.Euler(this.pitch, this.yaw, 0)));
    m.scale.setScalar(scale);
    // Turn about its middle, not its foot.
    m.position.sub(this.way.set(0, this.tall * 0.36 * scale, 0).applyQuaternion(m.quaternion));
  }
  show(scene: T.Scene) {
    if (this.root.parent !== scene) scene.add(this.sky, this.root);
  }
  hide() {
    this.root.removeFromParent();
    this.sky.removeFromParent();
    this.batch.reset();
    this.births = undefined;
    this.lift();
  }
  tick(dt: number, camera: T.Camera | null) {
    const { births, batch } = this;
    if (!births) return;
    const { style } = births, step = this.paused ? 0 : Math.min(dt, 0.1);
    this.frame(1 - Math.exp(-5 * Math.min(dt, 0.1)));
    this.clock.value += step;
    batch.configureView(camera);
    if (step) this.bear(step);
    batch.tick(step, this.wind ? 1.6 : 0, this.wind ? 0.5 : 0);
    const { light, haze } = style, size = this.root.scale.x;
    if (light) {
      this.light.color.set(light.tint);
      this.light.intensity = (light.power / 10) * flicker(light, this.clock.value) * size * size;
      this.light.distance = (light.reach / 10) * size;
      this.light.position.set(0, light.height / 100, 0);
    } else this.light.intensity = 0;
    const hot = haze ?? { ...usualHaze, strength: 0 };
    this.gain.value = hot.strength / 100;
    this.heat.visible = hot.strength > 0;
    this.heat.scale.setScalar(hot.size / 100);
    this.heat.position.set(0, (light?.height ?? 70) / 100 + 0.32 * (hot.size / 100), 0);
  }
  dispose() {
    this.hide();
    for (const o of [this.floor, this.grid, this.sky, this.heat]) { o.geometry.dispose(); (o.material as T.Material).dispose(); }
    this.batch.dispose();
    this.light.dispose();
    this.fill.dispose();
  }
}
