import { looseProp, site } from "../src/fx-data.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { drawZone } from "../src/zones.js";
import { waves } from "../src/environment.js";
import { newRecipe, normalize, type Recipe } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";

/** A small world with something in every list, and pieces that point at each other: joined rooms, a loose lamp, a cable, paint on a crate. */
export function rich(): Recipe {
  const room = { type: "room" as const, x: 0, z: 0, y: 6000, w: 5000, d: 5000, h: 3000, thickness: 200, finish: "gray" as const };
  const pose = { x: 1500, y: 4000, z: 800, scale: 200, yaw: 90 }, one = lantern(), other = lantern();
  for (const p of other.parts) p.x += 100;
  const models = putModel(putModel(putModel(putModel(undefined, one, pose), one, { ...pose, x: 4000 }), other, { ...pose, x: -4000 }), other, { ...pose, x: -7000 });
  return normalize({
    ...newRecipe(7),
    edits: [1, 2, 3, 5].map((id) => ({ id, op: "dig" as const, radiusMm: 1500, pointsMm: [[id * 1000, 0, 0], [id * 1000, 0, 2000]] as [number, number, number][] })),
    studio: {
      ...studio(), models, blocks: [room, { ...room, x: 5000 }, { ...room, x: -12000 }], joints: [[0, 1]],
      lights: [{ x: 0, y: 7000, z: 0, power: 50, range: 8000, color: 0xffffff }],
      plants: Array.from({ length: 12 }, (_, i) => ({ kind: "grass" as const, x: i * 1000, z: 9000, scale: 100 })),
      signs: [{ id: "0123456789ab", x: 2500, y: 7500, z: -10, yaw: 180, tilt: 0, width: 800, text: "Hut", next: "", font: "serif", style: "Plaque", color: 1, action: "none", channel: 1 }],
      zones: [drawZone("boundary", [-2, 4, -1], [2, 4, 1], 1, 4, "woodland", "land", "123456789012")],
      marks: [{ kind: "pond", natural: true, after: 0, radius: 6000, depth: 1200, points: [[0, 0, 3900]] }, { kind: "sand", radius: 3000, points: [[4000, 9000, 0], [9000, 9000, 0]] }],
      waters: [{ x: 0, z: 0, kind: "lake", look: "Marsh", shallow: 0x446633, deep: 0, fx: { clarity: 0, still: { ...waves.Lake, height: 20 } } }],
      effects: [{ ...site("Crate"), x: 9000, z: 9000, y: 6000 }, looseProp(models[1]!.hash, 1), { ...site("Cable"), pinA: 1, pinB: 2 }, { ...site("Paint"), support: 1 }],
    } as Recipe["studio"],
  });
}
/** The same with what format 22 brought: materials on single walls, an entrance with a size of its own, a new crack. */
export function walls(): Recipe {
  const r = rich(), s = structuredClone(r.studio!), own = { x: 130, y: -70, turn: 30, scale: 150 };
  Object.assign(s.blocks[0]!, { skins: [{ on: "floor", finish: "orange" }] });
  Object.assign(s.blocks[2]!, { doorWidth: 2400, doorHeight: 2500, skins: [{ on: "-Z", side: "out", finish: "gray", cladding: "stone", tint: 0, ...own }, { on: "-X", side: "in", finish: "orange", cladding: "boards" }] });
  s.decals = [{ kind: "Split", x: -9500, y: 7000, z: 5000, size: 1500, angle: 0, normal: [0, 0, 1000] }];
  return normalize({ ...r, studio: s });
}
