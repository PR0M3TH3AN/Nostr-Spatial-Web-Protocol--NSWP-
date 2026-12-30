// "Garage at night": the place that one light for inside and outside is judged by. Everything in it is an ordinary world of today: a
// garage whose door is half open, one lamp inside, crates, a yard with grass and a puddle, a tree at 5 m and one at 12 m before the
// door, one more behind the garage's closed side wall, a chair, a rock and a villager who stands in the light. Only a trial opens it;
// nothing is saved. Run with tsx: it reads the furniture and checks the world as the Forge does.
import { assetId } from "../sites/forge/src/studio-assets.ts";
import { furnitureModels } from "../sites/forge/src/furniture-models.ts";
import { checked } from "../sites/forge/src/library.ts";

/** Metres. The lamp, the open half of the door, and where the trees stand: what a trial reckons its true shadows from. */
export const garage = { lamp: [-.6, 2.35, -4.6], door: { z: -1.1, open: [0, 2.1], top: 2.7 }, near: [2.2, 4], far: [5, 11], behind: [-6.6, -4], villager: [1.7, 1.2] };

/** `range` and `power`: the lamp's, in mm and the Forge's own measure. `lamps: 0` takes it out. `shut`: the door is closed. */
export function garageAtNight({ minutes = 0, range = 20000, power = 60, lamps = 1, shut = false } = {}) {
  const mm = v => Math.round(v * 1000), [near, far, behind] = [garage.near, garage.far, garage.behind];
  const model = (name, ...poses) => { const m = furnitureModels[name](); return { model: m, hash: assetId(m), poses: poses.map(([x, z, yaw]) => ({ x, y: 100, z, yaw, scale: 100 })) }; };
  const crate = (x, y, z, yaw = 0) => ({ kind: "Crate", x, y, z, yaw, w: 700, h: 700, d: 700, channel: 0, burst: "Fire", mode: "Loop" });
  const track = { dx: 0, dy: 0, dz: 0, delay: 0, duration: 2500, ease: "Smooth", reverse: true };
  const grass = [];
  // Even rows moved a little, the same each time. None in the puddle, none under the garage.
  for (let i = 0, z = -600; z <= 13000; z += 560) for (let x = -8400; x <= 9000; x += 560, i++) {
    const px = x + (i * 7919) % 300, pz = z + (i * 104729) % 300;
    if (Math.hypot(px - 6800, pz - 3000) > 1900) grass.push({ kind: "grass", x: px, z: pz, scale: 110 });
  }
  return checked({
    seed: 17, terrain: { baseMm: 0, heightMm: 0 }, edits: [],
    studio: {
      surface: "natural", sky: 0xaed2ea, sun: 195, fill: 115, azimuth: 210, elevation: 50,
      atmosphere: { minutes, clouds: 12, scale: 65, speed: 0, haze: 8, shadows: true },
      wind: { heading: 0, strength: 0, gust: 0 },
      entities: [{ id: "main-entrance", kind: "spawn", x: -1500, z: 7500, yaw: 0 }],
      blocks: [{ type: "room", x: -3500, y: 100, z: -7000, w: 7000, d: 6000, h: 3000, thickness: 200, finish: "gray", cladding: "boards", tint: 0xb9b2a4, roof: true, roofStyle: "flat", doorWidth: 4200, doorHeight: 2700,
        skins: [{ on: "floor", finish: "gray", cladding: "stone", tint: 0x9a958c }, { on: "ceiling", finish: "gray", cladding: "boards", tint: 0xb9b2a4 }] }],
      lights: lamps ? [{ x: mm(garage.lamp[0]), y: mm(garage.lamp[1]), z: mm(garage.lamp[2]), color: 0xffc98a, power, range }] : [],
      effects: [
        { kind: "Gate", x: shut ? 0 : -1060, y: 100 + 1350, z: -1100, yaw: 0, w: shut ? 4180 : 2120, h: 2690, d: 100, channel: 1, burst: "Fire", mode: "Loop", track },
        crate(1150, 450, -2500, 12), crate(1100, 1150, -2520, 40), crate(-2700, 450, -5900),
      ],
      models: [model("table", [-2500, -3000, 90]), model("chair", [3300, 2300, 200])],
      cast: [{ id: 1, who: "villager", x: mm(garage.villager[0]), y: 0, z: mm(garage.villager[1]), turn: 200, size: 100, mode: "stay", ring: 1000 }],
      plants: [...[near, far, behind].map(([x, z], i) => ({ kind: "oak", x: mm(x), z: mm(z), scale: i === 1 ? 110 : 80 })),
        ...[[-4300, -5200], [-4400, -2600], [4400, -3200], [900, 6300], [3900, 6900]].map(([x, z]) => ({ kind: "fern", x, z, scale: 160 })), ...grass],
      marks: [{ kind: "pond", natural: true, depth: 500, radius: 1300, points: [[6700, 3000, -120], [7000, 3100, -120]] },
        { kind: "outcrop", radius: 1100, points: [[-1700, 2700, 0]], formation: { stone: "granite", rise: 800, density: 70, seed: 3 } }],
    },
  });
}
