// Authored weather is independent of the kit's sound palette.
// Heading is where the air travels. North is -Z and east is +X.
export type WindSettings = { heading: number; strength: number; gust: number };
export const calm: Readonly<WindSettings> = { heading: 90, strength: 0, gust: 50 };
export function windSettings(w: WindSettings): WindSettings {
  function read(v: number, max: number) {
    if (!Number.isSafeInteger(v) || Object.is(v, -0) || v < 0 || v > max) throw Error("Invalid wind setting.");
    return v;
  }
  return { heading: read(w.heading, 359), strength: read(w.strength, 100), gust: read(w.gust, 100) };
}
export const voices = {
  air: ["Breeze", "Whistle", "Off"],
  rustle: ["Leaves", "Needles", "Off"],
  creak: ["Timber", "Bamboo", "Off"],
} as const;
export type WindSounds = { [K in keyof typeof voices]: (typeof voices)[K][number] };
export const woodlandSounds: Readonly<WindSounds> = { air: "Breeze", rustle: "Leaves", creak: "Timber" };
export function windSounds(s: WindSounds): WindSounds {
  if (!voices.air.includes(s.air) || !voices.rustle.includes(s.rustle) || !voices.creak.includes(s.creak))
    throw Error("Unknown wind sound.");
  return { air: s.air, rustle: s.rustle, creak: s.creak };
}
