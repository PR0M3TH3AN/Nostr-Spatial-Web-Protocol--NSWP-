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
import { candidateChunks, chunksTouched, fieldAt, keyOf } from "./voxel/field.js";
import { LIMITS, normalize, recipeText, stateRoot, type Recipe, type Stroke } from "./voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "./voxel/worker.js";

type Mode = "off" | "add" | "dig";
type Kind = "load" | "preview" | "commit" | "undo" | "redo" | "digest";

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
const pct = (a: number[], p: number) => (a.length ? Math.round([...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))]! * 10) / 10 : null);

export class Forge {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  private readonly meshes = new Map<string, THREE.Mesh>();
  private readonly workers: Worker[] = [];
  private jobs = 0;
  private readonly latest = new Map<string, number>();
  private readonly running = new Map<number, { kind: Kind; started: number; left: number; done: () => void; digests: Map<string, string> }>();
  private base: Omit<Recipe, "edits">;
  private edits: Stroke[] = [];
  private cursor = 0;
  private stroke: { s: Stroke; hand: number | "mouse"; sent: number } | null = null;
  private previewBusy = false;
  private previewWanted: string[] = [];
  mode: Mode = "off";
  radiusM = 1.5;
  root: string | null = null;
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
  private rootSign: THREE.Object3D | null = null;
  /** Signs held above the ground under them, wherever a stroke puts it: each with the top of that ground (m). */
  private readonly signs: { sprite: THREE.Object3D; x: number; z: number; top: number }[] = [];
  /** The world's doorways, each stood on the ground under it, with the top of that ground (m). */
  private readonly doors: { sprite: THREE.Object3D; x: number; z: number; top: number }[] = [];
  private readonly hands: (XRInputSource | null)[] = [null, null];
  /** Whether each hand's B or Y was down last frame: a press is its going down. */
  private readonly upper = [false, false];
  /** Whether each hand's trigger was down last frame: a stroke begins, or is refused, as it goes down. */
  private readonly triggerWas = [false, false];
  /** The last press the Forge would not make a stroke of, and why (said to the visitor), and how many. */
  private refused: { why: string; n: number } = { why: "", n: 0 };
  readonly stats = { chunkMs: [] as number[], fieldMs: [] as number[], meshMs: [] as number[], strokeMs: [] as number[], previewMs: [] as number[], loadMs: 0, chunks: 0 };

  constructor(private readonly kit: WorldKit, recipe: Recipe) {
    const { edits, ...base } = recipe;
    this.base = base;
    this.edits = [...edits];
    this.cursor = edits.length;
    this.group.name = "forge-terrain";
    kit.scene.add(this.group);
    this.brush = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8cff6a, transparent: true, opacity: 0.25, depthWrite: false }));
    this.brush.visible = false;
    this.group.add(this.brush);
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL("./forge-worker.js", document.baseURI), { type: "module" });
      w.onmessage = (e: MessageEvent<MeshAnswer>) => this.answer(e.data);
      w.onerror = (e) => {
        this.refuse(`The ground maker stopped: ${e.message || "an error"}. Reload the page to go on.`);
        for (const [job, info] of [...this.running]) {
          this.running.delete(job);
          info.done();
        }
      };
      this.workers.push(w);
    }
  }

  /** The recipe as it stands: every stroke up to the cursor. */
  recipe(): Recipe {
    return normalize({ ...this.base, edits: this.edits.slice(0, this.cursor) });
  }

  /** What is drawn now: the recipe, and the stroke being made. */
  private showing(): Recipe {
    return this.stroke ? normalize({ ...this.base, edits: [...this.edits.slice(0, this.cursor), this.stroke.s] }) : this.recipe();
  }

  /** Every chunk that may hold a surface, made: resolves once all are drawn. */
  async build(): Promise<void> {
    const t0 = performance.now();
    await this.remesh(this.recipe(), candidateChunks(this.recipe()).map(keyOf), "load");
    this.stats.loadMs = Math.round(performance.now() - t0);
    // On the ground where they stand (from high above it: nobody starts in rock), before anything follows it.
    const h = this.lastHead;
    this.groundOffset = this.groundBelow(this.recipe(), h?.x ?? 0, h?.z ?? 0, this.base.boundsMm[4] / 1000) ?? 0;
    this.group.position.y = -this.groundOffset;
    this.built = true;
    await this.changed();
  }

  private remesh(r: Recipe, keys: string[], kind: Kind, digest = false): Promise<Map<string, string>> {
    const job = ++this.jobs;
    return new Promise((resolve) => {
      const info = { kind, started: performance.now(), left: keys.length, digests: new Map<string, string>(), done: () => resolve(info.digests) };
      if (!keys.length) return resolve(info.digests);
      this.running.set(job, info);
      const parts: string[][] = this.workers.map(() => []);
      keys.forEach((k, i) => {
        if (!digest) this.latest.set(k, job);
        parts[i % parts.length]!.push(k);
      });
      parts.forEach((p, i) => p.length && this.workers[i]!.postMessage({ job, recipe: r, keys: p, digest } satisfies MeshJob));
    });
  }

  private answer(a: MeshAnswer): void {
    const info = this.running.get(a.job);
    if (info?.kind !== "digest") {
      this.stats.fieldMs.push(a.fieldMs);
      this.stats.meshMs.push(a.meshMs);
      this.stats.chunkMs.push(a.fieldMs + a.meshMs);
    }
    if (a.digest) info?.digests.set(a.key, a.digest);
    if (a.error) this.refuse(`Part of the ground couldn't be made (chunk ${a.key}): ${a.error}`);
    // Drawn only if no newer job has been asked for this chunk since (a generation token per chunk).
    if (info?.kind !== "digest" && this.latest.get(a.key) === a.job) this.draw(a);
    if (info && --info.left === 0) {
      this.running.delete(a.job);
      const ms = performance.now() - info.started;
      if (info.kind === "commit") this.stats.strokeMs.push(ms);
      if (info.kind === "preview") this.stats.previewMs.push(ms);
      info.done();
    }
  }

  private draw(a: MeshAnswer): void {
    const old = this.meshes.get(a.key);
    if (old) {
      old.geometry.dispose();
      this.group.remove(old);
      this.meshes.delete(a.key);
    }
    if (!a.mesh) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a.mesh.positions, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(a.mesh.normals, 3));
    g.setAttribute("color", new THREE.BufferAttribute(a.mesh.colors, 3));
    g.setIndex(new THREE.BufferAttribute(a.mesh.indices, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.material);
    m.name = `chunk ${a.key}`;
    this.group.add(m);
    this.meshes.set(a.key, m);
    this.stats.chunks = this.meshes.size;
  }

  // ---- Strokes.

  private toMm = (p: THREE.Vector3): [number, number, number] => {
    const b = this.base.boundsMm;
    const c = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v * 1000)));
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
    if (this.cursor >= LIMITS.strokes) return this.refuse(`This world holds ${LIMITS.strokes} strokes at most: undo some to make more.`), false;
    const id = (this.edits.length ? this.edits[this.edits.length - 1]!.id : 0) + 1;
    // A stroke after an undo takes the place of what was undone: there is no redo past it.
    this.edits.length = this.cursor;
    this.stroke = { s: { id, op: this.mode, radiusMm: Math.round(this.radiusM * 1000), pointsMm: [this.toMm(at)] }, hand, sent: 0 };
    this.preview(chunksTouched(this.showing(), this.stroke.s).map(keyOf));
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
    this.preview(chunksTouched(this.showing(), { ...st.s, pointsMm: [last, p] }).map(keyOf));
    if (st.s.pointsMm.length >= LIMITS.points) void this.end();
  }

  /** A preview of the stroke so far: one job at a time; what is asked meanwhile goes with the next. */
  private preview(keys: string[]): void {
    for (const k of keys) if (!this.previewWanted.includes(k)) this.previewWanted.push(k);
    if (this.previewBusy || !this.stroke) return;
    const send = this.previewWanted.splice(0);
    if (!send.length) return;
    this.previewBusy = true;
    void this.remesh(this.showing(), send, "preview").then(() => {
      this.previewBusy = false;
      if (this.stroke) this.preview([]);
    });
  }

  /** The stroke ends: it is one step of the recipe (one undo), its chunks made again from it. */
  async end(): Promise<void> {
    const st = this.stroke;
    if (!st) return;
    this.stroke = null;
    this.previewWanted = [];
    this.edits.push(st.s);
    this.cursor = this.edits.length;
    const r = this.recipe();
    await this.remesh(r, chunksTouched(r, st.s).map(keyOf), "commit");
    await this.changed();
  }

  async undo(): Promise<void> {
    if (this.stroke || this.cursor === 0) return;
    const s = this.edits[--this.cursor]!;
    await this.remesh(this.recipe(), chunksTouched(this.recipe(), s).map(keyOf), "undo");
    await this.changed();
  }

  async redo(): Promise<void> {
    if (this.stroke || this.cursor >= this.edits.length) return;
    const s = this.edits[this.cursor++]!;
    await this.remesh(this.recipe(), chunksTouched(this.recipe(), s).map(keyOf), "redo");
    await this.changed();
  }

  get canUndo(): boolean {
    return this.cursor > 0;
  }
  get canRedo(): boolean {
    return this.cursor < this.edits.length;
  }
  get strokes(): number {
    return this.cursor;
  }

  /** After every change: the new root, kept on this device under it, shown, and the visitor not left in rock. */
  private async changed(): Promise<void> {
    const r = this.recipe();
    const text = recipeText(r);
    this.root = await stateRoot(r);
    try {
      localStorage.setItem(`forge:${this.root}`, text);
      localStorage.setItem("forge:last", this.root);
    } catch {
      /* kept nowhere: the world still works */
    }
    this.settleOnto(r);
    const old = this.rootSign;
    this.rootSign = this.kit.sign("This world's hash", `${this.root.slice(0, 32)} ${this.root.slice(32)} (${this.cursor} ${this.cursor === 1 ? "stroke" : "strokes"})`, [HASH_AT[0], 2.4, HASH_AT[1]], 2.4);
    if (old) {
      old.removeFromParent();
      const i = this.signs.findIndex((s) => s.sprite === old);
      if (i >= 0) this.signs.splice(i, 1);
    }
    this.signs.push({ sprite: this.rootSign, x: HASH_AT[0], z: HASH_AT[1], top: 0 });
    this.liftSigns(r);
    this.note();
  }

  /** SHA-256 over every chunk's field digest, by chunk name: the same terrain, to the sample, gives the same. */
  async terrainDigest(): Promise<string> {
    const r = this.recipe();
    const d = await this.remesh(r, candidateChunks(r).map(keyOf), "digest", true);
    return sha256Hex(canonical(Object.fromEntries([...d].sort(([a], [b]) => (a < b ? -1 : 1)))));
  }

  note(): void {
    this.kit.note("forge", {
      root: this.root,
      strokes: this.cursor,
      redoable: this.edits.length - this.cursor,
      mode: this.mode,
      radiusM: this.radiusM,
      chunks: this.stats.chunks,
      workers: this.workers.length,
      stroking: !!this.stroke,
      groundOffset: Math.round(this.groundOffset * 1000) / 1000,
      respawns: this.respawns,
      lastRespawn: this.lastRespawn,
      refused: this.refused,
      settles: this.settles,
      settling: !!this.settle,
      lastSettle: this.lastSettle,
      // Laptop timings, milliseconds: each chunk's field and mesh, each stroke's chunks made again (commit), each preview.
      ms: {
        load: this.stats.loadMs,
        chunk: { p50: pct(this.stats.chunkMs, 0.5), p95: pct(this.stats.chunkMs, 0.95), n: this.stats.chunkMs.length },
        field: { p50: pct(this.stats.fieldMs, 0.5), p95: pct(this.stats.fieldMs, 0.95) },
        mesh: { p50: pct(this.stats.meshMs, 0.5), p95: pct(this.stats.meshMs, 0.95) },
        stroke: { p50: pct(this.stats.strokeMs, 0.5), p95: pct(this.stats.strokeMs, 0.95), n: this.stats.strokeMs.length },
        preview: { p50: pct(this.stats.previewMs, 0.5), p95: pct(this.stats.previewMs, 0.95), n: this.stats.previewMs.length },
      },
    });
  }

  // ---- The ground under the visitor.

  /** The top of the ground below `fromY` (m, the recipe's frame) at (x, z), or null if (x, fromY, z) is in rock. */
  groundBelow(r: Recipe, x: number, z: number, fromY: number): number | null {
    const xm = Math.round(x * 1000), zm = Math.round(z * 1000);
    let y = Math.round(fromY * 1000);
    if (fieldAt(r, xm, y, zm) < 0) return null;
    for (let n = 0; n < 200 && y > r.boundsMm[1]; n++) {
      const below = y - 125;
      if (fieldAt(r, xm, below, zm) < 0) {
        let lo = below, hi = y;
        for (let k = 0; k < 5; k++) {
          const mid = Math.round((lo + hi) / 2);
          if (fieldAt(r, xm, mid, zm) < 0) lo = mid;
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
      for (let h = 0; h <= 2000 && clear; h += 250) if (fieldAt(r, xm, y + h, zm) < 0) clear = false;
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
    this.lastHead = head.clone();
    if (!this.built) return;
    const r = this.showing();
    const headY = head.y + this.groundOffset;
    // Rock at the eye, or nearer it than EYE_CLEAR (a stroke over them, a dig leaving a wall at their face): up out of it.
    if (!this.eyeClear(r, head.x, headY, head.z)) {
      this.lastRespawn = {
        headMm: [Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)],
        f: fieldAt(r, Math.round(head.x * 1000), Math.round(headY * 1000), Math.round(head.z * 1000)),
        offset: this.groundOffset,
        stroking: this.stroke ? { ...this.stroke.s, pointsMm: this.stroke.s.pointsMm.slice() } : null,
      };
      this.groundOffset = this.clearAbove(r, head.x, head.z, headY, head.y);
      this.respawns++;
      this.settle = null;
      this.kit.sound("land");
      this.note();
    } else {
      const foot = new THREE.Vector2(head.x, head.z);
      const speed = this.lastFoot && dt > 0 ? foot.distanceTo(this.lastFoot) / dt : 0;
      this.lastFoot = foot;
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
    const b = this.base.boundsMm;
    if (x * 1000 < b[0] + 500 || x * 1000 > b[3] - 500 || z * 1000 < b[2] + 500 || z * 1000 > b[5] - 500) return false;
    const r = this.recipe();
    const ground = this.groundBelow(r, x, z, this.groundOffset + STEP_UP);
    return ground !== null && this.eyeClear(r, x, ground + (this.lastHead?.y ?? 1.6), z);
  }

  /** Air at (x, y, z) (the recipe's frame, m) and EYE_CLEAR from it each way along each axis. */
  eyeClear(r: Recipe, x: number, y: number, z: number): boolean {
    const c = EYE_CLEAR;
    for (const [dx, dy, dz] of [[0, 0, 0], [c, 0, 0], [-c, 0, 0], [0, c, 0], [0, -c, 0], [0, 0, c], [0, 0, -c]] as const)
      if (fieldAt(r, Math.round((x + dx) * 1000), Math.round((y + dy) * 1000), Math.round((z + dz) * 1000)) < 0) return false;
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

  /** A doorway of the world's, stood on the ground at (x, z) however it is sculpted. */
  holdDoor(door: THREE.Object3D, x: number, z: number): void {
    this.doors.push({ sprite: door, x, z, top: 0 });
    this.liftSigns(this.recipe());
  }

  /** Each held doorway: how far its foot is from the ground under it (m): for a trial. */
  doorFeet(): { x: number; z: number; off: number }[] {
    return this.doors.map((d) => ({ x: d.x, z: d.z, off: Math.round((d.sprite.position.y + this.groundOffset - d.top) * 1000) / 1000 }));
  }

  /** The ground's top under each sign and doorway, found again after an edit (from the top of the patch down). */
  private liftSigns(r: Recipe): void {
    for (const s of [...this.signs, ...this.doors]) s.top = this.groundBelow(r, s.x, s.z, r.boundsMm[4] / 1000) ?? 0;
    this.placeSigns();
  }

  /** Each held sign: whether its middle is in air, and how far above the ground under it it hangs (m): for a trial. */
  signTops(): { x: number; z: number; air: boolean; lift: number; top: number; ground: [number, number, number] }[] {
    const r = this.recipe();
    return this.signs.map((s) => {
      const y = s.sprite.position.y + this.groundOffset;
      return { x: s.x, z: s.z, air: fieldAt(r, Math.round(s.x * 1000), Math.round(y * 1000), Math.round(s.z * 1000)) >= 0, lift: Math.round((y - s.top) * 1000) / 1000, top: s.top, ground: [s.x, s.top - this.groundOffset, s.z] };
    });
  }

  private placeSigns(): void {
    for (const s of this.signs) s.sprite.position.y = s.top - this.groundOffset + SIGN_LIFT;
    for (const d of this.doors) d.sprite.position.y = d.top - this.groundOffset;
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
    const solid = (t: number) => {
      const p = at(t);
      return fieldAt(r, Math.round(p.x * 1000), Math.round(p.y * 1000), Math.round(p.z * 1000)) < 0;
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
        c.addEventListener("disconnected", () => void (this.hands[i] = null));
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
      const at = this.mode === "off" ? null : this.hit(o.clone(), new THREE.Vector3(0, 0, -1).applyQuaternion(q));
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
