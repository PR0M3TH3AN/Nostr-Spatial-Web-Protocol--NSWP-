import { pumpPaint } from "./catalog.js";
import { site, type Site } from "./fx-data.js";
import { defaults } from "./signs.js";
import { normalize } from "./voxel/recipe.js";

export function pumpHouse(dusk = false) {
  const place = (kind: Site["kind"], x: number, y: number, z: number, props: Partial<Site> = {}): Site => ({
    ...site(kind),
    x,
    y,
    z,
    ...props,
  });
  const plinth = (x: number, z: number, h = 820, w = 1350, d = 850, y = 4100) => ({
    type: "floor",
    x,
    y,
    z,
    w,
    d,
    h,
    finish: "orange",
    thickness: 150,
  });
  const pane = { w: 2200, h: 1050 };
  const station = (id: string, x: number, y: number, z: number, text: string, next: string, channel: number) => ({
    ...defaults,
    id,
    x,
    y,
    z,
    text,
    next,
    channel,
    action: next ? "toggle" : "none",
    width: next ? 1250 : 2600,
  });
  return normalize({
    seed: 193,
    terrain: { heightMm: 0 },
    studio: {
      surface: "natural",
      sun: 290,
      sky: 0x94c6de,
      azimuth: 32,
      elevation: 38,
      fill: 152,
      atmosphere: { minutes: dusk ? 1090 : 880, clouds: 35, scale: 50, speed: 20, haze: 28, shadows: true },
      wind: { heading: 75, strength: 12, gust: 16 },
      paint: pumpPaint,
      blocks: [
        {
          type: "room",
          x: -4000,
          y: 4100,
          z: -10500,
          w: 8000,
          d: 7500,
          h: 3500,
          thickness: 200,
          profile: "civic",
          roof: true,
          windows: true,
          trim: true,
          finish: "gray",
        },
        plinth(-1900, -3000, 100, 3800, 1200, 4000),
        plinth(-2900, -9350),
        plinth(1550, -9350),
        plinth(-3100, -2600, 820, 1350, 850, 4000),
        plinth(-3030, -9480, 180, 1610, 1110, 4920),
        plinth(1420, -9480, 180, 1610, 1110, 4920),
        plinth(-2480, -9100, 2460, 510, 380, 5100),
        plinth(1890, -9100, 2460, 510, 380, 5100),
        plinth(-3040, -2720, 180, 1230, 980, 4820),
        plinth(-2590, -2420, 620, 330, 320, 5000),
      ],
      lights: [],
      effects: [
        place("Probe", 0, 5810, -6750, { w: 8000, h: 3550, d: 7500 }),
        place("Glass", 0, 5675, -10400, pane),
        place("Glass", -3900, 5675, -6750, { ...pane, yaw: 90 }),
        place("Glass", 3900, 5675, -6750, { ...pane, yaw: 90 }),
        place("Valve", -2225, 5560, -8660),
        place("Valve", -2425, 5350, -2090),
        place("Valve", 2225, 5560, -8660),
        place("Lamp", 0, 7240, -7100, { w: 6100, h: 5300 }),
        place("Emitter", 2225, 5180, -8420, { burst: "Steam" }),
        { ...pumpPaint.effects!.stamp!, x: -2700, y: 4140, z: -6900 },
        place("Mask", -1280, 4660, -6900, { w: 420, d: 560, h: 2200, shape: "Cylinder" }),
        place("Gust", -4700, 4530, -6900, {
          channel: 2,
          w: 2600,
          h: 2500,
          d: 2300,
          track: { dx: 8600, dy: 0, dz: 0, delay: 0, duration: 4800, ease: "Linear", reverse: true },
        }),
        place("Gate", 0, 5200, -3090),
      ],
      decals: [
        { kind: "Hazard", x: 0, y: 4100, z: -3680, normal: [0, 1000, 0], size: 1500, angle: 0 },
        { kind: "Lath", x: -2480, y: 5560, z: -3000, normal: [0, 0, 1000], size: 1150, angle: 0 },
        { kind: "Crack", x: 2960, y: 4870, z: -10300, normal: [0, 0, 1000], size: 1120, angle: 12 },
        { kind: "Damp", x: 1020, y: 4100, z: -7650, normal: [0, 1000, 0], size: 2600, angle: 0 },
      ],
      marks: [
        {
          kind: "pond",
          points: [
            [7900, -4900, 3910],
            [8100, -2100, 3910],
          ],
          radius: 2850,
          depth: 1000,
          natural: true,
        },
      ],
      plants: [
        [-6300, -7800],
        [-8400, -500],
        [-6700, -12300],
        [11700, -8100],
        [5200, -13400],
      ].map(([x, z]) => ({ kind: "oak", x, z })),
      signs: [
        station("aaaaaaaaaaa0", 0, 6880, -2950, "PUMP HOUSE   /   07", "", 1),
        station("aaaaaaaaaaa1", 1770, 5450, -2940, "OPEN GATE", "CLOSE GATE", 1),
        { ...station("aaaaaaaaaaa2", 1610, 5500, -3230, "VENT", "RESET FAN", 2), yaw: 180 },
      ],
    },
  });
}
