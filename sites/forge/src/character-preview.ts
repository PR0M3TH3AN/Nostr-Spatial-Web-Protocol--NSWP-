import * as T from "three";
import { chrGait } from "../../../packages/sdk/src/characters/index.js";
import { ChrActor, ChrMeasures, chrFloor, chrGround, chrStep, chrLever, chrEnd } from "./character-course.js";
import { ChrBatch } from "./character-draw.js";
import { chrPlace, chrSun } from "./character-place.js";
import type { ChrDraft, ChrPreview } from "./character-commands.js";

export const chrEye = { x: 0, y: 1.6, z: 4 };
// Start from the same state for each requested picture. The first contact
// can advance the clock, so sample the next complete stride after warm-up.
export function chrMoment(a: ChrActor, moment: number, center: number, batch: ChrBatch) {
  const pose = a.pose,
    binding = batch.bindings[0],
    position = a.root;
  pose.reset();
  chrGait(pose.walk.gait, a.speed, pose.walk.length, a.draft.motion.dials);
  const distance = a.speed / pose.walk.gait.frequency;
  const start = center - (pose.walk.feet.length ? 2 : 2.5) * distance;
  a.input.reach = undefined;
  let previous = 0,
    cycle = 0,
    spent = 0,
    samples = 0;
  for (let k = 0; k < 900; k++) {
    position.z = start + k * chrStep * a.speed;
    position.y = chrFloor(position.z);
    a.input.look = chrEye;
    const before = performance.now();
    pose.step(position, chrStep, chrGround, a.input);
    batch.begin();
    binding.solve();
    batch.draw(0, 0);
    batch.finish();
    if (k >= 20) {
      spent += performance.now() - before;
      samples++;
    }
    if (previous > pose.walk.phase) cycle++;
    previous = pose.walk.phase;
    if (cycle + previous >= 2 + moment) return { phase: previous, spent, samples };
  }
  throw Error("Could not finish a stride. Try a faster step rate.");
}
// A separate camera for inspection. The visitor's view and tracking are untouched.
export class ChrPictures {
  private sun = chrSun(2.1);
  private scene = new T.Scene();
  private place = chrPlace();
  private target = new T.WebGLRenderTarget(768, 768, { samples: 4 });
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  private canvas = document.createElement("canvas");
  private context = this.canvas.getContext("2d")!;
  private large = document.createElement("canvas");
  private pixels = new Uint8Array(768 * 768 * 4);
  private image = this.context.createImageData(768, 768);
  constructor(private renderer: T.WebGLRenderer) {
    this.scene.background = new T.Color(0xd9e3e5);
    this.target.texture.colorSpace = T.SRGBColorSpace;
    const sun = this.sun;
    this.scene.add(sun.target);
    this.scene.add(this.place.group, sun, new T.HemisphereLight(0xfff9ed, 0xba9988, 1.9));
    this.large.width = this.large.height = 768;
    this.canvas.width = this.canvas.height = 384;
  }
  private picture(actor: ChrActor, batch: ChrBatch, off: boolean, front = false) {
    const { root: r, draft: d } = actor;
    const h =
      actor.figureData?.height ??
      (Math.max(...d.model.parts.map((p) => p.y + p.height / 2)) * d.scale) / 1000 + (d.rig.legs.length ? 0 : 0.46);
    const span = Math.max(h * 0.67, 0.66, ...d.model.parts.map((p) => (Math.abs(p.z) + p.depth / 2) * d.scale * 0.0014));
    const cam = this.camera;
    cam.left = cam.bottom = -span;
    cam.right = cam.top = span;
    cam.updateProjectionMatrix();
    const y = r.y + h * 0.46;
    cam.position.set(front ? 1.5 : 6, y + 0.88, r.z + (front ? 6 : 0.55));
    cam.lookAt(0, y, r.z);
    if (!off) this.scene.add(batch.group);
    this.sun.position.set(4, 7 + y, r.z + 3);
    this.sun.target.position.set(0, y, r.z);
    const g = this.renderer,
      enabled = g.shadowMap.enabled,
      auto = g.shadowMap.autoUpdate,
      original = g.getRenderTarget(),
      xr = g.xr.enabled;
    try {
      g.shadowMap.enabled = g.shadowMap.autoUpdate = true;
      g.xr.enabled = false;
      g.setRenderTarget(this.target);
      g.render(this.scene, cam);
      g.readRenderTargetPixels(this.target, 0, 0, 768, 768, this.pixels);
    } finally {
      g.setRenderTarget(original);
      g.shadowMap.enabled = enabled;
      g.shadowMap.autoUpdate = auto;
      g.xr.enabled = xr;
      batch.group.removeFromParent();
    }
    const stride = 768 * 4;
    for (let i = 0; i < 768; i++)
      this.image.data.set(this.pixels.subarray(i * stride, (i + 1) * stride), (767 - i) * stride);
    this.large.getContext("2d")!.putImageData(this.image, 0, 0);
    this.context.imageSmoothingQuality = "high";
    this.context.drawImage(this.large, 0, 0, 384, 384);
    return this.canvas.toDataURL("image/png");
  }
  preview: ChrPreview = (draft, moments) => this.stride(draft, moments, -10.6);
  stride(draft: ChrDraft, moments: number[], center: number, off = false) {
    const a = new ChrActor(draft),
      pose = a.pose,
      batch = new ChrBatch([a]),
      measures = new ChrMeasures(pose);
    const pictures: string[] = [],
      phases: number[] = [];
    let spent = 0,
      samples = 0;
    // Warm up on the same surface. Replay to each requested phase, including
    // an out-of-order request, instead of seeking a stateful pose by time.
    try {
      for (const moment of moments) {
        const frame = chrMoment(a, moment, center, batch);
        spent += frame.spent;
        samples += frame.samples;
        phases.push(frame.phase);
        pictures.push(this.picture(a, batch, off));
      }
      pose.reset();
      for (let k = 0; k < 4200; k++) {
        a.route(k * chrStep, chrEye, true);
        pose.step(a.root, chrStep, chrGround, a.input);
        measures.sample(pose, a.input.reach);
        if (a.root.yaw >= 2 * Math.PI) break;
      }
      return {
        pictures,
        phases,
        balanceMm: measures.balanceMm,
        slipMm: measures.slipMm,
        heightMm: measures.heightMm,
        reachMm: measures.reachMm,
        supportFraction: measures.supportFraction,
        cost: {
          basis: "One actor, page work per fixed step including part matrices, excluding drawing and pictures",
          ms: spent / Math.max(1, samples),
          draws: batch.draws,
          triangles: batch.triangles,
          textureSlots: a.figureData ? 3 : 1, // Shadow, pose palette and cloth or hair.
        },
      };
    } finally {
      batch.dispose();
    }
  }
  lever(draft: ChrDraft) {
    const a = new ChrActor(draft),
      b = new ChrBatch([a]);
    a.root.z = chrEnd;
    a.input.look = chrEye;
    a.input.reach = chrLever;
    try {
      for (let i = 0; i < 60; i++) a.pose.step(a.root, chrStep, chrGround, a.input);
      b.begin();
      b.bindings[0].solve();
      b.draw(0, 0);
      b.finish();
      return this.picture(a, b, false, true);
    } finally {
      b.dispose();
    }
  }
  dispose() {
    this.sun.shadow.dispose();
    this.target.dispose();
    this.place.dispose();
  }
}
