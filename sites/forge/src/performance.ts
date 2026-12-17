import * as T from "three";
import type { Planting } from "./planting.js";

type Terrain = { full: number; triangles: number; reduced: number };

// One tick per completed scene render, after both eyes. Never use the
// simulation step (clamped), head pose, or an independent window RAF.
export class FrameWindow {
  private start?: number;
  private previous = 0;
  private frames = 0;
  private longest = 0;

  reset() {
    this.start = undefined;
    this.frames = this.longest = 0;
  }

  tick(now: number) {
    if (this.start === undefined) {
      this.start = this.previous = now;
      return;
    }
    this.longest = Math.max(this.longest, now - this.previous);
    this.previous = now;
    this.frames++;
    const elapsed = now - this.start;
    if (elapsed < 500) return;
    const result = { fps: Math.round(this.frames * 1000 / elapsed), peakMs: Math.round(this.longest) };
    this.reset();
    this.start = now;
    return result;
  }
}

export function detailReading(terrain: Terrain, planting: Planting) {
  // Selected geometry before frustum culling. Count copies, not draw calls.
  const plants = { high: 0, mid: 0, low: 0 };
  for (const mesh of planting.batches.values()) {
    if (!mesh.visible) continue;
    const level = mesh.userData.detail;
    plants[level === 0 ? "low" : level === 1 ? "mid" : "high"] += mesh.count;
  }
  const saved = terrain.full ? Math.round(100 * (terrain.full - terrain.triangles) / terrain.full) : null;
  return { saved, reduced: terrain.reduced, plants };
}

type Reading = ReturnType<typeof detailReading> & {
  fps: number; peakMs: number; hz?: number; triangles: number; calls: number; views: number;
};

function paint(g: CanvasRenderingContext2D, r?: Reading) {
  g.clearRect(0, 0, 512, 216);
  g.fillStyle = "rgba(17,19,22,.94)";
  g.beginPath();
  g.roundRect(0, 0, 512, 216, 19);
  g.fill();
  g.textBaseline = "middle";
  const label = (text: string, x: number, y: number, size = 25, bold = false) => {
    g.font = (bold ? "bold " : "") + size + "px system-ui";
    g.fillStyle = bold ? "#fff" : "#c9ced5";
    g.fillText(text, x, y, 488 - x);
  };
  if (!r) {
    label("Sampling VR frames…", 22, 107, 32, true);
    return;
  }
  label(r.fps + " FPS", 20, 37, 38, true);
  label((r.hz ? r.hz + " Hz    " : "") + "Peak " + r.peakMs + " ms", 209, 38);
  label(r.triangles.toLocaleString("en-US") + " tris", 22, 88, 26, true);
  label(r.calls + " calls", 244, 88, 26, true);
  label(r.views === 2 ? "2 eyes" : "1 view", 402, 88);
  g.fillStyle = "#51555b";
  g.fillRect(22, 115, 468, 2);
  label("Terrain LOD", 22, 143);
  label(r.saved === null ? "—" : r.saved + "% saved · " + r.reduced + " tiles", 194, 143, 25, true);
  label("Plants H/M/L", 22, 184);
  label([r.plants.high, r.plants.mid, r.plants.low].join(" / "), 194, 184, 26, true);
}

// Local to the editor's XR session, including Explore. One unlit quad,
// shared by both eye views. No second render, GPU query or scene walk.
export class PerformanceMonitor {
  private readonly clock = new FrameWindow();
  private readonly ctx = document.createElement("canvas").getContext("2d")!;
  readonly panel: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  reading?: Reading;

  constructor(scene: T.Scene, private readonly session: XRSession) {
    const canvas = this.ctx.canvas;
    canvas.width = 512;
    canvas.height = 216;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    this.panel = new T.Mesh(new T.PlaneGeometry(.416, .1755), new T.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false,
    }));
    this.panel.visible = false;
    this.panel.name = "forge-performance";
    this.panel.renderOrder = 10000;
    this.panel.raycast = () => {};
    scene.add(this.panel);
    // A sleeping headset may stop frames entirely until visibility returns.
    session.addEventListener("visibilitychange", this.pause);
  }

  private pause = () => {
    this.panel.visible = false;
    this.clock.reset();
    this.reading = undefined;
  };

  before(camera: T.Camera, visible: boolean) {
    const panel = this.panel;
    const state = this.session.visibilityState;
    if (!visible || state === "hidden" || state === "visible-blurred") return this.pause();
    if (!panel.visible) {
      paint(this.ctx);
      panel.material.map!.needsUpdate = true;
      panel.visible = true;
    }
    // Three has already updated the scene matrices and the stereo camera.
    // Keep the centre clear and put both eyes on the same physical plane.
    panel.quaternion.setFromRotationMatrix(camera.matrixWorld);
    panel.position.set(-.34, .32, -1.2).applyMatrix4(camera.matrixWorld);
    panel.updateMatrixWorld(true);
  }

  after(renderer: T.WebGLRenderer, terrain: Terrain, planting: Planting) {
    if (!this.panel.visible) return;
    const timing = this.clock.tick(performance.now());
    if (!timing) return;
    const { calls, triangles } = renderer.info.render;
    const xr = renderer.xr;
    this.reading = {
      ...timing, calls, triangles, views: xr.getCamera().cameras.length, hz: this.session.frameRate,
      ...detailReading(terrain, planting),
    };
    paint(this.ctx, this.reading);
    this.panel.material.map!.needsUpdate = true;
  }

  dispose() {
    this.session.removeEventListener("visibilitychange", this.pause);
    this.panel.removeFromParent();
    this.panel.geometry.dispose();
    this.panel.material.map!.dispose();
    this.panel.material.dispose();
  }
}
