// Shared by the hand trial and the no-browser checks.
import { normalize } from "../sites/forge/src/voxel/recipe.ts";
import { layout, studio } from "../sites/forge/src/voxel/studio.ts";

const flat = { ...studio(), surface: "natural", azimuth: 20, atmosphere: { minutes: 840, clouds: 5, scale: 65, speed: 0, haze: 8, shadows: true } };
const world = (block) => normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout({ ...flat, blocks: [{ type: "room", y: 100, thickness: 300, finish: "gray", ...block }] }) });
const stone = (on) => ({ on, side: "in", finish: "cobble", cladding: "stone" });
export const worlds = {
  "/wall.json": world({ x: -4500, z: -1500, w: 9000, d: 6000, h: 3000, door: "+Z", roof: true }),
  "/alley.json": world({ x: -1800, z: -6000, w: 3600, d: 12000, h: 4200, door: "+X", skins: ["-Z", "+Z", "-X", "+X"].map(stone) }),
};
worlds["/plain.json"] = normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout({ ...flat, blocks: [] }) });
// An arch as it came out while lines only went straight up and across, and a wall with the entrance and a window.
const step = [[0, 0], [0, 1500], [250, 1500], [250, 1750], [500, 1750], [500, 2000], [750, 2000], [750, 2250], [1500, 2250], [1500, 2000], [1750, 2000], [1750, 1750], [2000, 1750], [2000, 1500], [2250, 1500], [2250, 0]];
worlds["/steps.json"] = world({ x: -4500, z: -1500, w: 9000, d: 6000, h: 3000, door: "+Z", openings: [{ wall: "+Z", offset: -2100, width: 1400, sill: 900, height: 1400 }],
  cuts: [{ on: "-Z", points: step.map(([x, y]) => [x + 3400, y]), depth: -300 }] });
