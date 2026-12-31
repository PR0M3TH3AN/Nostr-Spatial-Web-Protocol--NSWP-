import { rooms } from "./bunker.js";
import { highland } from "./geology.js";
import { fieldReader } from "./voxel/field.js";
import { normalize, WIDE_BOUNDS, type BrushProfile, type Recipe, type Stroke } from "./voxel/recipe.js";
import type { Block, Mark, Studio } from "./voxel/studio.js";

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

  // Banks of litter drift across the missing curb sections. Leave the
  // center of each tread clear and the road level under the whole group.
  stroke({op:"add",radiusMm:400,pointsMm:[[-990,-285,13500],[-895,-420,14200],[-1090,-760,15150]]});
  stroke({op:"add",radiusMm:440,pointsMm:[[1080,-550,14400],[875,-656,15100],[965,-850,15800]]});
  stroke({op:"add",radiusMm:380,pointsMm:[[-1080,-875,15600],[-790,-945,16300],[-945,-1170,17250]]});

  // Only replace the two old hills and four portal cuts. The tour also
  // has an excavation after those cuts, under the generator.
  const roomsEnd = 2 + rooms.length;
  for (const s of source.edits.slice(2, roomsEnd)) stroke(s);
  for (const s of source.edits.slice(roomsEnd + 4)) stroke(s);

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
  // Finish the rock in one level pass behind the concrete cap.
  stroke({ op:"dig", radiusMm:790, pointsMm:[[-3470,3880,8710],[8470,3880,8710]] });
  // Fines accumulating against the two wings, part buried under the slab.
  stroke({ op:"add", radiusMm:660, pointsMm:[[-3690,-360,10600],[-3650,-470,11800],[-3480,-410,13150],[-3830,-540,14000]] });
  stroke({ op:"add", radiusMm:820, pointsMm:[[8690,-560,10850],[8620,-470,12400],[8400,-590,13600],[8900,-365,14400]] });
  return edits;
}

// The two walls already cast at the mouth become the first lifts of
// the wings. Keep their slots in the plan and all room indices intact.
function approach(s: Studio, top: (x:number,z:number) => number) {
  const {blocks} = s;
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
  // One short flight. The bottom riser stands clear of the gravel.
  // Arrival uses bare soil for all eight feet, including the back row.
  const treads = [-12,-77,-171,-278,-396,-515,-636,-733];
  for (const [i,y] of treads.entries()) {
    const z = 13410 + i*445;
    const left = i===1 || i===6 ? -686 : -735;
    const right = i===3 ? 676 : 735;
    poured("floor",left,z,right-left,432,y-315,315,[0x908b80,0x9c988a,0x878578][i%3]);
    for (const side of [-1,1]) {
      if ((side<0 && (i===1 || i===6)) || (side>0 && i===3)) continue;
      const cap = y + (i===7 ? 98 : 113 + side*9);
      // A boot can step over a curb. A wall here blocks even a low step.
      poured("floor",side<0 ? -900 : 742,z,158,434,cap-440,440,0x777165);
    }
  }
  for (const [i,x,kind,angle,size] of [
    [0,-362,"Hairline",38,340], [2,375,"Split",109,320],
    [4,-246,"Scuff",55,355], [6,192,"Settling",210,330], [7,-461,"Damp",0,297],
  ] as const) s.decals!.push({kind,x,y:treads[i],z:13625+i*445,angle,size,normal:[0,1000,0],opacity:74});

  // The gate retains its downward spotlight. Hang its second, diffuse
  // light over the flight on a galvanized post. Never borrow an indoor
  // light from a layout which has already spent the yard's slot.
  const lamp = s.lights.find(l=>l.x===0 && l.z===8980);
  const housing = s.models!.find(a=>a.model.parts[0].name==="Housing")!;
  if (lamp) {
    const x=-1350, z=14700, y=Math.round(top(x,z));
    Object.assign(lamp,{x,y:1810,z,color:0xffdfad,power:19,range:10800});
    const steel = (x:number,y:number,z:number,w:number,d:number,h:number,tint:number) =>
      blocks.push({type:"wall",finish:"orange",thickness:100,x,y,z,w,d,h,tint});
    poured("wall",-1930,14520,350,360,-680,660,0x77776d);
    steel(-1815,-38,14640,120,120,2360,0x53594f);
    steel(-1825,2200,14625,880,150,112,0x626761);
    housing.poses.push({x,y,z,scale:118,yaw:0,liftMm:2150-y});
  }
}

// Cast the mouth on the apron, outside the sliding leaf and its steel frame.
function front(s: Studio) {
  const cast = (x:number, y:number, w:number, h:number, d:number, tint:number) =>
    s.blocks.push({type:"wall", x,y,z:8000,w,h,d, thickness:150, finish:"gray", cladding:"panels", tint});
  // Keep the button to the right of the return and the fitting under the hood.
  cast(-1000,0,150,2580,320,0xb4aa94);
  cast(850,0,150,2580,150,0xb4aa94); // See the switch even from the middle of the doorway.
  cast(-1270,2580,2540,380,630,0xc1b7a4);
  for (const x of [-2360,2470,7000]) {
    cast(x-340,0,680,1120,810,0x797970);
    cast(x-235,1120,470,2100,460,0xa9a694);
  }
  // Low sill and brow, clear of the guard's line of sight.
  cast(3980,1000,2040,170,290,0x989487);
  cast(3900,1750,2200,220,480,0xb2ab98);
  cast(-3500,3220,12000,960,420,0x999588);

  // Open rectangular gutter with two stop ends. The square downpipe
  // turns back under the cap to follow the wall, then out onto the apron.
  const steel = (x:number,y:number,z:number,w:number,h:number,d:number,tint:number) =>
    s.blocks.push({type:"wall", x,y,z,w,h,d, thickness:100, finish:"orange", tint});
  const zinc=0x65716c, seam=0x414a46;
  steel(7990,0,8000,260,240,450,seam);
  steel(8020,240,8000,200,2780,190,zinc);
  steel(8000,3020,8000,240,200,660,seam);
  steel(8020,3220,8440,200,640,190,zinc);
  steel(-3390,3860,8420,11770,110,360,seam);
  steel(-3290,3970,8680,11570,230,100,zinc);
  for (const x of [-3390,8280]) steel(x,3970,8420,100,255,420,seam);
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
  approach(s, top);
  front(s);
  // Keep the sun on the horizon and lift the light coming from open sky.
  s.fill = 178;
  const marks = s.marks ??= [];
  function paint(kind: Mark["kind"], radius: number, line: Line): Mark {
    const m: Mark = { kind, radius: mm(radius), points: line.map(([x,z]) => [mm(x), mm(z), Math.min(24000,Math.round(top(mm(x),mm(z))))]) };
    if (kind === "mineral") { m.facing = line.map(() => 2); m.softness = 78; }
    marks.push(m);
    return m;
  }
  paint("soil", 3.5, [[0,20],[0,30],[2,38]]);
  paint("road", 2.3, [[0,19.5],[0,35],[2,40],[12,50],[22,60]]).road = { surface:"gravel", walk:0, line:"None" };
  paint("soil", 1.25, [[22,-13.5],[23,-8],[21,8],[15,14],[8,17],[2.8,16]]);
  paint("mineral", .65, [[-5,13],[-4,16],[-6.1,18],[-6.8,24],[-4,28]]);
  paint("mineral", .55, [[8,14],[6,16],[4,20],[3.8,31]]);
  paint("rock", 2, [[-9,6],[-5,7],[-3,4],[6,3],[11,6]]);
  const stone = (radius:number, rise:number, density:number, line:Line) => {
    paint("outcrop",radius,line).formation = { stone:"slate", rise, density, seed:708+marks.length };
  };
  // Single dabs keep the large beds on the shelf, clear of its vertical
  // drop. Short, shallow flakes interlock with the rock behind them.
  stone(1.45, 60, 14, [[-3.65,7.34]]);
  stone(.86, 54, 14, [[1.8,7.68]]);
  stone(1.8, 59, 14, [[6.9,7.35]]);
  stone(.65, 96, 21, [[-3,12.5],[-3,13.9],[-3.6,14.5]]);
  stone(.93, 76, 27, [[7.9,13.8],[8.6,14.9],[10,15]]);
  stone(3.1, 58, 14, [[-9,5]]);
  stone(2.8, 64, 14, [[9.8,5.4]]);
  winter(marks);
  for (const side of [-1,1]) {
    const edge=paint("region",.94,[[side*1.05,13.6],[side*.98,15.3],[side*1.22,17.15]]);
    edge.set=1;
    edge.softness=49;
  }
  s.plants = [{kind:"treeB",x:-5980,z:14700,scale:79},{kind:"treeC",x:10900,z:18600,scale:66}];
  s.paint = { ...s.paint!, grass:[205,168,108], rock:[176,164,154], soil:[192,154,110],
    geology:{...highland, stone:"slate", soil:"gravel", accent:"mud", snow:23500, damp:54},
    regions:[{name:"Leaf drift", layers:[{material:"humus"},{material:"leaves",coverage:84,breakup:57}]}],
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
