import type { PreviewMode } from "./editor-preview.js";

export type Place = {
  mode: "editor" | "explore" | "player";
  preview: PreviewMode;
  scale: number;
  x: number;
  y: number;
  z: number;
};
type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

// One asynchronous query at most once per second. Never wait on a result,
// touch another owner's query, or query GPU identity.
export class FrameProbe {
  blocked = false;
  private timer?: Timer | null;
  private gl?: WebGL2RenderingContext;
  private pending?: WebGLQuery;
  private active = false;
  private next = 0;
  private updateStart?: number;
  private last?: number;
  private longest = -1;
  worst?: Place;
  hardware: { cpuMs: number | null; gpuMs: number | null; heapMiB: number | null } = {
    cpuMs: null,
    gpuMs: null,
    heapMiB: null,
  };

  update(now: number) {
    this.updateStart = now;
  }
  begin(context: WebGLRenderingContext | WebGL2RenderingContext, now: number) {
    if (now < this.next) return;
    this.next = now + 1000;
    try {
      const bytes = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
      if (bytes !== undefined && Number.isFinite(bytes) && bytes >= 0)
        this.hardware.heapMiB = Math.max(this.hardware.heapMiB ?? 0, bytes / 1048576);
    } catch {
      /* Heap measurements are optional. */
    }
    if (!("createQuery" in context) || this.timer === null) return;
    try {
      const gl = (this.gl = context);
      const ext = (this.timer ??= gl.getExtension("EXT_disjoint_timer_query_webgl2") as Timer | null);
      if (!ext || gl.isContextLost()) return;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (this.pending) {
        if (!disjoint) {
          if (!gl.getQueryParameter(this.pending, gl.QUERY_RESULT_AVAILABLE)) return;
          const ns = gl.getQueryParameter(this.pending, gl.QUERY_RESULT);
          if (Number.isFinite(ns) && ns >= 0) this.hardware.gpuMs = Math.max(this.hardware.gpuMs ?? 0, ns / 1e6);
        }
        gl.deleteQuery(this.pending);
        this.pending = undefined;
      }
      if (disjoint || gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
      const q = gl.createQuery();
      if (!q) return;
      this.pending = q;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      this.active = true;
    } catch {
      this.dispose();
    }
  }
  end(now: number, place: () => Place | undefined) {
    if (this.active && this.timer) {
      try {
        this.gl!.endQuery(this.timer.TIME_ELAPSED_EXT);
      } catch {
        this.dispose();
      }
      this.active = false;
    }
    if (this.blocked) return;
    if (this.updateStart !== undefined && now >= this.updateStart)
      this.hardware.cpuMs = Math.max(this.hardware.cpuMs ?? 0, now - this.updateStart);
    this.updateStart = undefined;
    if (this.last !== undefined && now - this.last > this.longest) {
      this.longest = now - this.last;
      this.worst = place();
    }
    this.last = now;
  }
  get peakMs() {
    return this.longest;
  }
  pause() {
    this.last = this.updateStart = undefined;
  }
  dispose() {
    const gl = this.gl;
    if (gl && this.pending) {
      try {
        if (this.active && this.timer && gl.getQuery(this.timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === this.pending)
          gl.endQuery(this.timer.TIME_ELAPSED_EXT);
        gl.deleteQuery(this.pending);
      } catch {
        /* Context already gone. */
      }
    }
    this.pending = undefined;
    this.active = false;
    this.timer = null;
    this.pause();
  }
}
