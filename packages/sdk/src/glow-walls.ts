/**
 * Glowing walls (docs/backlog/cyberspace-glowing-walls-and-detail.md): where a place ends, a wall of light rising from a
 * bright line on the floor and fading to nothing, with thin traces running in lanes along it, some climbing, faint
 * level lines low down, and gone into the dark with distance. The owner asked for them in Cyberspace (2026-12-05:
 * "a glowing transparent blue gradient go from the floor up to fade out into nothing with some like animated digital
 * traces"), BitPortal built them there (its `src/walk/cyberspace-walls.ts`), and this is that look for every world.
 *
 *   const walls = createGlowWalls({ segments: [{ from: [-6, -6], to: [6, -6] }], motion: () => theme.motion });
 *   scene.add(walls.group);
 *   // each frame: walls.update(dt)
 *
 * A wall is a segment (from one point on the floor to another) or a run: a corridor's two sides, from where it begins
 * along its own −z, whose length may be a function (a hall's end arch, read a few times a second), and which may be
 * closed at its far end. A door hall stands its own with `walls: true` (door-hall.ts).
 *
 * Light only: nothing here is pointed at, pressed or stood on (a ray finds none of it), and it never covers what is
 * beyond it: drawn added to what is behind, a wall seen at an angle tints the doors past it, never hides them (the
 * owner, seeing it: "Keep the tint"). With motion turned down, the traces and motes stop where they are and the glow
 * stays.
 *
 * Costs: one draw for all its walls (each a quad in one shape, its traces laid along it by a per-corner `aAt`), and one
 * for the motes if any (a single draw of points, moved in the vertex shader). Nothing per frame on the processor but a
 * clock and, for a run whose length is a function, reading it five times a second and writing the quads again when it
 * changes.
 */
import * as THREE from "three";
import { hypot } from "@nswp/core";

/** How high the glow reaches before it has faded into nothing, left out. */
export const GLOW_WALL_HEIGHT = 3.2;
/** The walls' colour, left out: Cyberspace's blue. */
export const GLOW_WALL_COLOR = "#1f9dff";
/** How far apart the traces' lanes are along a wall. */
export const GLOW_WALL_LANE = 0.6;
/** The share of lanes with a trace in them, left out. */
export const GLOW_WALL_DENSITY = 0.45;
/** Where the walls start to fade into the dark, and where they are gone, in metres from the eye, left out. */
export const GLOW_WALL_FADE: readonly [number, number] = [30, 140];
/** The shortest a run is, whatever its length says: its end up close (an empty hall). */
export const GLOW_RUN_SHORTEST = 3;
/** The most motes a set of walls has. */
export const GLOW_MOTES_MOST = 2000;

/** A wall from one point on the floor to another: (x, z) in the group's own space. */
export interface GlowSegment {
  from: [number, number];
  to: [number, number];
}

/** A corridor's two walls: from `at`, turned `turn`, along its own −z. */
export interface GlowRun {
  /** Where it begins: (x, z) in the group's own space. */
  at: [number, number];
  /** Degrees about the vertical, as `MeshBuilder.at` turns: 0 runs toward −z. */
  turn?: number;
  /** How far along it runs, in metres: a number, or a function read a few times a second (a hall's end arch). */
  length: number | (() => number);
  /** How far out from its middle line its two walls stand. */
  half: number;
  /** Whether a wall closes its far end. */
  closed?: boolean;
  /** How far along its motes rise. Left out, as far as it runs when the walls are made. */
  motesAlong?: number;
}

export interface GlowWallsOptions {
  segments?: readonly GlowSegment[];
  runs?: readonly GlowRun[];
  /** Their colour. Left out, `GLOW_WALL_COLOR`. */
  color?: THREE.ColorRepresentation;
  /** How high the glow reaches, in metres. Left out, `GLOW_WALL_HEIGHT`. */
  height?: number;
  /** The share of lanes with a trace in them, 0 to 1. Left out, `GLOW_WALL_DENSITY`. */
  density?: number;
  /** Where they start to fade into the dark and where they are gone, in metres from the eye. Left out, `GLOW_WALL_FADE`. */
  fade?: readonly [number, number];
  /** Motes rising slowly along the walls' feet, as detail: how many. Left out, none. At most `GLOW_MOTES_MOST`. */
  motes?: number;
  /** Their colour. Left out, a lighter shade of the walls'. */
  moteColor?: THREE.ColorRepresentation;
  /** Whether things may move for this visitor (their Motion). Off, the traces and motes stand still; the glow stays. Left out, on. */
  motion?: () => boolean;
}

export interface GlowWalls {
  group: THREE.Group;
  /** Each frame: the traces' clock moves with motion on, and a run whose length is a function follows it. */
  update(dt: number): void;
  /**
   * For tests and trials: how many walls stand, how far each run runs, the traces' clock, whether it moves, how many
   * motes, and how many of its parts a ray could find (none).
   */
  info(): { walls: number; lengths: number[]; time: number; moving: boolean; motes: number; pointable: number };
  /** Take it all away. */
  dispose(): void;
}

// Every wall in one shape (`createGlowWalls`): each corner where its wall stands in the group, and `aAt` how far along
// its wall it is, in metres, and how far up, 0 to 1, which the traces are laid out by.
const wallVertex = /* glsl */ `
  attribute vec2 aAt;
  varying vec2 vAt;
  varying float vDepth;
  void main() {
    vAt = aAt;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vDepth = -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const wallFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uHeight;
  uniform float uLit;
  uniform vec2 uFade;
  varying vec2 vAt;
  varying float vDepth;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  void main() {
    float v = vAt.y;
    float m = vAt.x;
    // The glow: brightest at the floor, gone by the top.
    float glow = pow(1.0 - v, 3.0) * 0.2;
    float foot = smoothstep(0.035, 0.0, v * uHeight) * 0.9;
    // Traces: lanes every ${GLOW_WALL_LANE} m, some lit. A lit lane is a thin line, faint where nothing runs on it.
    float lane = floor(m / ${GLOW_WALL_LANE.toFixed(2)});
    float r = hash(lane);
    float lit = step(uLit, r);
    float dx = abs(fract(m / ${GLOW_WALL_LANE.toFixed(2)}) - 0.5) * ${GLOW_WALL_LANE.toFixed(2)};
    float line = smoothstep(0.018, 0.004, dx) * lit;
    // What runs up it: a short bright stretch climbing, at the lane's own pace.
    float p = fract(v * (1.2 + r) - uTime * (0.08 + 0.22 * r) + r * 7.0);
    float run = smoothstep(0.0, 0.05, p) * smoothstep(0.22, 0.05, p);
    // Steps across: a short level stretch from some lit lanes into the next, at the lane's own height.
    float h = 0.08 + 0.5 * hash(lane + 11.0);
    float across = smoothstep(0.012, 0.0, abs(v * uHeight - h * uHeight)) * step(0.5, fract(m / ${GLOW_WALL_LANE.toFixed(2)})) * lit * step(0.7, hash(lane + 3.0));
    float traces = (line * (0.18 + 0.9 * run) + across * 0.35) * pow(1.0 - v, 0.8);
    // Faint level lines across the whole wall, as a grid's, low down.
    float rows = smoothstep(0.01, 0.0, abs(fract(v * uHeight * 2.0) - 0.5) - 0.48) * 0.06 * (1.0 - v);
    float a = glow + foot + traces + rows;
    // Gone into the dark with distance, as the fog takes everything else.
    a *= 1.0 - smoothstep(uFade.x, uFade.y, vDepth);
    gl_FragColor = vec4(uColor * (0.7 + 1.6 * (traces + foot)), a);
  }
`;
const moteVertex = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  attribute float aSeed;
  varying float vA;
  void main() {
    float rise = fract(aSeed * 13.7 + uTime * (0.03 + 0.05 * fract(aSeed * 7.3)));
    vec3 at = position + vec3(0.0, rise * uHeight, 0.0);
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    vA = sin(rise * 3.14159) * (1.0 - smoothstep(20.0, 60.0, -view.z));
    gl_PointSize = clamp(42.0 / -view.z, 1.0, 4.0);
    gl_Position = projectionMatrix * view;
  }
`;
const moteFragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vA;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = 1.0 - smoothstep(0.1, 0.5, length(c));
    gl_FragColor = vec4(uColor, d * vA * 0.7);
  }
`;

/** A ray finds nothing here: light only. */
const NOWHERE = (): void => {};
const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const lengthOf = (run: GlowRun): number => {
  const asked = typeof run.length === "function" ? run.length() : run.length;
  return Math.max(GLOW_RUN_SHORTEST, finite(asked) ? asked : 0);
};

export function createGlowWalls(o: GlowWallsOptions): GlowWalls {
  const group = new THREE.Group();
  group.name = "glow-walls";
  const height = finite(o.height) && o.height > 0 ? o.height : GLOW_WALL_HEIGHT;
  const density = finite(o.density) ? Math.min(1, Math.max(0, o.density)) : GLOW_WALL_DENSITY;
  const color = new THREE.Color(o.color ?? GLOW_WALL_COLOR);
  const motion = o.motion ?? (() => true);
  const time = { value: 0 };
  const fade = new THREE.Vector2(...(o.fade ?? GLOW_WALL_FADE));
  const lit = { value: 1 - density };
  const made: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  // Every wall is one draw together (the performance session, 2026-12-16: Cyberspace's 17 were 17 draws an eye): one
  // shape of every wall's quad, in one material, drawn behind what is in front of it as each wall was.
  const drawnMaterial = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uTime: time, uHeight: { value: height }, uLit: lit, uFade: { value: fade } },
    vertexShader: wallVertex,
    fragmentShader: wallFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  made.push(drawnMaterial);
  const drawn = new THREE.Mesh(new THREE.BufferGeometry(), drawnMaterial);
  geos.push(drawn.geometry);
  drawn.name = "glow-walls-drawn";
  drawn.raycast = NOWHERE;
  drawn.renderOrder = -1;
  /**
   * Where each wall stands: a unit wall (1 m along +x, `height` tall, its foot on the floor) placed, turned and scaled
   * along x to its length, in its run's frame or the group. Drawn by nothing: `drawn` draws every one.
   */
  const placed: THREE.Object3D[] = [];
  let walls = 0;
  /** A wall from (x0, z0) to (x1, z1) in `parent`'s space. */
  const wall = (parent: THREE.Object3D, x0: number, z0: number, x1: number, z1: number) => {
    const length = hypot(x1 - x0, z1 - z0);
    const at = new THREE.Object3D();
    at.position.set(x0, 0, z0);
    at.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
    at.scale.x = Math.max(1e-3, length);
    at.name = "glow-wall";
    parent.add(at);
    placed.push(at);
    walls++;
    return at;
  };
  const corner = new THREE.Vector3();
  const into = new THREE.Matrix4();
  let pos: THREE.BufferAttribute | null = null;
  let along: THREE.BufferAttribute | null = null;
  /** Every wall's quad written where it stands now: at the start, and again in place when a run's length changes. */
  const shape = () => {
    const g = drawn.geometry;
    if (!pos || !along) {
      pos = new THREE.BufferAttribute(new Float32Array(placed.length * 12), 3);
      along = new THREE.BufferAttribute(new Float32Array(placed.length * 8), 2);
      g.setAttribute("position", pos);
      g.setAttribute("aAt", along);
      const index: number[] = [];
      for (let i = 0; i < placed.length; i++) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
      g.setIndex(index);
    } else {
      pos.needsUpdate = true;
      along.needsUpdate = true;
    }
    placed.forEach((w, i) => {
      w.updateMatrix();
      // Into the group's space: the wall's own placing, then its run's frame, if it is in one.
      into.copy(w.matrix);
      if (w.parent && w.parent !== group) {
        w.parent.updateMatrix();
        into.premultiply(w.parent.matrix);
      }
      const length = w.scale.x;
      ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).forEach(([u, v], k) => {
        corner.set(u, v * height, 0).applyMatrix4(into);
        pos!.setXYZ(i * 4 + k, corner.x, corner.y, corner.z);
        along!.setXY(i * 4 + k, u * length, v);
      });
    });
    g.computeBoundingBox();
    g.computeBoundingSphere();
  };

  // Where motes rise: lines along the walls' feet, each with which way is in from it.
  const moteLines: { x0: number; z0: number; x1: number; z1: number; ix: number; iz: number; both: boolean }[] = [];
  for (const s of o.segments ?? []) {
    if (![...s.from, ...s.to].every(finite)) continue;
    wall(group, s.from[0], s.from[1], s.to[0], s.to[1]);
    const len = hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) || 1;
    moteLines.push({ x0: s.from[0], z0: s.from[1], x1: s.to[0], z1: s.to[1], ix: -(s.to[1] - s.from[1]) / len, iz: (s.to[0] - s.from[0]) / len, both: true });
  }
  const runs: { run: GlowRun; sides: [THREE.Object3D, THREE.Object3D]; end?: THREE.Object3D; length: number }[] = [];
  for (const run of o.runs ?? []) {
    if (![...run.at, run.half].every(finite) || run.half <= 0) continue;
    const frame = new THREE.Group();
    frame.position.set(run.at[0], 0, run.at[1]);
    frame.rotation.y = THREE.MathUtils.degToRad(finite(run.turn) ? run.turn : 0);
    group.add(frame);
    const L = lengthOf(run);
    // The left runs from the mouth away; the right from the far end back, so both read the same way round.
    const sides: [THREE.Object3D, THREE.Object3D] = [wall(frame, -run.half, 0, -run.half, -L), wall(frame, run.half, -L, run.half, 0)];
    const end = run.closed ? wall(frame, -run.half, -L, run.half, -L) : undefined;
    runs.push({ run, sides, ...(end ? { end } : {}), length: L });
    const along = finite(run.motesAlong) && run.motesAlong > 0 ? run.motesAlong : L;
    const a = frame.rotation.y;
    const c = Math.cos(a);
    const s = Math.sin(a);
    // Into the group's space through the run's frame: local (x, z) is at + (x c + z s, −x s + z c).
    const to = (x: number, z: number): [number, number] => [run.at[0] + x * c + z * s, run.at[1] - x * s + z * c];
    for (const side of [-1, 1]) {
      const [x0, z0] = to(side * run.half, 0);
      const [x1, z1] = to(side * run.half, -along);
      const [ix, iz] = [-side * c, side * s];
      moteLines.push({ x0, z0, x1, z1, ix, iz, both: false });
    }
  }
  /** A run's length into its walls: the sides scaled along their own length, the end moved to it. */
  const lay = (r: (typeof runs)[number], L: number) => {
    r.length = L;
    for (const m of r.sides) m.scale.x = L;
    r.sides[1].position.z = -L;
    if (r.end) r.end.position.z = -L;
  };
  shape();
  if (walls) group.add(drawn);

  // Motes: rising slowly along the walls' feet, a little in from them.
  const moteCount = moteLines.length && finite(o.motes) ? Math.min(GLOW_MOTES_MOST, Math.max(0, Math.floor(o.motes))) : 0;
  if (moteCount > 0) {
    const pos = new Float32Array(moteCount * 3);
    const seed = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const line = moteLines[i % moteLines.length]!;
      const k = (i * 0.61803) % 1;
      const out = (0.15 + ((i * 0.3819) % 1) * 0.35) * (line.both && (i >> 2) % 2 ? -1 : 1);
      pos[i * 3] = line.x0 + (line.x1 - line.x0) * k + line.ix * out;
      pos[i * 3 + 1] = 0;
      pos[i * 3 + 2] = line.z0 + (line.z1 - line.z0) * k + line.iz * out;
      seed[i] = (i * 0.7548776662) % 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geos.push(geo);
    const moteColor = o.moteColor !== undefined ? new THREE.Color(o.moteColor) : color.clone().lerp(new THREE.Color(0xffffff), 0.45);
    const mat = new THREE.ShaderMaterial({ uniforms: { uTime: time, uHeight: { value: height }, uColor: { value: moteColor } }, vertexShader: moteVertex, fragmentShader: moteFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    made.push(mat);
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.raycast = NOWHERE;
    points.name = "glow-motes";
    group.add(points);
  }

  const pointable = () => {
    let n = 0;
    group.traverse((x) => {
      if (((x as THREE.Mesh).isMesh || (x as THREE.Points).isPoints) && x.raycast !== NOWHERE) n++;
    });
    return n;
  };
  const following = runs.filter((r) => typeof r.run.length === "function");
  let since = 0;
  let disposed = false;
  return {
    group,
    update(dt) {
      if (disposed) return;
      const step = finite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
      if (motion()) time.value = (time.value + step) % 1000;
      if (!following.length) return;
      // A run's length is read a few times a second, not every frame: a hall's end travels over seconds.
      since += step;
      if (since < 0.2) return;
      since = 0;
      let moved = false;
      for (const r of following) {
        const L = lengthOf(r.run);
        if (L !== r.length) {
          lay(r, L);
          moved = true;
        }
      }
      if (moved) shape();
    },
    info: () => ({ walls, lengths: runs.map((r) => Math.round(r.length * 100) / 100), time: time.value, moving: motion(), motes: moteCount, pointable: pointable() }),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const m of made) m.dispose();
      for (const g of geos) g.dispose();
      group.removeFromParent();
    },
  };
}
