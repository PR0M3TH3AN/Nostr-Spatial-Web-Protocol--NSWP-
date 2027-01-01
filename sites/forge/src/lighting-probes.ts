// Light that comes back from walls, floors and lamps' surroundings, in every world: a field of places in the air that goes along with
// whoever looks (probe-field.ts), reckoned in a worker. Whatever changes, a step, a lamp or a wall, is eased in and never jumps.
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { EditorPreview } from "./editor-preview.js";
import { viewCentre } from "./editor-eye.js";
import { original } from "./catalog.js";
import { carries } from "./light-programs.js";
import { spacing, type RGB } from "./probe-grid.js";
import { airPars, type AirVolume } from "./air-volume.js";
import { questBudget } from "./quest-budget.js";
import { envelope } from "./voxel/storeys.js";
import { knots } from "./voxel/sketch.js";
import { across, high, sites, bytes, byteOf, carryOver, coarse, columnOf, fieldAt, neutral, probeChunk, probePars, siteAt, stepOf, wallSize, type Field, type Light, type ProbeAnswer, type ProbeJob, type Source } from "./probe-field.js";
import { sameGlass, stainedGlass } from "./stained.js";
import type { Workshop } from "./fx.js";
declare const __lightVersion: string;

const rgb = (t: T.Color, power = 1): RGB => [t.r * power, t.g * power, t.b * power];
const near = (a: number, b: number) => a === b || Math.abs(a - b) <= .05 * Math.max(Math.abs(a), Math.abs(b));
const alike = (a: RGB, b: RGB) => a.every((v, i) => near(v, b[i]!));
/** A flame that trembles and a cloud that passes ask for nothing new: only what one would see does. */
function sameLight(a: Light, b: Light) {
  return alike(a.sun, b.sun) && alike(a.sky, b.sky) && alike(a.terrain, b.terrain) && a.axis.every((v, i) => Math.abs(v - b.axis[i]!) < .004) && sameGlass(a.glass, b.glass) &&
    !a.day === !b.day && (!a.day || (Object.keys(a.day) as (keyof typeof a.day)[]).every(k => alike(a.day![k], b.day![k]))) &&
    a.lamps.length === b.lamps.length && a.lamps.every((l, i) => {
      const o = b.lamps[i]!;
      return Math.abs(l.x - o.x) + Math.abs(l.y - o.y) + Math.abs(l.z - o.z) < .15 && near(l.range, o.range) && l.cone === o.cone && alike(l.rgb, o.rgb);
    });
}
/** How long a change takes to be there for the most part, in ms. */
const easing = 260;
// Each grid has six RGBA lobes (49,152 bytes). Keep local offsets in
// 16 bits, never include the seventh slab that holds visibility.
const colors = 6 * 4 * sites;
// An almost entirely different field is cheaper to scan in order. Only
// keep a list when at least three quarters of the grid is already settled.
const capacity = Math.floor(colors / 4);
/** How far the point around which the field thins out may be from either grid's middle, in its steps. */
const slack = [1.3, .8] as const;

/** What stands in the light's way beside the walls. */
type Fittings = Pick<Workshop, "fixtures" | "list">;
/** How often a shutter that never rests is looked at again, in ms: every look has the worker reckon all places anew. */
const restless = 3000;
/** The plain grey that every shutter throws back, linear. */
const shutterTint = new T.Color(0x988679).toArray();
/** More panes than this dye nothing. */
const panesAtMost = 24;

type Asked = { job: ProbeJob; land: number; state: object; at: number };

export class LightingProbes {
  /** This visitor's own choice, kept on their device. Without one they are on, everywhere. */
  here?: boolean;
  /** Whether the walls carry it. They do from the start, so that no program is built twice. */
  get asked() { return this.here !== false; }
  readonly uniforms: { fgAir: { value: T.Data3DTexture } } & Record<"fgProbeNear" | "fgProbeFar" | "fgProbeEye", { value: T.Vector4 }>;
  constructor(private readonly air: AirVolume) {
    this.uniforms = {
      fgAir: { value: air.map },
      // The middle of each grid, and its step.
      fgProbeNear: { value: new T.Vector4(0, 0, 0, 1) }, fgProbeFar: { value: new T.Vector4(0, 0, 0, coarse) },
      // Around where it thins out. w: 0 for off, 1 for on, more for the editor's own views.
      fgProbeEye: { value: new T.Vector4(0, 0, 0, 0) },
    };
  }
  /** What the last picture was drawn with. The trials ask. */
  drawn = 0;
  private dots?: T.InstancedMesh;
  private worker?: Worker;
  /** When to try again after the worker failed, and how often it has. */
  private again = 0;
  private failures = 0;
  private walls = new Float32Array(0);
  private rooms: ProbeJob["rooms"];
  private structure?: number;
  private sent = false;
  /** Shutters and lifts as the worker has them, where they were at the last look, and when the worker was last told. */
  private shutters: number[] = [];
  private seenAt: number[] = [];
  private toldAt = -Infinity;
  private light?: Light;
  private collect?: Asked;
  private pending?: Asked;
  private ready?: Asked;
  private goal?: Uint8Array;
  /** What is in the picture. */
  private data?: Uint8Array;
  /** What the goal's lobes are now, in finer steps than the picture can tell. */
  private shown = new Float32Array(0);
  private fading?: { active: Uint16Array; count: number[]; rows: Uint8Array };
  private easing = false;
  private fresh = false;
  private last = 0;
  private count = 0;
  private cursor = 0;
  private next = 0;
  private step = 0;
  private live = 0;
  private workerMs = 0;
  private guide = "";
  private readonly eye = new T.Vector3();
  private readonly forward = new T.Vector3();
  private readonly inverse = new T.Matrix4();
  private readonly color = new T.Color();
  private readonly transform = new T.Matrix4();
  private pause = false;

  bind(shader: T.WebGLProgramParametersWithUniforms) { Object.assign(shader.uniforms, this.uniforms); }

  /** The plain grid has no coat, contact field or indoor dimming. */
  bindGrid(shader: T.WebGLProgramParametersWithUniforms) {
    // Handed over with either program (Shade.hand).
    this.bind(shader);
    if (!carries(shader, "probes")) return;
    shader.vertexShader = "varying vec3 roomP,fgGridN;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\nroomP=position+normal*.16;fgGridN=normal;");
    shader.fragmentShader = airPars + probePars + "varying vec3 roomP,fgGridN;\n" + shader.fragmentShader.replace(
      "#include <aomap_fragment>", "float openness=1.,daylight=1.;" + probeChunk("roomP", "normalize(fgGridN)", "") + "\n#include <aomap_fragment>");
  }

  /** After each picture: what else is drawn, a thumbnail or a reflection, has the field too, and only the marks go. */
  end() { if (this.dots) this.dots.visible = false; }
  private off() { this.uniforms.fgProbeEye.value.w = this.drawn = 0; this.end(); }
  private release() {
    this.off();
    this.worker?.terminate();
    this.worker = undefined;
    if (this.dots) {
      this.dots.removeFromParent();
      this.dots.geometry.dispose();
      (this.dots.material as T.Material).dispose();
      this.dots.dispose();
      this.dots = undefined;
    }
    this.ready = this.collect = this.pending = this.goal = this.data = this.light = undefined;
    this.shown = new Float32Array(0);
    this.fading = undefined;
    this.sent = this.easing = this.pause = false;
    this.shutters = []; this.seenAt = []; this.toldAt = -Infinity;
    this.next = this.step = 0;
  }
  private fail() {
    this.release();
    this.again = performance.now() + 4000 * 2 ** Math.min(4, this.failures++);
  }
  /** Whether what belongs here is in the picture, and stays as it is. */
  resting() { return !!this.ready && !this.pending && !this.collect && !this.easing && this.ready.job.light === this.light; }

  private submit(asked: Asked) {
    try {
      if (!this.worker) {
        const url = new URL("./light-worker.js", document.baseURI);
        if (typeof __lightVersion !== "undefined") url.searchParams.set("v", __lightVersion);
        const worker = this.worker = new Worker(url, { type: "module" });
        this.sent = false;
        worker.onerror = worker.onmessageerror = () => { if (this.worker === worker) this.fail(); };
        worker.onmessage = ({ data }: MessageEvent<ProbeAnswer>) => {
          if (worker !== this.worker || !this.pending || data?.id !== this.pending.job.id) return;
          const done = this.pending;
          this.pending = undefined;
          if (this.pause) return;
          if (data.data?.length !== bytes || !Number.isFinite(data.workerMs)) return this.fail();
          this.failures = 0;
          this.live = data.live;
          this.workerMs = Math.round(data.workerMs);
          this.take(done, data.data);
        };
      }
      this.pending = asked;
      if (!this.sent) { asked.job.walls = this.walls.slice(); asked.job.rooms = this.rooms; this.sent = true; }
      const { heights, walls } = asked.job;
      this.worker.postMessage(asked.job, walls ? [heights.buffer, walls.buffer] : [heights.buffer]);
    } catch { this.fail(); }
  }

  /** The new field begins with what the last one said of the same spots, and goes over from there. */
  private take(done: Asked, goal: Uint8Array) {
    const { probes: f } = done.job, u = this.uniforms, was = this.ready?.job.probes;
    // The sight belongs to where the places are, and is there at once.
    const start = goal.slice();
    if (this.data && was) carryOver(was, this.data, f, start);
    else neutral(start);
    if (questBudget && colors <= 65536) {
      this.fading ??= { active: new Uint16Array(2 * capacity), count: [0, 0], rows: new Uint8Array(bytes / (4 * across)) };
      // A move can replace every cell, including the immediate visibility
      // field. The first pass always starts dense, even halfway through a fade.
      this.fading.rows.fill(1);
      if (this.shown.length !== bytes) this.shown = new Float32Array(bytes);
      this.shown.set(start);
    } else this.shown = Float32Array.from(start);
    this.data = start;
    this.goal = goal;
    this.easing = this.fresh = true;
    this.ready = done;
    u.fgProbeNear.value.set(...f.near, f.pitch);
    u.fgProbeFar.value.set(...f.far, f.pitch * coarse);
    this.guide = "";
  }
  private ease(ms: number, renderer?: T.WebGLRenderer) {
    const { goal, shown, data, fading } = this;
    if (!this.easing || !goal || !data) return;
    const part = 1 - Math.exp(-ms / easing);
    let left = false, changed = this.fresh;
    for (let level = 0; level < 2; level++) {
      const first = byteOf(level, 0, 0), base = level * capacity;
      const pending = fading && !this.fresh && fading.count[level]! <= capacity ? fading : undefined;
      const end = pending ? pending.count[level]! : colors;
      if (fading && !pending && !this.fresh) fading.rows.fill(1, first / (4 * across), (first + colors) / (4 * across));
      let keep = 0;
      for (let i = 0; i < end; i++) {
        const k = first + (pending ? pending.active[base + i]! : i);
        const to = goal[k]!, now = shown[k]!;
        if (now === to) continue;
        const v = Math.abs(to - now) < .6 ? to : now + (to - now) * part, b = Math.round(v);
        shown[k] = v;
        // A byte can already look right while its fractional value still
        // changes. Compact only settled channels out of the next pass.
        if (v !== to) {
          left = true;
          if (fading) {
            if (keep < capacity) fading.active[base + keep] = k - first;
            keep++;
          }
        }
        if (b !== data[k]) {
          data[k] = b;
          changed = true;
          if (pending) pending.rows[Math.floor(k / (4 * across))] = 1;
        }
      }
      if (fading) fading.count[level] = keep;
    }
    this.easing = left;
    this.fresh = false;
    if (changed) this.air.probes(data, renderer, fading?.rows);
    fading?.rows.fill(0);
  }

  private markers(group: T.Group, mode: string) {
    const field = this.goal;
    if (!field || !this.ready) return;
    if (!this.dots) {
      const mesh = this.dots = new T.InstancedMesh(new T.IcosahedronGeometry(1), new T.MeshBasicMaterial({ toneMapped: false }), 2 * sites);
      mesh.name = "forge-light-probes";
      mesh.frustumCulled = false;
      mesh.raycast = () => {};
      group.add(mesh);
    }
    const mesh = this.dots, f = this.ready.job.probes;
    mesh.visible = true;
    if (this.guide === mode) return;
    this.guide = mode;
    mesh.count = 0;
    for (let level = 0; level < 2; level++) for (let i = 0; i < sites; i++) {
      const k = byteOf(level, 6, i), valid = !!(field[k]! + (field[k + 1]! & 127));
      if (!valid && mode !== "validity") continue;
      if (mode === "validity") this.color.setHex(valid ? 0x67e1a9 : 0xff6655);
      else {
        const c = [0, 0, 0];
        for (let lobe = 0; lobe < 6; lobe++) for (let n = 0; n < 3; n++) c[n]! += (field[byteOf(level, lobe, i) + n]! / 255) ** 2;
        this.color.setRGB(.01 + c[0]!, .01 + c[1]!, .01 + c[2]!);
      }
      const r = stepOf(f, level) * .065;
      mesh.setMatrixAt(mesh.count, this.transform.makeScale(r, r, r).setPosition(...siteAt(f, level, i)));
      mesh.setColorAt(mesh.count++, this.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  /** All that gives light, as the world has it: not the few lamps nearest just now, nor how far one of them is faded in. */
  private lights(b: Blockout, group: T.Group, fx?: Fittings): Light {
    const paint = b.state.paint ?? original, grass = paint.finishes?.grass?.color, scale = group.scale.x;
    const light: Light = { lamps: [], sky: [0, 0, 0], sun: [0, 0, 0], axis: [0, 1, 0],
      terrain: grass !== undefined ? rgb(this.color.setHex(grass)) : [paint.grass[0]! / 1000, paint.grass[1]! / 1000, paint.grass[2]! / 1000] };
    if (b.atmosphere && !b.state.atmosphere?.space) light.day = b.coatings.shade.rooms.skyNow(b);
    const pane = b.state.paint?.effects?.glass;
    if (fx && pane?.style === "Stained") {
      const panes = [...fx.fixtures].filter(([id, m]) => m.visible && fx.list[id]?.kind === "Glass").slice(0, panesAtMost).map(([, m]) => m);
      if (panes.length) light.glass = stainedGlass(pane, panes);
    }
    const seen = (o: T.Object3D) => {
      if (!(o instanceof T.PointLight || o instanceof T.SpotLight) || !o.visible) return;
      // A flame says what it gives without its trembling, and where it is without its sway.
      const { power = o.intensity, at = o.position } = (o.userData.steady ?? {}) as { power?: number; at?: T.Vector3 };
      if (power > 0) light.lamps.push({ x: at.x, y: at.y, z: at.z, rgb: rgb(o.color, power / (scale * scale)), range: o.distance / scale || Infinity,
        cone: o instanceof T.SpotLight ? Math.cos(o.angle) : undefined });
    };
    for (const o of group.children) {
      if (o instanceof T.HemisphereLight) light.sky = rgb(o.color, o.intensity);
      else if (o instanceof T.DirectionalLight) {
        light.sun = rgb(o.color, b.atmosphere?.sunBeforeClouds ?? o.intensity);
        light.axis = o.position.clone().sub(o.target.position).normalize().toArray();
      } else if (o.name === "forge-effects") for (const e of o.children) seen(e);
    }
    // Where a place's lamps are in its finished picture, nothing else is lit by them yet either.
    if (!b.placeLit) for (const { lamp, position } of b.lampsHere?.() ?? []) light.lamps.push({ x: position.x, y: position.y, z: position.z, rgb: rgb(this.color.setHex(lamp.color), lamp.power), range: lamp.range / 1000 });
    return light;
  }
  /** Shutters and lifts, where they came to rest. One that moves is told when it stands again, or now and then. */
  private closed(fx: Fittings | undefined, time: number) {
    const now: number[] = [];
    if (fx) for (const [id, { visible, position: p, scale: s, rotation }] of fx.fixtures) {
      const site = fx.list[id];
      if (!visible || !site || site.studioBody || site.kind !== "Gate" && site.kind !== "Lift") continue;
      now.push(p.x, p.y, p.z, s.x * .5, s.y * .5, s.z * .5, Math.cos(rotation.y), Math.sin(rotation.y), ...shutterTint);
    }
    const same = (a: number[]) => a.length === now.length && now.every((v, i) => Math.abs(v - a[i]!) < .002), still = same(this.seenAt);
    this.seenAt = now;
    if (!same(this.shutters) && (still || now.length !== this.shutters.length || time - this.toldAt >= restless)) { this.shutters = now; this.toldAt = time; }
    return this.shutters;
  }
  /** Whether other walls stand than the worker has. */
  private built(b: Blockout, fx?: Fittings, time = 0) {
    const list = b.coatings.shade.contacts.sources, closed = this.closed(fx, time), now = new Float32Array(wallSize * list.length + closed.length);
    now.set(closed, wallSize * list.length);
    list.forEach(({ p, half, cos, sin, tint }, i) => { this.color.setHex(tint); now.set([p.x, p.y, p.z, half.x, half.y, half.z, cos, sin, this.color.r, this.color.g, this.color.b], wallSize * i); });
    if (this.structure === b.structureRevision && now.length === this.walls.length && now.every((v, i) => v === this.walls[i])) return false;
    // Same volumes as Shade.cover. The worker keeps them until the structure changes.
    if (this.structure !== b.structureRevision) {
      this.structure = b.structureRevision;
      this.rooms = b.state.blocks.filter(r => r.type === "room" && r.roof).map(r => {
        const { x, y, z, w, h, d, frame } = r.sketch ? r : envelope(r);
        return { x, y, z, w, h, d, frame, rim: r.sketch ? knots(r) : undefined };
      });
    }
    this.walls = now;
    this.sent = false;
    return true;
  }

  // Resolve the height proxy from the displayed meshes in small batches.
  // The worker receives a bounded scene with no recipe or mesh transfers.
  private prepare(b: Blockout) {
    const asked = this.collect!, { probes: f, heights } = asked.job, deadline = performance.now() + .45;
    for (let n = 0; n < 32; n++) {
      const level = Math.floor(this.cursor / (across * across)), column = this.cursor % (across * across), i = column % across + across * high * Math.floor(column / across);
      const [x, , z] = siteAt(f, level, i), h = b.state.motion?.ground === false ? undefined : b.soil?.(x * 1000, z * 1000);
      heights[columnOf(level, i)] = (h ?? NaN) / 1000;
      if (++this.cursor === heights.length) { this.collect = undefined; this.submit(asked); return; }
      if (performance.now() > deadline) return;
    }
  }
  /** Keeps the point around which the field thins out near the eye, and inside both grids. */
  private follow(eye: T.Vector3, ms: number, first: boolean) {
    const at = this.uniforms.fgProbeEye.value, { fgProbeNear: { value: n } } = this.uniforms, part = first ? 1 : 1 - Math.exp(-ms / 120);
    for (const [c, side] of [["x", 0], ["y", 1], ["z", 0]] as const) {
      const room = slack[side] * n.w;
      at[c] = T.MathUtils.clamp(at[c] + (eye[c] - at[c]) * part, n[c] - room, n[c] + room);
    }
  }

  render(p: EditorPreview, b: Blockout, group: T.Group, camera: T.Camera, playing: boolean, studio: boolean, focus?: { x: number; z: number }, meshes = 0, renderer?: T.WebGLRenderer, fx?: Fittings) {
    if (this.here === false) { if (this.ready || this.worker) this.release(); return; }
    // Another way to look at the world, or none to look at. What was reckoned is kept for when it comes back.
    if (p.mode !== "game" || studio || !group.visible) return this.off();
    const view = p.lighting === "off" ? "bounce" : p.lighting, now = performance.now(), passed = Math.min(100, now - this.last);
    this.last = now;
    if (now < this.again) { p.lightReadout = "Lighting worker unavailable"; return; }
    const special = !playing && p.lighting !== "off";
    this.pause = !!this.ready && special && p.lightFrozen && this.step === p.lightStep && !this.pending && !this.collect;
    viewCentre(camera, this.eye, this.forward);
    this.inverse.copy(group.matrixWorld).invert();
    const eye = this.eye.applyMatrix4(this.inverse), overview = !playing && group.scale.x < .5;
    if (overview) {
      const dir = this.forward.transformDirection(this.inverse);
      if (focus) { eye.x = focus.x; eye.z = focus.z; }
      else if (dir.y < -.02) eye.addScaledVector(dir, Math.max(0, -eye.y / dir.y));
    }
    const pitch = spacing(group.scale.x, 0, playing ? 0 : p.lightPitch);
    if (overview) eye.y = (b.soil?.(eye.x * 1000, eye.z * 1000) || 0) / 1000 + pitch;
    const f = fieldAt(eye.x, eye.y, eye.z, pitch), had = this.ready;
    // A step to the next place asks at once. Whether anything else has changed is looked at now and then.
    const previous = had?.job.probes;
    const moved = !previous || previous.pitch !== pitch ||
      previous.near[0] !== f.near[0] || previous.near[1] !== f.near[1] || previous.near[2] !== f.near[2] ||
      previous.far[0] !== f.far[0] || previous.far[1] !== f.far[1] || previous.far[2] !== f.far[2];
    const other = !had || had.state !== b.state || had.land !== b.terrainRevision || had.at !== meshes || this.step !== p.lightStep;
    if (!this.pause && !this.pending && !this.collect && (moved || other || now >= this.next)) {
      this.next = now + 450;
      const light = this.lights(b, group, fx), walls = this.built(b, fx, now), changed = !this.light || !sameLight(this.light, light);
      if (changed) this.light = light;
      if (moved || other || walls || changed) {
        this.collect = { job: { probes: f, id: ++this.count, heights: new Float32Array(2 * across * across), light: this.light! }, land: b.terrainRevision, state: b.state, at: meshes };
        this.step = p.lightStep;
        this.cursor = 0;
      }
    }
    if (this.collect && !this.pause) this.prepare(b);
    if (!this.ready) { p.lightReadout = "Sampling lighting…"; return; }
    this.ease(passed, renderer);
    this.follow(eye, passed, !this.drawn);
    const { pitch: step } = this.ready.job.probes;
    p.lightReadout = step + " / " + step * coarse + " m · " + this.live + " lit / " + 2 * sites + " · worker " + this.workerMs + " ms" + (this.pause ? " · frozen" : "");
    this.uniforms.fgProbeEye.value.w = this.drawn = playing ? 1 : view === "resolution" ? 2 : view === "indirect" ? 3 : view === "direct" ? 4 : 1;
    if (!playing && (view === "probes" || view === "validity")) this.markers(group, view);
  }
}

export function updateProbes(p: EditorPreview, b: Blockout, group: T.Group, camera: T.Camera, playing: boolean, studio: boolean, focus?: { x: number; z: number }, meshes = 0, renderer?: T.WebGLRenderer, fx?: Fittings) {
  b.coatings.shade.probes.render(p, b, group, camera, playing, studio, focus, meshes, renderer, fx);
}
export type { Field, Source };
