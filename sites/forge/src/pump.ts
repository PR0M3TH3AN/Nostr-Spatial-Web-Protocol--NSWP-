import { pumpPaint } from "./catalog.js";
import { site, type Site } from "./fx-data.js";
import { gamePiece } from "nswp-sdk/ui";
import { defaults } from "./signs.js";
import { putModel } from "./studio-assets.js";
import type { Model, Part } from "./studio-model.js";
import { normalize } from "./voxel/recipe.js";

// The dusk loading yard uses the same editable Studio parts as a player.
// Low profile keeps the orange box in line with the daylight shooting lane.
function turntable() {
  const parts: Part[] = [];
  function plate(
    name: string,
    finish: Part["finish"],
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    shape: Part["shape"] = "Box",
  ) {
    parts.push({ id: parts.length + 1, name, shape, finish, x, y, z, width, height, depth, yaw: 0 });
  }
  // The ram retracts into the ground as the platform descends.
  plate("Piston", "Brass", 0, 250, 0, 112, 500, 112, "Cylinder");
  plate("Collar", "Iron", 0, 472, 0, 185, 56, 185, "Cylinder");
  plate("Drum", "Iron", 0, 535, 0, 400, 70, 400, "Cylinder");
  plate("Brass rim", "Brass", 0, 570, 0, 430, 14, 430, "Cylinder");
  plate("Loading deck", "Enamel", 0, 587, 0, 480, 20, 480);
  for (const x of [-210, 210]) for (const z of [-210, 210]) plate("Stud", "Brass", x, 598, z, 24, 6, 24, "Cylinder");
  for (const side of [-1, 1])
    for (const slot of [-145, 0, 145]) {
      plate("Edge light", "Amber", slot, 587, side * 241, 78, 7, 3);
      plate("Edge light", "Amber", side * 241, 587, slot, 3, 7, 78);
    }
  const model: Model = { version: 1, parts, next: parts.length + 1 };
  return putModel(undefined, model, {
    x: 3800,
    y: 4000,
    z: 960,
    yaw: 0,
    scale: 250,
    solid: 1,
    liftMm: -1470,
    channel: 5,
    track: { dx: 0, dy: 1250, dz: 0, delay: 0, duration: 2800, turn: 27, ease: "Smooth", reverse: true },
  });
}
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
    width: next ? 1250 : 1950,
    ...(next
      ? {
          switch: "Right",
          ...[
            {},
            { idleLabel: "CLOSED", activeLabel: "OPEN" },
            { idleLabel: "STANDBY", activeLabel: "VENTING" },
            { idleLabel: "STOPPED", activeLabel: "RUNNING" },
            { idleLabel: "COLD", activeLabel: "BURNING" },
            { idleLabel: "LOWERED", activeLabel: "RAISED" },
          ][channel],
        }
      : { style: "Letters", font: "monospace", color: 0x182936 }),
  });
  return normalize({
    seed: 193,
    terrain: { heightMm: 0 },
    studio: {
      inputs: {
        vr: "A",
        ...(dusk ? { aux: { name: "Prime", desktop: "H", vr: "B" } } : {}),
      },
      ...(dusk ? {
        models: turntable(),
        rules: [{ when: "objective", title: "Open gate and start pump", input: 1, require: 3, channel: 6, set: "on", once: true }],
        game: { schema: "game-layout/1", pieces: [{ ...gamePiece("menu"), label: "Objectives", rows: [], style: "honey" }] },
      } : {}),
      surface: "natural",
      sun: 252,
      sky: 0x94c6de,
      azimuth: 32,
      elevation: 38,
      fill: 104,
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
        plinth(-4300, -4020, 3550, 210, 320, 4000),
        plinth(-5810, -4020, 170, 1700, 320, 7790),
        plinth(-2900, -9350),
        plinth(1550, -9350),
        plinth(-3100, -2600, 820, 1350, 850, 4000),
        plinth(-3030, -9480, 180, 1610, 1110, 4920),
        plinth(1420, -9480, 180, 1610, 1110, 4920),
        plinth(-2480, -9100, 2460, 510, 380, 5100),
        plinth(1890, -9100, 2460, 510, 380, 5100),
        plinth(-3040, -2720, 180, 1230, 980, 4820),
        ...(dusk
          ? [
              plinth(6080, -3670, 3980, 320, 340, 4000),
              plinth(5890, -3640, 180, 2400, 280, 7970),
              plinth(5700, -3460, 620, 1040, 190, 5100),
              plinth(5780, -3410, 100, 880, 180, 5000),
            ]
          : []),
        plinth(-2590, -2420, 620, 330, 320, 5000),
      ],
      lights: [],
      effects: [
        place("Probe", 0, 5810, -6750, { w: 8000, h: 3550, d: 7500 }),
        place("Glass", 0, 5675, -10400, pane),
        place("Glass", -3900, 5675, -6750, { ...pane, yaw: 90 }),
        place("Glass", 3900, 5675, -6750, { ...pane, yaw: 90 }),
        place("Valve", -2225, 5560, -8660, { channel: 2, cue: "Valve" }),
        place("Valve", -2425, 5350, -2090, { cue: "Valve" }),
        place("Valve", 2225, 5560, -8660, { channel: 3, cue: "Valve" }),
        place("Lamp", 0, 7240, -7100, { w: 6100, h: 5300 }),
        place("Emitter", 2225, 5180, -8420, { burst: "Steam", channel: 3 }),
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
        place("Sound", 2225, 5180, -8420, { channel: 3, cue: "Flow" }),
        place("Sound", 0, 5200, -3090, { channel: 1, cue: "Snap", mode: "Burst" }),
        place("Emitter", 2610, 5130, -8570, { channel: 4, burst: "Sparks", mode: "Burst", cue: "Snap" }),
        place("Emitter", 2610, 5130, -8570, { channel: 4, burst: "Fire" }),
        place("Lift", -5550, 4090, -3860, { channel: 5 }),
        place("Cable", -4300, 7840, -3860, {
          second: [-1250, 270, 0],
          end: [-1450, -3000, 0],
          pinB: 18,
          slack: 2,
          gauge: 36,
          braid: "Steel",
          pulley: 270,
        }),
        place("Crate", 3800, dusk ? 4390 : 4360, 960),
        place("Crate", 3800, dusk ? 5100 : 5070, 960, { fracture: 5, onHit: 5 }),
        place("Crate", 4550, 4360, 960),
        place("Crate", 8000, 4400, -3500, { yaw: 25, buoyancy: 165 }),
        ...(dusk
          ? [
              place("Cable", 6600, 5000, -3500, {
                pinB: 23,
                hitchB: 36,
                pulley: 2840,
                second: [1400, 2840, 0],
                slack: 11,
                tension: 95,
                gauge: 33,
                winch: 2050,
                speed: 1050,
                channel: 5,
                braid: "Hemp",
                color: 0xe7bd78,
              }),
            ]
          : []),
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
        [-9400, -7800],
        [-8400, -500],
        [-6700, -12300],
        [11700, -8100],
        [5200, -13400],
      ].map(([x, z]) => ({ kind: "oak", x, z })),
      signs: [
        ...(dusk ? [{ ...station("aaaaaaaaaaab", 6220, 5410, -3260, "HOIST", "LOWER", 5), width: 1010 }] : []),
        ...(dusk ? [{ ...defaults, id: "aaaaaaaaaaad", x: 2225, y: 6320, z: -8490, width: 1260,
          text: "GATE + PUMP", next: "WATER RESTORED", channel: 6 }] : []),
        station("aaaaaaaaaaa0", 0, 7120, -2940, "PUMP HOUSE", "", 1),
        station("aaaaaaaaaaa1", 1770, 5450, -2940, "OPEN GATE", "CLOSE GATE", 1),
        { ...station("aaaaaaaaaaa2", 1610, 5500, -3230, "VENT", "RESET FAN", 2), yaw: 180 },
        { ...station("aaaaaaaaaaa3", 2225, 4590, -8490, "START PUMP", "STOP PUMP", 3), width: 1020 },
        { ...station("aaaaaaaaaaa4", -2225, 4590, -8490, "VENT", "RESET FAN", 2), width: 1020 },
        { ...station("aaaaaaaaaaa5", -2425, 4450, -1740, "OPEN GATE", "CLOSE GATE", 1), width: 1040 },
        { ...station("aaaaaaaaaaa7", 3710, 5500, -7000, "IGNITE", "PUT OUT", 4), yaw: 270 },
        { ...station("aaaaaaaaaaa8", -4310, 5520, -3860, "LIFT UP", "LIFT DOWN", 5), yaw: 270 },
        ...(dusk ? [{
          ...station("aaaaaaaaaaac", 3020, 5450, -2940, "PRIME PUMP", "PRIMING", 3),
          width: 1060, input: "aux", hold: true, idleLabel: "HOLD", activeLabel: "RUNNING",
        }] : []),
        { ...station("aaaaaaaaaaa6", -1610, 5500, -3230, "OPEN GATE", "CLOSE GATE", 1), yaw: 180 },
      ],
    },
  });
}
