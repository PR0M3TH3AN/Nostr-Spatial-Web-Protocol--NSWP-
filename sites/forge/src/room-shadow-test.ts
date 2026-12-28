// "Lamp shadows" in the guard room's tour stop: live, baked, new or none, by hand or timed. Stand still while it runs: it
// switches there and back, so that a headset that warms up touches all three alike. Nothing is sent anywhere.
import type { UiAction } from "nswp-sdk/ui";
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { HeadsetLoad, tellsLoad } from "./headset-load.js";

/** `new`: baked from the furniture's real shapes together with the light, and one sharp shadow near by. */
export const lampShadows = ["live", "baked", "new", "none"] as const;
export type LampShadows = (typeof lampShadows)[number];
export const shadowTurns: readonly LampShadows[] = ["live", "new", "none", "none", "new", "live"];
const settleS = 1.5, countS = 10, patienceS = 180;
/** A worn tube: ten letters a second, a dark, m as built. */
export const flickering = "mmmmkmmmmmmmjmmmmmmaammmmammmmmmmmmlmmmmmmgmcmmmmmmm";

type Rooms = Forge["blockout"]["coatings"]["shade"]["rooms"];
export function setLampShadows(rooms: Rooms, how: LampShadows) {
  rooms.enabled = how !== "none";
  rooms.baked = how === "baked" || how === "new";
  rooms.sharp = how === "new";
}
/** What is drawn now, which is live until a bake is finished. */
export const drawnShadows = (rooms: Rooms): LampShadows => (!rooms.enabled ? "none" : !rooms.baked || !rooms.mask.ready ? "live" : !rooms.sharp ? "baked" : rooms.mask.lighted ? "new" : "live");
/** The same for a room that may come with its light finished ahead of time: then no lamp's shadow is worked out on the page. */
export type LampLight = LampShadows | "finished";
export const drawnLight = (rooms: Rooms): LampLight => (rooms.place?.ready ? "finished" : drawnShadows(rooms));

export type ShadowTurn = { how: LampShadows; frames: number; seconds: number; longestMs: number; gpuMs: number | null; MHz: number | null };
const mean = (n: readonly number[]) => n.reduce((a, b) => a + b, 0) / n.length;
/** One line for each way, both of its turns together. Graphics time counts for more than frames: a headset holds those at its own rate. */
export function shadowTurnLines(turns: readonly ShadowTurn[]) {
  return [...new Set(shadowTurns)].map((how) => {
    const at = turns.filter((t) => t.how === how);
    if (!at.length) return how + ": not timed";
    const known = at.filter((t) => t.gpuMs !== null), clocks = at.filter((t) => t.MHz !== null);
    return `${how}: ${mean(at.map((t) => t.frames / t.seconds)).toFixed(1)} frames a second, longest ${Math.round(Math.max(...at.map((t) => t.longestMs)))} ms` +
      (known.length === at.length ? `, graphics ${known.map((t) => t.gpuMs!.toFixed(1)).join(" and ")} ms` : "") +
      (clocks.length === at.length ? ` at ${clocks.map((t) => Math.round(t.MHz!)).join(" and ")} MHz` : "");
  });
}

export class RoomShadowTest {
  turns: ShadowTurn[] = [];
  lines: string[] = [];
  private at = -1;
  private waited = 0;
  private counting = false;
  private closing = false;
  private now: ShadowTurn = this.blank();
  private load?: HeadsetLoad;
  constructor(private rooms: Rooms, private say: (text: string) => void) {}
  get running() { return this.at >= 0; }
  private blank(): ShadowTurn { return { how: shadowTurns[Math.max(0, this.at)]!, frames: 0, seconds: 0, longestMs: 0, gpuMs: null, MHz: null }; }
  start() {
    if (this.running) return this.stop("Stopped.");
    this.turns = []; this.lines = [];
    // The bake comes first, so that no turn has a worker busy beside it.
    setLampShadows(this.rooms, "new");
    this.last = performance.now();
    this.at = 0; this.waited = 0; this.counting = false;
    this.say("Baking first, about a minute, then a minute of timing. Stand still and look at the bunk.");
  }
  private stop(why: string) {
    void this.load?.end();
    this.load = undefined;
    this.at = -1; this.counting = this.closing = false;
    setLampShadows(this.rooms, "live");
    this.say(why);
  }
  private last = 0;
  /** Once a drawn frame. By its own clock: the kit's step stops at a tenth of a second, and a long wait must show. */
  frame(now = performance.now()) {
    const dt = Math.min(5, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (!this.running || this.closing) return;
    const how = shadowTurns[this.at]!;
    this.waited += dt;
    if (!this.counting) {
      if (!this.turns.length && this.rooms.sharp && drawnShadows(this.rooms) !== "new") {
        if (this.rooms.mask.failed || this.waited > patienceS) this.stop("The shadows could not be baked: " + (this.rooms.mask.why || "it took too long") + ".");
        else this.settled = 0;
        return;
      }
      setLampShadows(this.rooms, how);
      this.settled = drawnShadows(this.rooms) === how ? this.settled + dt : 0;
      if (this.settled < settleS) return;
      this.counting = true;
      this.now = this.blank();
      if (tellsLoad()) { this.load = new HeadsetLoad(); this.load.start(); }
      return;
    }
    if (drawnShadows(this.rooms) !== how) return this.stop("Something in the room moved or changed, so this run doesn't count.");
    this.now.frames++; this.now.seconds += dt; this.now.longestMs = Math.max(this.now.longestMs, dt * 1000);
    if (this.now.seconds < countS) return;
    this.closing = true;
    void this.close(this.now);
  }
  private settled = 0;
  private async close(turn: ShadowTurn) {
    const said = await this.load?.end().catch(() => null);
    if (!this.running) return;
    this.load = undefined;
    if (said?.gpuMs) turn.gpuMs = said.gpuMs[0] / 100;
    if (said?.gpuMHz) turn.MHz = said.gpuMHz[1];
    this.turns.push(turn);
    this.at++;
    this.settled = 0; this.counting = this.closing = false;
    if (this.at < shadowTurns.length) return;
    this.lines = shadowTurnLines(this.turns);
    this.stop("Done. The three lines are in the Travel menu, under Lamp shadows.");
  }
}

export function roomShadowRows(kit: WorldKit, forge: Forge) {
  const rooms = forge.blockout.coatings.shade.rooms, test = new RoomShadowTest(rooms, (text) => kit.controls.say(text)), section = "travel";
  const names = { live: "Live", baked: "Baked", new: "New", none: "None" } as const;
  const rows: UiAction[] = [
    { id: "fg-lamp-shadows", section, kind: "line", label: () => "Lamp shadows · " + (rooms.baked && drawnShadows(rooms) === "live" && rooms.enabled ? (rooms.sharp ? "New: " : "Baked: ") + (rooms.mask.why || "starting") : names[drawnShadows(rooms)]), act() {} },
    ...lampShadows.map((how): UiAction => ({
      id: "fg-lamp-shadows-" + how, section, label: "Lamp shadows: " + names[how].toLowerCase(), hidden: () => test.running,
      on: () => (how === "baked" || how === "new" ? rooms.enabled && rooms.baked && rooms.sharp === (how === "new") : how === drawnShadows(rooms) && !(rooms.enabled && rooms.baked)),
      act: () => setLampShadows(rooms, how),
    })),
    { id: "fg-lamp-flicker", section, label: "Flicker the ceiling lamp", hidden: () => drawnShadows(rooms) !== "new", on: () => !!rooms.flicker, act: () => { rooms.flicker = rooms.flicker ? "" : flickering; } },
    { id: "fg-lamp-shadows-time", section, label: () => (test.running ? "Stop timing" : "Time lamp shadows · about 2 minutes"), act: () => test.start() },
    ...[...new Set(shadowTurns)].map((_, i): UiAction => ({ id: "fg-lamp-shadows-line-" + i, section, kind: "line", label: () => test.lines[i] ?? "", hidden: () => !test.lines.length, act() {} })),
  ];
  kit.controls.add(...rows);
  return test;
}
