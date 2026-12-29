import { original } from "./catalog.js";
import { defaultEntrance } from "./entities.js";
import { lighting, site, type Site } from "./fx-data.js";
import type { Decal } from "./decal-data.js";
import { defaults, type Sign } from "./signs.js";
import { assetId, type Asset, type Pose } from "./studio-assets.js";
import type { Model, Part } from "./studio-model.js";
import { DEFAULTS, normalize, type Recipe, type Stroke } from "./voxel/recipe.js";
import { studio, type Block } from "./voxel/studio.js";
import type { Zone } from "./zones.js";
import { concrete as cast, paintedMetal, tieHole, water, wet, wornPaint } from "./bunker-materials.js";

/**
 * A rough bunker with a small lab and a lower level, made only of what the Forge has today. It is here to find out which
 * limits stop a real level, so several lists are filled right up: Studio models, lights, signs, rules and effects, and the
 * placed copies all but two. All lengths in mm. The upper floor is at 0, the lower one at -3000, as deep as one flight of a room's steps goes.
 *
 *   yard > entrance (guard room) > long corridor (control, plant room, store, lab) > stairs down > flooded corridor
 *   (pump room, vault) > stairs up > escape lobby > the east side of the hill
 */
const LOW = -3000, FLOOD = -2850, T = 300;
const concrete = { type: "room", thickness: T, finish: "gray", cladding: "panels", roof: true, roofStyle: "flat" } as const;
const room = (x: number, y: number, z: number, w: number, d: number, h: number, more: Partial<Block> = {}): Block => ({ ...concrete, x, y, z, w, d, h, ...more });
const door = (wall: "+X" | "-X" | "+Z" | "-Z", offset: number, width = 1200) => ({ wall, offset, width, sill: 0, height: 2200 });
const pane = (wall: "+X" | "-X" | "+Z" | "-Z", offset: number, width: number, sill: number, height: number) => ({ wall, offset, width, sill, height });

/** The lower level is a little greener and darker. */
const DANK = 0x6d766b;
/** One accent color on each level, worn: orange above, and below the blue-green of the tanks. */
const ABOVE = 0x744a2f, BELOW = 0x2c5f59;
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
  control: room(1500, 0, -2500, 6000, 5000, 2800, { door: "-X", tint: 0x8f9791 }),
  plant: room(-9500, 0, -5000, 8000, 8000, 3200, { door: "+X", tint: 0x86837a }),
  store: room(-7500, 0, -11000, 6000, 5000, 2800, { door: "+X" }),
  lab: room(1500, 0, -12500, 12000, 8000, 3200, { door: "-X", tint: 0xd3d9d6, openings: [pane("-X", 2500, 1800, 900, 1200)] }),
  // Both floors high, and open towards the corridor above.
  stairs: room(-1500, LOW, -24000, 3000, 8000, 5800, { gone: ["+Z"], tint: DANK }),
  flooded: room(1500, LOW, -24000, 12000, 3000, 2600, { door: "-X", tint: DANK, openings: [door("-Z", -500), door("+Z", 0)] }),
  pumps: room(5000, LOW, -28000, 4000, 4000, 2600, { tint: DANK }),
  vault: room(4500, LOW, -21000, 6000, 4500, 2600, { door: "-Z", tint: DANK }),
  "escape stairs": room(13500, LOW, -24000, 3000, 8000, 5800, { gone: ["+Z"], tint: DANK }),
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
  ({ type: "wall", thickness: Math.min(500, w, d), finish: "gray", cladding: "panels", x, y, z, w, d, h, ...(tint === undefined ? {} : { tint }) });
const slab = (x: number, y: number, z: number, w: number, d: number, h: number, tint?: number): Block => ({ type: "floor", thickness: Math.min(500, h), finish: "gray", cladding: "panels", x, y, z, w, d, h, ...(tint === undefined ? {} : { tint }) });
/** Painted steel instead of concrete, in the color of its paint. */
const metal = (x: number, y: number, z: number, w: number, d: number, h: number, tint: number): Block => ({ ...wall(x, y, z, w, d, h, tint), finish: "orange" });
function structure(lined: boolean): Block[] {
  const out = [
    // The yard and the path at the way out, over the pits the brush leaves, and the walls that hold back the hill.
    // The yard's edges end inside its walls: two faces in one plane flicker (same-plane.ts).
    slab(-3790, -300, 8000, 12580, 5390, 300, 0x6a655a), slab(16500, -300, -15500, 5500, 4000, 300, 0x6a655a),
    wall(-3800, -300, 8000, 300, 5400, 3300), wall(8500, -300, 8000, 300, 5400, 3300),
    wall(-3800, -300, 7700, 1300, 300, 3300), wall(7500, -300, 7700, 1300, 300, 3300), wall(-3800, 2980, 7700, 12600, 300, 1200),
    wall(16500, -300, -15800, 4500, 300, 3000), wall(16500, -300, -11500, 4500, 300, 3000),
    // The lab's clean room, behind a doorway of 1.2 m.
    wall(9000, 0, -12200, 150, 3300, 3200, 0xc3d2d2), wall(9000, 0, -7700, 150, 2900, 3200, 0xc3d2d2), wall(9000, 2200, -8900, 150, 1200, 1000, 0xc3d2d2),
    // Air ducts: square, and level. A sloped piece can't be made of these.
    metal(-9000, 2500, -4400, 7000, 600, 450, 0x6b6f69), metal(2200, 2650, -12000, 6600, 550, 450, 0x6b6f69), metal(9400, 2650, -12000, 3600, 550, 450, 0x6b6f69),
    slab(-8700, 0, -2200, 3000, 1800, 150), slab(6200, LOW, -27400, 1600, 1100, 300),
    // The guard's counter, and the lab's fume cupboard.
    wall(5200, 0, 4900, 500, 1500, 1050), metal(1900, 0, -12200, 1800, 800, 2300, 0x858c86),
  ];
  // Beams, clear of the pipes along one wall.
  for (let i = 0; i < 7; i++) out.push(wall(-1000, 2600, 1800 - i * 2600, 2200, 240, 200));
  for (let i = 0; i < 4; i++) out.push(wall(2700 + i * 2600, LOW + 2450, -23500, 240, 2200, 150));
  return [...out, ...waterline(), ...frames(), ...deadLamp(), ...stripes(), ...racks(), ...(lined ? linings() : []), ...vents.flatMap(([x, y, z, side]) => [metal(x - 300, y, side > 0 ? z - 70 : z - 30, 600, 100, 400, 0x26292c),
    ...[15, 150, 285].map((up) => metal(x - 270, y + up, side > 0 ? z - 45 : z - 55, 540, 100, 100, 0x6b6f69))])];
}
/** A piece is at least 100 mm thick, so what should stand out by a few mm is sunk into its wall. */
const PROUD = 12;
/** Where a band of dirt ends beside a joined doorway: a little before the edge, so that its end isn't in one plane with the doorway's side. */
const SHY = 5;
/** The wall faces the water touches: along x or z, from, to, the face, and the side the room is on. */
const wetWalls: ["x" | "z", from: number, to: number, face: number, side: 1 | -1][] = [
  // The passage, between its doorways.
  ["x", 1800, 6340, -23700, 1], ["x", 7660, 13200, -23700, 1], ["x", 1800, 6840, -21300, -1], ["x", 8160, 13200, -21300, -1],
  ["z", -23700, -23250, 1800, 1], ["z", -21750, -21300, 1800, 1], ["z", -23700, -23250, 13200, -1], ["z", -21750, -21300, 13200, -1],
  // Pump room and vault.
  ["z", -27700, -24300, 5300, 1], ["z", -27700, -24300, 8700, -1], ["x", 5300, 8700, -27700, 1],
  ["z", -20700, -16800, 4800, 1], ["z", -20700, -16800, 10200, -1], ["x", 4800, 10200, -16800, -1],
  // The foot of both stairs.
  ["x", -1200, 1200, -23700, 1], ["z", -23700, -21120, -1200, 1], ["z", -23700, -23250, 1200, -1], ["z", -21750, -21120, 1200, -1],
  ["x", 13800, 16200, -23700, 1], ["z", -23700, -21120, 16200, -1], ["z", -23700, -23250, 13800, 1], ["z", -21750, -21120, 13800, 1],
];
/** Where the water has stood: a dark band up to 11 cm over it, and in the passage a paler one from when it stood higher. */
function waterline(): Block[] {
  const band = ([along, a, b, face, side]: (typeof wetWalls)[number], bottom: number, h: number, proud: number, tint: number) => {
    const from = along === "z" && a === -21750 ? a + SHY : a, to = along === "z" && b === -23250 ? b - SHY : b;
    const v = side > 0 ? face + proud - 100 : face - proud;
    return along === "x" ? metal(from, bottom, v, to - from, 100, h, tint) : metal(v, bottom, from, 100, to - from, h, tint);
  };
  return [...wetWalls.map((w) => band(w, LOW, 260, PROUD, 0x1f2a29)), ...wetWalls.slice(0, 4).map((w) => band(w, LOW + 260, 170, PROUD - 5, 0x465250))];
}
/**
 * Painted steel round the two side doorways of the passage, with a sill the water stands against, and round the outer door and the lab's.
 * It stands 5 mm into the opening on each side. Flush with the concrete, the two would flicker.
 */
function frames(): Block[] {
  const IN = 5, out: Block[] = [
    metal(-850 + IN, 0, 7940, 100, 100, 2300, ABOVE), metal(750 - IN, 0, 7940, 100, 100, 2300, ABOVE), metal(-750, 2200 - IN, 7940, 1500, 100, 100, ABOVE),
    metal(1170, 0, -7900 - IN, 100, 100, 2260, ABOVE), metal(1170, 0, -9200 + IN, 100, 100, 2260, ABOVE), metal(1170, 2160, -9100, 100, 1200, 100, ABOVE),
  ];
  for (const [x, z, sill] of [[7000, -23770, -24300], [7500, -21330, -21300]] as const) {
    out.push(metal(x - 660, LOW, z, 100, 100, 2260, BELOW), metal(x + 560, LOW, z, 100, 100, 2260, BELOW), metal(x - 560, LOW + 2160, z, 1120, 100, 100, BELOW), slab(x - 600, LOW, sill, 1200, 600, 200));
  }
  return out;
}
/** The lab's lamp that has gone out: its housing and tube, and its cover on the floor below. Pieces, for they don't glow. */
function deadLamp(): Block[] {
  const [x, z] = dead;
  return [metal(x - 600, 3140, z - 90, 1200, 180, 100, 0x4a4e48), metal(x - 560, 3100, z - 50, 1120, 100, 100, 0x55564f),
    { ...metal(x - 700, -60, z + 500, 1150, 200, 100, 0x5d615a), frame: { angle: 2700, x: x - 100, z: z + 600 } }];
}
const dead = [6900, -10000] as const;
/** Paint and linings stand out by 2 mm: less than a mark does, so a crack runs on over them. */
const FLUSH = 2;
/** The accent of each level: one worn stripe, along one wall of its corridor. */
function stripes(): Block[] {
  return [...[[700, 3700], [-7800, -700], [-15700, -9200]].map(([a, b]) => metal(1200 - FLUSH, 750, a!, 100, b! - a!, 120, ABOVE)),
    ...[[1800, 6840], [8160, 13200]].map(([a, b]) => metal(a!, LOW + 750, -21300 - FLUSH, b! - a!, 100, 120, BELOW))];
}
/**
 * A room has one color, and a flat ceiling is drawn without any material. So the floors that are not under water and all ceilings
 * are linings: slabs sunk into the room's own, of the same concrete in another color.
 */
function linings(): Block[] {
  const floors: [Room, number][] = [["entrance", 0x67635a], ["guard", 0x67635a], ["corridor", 0x5f5b53], ["control", 0x5d605a], ["plant", 0x55514a], ["store", 0x67635a], ["lab", 0x8d928d], ["escape lobby", 0x57524a]];
  const inner = ({ x, z, w, d, gone }: Block) => [x + T, z + T, w - 2 * T, d - (gone?.length ? T : 2 * T)] as const;
  return [...floors.flatMap(([name, tint]) => around(inner(plan[name]), name).map(([x, z, w, d]) => slab(x, FLUSH - 100, z, w, d, 100, tint))),
    ...rooms.map((name) => { const b = plan[name], [x, z, w, d] = inner(b); return wall(x, b.y + b.h - FLUSH, z, w, d, 100, name === "lab" ? 0xb4bab6 : b.y < 0 ? 0x5f665c : 0x75736a); })];
}
type Plan = readonly [x: number, z: number, w: number, d: number];
/** The Forge keeps 40 cm before a joined doorway free of every piece, even of one 2 mm high. There the room's own floor shows, as a threshold. */
const thresholds: [Room, ...Plan][] = [["entrance", 1800, 5250, 400, 1500], ["entrance", -750, 4300, 1500, 400], ["guard", 2800, 5250, 400, 1500], ["corridor", -750, 3300, 1500, 400]];
function around(floor: Plan, name: Room): Plan[] {
  return thresholds.filter(([room]) => room === name).reduce<Plan[]>((parts, [, a, b, w, d]) => parts.flatMap((p): Plan[] => {
    const [x, z, pw, pd] = p, x0 = Math.max(x, a), x1 = Math.min(x + pw, a + w), z0 = Math.max(z, b), z1 = Math.min(z + pd, b + d);
    if (x0 >= x1 || z0 >= z1) return [p];
    const left: Plan[] = [[x, z, pw, z0 - z], [x, z1, pw, z + pd - z1], [x, z0, x0 - x, z1 - z0], [x1, z0, x + pw - x1, z1 - z0]];
    return left.filter(([, , u, v]) => u > 0 && v > 0);
  }), [floor]);
}
/** Heavy steel racks in the store and the vault, with boxes on them. Building pieces, for there is no room for another model, and these a visitor can't walk through. */
function racks(): Block[] {
  const box = 0x5b4c39;
  return ([[-5100, 0, -10680], [-6600, 0, -10680], [6900, LOW, -17260]] as const).flatMap(([x, y, z], i) => [
    metal(x, y, z, 100, 460, 2000, 0x565b54), metal(x + 1100, y, z, 100, 460, 2000, 0x565b54), ...[250, 850, 1450].map((up) => metal(x + 100, y + up, z + 10, 1000, 440, 100, 0x565b54)),
    wall(x + 160 + i * 70, y + 350, z + 60, 420, 320, 300, box), wall(x + 640 - i * 90, y + 950, z + 90, 340, 300, 240, box),
  ]);
}
/** Louvres high on a wall: x, height, the wall's face, and the side the room is on. */
const vents: [x: number, y: number, z: number, side: 1 | -1][] = [[4500, 2200, -2200, 1], [-4500, 2200, -6300, -1], [8200, 2200, -4800, -1], [12000, LOW + 2170, -21300, -1]];

const part = (id: number, name: string, shape: Part["shape"], finish: Part["finish"], x: number, y: number, z: number, width: number, height: number, depth: number): Part =>
  ({ id, name, shape, finish, x, y, z, width, height, depth, yaw: 0 });
type Piece = [name: string, shape: Part["shape"] | "Lying", finish: Part["finish"], x: number, y: number, z: number, width: number, height: number, depth: number];
/** A Studio cylinder always stands. One that lies is a mesh of its own: eight sides and two ends, along X. In lengths, for a picture lies once on each side of each. */
function lying(lengths = 1): NonNullable<Part["edits"]> {
  const n = 8, points: number[] = [], faces: number[] = [], last = n * lengths;
  for (let k = 0; k <= lengths; k++) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n;
    points.push(Math.round((k * 1000) / lengths) - 500, Math.round(541 * Math.cos(a)), Math.round(541 * Math.sin(a)));
  }
  for (let k = 0; k < lengths; k++) for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, face = [i, j, j + n, i + n].map((v) => v + k * n);
    // Every other picture stands on its head, so that the rust doesn't line up.
    faces.push(...((i + k) % 2 ? face : [...face.slice(2), ...face.slice(0, 2)]));
  }
  for (let i = 1; i < n - 1; i += 2) {
    faces.push(0, i + 2, i + 1, i);
    faces.push(last, last + i, last + i + 1, last + i + 2);
  }
  return [["Mesh", points.length / 3, ...points, ...faces]];
}
/** A puddle with an uneven rim, 8 x 8 squares pressed into a round shape. */
function puddle(): NonNullable<Part["edits"]> {
  const n = 8, points: number[] = [], faces: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const u = (2 * i) / n - 1, v = (2 * j) / n - 1, a = Math.atan2(v, u), far = 0.76 + 0.13 * Math.sin(2 * a + 0.6) + 0.07 * Math.sin(3 * a + 2) + 0.05 * Math.sin(7 * a);
    points.push(Math.round(500 * far * u * Math.sqrt(1 - 0.44 * v * v)), 0, Math.round(500 * far * v * Math.sqrt(1 - 0.44 * u * u)));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; faces.push(a, a + n + 1, a + n + 2, a + 1); }
  return [["Mesh", points.length / 3, ...points, ...faces]];
}
/** Its Enamel parts are worn paint, unless another finish is given, or none for the Forge's own blue-green. */
function model(pieces: Piece[], glaze: Model["glaze"] | null = wornPaint): Model {
  const parts = pieces.map(([name, shape, ...rest], i): Part => shape === "Lying"
    ? { ...part(i + 1, name, "Box", ...rest), edits: lying(rest[4] > 400 ? (rest[5] > 30 ? 11 : 6) : 1) } : part(i + 1, name, shape, ...rest));
  return { version: 1, parts, next: parts.length + 1, ...(glaze ? { glaze } : {}) };
}
/**
 * The top of the water in the lower rooms, 8.8 x 11.2 m at 400 percent. The Forge's own water mirrors only the sky. A glossy
 * Studio surface takes the light of the lamps, so their reflections lie on it and move with whoever looks. Each square repeats the ripples.
 */
function flood(): Model {
  const mesh = (z0: number): NonNullable<Part["edits"]> => {
    const points: number[] = [], faces: number[] = [];
    for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) points.push(i * 500 - 2000, 0, z0 + j * 400);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 8; i++) { const a = j * 9 + i; faces.push(a, a + 9, a + 10, a + 1); }
    return [["Mesh", 72, ...points, ...faces]];
  };
  const half = (id: number, z: number, z0: number): Part => ({ ...part(id, "Water", "Box", "Enamel", 0, 0, z, 550, 1, 500), edits: mesh(z0) });
  return { version: 1, parts: [half(1, -400, -2000), half(2, 400, -800)], next: 3, glaze: water };
}
/** Sizes below are in the model's own mm. A copy's scale, at most 400 percent, makes them real: 600 is 2.4 m. */
const models = {
  /** 2.4 m of two pipes with their brackets, along X. */
  pipes: model([["Main", "Lying", "Enamel", 0, 28, 0, 600, 36, 36], ["Branch", "Lying", "Enamel", 0, 74, 0, 600, 20, 20],
    ["Bracket", "Box", "Enamel", -200, 48, 15, 10, 90, 8], ["Bracket", "Box", "Enamel", 200, 48, 15, 10, 90, 8]]),
  /** The white underside takes the light of its lamp and is the brightest thing about it. Only the ends of the tube glow by themselves, so that a lamp too far off to shine is still seen. */
  lamp: model([["Housing", "Box", "Enamel", 0, 38, 0, 600, 14, 90], ["Side", "Box", "Enamel", 0, 27, 42, 600, 8, 6], ["Side", "Box", "Enamel", 0, 27, -42, 600, 8, 6],
    ["Tube", "Box", "Porcelain", 0, 16, 0, 548, 20, 46], ["End", "Box", "Iron", -279, 18, 0, 10, 14, 40], ["End", "Box", "Iron", 279, 18, 0, 10, 14, 40]]),
  flood: flood(),
  bench: model([["Top", "Box", "Enamel", 0, 292, 0, 600, 16, 250], ["Carcass", "Box", "Enamel", 0, 142, -10, 580, 284, 210],
    ["Rack", "Box", "Iron", -180, 322, -70, 160, 44, 40], ["Flask", "Cone", "Porcelain", 40, 320, 20, 34, 40, 34], ["Flask", "Sphere", "Porcelain", 120, 314, -30, 30, 30, 30],
    ["Beaker", "Cylinder", "Iron", 200, 316, 30, 26, 32, 26], ["Microscope", "Box", "Iron", -60, 330, 40, 30, 60, 50]]),
  tank: model([["Foot", "Cylinder", "Iron", 0, 25, 0, 220, 50, 220], ["Glass", "Cylinder", "Enamel", 0, 260, 0, 180, 420, 180], ["Cap", "Cylinder", "Iron", 0, 485, 0, 220, 30, 220],
    ["Feed", "Cylinder", "Iron", 60, 530, 0, 24, 60, 24], ["Band", "Cylinder", "Iron", 0, 260, 0, 188, 10, 188]], null),
  /** One screen is dead. On the other a few lines of text are left. */
  desk: model([["Desk", "Box", "Enamel", 0, 185, 0, 600, 370, 220], ["Screen", "Box", "Iron", -150, 450, -60, 240, 150, 16], ["Screen", "Box", "Iron", 130, 450, -60, 240, 150, 16], ["Keys", "Box", "Iron", 0, 374, 50, 260, 8, 70],
    ...([[500, 150], [484, 96], [468, 170], [436, 60], [420, 118]] as const).map(([y, wide]): Piece => ["Line", "Box", "Amber", wide / 2 - 255, y, -51, wide, 5, 4])]),
  puddle: { version: 1, parts: [{ ...part(1, "Puddle", "Box", "Enamel", 0, 0, 0, 500, 1, 600), edits: puddle() }], next: 2, glaze: wet },
  pump: model([["Bed", "Box", "Enamel", 0, 15, 0, 600, 30, 260], ["Motor", "Lying", "Enamel", -130, 130, 0, 260, 180, 180], ["Shaft", "Lying", "Iron", 40, 130, 0, 100, 40, 40],
    ["Casing", "Lying", "Enamel", 160, 130, 0, 120, 200, 200], ["Outlet", "Cylinder", "Enamel", 160, 290, 0, 70, 160, 70], ["Collar", "Cylinder", "Iron", 160, 368, 0, 100, 14, 100], ["Box", "Box", "Enamel", -130, 240, 0, 80, 50, 60]]),
} satisfies Record<string, Model>;
type Kind = keyof typeof models;

const ceiling = (name: Room) => plan[name].y + plan[name].h;
/**
 * Where the lamps hang. Four shine at once, so the rest of what one sees down a long corridor is lit by none.
 * A lamp shines from a point. Close under a ceiling it burns a white hole into it, so the point hangs `drop` mm lower than
 * the ceiling, about as far from it as from the walls, and its power can be low. `wall` puts the lamp that high on the wall behind it instead.
 * Which four shine goes by distance over range, so a long range is also how a lamp one should see from afar gets its turn.
 */
type Hung = { in: Room | "yard"; x: number; z: number; yaw?: number; power: number; color: number; drop?: number; range?: number; wall?: number };
const lamps: Hung[] = [
  { in: "yard", x: 0, z: 8130, power: 6, color: 0xffd9a0, wall: 2430, range: 8000 },
  { in: "entrance", x: 0, z: 6000, power: 13, color: 0xffe2b0 }, { in: "guard", x: 4200, z: 6000, power: 11, color: 0xffe2b0, range: 8500 },
  ...([[1000, 10500], [-4200, 12500], [-9400, 7500], [-14600, 7500]] as const).map(([z, range]): Hung => ({ in: "corridor", x: 0, z, yaw: 90, power: 8, color: 0xffe7c0, drop: 1000, range })),
  { in: "control", x: 4500, z: 0, yaw: 90, power: 11, color: 0xdfeaff, range: 10000 }, { in: "plant", x: -7200, z: 800, power: 13, color: 0xffd9a0, range: 10000 }, { in: "plant", x: -3600, z: -2600, power: 11, color: 0xffd9a0, range: 10000 },
  { in: "store", x: -4500, z: -8500, power: 9, color: 0xffe2b0 },
  // The lab's near half. Over the far half hangs the dead one, and behind it the clean room is lit.
  { in: "lab", x: 3700, z: -10000, power: 7, color: 0xeaf6ff, range: 10000 }, { in: "lab", x: 3700, z: -6500, power: 5, color: 0xeaf6ff, range: 9500 },
  { in: "lab", x: 11200, z: -8300, power: 7, color: 0xd8f4ff, range: 20000 },
  { in: "stairs", x: 0, z: -17500, yaw: 90, power: 8, color: 0xffe2b0, range: 9000 }, { in: "stairs", x: 0, z: -23600, power: 8, color: 0xffb070, wall: 1950, range: 20000 },
  ...([[3600, 14000], [7000, 14000], [11400, 15500]] as const).map(([x, range]): Hung => ({ in: "flooded", x, z: -22500, power: 7, color: 0xff9a62, drop: 750, range })),
  { in: "pumps", x: 7000, z: -26000, power: 7, color: 0xffd9a0, drop: 900 }, { in: "vault", x: 7500, z: -18700, power: 8, color: 0xffd9a0, range: 9000 },
  { in: "escape stairs", x: 15000, z: -23600, power: 7, color: 0xffb070, wall: 1950, range: 18000 }, { in: "escape stairs", x: 15000, z: -17500, yaw: 90, power: 8, color: 0xffe2b0, range: 9000 },
  { in: "escape lobby", x: 15000, z: -13500, yaw: 90, power: 8, color: 0xffe2b0, drop: 1100 },
];
const shines = (l: Hung) => {
  const floor = l.in === "yard" ? 0 : plan[l.in].y, at = { x: l.x, power: l.power, color: l.color, range: l.range ?? 7500 };
  return l.wall ? { ...at, y: floor + l.wall - 250, z: l.z + 850 } : { ...at, y: ceiling(l.in as Room) - (l.drop ?? 1250), z: l.z };
};
/** Copies that stand on the floor: a visitor walks through a copy, so each gets a boundary of the size given here. */
const standing: [Kind, x: number, floor: number, z: number, yaw: number, scale: number, w: number, d: number, h: number][] = [
  ["bench", 5000, 0, -11600, 0, 300, 1800, 750, 1000], ["bench", 7400, 0, -11600, 0, 300, 1800, 750, 1000], ["bench", 4600, 0, -5250, 180, 300, 1800, 750, 1000],
  ["bench", 7200, 0, -5250, 180, 300, 1800, 750, 1000], ["bench", 11400, 0, -5250, 180, 300, 1800, 750, 1000],
  ["tank", 9900, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 11100, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 12300, 0, -11300, 0, 400, 900, 900, 2300], ["tank", 12700, 0, -9600, 0, 400, 900, 900, 2300],
  ["desk", 6900, 0, 6000, 270, 200, 1200, 450, 1100], ["desk", 5600, 0, -1850, 0, 260, 1560, 580, 1400], ["desk", 12850, 0, -7000, 270, 200, 1200, 450, 1100],
  ["pump", -7200, 150, -1300, 0, 400, 2400, 1040, 1700], ["pump", 7000, LOW + 300, -26850, 0, 220, 1320, 570, 900],
];
function placed(): Asset[] {
  const poses: Record<Kind, Pose[]> = { pipes: [], lamp: [], flood: [], bench: [], tank: [], desk: [], puddle: [], pump: [] };
  const put = (kind: Kind, x: number, y: number, z: number, yaw: number, scale: number, liftMm = 0) => poses[kind].push({ x, y, z, yaw, scale, ...(liftMm ? { liftMm } : {}) });
  for (const { in: name, x, z, yaw = 0, wall } of lamps) put("lamp", x, name === "yard" ? 0 : plan[name].y, z, yaw, 200, wall ?? plan[name as Room].h - 92);
  // Just over the Forge's own water, which stays: it is what a visitor stands in. Covered, it costs almost nothing to draw.
  for (const x of [3100, 11900]) put("flood", x, LOW, -22200, 0, 400, FLOOD - LOW + 10);
  // The lamps over the stairs hang over a step, whose top is found under them. Lift them from the floor of their hall instead.
  for (const p of poses.lamp) {
    const steps = p.y === LOW && p.z > -20800 && p.z < -16000 && (p.x === 0 || p.x === 15000);
    if (steps) { const step = Math.floor((-16000 - p.z) / 320), top = -Math.round(((step + 1) * -LOW) / 16); p.y = top; p.liftMm = 2800 - 92 - top; }
  }
  for (let i = 0; i < 8; i++) put("pipes", -1080, 0, 2400 - i * 2400, 90, 400, 2300);
  for (let i = 0; i < 4; i++) put("pipes", 3000 + i * 2400, LOW, -23580, 0, 400, 2180);
  for (const [x, z, yaw] of [[-8000, 2560, 180], [-5600, 2560, 180], [-3200, 2560, 180], [-9050, -2000, 90], [-9050, 400, 90]]) put("pipes", x, 0, z, yaw, 400, 2300);
  for (const x of [6300, 7700]) put("pipes", x, LOW, -27580, 0, 230, 2200);
  // Under the pipe that leaks in the corridor, by the generator, under the tanks, and at the head of the way out's stairs.
  for (const [x, z, yaw, scale] of [[-350, -11000, 20, 340], [450, -9750, 130, 170], [-5350, 400, 75, 260], [11500, -10150, 200, 300], [14700, -14700, 100, 260]] as const) put("puddle", x, 0, z, yaw, scale, 5);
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

/** Letters in the accent of their level, paler so that they can be read. */
const ink = (y: number) => (y < 0 ? 0x8dbdb4 : 0xd9a06f);
function signs(): Sign[] {
  const button = (text: string, channel: number, x: number, y: number, z: number, yaw: number, width = 500): Partial<Sign> =>
    ({ text, channel, x, y, z, yaw, width, action: "toggle", switch: "Right", idleLabel: "Open", activeLabel: "Close" });
  const label = (text: string, x: number, y: number, z: number, yaw: number, width = 900): Partial<Sign> => ({ text, x, y, z, yaw, width });
  const list: Partial<Sign>[] = [
    button("Outer door", signals.outerDoor, 1300, 1300, 8010, 0), button("Outer door", signals.outerDoor, 1300, 1300, 7690, 180),
    button("Lower level", signals.lowerDoor, 1190, LOW + 1300, -21200, 270), button("Stairs", signals.lowerDoor, 1810, LOW + 1300, -21520, 90, 300),
    button("Lab door", signals.labDoor, 1190, 1300, -7400, 270), button("Lab door", signals.labDoor, 1810, 1300, -7330, 90),
    button("Way out", signals.escapeDoor, 16190, 1300, -12400, 270), button("Bunker", signals.escapeDoor, 16510, 1300, -12400, 90),
    { ...button("Generator", signals.power, -9190, 1300, -700, 90), idleLabel: "Start", activeLabel: "Stop" },
    label("Guard room", 2190, 2450, 6000, 270), label("Control", 1190, 2450, 0, 270), label("Plant room", -1190, 2450, -1000, 90),
    label("Store", -1190, 2450, -8500, 90), label("Laboratory", 1190, 2495, -8500, 270), label("Lower level", 0, 2450, -15690, 0), label("Way out", 13190, LOW + 2370, -22500, 270, 600),
  ];
  return list.map((p, i) => ({ ...defaults, color: ink(p.y!), id: id("b1", i + 1), ...p }));
}

function effects(): Site[] {
  // A door leaf slides into the 30 cm of its wall. It is a plain box in the second color of the palette, and takes no material.
  const leaf = (channel: number, x: number, y: number, z: number, yaw: number, w: number, d: number, dx: number, dz: number, unlock?: number): Site =>
    ({ ...site("Gate"), channel, x, y: y + 1150, z, yaw, w, h: 2300, d, ...(unlock ? { unlock } : {}), track: { ...site("Gate").track!, dx, dy: 0, dz, duration: d > 150 ? 3200 : 1400 } });
  const crate = (x: number, y: number, z: number, size = 700): Site => ({ ...site("Crate"), x, y: y + size / 2, z, w: size, h: size, d: size });
  return [
    // The outer door doesn't shut all the way: 18 cm of light, too narrow to pass.
    leaf(signals.outerDoor, 280, 0, 7850, 0, 1700, 200, 1700, 0), leaf(signals.lowerDoor, 1350, LOW, -22500, 90, 1700, 200, 0, 1700, signals.power),
    leaf(signals.labDoor, 1350, 0, -8500, 90, 1400, 100, 0, -1400), leaf(signals.escapeDoor, 16350, 0, -13500, 90, 1400, 200, 0, -1400),
    { ...site("Valve"), channel: signals.power, x: -9080, y: 1500, z: 1500, yaw: 90, w: 500, h: 500, d: 120 }, { ...site("Valve"), channel: signals.power, x: 5500, y: LOW + 1400, z: -27620, yaw: 0, w: 450, h: 450, d: 120 },
    { ...site("Sound"), channel: signals.power, cue: "Motor", gain: 45, x: -7200, y: 1000, z: -1300 }, { ...site("Sound"), channel: 0, cue: "Flow", gain: 35, x: 9000, y: LOW + 400, z: -22500 },
    { ...site("Sound"), channel: signals.power, cue: "Valve", gain: 30, x: 7000, y: LOW + 1000, z: -26850 },
    { ...site("Emitter"), burst: "Steam", channel: signals.power, x: -6500, y: 1750, z: -1300 }, { ...site("Emitter"), burst: "Steam", x: -1000, y: 2300, z: -11000 },
    { ...site("Emitter"), burst: "Splash", x: 10200, y: FLOOD + 40, z: -23200 }, { ...site("Emitter"), burst: "Dust", x: 6000, y: LOW + 2300, z: -18000 },
    crate(-6700, 0, -6900), crate(-5900, 0, -6800), crate(-6650, 700, -6850, 600), crate(-6800, 0, -7800, 600), crate(5300, LOW, -17300), crate(6050, LOW, -17200, 600), crate(5300, LOW + 700, -17300, 500), crate(9800, LOW, -17300),
    { ...site("Glass"), x: 1500, y: 1500, z: -6000, yaw: 90, w: 1800, h: 1200, d: 100 }, { ...site("Lamp"), x: 0, y: 2420, z: 8450, w: 3000, h: 4000, d: 3000 },
    { ...site("Cable"), x: 2100, y: LOW + 2400, z: -21500, end: [5000, 0, 0], braid: "Rubber", color: 0x20262a, slack: 14 },
  ];
}

/** No picture twice in one view: a room has each only once, or again far off, turned and at another size. The round Damp can't be turned, so once at most.
 * No Impact and no Pothole: on a wall their pale rims look like something shot at it. */
function marks(): Decal[] {
  const up: Decal["normal"] = [0, 1000, 0], down: Decal["normal"] = [0, -1000, 0], east: Decal["normal"] = [1000, 0, 0], west: Decal["normal"] = [-1000, 0, 0], north: Decal["normal"] = [0, 0, -1000], south: Decal["normal"] = [0, 0, 1000];
  // Splatter is dark red by itself. This makes it black oil.
  const oil = 0x10160e;
  const list: [Decal["kind"], x: number, y: number, z: number, size: number, angle: number, normal: Decal["normal"], opacity?: number, tint?: number][] = [
    // Warning stripes on the floor, on both sides of each door. Those at the lower door would lie under the water.
    ["Hazard", 0, 0, 8700, 1200, 0, up], ["Hazard", 0, 0, 7000, 1200, 0, up], ["Hazard", 700, 0, -8500, 900, 90, up], ["Hazard", 2400, 0, -8500, 900, 90, up], ["Hazard", 15600, 0, -13500, 900, 90, up], ["Hazard", 17200, 0, -13500, 900, 90, up],
    // Yard, entrance, guard room.
    ["Scuff", -300, 0, 10900, 1800, 20, up, 70], ["Settling", 3300, 1750, 8000, 1900, 8, south, 85],
    ["Scuff", 500, 0, 5500, 1300, 100, up, 70],
    // The long corridor.
    ["Split", -1200, 1450, 950, 2100, 5, east, 90], ["Scuff", 1200, 900, 2000, 700, 80, west],
    ["Scuff", 350, 0, -5400, 1700, 150, up, 70],
    // Control, plant room, store.
    ["Hairline", 3700, 1700, -2200, 1700, 0, south, 85], ["Scuff", 3100, 0, 900, 1300, 15, up, 70],
    ["Splatter", -5300, 0, -900, 1700, 310, up, 75, oil], ["Crack", -4000, 1350, -4700, 1900, 75, south, 85], ["Damp", -3700, 0, 1100, 2600, 0, up, 60, 0x9a8f78], ["Ash", -9200, 1100, -2600, 1400, 120, east, 35],
    ["Scuff", -4300, 0, -9000, 1200, 10, up],
    // The lab: soot round the lamp that burnt out, and a scorched spot.
    ["Ash", dead[0] + 300, 3200, dead[1] + 350, 1900, 130, down, 85], ["Ash", 4000, 0, -10900, 700, 0, up, 80], ["Scuff", 6000, 0, -7900, 1100, 45, up],
    ["Damp", 11500, 0, -10150, 2300, 0, up, 75, 0x9a8f78], ["Damp", -300, 0, -10700, 3200, 0, up, 80, 0x8a806c], ["Damp", 14700, 0, -14700, 2100, 0, up, 75, 0x9a8f78],
    // Both stairs and the lobby.
    ["Damp", -1200, LOW + 2300, -20000, 2200, 0, east, 65, 0x9a8f78], ["Scuff", 1200, LOW + 2400, -19400, 1100, 160, west], ["Crack", -1200, LOW + 1500, -22300, 1300, 300, east],
    ["Split", 16200, LOW + 1500, -21600, 2000, 168, west], ["Damp", 13800, LOW + 2400, -19500, 1900, 0, east, 65, 0x9a8f78], ["Scuff", 14900, 0, -12300, 1200, 35, up, 70],
    // The flooded passage, pump room and vault.
    ["Settling", 4300, LOW + 1450, -21300, 2100, 186, north], ["Damp", 3900, LOW + 1300, -23700, 2200, 0, south, 65, 0x9a8f78], ["Scuff", 5900, LOW + 1100, -21300, 800, 170, north],
    ["Ash", 11700, LOW + 1500, -23700, 1200, 60, south, 45],
    ["Hairline", 7900, LOW + 1550, -27700, 1300, 200, south, 85], ["Damp", 10200, LOW + 1300, -19000, 1900, 0, west, 65, 0x9a8f78],
  ];
  return list.map(([kind, x, y, z, size, angle, normal, opacity, tint]) => ({ kind, x, y, z, size, angle, normal, ...(tint === undefined ? {} : { tint }), ...(opacity === undefined ? {} : { opacity }) }));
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

export function bunker(materials = false): Recipe {
  const s = studio();
  s.blocks = [...rooms.map((name) => plan[name]), ...structure(!materials)];
  s.joints = joints.map(([a, b]) => [at(a), at(b)]);
  s.lights = lamps.map(shines);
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
  s.paint = { ...original, gray: 0x8d8f8a, orange: 0x4e524c, tile: tieHole, water: "Marsh", waterFX: { clarity: 100, edge: 0, reach: 0 },
    // Under a roof the Forge's water mirrors the evening sky, and looks like a carpet. Made dark, it doesn't show if the surface over it is taken away.
    finishes: { gray: cast, orange: paintedMetal, water: { color: 0x1c2622, reflect: 0, shine: 0 }, deep: { color: 0x0c1210 } },
    effects: { light: { ...lighting, tint: 0xffd9a0, power: 190, brass: 0x77493a, shine: 30 }, shade: { indoor: 90, trees: 60, contact: 35 }, assign: { gray: "Concrete", orange: "Metal" } } };
  s.plants = [[-24000, 12000], [-26500, 2000], [-22500, -9000], [-20500, -19500], [22500, 9500], [26000, 1500], [14500, 22000], [-14000, 21500], [-10500, 25500], [24500, -4500]].map(([x, z]) => ({ kind: "pine", x, z }));
  // The comparison route uses the same plan and lights, with no separate lining blocks.
  if (materials) {
    for (const name of rooms) {
      const b = s.blocks[at(name)] = { ...s.blocks[at(name)] };
      b.skins = [{ on: "ceiling", finish: "orange", cladding: "panels", tint: name === "lab" ? 0xb4bab6 : 0x75736a }];
      if (b.y >= 0) b.skins.push({ on: "floor", finish: "gray", cladding: "panels", tint: name === "lab" ? 0x8d928d : 0x67635a });
    }
    s.blocks[at("guard")].skins!.push({ on: "-Z", side: "in", finish: "orange", cladding: "panels", turn: 90, scale: 75, tint: 0x45656a });
    s.blocks[at("corridor")].skins!.push({ on: "-X", side: "in", finish: "gray", cladding: "panels", scale: 125, tint: 0x886344 });
  }
  return normalize({ seed: 21, boundsMm: DEFAULTS.boundsMm, terrain: { preset: "rolling-hills", baseMm: -50, heightMm: 0 }, edits: ground(), studio: s });
}
