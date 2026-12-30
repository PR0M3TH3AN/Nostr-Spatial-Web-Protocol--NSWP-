import * as T from "three";
import { chrFlat, chrGait } from "../../../packages/sdk/src/characters/index.js";
import { ChrActor } from "./character-course.js";
import { chrExample, chrNames } from "./character-examples.js";
import type { ChrDraft } from "./character-commands.js";
import { ChrBatch } from "./character-draw.js";

// Studio strips and distant views sample the same flat-ground walk.
// A gesture preview holds the root and starts with a single greeting.
export function chrCardStep(a: ChrActor, frames: number, ticks: number, gesture = false, greet = false) {
  const w = a.pose.walk;
  chrGait(w.gait, a.speed, w.length, a.draft.motion.dials);
  const dt = gesture ? 0.045 : Math.min(0.09, 1 / (frames * 3 * w.gait.frequency));
  if (greet) a.pose.play();
  for (let k = 0; k < ticks; k++) {
    if (!gesture) a.root.z += dt * a.speed;
    a.pose.step(a.root, dt, chrFlat);
  }
  return dt;
}

// Bake a single short strip for the six tiles together, one frame per refresh.
// All instances, including different figures, go through the world renderer.
const chrSide = 144,
  chrWide = 3 * chrSide,
  chrTall = 3 * chrSide,
  chrFrames = 12;
export class ChrCards {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-1.5, 1.5, 1.5, -1.5, 0.01, 20);
  private frames: HTMLCanvasElement[][] = [];
  private actors: ChrActor[];
  private batch: ChrBatch;
  private target = new T.WebGLRenderTarget(chrWide, chrTall, { samples: 2 });
  private pixels = new Uint8Array(chrWide * chrTall * 4);
  private sheet = document.createElement("canvas");
  private context = this.sheet.getContext("2d")!;
  private image = this.context.createImageData(chrWide, chrTall);
  private current = 0;
  private replay = 0;
  constructor(
    private renderer: T.WebGLRenderer,
    drafts?: ChrDraft[],
    private gesturesFrom = Infinity,
  ) {
    this.actors = drafts ? drafts.map((d) => new ChrActor(d)) : chrNames.map((id) => new ChrActor(chrExample(id)));
    this.batch = new ChrBatch(this.actors,null);
    const sun = new T.DirectionalLight(0xffedd3, 2.2);
    sun.position.set(4, 7, 5);
    this.scene.add(this.batch.group, sun, new T.HemisphereLight(0xfffaf2, 0xb19b93, 1.95));
    this.scene.background = new T.Color(0x425359);
    this.target.texture.colorSpace = T.SRGBColorSpace;
    this.camera.position.z = 5;
    this.sheet.width = chrWide;
    this.sheet.height = chrTall;
    for (const a of this.actors) a.ground = chrFlat;
  }
  picture(i: number) {
    if (this.replay && i < this.gesturesFrom && this.actors[i]) {
      const rate = this.actors[i].pose.walk.gait.frequency;
      return this.frames[(chrFrames - 1 + Math.floor(this.replay * rate * chrFrames * 0.115)) % chrFrames][i];
    }
    return this.frames[this.current]?.[i] ?? null;
  }
  next() {
    if (this.frames.length === chrFrames) {
      this.replay++;
      this.current = (this.current + 1) % chrFrames;
      return;
    }
    const batch = this.batch;
    batch.begin();
    this.actors.forEach((a, i) => {
      const d = a.draft,
        b = batch.bindings[i],
        w = a.pose.walk;
      const h = a.figureData?.height ?? Math.max(...d.model.parts.map((p) => (p.y + p.height / 2) * d.scale * 0.001));
      let width = Math.max(
        ...d.model.parts.map((p) => Math.max(Math.abs(p.x) * 2 + p.width, Math.abs(p.z) * 2 + p.depth) * d.scale * 0.001),
      );
      if (a.figureData) {
        const xyz = a.figureData.levels[0].position;
        for (let k = 0; k < xyz.length; k += 3) width = Math.max(width, 2 * Math.abs(xyz[k]), 2 * Math.abs(xyz[k + 2]));
      }
      const scale = 0.79 / Math.max(h, width);
      const gesture = i >= this.gesturesFrom;
      chrCardStep(a, chrFrames, this.frames.length || gesture ? 3 : 60, gesture, gesture && !this.frames.length);
      b.solve();
      const angle = gesture ? 0.22 : 0.74;
      b.card = true;
      b.frame = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(scale, scale, scale));
      b.frame.setPosition(
        (i % 3) - 1 - scale * Math.sin(angle) * a.root.z,
        1 - Math.floor(i / 3) - scale * (h * 0.48 + (w.feet.length ? 0 : 0.35)),
        -scale * Math.cos(angle) * a.root.z,
      );
      batch.draw(i, 0);
    });
    batch.finish();
    const g = this.renderer,
      xr = g.xr.enabled,
      before = g.getRenderTarget();
    try {
      g.xr.enabled = false;
      g.setRenderTarget(this.target);
      g.render(this.scene, this.camera);
      g.readRenderTargetPixels(this.target, 0, 0, chrWide, chrTall, this.pixels);
    } finally {
      g.setRenderTarget(before);
      g.xr.enabled = xr;
    }
    const stride = 4 * chrWide;
    for (let row = 0; row < chrTall; row++)
      this.image.data.set(this.pixels.subarray(row * stride, (row + 1) * stride), (chrTall - row - 1) * stride);
    this.context.putImageData(this.image, 0, 0);
    this.current = this.frames.length;
    this.frames.push(
      this.actors.map((_, i) => {
        const tile = document.createElement("canvas");
        tile.width = tile.height = chrSide;
        tile.getContext("2d")!.drawImage(this.sheet, -(i % 3) * chrSide, -Math.floor(i / 3) * chrSide);
        return tile;
      }),
    );
    if (this.frames.length === chrFrames) this.dispose();
  }
  dispose() {
    this.batch.dispose();
    this.target.dispose();
  }
}

// A side view of the actual first leg at rest. Its framing follows the hip
// and sole, so moving the knee changes the point, never the magnification.
export function chrJointPicture(g: T.WebGLRenderer, a: ChrActor, selected: number, front = false, close = false) {
  const batch = new ChrBatch([new ChrActor(a.draft)],null),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 15);
  const b = batch.bindings[0],
    r = a.pose.rig,
    i = r.legs[0]?.first;
  const center = new T.Vector3();
  let span = 0;
  if (close && i !== undefined) {
    const hip = r.bones[i].rest,
      sole = r.bones[i + 2].rest;
    center.copy(hip).lerp(new T.Vector3().copy(sole), 0.5);
    span = Math.max(0.06, center.distanceTo(sole) * 1.45, center.distanceTo(r.bones[selected].rest) * 1.15);
  } else {
    const bounds = new T.Box3();
    if (a.figureData) {
      const sign = a.figureData.forward === "-Z" ? -1 : 1;
      bounds.setFromArray(a.figureData.levels[0].position).applyMatrix4(new T.Matrix4().makeScale(sign, 1, sign));
    }
    for (const b of r.bones) bounds.expandByPoint(new T.Vector3().copy(b.rest));
    bounds.getCenter(center);
    const size = bounds.getSize(new T.Vector3());
    span = Math.max(0.1, size.y, front ? size.x : size.z) * 0.68;
  }
  camera.zoom = 1 / span;
  camera.updateProjectionMatrix();
  camera.position.copy(center).add(front ? new T.Vector3(0, 0, 6) : new T.Vector3(-6, 0, 0));
  camera.lookAt(center);
  scene.background = new T.Color(0x364043);
  scene.add(batch.group, new T.HemisphereLight(0xfff8f0, 0xdfc8ad, 3));
  const tile = document.createElement("canvas"),
    n = 256;
  tile.width = tile.height = n;
  const ctx = tile.getContext("2d")!,
    target = new T.WebGLRenderTarget(n, n, { samples: 4 });
  target.texture.colorSpace = T.SRGBColorSpace;
  const pixels = new Uint8Array(n * n * 4);
  const xr = g.xr.enabled,
    before = g.getRenderTarget();
  try {
    batch.begin();
    for (let j = 0; j < r.bones.length; j++)
      b.matrices[j].makeTranslation(r.bones[j].rest.x, r.bones[j].rest.y, r.bones[j].rest.z);
    b.card = true;
    batch.draw(0, 0);
    batch.finish();
    g.xr.enabled = false;
    g.setRenderTarget(target);
    g.render(scene, camera);
    g.readRenderTargetPixels(target, 0, 0, n, n, pixels);
    const image = ctx.createImageData(n, n);
    for (let row = 0; row < n; row++) image.data.set(pixels.subarray(row * 4 * n, (row + 1) * 4 * n), (n - row - 1) * 4 * n);
    ctx.putImageData(image, 0, 0);
    const points = r.bones.map((j, index) => {
      const v = new T.Vector3().copy(j.rest).project(camera);
      return { x: (1 + v.x) / 2, y: (1 - v.y) / 2, index };
    });
    const visible = points.filter((p) =>
      close ? p.index >= i && p.index <= i + 2 : p.index !== 3 || Object.values(r.parts).includes(3),
    );
    ctx.beginPath();
    for (const q of visible) {
      const parent = visible.find((t) => t.index === r.bones[q.index].parent);
      if (!parent) continue;
      ctx.moveTo(q.x * n, q.y * n);
      ctx.lineTo(parent.x * n, parent.y * n);
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#162629";
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#b1eae0";
    ctx.stroke();
    for (const q of [...visible, points[selected]]) {
      const active = q.index === selected;
      ctx.beginPath();
      ctx.arc(q.x * n, q.y * n, active ? 9 : 4, 0, Math.PI * 2);
      ctx.fillStyle = active ? "#ffe469" : "#acfff0";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#162629";
      ctx.stroke();
    }
    return { tile, points: visible, span };
  } finally {
    g.setRenderTarget(before);
    g.xr.enabled = xr;
    target.dispose();
    batch.dispose();
  }
}
