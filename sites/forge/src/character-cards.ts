import * as T from "three";
import { chrFlat, chrGait } from "../../../packages/sdk/src/characters/index.js";
import { ChrActor } from "./character-course.js";
import { chrExample, chrNames } from "./character-examples.js";
import { ChrBatch } from "./character-draw.js";

// Bake a single short strip for the six tiles together, one frame per refresh.
// All instances, including different figures, go through the world renderer.
const chrSide = 144,
  chrWide = 3 * chrSide,
  chrTall = 2 * chrSide,
  chrFrames = 12;
export class ChrCards {
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-1.5, 1.5, 1, -1, 0.01, 20);
  private frames: HTMLCanvasElement[][] = [];
  private actors = chrNames.map((id) => new ChrActor(chrExample(id)));
  private batch = new ChrBatch(this.actors);
  private target = new T.WebGLRenderTarget(chrWide, chrTall, { samples: 2 });
  private pixels = new Uint8Array(chrWide * chrTall * 4);
  private sheet = document.createElement("canvas");
  private context = this.sheet.getContext("2d")!;
  private image = this.context.createImageData(chrWide, chrTall);
  private current = 0;
  constructor(private renderer: T.WebGLRenderer) {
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
    return this.frames[this.current]?.[i] ?? null;
  }
  next() {
    if (this.frames.length === chrFrames) {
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
      const width = Math.max(...d.model.parts.map((p) => (Math.abs(p.x) * 2 + p.width) * d.scale * 0.001));
      const scale = 0.79 / Math.max(h, width);
      chrGait(w.gait, a.speed, w.length, d.motion.dials);
      const dt = 1 / (chrFrames * 3 * w.gait.frequency);
      for (let k = 0; k < (this.frames.length ? 3 : 60); k++) {
        a.root.z += dt * a.speed;
        a.pose.step(a.root, dt, chrFlat);
      }
      b.solve();
      const angle = 0.58;
      b.card = true;
      b.frame = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(scale, scale, scale));
      b.frame.setPosition(
        (i % 3) - 1 - scale * Math.sin(angle) * a.root.z,
        0.5 - Math.floor(i / 3) - scale * (h * 0.48 + (w.feet.length ? 0 : 0.35)),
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
export function chrKneePicture(g: T.WebGLRenderer, a: ChrActor) {
  const batch = new ChrBatch([new ChrActor(a.draft)]),
    scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 15);
  const b = batch.bindings[0],
    r = a.pose.rig,
    i = r.legs[0].first;
  const hip = r.bones[i].rest,
    sole = r.bones[i + 2].rest,
    knee = r.bones[i + 1].rest;
  const center = new T.Vector3().copy(hip).lerp(new T.Vector3().copy(sole), 0.5);
  const span = Math.max(0.06, center.distanceTo(sole) * 1.45, center.distanceTo(knee) * 1.15);
  camera.zoom = 1 / span;
  camera.updateProjectionMatrix();
  camera.position.copy(center).add(new T.Vector3(-5, 0.1, 0.32));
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
    const p = new T.Vector3().copy(knee).project(camera);
    ctx.beginPath();
    ctx.arc(((1 + p.x) * n) / 2, ((1 - p.y) * n) / 2, 12, 0, 2 * Math.PI);
    ctx.strokeStyle = "#332818";
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = "#ffef80";
    ctx.lineWidth = 5;
    ctx.stroke();
    return tile;
  } finally {
    g.setRenderTarget(before);
    g.xr.enabled = xr;
    target.dispose();
    batch.dispose();
  }
}
