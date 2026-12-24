import { original } from "./catalog.js";
import { defaultEntrance } from "./entities.js";
import { site, type Site } from "./fx-data.js";
import type { Decal } from "./decal-data.js";
import { defaults, type Sign } from "./signs.js";
import { assetId, type Asset, type Pose } from "./studio-assets.js";
import type { Model, Part } from "./studio-model.js";
import { DEFAULTS, normalize, type Recipe, type Stroke } from "./voxel/recipe.js";
import { studio, type Block } from "./voxel/studio.js";
import type { Zone } from "./zones.js";

/**
 * A rough bunker with a small lab and a lower level, made only of what the Forge has today. It is here to find out which
 * limits stop a real level, so several lists are filled right up: placed copies, Studio models, lights, marks, signs, rules
 * and effects. All lengths in mm. The upper floor is at 0, the lower one at -3000, as deep as one flight of a room's steps goes.
 *
 *   yard > entrance (guard room) > long corridor (control, plant room, store, lab) > stairs down > flooded corridor
 *   (pump room, vault) > stairs up > escape lobby > the east side of the hill
 */
const LOW = -3000, FLOOD = -2850, T = 300;
const concrete = { type: "room", thickness: T, finish: "gray", roof: true, roofStyle: "flat" } as const;
const room = (x: number, y: number, z: number, w: number, d: number, h: number, more: Partial<Block> = {}): Block => ({ ...concrete, x, y, z, w, d, h, ...more });
const door = (wall: "+X" | "-X" | "+Z" | "-Z", offset: number, width = 1200) => ({ wall, offset, width, sill: 0, height: 2200 });
const pane = (wall: "+X" | "-X" | "+Z" | "-Z", offset: number, width: number, sill: number, height: number) => ({ wall, offset, width, sill, height });

/** The rooms in the order they stand in the recipe. Their numbers are what the joints, and a list of rooms that see each other, need. */
export const rooms = ["entrance", "guard", "corridor", "control", "plant", "store", "lab", "stairs", "flooded", "pumps", "vault", "escape stairs", "escape lobby"] as const;
export type Room = (typeof rooms)[number];
const at = (name: Room) => rooms.indexOf(name);
const plan: Record<Room, Block> = {
  entrance: room(-2500, 0, 4000, 5000, 4000, 2800),
  guard: room(2500, 0, 4000, 5000, 4000, 2800, { door: "-X", openings: [pane("+Z", 0, 1600, 1200, 500)] }),
  // Its way out at the north end is the head of the stairs. The base closes the face under it.
  corridor: room(-1500, 0, -16000, 3000, 20000, 2800, { door: "-Z", steps: -LOW, base: -LOW, openings: [
    door("-X", 5000), door("-X", -2500), door("+X", 6000), door("+X", -2500), pane("+X", 0, 1800, 900, 1200)] }),
  control: room(1500, 0, -2500, 6000, 5000, 2800, { door: "-X" }),
  plant: room(-9500, 0, -5000, 8000, 8000, 3200, { door: "+X" }),
  store: room(-7500, 0, -11000, 6000, 5000, 2800, { door: "+X" }),
  lab: room(1500, 0, -12500, 12000, 8000, 3200, { door: "-X", tint: 0xd3d9d6, openings: [pane("-X", 2500, 1800, 900, 1200)] }),
  // Both floors high, and open towards the corridor above.
  stairs: room(-1500, LOW, -24000, 3000, 8000, 5800, { gone: ["+Z"] }),
  flooded: room(1500, LOW, -24000, 12000, 3000, 2600, { door: "-X", openings: [door("-Z", -500), door("+Z", 0)] }),
  pumps: room(5000, LOW, -28000, 4000, 4000, 2600),
  vault: room(4500, LOW, -21000, 6000, 4500, 2600, { door: "-Z" }),
  "escape stairs": room(13500, LOW, -24000, 3000, 8000, 5800, { gone: ["+Z"] }),
  "escape lobby": room(13500, 0, -16000, 3000, 5000, 2800, { door: "-Z", steps: -LOW, base: -LOW, openings: [door("+X", 0)] }),
};
const joints: [Room, Room][] = [["entrance", "guard"], ["entrance", "corridor"], ["stairs", "flooded"], ["flooded", "escape stairs"]];
/** Every way from one room into the next, with the door that can close it: for the test, and for leaving out rooms one can't see. */
export const ways: readonly (readonly [Room | "outside", Room | "outside", channel?: number])[] = [
  ["outside", "entrance", 1], ["entrance", "guard"], ["entrance", "corridor"], ["corridor", "control"], ["corridor", "plant"], ["corridor", "store"],
  ["corridor", "lab", 3], ["corridor", "stairs"], ["stairs", "flooded", 2], ["flooded", "pumps"], ["flooded", "vault"], ["flooded", "escape stairs"],
  ["escape stairs", "escape lobby"], ["escape lobby", "outside", 4],
];
/** A place in the clear in each room: x, floor and z. */
export const spots: Record<Room | "outside" | "clean room" | "way out", readonly [x: number, floor: number, z: number]> = {
  outside: [0, -50, 20000], entrance: [0, 0, 6000], guard: [4000, 0, 6700], corridor: [0, 0, -6000], control: [4000, 0, 0], plant: [-3500, 0, -1000],
  store: [-3500, 0, -8500], lab: [6000, 0, -8300], "clean room": [10500, 0, -8300], stairs: [0, LOW, -22500], flooded: [7000, LOW, -22500], pumps: [7000, LOW, -25000],
  vault: [7500, LOW, -19500], "escape stairs": [15000, LOW, -22500], "escape lobby": [15000, 0, -13500], "way out": [23500, -50, -13500],
};

const wall = (x: number, y: number, z: number, w: number, d: number, h: number, tint?: number): Block =>
  ({ type: "wall", thickness: Math.min(500, w, d), finish: "gray", x, y, z, w, d, h, ...(tint === undefined ? {} : { tint }) });
const slab = (x: number, y: number, z: number, w: number, d: number, h: number): Block => ({ type: "floor", thickness: Math.min(500, h), finish: "gray", x, y, z, w, d, h });
function structure(): Block[] {
  const out = [
    // The yard and the path at the way out, over the pits the brush leaves, and the walls that hold back the hill.
    slab(-3800, -300, 8000, 12600, 5400, 300), slab(16500, -300, -15500, 5500, 4000, 300),
    wall(-3800, -300, 8000, 300, 5400, 3300), wall(8500, -300, 8000, 300, 5400, 3300),
    wall(-3800, -300, 7700, 1300, 300, 3300), wall(7500, -300, 7700, 1300, 300, 3300), wall(-3800, 2980, 7700, 12600, 300, 1200),
    wall(16500, -300, -15800, 4500, 300, 3000), wall(16500, -300, -11500, 4500, 300, 3000),
    // The lab's clean room, behind a doorway of 1.2 m.
    wall(9000, 0, -12200, 150, 3300, 3200, 0xc3d2d2), wall(9000, 0, -7700, 150, 2900, 3200, 0xc3d2d2), wall(9000, 2200, -8900, 150, 1200, 1000, 0xc3d2d2),
    // Air ducts: square, and level. A sloped piece can't be made of these.
    wall(-9000, 2500, -4400, 7000, 600, 450, 0x9aa3a4), wall(2200, 2650, -12000, 6600, 550, 450, 0x9aa3a4), wall(9400, 2650, -12000, 3600, 550, 450, 0x9aa3a4),
    slab(-8700, 0, -2200, 3000, 1800, 150), slab(6200, LOW, -27400, 1600, 1100, 300),
    // The guard's counter, and the lab's fume cupboard.
    wall(5200, 0, 4900, 500, 1500, 1050), wall(1900, 0, -12200, 1800, 800, 2300, 0xb6c4c6),
  ];
  // Beams, clear of the pipes along one wall.
  for (let i = 0; i < 7; i++) out.push(wall(-1000, 2600, 1800 - i * 2600, 2200, 240, 200));
  for (let i = 0; i < 4; i++) out.push(wall(2700 + i * 2600, LOW + 2450, -23500, 240, 2200, 150));
  return out;
}

const part = (id: number, name: string, shape: Part["shape"], finish: Part["finish"], x: number, y: number, z: number, width: number, height: number, depth: number): Part =>
  ({ id, name, shape, finish, x, y, z, width, height, depth, yaw: 0 });
type Piece = [name: string, shape: Part["shape"] | "Lying", finish: Part["finish"], x: number, y: number, z: number, width: number, height: number, depth: number];
/** A Studio cylinder always stands. One that lies is a mesh of its own: eight sides and two ends, along X. */
function lying(): NonNullable<Part["edits"]> {
  const n = 8, points: number[] = [], faces: number[] = [];
  for (const x of [-500, 500]) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n;
    points.push(x, Math.round(541 * Math.cos(a)), Math.round(541 * Math.sin(a)));
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(i, j, j + n, i + n); }
  for (let i = 1; i < n - 1; i += 2) {
    faces.push(0, i + 2, i + 1, i);
    faces.push(n, n + i, n + i + 1, n + i + 2);
  }
  return [["Mesh", 2 * n, ...points, ...faces]];
}
function model(pieces: Piece[]): Model {
  const parts = pieces.map(([name, shape, ...rest], i): Part => shape === "Lying"
    ? { ...part(i + 1, name, "Box", ...rest), edits: lying() } : part(i + 1, name, shape, ...rest));
  return { version: 1, parts, next: parts.length + 1 };
}
/** Sizes below are in the model's own mm. A copy's scale, at most 400 percent, makes them real: 600 is 2.4 m. */
const models = {
  /** 2.4 m of two pipes with their brackets, along X. */
  pipes: model([["Main", "Lying", "Iron", 0, 28, 0, 600, 36, 36], ["Branch", "Lying", "Brass", 0, 74, 0, 600, 20, 20],
    ["Bracket", "Box", "Iron", -200, 48, 14, 10, 90, 8], ["Bracket", "Box", "Iron", 200, 48, 14, 10, 90, 8]]),
  vent: model([["Frame", "Box", "Iron", 0, 200, 0, 600, 400, 40],
    ...Array.from({ length: 5 }, (_, i): Piece => ["Slat", "Box", "Porcelain", 0, 70 + i * 65, 22, 520, 30, 20])]),
  lamp: model([["Housing", "Box", "Iron", 0, 36, 0, 600, 18, 90], ["Tube", "Box", "Amber", 0, 18, 0, 560, 18, 50]]),
  bench: model([["Top", "Box", "Porcelain", 0, 292, 0, 600, 16, 250], ["Carcass", "Box", "Iron", 0, 142, -10, 580, 284, 210],
    ["Rack", "Box", "Iron", -180, 322, -70, 160, 44, 40], ["Flask", "Cone", "Amber", 40, 325, 20, 44, 50, 44], ["Flask", "Sphere", "Porcelain", 120, 320, -30, 40, 40, 40],
    ["Beaker", "Cylinder", "Brass", 200, 318, 30, 28, 36, 28], ["Microscope", "Box", "Iron", -60, 330, 40, 30, 60, 50]]),
  tank: model([["Foot", "Cylinder", "Iron", 0, 25, 0, 220, 50, 220], ["Glass", "Cylinder", "Enamel", 0, 260, 0, 180, 420, 180], ["Cap", "Cylinder", "Iron", 0, 485, 0, 220, 30, 220],
    ["Feed", "Cylinder", "Brass", 60, 530, 0, 24, 60, 24], ["Band", "Cylinder", "Brass", 0, 260, 0, 188, 10, 188]]),
  desk: model([["Desk", "Box", "Iron", 0, 185, 0, 600, 370, 220], ["Screen", "Box", "Iron", -150, 450, -60, 240, 150, 16], ["Picture", "Box", "Amber", -150, 450, -51, 220, 130, 4],
    ["Screen", "Box", "Iron", 130, 450, -60, 240, 150, 16], ["Picture", "Box", "Enamel", 130, 450, -51, 220, 130, 4], ["Keys", "Box", "Porcelain", 0, 374, 50, 260, 8, 70]]),
  shelf: model([...[-145, 145].map((x): Piece => ["Side", "Box", "Iron", x, 250, 0, 8, 500, 112]),
    ...[20, 170, 320, 470].map((y): Piece => ["Board", "Box", "Iron", 0, y, 0, 290, 6, 112]),
    ["Box", "Box", "Brass", -70, 58, 0, 90, 70, 80], ["Box", "Box", "Porcelain", 50, 53, 5, 110, 60, 80], ["Box", "Box", "Porcelain", -60, 203, 0, 120, 60, 80], ["Tin", "Cylinder", "Brass", 80, 203, 0, 50, 60, 50], ["Box", "Box", "Brass", 20, 353, 0, 180, 60, 80]]),
  pump: model([["Bed", "Box", "Iron", 0, 15, 0, 600, 30, 260], ["Motor", "Lying", "Enamel", -130, 130, 0, 260, 180, 180], ["Shaft", "Lying", "Brass", 40, 130, 0, 100, 40, 40],
    ["Casing", "Lying", "Iron", 160, 130, 0, 120, 200, 200], ["Outlet", "Cylinder", "Iron", 160, 290, 0, 70, 160, 70], ["Collar", "Cylinder", "Brass", 160, 368, 0, 100, 14, 100], ["Box", "Box", "Porcelain", -130, 240, 0, 80, 50, 60]]),
} satisfies Record<string, Model>;
type Kind = keyof typeof models;

const ceiling = (name: Room) => plan[name].y + plan[name].h;
/** Where the lamps hang. Four shine at once, so the rest of what one sees down a long corridor is lit by none. */
const lamps: [Room, x: number, z: number, yaw: number, power: number, color: number][] = [
  ["entrance", 0, 6000, 0, 22, 0xffe2b0], ["guard", 5000, 6000, 0, 20, 0xffe2b0],
  ...[1000, -4200, -9400, -14600].map((z): [Room, number, number, number, number, number] => ["corridor", 0, z, 90, 20, 0xffe7c0]),
  ["control", 4500, 0, 90, 22, 0xdfeaff], ["plant", -7200, 800, 0, 26, 0xffd9a0], ["plant", -3600, -2800, 0, 26, 0xffd9a0], ["store", -4500, -8500, 0, 20, 0xffe2b0],
  ["lab", 3700, -10000, 0, 28, 0xeaf6ff], ["lab", 6900, -10000, 0, 28, 0xeaf6ff], ["lab", 5300, -6300, 0, 28, 0xeaf6ff], ["lab", 11200, -8300, 0, 30, 0xd8f4ff],
  ["stairs", 0, -17500, 90, 22, 0xffe2b0], ["stairs", 0, -22800, 90, 18, 0xff9a6a],
  ["flooded", 3600, -22500, 0, 10, 0xff8a5a], ["flooded", 7000, -22500, 0, 10, 0xff8a5a], ["flooded", 11400, -22500, 0, 10, 0xff8a5a],
  ["pumps", 7000, -26000, 0, 16, 0xffd9a0], ["vault", 7500, -18700, 0, 14, 0xffd9a0],
  ["escape stairs", 15000, -22500, 90, 14, 0xff9a6a], ["escape stairs", 15000, -17500, 90, 18, 0xffe2b0], ["escape lobby", 15000, -13500, 90, 20, 0xffe2b0],
];
/** Copies that stand on the floor: a visitor walks through a copy, so each gets a boundary of the size given here. */
const standing: [Kind, x: number, floor: number, z: number, yaw: number, scale: number, w: number, d: number, h: number][] = [
  ["bench", 5000, 0, -11600, 0, 300, 1800, 750, 1000], ["bench", 7400, 0, -11600, 0, 300, 1800, 750, 1000], ["bench", 4600, 0, -5250, 180, 300, 1800, 750, 1000],
  ["bench", 7200, 0, -5250, 180, 300, 1800, 750, 1000], ["bench", 11400, 0, -5250, 180, 300, 1800, 750, 1000],
  ["tank", 9900, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 11100, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 12300, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 12700, 0, -9600, 0, 400, 900, 900, 2300],
  ["desk", 6900, 0, 6000, 270, 200, 1200, 450, 1100], ["desk", 5600, 0, -1850, 0, 260, 1560, 580, 1400], ["desk", 12850, 0, -7000, 270, 200, 1200, 450, 1100],
  ["shelf", -4500, 0, -10450, 0, 400, 1200, 450, 2000], ["shelf", -6000, 0, -10450, 0, 400, 1200, 450, 2000], ["shelf", 7500, LOW, -17030, 180, 400, 1200, 450, 2000],
  ["pump", -7200, 150, -1300, 0, 400, 2400, 1040, 1700], ["pump", 7000, LOW + 300, -26850, 0, 220, 1320, 570, 900],
];
function placed(): Asset[] {
  const poses: Record<Kind, Pose[]> = { pipes: [], vent: [], lamp: [], bench: [], tank: [], desk: [], shelf: [], pump: [] };
  const put = (kind: Kind, x: number, y: number, z: number, yaw: number, scale: number, liftMm = 0) => poses[kind].push({ x, y, z, yaw, scale, ...(liftMm ? { liftMm } : {}) });
  for (const [name, x, z, yaw] of lamps) put("lamp", x, plan[name].y, z, yaw, 200, plan[name].h - 92);
  // The lamps over the stairs hang over a step, whose top is found under them. Lift them from the floor of their hall instead.
  for (const p of poses.lamp) {
    const steps = p.y === LOW && p.z > -20800 && p.z < -16000 && (p.x === 0 || p.x === 15000);
    if (steps) { const step = Math.floor((-16000 - p.z) / 320), top = -Math.round(((step + 1) * -LOW) / 16); p.y = top; p.liftMm = 2800 - 92 - top; }
  }
  for (let i = 0; i < 8; i++) put("pipes", -1080, 0, 2400 - i * 2400, 90, 400, 2300);
  for (let i = 0; i < 4; i++) put("pipes", 3000 + i * 2400, LOW, -23580, 0, 400, 2180);
  for (const [x, z, yaw] of [[-8000, 2560, 180], [-5600, 2560, 180], [-3200, 2560, 180], [-9050, -2000, 90], [-9050, 400, 90]]) put("pipes", x, 0, z, yaw, 400, 2300);
  for (const x of [6300, 7700]) put("pipes", x, LOW, -27580, 0, 230, 2200);
  for (const [x, y, z, yaw] of [[4500, 0, -2180, 0], [-4500, 0, -6320, 180], [8200, 0, -4830, 180], [12000, LOW, -21320, 180]]) put("vent", x, y, z, yaw, 100, 2200);
  for (const [kind, x, y, z, yaw, scale] of standing) put(kind, x, y, z, yaw, scale);
  return (Object.keys(models) as Kind[]).map((kind) => ({ hash: assetId(models[kind]), model: models[kind], poses: poses[kind] }));
}

/** What each signal is for. Today a signal is a number only, so this list is the only place that says it. */
export const signals = { outerDoor: 1, lowerDoor: 2, labDoor: 3, escapeDoor: 4, power: 5, alarm: 6, inLowerCorridor: 7, inLab: 8, powerDone: 9, lowerDone: 10, outDone: 11, pastEntrance: 12, pastLowerDoor: 13, out: 14 } as const;
const id = (kind: string, n: number) => kind + String(n).padStart(12 - kind.length, "0");
function zones(): Zone[] {
  const flat = (kind: Zone["kind"], channel: number, x: number, y: number, z: number, w: number, d: number, h: number, cue?: Zone["cue"], yaw = 0): Omit<Zone, "id"> =>
    ({ kind, x, y, z, w, d, h, yaw, channel, ...(cue ? { cue } : {}) });
  return [
    flat("trigger", signals.inLowerCorridor, 8500, LOW, -22500, 6000, 2400, 2400), flat("trigger", signals.inLab, 4300, 0, -8500, 1600, 3000, 2400),
    flat("trigger", signals.pastEntrance, 0, 0, 1500, 2400, 2000, 2400), flat("trigger", signals.pastLowerDoor, 3700, LOW, -22500, 1600, 2400, 2400),
    flat("trigger", signals.out, 20500, -50, -13500, 2000, 3400, 2400),
    flat("sound", signals.alarm, 7500, LOW, -22500, 11000, 2400, 2400, "pulse"), flat("sound", signals.power, -5500, 0, -1000, 7000, 7000, 3000, "land"),
    ...standing.map(([, x, floor, z, yaw, , w, d, h]) => flat("boundary", 1, x, floor, z, w, d, h, undefined, yaw)),
  ].map((z, i) => ({ id: id("b2", i + 1), ...z }));
}

const steel = 0xf0c674;
function signs(): Sign[] {
  const button = (text: string, channel: number, x: number, y: number, z: number, yaw: number, width = 500): Partial<Sign> =>
    ({ text, channel, x, y, z, yaw, width, action: "toggle", switch: "Right", idleLabel: "Open", activeLabel: "Close", color: steel });
  const label = (text: string, x: number, y: number, z: number, yaw: number, width = 900): Partial<Sign> => ({ text, x, y, z, yaw, width });
  const list: Partial<Sign>[] = [
    button("Outer door", signals.outerDoor, 1300, 1300, 8010, 0), button("Outer door", signals.outerDoor, 1300, 1300, 7690, 180),
    button("Lower level", signals.lowerDoor, 1190, LOW + 1300, -21200, 270), button("Stairs", signals.lowerDoor, 1810, LOW + 1300, -21520, 90, 300),
    button("Lab door", signals.labDoor, 1190, 1300, -7400, 270), button("Lab door", signals.labDoor, 1810, 1300, -7330, 90),
    button("Way out", signals.escapeDoor, 16190, 1300, -12400, 270), button("Bunker", signals.escapeDoor, 16510, 1300, -12400, 90),
    { ...button("Generator", signals.power, -9190, 1300, -700, 90), idleLabel: "Start", activeLabel: "Stop" },
    label("Guard room", 2190, 2450, 6000, 270), label("Control", 1190, 2450, 0, 270), label("Plant room", -1190, 2450, -1000, 90),
    label("Store", -1190, 2450, -8500, 90), label("Laboratory", 1190, 2450, -8500, 270), label("Lower level", 0, 2450, -15690, 0), label("Way out", 13190, LOW + 2370, -22500, 270, 600),
  ];
  return list.map((p, i) => ({ ...defaults, color: 0xe8efe6, id: id("b1", i + 1), ...p }));
}

function effects(): Site[] {
  // A door leaf slides into the 30 cm of its wall. It is a plain box in the second colour of the palette.
  const leaf = (channel: number, x: number, y: number, z: number, yaw: number, w: number, d: number, dx: number, dz: number, unlock?: number): Site =>
    ({ ...site("Gate"), channel, x, y: y + 1150, z, yaw, w, h: 2300, d, ...(unlock ? { unlock } : {}), track: { ...site("Gate").track!, dx, dy: 0, dz, duration: d > 150 ? 3200 : 1400 } });
  const crate = (x: number, y: number, z: number, size = 700): Site => ({ ...site("Crate"), x, y: y + size / 2, z, w: size, h: size, d: size });
  return [
    leaf(signals.outerDoor, 0, 0, 7850, 0, 1700, 200, 1700, 0), leaf(signals.lowerDoor, 1350, LOW, -22500, 90, 1700, 200, 0, 1700, signals.power),
    leaf(signals.labDoor, 1350, 0, -8500, 90, 1400, 100, 0, -1400), leaf(signals.escapeDoor, 16350, 0, -13500, 90, 1400, 200, 0, -1400),
    { ...site("Valve"), channel: signals.power, x: -9080, y: 1500, z: 1500, yaw: 90, w: 500, h: 500, d: 120 }, { ...site("Valve"), channel: signals.power, x: 5500, y: LOW + 1400, z: -27620, yaw: 0, w: 450, h: 450, d: 120 },
    { ...site("Sound"), channel: signals.power, cue: "Motor", gain: 45, x: -7200, y: 1000, z: -1300 }, { ...site("Sound"), channel: 0, cue: "Flow", gain: 35, x: 9000, y: LOW + 400, z: -22500 },
    { ...site("Sound"), channel: signals.power, cue: "Valve", gain: 30, x: 7000, y: LOW + 1000, z: -26850 },
    { ...site("Emitter"), burst: "Steam", channel: signals.power, x: -6500, y: 1750, z: -1300 }, { ...site("Emitter"), burst: "Steam", x: -1000, y: 2300, z: -11000 },
    { ...site("Emitter"), burst: "Splash", x: 10200, y: FLOOD + 40, z: -23200 }, { ...site("Emitter"), burst: "Dust", x: 6000, y: LOW + 2300, z: -18000 },
    crate(-6700, 0, -6900), crate(-5900, 0, -6800), crate(-6650, 700, -6850, 600), crate(-6800, 0, -7800, 600), crate(5300, LOW, -17300), crate(6050, LOW, -17200, 600), crate(5300, LOW + 700, -17300, 500), crate(9800, LOW, -17300),
    { ...site("Glass"), x: 1500, y: 1500, z: -6000, yaw: 90, w: 1800, h: 1200, d: 100 }, { ...site("Lamp"), x: 11200, y: 3000, z: -8300, w: 3000, h: 4000, d: 3000 },
    { ...site("Cable"), x: 2100, y: LOW + 2400, z: -21500, end: [5000, 0, 0], braid: "Rubber", color: 0x20262a, slack: 14 },
  ];
}

function marks(): Decal[] {
  const up: Decal["normal"] = [0, 1000, 0], east: Decal["normal"] = [1000, 0, 0], west: Decal["normal"] = [-1000, 0, 0], north: Decal["normal"] = [0, 0, -1000], south: Decal["normal"] = [0, 0, 1000];
  const list: [Decal["kind"], x: number, y: number, z: number, size: number, angle: number, normal: Decal["normal"]][] = [
    // Warning stripes on the floor, on both sides of each door.
    ["Hazard", 0, 0, 8700, 1200, 0, up], ["Hazard", 0, 0, 7000, 1200, 0, up], ["Hazard", 500, LOW, -22500, 1200, 90, up], ["Hazard", 2500, LOW, -22500, 1200, 90, up],
    ["Hazard", 700, 0, -8500, 900, 90, up], ["Hazard", 2400, 0, -8500, 900, 90, up], ["Hazard", 15600, 0, -13500, 900, 90, up], ["Hazard", 17200, 0, -13500, 900, 90, up],
  ];
  // The corridors: something every few metres of wall and floor, and already the count is nearly used up.
  for (let i = 0; i < 7; i++) list.push([(["Damp", "Crack", "Scuff"] as const)[i % 3], -1200, 1100 + (i % 3) * 300, 2800 - i * 2500, 900 + (i % 2) * 300, 37 * i % 360, east]);
  for (let i = 0; i < 5; i++) list.push([(["Scuff", "Damp"] as const)[i % 2], (i % 2) * 700 - 350, 0, 1000 - i * 3600, 1100, 61 * i % 360, up]);
  // Between the doorways of the vault and the pump room.
  for (const [i, x] of [2600, 4300, 6000, 9000, 10700, 12300].entries()) list.push([(["Damp", "Crack"] as const)[i % 2], x, LOW + 1500, -21300, 1300, 43 * i % 360, north]);
  for (const [i, x] of [2300, 3900, 5600, 8400, 10100, 12100].entries()) list.push([(["Crack", "Damp"] as const)[i % 2], x, LOW + 1300, -23700, 1300, 53 * i % 360, south]);
  list.push(
    ["Damp", -7000, 0, 1500, 1800, 20, up], ["Damp", -5200, 0, -1300, 1500, 80, up], ["Damp", -9200, 1400, 1200, 1200, 0, east], ["Scuff", -4300, 0, -9000, 1200, 10, up], ["Ash", 4000, 0, -10900, 700, 0, up],
    ["Scuff", 6000, 0, -8300, 1100, 45, up], ["Crack", 13200, 1700, -8300, 1300, 15, west], ["Scuff", 10200, 0, -8300, 900, 75, up], ["Lath", -7200, 1500, -8300, 900, 0, east], ["Crack", 4400, 1600, -2200, 1000, 60, south],
    ["Damp", -1200, LOW + 1200, -20000, 1500, 30, east], ["Damp", 1200, LOW + 1600, -18500, 1500, 80, west], ["Crack", 16200, LOW + 1500, -21000, 1500, 0, west], ["Damp", 13800, LOW + 1200, -19500, 1500, 45, east],
    ["Impact", -2200, 1500, 5200, 500, 0, east], ["Damp", 8000, LOW + 1500, -27700, 1300, 0, south],
  );
  return list.map(([kind, x, y, z, size, angle, normal]) => ({ kind, x, y, z, size, angle, normal, ...(kind === "Damp" ? { tint: 0x9a8f78, opacity: 80 } : {}) }));
}

/** The strokes that empty a room: passes of a round brush, side by side, and in two layers where it is two floors high. */
export function hollow(b: Block): Pick<Stroke, "radiusMm" | "pointsMm"> {
  const layers = Math.ceil(b.h / 3300), half = b.h / layers / 2, long = b.d >= b.w, across = (long ? b.w : b.d) - 2 * T, along = (long ? b.d : b.w) - 2 * T;
  const radiusMm = half > 1450 ? 2700 : 2500, passes = Math.ceil(across / 3000), side = across / passes / 2;
  const inset = Math.min(along / 2 - 1, Math.max(0, Math.floor(Math.sqrt((radiusMm - 200) ** 2 - half ** 2 - side ** 2))));
  const pointsMm: Stroke["pointsMm"] = [];
  let far = false;
  for (let l = 0; l < layers; l++) for (let i = 0; i < passes; i++) {
    const u = Math.round((long ? b.x : b.z) + T + (2 * i + 1) * side), y = Math.round(b.y + (2 * l + 1) * half), a = (long ? b.z : b.x) + T;
    const ends = [a + inset, a + along - inset];
    if (far) ends.reverse();
    far = !far;
    for (const v of ends) pointsMm.push(long ? [u, y, v] : [v, y, u]);
  }
  return { radiusMm, pointsMm };
}
function ground(): Stroke[] {
  const out: Stroke[] = [];
  const add = (op: "add" | "dig", radiusMm: number, pointsMm: Stroke["pointsMm"]) => out.push({ id: out.length + 1, op, radiusMm, pointsMm });
  // The hill: two broad sweeps over the bunker, no higher than it has to be.
  add("add", 14000, [[-3000, -6000, -1500], [-1000, -6000, -16500]]);
  add("add", 14000, [[4000, -6000, -2500], [9500, -6000, -9000], [9000, -6000, -17500]]);
  for (const name of rooms) { const s = hollow(plan[name]); add("dig", s.radiusMm, s.pointsMm); }
  // The cuttings at both ways in.
  add("dig", 3000, [[-800, 1800, 10400], [5800, 1800, 10400]]);
  add("dig", 3200, [[-800, 4300, 11500], [5800, 4300, 11500]]);
  // The brush is round and its pit is 0.9 m deep. It ends under the path, or a visitor could not climb back in.
  add("dig", 2400, [[18400, 1500, -13500], [19600, 1500, -13500]]);
  add("dig", 2600, [[18600, 3800, -13500], [24000, 3800, -13500]]);
  return out;
}

export function bunker(): Recipe {
  const s = studio();
  s.blocks = [...rooms.map((name) => plan[name]), ...structure()];
  s.joints = joints.map(([a, b]) => [at(a), at(b)]);
  s.lights = lamps.map(([name, x, z, , power, color]) => ({ x, y: ceiling(name) - 260, z, power, range: plan[name].h > 5000 ? 9000 : 7500, color }));
  s.models = placed();
  s.zones = zones();
  s.signs = signs();
  s.effects = effects();
  s.decals = marks();
  s.rules = [
    { when: "objective", input: signals.power, title: "Start the generator", channel: signals.powerDone, set: "on", once: true },
    { when: "objective", input: signals.inLowerCorridor, title: "Reach the lower corridor", channel: signals.lowerDone, set: "on", once: true },
    { when: "objective", input: signals.escapeDoor, require: signals.lowerDone, title: "Open the way out", channel: signals.outDone, set: "on", once: true },
    // The doors close behind a visitor. There is no rule left to do the same for the way out.
    { when: "enter", area: signals.pastEntrance, channel: signals.outerDoor, set: "off" },
    { when: "enter", area: signals.pastLowerDoor, channel: signals.lowerDoor, set: "off" },
    { when: "enter", area: signals.inLab, channel: signals.labDoor, set: "off" },
    { when: "enter", area: signals.inLowerCorridor, channel: signals.alarm, set: "on" },
    { when: "enter", area: signals.out, channel: signals.alarm, set: "off" },
  ];
  // Water under a roof is only possible as the level of the whole map: a pond would cut the hill open from above.
  s.sea = FLOOD;
  s.entities = [{ ...defaultEntrance, x: spots.outside[0], z: spots.outside[2] }];
  s.surface = "natural";
  s.sky = 0x5a6672;
  Object.assign(s, { fill: 70, sun: 150, azimuth: 220, elevation: 32 });
  s.atmosphere = { minutes: 1080, clouds: 70, scale: 65, speed: 25, haze: 45, shadows: true };
  s.paint = { ...original, gray: 0x8d8f8a, orange: 0x5d6664, water: "Marsh", waterFX: { clarity: 30, edge: 0, reach: 0 }, effects: { shade: { indoor: 90, trees: 60 }, assign: { gray: "Concrete", orange: "Metal" } } };
  s.plants = [[-24000, 12000], [-26500, 2000], [-22500, -9000], [-20500, -19500], [22500, 9500], [26000, 1500], [14500, 22000], [-14000, 21500], [-10500, 25500], [24500, -4500]].map(([x, z]) => ({ kind: "pine", x, z }));
  return normalize({ seed: 21, boundsMm: DEFAULTS.boundsMm, terrain: { preset: "rolling-hills", baseMm: -50, heightMm: 0 }, edits: ground(), studio: s });
}
