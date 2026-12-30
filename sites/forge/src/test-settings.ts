// Every speed test sets its own settings (the owner, 2026-12-29): no row to press, and two people's results compare. What somebody had
// switched is theirs again at the end, at a stop and at a fault. Nothing here is written down, so a page that closes in the middle has
// lost nothing either. The guard room's tests measure the room as it opens and have a list of their own (room-opening.ts).
import type { WorldKit } from "../../shared/world.js";
import type { Forge } from "./forge.js";
import { of, RoomOpening, type Switch, type Taken } from "./room-opening.js";
import { ask72, holdDetail } from "./test-readout.js";

export type { Taken };
/**
 * Whether results carry that word. BitPulse takes it since 29 December 2026. Shut, "Test this map" sends nothing either: with the ground
 * as everybody sees it, its figures would stand among older ones that had it baked, and nothing would tell them apart.
 */
export const settingsTaken = { send: true };

type Kit = Pick<WorldKit, "monitor" | "controls" | "editorXR"> & { comfort?: WorldKit["comfort"] };
type Listed = { name: string; s: Switch };
/** All that a row can change about the picture, with the words for it when it isn't as the tests want it. */
function list(kit: Kit, f: Forge, middle = true): Listed[] {
  const b = f.blockout as Forge["blockout"] | undefined, rooms = b?.coatings?.shade?.rooms, probes = b?.coatings?.shade?.probes, { monitor } = kit, { handButtons } = f;
  return [
    ...(b?.planting ? [{ name: "low-poly trees", s: of(b.planting, "lowPoly", false) }, { name: "mid-range plants " + (middle ? "off" : "on"), s: of(b.planting, "middleLOD", middle) }] : []),
    ...(f.bakedGround === undefined ? [] : [{ name: "baked ground", s: of(f, "bakedGround", false) }]),
    // A place whose lamps stand in a finished picture would be dark without it.
    ...(rooms && !b?.placeLit ? [{ name: "light that fills rooms", s: of(rooms, "enabled", true) }, { name: "live reflections", s: of(rooms, "reflections", false) }] : []),
    ...(probes ? [{ name: "bounced light", s: { now: () => probes.asked, set: (to: unknown) => { probes.here = !!to; }, opens: true } }] : []),
    ...(handButtons ? [{ name: "button names", s: of(handButtons, "setting", "off") }] : []),
    // As this device opens: with trees and shore, and a phone that was too slow for them with the sky alone.
    ...(f.reflections ? [{ name: "reflections in water", s: f.reflections.lent() }] : []),
    // It hangs in front of the eyes, and only in VR.
    ...(monitor ? [{ name: "", s: { now: () => monitor.active, set: (to: unknown) => { if (monitor.active !== to && (!to || f.inXR)) monitor.toggle(); }, opens: false } }] : []),
  ];
}

export type TestSettings = ReturnType<typeof testSettings>;
/**
 * Sets the whole list. `detail`: false where detail that gives way is part of what is measured. `middle`: the mid-range plants of a test
 * that compares them. `sky`: the test holds the sky and its weather itself. `walks`: they walk about while it measures.
 */
export function testSettings(kit: Kit, f: Forge, o: { detail?: boolean; middle?: boolean; sky?: boolean; walks?: boolean } = {}) {
  const b = f.blockout as Forge["blockout"] | undefined, air = b?.atmosphere, recipe = f.recipe?.(), weather = air?.weatherPreview;
  const xr = kit.editorXR?.(), session = xr?.getSession();
  const opening = new RoomOpening(() => [...list(kit, f, o.middle).map(({ s }) => s), ...(o.sky && air ? [of(air, "shadowsHere", undefined)] : [])]);
  opening.lend(true);
  const sun = o.sky ? undefined : air?.holdStart?.();
  const hold = o.detail === false ? undefined : holdDetail(f.frameBudget, f.stream?.pressure, () => f.widenDetail());
  let over = false, last: Taken = "set", asked: ReturnType<typeof ask72> | undefined;
  const same = () => opening.holds() && sun?.same() !== false;
  /**
   * Whoever has the view narrow while they walk does so because they feel sick otherwise. A test doesn't take that away, as it doesn't
   * bring back a flicker somebody switched off, and its result says so.
   */
  const narrows = () => !!o.walks && !!kit.comfort?.narrow;
  const word = (): Taken => (same() && !narrows() ? "set" : "partly");
  return {
    level: hold?.level ?? 0,
    reach: hold?.reach ?? null,
    /** Nothing on the list was switched since. */
    same, narrows,
    /** What a result says of it. After the end: what it was then. */
    get word() { return over ? last : word(); },
    /** What the water shows while the test runs, or nothing where the page has no such setting. */
    water: f.reflections?.shows,
    /** The sun's shadows on or off, for the test that measures them. */
    sun: (on: boolean) => sun?.show(on),
    /** On another map, or back in the headset: all of it once more. What somebody switched meanwhile is their choice for afterwards. */
    again() { if (!over) opening.stands(); },
    /** 72 pictures a second, where the headset lets a page ask. Resolves once it has answered. */
    async rate() { if (session && !over) await (asked ??= ask72(session)); },
    /** Theirs again, at once. Resolves when the headset has its own rate back too. */
    release(): Promise<void> {
      if (over) return Promise.resolve();
      last = word();
      over = true;
      hold?.release();
      sun?.release();
      opening.lend(false);
      // Weather they were trying out. It ends by itself with VR and with a hidden page, and on another map.
      if (weather && !air!.weatherPreview && f.recipe() === recipe && !document.hidden && xr?.getSession() === session) air!.previewWeather(weather);
      return (async () => {
        const back = await asked;
        if (!back || xr?.getSession() !== session) return;
        try { await back(); } catch { kit.controls.say("Check the headset refresh setting."); }
      })();
    },
  };
}

/** For a walk that measures things as they are: what is switched away from what the tests want, in words. */
export const switchedNow = (kit: Kit, f: Forge) => list(kit, f).filter(({ name, s }) => name && s.now() !== s.opens).map(({ name }) => name);
