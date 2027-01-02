import { OpeningLight } from "./opening-light.js";
import { PlateDebris } from "./plate-debris.js";
import { plateOptions, breakableGlass } from "./plate-options.js";
import { PlateWindow } from "./plate-window.js";
import { ParticleLight, particleLightingEnabled } from "./particle-light.js";
import { readVan, type Van } from "./van-placement.js";
import { reflectionVan, vanSite } from "./van-probe.js";
import { FireEnvelope, lightGain } from "./light-lod.js";
import type { Refusal } from "./circuits.js";
import { FixtureBatch, woodMaterial } from "./fixture-batch.js";
import { Obstacles } from "./cable-path.js";
import { LineRig } from "./rigging.js";
import { MachineSound } from "./machine-sound.js";
import { Motion } from "./timeline.js";
import { maskTest, bakeStroke, connected, wallNormal } from "./spread.js";
import { PaintHit, MovingPaint } from "./fire-support.js";
import { FireSurfaces } from "./fire-surfaces.js";
import type { PlacedModels } from "./studio-instances.js";
import * as T from "three";
import type { Blockout } from "./blockout.js";
import type { Studio } from "./voxel/studio.js";
import { sameAgain } from "./held-choice.js";
import type { WorldKit } from "../../shared/world.js";
import type { Stickers } from "./decals.js";
import { LocalReflection } from "./local-reflection.js";
import { shimmer } from "./effect-haze.js";
import { Particles, playTone, birthFraction, particleFade, particleScale, particleRangeSq } from "./particles.js";
import { finish, wheel, wheelMaterial } from "./glazing.js";
import { defaults, glazing, lighting, site, type Site, type Surface, type Effects } from "./fx-data.js";
import { styleOf, usualHaze, usualLight, type FullEffect } from "./effect-style.js";
import { Births, flicker } from "./effect-births.js";
import { shadeLayer } from "./shadow-edge.js";
import type { Touch } from "./ripple-contacts.js";
const pos = (s: Site) => new T.Vector3(s.x, s.y, s.z).multiplyScalar(0.001);
const up = new T.Vector3(0, 1, 0);
export class Workshop {
  readonly sound: MachineSound;
  failure?: (channel: number, source: string, reason: Refusal) => void;
  private issues: (Refusal | undefined)[] = [];
  private issue(i: number, s: Site, reason?: Refusal) {
    if (this.issues[i] === reason) return;
    this.issues[i] = reason;
    if (reason && s.channel) this.failure?.(s.channel, s.kind + " #" + (i + 1), reason);
  }
  private stains = new Map<number, number>();
  obstacles?: Obstacles;
  readonly cables: LineRig[] = [];
  readonly fixtures = new Map<number, T.Object3D>();
  private spin = new Map<number, number>();
  readonly probe = new LocalReflection();
  readonly root = new T.Group();
  readonly glassDebris = new PlateDebris(this.root);
  private openings = new OpeningLight(this.root);
  private readonly panes = new Map<number,PlateWindow>();
  private glassFloor=(x:number,z:number,y:number)=>{
    const soil=this.b.soil?.(Math.round(x*1000),Math.round(z*1000));
    const base=Number.isFinite(soil) ? soil!/1000 : -this.model.position.y;
    return this.b.floor(x,z,y+.04,base) ?? base;
  };
  readonly batch = new Particles();
  readonly display = { openings:true, fire:true, haze:true, particles:true, flash:true, flashLight:true };
  private particleLight = new ParticleLight();
  draft = site("Emitter");
  selected = -1;
  testing = false;
  override?: Surface;
  paused = false;
  solo = false;
  stroke?: Site;
  preview?: number;
  private motions: Motion[] = [];
  private readonly gateIds = new WeakMap<Motion, number>();
  private crates: T.Object3D[] = [];
  /** Rebuilt in fixture insertion order on apply. Studio proxies carry
   * their own moving boxes and are filtered by PlaceLight. */
  get lightCrates(): readonly T.Object3D[] { return this.crates; }
  private batches: FixtureBatch[] = [];
  readonly travel = new Map<number, string>();
  private phases = Array<string>(17).fill("");
  travelRevision = 0;
  private report(channel: number, state: string) {
    if ((this.travel.get(channel) ?? "") === state) return;
    if (state) this.travel.set(channel, state);
    else this.travel.delete(channel);
    this.travelRevision++;
  }
  private gusts: Motion[] = [];
  private quenched = new Set<number>();
  machinePose() {
    let ash = 0;
    for (const id of this.quenched) ash |= 1 << id;
    return {
      ...(this.models?.tracks.length ? { studio: this.models.tracks.map((m) => Math.round(m?.time ?? 0)) } : {}),
      times: this.motions.map((m) => Math.round(m.time)),
      reels: this.cables.map((w) => Math.round(w.route.reel * 1000)),
      ash,
    };
  }
  restorePose(p: ReturnType<Workshop["machinePose"]>, eye: T.Vector3) {
    if (p.times.length !== this.motions.length || p.reels.length !== this.cables.length) return;
    if (p.studio) this.models?.restore(p.studio);
    this.motions.forEach((m, i) => {
      const t = m.site.track;
      if (!t || p.times[i] > t.duration + t.delay) return;
      if (m.site.kind === "Gate") {
        // Reconcile through the same sweep as a local move. A delayed
        // snapshot cannot close the gate through the person in the doorway.
        m.gate(0, false, true, eye, undefined, Math.max(0.3, eye.y + this.model.position.y), this.crates, p.times[i]);
      } else {
        m.time = p.times[i];
        m.update(0, false);
      }
    });
    this.cables.forEach(({ route }, i) => {
      route.reel = p.reels[i] * 0.001;
      route.wind(0, false);
    });
    this.quenched.clear();
    for (let i = 0; i < this.list.length; i++) if (p.ash & (1 << i)) this.quenched.add(i);
  }
  get extinguished() {
    return this.quenched.size;
  }
  clear(x: number, y: number, z: number, h: number) {
    for (const m of this.motions) if (!m.clear(x, y, z, h)) return false;
    return true;
  }
  private gates = -1;
  private allowed?: (p: T.Vector3) => boolean;
  readonly paintHit = new PaintHit();
  beginPaint(at: T.Vector3) {
    const support = this.paintHit.id || undefined;
    const studioFace = this.paintHit.studioFace;
    const face = support || studioFace ? this.paintHit.normal : this.b.faceNormal;
    if (support || studioFace) {
      if (face.y < -0.001) throw Error("Paint the top or side of the object.");
      at = studioFace ? this.paintHit.partLocal(at) : this.paintHit.local(this.fixtures.get(support! - 1)!, at);
    }
    const wall = studioFace ? face.y < 0.5 :
      (support !== undefined || !this.b.onSoil) && Math.abs(face.y) < 0.02 && face.lengthSq() > 0.99;
    const wallAngle = wall ? (Math.round(Math.atan2(face.x, face.z) * 1800 / Math.PI) + 3600) % 3600 : undefined;
    const n = wallAngle === undefined ? up : wallNormal(wallAngle);
    this.stroke = {
      ...this.toPlace,
      wallAngle,
      support,
      studioFace,
      path: [],
      x: Math.round(at.x * 1000 + n.x * 30),
      y: Math.round(at.y * 1000 + n.y * 30),
      z: Math.round(at.z * 1000 + n.z * 30),
    };
  }
  paint(at: T.Vector3) {
    const s = this.stroke!;
    const preview = at;
    if ((s.support ?? 0) !== this.paintHit.id || !this.paintHit.samePart(s.studioFace)) return;
    if (s.studioFace) {
      const normal = this.paintHit.normal;
      if (s.wallAngle === undefined ? normal.y < 0.5 : normal.dot(wallNormal(s.wallAngle)) < 0.5) return;
      at = this.paintHit.partLocal(at);
    } else if (s.support) {
      const mesh = this.fixtures.get(s.support - 1);
      if (!mesh) return;
      at = this.paintHit.local(mesh, at);
      if (s.wallAngle === undefined ? this.paintHit.normal.y !== 1 : this.paintHit.normal.dot(wallNormal(s.wallAngle)) < 0.99) return;
    }
    const p = [Math.round(at.x * 1000) - s.x, Math.round(at.y * 1000) + 30 - s.y, Math.round(at.z * 1000) - s.z];
    if (s.wallAngle !== undefined) {
      const n = wallNormal(s.wallAngle);
      // Ignore stray samples from the floor or a wall behind a window.
      if (Math.abs(p[0] * n.x + p[2] * n.z + 30) > (s.studioFace ? 140 : 60)) return;
      p[0] = Math.round(p[0] * n.z - p[2] * n.x);
      p[1] -= 30;
      p[2] = 0;
    }
    const a = s.path!.at(-1) ?? [0, 0, 0];
    const axis = s.wallAngle === undefined ? 2 : 1;
    if (s.path!.length >= 80 || Math.hypot(p[0] - a[0], p[axis] - a[axis]) < Math.max(180, s.w * 0.18)) return;
    s.path!.push(p);
    this.batch.add(styleOf(this.kit, s).layers[0], preview, up, 3, ++this.seq);
    this.root.visible = true;
  }
  private kit: Effects = {};
  /** Local scene dressing, outside the authored sites and their saved indices. */
  previewSites:readonly Site[]=[];
  private nodes: Site[] = [];
  private emitters: {
    id: number;
    site: Site;
    point: T.Vector3;
    style: FullEffect;
    births: Births;
    active: boolean;
    /** It burns what touches it, and what it touches. */
    hot?: boolean;
    /** It throws light. */
    bright?: boolean;
    core: T.Vector3;
    graph?: ReturnType<typeof bakeStroke>;
    moving?: MovingPaint;
    cells?: ReturnType<typeof connected>;
    age: number;
    front: number;
  }[] = [];
  private solids: T.Mesh[] = [];
  propSelection?:()=>number;
  propMoved?:(index:number)=>void;
  /** Takes a placed effect in hand with its own few settings, or none (-1) for a new one (fx-tools.ts). */
  choose?: (index: number) => void;
  /** Which placed effect a ray in the model's own meters meets: where it stands, or what rises from there. `end`: where the ray meets the world. */
  pick(ray: T.Ray, end?: T.Vector3 | null) {
    const far = end ? ray.origin.distanceTo(end) + 0.6 : Infinity, met = new T.Vector3();
    let found = -1, best = 1;
    for (const [i, s] of this.nodes.entries()) {
      if (s.kind !== "Emitter" && s.kind !== "Paint") continue;
      const from = this.paintOrigin(i) ?? pos(s), line = [from];
      if (s.kind === "Emitter") {
        const l = styleOf(this.kit, s).layers[0];
        line.push(from.clone().setY(from.y + Math.min(1, l.lift / 1000 + (l.aim < 90 ? (l.speed * l.life) / 2e6 : 0))));
      } else if (!s.support && !s.studioFace) for (const [a, b, c] of s.path ?? []) {
        const n = s.wallAngle === undefined ? undefined : wallNormal(s.wallAngle);
        line.push(from.clone().add(n ? new T.Vector3(a * n.z, b, -a * n.x).multiplyScalar(0.001) : new T.Vector3(a, b, c).multiplyScalar(0.001)));
      }
      const wide = s.kind === "Paint" ? T.MathUtils.clamp(s.w / 2000, 0.25, 0.6) : 0.25;
      for (let k = 0; k < Math.max(1, line.length - 1); k++) {
        const off = ray.distanceSqToSegment(line[k], line[Math.min(k + 1, line.length - 1)], met), away = met.distanceTo(ray.origin);
        // From far off it is still some pixels wide. Where two stand in each other, the one that was pressed closer to its middle.
        const miss = off / Math.max(wide, away * 0.012) ** 2;
        if (away <= far && miss < best) { best = miss; found = i; }
      }
    }
    return found;
  }
  paintOrigin(index:number){
    return this.emitters.find(e=>e.id===index)?.point.clone();
  }
  poseIndex = -1;
  /** As with a chosen piece (blockout.ts). */
  holdChoice(own = false) {
    const { selected, poseIndex } = this, was = this.b.state, prop = this.propSelection?.() ?? -1;
    const copies = (s: Studio) => (s.models ?? []).flatMap((m) => m.poses.map((pose) => ({ hash: m.hash, pose })));
    return () => {
      const now = this.b.state;
      this.selected = sameAgain(was.effects, now.effects, selected, own);
      if (poseIndex < 0 && prop < 0) return;
      const from = copies(was), to = copies(now);
      this.poseIndex = sameAgain(from, to, poseIndex, own);
      this.propMoved?.(sameAgain(from, to, prop, own));
    };
  }
  get pose() {
    let i = this.poseIndex;
    if (i < 0) return;
    for (const a of this.b.state.models ?? []) {
      if (i < a.poses.length) return a.poses[i];
      i -= a.poses.length;
    }
  }
  get helpers() {
    return this.marker;
  }
  private marker = new T.Group();
  private lamp?: T.SpotLight;
  private lampY = NaN;
  private glow?: T.PointLight;
  private shimmer?: T.Mesh;
  private time = { value: 0 };
  private lastSound = -1;

  private seq = 0;
  private previous = false;
  private signature = "";
  constructor(
    private model: T.Group,
    private b: Blockout,
    private stickers: Stickers,
    private audio: WorldKit["audio"],
    readonly models?: PlacedModels,
  ) {
    this.sound = new MachineSound(audio);
    b.coatings.reflection = this.probe;
    model.add(this.root);
    this.root.name = "forge-effects";
  }
  get current() {
    return this.nodes[this.selected] ?? this.draft;
  }
  /** What a tap or a stroke puts down. An effect of the maker's own that Undo or somebody else took away meanwhile leaves the built-in one nearest to it. */
  private get toPlace() {
    const { own, ...rest } = this.current;
    return this.selected >= 0 || own === undefined || this.kit.own?.some((e) => e.id === own) ? this.current : rest;
  }
  get list() {
    return this.nodes;
  }
  get palette() {
    return this.kit;
  }
  repairGlass() {
    this.glassDebris.clear();
    for (const pane of this.panes.values()) pane.restore();
    this.panes.clear();
  }
  private pane(id:number) {
    const mesh=this.fixtures.get(id);
    if(!breakableGlass() || this.nodes[id]?.kind!=="Glass" || !(mesh instanceof T.Mesh) ||
       !mesh.visible || Math.min(mesh.scale.x,mesh.scale.y,mesh.scale.z)<=0) return;
    let pane=this.panes.get(id);
    if(!pane){
      pane=new PlateWindow(mesh,this.glassDebris,this.probe,this.b.water.sky,plateOptions,
        ()=>finish(this.probe,this.b.water.sky,this.kit.glass ?? glazing,this.kit.light ?? lighting,false,this.time));
      this.panes.set(id,pane);
    }
    return pane;
  }
  testGlass(){
    const id=this.nodes[this.selected]?.kind==="Glass" ? this.selected : this.nodes.findIndex(s=>s.kind==="Glass");
    const pane=this.pane(id), target=pane?.test(), mesh=this.fixtures.get(id);
    if(!mesh || !target) return false;
    // Local editor preview only. No activation or signal is sent.
    return !!this.strike(mesh,target,new T.Vector3(0,0,-1).applyQuaternion(mesh.quaternion));
  }
  restart() {
    this.openings.clear();
    this.repairGlass();
    this.paused = false;
    this.seq = 0;
    this.quenched.clear();
    this.travel.clear();
    this.issues.length = 0;
    this.travelRevision++;
    this.spin.clear();
    this.stains.clear();
    this.heatRate = this.exposureClock = 0;
    this.lit = -1;
    this.fireEnvelope.reset();
    this.sound.finish(true);
    if (this.stickers.stains) this.stickers.deposit(this.b, []);
    for (const m of this.motions) m.time = 0;
    this.batch.reset();
    for (const e of this.emitters) {
      e.births.reset();
      e.age = e.front = 0;
      e.active = false;
    }
  }
  strike(object: T.Object3D, point: T.Vector3, direction: T.Vector3) {
    // Only actual fixtures can receive an item hit. Never trust an id on
    // imported geometry. Portable item scripts cannot supply a channel.
    for (const [id, m] of this.fixtures) {
      if (m !== object || !m.visible) continue;
      const site = this.nodes[id];
      if (site.kind === "Glass" && breakableGlass()) {
        if (!this.pane(id)?.strike(point,direction)) return;
      } else if (site.kind !== "Crate" && !site.onHit) return;
      if (site.kind === "Gate" && site.unlock && this.travel.get(site.channel) === "LOCKED") return;
      const surface = site.kind === "Crate" ? "Timber" : site.kind === "Glass" ? "Glass" : "Metal";
      // Don't leave stationary decals floating where a movable prop used to be.
      this.hit(point, direction.clone().negate(), surface, ++this.seq, false);
      return { id, site };
    }
  }
  hit(at: T.Vector3, normal: T.Vector3, surface: Surface, seed = ++this.seq, mark = true) {
    const r = this.kit.responses?.[surface] ?? defaults[surface];
    const n = normal.clone().normalize();
    if (!n.lengthSq()) n.copy(up);
    this.root.visible = true;
    this.batch.emit(this.kit, r.burst, at, n, this.kit.recipes?.[r.burst]?.rate ?? 18, seed);
    if (mark && r.mark !== "None") {
      const [x, y, z] = at.toArray().map((v) => Math.round(v * 1000));
      const soil = n.y > 0.4 && Math.abs((this.b.soil?.(x, z) ?? Infinity) - y) < 90;
      this.stickers.transient(this.b, {
        x,
        y,
        z,
        size: r.size,
        angle: r.mark === "Lath" ? 0 : Math.abs(seed * 117) % 360,
        kind: r.mark,
        normal: [n.x * 1000, n.y * 1000, n.z * 1000],
        soil: soil ? true : undefined,
      });
    }
    if (this.time.value - this.lastSound > 0.07) {
      this.lastSound = this.time.value;
      playTone(this.audio, r.tone);
    }
  }
  /** Something touched the water, `force` 0 to 1: from a few low drops to a splash, and as loud. */
  splash(at: T.Vector3, force: number, how: Touch = "in") {
    const r = this.kit.responses?.Water ?? defaults.Water;
    const much = how === "in" ? 0.12 + 0.88 * force : 0.7 * force;
    const amount = (this.kit.recipes?.[r.burst]?.rate ?? 18) * much * 1.5;
    this.root.visible = true;
    // Small drops stay low.
    const [layer] = styleOf(this.kit, r.burst).layers;
    this.batch.add({ ...layer, speed: layer.speed * (0.32 + 0.68 * force) }, at, up, amount, ++this.seq, at, 0.5 + 0.6 * force);
    if (this.time.value - this.lastSound > 0.07) {
      this.lastSound = this.time.value;
      playTone(this.audio, r.tone, (how === "in" ? 0.3 : 0.12) + 1.2 * force);
    }
  }
  anchor = false;
  place(at: T.Vector3) {
    const slot = this.b.surfaceSlot;
    const x = Math.round(at.x * 1000),
      y = Math.round(at.y * 1000),
      z = Math.round(at.z * 1000);
    if (this.testing) {
      const wet = this.b.water.surfaceLevel(x, z);
      const water = slot === "ground" && wet > y;
      const surface =
        this.override ??
        (water
          ? "Water"
          : (this.kit.assign?.[slot] ?? (slot === "ground" ? "Earth" : slot === "orange" ? "Metal" : "Concrete")));
      if(water)this.b.water.ripples?.stir(at.x,at.z);
      this.hit(water ? new T.Vector3(at.x, wet / 1000, at.z) : at, water ? up : this.b.faceNormal, surface);
      this.root.visible = true;
      return;
    }
    const p = this.toPlace;
    if (p.studioBody) throw Error("Move the Studio copy under Timeline.");
    if (this.anchor && p.kind === "Cable" && this.selected >= 0) {
      this.anchor = false;
      const list = [...this.nodes];
      list[this.selected] = { ...p, pinB: 0, end: [x - p.x, y - p.y, z - p.z] };
      return list;
    }
    const next = {
      ...p,
      x,
      y:
        y +
        (p.kind === "Emitter"
          ? 30
          : p.kind === "Lamp"
            ? 3000
            : p.kind === "Valve" || p.kind === "Cable"
              ? 0
              : Math.round(p.h / 2)),
      z,
    };
    const list = [...this.nodes];
    if (this.selected >= 0 && list[this.selected]) list[this.selected] = next;
    else list.push(next);
    return list;
  }
  private vanProbe?: Van;
  bake(reset = false, van = this.b.state.vans?.[0]) {
    const authored = this.nodes.find((p) => p.kind === "Probe");
    this.vanProbe = readVan && !authored ? van : undefined;
    this.probe.schedule(authored ?? (this.vanProbe ? vanSite(this.vanProbe) : undefined), reset);
  }
  /** `moved`: where the ground can have changed since (mm), if somebody knows. */
  apply(load: boolean, region = false, moved?: (x: number, z: number) => boolean) {
    const state = this.b.state;
    const previous = this.nodes;
    this.nodes = this.previewSites.length ? [...(state.effects??[]),...this.previewSites] : state.effects ?? [];
    this.kit = state.paint?.effects ?? {};
    this.hazards = this.nodes.some(
      (s) => !!s.damage && (s.kind === "Paint" || (s.kind === "Emitter" && s.mode === "Loop")) && styleOf(this.kit, s).burns,
    );
    if (load) {
      this.poseIndex = -1;
      this.preview = undefined;
      this.selected = -1;
      this.solo = this.testing = false;
      this.stickers.transient(this.b);
    }
    if (this.selected >= this.nodes.length) this.selected = -1;
    const sig = JSON.stringify([this.nodes, this.kit, state.sky]);
    this.bake(load);
    if (this.lamp) this.lamp.shadow.needsUpdate = true;
    if (sig === this.signature && !load) {
      if (!region) this.models?.bindBodies(this.nodes,this.fixtures);
      if (this.obstacles?.refresh(this.nodes, this.fixtures)) {
        for (const cable of this.cables) cable.route.refit();
        this.lines();
      }
      for (const m of this.motions) {
        const idx = previous.indexOf(m.site as Site);
        if (idx >= 0) m.site = this.nodes[idx];
      }
      this.rebuildStrokes(region, moved ?? true);
      return;
    }
    this.gates = -1;
    this.signature = sig;
    this.restart();
    this.lamp?.dispose();
    this.lamp = undefined;
    this.glow = undefined;
    this.shimmer = undefined;
    this.lampY = NaN;
    this.b.atmosphere.localShadow = false;
    this.root.remove(this.batch.mesh);
    for (const { mesh } of this.batches) mesh.dispose();
    this.batches.length = 0;
    this.root.traverse((m) => {
      if (m instanceof T.Mesh || m instanceof T.LineSegments) {
        m.geometry.dispose();
        m.material.dispose();
      }
    });
    this.motions = [];
    this.gusts = [];
    this.fixtures.clear();
    this.crates.length = 0;
    for (const wire of this.cables) wire.line.dispose();
    this.cables.length = 0;
    this.obstacles = this.nodes.some((s) => s.kind === "Cable" && s.tension && s.contact !== 0)
      ? new Obstacles(this.b, this.nodes, this.fixtures)
      : undefined;
    this.root.clear();
    this.marker.clear();
    this.solids = [];
    this.emitters = [];
    this.root.add(this.batch.mesh, this.marker);
    for (const s of this.nodes) if (s.kind === "Emitter" || s.kind === "Paint") this.batch.expect(styleOf(this.kit, s).layers);
    const light = this.kit.light ?? lighting;
    const timber: T.Mesh<T.BufferGeometry, T.Material>[] = [],
      valves: T.Mesh<T.BufferGeometry, T.Material>[] = [];
    let sharedWheel: T.BufferGeometry | undefined;
    for (const [id, s] of this.nodes.entries()) {
      const point = pos(s);
      if (s.kind === "Cable") {
        this.cables.push(new LineRig(s, this.root, this.nodes, this.obstacles));
        continue;
      }
      if (s.kind === "Sound") {
        const source = new T.Mesh(
          new T.IcosahedronGeometry(0.13, 0),
          new T.MeshBasicMaterial({ wireframe: true, color: 0xffd077 }),
        );
        source.position.copy(point);
        this.marker.add(source);
        continue;
      }
      if (["Gate", "Gust", "Crate", "Lift"].includes(s.kind)) {
        const gust = s.kind === "Gust";
        const mesh = new T.Mesh(
          new T.BoxGeometry(),
          gust
            ? new T.MeshBasicMaterial({ wireframe: true, color: 0x95ffee })
            : new T.MeshLambertMaterial({ color: this.b.state.paint?.orange ?? 0x285958 }),
        );
        mesh.name = "forge-" + s.kind.toLowerCase();
        this.fixtures.set(id, mesh);
        if (s.kind === "Crate") {
          this.crates.push(mesh);
          mesh.userData.crate = id;
          if (s.studioBody) {
            mesh.userData.studioProp = true;
            mesh.material.visible = false;
            mesh.material.color.setHex(0xffffff);
            mesh.raycast = function (ray,hits) {
              if (this.visible) T.Mesh.prototype.raycast.call(this,ray,hits);
            };
          } else {
            timber.push(mesh);
            mesh.material.color.setHex(s.fracture ? 0xe7854a : 0xecc586);
          }
          // The shared timber tile already draws a dark bevel on all four edges.
        }
        mesh.position.copy(point);
        mesh.scale.set(s.w, s.h, s.d).multiplyScalar(0.001);
        mesh.rotation.y = gust ? 0 : (s.yaw * Math.PI) / 180;
        const m = new Motion(s, mesh.position, mesh.rotation);
        if (s.kind === "Gate") this.gateIds.set(m, id);
        if (s.kind !== "Crate") this.motions.push(m);
        if (gust) {
          this.gusts.push(m);
          this.marker.add(mesh);
        } else {
          mesh.receiveShadow = true;
          mesh.material.onBeforeCompile = s.kind==="Gate"
            ? shader=>this.b.coatings.bindGate(shader,mesh.matrix)
            : shader=>this.b.coatings.shade.bind(shader,mesh.matrix);
          this.b.coatings.shade.programs.own(mesh.material, "rooms", "probes");
          this.root.add(mesh);
        }
      } else if (s.kind === "Mask") {
        const geometry =
          s.shape === "Sphere"
            ? new T.SphereGeometry(0.5, 12, 8)
            : s.shape === "Cylinder"
              ? new T.CylinderGeometry(0.5, 0.5, 1, 14)
              : new T.BoxGeometry();
        const bounds = new T.Mesh(
          geometry,
          new T.MeshBasicMaterial({
            wireframe: true,
            color: s.inside ? 0x5cffb5 : 0xff9a60,
            transparent: true,
            opacity: 0.48,
            depthWrite: false,
          }),
        );
        bounds.position.copy(point);
        bounds.rotation.y = (s.yaw * Math.PI) / 180;
        bounds.scale.set(s.w, s.h, s.d).multiplyScalar(0.001);
        this.marker.add(bounds);
      } else if (s.kind === "Emitter" || s.kind === "Paint") {
        if (s.track) this.motions.push(new Motion(s, point));
        const style = styleOf(this.kit, s);
        this.emitters.push({
          id,
          point,
          site: s,
          style,
          births: new Births(style),
          age: 0,
          core: new T.Vector3(),
          front: 0,
          active: false,
        });
        if ((style.light || style.haze) && !this.glow) {
          this.glow = new T.PointLight(usualLight.tint, 0, usualLight.reach / 10);
          this.glow.position.copy(point);
          this.glow.position.y += 0.45;
          this.root.add(this.glow);
          this.heat(point);
        }
      } else if (s.kind === "Lamp") {
        const lamp = (this.lamp = new T.SpotLight(
          light.tint,
          light.power * 0.18,
          s.h / 1000,
          Math.atan2(s.w, s.h),
          light.falloff / 100,
        ));
        lamp.position.copy(point);
        lamp.target.position.copy(point).add(new T.Vector3(0, -1, 0));
        lamp.shadow.mapSize.set(256, 256);
        lamp.shadow.autoUpdate = false;
        lamp.shadow.needsUpdate = true;
        lamp.shadow.bias = -0.0006;
        lamp.shadow.normalBias = 0.025;
        lamp.shadow.camera.layers.enable(shadeLayer);
        this.root.add(lamp, lamp.target);
      } else if (s.kind === "Probe") {
        const box = new T.Box3Helper(
          new T.Box3().setFromCenterAndSize(point, new T.Vector3(s.w, s.h, s.d).multiplyScalar(0.001)),
          0xaaddff,
        );
        const silver = new T.Mesh(
          new T.SphereGeometry(0.15, 16, 10),
          finish(this.probe, this.b.water.sky, glazing, { ...lighting, brass: 0xffffff, shine: 100 }, true),
        );
        silver.position.copy(point);
        this.marker.add(silver, box);
      } else {
        const valve = s.kind === "Valve";
        const mesh = new T.Mesh<T.BufferGeometry, T.Material>(
          valve ? (sharedWheel ??= wheel()) : new T.PlaneGeometry(),
          valve ? new T.MeshBasicMaterial() : finish(this.probe, this.b.water.sky, this.kit.glass ?? glazing, light, false, this.time),
        );
        mesh.position.copy(point);
        mesh.rotation.y = (s.yaw * Math.PI) / 180;
        mesh.scale.set(s.w, s.h, s.d).multiplyScalar(0.001);
        mesh.castShadow = mesh.receiveShadow = valve;
        if (valve && s.track) {
          mesh.material.dispose();
          mesh.material = wheelMaterial(this.probe, this.b.coatings.shade, light, mesh.matrix);
        }
        this.root.add(mesh);
        this.fixtures.set(id, mesh);
        if (s.track) this.motions.push(new Motion(s, mesh.position, mesh.rotation));
        else if (valve) valves.push(mesh);
        else this.solids.push(mesh);
      }
    }
    if (timber.length)
      this.batches.push(new FixtureBatch(timber, woodMaterial(this.b.coatings.shade), "forge-timber", this.root));
    if (valves.length) {
      const batch = new FixtureBatch(
        valves,
        wheelMaterial(this.probe, this.b.coatings.shade, light),
        "forge-wheels",
        this.root,
      );
      this.batches.push(batch);
      this.solids.push(batch.mesh);
    }
    this.models?.bindBodies(this.nodes,this.fixtures);
    this.rebuildStrokes(region);
    this.lines();
    this.root.visible = !!this.nodes.length;
  }
  lines() {
    this.models?.syncBodies();
    for (const batch of this.batches) batch.update();
    this.obstacles?.update(this.fixtures);
    for (const wire of this.cables) wire.update(this.fixtures);
  }
  platform(x: number, z: number, from: number, ground: number | null) {
    for (const [id, m] of this.fixtures) {
      const s = this.nodes[id];
      if (s.kind !== "Lift") continue;
      const dx = x - m.position.x,
        dz = z - m.position.z,
        t = m.rotation.y;
      const h = m.position.y + m.scale.y * 0.5;
      if (
        h <= from &&
        h > (ground ?? -Infinity) &&
        Math.abs(dx * Math.cos(t) - dz * Math.sin(t)) <= m.scale.x * 0.5 &&
        Math.abs(dx * Math.sin(t) + dz * Math.cos(t)) <= m.scale.z * 0.5
      )
        ground = h;
    }
    return ground;
  }
  // One narrow wisp refracts the room sample above the hottest flame. No framebuffer copy.
  private heat(point: T.Vector3) {
    const plane = (this.shimmer = shimmer(this.probe, this.time, this.shimmerGain));
    plane.position.copy(point);
    plane.position.y += 1.02;
    this.root.add(plane);
  }
  private lit = -1;
  /** The light and the shimmer of the effect that has them now. A burning crate burns as the world's own fire does. */
  private look: Pick<FullEffect, "light" | "haze"> = {};
  private readonly fireEnvelope = new FireEnvelope();
  private readonly glowPoint = new T.Vector3();
  private readonly shimmerGain = { value: 0 };
  private exposureClock = 0;
  private samplePosition = new T.Vector3();
  private lightAt = new T.Vector3();
  private probeAt = new T.Vector3();
  hazards = false;
  heatRate = 0;
  get lightSource() {
    return this.lit;
  }
  private wall(a: T.Vector3, b: T.Vector3) {
    if (this.surfaces?.blocked(a, b) ?? this.b.obstructed(a, b)) return true;
    for (const m of this.motions) {
      if (m.site.kind !== "Gate") continue;
      const cos = Math.cos(m.yaw),
        sin = Math.sin(m.yaw);
      // Segment against the current oriented door leaf.
      const dx = a.x - m.target.x,
        dz = a.z - m.target.z,
        vx = b.x - a.x,
        vz = b.z - a.z;
      let min = 0,
        max = 1;
      for (let i = 0; i < 3; i++) {
        const u = i === 0 ? cos * dx - sin * dz : i === 1 ? a.y - m.target.y : sin * dx + cos * dz;
        const v = i === 0 ? cos * vx - sin * vz : i === 1 ? b.y - a.y : sin * vx + cos * vz;
        const r = (i === 0 ? m.site.w : i === 1 ? m.site.h : m.site.d) * 0.0005;
        if (Math.abs(v) < 1e-7) {
          if (Math.abs(u) > r) {
            max = -1;
            break;
          }
          continue;
        }
        const l = (-r - u) / v,
          h = (r - u) / v;
        min = Math.max(min, Math.min(l, h));
        max = Math.min(max, Math.max(l, h));
        if (max < min) break;
      }
      if (max >= min) return true;
    }
    return false;
  }
  // One source for both eyes. Score only on the low-frequency heat tick.
  // Hysteresis prevents the light jumping between adjacent, equally hot fires.
  private sampleHeat(eye: T.Vector3, playing: boolean, overview: boolean) {
    let best = Infinity,
      source = -1;
    this.heatRate = 0;
    const consider = (id: number, p: T.Vector3, height: number) => {
      const q = this.probeAt.copy(p);
      q.y += height;
      const d = q.distanceToSquared(eye) * (id === this.lit ? 0.78 : 1);
      if (d >= best || (!overview && (d > 900 || this.wall(q, eye)))) return;
      best = d;
      source = id;
      this.lightAt.copy(q);
    };
    const feet = this.samplePosition.copy(eye);
    feet.y = Math.max(-this.model.position.y + 0.15, eye.y - 1.65);
    for (const e of this.emitters) {
      if (!e.hot && !e.bright) continue;
      const p = e.front ? e.core : e.point;
      if (e.bright) consider(e.id, p, (e.style.light ?? usualLight).height / 100);
      if (!e.hot) continue;
      const damage = e.site.damage ?? 0;
      if (!playing || overview || damage <= this.heatRate || (this.allowed && !this.allowed(feet))) continue;
      const touching = (a: T.Vector3) =>
        Math.abs(a.y - feet.y) < 0.68 && (feet.x - a.x) ** 2 + (feet.z - a.z) ** 2 < 0.19 && !this.wall(a, feet);
      if (!e.cells ? touching(p) : this.touches(e, touching)) this.heatRate = damage;
    }
    for (const m of this.crates)
      if (playing && m.visible && m.userData.burning) consider(m.userData.crate, m.position, m.scale.y * 0.43 + 0.23);
    this.lit = source;
  }
  private touches(e: Workshop["emitters"][number], near: (p: T.Vector3) => boolean) {
    for (let i = 0; i < e.front; i++) if (near(e.cells![i].point)) return true;
    return false;
  }
  // Use the authored fire front, independent of the viewer's particle budget.
  heatAt(p: T.Vector3, radius: number, exclude?: T.Object3D) {
    if (this.paused || (this.allowed && !this.allowed(p))) return false;
    const near = (a: T.Vector3) => a.distanceToSquared(p) < (radius + 0.32) ** 2 && !this.wall(a, p);
    for (const m of this.crates) {
      if (m === exclude || !m.visible || !m.userData.burning || m.userData.burnAge < 0.6) continue;
      const reach = radius + Math.min(1, Math.max(m.scale.x, m.scale.y, m.scale.z) * 0.5) + 0.1;
      if (m.position.distanceToSquared(p) <= reach * reach && !this.wall(m.position, p)) return true;
    }
    for (const e of this.emitters) {
      if (!e.hot) continue;
      if (!e.cells) {
        if (near(e.point)) return true;
        continue;
      }
      if (this.touches(e, near)) return true;
    }
    return false;
  }
  private surfaces?: FireSurfaces;
  private sprayDelay=0;
  updateSpray(){
    if(this.sprayDelay && !--this.sprayDelay)this.rebuildSpray();
  }
  /** Where the spray asked for the ground when it was made (mm). Undefined: it isn't known. */
  private sprayed?:number[];
  /** Whether the spray falls where it fell: nothing moved where it asked, nor within three metres, where a model may stand. */
  private spraysOn(moved:(x:number,z:number)=>boolean){
    const at=this.sprayed;
    if(!at||this.sprayDelay)return false;
    for(let i=0;i<at.length;i+=2)for(const [x,z] of [[0,0],[3000,0],[-3000,0],[0,3000],[0,-3000]])if(moved(at[i]+x,at[i+1]+z))return false;
    return true;
  }
  /** `later`: the spray may come in a picture of its own, and the one before stays until then; or not at all, where nothing under it moved. */
  rebuildStrokes(region=false, later:boolean|((x:number,z:number)=>boolean)=false) {
    this.surfaces = undefined;
    for (const e of this.emitters) {
      if (e.site.kind !== "Paint") continue;
      const follow = e.site.follow ?? e.style.burns;
      const mesh = e.site.support && this.fixtures.get(e.site.support - 1);
      const part = e.site.studioFace && this.models?.paintTarget(e.site.studioFace);
      e.moving = part ? MovingPaint.onPart(e.site, part) : mesh ? new MovingPaint(e.site, mesh) : undefined;
      e.moving?.sync();
      // If the copy lost its ground, never reinterpret its local offsets as world coordinates.
      e.graph = e.moving?.graph ?? (e.site.studioFace || e.site.support ? [] :
        bakeStroke(e.site, follow ? (this.surfaces ??= new FireSurfaces(this.b, this.models)) : undefined));
      e.point.copy(e.graph[0]?.point ?? pos(e.site));
    }
    this.gates = -1;
    // Keep collision and fire in the commit. Rebuild decorative spray on
    // a later frame, always from the latest committed banks and Studio poses.
    if(!region && typeof later==="function" && this.spraysOn(later))return;
    this.sprayDelay=region ? 2 : later ? this.sprayDelay || 2 : 0;
    if(region)this.b.water.spray.hide();
    else if(!later)this.rebuildSpray();
  }
  private rebuildSpray(){
    // Only index fixed models near actual water queries. Include the
    // page halo, a downstream step and the resolved paths of free strands.
    const bounds=()=>{
      const box=new T.Box3(), p=new T.Vector3();
      for(const page of this.b.plan?.channels.values()??[])if(page.reach){
        box.expandByPoint(p.set(page.minX*.001,0,page.minZ*.001));
        box.expandByPoint(p.set(page.minX*.001+page.side*.25,0,page.minZ*.001+page.side*.25));
      }
      for(const mark of this.b.waterMarks)if(mark.falls?.layer){
        const path=this.b.water.ribbons.paths.get(mark);
        if(!path)return undefined;
        for(const v of path)box.expandByPoint(v);
      }
      if(box.isEmpty())return undefined;
      box.min.y=-Infinity;
      box.max.y=Infinity;
      return box.expandByScalar(.5);
    };
    let support=this.surfaces;
    const asked:number[]=this.sprayed=[];
    this.b.water.spray.rebuild(this.b.plan, (x,z,ceiling) => {
      asked.push(x,z);
      const surfaces = support ??= new FireSurfaces(this.b,this.models,bounds());
      return Math.max(1000*surfaces.support(x/1000,z/1000,ceiling/1000),this.b.water.crags.support(x,z,ceiling));
    },this.b.waterMarks,this.b.water.ribbons.paths);
  }
  private coal = new T.Vector3();
  burning(m: T.Object3D) {
    const p = this.coal.copy(m.position);
    p.y += m.scale.y * 0.43;
    if (this.paused || (this.allowed && !this.allowed(p))) return;
    const seed = ++this.seq;
    p.x += Math.sin(seed * 2.4) * m.scale.x * 0.36;
    p.z += Math.cos(seed * 2.4) * m.scale.z * 0.36;
    this.batch.emit(this.kit, "Fire", p, up, 2, seed, m.position);
    if (seed % 5 === 0) this.batch.emit(this.kit, "Smoke", p, up, 1, seed);
  }
  roomCapture(renderer:T.WebGLRenderer,dt:number){
    if(this.b.settling)return;
    this.probe.room(renderer,this.model,this.b,dt,()=>{
      const meshes:T.Object3D[]=[...this.b.captureObjects(),...this.batches.map(b=>b.mesh)];
      for(const [i,m] of this.fixtures){
        const s=this.nodes[i];
        if(s && (s.kind==="Gate"||s.kind==="Lift"||s.kind==="Glass"||(s.kind==="Valve"&&s.track)))meshes.push(m);
      }
      for(const m of this.model.children)if(m.name.startsWith("forge-object-"))meshes.push(m);
      return meshes;
    });
  }
  tick(
    dt: number,
    renderer: T.WebGLRenderer | null,
    eye: T.Vector3,
    overview: boolean,
    playing: boolean,
    signal: (channel: number) => boolean,
    send?: (channel: number, on: boolean) => void,
    camera?: T.Camera | null,
    detailEye = eye,
    holdMotion = false,
  ) {
    if (playing !== this.previous) {
      this.previous = playing;
      this.preview = undefined;
      this.restart();
      this.solo = false;
      this.stickers.transient(this.b);
    }
    if(this.panes.size) {
      if (!breakableGlass()) this.repairGlass();
      else if (!holdMotion && !this.paused) {
        for (const pane of this.panes.values()) pane.tick(dt);
        if (this.glassDebris.count) this.glassDebris.tick(dt,this.glassFloor);
      }
    }
    this.stickers.tick(this.b, dt);
    // A parked van can provide a capture site even with an empty effects
    // list. A finished cube still needs its inverse when the table moves.
    if (renderer && this.probe.hasSite && !this.probe.auto && !this.b.settling) {
      if (readVan && this.vanProbe && this.b.state.vans) {
        const target = reflectionVan(this.vanProbe, this.b.state.vans, detailEye);
        if (target !== this.vanProbe) this.bake(false, target);
      }
      // The probe's key light has its own direction. Keep all six faces
      // independent of the visitor's current patch of sunlight.
      const {fgRoomOn:room,fgRoomIndirect:indirect} = this.b.coatings.shade.rooms.uniforms;
      const was=room.value, bounced=indirect.value;
      indirect.value = room.value = false;
      try { this.probe.step(renderer, this.model, dt, () => [...this.b.captureObjects(), ...this.solids], this.b.water.sky); }
      finally { room.value = was; indirect.value = bounced; }
    }
    if (!this.nodes.length && !this.batch.live && !this.batch.mesh.visible && (!this.root.visible || this.openings.visible)) {
      // Static windows can exist without a single effect or moving door.
      this.openings.frame(this.b,this.nodes,this.fixtures,eye,this.emitters,undefined,0,1,this.display.openings);
      this.root.visible = this.openings.visible;
      this.time.value += dt;
      return;
    }
    this.marker.visible =
      !playing &&
      this.b.tool === "effect" &&
      ["Probe", "Paint", "Mask", "Gust", "Sound", "Cable"].includes(this.current.kind);
    // Its light is in the place's finished picture. A lamp that can't be seen isn't in the shaders either.
    if (this.lamp && (this.b.placeLit || this.b.coatings.shade.rooms.place.ready)) this.lamp.visible = this.b.atmosphere.localShadow = false;
    else if (this.lamp) {
      const s = this.nodes.find((p) => p.kind === "Lamp")!,
        l = this.kit.light ?? lighting;
      const scale = this.model.scale.x;
      const distance = eye.distanceTo(this.lamp.position), range = s.h * .001;
      const gain = overview ? 1 : lightGain(distance, range);
      this.lamp.intensity = !s.channel || signal(s.channel) ? gain * l.power * 0.18 * scale * scale * this.b.coatings.shade.rooms.place.live : 0;
      this.lamp.distance = range * scale;
      // Drop the cached pass only after the last visible shadow has faded.
      this.lamp.shadow.intensity = 1 - T.MathUtils.smoothstep(distance, 9, 14);
      const enabled =
        !!l.shadow && !overview && this.lamp.intensity > 0 && distance < (this.lamp.castShadow ? 16 : 14);
      if (enabled && (!this.lamp.castShadow || this.lampY !== this.model.position.y))
        this.lamp.shadow.needsUpdate = true;
      this.lampY = this.model.position.y;
      this.b.atmosphere.localShadow = this.lamp.castShadow = enabled;
    }
    if (!holdMotion && playing && this.motions.length) this.phases.fill("");
    if (!holdMotion) for (const m of this.motions) {
      const enabled = !m.site.channel || signal(m.site.channel);
      const preview =
        !playing && !this.pose && this.b.tool === "effect" && this.current === m.site && this.preview !== undefined
          ? this.preview * 0.01
          : undefined;
      if (playing && m.site.kind === "Gate") {
        m.gate(
          dt,
          enabled,
          !m.site.unlock || signal(m.site.unlock),
          eye,
          send,
          Math.max(0.3, eye.y + this.model.position.y),
          this.crates,
        );
        const ch = m.site.channel;
        const state = m.state;
        if (ch) this.issue(this.gateIds.get(m)!, m.site as Site,
          state === "BLOCKED" || state === "JAMMED" || (enabled && (state === "NO TRACK" || state === "LOCKED"))
            ? state : undefined);
        if (
          ch &&
          m.state &&
          (!this.phases[ch] ||
            m.state === "BLOCKED" ||
            m.state === "JAMMED" ||
            m.state === "LOCKED" ||
            m.state === "NO TRACK")
        )
          this.phases[ch] = m.state;
      } else m.update(playing ? dt : 0, enabled, playing ? undefined : (preview ?? 0), send);
    }
    if (!holdMotion && playing && this.motions.length) for (let ch = 1; ch <= 16; ch++) this.report(ch, this.phases[ch]);
    this.batch.lighting = particleLightingEnabled() ? this.particleLight.set(
      this.b.roomFill, this.b.roomSun, this.b.roomLamps, this.model.scale.x, this.b.coatings.shade.rooms, this.lamp, this.glow,
    ) : undefined;
    this.batch.configureView(camera);
    if (this.paused) {
      this.batch.tick(0, 0, 0);
      this.heatRate = 0;
      if (this.glow) this.glow.intensity = 0;
      if (this.shimmer) this.shimmer.visible = false;
      this.sound.finish(true);
      return;
    }
    for (let i = 0; i < this.nodes.length; i++) {
      const s = this.nodes[i],
        mesh = this.fixtures.get(i);
      const on = playing && (!s.channel || signal(s.channel));
      if (!on) this.sound.reset(32 + i);
      if (playing && s.channel && s.kind === "Sound")
        this.issue(i, s, on && (!s.cue || s.cue === "Silent" || s.gain === 0) ? "SILENT" : undefined);
      if (playing && s.channel && s.kind === "Lift")
        this.issue(i, s, on && !s.track ? "NO TRACK" : undefined);
      if (s.kind === "Valve" && mesh && s.spin) {
        const u = T.MathUtils.clamp((this.spin.get(i) ?? 0) + (on ? dt : -dt) / 1.4, 0, 1);
        this.spin.set(i, u);
        mesh.rotation.z = (u * s.spin * Math.PI) / 180;
      }
      if (playing && !overview && mesh?.userData.burning) {
        this.sound.listen(
          64 + i,
          this.kit.recipes?.Fire?.sound ?? "Fire",
          0.32 * Math.max(0, 1 - eye.distanceTo(mesh.position) / 10),
          true,
        );
      } else if (s.kind === "Crate") this.sound.reset(64 + i);
      if (on && s.cue && !overview) {
        const d = mesh
          ? eye.distanceTo(mesh.position)
          : Math.hypot(s.x / 1000 - eye.x, s.y / 1000 - eye.y, s.z / 1000 - eye.z);
        const loop = s.kind === "Sound" ? s.mode === "Loop" : ["Flow", "Fire", "Motor"].includes(s.cue);
        this.sound.listen(32 + i, s.cue, (s.gain ?? 60) * 0.01 * Math.max(0, 1 - d / 12), loop);
      }
    }
    this.time.value += dt;
    let gates = 0;
    for (const p of this.nodes) if (p.kind === "Mask" && p.channel && signal(p.channel)) gates |= 1 << p.channel;
    if (gates !== this.gates) {
      this.gates = gates;
      this.allowed = this.nodes.some((s) => s.kind === "Mask") ? maskTest(this.nodes, signal) : undefined;
      for (const e of this.emitters)
        if (e.site.kind === "Paint") {
          e.cells = connected(e.graph!, this.allowed ?? (() => true));
          e.front = 0;
        }
    }
    let demand = 0;
    for (const e of this.emitters) {
      const s = e.site,
        dist = overview || e.cells ? 0 : eye.distanceToSquared(e.point);
      if (e.moving?.sync() && e.graph?.length) {
        e.point.copy(e.graph[0].point);
        // Recompute distances only when a world-space mask can split the
        // connected front. Rigid motion preserves the unmasked distances.
        if (this.allowed) e.cells = connected(e.graph, this.allowed);
        e.front = 0;
      }
      const enabled = !s.channel || signal(s.channel);
      if (!enabled) this.quenched.delete(e.id);
      if (enabled && e.style.burns && e.moving &&
          this.b.water.waterLevel(e.point.x * 1000, e.point.z * 1000) > e.point.y * 1000) this.quenched.add(e.id);
      if (enabled && e.style.burns)
        for (const m of this.gusts) {
          if ((!m.site.channel || signal(m.site.channel)) && m.weight(e.point) > 0.55) this.quenched.add(e.id);
        }
      const reason = !enabled ? undefined :
        (e.moving && !e.moving.mesh.visible) || (e.graph && !e.graph.length) ? "NO SURFACE" :
        this.quenched.has(e.id) ? "QUENCHED" :
        (e.cells && !e.cells.length) || (this.allowed && !this.allowed(e.point)) ? "MASKED" :
        e.style.burns && this.b.water.waterLevel(e.point.x * 1000, e.point.z * 1000) > e.point.y * 1000 ? "UNDERWATER" : undefined;
      if (playing && s.channel) this.issue(e.id, s, reason);
      const on = enabled && !reason &&
        (!this.solo || this.selected === e.id) &&
        (s.mode !== "Triggered" || !!s.channel);
      const loop = s.mode === "Loop" || s.kind === "Paint";
      e.hot = on && e.style.burns && loop;
      e.bright = on && !!(e.style.light || e.style.haze) && loop;
      if (on && (dist < particleRangeSq || e.hot || e.bright)) {
        const style = e.style;
        if (playing && !overview && (loop || !e.active))
          this.sound.listen(
            e.id,
            style.sound,
            style.volume * 0.01 * Math.max(0, 1 - eye.distanceTo(e.point) / 12),
            loop,
          );
        e.age += dt;
        const cells = e.cells;
        if (cells)
          while (e.front < cells.length && (!s.growth || cells[e.front].distance <= e.age * s.growth * 0.001)) {
            e.core.lerp(cells[e.front].point, 1 / (e.front + 1));
            e.front++;
          }
        const stain = style.stain;
        if (playing && !e.moving && stain && stain !== "None") {
          const marks = this.stains.get(e.id) ?? 0;
          const stride = cells ? Math.ceil(cells.length / 6) : 1;
          if (marks < (cells ? 6 : 1) && marks * stride < e.front + (cells ? 0 : 1)) {
            const p = cells?.[marks * stride]?.point ?? e.point;
            const x = Math.round(p.x * 1000),
              z = Math.round(p.z * 1000),
              soil = this.b.soil?.(x, z);
            const wall = s.wallAngle === undefined ? undefined : wallNormal(s.wallAngle);
            const floor = wall ? p.y : this.b.floor(p.x, p.z, p.y + 0.04, Number.isFinite(soil) ? soil! / 1000 : null);
            if (floor !== null && p.y - floor < 0.24 && (!wall || (s.follow ?? style.burns))) {
              this.stickers.deposit(this.b, [
                {
                  kind: stain,
                  x: x - Math.round((wall?.x ?? 0) * 30),
                  y: Math.round(floor * 1000),
                  z: z - Math.round((wall?.z ?? 0) * 30),
                  normal: wall ? [Math.round(wall.x * 1000), 0, Math.round(wall.z * 1000)] : [0, 1000, 0],
                  angle: (e.id * 89 + marks * 67) % 360,
                  size: Math.min(2100, cells ? s.w : Math.max(420, style.layers[0].start * 2)),
                  ...(!wall && Math.abs(soil! - floor * 1000) < 10 ? { soil: true as const } : {}),
                },
              ]);
            }
            this.stains.set(e.id, marks + 1);
          }
        }
        // Fire, masks and deposits remain authoritative beyond the visible
        // range. Only the particle births sleep. Never accumulate a backlog.
        const distance = cells && !overview ? eye.distanceToSquared(e.core) : dist;
        if (distance >= particleRangeSq) {
          e.active = true;
          continue;
        }
        const density = !cells
          ? 1
          : style.burns
            ? Math.min(1.86, 1.18 + e.front * 0.018)
            : Math.min(4, 0.24 + e.front * 0.042);
        // Ease the requested spawn rate into the distance instead of allocating
        // full-size plumes for a tabletop view or the far edge of the world.
        const rate = style.layers[0].rate;
        const lod = overview ? 0.35 : birthFraction(distance, rate * density);
        const scale = particleScale(lod), fade = particleFade(distance);
        this.seq = e.births.plan(Math.min(0.1, dt), {
          loop, started: !e.active, amount: density * lod, lod, scale, fade, seq: this.seq,
          point: e.point, cells, front: e.front, core: e.core,
          // A built-in effect never had a direction, and an older world may say one that nobody saw.
          turn: s.own ? s.yaw * Math.PI / 180 : 0,
        });
        demand += e.births.wanted;
      }
      if (!on) {
        this.sound.reset(e.id);
        e.births.rest();
        e.age = e.front = 0;
      }
      // A trigger edge is consumed once, even if the listener is elsewhere.
      // Walking back into range must not replay an explosion or its sound.
      e.active = on;
    }
    // Divide this tick's remaining slots among emitters before constructing
    // any particles. Even the last puff gets its share in a crowded scene.
    if (demand) for (const { births } of this.emitters) {
      if (!births.wanted) continue;
      const quota = Math.round(Math.min(demand, this.batch.room) * births.wanted / demand);
      demand -= births.wanted;
      births.send(this.batch, quota);
    }
    if (this.glow) {
      if ((this.exposureClock -= dt) <= 0) {
        this.sampleHeat(eye, playing, overview);
        this.exposureClock = 0.12;
      }
      const gain = overview ? 1 : 1 - T.MathUtils.smoothstep(eye.distanceTo(this.lightAt), 18, 30);
      const envelope = this.fireEnvelope;
      envelope.follow(this.lit, gain, dt);
      if (this.lit >= 0 && envelope.owner === this.lit) {
        this.glowPoint.copy(this.lightAt);
        this.look = this.emitters.find((e) => e.id === this.lit)?.style ?? styleOf(this.kit, "Fire");
      }
      const light = this.look.light ?? { ...usualLight, power: 0 }, haze = this.look.haze ?? { ...usualHaze, strength: 0 };
      this.shimmerGain.value = envelope.gain * (haze.strength / 100);
      const fire = envelope.gain > 0;
      const t = this.time.value;
      this.glow.color.set(light.tint);
      this.glow.intensity = fire && this.display.fire ? envelope.gain * (light.power / 10) * flicker(light, t) * (this.kit.shade?.fire ?? 100) * 0.01 * this.model.scale.x ** 2 : 0;
      this.glow.userData.steady = { power: fire && this.display.fire ? envelope.gain * (light.power / 10) * (this.kit.shade?.fire ?? 100) * 0.01 * this.model.scale.x ** 2 : 0, at: this.glowPoint };
      if (fire) {
        this.glow.position.copy(this.glowPoint);
        this.glow.position.y += 0.08 * Math.sin(9 * t);
        this.shimmer!.position.copy(this.glowPoint);
        this.shimmer!.position.y += 0.32 * (haze.size / 100);
      }
      this.glow.distance = (light.reach / 10) * this.model.scale.x;
      this.shimmer!.scale.setScalar(haze.size / 100);
      this.shimmer!.visible = this.display.haze && fire && haze.strength > 0;
    }
    this.openings.frame(this.b,this.nodes,this.fixtures,eye,this.emitters,this.fireEnvelope,this.time.value,
      this.display.fire ? (this.kit.shade?.fire??100)*.01 : 0,this.display.openings);
    this.sound.finish();
    const wind = this.b.wind.vector.value;
    this.batch.tick(Math.min(dt, 0.1), wind.x * wind.z, wind.y * wind.z, this.allowed, this.gusts, signal);
    if (!this.display.particles) this.batch.mesh.visible = false;
    this.root.visible = !!this.nodes.length || !!this.batch.live || this.openings.visible;
  }
}
