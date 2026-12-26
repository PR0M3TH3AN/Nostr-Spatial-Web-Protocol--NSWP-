/**
 * The stars between two worlds as a drawing of their own (`nswp-sdk/stars`), for a page that has no three.js or isn't to wait
 * for it: the room held on arriving in a headset (arrive.ts), a client's page over the frame a world stands in. The same
 * streaks as a crossing's own (hyperspace.ts), at the same moment.
 *
 *   import { createStars, flatView, starsClock } from "nswp-sdk/stars";
 *   const stars = createStars(canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false }));
 *   const clock = starsClock();
 *   // each frame, `seconds` since the last one:
 *   stars?.draw([flatView(canvas.width, canvas.height)], { time: clock(seconds, moving) });
 *
 * It asks nothing of the page: no document, no window, no media query. So it runs in a worker, on an OffscreenCanvas, where
 * a page that is busy loading can't hold it up. Whether things may move is the caller's to know, from the visitor's own
 * setting and their device's (`prefers-reduced-motion`).
 */
import { HYPERSPACE, hyperspaceField } from "./hyperspace.js";
export { HYPERSPACE, hyperspaceClock as starsClock, hyperspaceTime as starsTime } from "./hyperspace.js";

/** One eye: its part of the target in pixels, WebXR's own two matrices, and where it is from the pattern's middle, in metres. */
export interface StarsView {
  x: number;
  y: number;
  width: number;
  height: number;
  proj: Float32Array | readonly number[];
  /** World to eye: `view.transform.inverse.matrix`. */
  view: Float32Array | readonly number[];
  eye?: readonly [number, number, number];
}

export interface StarsFrame {
  /** The pattern's time (`starsClock`). */
  time: number;
  /** The level way the streaks come from, a unit vector as [x, z]. Ahead (-Z) unless said. */
  front?: readonly [number, number];
  /**
   * How far the far end is open, 0 to 1: from its middle outwards the stars give way to what is behind the canvas, which
   * has to have alpha, premultiplied as a canvas has it unless told otherwise.
   */
  open?: number;
}

export interface Stars {
  /**
   * Draw one frame, all of it, into the framebuffer bound now. "ground": its program is still being made, and the plain
   * ground stands there meanwhile. "lost": nothing was drawn, and nothing will be: the context is gone, or can't draw it.
   * Make another on a context that came back.
   */
  draw(views: readonly StarsView[], frame: StarsFrame): "stars" | "ground" | "lost";
  /** Let go of what it made. The context is the caller's. */
  dispose(): void;
}

const VERTEX = `#version 300 es
in vec2 corner;
uniform mat4 proj, view;
out vec3 ray;
void main() {
  ray = (inverse(proj) * vec4(corner, -1.0, 1.0)).xyz * mat3(view);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec3 ray;
uniform vec3 front, eye, uBlue;
uniform float uTime, uLayers, opening;
out vec4 colour;
${hyperspaceField}
void main() {
  vec3 v = normalize(ray);
  vec3 right = vec3(-front.z, 0.0, front.x);
  vec3 D = vec3(dot(v, right), v.y, dot(v, front));
  float alpha = 1.0;
  if (opening > 0.0) alpha = smoothstep(-min(0.16, 0.3 * opening), 0.0, 1.0 - D.z - 2.16 * opening * opening);
  vec3 c = hyperspace(D, vec2(dot(eye, right), eye.y), dot(eye, front), true);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  colour = vec4(c * alpha, alpha);
}`;
const NAMES = ["proj", "view", "front", "eye", "uBlue", "uTime", "uLayers", "opening"] as const;

const linear = (hex: string): number[] =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });

/**
 * The drawing, in a WebGL 2 context of the caller's; null where there is none, or it is lost. Making it doesn't wait for
 * its program where the browser makes one on a thread of its own. `layers`: walls of streaks, 2 (a headset, a phone) or 3.
 */
export function createStars(gl: WebGL2RenderingContext | null | undefined, o: { layers?: 2 | 3 } = {}): Stars | null {
  if (!gl || gl.isContextLost()) return null;
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const program = gl.createProgram();
  const shape = gl.createVertexArray();
  const corners = gl.createBuffer();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.bindAttribLocation(program, 0, "corner");
  gl.linkProgram(program);
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const blue = linear(HYPERSPACE.blue);
  const [r, g, b] = HYPERSPACE.ground.map((v) => v / 255) as [number, number, number];
  let at: Record<(typeof NAMES)[number], WebGLUniformLocation | null> | null = null;
  let done = false;
  return {
    draw(views, { time, front = [0, -1], open = 0 }) {
      if (done || gl.isContextLost()) return "lost";
      if (!at && (!parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))) {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return "lost";
        at = Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(program, n)])) as NonNullable<typeof at>;
      }
      const alpha = open > 0 ? 0 : 1;
      gl.clearColor(r * alpha, g * alpha, b * alpha, alpha);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!at) return "ground";
      gl.useProgram(program);
      gl.bindVertexArray(shape);
      gl.uniform3f(at.front, front[0], 0, front[1]);
      gl.uniform3f(at.uBlue, blue[0]!, blue[1]!, blue[2]!);
      gl.uniform1f(at.uTime, time);
      gl.uniform1f(at.uLayers, o.layers ?? HYPERSPACE.layers);
      gl.uniform1f(at.opening, Math.min(1, Math.max(0, open)));
      for (const v of views) {
        gl.viewport(v.x, v.y, v.width, v.height);
        gl.uniformMatrix4fv(at.proj, false, v.proj);
        gl.uniformMatrix4fv(at.view, false, v.view);
        gl.uniform3f(at.eye, v.eye?.[0] ?? 0, v.eye?.[1] ?? 0, v.eye?.[2] ?? 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindVertexArray(null);
      return "stars";
    },
    dispose() {
      if (done) return;
      done = true;
      gl.deleteProgram(program);
      gl.deleteBuffer(corners);
      gl.deleteVertexArray(shape);
    },
  };
}

/** A screen's one view, looking straight ahead: `fov` is its height in degrees, a world's own unless said. */
export function flatView(width: number, height: number, fov = 70): StarsView {
  const f = 1 / Math.tan((fov * Math.PI) / 360);
  return { x: 0, y: 0, width, height, proj: [(f * height) / width, 0, 0, 0, 0, f, 0, 0, 0, 0, -1, -1, 0, 0, -0.1, 0], view: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] };
}
