// The tool for pieces that fasten to a building: a model with something it fits snaps to it while it is placed, on a screen
// and with a controller alike. The menus stay away behind `attachPieces` (new-kinds.ts); the rest is only used by such a model.
import * as T from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "./forge.js";
import { dropCopies, fasten, hangingWords, keepFastened, letGo, pieces, usualFit } from "./attach-edit.js";
import { attachPieces } from "./new-kinds.js";
import { modelBounds, putModel, studioStamps, type Asset, type Pose } from "./studio-assets.js";
import type { Model } from "./studio-model.js";
import { Seating, snap, type Ray3, type Snap } from "./voxel/attach.js";
import { kinds, canRow, type Kind } from "./voxel/fastening.js";
import type { Studio } from "./voxel/studio.js";

export const withPieces = (label: string, n: number) => (n ? label + " · " + hangingWords(n, "it") : label);

const fastened = (s: Studio) => (s.models ?? []).flatMap((a) => a.poses.filter((p) => p.fix).map((pose) => ({ asset: a, pose })));

// Paint belongs to one copy of the list, and a row is one: only its first piece would show the stamps.
const stamped = (m: Model) => m.parts.some((p) => p.stamp), noStampRow = "A model with stamps on it can't make a row yet. Place single pieces.";

export class Fastening {
  /** A new piece becomes a row along its side. */
  repeat = false;
  /** Millimetres between the middles of two pieces in a row, at least. */
  gap = 1000;
  turn = 0;
  /** Which fastened copy the menu works on, counted over the world. */
  pick = -1;
  readonly ghost = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x5af3eb, transparent: true, opacity: 0.35, depthWrite: false }), 64);
  private answer?: Snap;
  private seating?: Seating;
  /** The last place asked about, in steps of 2 cm, so a hand held still asks once. */
  private readonly asked = { x: NaN, y: NaN, z: NaN, index: -1, state: undefined as Studio | undefined, gap: 0, turn: 0, placing: undefined as object | undefined };
  private readonly at = new T.Vector3();
  private readonly ray: Ray3 = { from: [0, 0, 0], to: [0, 0, 0] };
  private readonly matrix = new T.Matrix4();
  private readonly size = new T.Matrix4();

  constructor(private readonly f: Forge, private readonly say: (words: string) => void) {
    this.ghost.name = "forge-fastening";
    this.ghost.count = 0;
    this.ghost.visible = false;
    this.ghost.frustumCulled = false;
    this.ghost.raycast = () => {};
    f.group.add(this.ghost);
  }
  /** The model in hand fits a building. */
  get takes() { return !!this.f.placing?.model.fit; }
  stop() { this.answer = undefined; this.asked.placing = undefined; this.ghost.visible = false; }

  /** Where the piece in hand would go. Only asks again when the pointer came to another place. */
  aim(o: T.Vector3, d: T.Vector3, ground: T.Vector3 | null) {
    const { f, asked } = this, placing = f.placing, b = f.blockout;
    if (!placing?.model.fit) return;
    const hit = b.aim(o, d, ground, false), index = hit ? b.aimedAt : -1, state = b.state;
    // Through an opening the ray counts, not what is far behind it.
    const via = placing.model.fit.on === "opening" ? d : undefined, k = via ? 500 : 50, p = via ?? hit;
    const x = p ? Math.round(p.x * k) : 1e9, y = p ? Math.round(p.y * k) : 0, z = p ? Math.round(p.z * k) : 0, gap = this.repeat ? this.gap : 0;
    if (asked.x !== x || asked.y !== y || asked.z !== z || asked.index !== index || asked.state !== state || asked.gap !== gap || asked.turn !== this.turn || asked.placing !== placing) {
      if (asked.state !== state || !this.seating) this.seating = new Seating(state);
      Object.assign(asked, { x, y, z, index, state, gap, turn: this.turn, placing });
      for (let i = 0; i < 3; i++) { this.ray.from[i] = o.getComponent(i) * 1000; this.ray.to[i] = (o.getComponent(i) + d.getComponent(i)) * 1000; }
      this.answer = snap(this.seating, index < 0 ? undefined : { index, x: hit!.x * 1000, y: hit!.y * 1000, z: hit!.z * 1000 }, placing.model, placing.scale,
        { step: b.interval === 1 ? 1 : 50, turn: this.turn, ...(gap && canRow(placing.model.fit.on) ? { gap } : {}), ray: this.ray });
      this.draw();
    }
    // A press needs a place, also where one looks out through a door.
    if (hit) return hit;
    const seat = this.answer && "seats" in this.answer ? this.answer.seats[0] : undefined;
    return seat ? this.at.set(seat.x, seat.y, seat.z).multiplyScalar(0.001) : hit;
  }
  private draw() {
    const placing = this.f.placing, ghost = this.ghost, seats = this.answer && "seats" in this.answer ? this.answer.seats : [];
    ghost.count = Math.min(64, seats.length);
    ghost.visible = ghost.count > 0;
    if (!ghost.visible || !placing) return;
    const { min, max } = modelBounds(placing.model), k = placing.scale / 100000;
    this.size.makeScale(Math.max(0.01, (max[0] - min[0]) * k), Math.max(0.01, (max[1] - min[1]) * k), Math.max(0.01, (max[2] - min[2]) * k))
      .setPosition(((min[0] + max[0]) / 2) * k, ((min[1] + max[1]) / 2) * k, ((min[2] + max[2]) / 2) * k);
    for (let i = 0; i < ghost.count; i++) {
      const s = seats[i];
      ghost.setMatrixAt(i, this.matrix.makeRotationY((s.yaw * Math.PI) / 18000).setPosition(s.x / 1000, s.y / 1000, s.z / 1000).multiply(this.size));
    }
    ghost.instanceMatrix.needsUpdate = true;
  }
  /** Fastens the piece in hand where it shows. */
  place() {
    const { f, answer } = this, placing = f.placing;
    if (!placing) return;
    if (!answer || "why" in answer) return void f.refuse(answer?.why ?? "Point at a building.");
    if (placing.loose) return void f.refuse("A fastened piece can't be loose. Choose Placement · Fixed in Studio.");
    if (answer.fix.gap && stamped(placing.model)) return void f.refuse(noStampRow);
    const made = fasten(f.blockout.state, answer.index, answer.fix, answer.seats, placing.scale), next = made.studio;
    next.models = putModel(next.models, placing.model, made.pose);
    if (stamped(placing.model)) next.effects = [...(next.effects ?? []), ...studioStamps(next.models, placing.model)];
    const slot = next.models.findIndex((a) => a.poses.some((p) => p.fix?.to === made.pose.fix!.to && p.x === made.pose.x && p.y === made.pose.y && p.z === made.pose.z));
    this.pick = next.models.slice(0, slot + 1).reduce((n, a) => n + a.poses.filter((p) => p.fix).length, 0) - 1;
    return f.change(next);
  }
  /** Called for every edit of the layout: pieces keep their place, or go with what they hung on. */
  follow(value: Studio) {
    const { studio, lost } = keepFastened(this.f.blockout.state, value);
    if (lost) this.say(pieces(lost) + (lost === 1 ? " lost its place and went" : " lost their place and went") + " with it · Undo brings all of it back");
    return studio;
  }

  private listed?: { state: Studio; list: { asset: Asset; pose: Pose }[] };
  /** The fastened copies of the world, listed once for a layout: menus ask often. */
  list() {
    const state = this.f.blockout.state;
    if (this.listed?.state !== state) this.listed = { state, list: fastened(state) };
    return this.listed.list;
  }
  get current() { return this.list()[this.pick]; }
  /** Changes the chosen copy in the world. */
  async edit(apply: (pose: Pose, s: Studio) => void) {
    const s = structuredClone(this.f.blockout.state), at = fastened(s)[this.pick];
    if (!at) return;
    try { apply(at.pose, s); await this.f.change(s); }
    catch (e) { this.f.refuse((e as Error).message); }
  }
  /** As a row, or as one piece again, in the middle of where the row was. */
  asRow(pose: Pose, gap: number | undefined) {
    const { along: _, end: __, gap: ___, count: ____, ...rest } = pose.fix!;
    if (gap && stamped(this.current!.asset.model)) throw Error(noStampRow);
    if (gap) { pose.fix = { ...rest, gap }; return; }
    const seating = new Seating(this.f.blockout.state), index = seating.indexOf(rest.to), model = this.current?.asset.model;
    const made = index === undefined || !model ? undefined : seating.solve(index, model, pose.fix!, pose.scale);
    pose.fix = { ...rest, along: Math.round(made?.u ?? 0) };
  }
}

const names: Record<Kind, string> = { wall: "a wall", floor: "a floor", ceiling: "a ceiling", corner: "a corner", edge: "an edge", opening: "a window or door" };

/** In Studio: what the model fits, and which side of it is the front. */
export function fitTools(f: Forge, add: (row: UiAction) => void) {
  const draft = () => f.bench!.draft, hidden = () => !attachPieces.open || !!f.bench?.edit.editing;
  const set = (on: Kind | undefined, front = 0) => {
    try {
      draft().change((m) => { if (on) m.fit = usualFit(m, on, front); else delete m.fit; });
      f.bench!.update();
    } catch (e) { f.refuse((e as Error).message); }
  };
  add({ id: "fg-studio-fit", hidden, label: () => { const fit = draft().model.fit; return "Fits · " + (fit ? names[fit.on] : "stands freely"); },
    act: () => { const fit = draft().model.fit; set(fit ? kinds[kinds.indexOf(fit.on) + 1] : kinds[0], fit?.front); } });
  add({ id: "fg-studio-fit-front", hidden: () => hidden() || !draft().model.fit, label: () => "Front side · turned " + draft().model.fit?.front + "°",
    act: () => { const fit = draft().model.fit!; set(fit.on, (fit.front + 90) % 360); } });
  add({ id: "fg-studio-fit-here", hidden: () => hidden() || !draft().model.fit, label: () => "Touches at the middle of #" + draft().part.id,
    act: () => {
      try { draft().change((m, p) => { Object.assign(m.fit!, { x: p.x, y: p.y, z: p.z }); }); f.bench!.update(); }
      catch (e) { f.refuse((e as Error).message); }
    } });
}

type Slider = (id: string, label: string, hidden: () => boolean, value: () => number, act: (n: number) => Promise<void>, max: number, min: number, text: (n: number) => string) => void;

/** In Build: rows, turning and letting go, for the piece in hand and for one that hangs already. */
export function attachTools(f: Forge, add: (row: UiAction) => void, slider: Slider, say: () => void) {
  const t = f.fastening;
  const none = () => !attachPieces.open || !t.current, idle = () => !attachPieces.open || (!t.takes && !t.current);
  const kind = () => (t.takes ? f.placing!.model : t.current?.asset.model)?.fit?.on, noRow = () => idle() || !kind() || !canRow(kind()!);
  const fix = () => (t.takes ? undefined : t.current?.pose.fix), isRow = () => { const at = fix(); return at ? !!(at.gap || at.count) : t.repeat; };
  add({ id: "fg-attach-pick", icon: "pin", hidden: () => !attachPieces.open || t.takes || !t.list().length,
    label: () => { const n = t.list().length, at = t.current; return at ? "Fastened piece " + (t.pick + 1) + " of " + n + " · on " + names[at.asset.model.fit!.on] : "Choose a fastened piece · " + n; },
    act() { t.pick = ((t.pick + 2) % (t.list().length + 1)) - 1; say(); } });
  add({ id: "fg-attach-repeat", hidden: noRow, label: "Repeat along the wall", on: isRow,
    async act() {
      if (!fix()) { t.repeat = !t.repeat; return say(); }
      const row = isRow();
      await t.edit((pose) => t.asRow(pose, row ? undefined : t.gap));
    } });
  slider("fg-attach-gap", "At least this far apart", () => noRow() || !isRow(), () => fix()?.gap ?? t.gap, async (n) => {
    t.gap = Math.max(50, Math.round(n / 50) * 50);
    if (fix()) await t.edit((pose) => t.asRow(pose, t.gap)); else say();
  }, 10000, 50, (n) => n / 1000 + " m");
  add({ id: "fg-attach-turn", hidden: idle, label: () => "Turn · " + (fix() ? (fix()!.turn ?? 0) : t.turn) + "°",
    async act() {
      if (!fix()) { t.turn = (t.turn + 90) % 360; return say(); }
      await t.edit((pose) => { const turn = ((pose.fix!.turn ?? 0) + 90) % 360; if (turn) pose.fix!.turn = turn; else delete pose.fix!.turn; });
    } });
  add({ id: "fg-attach-free", hidden: () => none() || t.takes, label: () => isRow() ? "Let go · single pieces" : "Let go",
    act: () => t.edit((pose, s) => {
      const r = f.recipe();
      letGo(s, pose, (x, z, from) => f.groundBelow(r, x, z, from) ?? f.groundBelow(r, x, z, r.boundsMm[4] / 1000, from));
      t.pick = -1;
    }) });
  add({ id: "fg-attach-delete", icon: "close", tone: "warn", hidden: () => none() || t.takes, label: () => isRow() ? "Delete this row" : "Delete this piece",
    act: () => t.edit((pose, s) => { dropCopies(s, new Set([pose])); t.pick = -1; }) });
}
