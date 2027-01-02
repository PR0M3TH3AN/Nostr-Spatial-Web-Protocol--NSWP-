// The guard room's speed tests always measure the room as it opens on this device, whatever a visitor has switched: two runs then
// compare. All that a row can change about the picture is set back before the first turn, and is the visitor's own again after the
// last one or a stop. Nothing of it is stored, so a page that goes away in the middle has lost nothing.
import {x10Menu} from "./address.js";
import type { WorldKit } from "../../shared/world.js";
import type { CloseStop } from "./close-room-stop.js";
import type { Forge } from "./forge.js";
import type { AtmosphereStop } from "./room-atmosphere-stop.js";

/** BitPulse's word: every setting of a test's list was as the test wants it, or something on it wasn't. Never which. */
export type Taken = "set" | "partly";

/** One thing that a row can change. `opens`: how a fresh page has it. */
export type Switch = { now(): unknown; set(to: unknown): void; opens: unknown };
export const of = <T extends object, K extends keyof T>(from: T, key: K, opens: T[K]): Switch => ({ now: () => from[key], set: (to) => { from[key] = to as T[K]; }, opens });
const all = <S extends object>(from: S, opens: Readonly<S>) => (Object.keys(opens) as (keyof S)[]).map((key) => of(from, key, opens[key]));

export class RoomOpening {
  private kept?: { s: Switch; own: unknown }[];
  /** `left`: whether something is left as the visitor has it on purpose. */
  constructor(private readonly switches: () => readonly Switch[], private readonly left?: () => boolean) {}
  /** What a result says of it, where only what stood as it should was counted. */
  get word(): Taken { return this.left?.() ? "partly" : "set"; }
  /** On: the room as it opens. Off: the visitor's own choices again. */
  lend(on: boolean) {
    if (on === !!this.kept) return;
    if (on) { this.kept = this.switches().map((s) => ({ s, own: s.now() })); for (const { s } of this.kept) if (s.now() !== s.opens) s.set(s.opens); return; }
    const kept = this.kept!;
    this.kept = undefined;
    // What was switched a moment ago is newer than what was kept.
    for (const { s, own } of kept) if (s.now() === s.opens && own !== s.opens) s.set(own);
  }
  /** Whether nothing was switched since. Only looks. */
  holds() { return !(this.kept ?? []).some(({ s }) => s.now() !== s.opens); }
  /** Whether nothing was switched since. What was is set back, and is the visitor's choice for afterwards. */
  stands() {
    let all = true;
    for (const k of this.kept ?? []) if (k.s.now() !== k.s.opens) { all = false; k.own = k.s.now(); k.s.set(k.s.opens); }
    return all;
  }
}

/** To be made as the room opens: the lamps' shadows then stand as they come. */
export function guardOpening(kit: Pick<WorldKit, "monitor"> & { controls?: Pick<WorldKit["controls"], "theme"> }, forge: Pick<Forge, "blockout" | "handButtons" | "inXR" | "reflections">, mood: () => AtmosphereStop | undefined, close: () => CloseStop | undefined, effects:readonly Switch[]=[]) {
  const { rooms } = forge.blockout.coatings.shade, { enabled, bounce, baked, sharp, flicker } = rooms, lamps = { enabled, bounce, baked, sharp, flicker };
  return new RoomOpening(() => {
    const { fine } = forge.blockout.coatings, m = mood(), c = close(), { planting, atmosphere } = forge.blockout, { monitor } = kit;
    return [
      ...effects,
      // Whoever has switched the bulb's flicker off for their own sake isn't shown it by a test. It is one number, and costs nothing.
      ...(m ? [of(m, "on", true), ...all(m.setup, { ...m.comes, comfort: m.setup.comfort === "off" ? "off" : m.comes.comfort })] : []),
      ...(c ? [of(c, "on", true), ...all(c.setup, c.comes)] : []),
      // Kept on the device by their rows. Set here, they are not.
      ...(x10Menu && forge.reflections ? [forge.reflections.lent()] : []),
      ...(x10Menu && forge.blockout.coatings.shade.probes ? [of(forge.blockout.coatings.shade.probes,"here",undefined)] : []),
      ...(fine ? [of(fine, "things", true)] : []),
      ...(planting ? [of(planting, "lowPoly", false), of(planting, "middleLOD", true)] : []),
      ...(atmosphere ? [of(atmosphere, "shadowsHere", undefined)] : []),
      ...(forge.handButtons ? [of(forge.handButtons, "setting", "look")] : []),
      ...all(rooms as typeof lamps, lamps),
      // The readout hangs in front of the eyes, and only in VR.
      ...(monitor ? [{ now: () => monitor.active, set: (to: unknown) => { if (monitor.active !== to && (!to || forge.inXR)) monitor.toggle(); }, opens: false }] : []),
    ];
    // Who sees the bulb burn steadily, by its own row or with movement turned down, keeps that. Their result says "partly".
  }, () => { const m = mood(); return !!m && (m.setup.comfort === "off" && m.comes.comfort !== "off" || kit.controls?.theme.motion === false); });
}
