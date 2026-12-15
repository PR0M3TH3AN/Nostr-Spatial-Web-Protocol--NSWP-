/**
 * The Forge, in the world: its terrain drawn from the recipe (src/voxel), sculpted at a desk with the mouse and in a
 * headset with the trigger, undone and redone, its state root shown, and the visitor kept on its ground.
 *
 * Two things here stand in for kit hooks that don't exist yet (see the PR, and docs/backlog/forge-hash-to-world.md):
 * - the kit's walk keeps the visitor's feet at y = 0, so the Forge lowers its terrain under them instead
 *   (`groundOffset`), eased only while they walk, never while they stand and sculpt;
 * - the kit draws its own floor at y = 0 across everything, so the Forge hides it (`hideKitFloor`).
 */
import { hypot3 } from "@nswp/core";
import * as THREE from "three";
import type { WorldKit } from "../../shared/world.js";
import { sha256Hex, canonical } from "./voxel/canonical.js";
import { candidateChunks, chunksTouched, fieldReader, keyOf, parseKey } from "./voxel/field.js";
import { LIMITS, recipeText, type Recipe, type Stroke } from "./voxel/recipe.js";
import { MeshJobs } from "./jobs.js";
import type { MeshAnswer } from "./voxel/worker.js";

type Mode = "off" | "add" | "dig";
type Change = "load" | "commit" | "undo" | "redo";

// Requests can outpace the workers. Only the completed snapshot is public.
interface Snapshot {
  recipe: Recipe;
  root: string | null;
  history: Stroke[];
  revision: number;
  saved: boolean;
}

const BRUSH_MIN_M = 0.5, BRUSH_MAX_M = 4, POINT_SPACING = 0.25;
/** Faster than this along the ground (m/s) is walking: the ground under them is followed. Slower, it is kept. */
const WALKING = 0.35;
/** How far above their feet a spot may be clear for them to step there (m): no walking into a wall. */
const STEP_UP = 1.2;
/** How long a standing visitor takes to settle onto ground an edit changed under them (s): one eased move. */
const SETTLE_S = 0.3;
/** Air kept round the eye (m): the eye and a point this far each way along each axis. The camera's near plane is 0.05 m. */
const EYE_CLEAR = 0.3;
/** How far above the ground under it a sign hangs (m), and where each stands (the recipe's frame, m: x, z). */
const SIGN_LIFT = 1.7;
export const WELCOME_AT: [number, number] = [-1.6, -3];
const HASH_AT: [number, number] = [1.5, -3];
/** How a ray is stepped through the field to find the ground (m), and how far it looks. */
const AIM_STEP_M = 0.125, AIM_FAR_M = 60;
/** Bounded rolling timings. Reuse the summary across input and status notifications. */
class Timings {
  private readonly values: number[] = [];
  private count = 0;
  private last = { n: 0, p50: null as number | null, p95: null as number | null };
  push(ms: number): void {
    this.values[this.count++ % 128] = ms;
  }
  summary() {
    if (this.last.n !== this.count) {
      const sorted = [...this.values].sort((a, b) => a - b);
      const pct = (p: number) => Math.round(sorted[Math.floor(sorted.length * p)]! * 10) / 10;
      this.last = { n: this.count, p50: pct(0.5), p95: pct(0.95) };
    }
    return this.last;
  }
}

export class Forge {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly jobs: MeshJobs;
  private displayed: Snapshot;
  private pending: Promise<void> | null = null;
  private requested = 0;
  private historyLength = 0;
  private readonly previews = new Map<string, THREE.Mesh | null>();
  private stroke: { s: Stroke; hand: number | "mouse" } | null = null;
  private readonly readers = new WeakMap<Recipe, ReturnType<typeof fieldReader>>();
  private previewField: Recipe | null = null;
  private previewBusy = false;
  private previewWanted: string[] = [];
  mode: Mode = "off";
  radiusM = 1.5;
  get root(): string | null { return this.displayed.root; }
  /** The terrain's height at the visitor's feet (m, the recipe's frame): the group sits this far down. */
  groundOffset = 0;
  respawns = 0;
  /** Times a visitor standing still was settled onto ground an edit changed under them. */
  settles = 0;
  /** Where the last respawn was (the recipe's frame, mm), what the field read there, and the stroke being made. */
  private lastRespawn: { headMm: number[]; f: number; offset: number; stroking: unknown } | null = null;
  private lastFoot: THREE.Vector2 | null = null;
  private lastHead: THREE.Vector3 | null = null;
  private settle: { from: number; to: number; t: number; ms: number; frames: number } | null = null;
  private lastSettle: { ms: number; frames: number; m: number } | null = null;
  private built = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private camera: THREE.Camera | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly brush: THREE.Mesh;
  private means: { done(): void } | null = null;
  private rootSign: THREE.Sprite | null = null;
  /** Signs held above the ground under them, wherever a stroke puts it: each with the top of that ground (m). */
  private readonly signs: { sprite: THREE.Object3D; x: number; z: number; top: number }[] = [];
  private readonly hands: (XRInputSource | null)[] = [null, null];
  /** Whether each hand's B or Y was down last frame: a press is its going down. */
  private readonly upper = [false, false];
  /** Whether each hand's trigger was down last frame: a stroke begins, or is refused, as it goes down. */
  private readonly triggerWas = [false, false];
  /** The last press the Forge would not make a stroke of, and why (said to the visitor), and how many. */
  private refused: { why: string; n: number } = { why: "", n: 0 };
  readonly stats = { chunkMs: new Timings(), fieldMs: new Timings(), meshMs: new Timings(), strokeMs: new Timings(), previewMs: new Timings(), swapMs: new Timings(),
    loadMs: 0, initialSwapMs: 0, chunks: 0, hillHits: 0, bytes: 0, triangles: 0 };

  constructor(private readonly kit: WorldKit, recipe: Recipe) {
    this.displayed = { recipe, root: null, history: recipe.edits, revision: 0, saved: false };
    this.requested = recipe.edits.length;
    this.group.name = "forge-terrain";
    kit.scene.add(this.group);
    this.brush = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8cff6a, transparent: true, opacity: 0.25, depthWrite: false }));
    this.brush.visible = false;
    this.group.add(this.brush);
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    this.jobs = new MeshJobs(n);
  }

  previewExclusions(): THREE.Object3D[] {
    return this.rootSign ? [this.rootSign, this.brush] : [this.brush];
  }

  recipe(): Recipe {
    return this.displayed.recipe;
  }

  private sample(r: Recipe, x: number, y: number, z: number): number {
    return this.reader(r)(x, y, z);
  }

  private reader(r: Recipe) {
    let reader = this.readers.get(r);
    if (!reader) {
      reader = fieldReader(r);
      this.readers.set(r, reader);
    }
    return reader;
  }

  async build(save = true): Promise<boolean> {
    const r = this.recipe();
    return this.replace(r, r.edits, candidateChunks(r).map(keyOf), "load", save);
  }

  private makeMesh(a: MeshAnswer): THREE.Mesh | null {
    if (!a.mesh) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a.mesh.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(a.mesh.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(a.mesh.colors, 3));
    g.setIndex(new THREE.BufferAttribute(a.mesh.indices, 1));
    // Marching Cubes emits positions inside the chunk. Avoid a vertex scan on the XR thread.
    const { cx, cy, cz } = parseKey(a.key);
    const { chunkCells, cellMm } = this.recipe().grid;
    const span = chunkCells * cellMm / 1000;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx + 0.5, cy + 0.5, cz + 0.5).multiplyScalar(span), span * Math.sqrt(3) / 2 + 0.001);
    const m = new THREE.Mesh(g, this.material);
    m.name = `chunk ${a.key}`;
    return m;
  }

  private clearPreviews(): void {
    for (const [key, mesh] of this.previews) {
      if (mesh) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
      }
      const original = this.meshes.get(key);
      if (original) original.visible = true;
    }
    this.previews.clear();
    this.previewField = null;
  }

  /** Stage the entire batch before touching the scene. A preview never disposes committed geometry. */
  private draw(answers: MeshAnswer[], preview: boolean): void {
    const start = performance.now();
    const staged = answers.map(a => this.makeMesh(a));
    if (!preview) this.clearPreviews();
    const target = preview ? this.previews : this.meshes;
    answers.forEach((a, i) => {
      if (a.hillHit) this.stats.hillHits++;
      if (a.mesh) {
        const { positions, normals, colors, indices } = a.mesh;
        this.stats.bytes += positions.byteLength + normals.byteLength + colors.byteLength + indices.byteLength;
        this.stats.triangles += indices.length / 3;
      }
      this.stats.fieldMs.push(a.fieldMs);
      this.stats.meshMs.push(a.meshMs);
      this.stats.chunkMs.push(a.fieldMs + a.meshMs);
      const old = target.get(a.key);
      if (old) {
        old.removeFromParent();
        old.geometry.dispose();
      }
      const m = staged[i]!;
      if (preview) {
        const original = this.meshes.get(a.key);
        if (original) original.visible = false;
        this.previews.set(a.key, m);
      } else if (m) this.meshes.set(a.key, m);
      else this.meshes.delete(a.key);
      if (m) this.group.add(m);
    });
    this.stats.chunks = this.meshes.size;
    if (this.built) this.stats.swapMs.push(performance.now() - start);
    else this.stats.initialSwapMs = performance.now() - start;
  }

  // ---- Strokes.

  private toMm = (p: THREE.Vector3): [number, number, number] => {
    const b = this.recipe().boundsMm;
    const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v * 1000))) || 0;
    return [c(p.x, b[0], b[3]), c(p.y, b[1], b[4]), c(p.z, b[2], b[5])];
  };

  /**
   * A press the Forge won't make a stroke of is never quietly nothing: the visitor is told why in a few words (the
   * kit's `say`, in a headset too), with the kit's notice sound, and the brush flashes. Kept in the note for a trial.
   */
  refuse(why: string): void {
    this.refused = { why, n: this.refused.n + 1 };
    this.kit.controls.say(why);
    this.kit.sound("notice");
    const m = this.brush.material as THREE.MeshBasicMaterial;
    m.color.set(0xff4a4a);
    setTimeout(() => m.color.set(this.mode === "dig" ? 0xff9a3c : 0x8cff6a), 450);
    this.note();
  }

  begin(at: THREE.Vector3, hand: number | "mouse"): boolean {
    if (this.mode === "off") return false;
    if (this.stroke) return this.refuse("One stroke at a time: finish this one first."), false;
    if (!this.built || this.pending) return this.refuse("Finishing the ground. Try again in a moment."), false;
    if (this.strokes >= LIMITS.strokes) return this.refuse("Undo some strokes to make room."), false;
    const id = (this.displayed.history.at(-1)?.id ?? 0) + 1;
    if (!Number.isSafeInteger(id)) return this.refuse("No more stroke IDs are available."), false;
    this.stroke = { s: { id, op: this.mode, radiusMm: Math.round(this.radiusM * 1000), pointsMm: [this.toMm(at)] }, hand };
    this.preview(chunksTouched(this.recipe(), this.stroke.s).map(keyOf));
    this.note();
    return true;
  }

  extend(at: THREE.Vector3): void {
    const st = this.stroke;
    if (!st) return;
    const p = this.toMm(at);
    const last = st.s.pointsMm[st.s.pointsMm.length - 1]!;
    if (hypot3(p[0] - last[0], p[1] - last[1], p[2] - last[2]) < Math.max(100, st.s.radiusMm * POINT_SPACING)) return;
    st.s.pointsMm.push(p);
    // Only the chunks the newest piece reaches change.
    this.preview(chunksTouched(this.recipe(), { ...st.s, pointsMm: [last, p] }).map(keyOf));
    if (st.s.pointsMm.length >= LIMITS.points) void this.end();
  }

  /** A preview of the stroke so far: one job at a time; what is asked meanwhile goes with the next. */
  private preview(keys: string[]): void {
    for (const k of keys) if (!this.previewWanted.includes(k)) this.previewWanted.push(k);
    if (this.previewBusy || !this.stroke) return;
    const send = this.previewWanted.splice(0);
    if (!send.length) return;
    this.previewBusy = true;
    const st = this.stroke;
    const start = performance.now();
    const r = this.recipe();
    const extra = { ...st.s, pointsMm: st.s.pointsMm.slice() };
    const preview = { ...r, edits: [...r.edits, extra] };
    void this.jobs.run(preview, send).then(answers => {
      if (this.stroke !== st) return;
      // Check a transient overlay without rebuilding the index of earlier strokes.
      this.readers.set(preview, fieldReader({ ...r, edits: [extra] }, this.reader(r)));
      const h = this.lastHead;
      if (h && !this.eyeClear(preview, h.x, this.groundOffset + h.y, h.z)) {
        this.clearPreviews();
        return;
      }
      this.draw(answers, true);
      this.previewField = preview;
      this.stats.previewMs.push(performance.now() - start);
    }).catch(err => {
      if (this.stroke === st) {
        this.clearPreviews();
        this.refuse("Preview unavailable. " + err.message);
      }
    }).finally(() => {
      this.previewBusy = false;
      if (this.stroke) this.preview([]);
    });
  }

  cancel(): void {
    if (!this.stroke) return;
    this.stroke = null;
    this.previewWanted = [];
    this.clearPreviews();
    this.note();
  }

  async end(): Promise<void> {
    const st = this.stroke;
    if (!st) return;
    this.stroke = null;
    this.previewWanted = [];
    const r = this.recipe();
    const history = [...r.edits, st.s];
    this.requested = history.length;
    await this.schedule(history, true);
  }

  async undo(): Promise<void> {
    if (!this.built || this.stroke || !this.requested) return;
    this.requested--;
    await this.schedule(this.displayed.history);
  }

  async redo(): Promise<void> {
    if (!this.built || this.stroke || this.requested >= this.historyLength) return;
    this.requested++;
    await this.schedule(this.displayed.history);
  }

  /** Only one replacement in flight. Coalesce rapid history presses into the next target. */
  private schedule(history: Stroke[], commit = false): Promise<void> {
    if (this.pending) return this.pending;
    this.historyLength = history.length;
    this.pending = this.drain(history, commit).finally(() => {
      this.pending = null;
      this.historyLength = this.displayed.history.length;
      this.requested = this.strokes;
      this.note();
    });
    this.note();
    return this.pending;
  }

  private async drain(history: Stroke[], commit: boolean): Promise<void> {
    while (this.requested !== this.strokes) {
      const cursor = this.requested;
      const r = { ...this.recipe(), edits: history.slice(0, cursor) };
      const dirty = new Set<string>();
      for (let i = Math.min(cursor, this.strokes); i < Math.max(cursor, this.strokes); i++) {
        for (const c of chunksTouched(r, history[i]!)) dirty.add(keyOf(c));
      }
      if (!await this.replace(r, history, [...dirty], commit ? "commit" : cursor < this.strokes ? "undo" : "redo")) return;
      commit = false;
    }
  }

  get canUndo(): boolean { return this.strokes > 0; }
  get canRedo(): boolean { return this.strokes < this.displayed.history.length; }
  get strokes(): number { return this.recipe().edits.length; }

  private async replace(r: Recipe, history: Stroke[], keys: string[], kind: Change, save = true): Promise<boolean> {
    const start = performance.now();
    let root: string, text: string;
    try {
      text = recipeText(r);
      const [answers, hash] = await Promise.all([this.jobs.run(r, keys), sha256Hex(text)]);
      root = hash;
      this.draw(answers, false);
    } catch (err) {
      this.clearPreviews();
      this.refuse("Ground unchanged. " + String(err));
      return false;
    }
    const ms = performance.now() - start;
    if (kind === "load") {
      this.stats.loadMs = Math.round(ms);
      const h = this.lastHead;
      this.groundOffset = this.groundBelow(r, h?.x ?? 0, h?.z ?? 0, r.boundsMm[4] / 1000) ?? 0;
      this.group.position.y = -this.groundOffset;
      this.built = true;
      this.historyLength = history.length;
    } else if (kind === "commit") this.stats.strokeMs.push(ms);
    let saved = false;
    if (save) {
      try {
        localStorage.setItem(`forge:${root}`, text);
        localStorage.setItem("forge:last", root);
        saved = true;
      } catch {
        this.kit.controls.say("This device could not save the ground. Keep this page open.");
      }
    }
    this.displayed = { recipe: r, history, root, revision: this.displayed.revision + 1, saved };
    if (this.lastHead) this.follow(this.lastHead, 0);
    this.settleOnto(r);
    const old = this.rootSign;
    this.rootSign = this.kit.sign(saved ? "This world's hash" : "Unsaved landscape", `${root.slice(0, 32)} ${root.slice(32)} (${this.strokes} ${this.strokes === 1 ? "stroke" : "strokes"})`, [HASH_AT[0], 2.4, HASH_AT[1]], 2.4);
    if (old) {
      old.removeFromParent();
      old.material.map?.dispose();
      old.material.dispose();
      const i = this.signs.findIndex((s) => s.sprite === old);
      if (i >= 0) this.signs.splice(i, 1);
    }
    this.signs.push({ sprite: this.rootSign, x: HASH_AT[0], z: HASH_AT[1], top: 0 });
    this.liftSigns(r);
    this.note();
    return true;
  }

  /** SHA-256 over every chunk's field digest, by chunk name: the same terrain, to the sample, gives the same. */
  async terrainDigest(): Promise<string> {
    const r = this.recipe();
    const answers = await this.jobs.run(r, candidateChunks(r).map(keyOf), true);
    return sha256Hex(canonical(Object.fromEntries(answers.map(a => [a.key, a.digest]))));
  }

  note(): void {
    this.kit.note("forge", {
      root: this.root,
      revision: this.displayed.revision,
      ready: this.built && !this.pending && !this.stroke,
      saved: this.displayed.saved,
      strokes: this.strokes,
      redoable: this.displayed.history.length - this.strokes,
      mode: this.mode,
      radiusM: this.radiusM,
      chunks: this.stats.chunks,
      workers: this.jobs.count,
      // Totals for applied worker results, including previews. Not per-frame render counters.
      meshing: { hillHits: this.stats.hillHits, bytes: this.stats.bytes, triangles: this.stats.triangles },
      stroking: !!this.stroke,
      groundOffset: Math.round(this.groundOffset * 1000) / 1000,
      respawns: this.respawns,
      lastRespawn: this.lastRespawn,
      refused: this.refused,
      settles: this.settles,
      settling: !!this.settle,
      lastSettle: this.lastSettle,
      // Latest 128 samples in ms, lifetime counts. Swap excludes GPU upload and presentation.
      ms: {
        load: this.stats.loadMs,
        initialSwap: this.stats.initialSwapMs,
        chunk: this.stats.chunkMs.summary(),
        field: this.stats.fieldMs.summary(),
        mesh: this.stats.meshMs.summary(),
        stroke: this.stats.strokeMs.summary(),
        preview: this.stats.previewMs.summary(),
        swap: this.stats.swapMs.summary(),
      },
    });
  }

  // ---- The ground under the visitor.

  /** The top of the ground below `fromY` (m, the recipe's frame) at (x, z), or null if (x, fromY, z) is in rock. */
  groundBelow(r: Recipe, x: number, z: number, fromY: number): number | null {
    const xm = Math.round(x * 1000), zm = Math.round(z * 1000);
    let y = Math.round(fromY * 1000);
    if (this.sample(r, xm, y, zm) < 0) return null;
    for (let n = 0; n < 200 && y > r.boundsMm[1]; n++) {
      const below = y - 125;
      if (this.sample(r, xm, below, zm) < 0) {
        let lo = below, hi = y;
        for (let k = 0; k < 5; k++) {
          const mid = Math.round((lo + hi) / 2);
          if (this.sample(r, xm, mid, zm) < 0) lo = mid;
          else hi = mid;
        }
        return hi / 1000;
      }
      y = below;
    }
    return r.boundsMm[1] / 1000;
  }

  /** The first place above `fromY` with room to stand (2 m of air): where someone buried comes up. */
  private clearAbove(r: Recipe, x: number, z: number, fromY: number, eyeH: number): number {
    const xm = Math.round(x * 1000), zm = Math.round(z * 1000);
    for (let y = Math.round(fromY * 1000); y < r.boundsMm[4]; y += 125) {
      let clear = true;
      for (let h = 0; h <= 2000 && clear; h += 250) if (this.sample(r, xm, y + h, zm) < 0) clear = false;
      if (!clear) continue;
      // Their feet on the ground there, and air round the eye above them.
      const feet = this.groundBelow(r, x, z, y / 1000 + 0.5) ?? y / 1000;
      if (this.eyeClear(r, x, feet + eyeH, z)) return feet;
    }
    return r.boundsMm[4] / 1000;
  }

  /**
   * After an edit (a stroke ended, an undo, a redo): a visitor standing still is settled onto the ground as it is now
   * under their feet, once, eased over SETTLE_S. One move for each edit, never the ground followed while they stand.
   */
  private settleOnto(r: Recipe): void {
    const h = this.lastHead;
    if (!h) return;
    this.settle = null;
    const to = this.groundBelow(r, h.x, h.z, this.groundOffset + h.y);
    if (to === null || Math.abs(to - this.groundOffset) < 0.005) return;
    this.settle = { from: this.groundOffset, to, t: 0, ms: 0, frames: 0 };
    this.settles++;
  }

  /** The top of the ground under the visitor's feet now (m, the recipe's frame), or null in rock: for a trial. */
  groundHere(): number | null {
    const h = this.lastHead;
    return h ? this.groundBelow(this.recipe(), h.x, h.z, this.groundOffset + h.y) : null;
  }

  /**
   * Each frame: where the visitor's head is (world space). Walking, the terrain is eased so their feet are on its top;
   * standing (sculpting), it is kept as it is while a stroke is made, and settled onto once the edit is done
   * (`settleOnto`). In rock, they come up out of it at once.
   */
  follow(head: THREE.Vector3, dt: number): void {
    if (!this.lastHead) this.lastHead = head.clone();
    else this.lastHead.copy(head);
    if (!this.built) return;
    const r = this.recipe();
    const headY = head.y + this.groundOffset;
    if (this.previewField && !this.eyeClear(this.previewField, head.x, headY, head.z)) this.clearPreviews();
    // Rock at the eye, or nearer it than EYE_CLEAR (a stroke over them, a dig leaving a wall at their face): up out of it.
    if (!this.eyeClear(r, head.x, headY, head.z)) {
      this.lastRespawn = {
        headMm: [Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)],
        f: this.sample(r, Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)),
        offset: this.groundOffset,
        stroking: this.stroke ? { ...this.stroke.s, pointsMm: this.stroke.s.pointsMm.slice() } : null,
      };
      this.groundOffset = this.clearAbove(r, head.x, head.z, headY, head.y);
      this.respawns++;
      this.settle = null;
      this.kit.sound("land");
      this.note();
    } else {
      const foot = this.lastFoot ??= new THREE.Vector2(head.x, head.z);
      const speed = dt > 0 ? hypot3(head.x - foot.x, head.z - foot.y, 0) / dt : 0;
      foot.set(head.x, head.z);
      if (speed > WALKING && !this.stroke) {
        this.settle = null;
        const target = this.groundBelow(r, head.x, head.z, headY);
        if (target !== null) this.groundOffset += (target - this.groundOffset) * Math.min(1, dt * 6);
      } else if (this.settle) {
        const st = this.settle;
        st.t = Math.min(1, st.t + dt / SETTLE_S);
        st.ms += dt * 1000;
        st.frames++;
        const e = st.t * st.t * (3 - 2 * st.t);
        this.groundOffset = st.from + (st.to - st.from) * e;
        if (st.t >= 1) {
          this.settle = null;
          this.lastSettle = { ms: Math.round(st.ms), frames: st.frames, m: Math.round((st.to - st.from) * 1000) / 1000 };
          this.note();
        }
      }
    }
    this.group.position.y = -this.groundOffset;
    this.placeSigns();
  }

  /**
   * May they step to (x, z)? Inside the patch, clear of rock up to STEP_UP above their feet, and with air round the eye
   * once they stand there.
   */
  canStand(x: number, z: number): boolean {
    const b = this.recipe().boundsMm;
    if (x * 1000 < b[0] + 500 || x * 1000 > b[3] - 500 || z * 1000 < b[2] + 500 || z * 1000 > b[5] - 500) return false;
    const r = this.recipe();
    const ground = this.groundBelow(r, x, z, this.groundOffset + STEP_UP);
    return ground !== null && this.eyeClear(r, x, ground + (this.lastHead?.y ?? 1.6), z);
  }

  /** Air at (x, y, z) (the recipe's frame, m) and EYE_CLEAR from it each way along each axis. */
  eyeClear(r: Recipe, x: number, y: number, z: number): boolean {
    const c = EYE_CLEAR;
    for (const [dx, dy, dz] of [[0, 0, 0], [c, 0, 0], [-c, 0, 0], [0, c, 0], [0, -c, 0], [0, 0, c], [0, 0, -c]] as const)
      if (this.sample(r, Math.round((x + dx) * 1000), Math.round((y + dy) * 1000), Math.round((z + dz) * 1000)) < 0) return false;
    return true;
  }

  /** Whether the visitor's eye has air round it now: for a trial. */
  eyeClearNow(): boolean | null {
    const h = this.lastHead;
    return h ? this.eyeClear(this.recipe(), h.x, h.y + this.groundOffset, h.z) : null;
  }

  /** A sign of the world's, held SIGN_LIFT above the ground at (x, z) however it is sculpted. */
  holdSign(sprite: THREE.Object3D, x: number, z: number): void {
    this.signs.push({ sprite, x, z, top: 0 });
    this.liftSigns(this.recipe());
  }

  /** The ground's top under each sign, found again after an edit (from the top of the patch down). */
  private liftSigns(r: Recipe): void {
    for (const s of this.signs) s.top = this.groundBelow(r, s.x, s.z, r.boundsMm[4] / 1000) ?? 0;
    this.placeSigns();
  }

  /** Each held sign: whether its middle is in air, and how far above the ground under it it hangs (m): for a trial. */
  signTops(): { x: number; z: number; air: boolean; lift: number; top: number; ground: [number, number, number] }[] {
    const r = this.recipe();
    return this.signs.map((s) => {
      const y = s.sprite.position.y + this.groundOffset;
      return { x: s.x, z: s.z, air: this.sample(r, Math.round(s.x * 1000), Math.round(y * 1000), Math.round(s.z * 1000)) >= 0, lift: Math.round((y - s.top) * 1000) / 1000, top: s.top, ground: [s.x, s.top - this.groundOffset, s.z] };
    });
  }

  private placeSigns(): void {
    for (const s of this.signs) s.sprite.position.y = s.top - this.groundOffset + SIGN_LIFT;
  }

  // ---- Input.

  /**
   * Where a ray (world space) meets the ground as the recipe has it, in the recipe's frame (m), or null: stepped
   * through the field itself (AIM_STEP_M, then halved down to a few millimetres), never through what is drawn. So a
   * stroke aims at the ground as it was before the stroke began: aimed at its own preview, an add climbed its own
   * mound towards the eye, point after point, until it buried the visitor (the Forge's trial, 2026-12-11).
   */
  hit(origin: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 | null {
    const r = this.recipe();
    const o = origin.clone();
    o.y += this.groundOffset;
    const d = dir.clone().normalize();
    const at = (t: number) => o.clone().addScaledVector(d, t);
    const sample = this.reader(r);
    const solid = (t: number) => {
      return sample(Math.round((o.x + d.x * t) * 1000), Math.round((o.y + d.y * t) * 1000), Math.round((o.z + d.z * t) * 1000)) < 0;
    };
    if (solid(0)) return null;
    for (let t = AIM_STEP_M; t <= AIM_FAR_M; t += AIM_STEP_M) {
      if (!solid(t)) continue;
      let lo = t - AIM_STEP_M, hi = t;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2;
        if (solid(mid)) hi = mid;
        else lo = mid;
      }
      return at(hi);
    }
    return null;
  }

  setMode(mode: Mode): void {
    if (mode !== this.mode) this.cancel();
    this.mode = mode;
    // While sculpting, the terrain means "fire": a headset's trigger on it is the Forge's, not a step to where it points.
    this.means?.done();
    this.means = mode === "off" ? null : this.kit.controls.means([{ meaning: "fire", says: mode === "add" ? "Add ground" : "Dig", things: [this.group] }]);
    (this.brush.material as THREE.MeshBasicMaterial).color.set(mode === "dig" ? 0xff9a3c : 0x8cff6a);
    if (mode === "off") this.brush.visible = false;
    this.note();
  }

  resize(by: number): void {
    this.radiusM = Math.max(BRUSH_MIN_M, Math.min(BRUSH_MAX_M, Math.round((this.radiusM + by) * 4) / 4));
    this.note();
  }

  /** The renderer and camera, as the frame is drawn (the kit hands them to the scene). */
  watch(): void {
    this.kit.scene.onBeforeRender = (renderer, _scene, camera) => {
      this.renderer = renderer;
      this.camera = camera;
    };
  }

  /** A desk: while sculpting, a drag on the terrain is the Forge's, and nothing of the kit's (no turn, no step). */
  listenDesk(): void {
    const pointer = new THREE.Vector2();
    const aim = (e: PointerEvent): THREE.Vector3 | null => {
      const canvas = this.renderer?.domElement;
      if (!canvas || !this.camera) return null;
      const box = canvas.getBoundingClientRect();
      pointer.set(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1);
      this.ray.setFromCamera(pointer, this.camera);
      return this.hit(this.ray.ray.origin.clone(), this.ray.ray.direction.clone());
    };
    const mine = (e: Event) => this.mode !== "off" && !this.renderer?.xr.isPresenting && e.target === this.renderer?.domElement;
    addEventListener("pointerdown", (e) => {
      if (!mine(e) || e.button !== 0) return;
      const at = aim(e);
      // A brush is chosen: a press on the view is a stroke, or is told why it isn't (never a walk, never nothing).
      e.stopPropagation();
      if (!at) return this.refuse("Point at the ground to sculpt it: that is sky, or too far away.");
      this.begin(at, "mouse");
    }, { capture: true });
    addEventListener("pointermove", (e) => {
      if (!mine(e)) return;
      const at = aim(e);
      this.showBrush(at);
      if (this.stroke?.hand !== "mouse") return;
      e.stopPropagation();
      if (at) this.extend(at);
    }, { capture: true });
    addEventListener("pointerup", (e) => {
      if (this.stroke?.hand !== "mouse") return;
      e.stopPropagation();
      void this.end();
    }, { capture: true });
    addEventListener("pointercancel", () => {
      if (this.stroke?.hand === "mouse") this.cancel();
    }, { capture: true });
    addEventListener("blur", () => this.cancel());
    addEventListener("wheel", (e) => {
      if (!mine(e)) return;
      e.preventDefault();
      e.stopPropagation();
      this.resize(e.deltaY < 0 ? 0.25 : -0.25);
    }, { capture: true, passive: false });
    addEventListener("keydown", (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.code === "KeyZ" && !e.shiftKey) void this.undo();
      else if (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)) void this.redo();
      else return;
      e.preventDefault();
    });
  }

  private showBrush(at: THREE.Vector3 | null): void {
    this.brush.visible = !!at && this.mode !== "off";
    if (at) {
      this.brush.position.copy(at);
      this.brush.scale.setScalar(this.radiusM);
    }
  }

  /** A headset: which input source each of the kit's two controllers is. */
  listenHeadset(): void {
    const xr = () => this.renderer?.xr;
    let tries = 0;
    const hook = () => {
      const x = xr();
      if (!x) return void (tries++ < 600 && requestAnimationFrame(hook));
      for (const i of [0, 1]) {
        const c = x.getController(i);
        c.addEventListener("connected", (e) => void (this.hands[i] = (e as unknown as { data: XRInputSource }).data));
        c.addEventListener("disconnected", () => {
          if (this.stroke?.hand === i) this.cancel();
          this.hands[i] = null;
        });
      }
    };
    hook();
  }

  /** Each frame in a headset: a hand whose trigger is held, pointing at the terrain, sculpts along where it points. */
  headsetFrame(): void {
    const x = this.renderer?.xr;
    if (!x?.isPresenting) return;
    const o = new THREE.Vector3(), q = new THREE.Quaternion();
    let aimed: THREE.Vector3 | null = null;
    for (const i of [0, 1]) {
      const src = this.hands[i];
      const held = !!src?.gamepad?.buttons[0]?.pressed;
      // B or Y (xr-standard's sixth button), while a brush is chosen: undo. The kit reads it only for a held item.
      const up = !!src?.gamepad?.buttons[5]?.pressed;
      if (up && !this.upper[i] && this.mode !== "off" && !this.stroke) void this.undo();
      this.upper[i] = up;
      const c = x.getController(i);
      c.getWorldPosition(o);
      c.getWorldQuaternion(q);
      const at = !src || this.mode === "off" ? null : this.hit(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q));
      if (at && (this.stroke?.hand === i || !aimed)) aimed = at;
      const pressed = held && !this.triggerWas[i];
      this.triggerWas[i] = held;
      if (this.stroke?.hand === i) {
        if (!held) void this.end();
        else if (at) this.extend(at);
      } else if (pressed && this.mode !== "off") {
        if (!at) this.refuse("Point at the ground to sculpt it: that is sky, or too far away.");
        else this.begin(at, i);
      }
    }
    this.showBrush(aimed);
  }
}
