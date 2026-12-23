import { waves } from "./environment.js";
import { flora, type Species } from "./flora.js";
import { landscapeWorld } from "./landscape-world.js";
import { comparisonButton, defaults } from "./signs.js";
import { testMaps } from "./test-maps.js";
import { fieldReader } from "./voxel/field.js";
import { normalize, type Stroke } from "./voxel/recipe.js";
import type { Mark, Plant } from "./voxel/studio.js";

/**
 * Palm Bay, the test map for grown plants, real-size trees and the rolling sea: one island, a bay with surf, a jungle
 * behind the beach and a wooded mountain, and on its north shore a lake with a river out of it into the sea. Built from ordinary recipe parts with whole numbers, so every build is the
 * same map. Any change here makes older results a different map: give it a new name, or run both devices again.
 */
const beach = 4600, { stops, entrance } = testMaps["palmbay640-2"], wet = ["mouth", "river", "lake"];

export function palmBay() {
  const world = landscapeWorld(7, 640, "volcano", 45, 55), s = world.studio!, m = (v: number) => Math.round(v * 1000);
  const add = (radius: number, points: number[][], profile?: Stroke["profile"]) => world.edits.push({
    id: world.edits.length + 1, op: "add", radiusMm: m(radius), pointsMm: points.map(([x, y, z]) => [m(x), m(y), m(z)]), ...(profile ? { profile } : {}),
  });
  // Two rocky points that close the bay, and stacks standing in the sea beyond them.
  for (const [x, y, z] of [[136, 4, -160], [148, 4, -166], [160, 3, -172], [150, 4, 8], [162, 4, 16], [175, 3, 24]]) {
    add(7, [[x - 5, y, z + 2], [x + 5, y + 1, z]]);
    add(5, [[x - 3, y + 6, z], [x + 4, y + 6, z + 1]], { curve: "ridge", core: 30, form: "cliff", height: 1800, noise: 70, scale: 2400 });
  }
  for (const [x, z, top] of [[222, -190, 9], [236, 44, 11], [-248, 60, 10], [40, 262, 9], [-60, -270, 10]])
    add(4.5, [[x, -2, z], [x + 1, top, z - 1]]);

  s.paint!.waterFX = { clarity: 65, edge: 60, reach: 55, still: { ...waves.Ocean, height: 350, size: 12 }, surf: 60 };
  s.wind = { heading: 80, strength: 16, gust: 36 };

  // Real-size oak and fir on the slopes, all round the island so the far side of the mountain is wooded too.
  const marks: Mark[] = (s.marks ??= []);
  for (const [x, z, pine] of [
    [44, -86, 0], [28, -112, 0], [8, -66, 1], [52, 24, 0], [-14, -92, 1], [70, 26, 0], [30, 44, 1],
    [-52, -58, 1], [-70, -4, 0], [-34, 52, 1], [6, 92, 0], [70, 84, 0], [-84, -92, 0], [-104, 58, 0], [-60, 116, 0], [30, 140, 0],
  ]) marks.push({
    kind: "forest", real: true, radius: 17000, scale: 100, fringe: 30, mix: pine ? [20, 70, 0, 0] : [66, 22, 0, 0],
    points: [[m(x - 12), m(z - 4), 0], [m(x + 12), m(z + 5), 0]],
  });

  // Bare sand up to the first palms.
  marks.push({ kind: "sand", radius: 7000, points: [[121, -140], [129, -122], [134, -106], [133, -92], [130, -78], [129, -62], [131, -44], [133, -26], [135, -8]].map(([x, z]) => [m(x), m(z), 0]) });

  // Palms along the sand, then the jungle: thick near the beach, thinning up the slope.
  const read = fieldReader(normalize(world)), plants: Plant[] = [], taken = new Map<number, [number, number, number][]>();
  let seed = 90713;
  const roll = (n: number) => Math.floor((n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8)) / 16777216);
  const cell = (x: number, z: number) => Math.floor(x / 4000) * 4096 + Math.floor(z / 4000);
  const free = (x: number, z: number, apart: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const [u, v, r] of taken.get(cell(x + i * 4000, z + j * 4000)) ?? []) {
        const gap = Math.max(apart, r);
        if ((u - x) ** 2 + (v - z) ** 2 < gap * gap) return false;
      }
    return true;
  };
  /** `tries` places inside a box, in metres. `want` picks the plant from the ground's height, or none. */
  const scatter = (tries: number, box: [number, number, number, number], want: (y: number, x: number, z: number) => Species | undefined, close = 1) => {
    for (let i = 0; i < tries; i++) {
      const x = m(box[0]) + roll(m(box[2] - box[0])), z = m(box[1]) + roll(m(box[3] - box[1])), y = read.top(x, z), kind = want(y, x, z);
      if (!kind || stops.some(([name, u, v]) => !wet.includes(name) && (u * 1000 - x) ** 2 + (v * 1000 - z) ** 2 < 3400 ** 2)) continue;
      const low = flora[kind].low, apart = Math.round(flora[kind].spacing * 1000 * close);
      if (!free(x, z, low ? Math.min(apart, 900) : apart)) continue;
      const at = cell(x, z);
      if (!taken.has(at)) taken.set(at, []);
      taken.get(at)!.push([x, z, low ? 500 : 900]);
      plants.push({ kind, x, z, scale: 78 + roll(40) });
    }
  };
  const bay: [number, number, number, number] = [92, -150, 200, 10], inland: [number, number, number, number] = [70, -140, 160, -6];
  const clearing = (x: number, z: number) => (x - 78000) ** 2 + (z + 70000) ** 2 < 11000 ** 2;
  scatter(1800, bay, (y) => (y > beach + 150 && y < 7600 ? "coconut" : undefined));
  scatter(2600, inland, (y, x, z) => (y < 6800 || y > 19000 || clearing(x, z) ? undefined : (["treefern", "banana", "treefern", "bamboo", "banana", "coconut"] as const)[roll(6)]));
  scatter(15000, inland, (y, x, z) => {
    if (y < 5700 || y > 19000) return;
    if (clearing(x, z)) return roll(3) ? "longgrass" : undefined;
    const n = roll(10);
    return n < 5 ? "swordfern" : n < 7 ? "elephantear" : "longgrass";
  });
  // Ferns and grass under the trees on the way up.
  scatter(5000, [-10, -110, 72, -40], (y) => (y < 19000 ? undefined : roll(3) ? "swordfern" : "longgrass"), 1.6);
  // A few palms on the other beaches, to be seen from the summit.
  scatter(5000, [-250, -230, 250, 270], (y) => (y > beach + 150 && y < 6400 ? "coconut" : undefined), 1.8);
  // The lake and the river come last, so every plant away from them stands where it stood on the map without them.
  const bed = [7897, 7864, 7864, 7864, 7864, 7864, 7864, 7804, 7662, 7461, 7263, 7075, 6910, 6769, 6635, 6480, 6311, 6138, 5942, 5738, 5516, 5277, 5038, 4800, 4584, 4378, 4194, 4034, 3870, 3700, 3600, 3600, 3600, 3600];
  const river = bed.map((y, i) => [90053 - Math.round(i * 1638.3), -148453 - Math.round(i * 1147.15), y] as [number, number, number]), after = world.edits.length;
  marks.push(
    { kind: "clear", radius: 9000, points: river.map(([x, z]) => [x, z, 0]) },
    { kind: "pond", natural: true, after, radius: 7000, depth: 1200, points: [river[0]] },
    { kind: "river", natural: true, after, radius: 2600, depth: 600, joins: true, points: river },
  );
  const near = (p: Plant, x: number, z: number, r: number) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r;
  s.plants = plants.filter((p) => !river.some(([x, z]) => near(p, x, z, 8000)) && !stops.some(([name, x, z]) => wet.includes(name) && near(p, x * 1000, z * 1000, 3400)));
  s.entities = [{ ...entrance }];
  s.signs = [{ ...defaults, ...comparisonButton, id: "be1100000641", soil: true, x: 129400, y: 1360, z: -81200, yaw: 337 }];
  return normalize(world);
}
