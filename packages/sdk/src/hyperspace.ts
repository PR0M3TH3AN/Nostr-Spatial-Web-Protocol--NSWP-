/**
 * Hyperspace between two worlds: the streaks and stars round a visitor from the door they go into to the one they come out
 * of (docs/wormhole-crossing.md, "The same stars all the way"). Several pages draw it one after the other: the world being
 * left (wormhole.ts), the browser between the two (BitBrowser), and the world arrived at, before its own scene is there
 * (arrive.ts). So that they show one thing, the pattern, its pace and its moment are written here once, with no three.js.
 *
 * Its moment is the clock of the day: two pages agree with nothing passed on about the visitor.
 */

/** How the streaks move: always at this pace, waiting or not. */
export const HYPERSPACE = {
  /** The pattern's time for each second of the day's: streaks pass at 4 to 5 metres a second, about half as fast as in the main door. */
  pace: 0.5,
  /** The pattern's time starts again at 0 here, for the shader's precision (each 68 minutes, a single step). */
  loop: 2048,
  /** The streaks' own blue: the main door's (`MAIN_DOOR_HYPERSPACE`, gate-size.ts; a test holds them the same). */
  blue: "#5aa8ff",
  /** Walls of streaks drawn in a headset. */
  layers: 2,
  /** The pattern's own ground, as sRGB: drawn plain until its program is ready, so that nothing goes dark. */
  ground: [30, 64, 100],
  /** The most a drawing's own clock may be from the day's before it goes there at once: after a pause, say. */
  slack: 0.05,
} as const;

/** The pattern's time (`uTime`) at a moment of the day, in milliseconds since 1970. */
export const hyperspaceTime = (ms: number): number => ((ms / 1000) * HYPERSPACE.pace) % HYPERSPACE.loop;

/**
 * A drawing's own clock, for each frame's `uTime`: moved on evenly by the frame's own seconds, and kept to the day's.
 * Asking the day alone for each frame would show in the streaks how late in its turn each frame was drawn.
 * Someone who asked for less motion has them stand still, at 0 on every page.
 */
export function hyperspaceClock(day: () => number = Date.now): (seconds: number, moving: boolean) => number {
  let at = NaN;
  return (seconds, moving) => {
    if (!moving) return (at = NaN), 0;
    const now = hyperspaceTime(day());
    const own = at + Math.max(0, seconds) * HYPERSPACE.pace;
    const off = now - own;
    return (at = Math.abs(off) < HYPERSPACE.slack ? own + off * 0.05 : now);
  };
}

/** Both the main doorway and the view inside its particle field use this exact distribution.
 * The opening casts from the pane, the surrounding view from each tracked eye. */
export const hyperspaceField = `
      float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      vec3 hyperspace(vec3 D, vec2 o, float axial, bool surrounding){
        float into = abs(D.z) + 1e-4;
        vec2 dxy = D.xy;
        vec3 c = uBlue * 0.05;
        float a = dot(dxy, dxy) + 1e-6;
        for (int i = 0; i < 3; i++) {
          if (float(i) >= uLayers) break;
          float fi = float(i);
          float R = 1.5 + fi * 0.75;
          float b = dot(o, dxy);
          float cc = dot(o, o) - R * R;
          float t = (-b + sqrt(max(b * b - a * cc, 0.0))) / a;
          vec2 q = o + dxy * t;
          // Signed distance keeps the same particles continuous through the side view.
          float w = surrounding ? axial + t * D.z : t * into;
          float ang = atan(q.y, q.x) / 6.2831853 + 0.5;
          float N = 70.0 + fi * 40.0;
          float cell = floor(ang * N);
          float h = hash(cell + fi * 101.0);
          float across = abs(fract(ang * N) - 0.5);
          float line = 1.0 - smoothstep(0.0, 0.18, across);
          float seg = fract(w * (0.07 + 0.05 * h) + uTime * (0.55 + 0.6 * h) + h * 9.0);
          float streak = (1.0 - smoothstep(0.0, 0.42, seg)) * smoothstep(0.0, 0.03, seg) * step(0.35, h);
          float fade = exp(-abs(w) * 0.045);
          if (!surrounding) fade *= smoothstep(0.0, 1.2, w);
          vec3 tint = mix(uBlue * 1.25, vec3(0.85, 0.94, 1.0), streak * streak * 0.6 + 0.1 * h);
          c += tint * line * streak * fade * (1.1 - fi * 0.22);
          // Diffuse blue light only. No opaque surface at the particle radii.
          c += uBlue * 0.05 * fade * (1.0 - fi * 0.3);
        }
        // Far away, down the axis: a dark heart with a few still stars.
        float far = 1.0 - smoothstep(0.0, 0.35, length(dxy) / into);
        vec2 sp = D.xy / into * 45.0;
        vec2 sc = floor(sp);
        float star = step(0.9, hash(sc.x + sc.y * 57.0)) * (1.0 - smoothstep(0.0, 0.12, length(fract(sp) - 0.5)));
        c = mix(c, vec3(0.0, 0.005, 0.02) + star * vec3(0.55, 0.7, 1.0) * 0.5, far * 0.85);
        return c;
      }`;

/**
 * The same, whole, for a page with no three.js (WebGL 2): one view is two triangles over all of it (`corner`, -0.5 to 0.5).
 * `proj` and `view` are the view's own; `eye` is where its eye is from the pattern's middle, in metres; `front` is the
 * level way it runs, a unit vector; `uBlue` is `HYPERSPACE.blue` as linear light (`linearLight`).
 */
export const HYPERSPACE_VERTEX = `#version 300 es
in vec2 corner;
uniform mat4 proj, view;
out vec3 ray;
void main() {
  ray = (inverse(proj) * vec4(corner * 2.0, -1.0, 1.0)).xyz * mat3(view);
  gl_Position = vec4(corner * 2.0, 0.0, 1.0);
}`;
export const HYPERSPACE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 ray;
uniform vec3 front, eye, uBlue;
uniform float uTime, uLayers;
out vec4 colour;
${hyperspaceField}
void main() {
  vec3 v = normalize(ray);
  vec3 right = vec3(-front.z, 0.0, front.x);
  vec3 D = vec3(dot(v, right), v.y, dot(v, front));
  vec3 c = hyperspace(D, vec2(dot(eye, right), eye.y), dot(eye, front), true);
  colour = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;

/** A colour (`#rrggbb`) as linear light, 0 to 1 each. */
export const linearLight = (hex: string): [number, number, number] =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
