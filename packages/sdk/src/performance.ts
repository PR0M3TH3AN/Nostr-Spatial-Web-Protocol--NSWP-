import * as T from "three";
import { FrameWindow } from "./frame-window.js";
import type { Controls } from "./ui/model.js";

export interface MonitorDetail {
  surface?: string;
  saved?: number | null;
  reduced?: number;
  instances?: string;
  plants?: { high: number; mid: number; low: number };
}

export interface MonitorReading {
  fps: number;
  peakMs: number;
  hz?: number;
  triangles: number;
  calls: number;
  views: number;
  detail?: MonitorDetail;
}

export interface MonitorOptions {
  /** Local LOD rows, sampled only when the display refreshes. */
  detail?: () => MonitorDetail | undefined;
  blocked?: () => boolean;
  /** Optional trusted host hook. No geometry, pose or identity leaves the panel. */
  sample?: (elapsedMs: number, appFps: number, sessionHz?: number) => void;
}

function paint(g: CanvasRenderingContext2D, r?: MonitorReading) {
  g.clearRect(0, 0, 512, g.canvas.height);
  g.fillStyle = "rgba(17,19,22,.94)";
  g.beginPath();
  g.roundRect(0, 0, 512, g.canvas.height, 19);
  g.fill();
  g.textBaseline = "middle";
  const label = (text: string, x: number, y: number, size = 25, bold = false) => {
    g.font = (bold ? "bold " : "") + size + "px system-ui";
    g.fillStyle = bold ? "#fff" : "#c9ced5";
    g.fillText(text, x, y, 488 - x);
  };
  if (!r) {
    label("Sampling VR frames…", 22, g.canvas.height / 2, 32, true);
    return;
  }
  label(r.fps + " FPS", 20, 37, 38, true);
  label((r.hz ? r.hz + " Hz    " : "") + "Peak " + r.peakMs + " ms", 209, 38);
  label(r.triangles.toLocaleString("en-US") + " tris", 22, 88, 26, true);
  label(r.calls + " calls", 244, 88, 26, true);
  label(r.views === 2 ? "2 eyes" : "1 view", 402, 88);
  if (!r.detail) return;
  g.fillStyle = "#51555b";
  g.fillRect(22, 115, 468, 2);
  const d = r.detail;
  if (d.saved !== undefined) {
    label(d.surface ?? "Terrain LOD", 22, 143);
    label(d.saved === null ? "—" : d.saved + "% saved" + (d.reduced === undefined ? "" : " · " + d.reduced + " tiles"), 194, 143, 25, true);
  }
  if (d.plants) {
    label(d.instances ?? "Plants H/M/L", 22, 184);
    label([d.plants.high, d.plants.mid, d.plants.low].join(" / "), 194, 184, 26, true);
  }
}

// One unlit quad,
// shared by both eye views. No second render, GPU query or scene walk.
class Panel {
  private readonly clock = new FrameWindow();
  private readonly ctx = document.createElement("canvas").getContext("2d")!;
  readonly panel: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>;
  reading?: MonitorReading;

  constructor(scene: T.Scene, private readonly session: XRSession, private readonly options: MonitorOptions) {
    const canvas = this.ctx.canvas;
    canvas.width = 512;
    canvas.height = options.detail ? 216 : 120;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = T.LinearFilter;
    this.panel = new T.Mesh(new T.PlaneGeometry(.416, .416 * canvas.height / canvas.width), new T.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false,
    }));
    this.panel.visible = false;
    this.panel.name = "nswp-performance";
    this.panel.renderOrder = 10000;
    this.panel.raycast = () => {};
    scene.add(this.panel);
    // A sleeping headset may stop frames entirely until visibility returns.
    session.addEventListener("visibilitychange", this.suspend);
  }

  suspend = () => {
    this.panel.visible = false;
    this.clock.reset();
    this.reading = undefined;
    this.hz = undefined;
  };

  private hz?: number;
  before(camera: T.Camera, visible: boolean) {
    const panel = this.panel;
    const state = this.session.visibilityState;
    if (!visible || state === "hidden" || state === "visible-blurred") return this.suspend();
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

  after(renderer: T.WebGLRenderer) {
    if (!this.panel.visible) return;
    const hz = this.session.frameRate;
    if (hz !== this.hz) {
      this.clock.reset();
      this.hz = hz;
    }
    const timing = this.clock.tick(performance.now());
    if (!timing) return;
    const { calls, triangles } = renderer.info.render;
    const xr = renderer.xr;
    this.reading = {
      fps: Math.round(timing.fps), peakMs: timing.peakMs, calls, triangles,
      views: xr.getCamera().cameras.length, hz, detail: this.options.detail?.(),
    };
    paint(this.ctx, this.reading);
    this.options.sample?.(timing.elapsed, timing.fps, hz);
    this.panel.material.map!.needsUpdate = true;
  }

  dispose() {
    this.suspend();
    this.session.removeEventListener("visibilitychange", this.suspend);
    this.panel.removeFromParent();
    this.panel.geometry.dispose();
    this.panel.material.map!.dispose();
    this.panel.material.dispose();
  }
}

/** Install at most once per renderer. Only wrap scene callbacks while the visitor has the display on. */
export function createPerformanceMonitor(renderer: T.WebGLRenderer, scene: T.Scene, options: MonitorOptions = {}) {
  let panel: Panel | undefined;
  let detach: (() => void) | undefined;
  const stop = () => {
    detach?.();
    detach = undefined;
    panel?.dispose();
    panel = undefined;
  };
  const toggle = () => {
    if (panel) return stop();
    const xr = renderer.xr;
    const session = xr.getSession();
    if (!xr.isPresenting || !session) return;
    const current = new Panel(scene, session, options);
    panel = current;
    const before = scene.onBeforeRender, after = scene.onAfterRender;
    const begin: typeof before = function (...args) {
      before.apply(scene, args);
      if (panel !== current) return;
      if (args[0] !== renderer || !xr.enabled || args[2] !== xr.getCamera()) {
        current.panel.visible = false;
        return;
      }
      try {
        current.before(args[2], !document.hidden && !options.blocked?.());
      } catch {
        stop();
      }
    };
    const end: typeof after = function (...args) {
      if (panel === current && args[0] === renderer && xr.enabled && args[2] === xr.getCamera()) {
        try {
          current.after(renderer);
        } catch {
          stop();
        }
      }
      after.apply(scene, args);
    };
    scene.onBeforeRender = begin;
    scene.onAfterRender = end;
    const suspend = () => current.suspend();
    session.addEventListener("end", stop);
    document.addEventListener("visibilitychange", suspend);
    detach = () => {
      session.removeEventListener("end", stop);
      document.removeEventListener("visibilitychange", suspend);
      if (scene.onBeforeRender === begin) scene.onBeforeRender = before;
      if (scene.onAfterRender === end) scene.onAfterRender = after;
    };
  };
  return {
    toggle, stop, options,
    get active() { return !!panel; },
    get reading() { return panel?.reading; },
    get panel() { return panel?.panel; },
  };
}
export type PerformanceMonitor = ReturnType<typeof createPerformanceMonitor>;

export function addPerformanceControl(controls: Controls, renderer: T.WebGLRenderer, monitor: PerformanceMonitor) {
  if (controls.has("vr-performance")) return;
  controls.add({
    id: "vr-performance", section: "view", icon: "vr", label: "Performance monitor",
    hidden: () => !renderer.xr.isPresenting,
    on: () => monitor.active,
    act() {
      monitor.toggle();
      controls.add();
    },
  });
}
