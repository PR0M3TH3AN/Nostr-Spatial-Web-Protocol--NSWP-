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
  return { part, box, round, glaze: (layer: Model["glaze"]) => { m.glaze = layer; }, group: () => { group = m.next++; } };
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
    box("Firelight", "Embers", 0, 0, 486, 269, 314, 204, 10);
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

// A bent wire loop in the XY plane. The wall of the wire and its path
// have independent resolutions, keeping the small handles inexpensive.
function loop(n: number, sides: number, thickness: number): Op {
  const points: number[] = [], faces: number[] = [];
  for (let i=0;i<n;i++) for (let j=0;j<sides;j++) {
    const a = i*2*Math.PI/n, b = j*2*Math.PI/sides;
    const r = 500 - thickness*(1-Math.cos(b));
    points.push(Math.round(r*Math.cos(a)), Math.round(r*Math.sin(a)), Math.round(500*Math.sin(b)));
    const next = (i+1)%n, k = (j+1)%sides;
    faces.push(i*sides+j, next*sides+j, next*sides+k, i*sides+k);
  }
  return ["Mesh",n*sides,...points,...faces];
}

export function lamp() {
  return make(({ box, round, part, group }) => {
    part("Foot", "Old brass", "Box", 0, 4, 0, 142, 8, 142).edits = [turned(32, [
      [-500, 4], [-500, 500], [500, 460],
    ])];
    part("Oil reservoir", "Old brass", "Box", 0, 42, 0, 148, 72, 148).edits = [turned(32, [
      [-500, 454], [-445, 500], [-362, 435],
      [-50, 435], [138, 463], [270, 422], [500, 194],
    ])];
    round("Wick seat", "Old brass", 0, 85, 0, 63, 18);
    round("Burner", "Old brass", 0, 98, 0, 76, 10);
    box("Wick", "Old brass", 0, 0, 107, 0, 10, 10, 10);
    part("Flame", "Amber", "Box", 0, 145, 0, 32, 68, 32).edits = [turned(8, [
      [-500, 170], [-390, 420], [-220, 500], [120, 274], [500, 14],
    ])];
    group();
    part("Chimney", "Glass", "Box", 0, 206, 0, 114, 210, 114).edits = [turned(20, [
      [-500, 288], [-432, 394], [-348, 477], [-240, 500], [-136, 468],
      [-34, 372], [103, 261], [430, 241], [500, 269], [500, 237],
    ])];
    group();
    part("Finger loop", "Old brass", "Box", -85, 62, 0, 73, 79, 7).edits = [loop(22,5,39)];
    box("Loop tab", "Old brass", 2, -43, 73, 0, 30, 9, 14);
    box("Wick spindle", "Old brass", 1, 36, 86, 0, 34, 6, 6);
    box("Thumb wheel", "Old brass", 3, 53, 86, 0, 8, 25, 22);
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

// Join two grids of editable quads along all four seams.
function sewn(p: Part, n: number, rows: number, sample: (i: number, j: number, outer: boolean) => number[]) {
  const points: number[] = [], faces: number[] = [], count = n * rows;
  const seam = (a: number,b: number) => faces.push(b,a,count+a,count+b);
  for (const outer of [false,true]) for (let j=0;j<rows;j++) for (let i=0;i<n;i++) {
    points.push(...sample(i,j,outer).map(Math.round));
    if (outer) continue;
    const k = j*n + i;
    if (i && j) faces.push(k-n-1,k-n,k,k-1, count+k-1,count+k,count+k-n,count+k-n-1);
    if (i && !j) seam(k-1,k);
    if (i && j === rows-1) seam(k,k-1);
    if (j && !i) seam(k,k-n);
    if (j && i === n-1) seam(k-n,k);
  }
  p.edits = [["Mesh",count*2,...points,...faces]];
}

function cushion(p: Part, puff: number, fold = false) {
  const xs = [-500,-450,-215,40,235,450,500];
  const zs = [-500,-232,54,296,500];
  sewn(p,xs.length,zs.length,(i,j,outer) => {
    const x = xs[i], z = zs[j], side = outer ? 1 : -1;
    const edge = Math.max(Math.abs(x), Math.abs(z)) / 500;
    const corner = (x*z/250000) ** 6;
    const crease = fold ? (62*Math.sin(i*3.5+j*.61) - 48*Math.cos(i*4-j*.56)) * (1-edge**4) : 0;
    const y = side * (500 - puff * edge**8 - 34 * corner) + (side > 0 ? crease : 0);
    return [x*(1-.065*corner), y, z*(1-.09*corner)];
  });
}

// A single continuous blanket. The rows run under the hem, up over
// the edge of the mattress and down the other side. Both ends hang free.
function blanket(p: Part) {
  // Outer Z, Y, then inner Z, Y, in thousandths of the stock.
  const half = [[497,-460,467,-455],[498,212,465,170],[485,380,451,243],
    [446,452,429,275],[325,459,325,278],[110,458,110,278]];
  const profile = [...half.map(([z,y,b,h]) => [-z,y,-b,h]), ...half.slice().reverse()];
  const xs = [-500,-461,-354,-189,43,252,446,500];
  sewn(p,xs.length,profile.length,(i,j,outer) => {
    const x = xs[i], row = profile[j];
    const end = j === 0 || j === profile.length-1;
    const drape = Math.sin(i*3.9+j*.28) + .5*Math.cos(i*2.3-j*.5);
    const z = row[outer ? 0 : 2], y = row[outer ? 1 : 3];
    return [x, y + (end ? 26 : outer ? 23 : 4)*drape, z + (Math.abs(z) > 455 ? 4*drape : 0)];
  });
}

function bedding({box,group}: ReturnType<typeof tools>, base: number) {
  group();
  cushion(box("Ticking", "Linen", 0, 0, base+70, 0, 1940, 140, 900), 155);
  blanket(box("Wool blanket", "Cloth", 0, 202, base+84, 0, 1540, 200, 972));
  cushion(box("Turned fold", "Cloth", 0, -478, base+186, 0, 212, 36, 961), 308, true);
  cushion(box("Pillow", "Linen", 0, -766, base+202, -24, 400, 142, 668), 401, true);
}

export function bed() {
  return make(stock => {
    const {box, group} = stock;
    box("Bed slats", "Walnut", 4, 0, 299, 0, 1960, 42, 924);
    for (const s of sides) {
      group();
      box("Side rail", "Oak", 5, 0, 265, 466*s, 1960, 134, 44);
      const x = 1008*s, h = s < 0 ? 885 : 503;
      for (const z of [-463,463]) {
        box("Post", "Walnut", 6, x, Math.floor(h/2), z, 68, h-1, 68);
        box("Post cap", "Oak", 7, x, h+7, z, 80, 22, 80);
      }
      box("End rail", "Oak", 4, x, 271, 0, 44, 140, 880);
      box("Top rail", "Walnut", 5, x, h-52, 0, 48, 86, 878);
      for (let i=-3;i<=3;i++) box("End slat", "Oak", 3, x, Math.floor((h+240)/2), 122*i, 28, h-420, 114);
    }
    bedding(stock,320);
  });
}

export function bookshelf() {
  return make(({box, round, part, group}) => {
    box("Case back", "Walnut", 3, 0, 854, -144, 922, 1660, 16);
    for (const s of sides) box("Case side", "Oak", 4, 464*s, 842, 0, 32, 1684, 306);
    box("Plinth", "Walnut", 4, 0, 39, 118, 902, 78, 30);
    box("Cornice", "Walnut", 6, 0, 1702, 0, 1000, 42, 348);
    for (let y=90;y<1680;y+=320) box("Shelf", "Oak", 3, 0, y, 9, 900, 26, 294);
    const covers = ["Cloth","Walnut","Oak"] as const;
    for (const [row,start,count] of [[0,-430,6],[1,28,8],[2,-433,7],[3,-433,4],[4,166,5]]) {
      group();
      let x = start;
      for (let i=0;i<count;i++) {
        const h = 185 + (i*37+row*19)%87, w = 30+(17*i+row)%22;
        const y = 103+320*row, z = 86-(i*13)%36;
        const cover = covers[(i+row)%3];
        box("Volume",cover,3,Math.floor(x+w/2),Math.floor(y+h/2),z-85,w,h,170);
        box("Gilt band","Linen",0,Math.floor(x+w/2),y+h-44,z,w-4,7,3);
        x+=w+2;
      }
    }
    group();
    for (let i=0;i<2;i++) {
      const x = 190+i*20, y = 743+i*51;
      box("Pages","Linen",2,x,y+26,7,234,42,171);
      for (const dy of [3,48]) box("Cover","Cloth",2,x,y+dy,7,242,6,178);
      box("Binding","Cloth",3,x-118,y+25,7,9,50,177);
    }
    group();
    round("Mug foot","Linen",99,1067,33,78,8);
    part("Stoneware","Linen","Box",99,1116,33,92,96,92).edits = [turned(16,[
      [-500,402],[-441,458],[465,500],[500,482],[493,439],[-414,393],
    ])];
    part("Mug handle","Linen","Ring",151,1117,33,47,68,11);
  });
}

export function trunk() {
  return make(({box,group}) => {
    box("Chest bottom","Walnut",4,0,55,0,876,40,452);
    for (const s of sides) for (const z of [-185,185])
      box("Bun foot","Walnut",10,s*382,20,z,80,40,72);
    for (let i=0;i<3;i++) box("Chest board","Oak",3,0,121+i*96,0,870,96,448);
    box("Lid rim","Walnut",4,0,381,0,888,40,458);
    for (let i=-2;i<=2;i++) box("Lid board","Oak",3,0,421,i*90,878,40,90);
    for (const s of sides) {
      group();
      const x = 301*s;
      box("Leather belt","Walnut",3,x,444,0,52,8,457);
      for (const z of [-227,227]) {
        box("Belt","Walnut",3,x,219,z,52,292,10);
        box("Lid strap","Walnut",3,x,405,z,52,82,12);
        for (const y of [107,331,409]) box("Stud","Old brass",2,x,y,z+Math.sign(z)*7,13,13,6);
      }
      for (const z of [-88,88]) box("Handle mount","Old brass",4,449*s,265,z,32,68,34);
      box("Lifting bar","Old brass",5,464*s,265,0,18,18,202);
    }
    group();
    box("Keep","Old brass",3,0,321,228,80,80,10);
    box("Hasp","Old brass",3,0,358,237,36,110,10);
    box("Keyhole","Walnut",1,0,318,243,8,20,4);
  });
}

export function bunk() {
  return make(stock => {
    const {box,group} = stock;
    for (const s of sides) for (const z of [-466,466]) {
      box("Bunk upright","Steel",6,s*1000,907,z,46,1766,46);
      box("Rubber shoe","Iron",4,s*1000,16,z,54,32,54);
      box("Tube plug","Iron",3,s*1000,1792,z,46,10,46);
    }
    for (const base of [295,1275]) {
      group();
      box("Spring tray","Iron",2,0,base-24,0,1960,48,920);
      for (const s of sides) {
        box("Frame rail","Steel",4,0,base-36,458*s,1960,74,32);
        for (const h of [-20,307,462])
          box("End bar","Steel",4,1000*s,base+h,0,34,32,900);
      }
      bedding(stock,base);
    }
    group();
    for (const x of [548,884]) box("Ladder stile","Steel",4,x,925,491,32,1360,36);
    for (let i=0;i<5;i++) box("Tread","Steel",4,716,276+264*i,491,310,29,35);
    for (const x of [-840,385]) box("Guard post","Steel",4,x,1420,465,29,380,30);
    for (const y of [1510,1590]) box("Guard rail","Steel",3,-235,y,465,1270,25,30);
  });
}

export function radio() {
  return make(({box,part,group,glaze}) => {
    glaze({ color: 0x34504d, rough: 56 });
    box("Radio case","Enamel",9,0,132,0,374,238,172);
    for (const x of [-138,138]) for (const z of [-59,59])
      box("Rubber pad","Iron",3,x,8,z,37,16,36);
    box("Front plate","Steel",3,0,131,87,350,208,8);
    box("Speaker felt","Iron",2,-74,127,92,173,172,6);
    for (let i=-6;i<=6;i++) box("Speaker grille","Steel",0,-74,127+12*i,97,176,5,7);
    group();
    box("Tuner","Iron",3,91,181,94,135,69,8);
    box("Dial","Linen",1,91,181,99,123,54,4);
    for (let i=0;i<13;i++) {
      const h = i%3 ? 8 : 16;
      box("Tick","Iron",0,37+i*9,199-h/2,101,2,h,2);
    }
    box("Needle","Iron",0,74,180,103,3,48,3);
    for (const x of [55,127]) {
      const knob = part("Knob","Iron","Box",x,90,108,47,47,36);
      // Turn the cylinder's axis towards the listener.
      const op = turned(12,[[-500,490],[370,500],[500,395],[500,4]]);
      if (op[0] === "Mesh") for (let i=3;i<2+3*op[1];i+=3)
        [op[i],op[i+1]] = [-Number(op[i+1]),op[i]];
      knob.edits = [op];
      box("Indicator","Linen",0,x,100,126,3,14,3);
    }
    group();
    for (const x of [-103,103]) box("Handle post","Steel",3,x,284,0,13,72,19);
    box("Carry handle","Iron",5,0,316,0,218,19,24);
  });
}

export function crate() {
  return make(({box,group}) => {
    for (const s of sides) box("Skid","Walnut",5,s*276,29,0,75,58,486);
    for (let i=0;i<4;i++) box("Packing board","Oak",3,0,105+98*i,0,784,98,475);
    for (let j=-2;j<=2;j++) box("Lid batten","Oak",3,0,461,j*96,790,26,96);
    for (const s of sides) {
      group();
      for (const t of sides) {
        box("Brace","Walnut",3,311*s,257,t*251,72,408,30);
        box("Band","Steel",2,311*s,266,t*268,25,428,7);
        for (const y of [98,404]) box("Nail","Iron",0,311*s,y,t*273,9,9,4);
      }
      box("Lid brace","Walnut",4,311*s,481,0,72,29,532);
      box("Top band","Steel",2,311*s,498,0,25,7,539);
      for (const z of [-85,85]) box("Cleat","Walnut",3,406*s,341,z,32,80,40);
      box("Grip","Walnut",5,428*s,363,0,26,36,218);
    }
    // Pair of stencilled "this way up" arrows.
    for (const x of [-34,34]) {
      box("Shaft","Iron",0,x,242,239,14,106,4);
      for (const s of sides) rake(box("Arrow","Iron",0,x+22*s,280,239,18,37,4),-22*s,0);
    }
    box("Line","Iron",0,0,174,239,156,11,4);
  });
}

// Turn a profile towards +Z for a clock face, end of a log or medallion.
function facing(n: number, profile: [number,number][]): Op {
  const op = turned(n,profile);
  if (op[0] === "Mesh") for (let i=3;i<2+3*op[1];i+=3)
    [op[i],op[i+1]] = [-Number(op[i+1]),op[i]];
  return op;
}

// Rotate the editable stock in the picture plane, around its centre.
function tilt(p: Part, angle: number) {
  const {points,faces} = cage("Box");
  const a = angle*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
  const {width:w,height:h} = p;
  p.width = Math.round(Math.abs(c)*w + Math.abs(s)*h);
  p.height = Math.round(Math.abs(s)*w + Math.abs(c)*h);
  const rotated = points.flatMap(([x,y,z]) =>
    [Math.round((x*c*w-y*s*h)/p.width), Math.round((y*c*h+x*s*w)/p.height), z]);
  p.edits = [["Mesh",points.length,...rotated,...faces.flat()]];
}

function rug() {
  return make(({box,group}) => {
    box("Wool runner","Cloth",4,0,6,0,1780,12,912);
    group();
    for (const s of sides) {
      box("Bound edge","Linen",0,s*830,12,0,32,4,820);
      box("Bound edge","Linen",0,0,12,s*394,1628,4,32);
      box("Pin stripe","Linen",0,0,12,s*350,1570,3,8);
      for (let j=-10;j<=10;j++)
        box("Tassel","Linen",0,s*909,4,j*42,46+((j+10)*7%13),6,13).yaw = (j+10)*3%9;
    }
    for (let j=-2;j<=2;j++) {
      group();
      const x = j*308, d = j === 0 ? 220 : 180;
      box("Diamond","Linen",0,x,13,0,d,4,d).yaw = 45;
      box("Diamond inset","Cloth",0,x,15,0,d-46,3,d-46).yaw = 45;
      box("Centre","Linen",0,x,17,0,63,3,63).yaw = 45;
    }
  });
}

function clock() {
  return make(({box,group}) => {
    const disc = (name:string,finish:Finish,z:number,d:number,h:number) =>
      box(name,finish,0,0,186,z,d,d,h);
    disc("Clock case","Walnut",0,372,52).edits = [facing(32,[[-500,4],[-500,462],[-331,500],[336,500],[500,470],[500,4]])];
    disc("Bezel","Old brass",26,340,9).edits = [facing(32,[[-500,500],[500,500],[500,458]])];
    disc("Dial","Porcelain",27,320,6).edits = [facing(32,[[-500,500],[500,500],[500,4]])];
    group();
    for (let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      const tick = box("Hour","Walnut",0,Math.round(133*Math.sin(a)),186+Math.round(133*Math.cos(a)),31,
        i%3 ? 8 : 13, i%3 ? 20 : 30, 3);
      tilt(tick,-i*30);
    }
    group();
    // Ten past ten, with the shorter hand a little past the ten.
    tilt(box("Hour hand","Walnut",0,-37,212,34,16,94,5),55);
    tilt(box("Minute hand","Walnut",0,48,214,39,11,115,5),-60);
    disc("Pivot","Old brass",36,25,24).edits = [facing(12,[[-500,500],[500,500],[500,4]])];
    box("Winding square","Walnut",1,0,186,0,12,12,48);
  });
}

function picture() {
  return make(({box,group}) => {
    box("Canvas","Linen",0,0,263,-4,706,490,18);
    for (const s of sides) {
      box("Frame","Walnut",3,0,263+s*250,0,748,26,40);
      box("Frame","Walnut",3,s*361,263,0,26,474,40);
      box("Slip","Oak",1,0,263+s*231,9,696,12,14);
      box("Slip","Oak",1,s*342,263,9,12,450,14);
    }
    group();
    // An original print of a low sun between two ridges over the lake.
    box("Sky","Cloth",0,0,263,6,572,348,4);
    box("Ochre sun","Oak",0,89,329,9,152,152,4).edits = [facing(28,[[-500,500],[500,500],[500,4]])];
    box("Water","Walnut",0,0,167,9,572,156,4);
    rake(box("Far ridge","Linen",0,-136,278,11,170,114,4),73,0);
    rake(box("Near ridge","Walnut",0,-201,264,14,148,92,4),106,0);
    rake(box("Headland","Linen",0,204,238,14,129,69,4),-82,0);
    for (const [i,w] of [182,134,164,90,58].entries())
      box("Reflection","Oak",0,87+((i*23)%35),211-22*i,13,w,7,5);
  });
}

function firewood() {
  return make(({box,group}) => {
    for (const s of sides) {
      box("Rack rail","Iron",3,s*151,16,0,28,32,346);
      box("Cross tie","Iron",0,0,37,s*122,484,20,24);
      for (const t of sides) box("Retainer","Iron",0,t*233,140,s*122,18,196,24);
    }
    for (let row=0;row<3;row++) {
      group();
      for (let i=0;i<4-row;i++) {
        const x = (2*i+row-3)*55, y = 101+row*94;
        const z = (row*19+i*23)%47-24, length = 320+(i*37+row*21)%45;
        const bark = box("Bark","Walnut",0,x,y,z,112,112,length);
        bark.edits = [facing(8,[[-500,459],[-476,500],[467,500],[500,456]])];
        for (const s of sides) {
          // Use the log’s full stock depth so the cap gets end grain.
          const cut = box("Cut end","Oak",0,x,y,z,103,103,length);
          cut.edits = [facing(8,[[500,500],[500,3]])];
          if (s<0) cut.yaw = 180;
        }
      }
    }
  });
}

function coat() {
  return make(({box,group}) => {
    const body = box("Coat","Cloth",0,0,440,0,478,880,142);
    const halfWidths = [222,414,398,369,399,461,500];
    sewn(body,9,7,(i,j,front) => {
      const u=(i-4)/4;
      const y=[500,432,320,102,-92,-295,-489][j];
      const fold = Math.sin(2.3*i+.19*j)*59*(.4+j/8);
      return [u*halfWidths[j],j===6 && i===4 ? -500 : y-9*Math.cos(i*2+j), (front?1:-1)*(410-193*u*u)+fold];
    });
    group();
    box("Peg rail","Oak",4,0,897,-96,616,66,32);
    box("Peg","Walnut",4,0,892,-27,29,28,119);
    box("Loop","Linen",2,0,881,15,18,52,10);
    for (const s of sides) {
      box("Spare peg","Walnut",4,s*254,898,-37,24,24,99);
      group();
      const sleeve = box("Sleeve","Cloth",0,212*s,539,9,98,573,127);
      sewn(sleeve,5,6,(i,j,front) => {
        const u=(i-2)/2;
        return [u*467+s*(j*131-348), 500-200*j-33*u*s, (front?1:-1)*(477-283*u*u)];
      });
      rake(box("Cuff","Cloth",6,s*240,266,10,105,57,132),-9*s,0);
      rake(box("Lapel","Linen",2,s*26,776,58,51,171,14),59*s,0);
    }
    group();
    for (const y of [659,554,449,344])
      box("Button","Walnut",0,0,y,56,20,20,35);
  });
}

function mug() {
  return make(({box,round,group,glaze}) => {
    glaze({color:0x264c59,rough:34});
    round("Plate foot","Porcelain",0,2,0,121,4);
    box("Supper plate","Porcelain",0,0,15,0,232,24,232).edits = [turned(24,[
      [-500,4],[-500,282],[368,500],[500,493],[27,314],[-264,4],
    ])];
    box("Blue edge","Enamel",0,0,25,0,233,6,233).edits = [turned(24,[
      [-500,487],[341,500],[500,485],[154,474],
    ])];
    group();
    box("Mug","Porcelain",0,0,61,0,98,100,98).edits = [turned(20,[
      [-500,4],[-500,428],[-443,467],[475,500],[408,452],[-430,425],[-431,4],
    ])];
    box("Blue lip","Enamel",0,0,109,0,102,8,102).edits = [turned(20,[
      [-500,469],[67,500],[500,466],[118,427],
    ])];
    box("Handle","Enamel",0,60,65,0,55,67,12).edits = [loop(14,5,77)];
  });
}

export const smallThings = {rug,clock,picture,firewood,coat,mug};
export const furnitureModels = { table, chair, stove, lamp, desk, locker, bed, bookshelf, trunk, bunk, radio, crate, ...smallThings };
export type Furniture = keyof typeof furnitureModels;
