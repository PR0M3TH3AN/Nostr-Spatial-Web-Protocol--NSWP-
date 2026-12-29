// Rooms as people could have saved them, many of them close to the most pieces a room may have. The same number always
// gives the same room, so that a room can be named by its number: `saved-rooms.test.ts` holds the numbers that opened once.
import type { Block } from "../src/voxel/studio.js";

export function savedRoom(seed: number): Block {
  let state = Math.imul(seed + 1, 0x9e3779b1) >>> 0;
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  const chance = (p: number) => next() < p, whole = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), one = <X>(list: readonly X[]) => list[whole(0, list.length - 1)]!;
  const sides = ["+Z", "-Z", "+X", "-X"] as const, thickness = one([100, 150, 200, 200, 200, 300, 500]), door = one(sides);
  const room = { type: "room", x: -4000, y: 6000, z: -4000, w: whole(5000, 9000), d: whole(5000, 9000), h: whole(2800, 4200), thickness, trim: true, finish: one(["gray", "orange"]) } as Record<string, unknown>;
  if (chance(0.9)) room.roof = true;
  if (chance(0.8)) room.windows = true;
  if (door !== "+Z") room.door = door;
  const profile = one([undefined, "timber", "civic", "hull", "tower"]);
  if (profile) room.profile = profile;
  if (chance(0.7)) room.steps = whole(1, 15) * 200;
  if (chance(0.2)) room.doorWidth = whole(1000, 2000);
  const fittings = ["skirting", "cornice", "frames", "door"].filter(() => chance(0.25));
  if (fittings.length) room.fittings = fittings;
  if (chance(0.12)) room.floors = { above: one(sides) };
  const length = (side: string) => (side.endsWith("X") ? room.d : room.w) as number;
  if (chance(0.5)) room.openings = sides.filter(() => chance(0.4)).map((wall) => ({ wall, offset: whole(-20, 20) * 100 + whole(-9, 9), width: whole(600, 1800), ...(chance(0.3) ? { sill: 0, height: 2200 } : { sill: whole(300, 1000), height: whole(500, 1400) }) }));
  if (!(room.openings as unknown[] | undefined)?.length) delete room.openings;
  // Cuts through the wall right beside, over and under openings, where trim is.
  const cuts = Array.from({ length: whole(0, 6) }, () => {
    const on = one(sides), middle = length(on) / 2, u = Math.round(chance(0.7) ? middle + one([-1, 1]) * whole(650, 1100) : whole(thickness, length(on) - thickness - 400));
    const v = chance(0.6) ? one([2200, 2205, 2195, 2550, 800, 795, whole(2100, 2700)]) : whole(200, 2200), w = whole(20, 300), h = whole(20, 300);
    return { on, depth: chance(0.7) ? -thickness : one([-50, 60]), points: [[u, v], [u + w, v], [u + w, v + h], [u, v + h]] };
  });
  if (cuts.length) room.cuts = cuts;
  return room as unknown as Block;
}
