import {x10Menu} from "./address.js";
import { renderDefaults } from "./render-defaults.js";
// "Close-up detail" in the guard room's tour stop: the switches in Travel, and a timed run through the parts for a headset. On
// when one arrives with the room's finished light, as the evening is (quest-stops.ts).
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import type { Blockout } from "./blockout.js";
import type { FineState } from "./surface-detail.js";
import { Box3, Vector3, type ShaderMaterial } from "three";
import { guardDamage, guardGlows, guardPuddles } from "./close-room.js";
import { closeLamps } from "./close-lamps.js";
import { eveningMood } from "./place-moods.js";
import { RoomSight } from "./room-sight.js";
import { damageModes, overDamage, RoomDamage, shapesBeside, type DamageMode } from "./damage.js";
import { HeadsetLoad, tellsLoad } from "./headset-load.js";
import { evening, eveningCheaper, type RoomAtmosphere } from "./room-atmosphere.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";
import { besideOf, loadOfTurn, newTurn, RoomTiming, type TimedTurn, type Timekeeper } from "./room-timings.js";
import { drawnLight } from "./room-shadow-test.js";
import { guardOpening } from "./room-opening.js";
import { chooseThings, lean } from "./things-choice.js";
import { WetFloor, wetModes, type WetMode } from "./wet-floor.js";

export type CloseSetup = {
  /** X10 compares the original (false) and 1.4× (true) with deeper relief.
   * Keep all four in one setting so timed tours borrow and restore them together. */
  enhanced?: boolean | 2 | 3;
  /** Half-millimetre grain on the walls. */ grain: boolean;
  /** Holes in the concrete and joints between bricks that one can look into. */ depth: boolean;
  /** The relief is shaded by where the lamps are. */ relief: boolean;
  damage: DamageMode;
  /** The room and its lamps, only the lamps, or neither, in water and glaze. */ mirror: WetMode;
  /** Fewer lamps and shorter steps in the walls' own shader. */ cheaper: boolean;
  /** Percent of the distance at which all of it is gone. */ distance: number;
};
/** X10 opens with the wet floor reflecting the room and its lamps on both desktop and headset. */
export const closeFull: Readonly<CloseSetup> = { grain: true, depth: true, relief: true, damage: "shapes", mirror: "full", cheaper: false, distance: 100 };
/** What a headset opens the room with. */
export const closeCheaper: Readonly<CloseSetup> = { ...closeFull, cheaper: true, distance: 75 };
export const closeNone: Readonly<CloseSetup> = { grain: false, depth: false, relief: false, damage: "off", mirror: "off", cheaper: false, distance: 100 };
/** Each part by itself, against the same room with none, and then together. */
export const closeTurns: Readonly<Record<string, CloseSetup>> = {
  "None of it": closeNone,
  "Fine grain": { ...closeNone, grain: true },
  "Grain, holes and joints": { ...closeNone, grain: true, depth: true },
  "The same with relief shading": { ...closeNone, grain: true, depth: true, relief: true },
  "Wall damage": { ...closeNone, damage: "shapes" },
  "Wall damage, painted flat": { ...closeNone, damage: "flat" },
  "Reflections": { ...closeNone, mirror: "full" },
  "Reflections of lamps only": { ...closeNone, mirror: "light" },
  "All of it": closeFull,
  "All of it, cheaper": closeCheaper,
};
export const distances = [50, 75, 100, 150, 200] as const;

/** The inside of the guard room, metres. */
const INSIDE = new Box3(new Vector3(2.8, 0, 4.3), new Vector3(7.2, 2.8, 7.7));
/** What the switches do to a room. */
export class CloseRoom {
  readonly wet: WetFloor;
  damage?: RoomDamage;
  /** Why there is no damage to see, if there can't be any. */
  why = "";
  private had?: boolean;
  private asking = false;
  private lampsOf = "";
  private pictureOf = "";
  constructor(private readonly group: Forge["group"], private readonly b: Blockout, private readonly shapes = shapesBeside) {
    this.wet = new WetFloor(guardPuddles, b.coatings);
    this.wet.glows(guardGlows);
    this.wet.mode = "off";
  }
  private make() {
    if (this.asking) return;
    this.asking = true;
    this.shapes(guardDamage).then((s) => {
      if (this.gone) return;
      this.damage = new RoomDamage(guardDamage, this.b.coatings, s);
      this.damage.mode = "off";
      this.group.add(this.damage.group);
    }, (e: Error) => { this.why = e.message; });
  }
  /** The walls' own detail, as opposed to the damage on them, couldn't be made on this device. */
  get bare() { return this.b.coatings.fine!.state === "failed"; }
  /** Nothing left to be worked out for this setup. */
  ready(s: CloseSetup) {
    const fine = this.b.coatings.fine!, probe = this.b.coatings.reflection!;
    return this.b.coatings.shade.programs.settled && (s.damage === "off" || !!this.damage || !!this.why) && (!(s.grain || s.depth || s.relief) || this.bare || (fine.on && fine.close.uniforms.closeSheets.value)) &&
      (s.mirror !== "full" || (probe.uniforms.roomAuto.value && probe.uniforms.roomMix.value >= 1));
  }
  apply(s: CloseSetup) {
    const { close } = this.b.coatings.fine!, rooms = this.b.coatings.shade.rooms;
    close.parallax = s.enhanced === 2 || s.enhanced === 3 ? s.enhanced : s.enhanced === undefined ? renderDefaults.reliefDepth : s.enhanced ? 1.4 : 1;
    const far = s.distance / 100 * close.reachScale;
    this.b.coatings.fine!.closeUp((this.b.coatings.fine!.kept = s.grain || s.depth || s.relief));
    close.set("micro", +s.grain); close.set("depth", +s.depth); close.set("lean", +s.relief);
    close.uniforms.closeCheap.value = s.cheaper;
    this.b.coatings.shade.programs.touch();
    if (rooms.place?.ready && this.lampsOf !== rooms.place.mood) {
      this.lampsOf = rooms.place.mood;
      closeLamps(rooms.place.beside, rooms.place.uniforms, this.b, this.lampsOf === eveningMood.name ? eveningMood : undefined);
      rooms.place.send();
    }
    if (close.reach !== far) close.reach = far;
    if (s.damage !== "off" && !this.damage) this.make();
    if (this.damage) {
      this.damage.mode = s.damage;
      const u = this.damage.uniforms;
      u.dmgDepth.value.y = 1.8 * far; u.dmgDepth.value.z = 3 * far; this.damage.range = [3 * far, 3.6 * far];
      u.dmgJoints.value = +s.depth; u.dmgShine.value = +(s.mirror !== "off");
    }
    if (s.mirror === "full" && rooms.place?.ready && this.pictureOf !== rooms.place.mood) {
      this.pictureOf = rooms.place.mood;
      const centre = INSIDE.getCenter(new Vector3()), half = INSIDE.getSize(new Vector3()).multiplyScalar(.5);
      // With that light nothing is worked out on the page that a picture of the room could follow, so it is told of the room here. Another mood is another picture.
      const job = { room: 0, gates: [], lamps: [], interior: { centre: centre.toArray(), half: half.toArray(), cos: 1, sin: 0 } };
      Object.defineProperty(rooms, "reflectionJob", { configurable: true, get: () => job });
    }
    if (this.wet.mode === s.mirror) return;
    // The room takes its picture of itself once, and again when a lamp or a door has changed. The visitor's own choice comes back after.
    if (s.mirror === "full") { this.had = rooms.reflections; rooms.reflections = true; }
    else if (this.wet.mode === "full") rooms.reflections = this.had ?? false;
    this.wet.mode = s.mirror;
    // Not in the room before somebody asks for it: a room that opens would make its shader too.
    if (!this.wet.mesh.parent) this.group.add(this.wet.mesh);
  }
  private sight?: RoomSight;
  /** Once a frame: only what is near is drawn in full, and nothing that no door or window shows. */
  frame(eye: Vector3) {
    const wet = this.wet.mode !== "off";
    if (!wet && (!this.damage || this.damage.mode === "off")) return;
    const sight = (this.sight ??= new RoomSight(INSIDE, this.b.roomGeometry)), { center, radius } = this.wet.mesh.geometry.boundingSphere!;
    this.wet.mesh.visible = wet && sight.sees(eye, center, radius);
    this.damage?.frame(eye, (middle, r) => sight.sees(eye, middle, r));
  }
  /** Beams and their patches lie on the walls as they were built. */
  under(effects?: RoomAtmosphere) {
    if (effects) for (const { pool } of [effects.tube, effects.spot, effects.window]) for (const m of [pool.mesh.material].flat() as ShaderMaterial[]) overDamage(m);
  }
  private gone = false;
  dispose() {
    this.apply(closeNone);
    // The walls of the next world have all of it, whatever was switched here.
    const fine = this.b.coatings.fine!;
    fine.kept = false; fine.close.open(lean()); fine.closeUp(true);
    this.gone = true; this.wet.dispose(); this.damage?.dispose();
  }
}

const names = Object.keys(closeTurns), order = [...names, ...[...names].reverse()];
const settleS = 1, countS = 5, patienceS = 240;
type Turn = TimedTurn;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
export function closeLines(turns: readonly Turn[]) {
  return names.map((name) => {
    const at = turns.filter((t) => t.name === name);
    if (!at.length) return name + ": not timed";
    const gpu = at.every((t) => t.gpuMs !== null) ? `, graphics ${mean(at.map((t) => t.gpuMs!)).toFixed(1)} ms` : "";
    return `${name}: ${mean(at.map((t) => t.frames / t.seconds)).toFixed(1)} frames a second, longest ${Math.round(Math.max(...at.map((t) => t.longestMs)))} ms${gpu}`;
  });
}

export class CloseStop {
  room?: CloseRoom;
  /** What the switches say. It stays while all of it is off. */
  setup: CloseSetup = { ...closeFull };
  /** How the room opens on this device. */
  comes: Readonly<CloseSetup> = closeFull;
  /** Off, as it opens here, or with something a person has switched. */
  get beside() { return besideOf(this.on, this.setup, this.comes); }
  /** What a trial wants drawn in place of the switches. */
  held?: CloseSetup;
  on = false;
  lines: string[] = [];
  private turns: Turn[] = [];
  private at = -1;
  private now?: Turn;
  private settled = 0;
  private waited = 0;
  private last = 0;
  private closing = false;
  private load?: HeadsetLoad;
  /** Once a picture, for whoever tells how the walls' detail is coming along. */
  heard?: () => void;
  constructor(private readonly make: () => CloseRoom, private readonly say: (text: string) => void, private readonly mood: () => AtmosphereStop | undefined, private readonly eye: () => Vector3,
    /** A headset under strain gives up fine walls by itself. A part is timed as it is drawn in full, so that waits. */
    private readonly budget?: Pick<Forge["frameBudget"], "hold" | "release">, private readonly keeper?: Timekeeper) {}
  get timing() { return this.at >= 0; }
  time() {
    if (this.timing) return this.stop("Stopped.");
    this.turns = []; this.lines = []; this.now = undefined; this.settled = this.waited = 0;
    this.last = performance.now();
    this.at = 0;
    this.budget?.hold();
    this.keeper?.begin();
    this.say("Timing each part in the room as it opens, about two minutes. Stand an arm's length from the broken wall over the desk and look at it.");
  }
  private stop(why: string) {
    void this.load?.end();
    this.load = undefined;
    this.at = -1; this.closing = false;
    this.budget?.release();
    this.keeper?.halt();
    const mood = this.mood();
    if (mood) mood.held = undefined;
    this.say(why);
  }
  private get wanted() { return this.timing ? closeTurns[order[this.at]!]! : this.held ?? (this.on ? this.setup : closeNone); }
  frame(now = performance.now()) {
    this.heard?.();
    if (this.timing) this.count(now);
    if (!this.on && !this.timing && !this.held && !this.room) return;
    const room = (this.room ??= this.make());
    room.apply(this.wanted);
    room.under(this.mood()?.effects);
    room.frame(this.eye());
  }
  private count(now: number) {
    const dt = Math.min(5, Math.max(0, now - this.last) / 1000), mood = this.mood();
    this.last = now;
    if (this.closing) return;
    // A bulb that fails would be timed too, now and then. With the evening off it stays off: the finished light is what is timed then.
    if (mood && !mood.timing) mood.held = mood.on ? { ...mood.setup, flicker: "steady" } : undefined;
    if (!this.now) {
      // Without the damage its turn would show a whole wall, and call that free.
      if (this.wanted.damage !== "off" && this.room?.why && !this.room.damage) return this.stop("The wall damage couldn't be made here, so nothing was timed.");
      if (this.room?.bare && (this.wanted.grain || this.wanted.depth || this.wanted.relief)) return this.stop("The walls' close-up detail couldn't be made here, so nothing was timed.");
      if (!this.room?.ready(this.wanted) || (mood && !mood.inPlace)) {
        this.settled = 0;
        if ((this.waited += dt) > patienceS) this.stop("The room wasn't ready in time, so nothing was timed.");
        return;
      }
      if ((this.settled += dt) < settleS) return;
      this.now = newTurn(order[this.at]!);
      this.keeper?.look();
      if (tellsLoad()) { this.load = new HeadsetLoad(); this.load.start(); }
      return;
    }
    this.now.frames++; this.now.seconds += dt; this.now.longestMs = Math.max(this.now.longestMs, dt * 1000);
    if (this.now.seconds < countS) return;
    this.closing = true;
    this.keeper?.look();
    void this.close(this.now);
  }
  private async close(turn: Turn) {
    const said = await this.load?.end().catch(() => null), vr = this.load?.vr;
    if (!this.timing) return;
    this.load = undefined;
    loadOfTurn(turn, said, vr);
    this.turns.push(turn);
    this.now = undefined; this.settled = this.waited = 0; this.closing = false;
    if (++this.at < order.length) return;
    this.lines = closeLines(this.turns);
    this.stop("Done. The lines are in the Travel menu, under Close-up detail.");
    this.keeper?.end(this.turns, this.lines);
  }
}

const next = <V>(list: readonly V[], now: V) => list[(list.indexOf(now) + 1) % list.length]!;
const damageNames: Record<DamageMode, string> = { shapes: "Real shapes", flat: "Painted flat", off: "Off" };
const mirrorNames: Record<WetMode, string> = { full: "Room and lamps", light: "Lamps only", off: "Off" };

export function closeRows(kit: WorldKit, forge: Forge, mood: () => AtmosphereStop | undefined, opens?: Readonly<CloseSetup>, shapes?: typeof shapesBeside, comes = opens ?? closeFull) {
  const kept = new RoomTiming(kit, forge, "room-parts", { name: "Evening atmosphere", now: () => mood()?.beside ?? "off",
    cheaper: () => besideOf(true, mood()?.setup ?? evening, eveningCheaper) === "whole",
    choices: () => { const m = mood(); return m?.on ? JSON.stringify(m.setup) : ""; } }, () => drawnLight(forge.blockout.coatings.shade.rooms), guardOpening(kit, forge, mood, () => stop));
  const stop: CloseStop = new CloseStop(() => new CloseRoom(forge.group, forge.blockout, shapes), (text) => kit.controls.say(text), mood, () => forge.localEye, forge.frameBudget, kept);
  stop.comes = comes;
  if (opens) { stop.on = true; Object.assign(stop.setup, opens); }
  const section = "travel", s = stop.setup, busy = () => stop.timing || !!mood()?.timing || !!mood()?.lent, shown = () => !stop.on || busy();
  const choice = (id: string, label: () => string, act: () => void): UiAction => ({ id: "fg-close-" + id, section, label, hidden: shown, act });
  // All three come with the same pictures. "On" is said only of what is drawn.
  const { fine, shade } = forge.blockout.coatings;
  // Turned down by this device's graphics chip (cant-draw.ts): the rows say what is drawn.
  shade.programs.declined.add((parts) => {
    if (parts.includes("noMirrors") && s.mirror === "full") s.mirror = "off";
    if (parts.includes("cheapClose")) { s.cheaper = true; stop.comes = { ...stop.comes, cheaper: true }; }
    kit.controls.add();
  });
  const words: Record<FineState, string> = { drawn: "On", coming: "Coming", off: "Coming", failed: "Couldn't be made here" };
  const onOff = (id: "grain" | "depth" | "relief", name: string) => choice(id, () => `${name} · ${s[id] ? words[fine?.state ?? "drawn"] : "Off"}`, () => { s[id] = !s[id]; });
  // Of this device and for every room, so it stands also where the walls' detail is off.
  const things = () => (!fine?.things ? "Off" : shade.programs.shown.paint ? "On" : fine.state === "failed" && !fine.uniforms.fineSheet.value ? words.failed : "Coming");
  let told = "", toldThings = things();
  stop.heard = () => {
    if (!fine) return;
    if (toldThings !== (toldThings = things())) kit.controls.add();
    const { state, why, tries } = fine.told, now = state + why + tries;
    if (now === told) return;
    told = now;
    kit.note("forge-fine", { state, why, tries });
    kit.controls.add();
  };
  if(!x10Menu)kit.controls.add(
    { id: "fg-close", section, label: "Close-up detail", on: () => stop.on, hidden: busy, act: () => {
      stop.on = !stop.on;
    } },
    onOff("grain", "Fine grain"),
    onOff("depth", "Holes and brick joints"),
    onOff("relief", "Relief shading"),
    { id: "fg-close-again", section, label: "Try the fine grain again", hidden: () => shown() || fine?.state !== "failed" || !(s.grain || s.depth || s.relief), act: () => { fine?.again(); } },
    choice("damage", () => "Wall damage · " + damageNames[s.damage], () => { s.damage = next(damageModes, s.damage); }),
    choice("mirror", () => "Wet floor and glaze · " + mirrorNames[s.mirror], () => { s.mirror = next(wetModes, s.mirror); }),
    choice("quality", () => "Wall shading · " + (s.cheaper ? "Cheaper" : "Full"), () => { s.cheaper = !s.cheaper; }),
    choice("distance", () => "Seen from · " + s.distance + "%", () => { s.distance = next(distances, s.distance as (typeof distances)[number]); }),
    ...(fine ? [{ id: "fg-things", section, label: () => "Fine detail on things · " + things(), hidden: busy, act: () => chooseThings(fine, !fine.things) } satisfies UiAction] : []),
    // With both on, where results go stands once, above.
    ...kept.before("fg-close", section, () => shown() || !!mood()?.on),
    { id: "fg-close-time", section, label: () => (stop.timing ? "Stop timing the parts" : "Time each part · about 2 minutes"), hidden: () => shown() && !stop.timing, act: () => stop.time() },
    ...kept.after("fg-close", section, busy),
  );
  // Where the trial finds it (trials/forge-close-up.mjs).
  forge.group.userData.close = stop;
  return stop;
}
