import { rooms } from "./bunker.js";
import { highland } from "./geology.js";
import { fieldReader } from "./voxel/field.js";
import { normalize, WIDE_BOUNDS, type BrushProfile, type Recipe, type Stroke } from "./voxel/recipe.js";
import type { Block, Mark } from "./voxel/studio.js";

type Line = [number, number][];
const mm = (m: number) => Math.round(m * 1000);

// The big brushes lift everything already on the map. Finish the entire
// valley before cutting the rooms, so even the lowest stair keeps its datum.
function valley(source: Recipe) {
  const edits: Stroke[] = [];
  function stroke(s: Omit<Stroke, "id">) {
    edits.push({ ...s, id: edits.length + 1 });
  }
  function sweep(radius: number, rise: number, core: number, line: Line,
    form?: BrushProfile["form"], noise = 0, pitchMm = 500) {
    stroke({ op: rise > 0 ? "add" : "dig", radiusMm: mm(radius),
      pointsMm: line.map(([x,z]) => [mm(x), 0, mm(z)]),
      profile: { curve: "round", core, height: mm(Math.abs(rise)), pitchMm, noise, scale: 6000, ...(form && { form }) } });
  }

  // A folded skyline with a low pass behind the bend in the approach.
  sweep(59, 43, 15, [[-100,81],[-88,10],[-120,-84],[-31,-101],[62,-86],[103,-32],[89,57],[28,109],[-74,124],[-100,81]], "mountain", 62, 2000);
  sweep(45, 34, 12, [[-95,-47],[-41,-72],[-19,-65],[55,-90],[108,-63]], "arete", 43, 2000);
  sweep(32, 25, 8, [[-66,-58],[-48,-16],[-52,23],[-34,53],[-46,81]], "mountain", 42, 1000);
  sweep(29, 19, 14, [[54,-40],[61,-9],[51,36],[60,56],[39,75]], "arete", 44, 1000);
  sweep(25, 12, 5, [[-12,89],[-4,66],[-8,52]], "terrace", 49, 1000);

  // Rock cover over the plan, then the spine, buttresses and a pair of
  // ravines which run out between the shelves above the portal.
  sweep(6.25, 5.65, 65, [[-8,3.75],[9,3.75],[9,-3],[-8,-3],[-6,-10],[11.4,-10],[11.4,-16],[-3,-16],
    [-3,-23],[13,-23],[6,-27]]);
  sweep(4, 2.2, 32, [[14,-17.5],[15,-20],[14,-24]], "terrace", 22);
  sweep(22, 13, 3, [[-31,-7],[-19,-18],[-5,-24],[2,-34],[19,-37]], "mountain", 38, 1000);
  sweep(14, 11, 5, [[-26,-4],[-17,-9],[-13,-16],[-4,-18],[3,-27]], "arete", 37);
  sweep(10, 6, 8, [[-19,3],[-9,-2],[-4,-9],[4,-8],[10,-17]], "terrace", 35);
  sweep(7, 4.3, 16, [[-14,5],[-6,1],[-4,-3],[1,-5],[6,.7],[10,-3]], "crag", 48);
  sweep(4, -1.65, 0, [[-13,-9],[-9,-4],[-11,2],[-9,6]], "fault", 30);
  sweep(3.25, -1.35, 0, [[-3,-12],[-1,-4],[2,1],[1,5]], "fault", 45);
  sweep(9, 4, 6, [[-21,-4],[-18,11],[-12,17]], "talus", 68);
  sweep(7, 3, 5, [[11,3],[13,9],[11,13]], "talus", 56);
  sweep(4, 2, 10, [[-6.8,7],[-5.7,10.5],[-7,13]], "talus", 55);
  // The east door opens onto a shoulder. Turn south, then descend
  // diagonally toward the yard, looking over the low end of the wing.
  sweep(10, 2.45, 18, [[25,-1],[21,6],[19,9]], undefined, 8);
  sweep(5, 1, 20, [[22,7],[17,12],[15,14]]);
  sweep(6, 1.5, 0, [[27,-16],[29,-12],[30,-3]], "talus", 45);

  // Road falls 84 cm in the five meters beyond the apron. Its western
  // verge is flat between two runs of the drain, wide enough for a van.
  sweep(13, -.84, 64, [[0,26],[1,38],[13,50],[24,62]]);
  sweep(2, -.31, 0, [[-5.3,13],[-4,16],[-6.1,18],[-6.8,24],[-4,28],[-3.6,34]]);
  sweep(2, -.26, 0, [[8,14],[6,16],[4,20],[3.8,31]]);
  sweep(3, .5, 0, [[-9,15],[-8,21],[-7,32]], "talus", 70);

  // Keep the original hollows, including the turns at the foot of both stairs.
  for (const s of source.edits.slice(2, 2 + rooms.length)) stroke(s);

  // Parallel drilling passes. The scallops between passes end *inside*
  // the poured concrete. Leave intact stone over the lintel.
  function notch(east: boolean, from: number, to: number, edge: number, depth: number, top: number) {
    const pointsMm: Stroke["pointsMm"] = [];
    for (let y = 350; y <= top; y += 500) {
      for (const d of [edge, depth]) {
        for (const a of pointsMm.length % 4 ? [to, from] : [from, to])
          pointsMm.push(east ? [d, y, a] : [a, y, d]);
      }
    }
    stroke({ op: "dig", radiusMm: 1250, pointsMm });
  }
  notch(false, -2350, 7350, 9090, 10800, 2850);
  notch(false, -2350, 7350, 11400, 11900, 1850);
  notch(true, -14350, -12650, 17620, 19000, 5850);
  // Square off the drill's two inside corners behind the return walls.
  for (const x of [-3040, 8040]) {
    stroke({ op:"dig", radiusMm:650, pointsMm:[
      [x,0,8450],[x,3130,8450],[x,3130,9050],[x,0,9050],
    ] });
  }
  // Break the drip edge at different heights along the lintel.
  stroke({ op:"dig", radiusMm:670, pointsMm:[
    [-3300,3500,8800],[-1500,3660,8780],[-350,3480,9010],[2650,3920,8770],
    [4800,3630,8970],[5800,3500,8850],[8040,3840,8710],
  ] });
  // Fines accumulating against the two wings, part buried under the slab.
  stroke({ op:"add", radiusMm:660, pointsMm:[[-3690,-360,10600],[-3650,-470,11800],[-3480,-410,13150],[-3830,-540,14000]] });
  stroke({ op:"add", radiusMm:820, pointsMm:[[8690,-560,10850],[8620,-470,12400],[8400,-590,13600],[8900,-365,14400]] });
  return edits;
}

// The two walls already cast at the mouth become the first lifts of
// the wings. Keep their slots in the plan and all room indices intact.
function approach(blocks: Block[], top: (x:number,z:number) => number) {
  const poured = (type: "wall"|"floor", x:number, z:number, w:number, d:number, y:number, h:number, tint:number) =>
    blocks.push({ type, finish: "gray", cladding: "panels", thickness: Math.min(300, w, d, h), x, z, w, d, y, h, tint });
  for (const left of [true, false]) {
    const x = left ? -3800 : 8500;
    const wing = blocks.findIndex(b => b.x === x && b.z === 8000 && b.type === "wall");
    blocks[wing] = { ...blocks[wing], d: 1430 };
    let z = 9430;
    for (const [d, height] of left ? [[1040,1520],[1360,780],[1570,390]] : [[1280,1790],[1930,1440],[1460,1170]]) {
      poured("wall", x, z, 300, d, -450, height+450, 0x797a74);
      z += d;
    }
  }
  // Two courses of frost-heaved concrete. Each slab bears into the
  // roadbed at its low end. Stagger the joints and leave a gravel gutter.
  for (const side of [-1, 1]) {
    let z = 13410;
    const lengths = side < 0 ? [1080,740,655,850,960,1830,2760,2380,3200] : [870,810,725,780,675,1420,2710,2900,3110];
    for (const [i,d] of lengths.entries()) {
      const edge = i === 6 ? 1610 : i >= 5 ? 2000 : 2150 + (i*97 % 135);
      const x = side < 0 ? -edge : 22;
      const crest = Math.max(top(side*1000,z), top(side*1000,z+d)) + (i%3)*9 + 38;
      poured("floor", x, z, edge-22, d-22, Math.round(crest)-360, 360, [0x706f67,0x77776e,0x656561][(i+side+1)%3]);
      z += d;
    }
  }
}

function winter(marks: Mark[]) {
  // The middle of each planting follows a shelf. Bare stems at the edge
  // let the skyline through. Keep the scree, both approaches and van free.
  const wood = (radius:number, scale:number, line:Line, low=false) => marks.push({
    kind: "forest", scale, radius: mm(radius), fringe: 35,
    points: line.map(([x,z]) => [mm(x),mm(z),0]),
    sow: { v:1, seed: 420+marks.length, gap:low?112:82, vary:33,
      plants:low ? [["plantA",65],["plantB",22]] : [["treeA",47],["treeB",39],["treeC",14]] },
  });
  wood(10,108,[[-34,-28],[-28,6],[-22,26],[-18,47]]);
  wood(8,95,[[34,-32],[36,-15],[34,5],[31,24],[21,36]]);
  wood(9,110,[[-16,75],[8,70],[19,82],[48,73]]);
  wood(6,88,[[-19,-34],[-7,-44],[21,-48]]);
  wood(4,72,[[-13,10],[-11,20],[-9,29]]);
  wood(4,81,[[14,22],[11,28],[12,36]]);
  wood(2.4,73,[[-7,12],[-8,20],[-7,31]],true);
  wood(2,62,[[11,13],[9,16],[6,22],[6,31]],true);
  wood(2,81,[[27,-9],[26,6],[24,13]],true);
  wood(1.3,48,[[-6,6],[-1,5],[6,5]],true);
}

/** Ordinary editable terrain, concrete, outcrops and forest brushes.
 * Apply once to the furnished Guard quarters before adding the lower rooms. */
export function guardLand(recipe: Recipe): Recipe {
  const world = normalize({ ...recipe, format: undefined, boundsMm: WIDE_BOUNDS, edits: valley(recipe) });
  const s = world.studio!, { top } = fieldReader(world);
  approach(s.blocks, top);
  const marks = s.marks ??= [];
  function paint(kind: Mark["kind"], radius: number, line: Line): Mark {
    const m: Mark = { kind, radius: mm(radius), points: line.map(([x,z]) => [mm(x), mm(z), Math.min(24000,Math.round(top(mm(x),mm(z))))]) };
    if (kind === "mineral") { m.facing = line.map(() => 2); m.softness = 78; }
    marks.push(m);
    return m;
  }
  paint("soil", 3.5, [[-.2,14],[0,30],[2,38]]);
  paint("road", 2.3, [[0,24],[0,35],[2,40],[12,50],[22,60]]).road = { surface:"gravel", walk:0, line:"None" };
  paint("soil", 1.25, [[22,-13.5],[23,-8],[21,8],[15,14],[8,17],[2,16]]);
  paint("mineral", .65, [[-5,13],[-4,16],[-6.1,18],[-6.8,24],[-4,28]]);
  paint("mineral", .55, [[8,14],[6,16],[4,20],[3.8,31]]);
  paint("rock", 2, [[-9,6],[-5,7],[-3,4],[6,3],[11,6]]);
  const stone = (radius:number, rise:number, density:number, line:Line) => {
    paint("outcrop",radius,line).formation = { stone:"slate", rise, density, seed:708+marks.length };
  };
  stone(1.45, 122, 24, [[-4,7.7],[-2.7,7.9],[-1,7.65]]);
  stone(.86, 71, 29, [[.75,8],[2.5,7.9],[4,8]]);
  stone(1.8, 104, 33, [[5,7.65],[7.2,7.8],[9,7.1]]);
  stone(.65, 96, 21, [[-3,12.5],[-3,13.9],[-3.6,14.5]]);
  stone(.93, 76, 27, [[7.9,13.8],[8.6,14.9],[10,15]]);
  stone(4, 163, 33, [[-17,8],[-11,6],[-6,2]]);
  stone(3.7, 131, 33, [[4,1],[11,3],[13,8]]);
  winter(marks);
  s.plants = [{kind:"treeB",x:-5980,z:14700,scale:79},{kind:"treeC",x:10900,z:18600,scale:66}];
  s.paint = { ...s.paint!, grass:[205,168,108], rock:[176,164,154], soil:[192,154,110],
    geology:{...highland, stone:"slate", soil:"gravel", accent:"mud", snow:23500, damp:54},
    layers:[
      {material:"needles"},
      {material:"straw", color:0x94805b, slope:[0,34], coverage:68, breakup:76},
      {material:"talus", slope:[23,90], slopeFade:11, breakup:60},
      {material:"slate", slope:[43,90], slopeFade:8, breakup:42},
      {material:"snow", slope:[0,54], height:[23500,384000], heightFade:2600, breakup:64},
    ],
    garden: { ...s.paint?.garden,
      treeA:{model:3, seed:89, height:123}, treeB:{model:1, bare:100, gnarled:24, seed:143, limbs:9},
      treeC:{model:0, height:73, bare:100, brokenTop:56, gnarled:42, seed:811},
      plantA:{model:143, variant:3, height:69, seed:341}, plantB:{model:1668, winterForm:4, height:106, seed:127},
    },
  };
  return normalize({ ...world, format: undefined });
}
