import { original } from "./catalog.js";
import { newRecipe, normalize, type Recipe, type Stroke } from "./voxel/recipe.js";
import { landscapePitch } from "./voxel/strokes.js";
import type { Mark } from "./voxel/studio.js";

/**
 * The sculpting test's second map: a made-up 320 m world where many strokes lie over each other. Nobody's own map, built from
 * whole numbers, so every build is the same one. Any change here makes older results another map's: give it a new name then.
 *
 * - **The heap**, round the middle: 350 strokes, one over the other, and broad ones under them. A broad stroke is what the
 *   large brush makes from the map view. It gives the whole map high ground, as every map has that was once made with it.
 * - **The river wood**, round (80, -60): a painted wood with a river through it, which a stroke there recuts. It lies on the far side of
 *   the heap, and its turn comes before the heap's large ridges: those would bury it on the near side, or stand in front of it.
 */
export const crowdedMap = "crowded-1";
/** Over the tunnel's roof, on the heap's western slope, and beside the room on its eastern one: clear of the places above. */
export const overTunnel = [-30, 13, -10] as const, besideRoom = [25, 10, -10] as const;
export const heap = [0, 14, 0] as const, riverWood = [80, 5, -60] as const;

type Point = [number, number, number];
const ops = ["add", "add", "dig", "smooth", "add"] as const;
const turns = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]] as const;
/** Broad ones, in metres: x, z, radius, height. The first four lie under the heap. */
const broad = [[-10, -8, 25, 5], [14, 6, 25, 4], [-4, 18, 32, 6], [8, -20, 25, 3], [-90, 70, 40, 9], [100, -80, 32, 7], [-70, -95, 40, 8]] as const;

export function crowded(): Recipe {
  let n = 77;
  const between = (a: number, b: number) => { n = (n * 16807) % 2147483647; return Math.round(a + (b - a) * (n / 2147483647)); };
  const edits: Stroke[] = broad.map(([x, z, radius, height], i) => ({
    id: i + 1, op: "add", radiusMm: radius * 1000, pointsMm: [[(x - 12) * 1000, 6000, z * 1000], [(x + 12) * 1000, 6000, (z + 4) * 1000]],
    profile: { curve: "round", core: 35, height: height * 1000, noise: 30, scale: 8000, pitchMm: landscapePitch(radius * 1000) },
  }));
  for (let i = 0; i < 450; i++) {
    const near = i < 350, reach = near ? 16000 : 125000, x = between(-reach, reach), z = between(-reach, reach), turn = turns[between(0, 7)]!, count = between(2, 9);
    const radiusMm = near ? between(5000, 14000) : between(4000, 12000), op = ops[i % ops.length]!, dx = turn[0] * radiusMm * 0.4, dz = turn[1] * radiusMm * 0.4;
    edits.push({
      id: edits.length + 1, op, radiusMm,
      pointsMm: Array.from({ length: count }, (_, j): Point => [Math.round(x + dx * j), between(5000, 8000), Math.round(z + dz * j)]),
      profile: { curve: "round", core: 35, height: between(300, 1800), noise: 30, scale: 4000 }, ...(op === "smooth" ? { strength: 2 } : {}),
    });
  }
  const inside = (v: number) => Math.max(-150000, Math.min(150000, v));
  const marks: Mark[] = Array.from({ length: 34 }, () => {
    const x = between(-120000, 120000), z = between(-120000, 120000);
    return { kind: "forest", radius: between(7000, 14000), scale: 90, fringe: 40, points: [[x, z], [x + between(-24000, 24000), z + between(-24000, 24000)]].map(([a, b]): Point => [inside(a!), inside(b!), 0]) };
  });
  marks.push(
    { kind: "forest", radius: 16000, scale: 90, fringe: 40, points: [[62000, -60000, 0], [98000, -60000, 0]] },
    { kind: "river", natural: true, after: 0, radius: 2500, depth: 700, points: [[80000, -30000, 6500], [81000, -60000, 6000], [80000, -90000, 5500]] },
  );
  const base = newRecipe(7, 320);
  return normalize({
    ...base, terrain: { ...base.terrain, baseMm: 5000, heightMm: 4000 }, edits,
    studio: { blocks: [], lights: [], sky: 0x88aacc, fill: 100, sun: 300, azimuth: 40, elevation: 50, surface: "natural", paint: { ...original }, sea: 2500, ocean: true, marks },
  });
}

/**
 * The crowded map with what makes the ground around it exact, in every layer: a tunnel into the heap from the west, a room whose
 * ground is graded, and the river that is there already. Beside those a small stroke costs the most. Our tests and
 * `trials/forge-beside-caves.mjs` draw on it. Before the sculpting test shows it to a person, it needs a name that BitPulse knows.
 */
export function crowdedCave(): Recipe {
  const r = crowded(), first = r.edits.at(-1)!.id + 1, [tx, , tz] = overTunnel, [x, , z] = besideRoom;
  const tunnel = Array.from({ length: 3 }, (_, i): Stroke => ({
    id: first + i, op: "dig", radiusMm: 2000, pointsMm: Array.from({ length: 10 }, (_, j): Point => [(tx - 14 + j * 2.5) * 1000, 7500 + i * 300, (tz - 1 + i) * 1000]),
  }));
  return normalize({ ...r, edits: [...r.edits, ...tunnel], studio: { ...r.studio!, blocks: [
    { type: "room", x: (x - 3) * 1000, z: (z - 2) * 1000, w: 6000, d: 5000, y: 10300, h: 3000, thickness: 200, finish: "gray", blend: 1500 },
  ] } });
}
