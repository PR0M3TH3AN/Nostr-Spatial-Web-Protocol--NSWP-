import { normalize } from "./voxel/recipe.js";
import type { FaceCut } from "./voxel/face-cuts.js";
import { layout, studio, type Block } from "./voxel/studio.js";

const stone = [{ on: "sides" as const, finish: "cobble" as const, cladding: "stone" as const }];
const arch = (on: "-Z" | "-X", u: number, w: number, h: number, top: "round" | "pointed", rise: number): FaceCut =>
  ({ on, kind: "arch", at: [u, 0], size: [w, h], sides: 24, depth: -300, v: 1, top, rise, skins: stone });
/** Every curve a room can have: arches, a slanted and a bent outline, a niche, and a door and windows with tops of their own. */
export function arches() {
  const hall: Block = { type: "room", x: -5000, y: 0, z: -4000, w: 10000, d: 8000, h: 4200, thickness: 300, finish: "gray", tint: 0xe1dccb, trim: true, roof: true, roofStyle: "flat",
    door: "+Z", doorWidth: 2000, doorHeight: 3000, doorTop: "round",
    openings: [{ wall: "+X", offset: -2000, width: 1500, sill: 1100, height: 1500, top: "circle" }, { wall: "+X", offset: 1200, width: 1300, sill: 700, height: 2400, top: "pointed" },
      { wall: "+Z", offset: -3200, width: 1300, sill: 800, height: 2100, top: "round" }, { wall: "+Z", offset: 3200, width: 1300, sill: 800, height: 2100, top: "round" }],
    cuts: [arch("-Z", 700, 2200, 3000, "round", 1100), arch("-Z", 3900, 2200, 3300, "pointed", 1700), arch("-Z", 7100, 2200, 2700, "round", 500),
      { on: "-X", kind: "circle", at: [800, 900], size: [2200, 2200], sides: 48, depth: -150, v: 1, skins: [{ on: "front", finish: "orange" }, { on: "sides", finish: "orange" }] },
      { on: "-X", v: 1, points: [[4200, 700], [7000, 700], [7000, 1900], [4200, 2900]], bends: [[2, 300]], depth: -300, skins: stone }] };
  return normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 },
    studio: layout({ ...studio(), surface: "natural", azimuth: 200, atmosphere: { minutes: 900, clouds: 5, scale: 65, speed: 0, haze: 8, shadows: true }, blocks: [hall] }) });
}
