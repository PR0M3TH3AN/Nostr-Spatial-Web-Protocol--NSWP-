import * as T from "three";
import type { Studio } from "./voxel/studio.js";
import type { Climate } from "./environment.js";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const fronts = {
  Rain: [0x8296ac, .94, .55], Snow: [0xb5c1d4, .88, .32], Fog: [0xb5c3cc, .45, .25],
  Ash: [0x756c68, .84, .72], Dust: [0xcd9e68, .30, .46],
} as const;

export function daylight(minutes: number, azimuth: number) {
  const t = ((minutes - 360) * Math.PI) / 720;
  const y = 0.94 * Math.sin(t), a = (azimuth * Math.PI) / 180;
  // Tilt the solar arc toward the chosen bearing. The sun rises opposite sunset.
  const sun = new T.Vector3(Math.cos(t), y, 0.341 * Math.sin(t)).normalize().applyAxisAngle(new T.Vector3(0, 1, 0), a);
  const lit = clamp((y + 0.18) * 3.7),
    warm = clamp(1 - Math.abs(y) * 2.6) * clamp((y + 0.22) * 7);
  const horizon = new T.Color(0x182345).lerp(new T.Color(0xd7edfa), lit).lerp(new T.Color(0xff9660), warm);
  const zenith = new T.Color(0x060b21).lerp(new T.Color(0x387cca), lit).lerp(new T.Color(0x585695), warm * 0.75);
  return { sun, horizon, zenith, lit, warm };
}

/**
 * Whether the sun casts shadows in this world. In the deep light it does, unless the builder chose it bare: `shadows` says
 * no in every world from before, so there it is no choice. The soft light and airless worlds go by `shadows`.
 */
export const castsShadows = (s: Studio) => !!s.atmosphere && (s.light === "soft" || s.atmosphere.space ? s.atmosphere.shadows : s.light !== "bare");
/** The same world with them switched on or off. */
export function castShadows(s: Studio, on: boolean) {
  if (s.atmosphere && (s.light === "soft" || s.atmosphere.space)) s.atmosphere = { ...s.atmosphere, shadows: on };
  else if (on) delete s.light;
  else s.light = "bare";
}

// Resolve once per edit or Director change. Reuse the existing two gains so
// legacy kits keep their own sun-to-fill ratio with the new exposure control.
export function resolveSky(s: Studio, weather?: Climate) {
  const d = s.atmosphere!;
  const { sun, horizon, zenith, lit, warm } = daylight(d.minutes, s.azimuth);
  const exposure = .5 * (s.sun / 195 + s.fill / 115);
  if (d.space) {
    // Direct light follows the same solar arc. No horizon scattering or cloud extinction.
    return {
      sun, exposure, skyPower: exposure, lit: 0, glow: 0, coverage: 0,
      horizon: horizon.setHex(0x010208).multiplyScalar(exposure),
      zenith: zenith.setHex(0x010208).multiplyScalar(exposure),
      light: new T.Color(.21,.24,.31).multiplyScalar(exposure),
      cloudTint: new T.Color(0), fill: new T.Color(0xcad5ff),
      sunPower: s.sun / 100, fillPower: .05 * s.fill / 100, glare: exposure, deep: 0, shade: .74, shadeSky: 1, wood: 0,
    };
  }
  const [tint, cover, extinction] = fronts[weather?.kind ?? "Fog"];
  const amount = (weather?.amount ?? 0) / 100;
  const mist = (weather?.fog ?? 0) / 100;
  const coverage = 1 - (1 - d.clouds / 100) * (1 - cover * amount);
  const cloud = coverage ** 3;
  const transmission = (1 - extinction * amount) * (1 - .23 * cloud) * (1 - .28 * mist);
  const direct = Math.sqrt(clamp((sun.y - .001) * 2.1)) * (1 - .92 * cloud) * transmission;
  const scatter = 1 - (1 - amount) * (1 - .74 * mist) * (1 - .66 * cloud);
  const air = new T.Color(tint).multiplyScalar(.055 + .945 * lit);
  horizon.lerp(air, scatter * .78);
  zenith.lerp(air, scatter * .93);
  const glow = warm * (1 - scatter * .87);
  // Deep light: the more direct sun there is, the more of the light comes from it and the less from everywhere at once, so
  // that a sunlit side and a shaded one differ. Under cloud, in rain and at night both lights are the same. A low sun lights
  // little ground, so dusk and dawn keep their light from the sky.
  const deep = s.light === "soft" ? 0 : clamp(direct);
  const skyPower = exposure * transmission;
  // A cool, diffuse night floor keeps terrain readable after sunset. It
  // follows the same gain and weather attenuation as daytime skylight.
  const fill = horizon.clone().lerp(zenith, .35)
    .lerp(new T.Color(.13, .20, .37), (1 - lit) * .9);
  const light = new T.Color(.962, .986, 1).lerp(horizon, .28)
    .lerp(new T.Color(.13,.23,.48), 1-lit).multiplyScalar((.12 + .88*lit)*skyPower);
  const cloudTint = new T.Color(.026,.035,.069).lerp(new T.Color(.98,.99,1),lit)
    .lerp(air, scatter * .50).multiplyScalar(skyPower);
  return {
    sun, lit, glow, exposure, skyPower, coverage, fill, light, cloudTint,
    horizon: horizon.multiplyScalar(skyPower), zenith: zenith.multiplyScalar(skyPower),
    deep: s.light === "soft" ? 0 : 1,
    // How dark the sun's shadow is. An overcast sky all but dissolves it, and a low sun leaves more light in the shade.
    shade: s.light === "soft" ? .74 : .97 * (1 - .8 * scatter) * (1 - .12 * glow),
    // And how much of the sky's light is left in it: half under a high sun, as in the shade of a wood. A low sun lights
    // little, most of the light comes from the sky, and one must still see where one walks: there five sixths are left.
    shadeSky: s.light === "soft" ? 1 : 1 - (1 - scatter) * (.17 + .33 * clamp(sun.y * 2 - .5)),
    // How strong the shade of a wood is: full by day, less at dusk and in thick weather, where little light is left to take, none at night.
    wood: s.light === "soft" ? 0 : lit * (.5 + .5 * clamp(sun.y * 2)) * (1 - .35 * scatter),
    sunPower: (1 + .6 * deep) * direct * s.sun / 100, fillPower: (1 - .2 * deep * clamp(sun.y * 2 - .5)) * (.38 + .72 * lit) * transmission * s.fill / 100,
    glare: skyPower * (1 - .88 * scatter),
  };
}
