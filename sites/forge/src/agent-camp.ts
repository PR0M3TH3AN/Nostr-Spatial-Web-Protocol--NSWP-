// Two small, editable Studio recipes for the rehearsal. Shared at every turn and scale.
// An uneven stone with a flat foot, wider at its shoulder. Each ring goes round the same way.
import { textures, type Noise } from "./environment.js";
import type { Model, Part } from "./studio-model.js";

const rings = [
  [-380,-500,-320, 340,-500,-370, 420,-500,275, -285,-500,410],
  [-500,30,-390, 305,-90,-500, 480,75,350, -410,12,500],
  [-275,310,-245, 166,500,-340, 338,430,184, -220,370,300],
];
const sides = [0,4].flatMap(i => [0,1,2,3].flatMap(j => {
  const a = i + j, b = i + (j + 1) % 4;
  return [a, a + 4, b + 4, b];
}));
export const stone: Model = {
  version: 1, next: 2, glaze: { color: 0x6a6057, pattern: "grain", mix: 36, rough: 92, shine: 2 },
  parts: [{ id: 1, name: "River stone", shape: "Box", finish: "Enamel", x: 0, y: 95, z: 0,
    width: 355, height: 190, depth: 260, yaw: 0,
    edits: [["Mesh", 12, ...rings.flat(), 0,1,2,3, ...sides, 11,10,9,8]] }],
};

const boards: Part[] = [];
function board(name: string, x: number, y: number, z: number, width: number, height: number, depth: number) {
  boards.push({ id: boards.length + 1, name, shape: "Box", finish: "Enamel", x, y, z, width, height, depth, yaw: 0 });
}
for (const side of [-1, 1]) {
  board("Split oak", 0, 421, side * 94, 600, 54, 176);
  board("Trestle", side * 209, 197, 0, 72, 394, 306);
}
board("Stretcher", 0, 124, 0, 536, 78, 52);
const grain: Noise = [textures.indexOf("wood"), 105, 17, 64, 16, 90, 28];
export const seat: Model = {
  version: 1, next: boards.length + 1, parts: boards,
  glaze: { color: 0x736856, rough: 92, shine: 3, bump: 27, layers: [
    { noise: grain, ramp: [[0,0x2f2923],[35,0x544e43],[58,0x928874],[100,0xbdb8a7]],
      bump: [grain,24,66], blend: "Normal", opacity: 100 },
    { noise: [7,120,22,80,9,0,21], ramp: [[0,0x3a3935],[100,0xd2cebf]], blend: "Overlay", opacity: 35 },
  ] },
};
