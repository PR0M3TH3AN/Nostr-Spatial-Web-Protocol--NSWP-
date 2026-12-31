import {x10Menu} from "./address.js";
// "Evening atmosphere" in the guard room's tour stop: the switches in Travel, and a timed run through the effects for a
// headset. On when one arrives with the room's finished light (quest-stops.ts).
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { qualities, type Quality } from "./beam.js";
import { cleanPattern, comforts, flickers, MAX_LETTERS, tooFast, type Comfort, type Flicker } from "./flicker.js";
import { HeadsetLoad, tellsLoad } from "./headset-load.js";
import { masks, type Mask } from "./light-masks.js";
import { evening, eveningCheaper, plain, RoomAtmosphere, type Setup } from "./room-atmosphere.js";
import { drawnLight, drawnShadows, setLampShadows } from "./room-shadow-test.js";
import { guardOpening } from "./room-opening.js";
import { besideOf, loadOfTurn, newTurn, RoomTiming, type TimedTurn, type Timekeeper } from "./room-timings.js";
import { closeCheaper, closeFull, type CloseStop } from "./close-room-stop.js";

const next = <V>(list: readonly V[], now: V) => list[(list.indexOf(now) + 1) % list.length]!;
const flickerNames: Record<Flicker, string> = { steady: "Steady", tube: "Failing", candle: "Candle", pulse: "Slow pulse", own: "Your pattern" };
const comfortNames: Record<Comfort, string> = { gentle: "Gentle", full: "Full", off: "Off" };
const qualityNames: Record<Quality, string> = { full: "Full", light: "Cheaper", off: "Off" };
const shaftSteps = [0, 10, 25, 50, 100];
const maskNames: Record<Mask, string> = { none: "None", leaves: "Leaves", bars: "Window bars", blinds: "Blinds", grille: "Lamp grille" };

/** Each effect by itself, on the same dim room, there and back. The dim room comes first, in the middle and last. */
const dim: Setup = { ...plain, lamps: "evening", flicker: "steady", deskLamp: true };
export const effectTurns: Readonly<Record<string, Setup>> = {
  "None of them": dim,
  "Flicker": { ...dim, flicker: "tube" },
  "Tube light": { ...dim, tube: "full" },
  "Tube light, cheaper": { ...dim, tube: "light" },
  "Spotlight and leaves": { ...dim, spot: "full" },
  "Spotlight, cheaper": { ...dim, spot: "light" },
  "Window light": { ...dim, window: "full" },
  "Window light, cheaper": { ...dim, window: "light" },
  "All, with dust": { ...evening, deskLamp: true },
  "All, cheaper": { ...eveningCheaper, deskLamp: true },
};
const names = Object.keys(effectTurns), order = [...names, ...[...names].reverse()];
export const settleS = 1, countS = 5;
/** How long a turn waits for the lamps' new shadows: the first bake takes up to a minute on a computer, and longer on a headset. */
const patienceS = 240;
type Turn = TimedTurn;
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
/** A line for each. Graphics time counts for more than frames, because a headset holds those at its own rate. */
export function turnLines(turns: readonly Turn[]) {
  return names.map((name) => {
    const at = turns.filter((t) => t.name === name);
    if (!at.length) return name + ": not timed";
    const gpu = at.every((t) => t.gpuMs !== null) ? `, graphics ${mean(at.map((t) => t.gpuMs!)).toFixed(1)} ms` : "";
    return `${name}: ${mean(at.map((t) => t.frames / t.seconds)).toFixed(1)} frames a second, longest ${Math.round(Math.max(...at.map((t) => t.longestMs)))} ms${gpu}`;
  });
}

export class AtmosphereStop {
  effects?: RoomAtmosphere;
  /** What the switches say. It stays while the evening is off. */
  setup: Setup = { ...evening };
  /** How the room opens on this device. */
  comes: Readonly<Setup> = evening;
  /** Off, as it opens here, or with something a person has switched. */
  get beside() { return besideOf(this.on, this.setup, this.comes); }
  /** What a trial wants drawn in place of the switches. */
  held?: Setup;
  on = false;
  /** While "What this room costs" measures the room, nobody else changes it. */
  lent = false;
  lines: string[] = [];
  private turns: Turn[] = [];
  private at = -1;
  private now?: Turn;
  private settled = 0;
  private waited = 0;
  private last = 0;
  private closing = false;
  private load?: HeadsetLoad;
  constructor(private readonly make: () => RoomAtmosphere, private readonly say: (text: string) => void, private readonly eye: () => Parameters<RoomAtmosphere["frame"]>[0], private readonly still: () => boolean,
    /** What is timed is drawn in full, whatever a headset under strain would give up by itself. */
    private readonly budget?: Pick<Forge["frameBudget"], "hold" | "release">, private readonly keeper?: Timekeeper,
    /** Whether the close-up walls beside it are all there, if they are on. Coming in halfway, they would be counted as an effect. */
    private readonly besideReady: () => boolean = () => true) {}
  get timing() { return this.at >= 0; }
  /** Whether the room's light is the one that the switches ask for. Just switched off, the light of the day is still on its way. */
  get inPlace() { return this.effects ? this.effects.settled : !this.on; }
  time() {
    if (this.timing) return this.stop("Stopped.");
    this.turns = []; this.lines = []; this.now = undefined; this.settled = this.waited = 0;
    this.last = performance.now();
    this.at = 0;
    this.budget?.hold();
    this.keeper?.begin();
    this.say("Timing each effect in the room as it opens, about two minutes once the new shadows are in. Stand still and look at the desk with the window in view.");
  }
  private stop(why: string) {
    void this.load?.end();
    this.load = undefined;
    this.at = -1; this.closing = false;
    this.budget?.release();
    this.keeper?.halt();
    this.say(why);
  }
  /** Once a frame, after the Forge has set its lamps. */
  frame(now = performance.now()) {
    if (this.timing) this.count(now);
    if (!this.on && !this.timing && !this.held && !this.effects) return;
    const effects = (this.effects ??= this.make());
    Object.assign(effects.setup, this.timing ? effectTurns[order[this.at]!]! : this.held ?? (this.on ? this.setup : plain));
    effects.frame(this.eye(), this.still());
  }
  private count(now: number) {
    const dt = Math.min(5, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (this.closing) return;
    if (!this.now) {
      // A lamp turned up or down has its light on the walls put together again. That is no part of what an effect costs.
      if (!this.effects?.settled || !this.besideReady()) {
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
    this.lines = turnLines(this.turns);
    this.stop("Done. The lines are in the Travel menu, under Evening atmosphere.");
    this.keeper?.end(this.turns, this.lines);
  }
}

export function atmosphereRows(kit: WorldKit, forge: Forge, close: () => CloseStop | undefined = () => undefined, opens?: Readonly<Setup>, comes = opens ?? evening) {
  const kept = new RoomTiming(kit, forge, "room-effects", { name: "Close-up detail", now: () => close()?.beside ?? "off",
    cheaper: () => besideOf(true, close()?.setup ?? closeFull, closeCheaper) === "whole",
    choices: () => { const c = close(); return c?.on ? JSON.stringify(c.setup) : ""; } }, () => drawnLight(forge.blockout.coatings.shade.rooms), guardOpening(kit, forge, () => stop, close));
  const stop: AtmosphereStop = new AtmosphereStop(() => {
    const camera = kit.drawnWith?.camera;
    if (camera) RoomAtmosphere.show(camera);
    return new RoomAtmosphere(forge.group, forge.blockout, forge.fx);
  }, (text) => kit.controls.say(text), () => forge.localEye, () => !kit.controls.theme.motion, forge.frameBudget, kept, () => { const c = close(); return !c?.on || !!c.room?.ready(c.setup); });
  stop.comes = comes;
  if (opens) { stop.on = true; Object.assign(stop.setup, opens); }
  const rooms = forge.blockout.coatings.shade.rooms;
  let asked = false;
  const section = "travel", s = stop.setup, busy = () => stop.timing || stop.lent || !!close()?.timing, shown = () => !stop.on || busy();
  const choice = (id: string, label: () => string, act: () => void, more: Partial<UiAction> = {}): UiAction => ({ id: "fg-evening-" + id, section, label, hidden: shown, act, ...more });
  const comfortRow=choice("comfort", () => "Flicker for you · " + (kit.controls.theme.motion ? comfortNames[s.comfort] : "Off with Motion"), () => { s.comfort = next(comforts, s.comfort); });
  if(x10Menu)kit.controls.add({...comfortRow,section:"x10-graphics"});
  else kit.controls.add(
    { id: "fg-evening", section, label: "Evening atmosphere", on: () => stop.on, hidden: busy, act: () => {
      stop.on = !stop.on;
      // It is made for the new lamp shadows. Whoever then chooses others in the rows above keeps them.
      if (stop.on && !asked && !rooms.place.ready) { asked = true; setLampShadows(rooms, "new"); if (drawnShadows(rooms) !== "new") kit.controls.say("The new shadows take up to a minute the first time. Until then the light is simpler."); }
    } },
    choice("flicker", () => "Bulb · " + flickerNames[s.flicker], () => { s.flicker = next(flickers, s.flicker); }),
    choice("typed", () => "Flicker pattern", (typed?: string) => {
      if (typed === undefined) return kit.controls.say("Type a pattern: a is dark, m is normal, z is twice as bright.");
      s.typed = cleanPattern(typed); s.flicker = "own";
      kit.controls.say(tooFast(s.typed) ? "That pattern flashes fast, so it is shown softened." : "Your pattern: " + s.typed);
    }, { kind: "field", holds: () => s.typed, detail: `Letters from a, dark, to z, twice as bright. Ten a second, ${MAX_LETTERS} at most.`, hidden: () => shown() || s.flicker !== "own" }),
    comfortRow,
    choice("tube", () => "Tube light · " + qualityNames[s.tube], () => { s.tube = next(qualities, s.tube); }),
    choice("spot", () => "Spotlight · " + qualityNames[s.spot], () => { s.spot = next(qualities, s.spot); }),
    choice("mask", () => "In front of the spotlight · " + maskNames[s.mask], () => { s.mask = next(masks, s.mask); }, { hidden: () => shown() || s.spot === "off" }),
    choice("window", () => "Window light · " + qualityNames[s.window], () => { s.window = next(qualities, s.window); }),
    // A headset's menu draws no bar to move, so the same thing is a button there.
    choice("shafts", () => "Light shafts · " + s.shafts + "%", () => { s.shafts = shaftSteps.find((n) => n > s.shafts) ?? 0; }),
    choice("shafts-bar", () => "Light shafts", (typed?: string) => { if (typed !== undefined && Number.isFinite(+typed)) s.shafts = Math.round(Math.min(100, Math.max(0, +typed))); },
      { kind: "slider", slider: { value: () => s.shafts, max: () => 100, text: () => s.shafts + "%" } }),
    choice("dust", () => "Dust · " + qualityNames[s.dust], () => { s.dust = next(qualities, s.dust); }),
    choice("dim", () => "Room lamps · " + (s.lamps === "evening" ? "Turned down" : "As built"), () => { s.lamps = s.lamps === "evening" ? "built" : "evening"; }),
    ...kept.before("fg-evening", section, shown),
    { id: "fg-evening-time", section, label: () => (stop.timing ? "Stop timing the effects" : "Time each effect · about 2 minutes"), hidden: () => shown() && !stop.timing, act: () => stop.time() },
    ...kept.after("fg-evening", section, busy),
  );
  // Where the trial finds it (trials/forge-atmosphere.mjs).
  forge.group.userData.evening = stop;
  return stop;
}
