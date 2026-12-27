import { cage, type Op } from "./studio-cage.js";
import { Draft, type Model, type Part } from "./studio-model.js";

type Finish = Part["finish"];
type Size = [x: number, y: number, z: number, width: number, height: number, depth: number];
const sides = [-1, 1];

// Stock dimensions and centres in millimetres, floor at zero, front towards +Z.
// One Studio change per model. No render geometry or preview-only details.
function make(build: (stock: ReturnType<typeof tools>) => void) {
  const draft = new Draft();
  draft.change(m => {
    m.parts = [];
    m.next = 1;
    build(tools(m));
    return 0;
  });
  return draft.model;
}

function tools(m: Model) {
  let group = m.next++;
  function part(name: string, finish: Finish, shape: Part["shape"], x: number, y: number, z: number,
                width: number, height: number, depth: number, yaw = 0) {
    const p: Part = { id: m.next++, path: [group], name, shape, finish, x, y, z, width, height, depth, yaw };
    m.parts.push(p);
    return p;
  }
  function box(name: string, finish: Finish, bevel: number, ...size: Size) {
    const p = part(name, finish, "Box", ...size);
    if (bevel) p.edits = [["Chamfer", bevel, p.width, p.height, p.depth]];
    return p;
  }
  function round(name: string, finish: Finish, x: number, y: number, z: number, diameter: number, h: number) {
    return part(name, finish, "Cylinder", x, y, z, diameter, h, diameter);
  }
  return { part, box, round, group: () => { group = m.next++; } };
}

// A rake or splay is a selection of vertices moved together in the Studio.
function rake(p: Part, dx: number, dz: number, end = 1) {
  const ids = cage(p.shape, p.edits).points.flatMap(([, y], i) => y * end > 0 ? [i] : []);
  (p.edits ??= []).push(["Move", Math.round(dx * 1000 / p.width), 0, Math.round(dz * 1000 / p.depth), ...ids]);
}

export function table() {
  return make(({ box, round, group }) => {
    // Five pegged planks captured between breadboard ends.
    for (let i = -2; i <= 2; i++)
      box("Oak plank", "Oak", 3, 0, 730, i * 160, 1320, 40, 160);
    for (const s of sides) {
      box("Breadboard end", "Walnut", 3, 705 * s, 730, 0, 90, 40, 800);
      for (const z of [-312, 0, 312]) round("Oak peg", "Oak", 701 * s, 748, z, 15, 5);
    }
    for (const s of sides) {
      group();
      box("Apron", "Oak", 3, 0, 656, s * 318, 1180, 108, 32);
      box("Apron bead", "Walnut", 2, 0, 613, s * 335, 1180, 12, 10);
      box("End rail", "Oak", 3, 624 * s, 656, 0, 32, 108, 568);
      group();
      for (const t of sides) {
        const x = 624 * s, z = 318 * t;
        box("Shoulder", "Walnut", 4, x, 623, z, 74, 174, 74);
        box("Collar", "Oak", 3, x, 538, z, 80, 20, 80);
        box("Leg", "Walnut", 5, x, 291, z, 62, 478, 62);
        box("Foot", "Oak", 4, x, 28, z, 68, 56, 68);
      }
    }
  });
}

export function chair() {
  return make(({ box, group }) => {
    // Seat front sits proud of the frame. Stiles pass behind it.
    for (let i = 0; i < 4; i++) box("Seat board", "Oak", 4, 0, 431, 169 - 100 * i, 448, 38, 100);
    for (const s of sides) {
      box("Side rail", "Walnut", 2, 184 * s, 381, -12, 28, 62, 356);
      box("Seat rail", "Walnut", 3, 0, 381, s > 0 ? 177 : -196, 336, 62, 28);
    }
    for (const s of sides) {
      group();
      const x = 184 * s;
      rake(box("Front leg", "Walnut", 4, x, 206, 177, 42, 412, 42), s * 17, 23, -1);
      rake(box("Back leg", "Walnut", 4, x, 206, -202, 42, 412, 42), s * 17, -31, -1);
      box("Side stretcher", "Oak", 3, 195 * s, 162, -14, 24, 32, 408);
      // Back leans away by 56 mm over 502 mm of rise.
      rake(box("Stile", "Walnut", 4, x, 663, -202, 42, 502, 42), 0, -56);
    }
    group();
    box("Foot rail", "Oak", 3, 0, 124, 193, 392, 32, 24);
    box("Rear stretcher", "Oak", 3, 0, 124, -224, 392, 32, 24);
    rake(box("Crest rail", "Oak", 5, 0, 853, -245, 340, 92, 32), 0, -10);
    box("Lower back rail", "Oak", 3, 0, 546, -217, 340, 44, 30);
    for (const x of [-110, -55, 0, 55, 110])
      rake(box("Back spindle", "Walnut", 4, x, 687, -219, 26, 248, 21), 0, -28);
  });
}

export function stove() {
  return make(({ box, round, group }) => {
    box("Hearth stone", "Concrete", 7, 0, 18, 64, 824, 36, 840);
    for (const s of sides) for (const t of sides) {
      const x = s * 214, z = t * 177;
      rake(box("Splayed foot", "Iron", 5, x, 104, z, 50, 120, 50), s * 27, t * 24, -1);
      box("Shoe", "Iron", 4, x + s * 27, 44, z + t * 24, 78, 16, 76);
    }
    box("Base flange", "Iron", 7, 0, 171, 0, 588, 38, 500);
    box("Firebox", "Iron", 10, 0, 431, 0, 540, 492, 460);
    box("Top flange", "Iron", 6, 0, 686, 0, 600, 32, 520);
    round("Cooking ring", "Steel", 0, 704, 85, 256, 6);
    round("Hot plate", "Iron", 0, 709, 85, 230, 6);
    group();
    box("Door casting", "Steel", 9, 0, 485, 234, 450, 326, 32);
    box("Door", "Iron", 8, 0, 485, 252, 430, 306, 32);
    box("Firelight", "Amber", 4, 0, 486, 269, 314, 204, 10);
    for (const s of sides) {
      const y = 486 + s * 107;
      box("Window rail", "Iron", 3, 0, y, 275, 350, 22, 22);
      box("Window jamb", "Iron", 3, s * 164, 486, 275, 22, 198, 22);
      box("Hinge strap", "Iron", 3, -216, y, 258, 84, 34, 22);
      round("Hinge pin", "Steel", -242, y, 254, 26, 62);
    }
    for (const x of [-78, 0, 78]) box("Grate", "Iron", 2, x, 486, 278, 12, 198, 12);
    box("Latch spindle", "Steel", 3, 197, 510, 294, 24, 24, 64);
    box("Latch lever", "Steel", 4, 244, 510, 321, 112, 22, 20);
    box("Cool grip", "Iron", 8, 308, 510, 321, 106, 36, 36);
    group();
    box("Ash drawer", "Iron", 5, 0, 254, 238, 428, 98, 42);
    for (let i = -4; i <= 4; i++) box("Draft slot", "Steel", 2, i * 37, 253, 260, 14, 44, 6);
    box("Ash lip", "Iron", 5, 0, 195, 287, 502, 20, 124);
    group();
    round("Flue collar", "Steel", 0, 727, -130, 194, 54);
    round("Stovepipe", "Iron", 0, 1860, -130, 146, 2240);
    for (const y of [774, 1480, 2190, 2930]) round("Pipe seam", "Steel", 0, y, -130, 158, 24);
    round("Ceiling thimble", "Iron", 0, 2980, -130, 292, 40);
  });
}

// Studio's expanded Mesh operation, with a ring of editable quads at each
// change of diameter. Open neck, like a real lamp chimney. The burner seats it.
function turned(n: number, profile: [height: number, radius: number][]): Op {
  const points: number[] = [], faces: number[] = [];
  for (const [j, [y, r]] of profile.entries()) for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, k = n * j + i, next = n * j + (i + 1) % n;
    points.push(Math.round(r * Math.cos(a)), y, Math.round(r * Math.sin(a)));
    if (j) faces.push(k - n, k, next, next - n);
  }
  return ["Mesh", points.length / 3, ...points, ...faces];
}

export function lamp() {
  return make(({ box, round, part, group }) => {
    round("Foot", "Iron", 0, 4, 0, 142, 8);
    part("Oil reservoir", "Brass", "Box", 0, 42, 0, 148, 72, 148).edits = [turned(20, [
      [-500, 454], [-454, 500], [-398, 500], [-362, 435],
      [-50, 435], [138, 463], [270, 422], [500, 194],
    ])];
    round("Wick seat", "Iron", 0, 85, 0, 63, 18);
    round("Burner", "Brass", 0, 98, 0, 76, 10);
    group();
    part("Chimney", "Amber", "Box", 0, 206, 0, 114, 210, 114).edits = [turned(18, [
      [-500, 288], [-432, 394], [-348, 477], [-240, 500], [-136, 468],
      [-34, 372], [103, 261], [430, 241], [500, 269], [500, 237], [109, 224],
    ])];
    group();
    part("Finger loop", "Brass", "Ring", -85, 62, 0, 73, 79, 9);
    box("Loop tab", "Brass", 2, -43, 73, 0, 30, 9, 14);
    box("Wick spindle", "Iron", 1, 36, 86, 0, 34, 6, 6);
    box("Thumb wheel", "Brass", 3, 53, 86, 0, 8, 25, 22);
  });
}

export function desk() {
  return make(({ box, group }) => {
    box("Rolled edge", "Steel", 7, 0, 730, 0, 1440, 42, 720);
    box("Writing surface", "Painted steel", 3, 0, 755, 0, 1410, 10, 690);
    box("Modesty panel", "Painted steel", 4, 0, 476, -295, 1300, 438, 26);
    box("Top crossbar", "Iron", 3, 0, 675, 286, 1276, 72, 36);
    for (const s of sides) {
      group();
      const x = s * 638;
      for (const z of [-294, 294]) {
        box("Leveling foot", "Iron", 3, x, 10, z, 66, 20, 66);
        box("Folded leg", "Steel", 4, x, 365, z, 54, 696, 54);
      }
      box("End stretcher", "Painted steel", 3, x, 178, 0, 34, 52, 552);
    }
    group();
    box("Drawer case", "Painted steel", 5, 402, 424, 2, 400, 572, 598);
    box("Case reveal", "Iron", 2, 402, 424, 303, 378, 550, 10);
    box("Pencil drawer", "Painted steel", 4, -204, 664, 310, 758, 86, 30);
    for (const s of sides) box("Pull post", "Steel", 2, -204 + s * 68, 664, 341, 16, 16, 38);
    box("Pencil pull", "Steel", 4, -204, 664, 364, 152, 16, 16);
    for (const [y, h] of [[626, 132], [488, 132], [284, 264]]) {
      group();
      box("File front", "Painted steel", 4, 402, y, 316, 368, h, 22);
      box("Card frame", "Steel", 2, 402, y + h / 2 - 32, 330, 106, 38, 8);
      box("Index card", "Plaster", 0, 402, y + h / 2 - 32, 335, 94, 27, 3);
      for (const s of sides) box("Pull post", "Steel", 2, 402 + s * 68, y + h / 2 - 82, 345, 16, 18, 40);
      box("Pull", "Steel", 5, 402, y + h / 2 - 82, 368, 152, 20, 18);
    }
    // A shift log left at the far corner.
    group();
    box("Log cover", "Iron", 2, -416, 763, -112, 230, 6, 296).yaw = 351;
    box("Pages", "Plaster", 2, -416, 775, -112, 220, 18, 284).yaw = 351;
    box("Log cover", "Iron", 2, -416, 787, -112, 230, 6, 296).yaw = 351;
    box("Log label", "Plaster", 0, -409, 791, -154, 108, 2, 50).yaw = 351;
  });
}

export function locker() {
  return make(({ box, round, group }) => {
    box("Recessed plinth", "Iron", 4, 0, 47, -14, 414, 94, 470);
    box("Cabinet", "Painted steel", 5, 0, 944, -12, 454, 1710, 516);
    box("Top return", "Steel", 4, 0, 1807, 0, 464, 22, 552);
    box("Bottom return", "Rust", 3, 0, 98, 0, 458, 24, 546);
    box("Door reveal", "Iron", 2, 0, 952, 247, 420, 1666, 12);
    box("Door skin", "Painted steel", 4, 0, 952, 258, 404, 1650, 22);
    for (const y of [255, 952, 1649]) {
      box("Hinge leaf", "Steel", 1, -200, y, 268, 44, 60, 8);
      round("Hinge barrel", "Iron", -207, y, 273, 16, 76);
    }
    // Louver hoods stand off the door at the lower edge.
    for (const start of [232, 1448]) {
      group();
      for (let i = 0; i < 6; i++) {
        const y = start + i * 32;
        box("Vent opening", "Iron", 2, 0, y, 270, 254, 16, 6);
        rake(box("Louver", "Steel", 2, 0, y + 7, 281, 264, 14, 8), 0, -12);
      }
    }
    group();
    box("Name frame", "Rust", 2, 0, 1702, 272, 156, 62, 10);
    box("Name plate", "Steel", 1, 0, 1702, 278, 142, 48, 4);
    // Stamped number 11.
    for (const x of [-12, 12]) {
      box("Numeral", "Iron", 0, x, 1702, 281, 6, 30, 3);
      box("Numeral", "Iron", 0, x - 6, 1714, 281, 6, 6, 3);
    }
    group();
    box("Latch surround", "Steel", 4, 140, 1008, 274, 86, 270, 16);
    box("Latch recess", "Iron", 3, 140, 1008, 283, 68, 248, 8);
    for (const y of [946, 1098]) box("Pull return", "Steel", 3, 140, y, 308, 24, 22, 50);
    box("Pull", "Steel", 6, 140, 1022, 334, 24, 172, 24);
    box("Lock", "Steel", 4, 140, 908, 291, 32, 32, 12);
    box("Key slot", "Iron", 0, 140, 908, 298, 4, 16, 3);
  });
}

export const furnitureModels = { table, chair, stove, lamp, desk, locker };
export type Furniture = keyof typeof furnitureModels;
