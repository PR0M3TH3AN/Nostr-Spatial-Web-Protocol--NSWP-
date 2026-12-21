import { comparisonButton, defaults } from "./signs.js";
import { stressWorld } from "./stress.js";
import { assetId, type Pose } from "./studio-assets.js";
import { lantern } from "./studio-model.js";
import { LARGE_BOUNDS, normalize, type Stroke } from "./voxel/recipe.js";

// Keep Bellwater's original route as a reference. Beyond the village the
// caravan road crosses the eastern streaming boundary and ends at the watchtower.
export function stressWorld640() {
  const world = stressWorld(),
    s = world.studio!,
    marks = s.marks!;
  world.boundsMm = [...LARGE_BOUNDS];
  const m = (v: number) => Math.round(v * 1000);
  const add = (radius: number, points: number[][], profile?: Stroke["profile"]) => {
    world.edits.push({
      id: world.edits.length + 1,
      op: "add",
      radiusMm: m(radius),
      pointsMm: points.map(([x, y, z]) => [m(x), m(y), m(z)]),
      ...(profile ? { profile } : {}),
    });
  };
  // Profile-only outer ridges can use the height proxy at distance. Vary
  // their angle and crest, keeping the valley floor clear along the trail.
  // Retain the widest crests in the horizon mesh when their tiles unload.
  for (const [x, z] of [
    [-270, 226],
    [-161, 232],
    [-85, -225],
    [31, -288],
    [158, -157],
    [225, -238],
    [230, 145],
    [34, 227],
  ]) {
    add(
      16,
      [
        [x - 14, 4, z + 4],
        [x + 12, 5, z - 2],
      ],
      { curve: "round", core: 38, height: 2000, noise: 50, scale: 7600, form: "glacier" },
    );
    add(
      16,
      [
        [x - 12, 6, z + 3],
        [x + 9, 7, z - 1],
      ],
      { curve: "ridge", core: 20, height: 2000, noise: 66, scale: 5000, form: "arete" },
    );
  }
  let seed = 8143;
  const roll = (n: number) => Math.floor(n * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296));
  for (let u = -288; u <= 288; u += 64)
    for (let v = -288; v <= 288; v += 64) {
      if (Math.max(Math.abs(u), Math.abs(v)) < 160) continue;
      const x = u + roll(17) - 8,
        z = (u > 0 && Math.abs(v) === 32 ? Math.sign(v) * 49 : v) + roll(13) - 6;
      if (x > 225 && z < 0 && z > -70) continue;
      const dx = 8 + roll(5),
        dz = roll(15) - 7;
      add(
        8,
        [
          [x - dx, 4, z - dz],
          [x + dx, 5, z + dz],
        ],
        { curve: "round", core: 27, form: "mountain", height: 2000, noise: 58, scale: 6100 },
      );
      add(
        5.8,
        [
          [x - dx + 3, 5, z - dz],
          [x + dx - 1, 6, z + dz + 1],
        ],
        { curve: "ridge", core: 20, form: roll(2) ? "arete" : "crag", height: 1900, noise: 77, scale: 3700 },
      );
      if (roll(3) === 0)
        add(
          4.6,
          [
            [x - 4, 7, z],
            [x + 4, 7, z + 2],
          ],
          { curve: "round", core: 21, form: "cliff", height: 1750, noise: 65, scale: 2100 },
        );
    }
  // Tall, volumetric crags along the pass. The last cascade starts on
  // one side of the x=256 m seam and meets the pool on the other.
  for (const [x, z] of [
    [156, 16],
    [173, -34],
    [218, 10],
    [238, -32],
    [253, -53],
    [289, -14],
    [-180, 96],
    [-242, -127],
  ]) {
    add(6.8, [
      [x - 6, 3, z + 2],
      [x + 3, 6, z],
    ]);
    add(4.6, [
      [x - 1, 8, z],
      [x + 1, 11, z - 1],
    ]);
    add(
      5.2,
      [
        [x - 4, 12, z + 1],
        [x + 6, 12, z],
      ],
      { curve: "ridge", core: 32, form: "crag", height: 1800, noise: 78, scale: 2200 },
    );
  }
  marks.push(
    {
      kind: "pond",
      natural: true,
      radius: 5600,
      depth: 1700,
      points: [
        [257000, -37600, 3540],
        [264000, -35000, 3540],
      ],
    },
    {
      kind: "river",
      natural: true,
      radius: 1420,
      depth: 1100,
      falls: { style: "braid", rocks: 90, seed: 27 },
      points: [
        [253000, -53700, 13100],
        [254200, -49900, 9600],
        [256500, -45200, 4200],
        [258300, -38400, 3540],
      ],
    },
    {
      kind: "road",
      radius: 1500,
      road: { surface: "gravel", walk: 0, line: "None" },
      points: [
        [87000, 6100, 0],
        [103000, 5300, 0],
        [118000, 0, 0],
        [137000, 0, 0],
        [156000, -4600, 0],
        [182000, -15000, 0],
        [203000, -15000, 0],
        [224000, -9000, 0],
        [249000, -4000, 0],
        [271000, -4000, 0],
        [287000, 6000, 0],
        [296000, 12000, 0],
      ],
    },
    {
      kind: "road",
      radius: 850,
      road: { surface: "dirt", walk: 0, line: "None" },
      points: [
        [260000, -4000, 0],
        [258000, -16000, 0],
        [260000, -27200, 0],
      ],
    },
  );
  const model = lantern(),
    poses: Pose[] = [];
  // Centre a pair of inns along each stretch of cobblestone. The outer
  // buildings, lamps and route remain plain editable Studio elements.
  for (const [i, [x, z]] of [
    [128, 0],
    [192, -15],
    [260, -4],
    [296, 12],
  ].entries()) {
    add(
      8,
      [
        [x - 8, 4, z],
        [x + 8, 4, z],
      ],
      { curve: "level", core: 85, height: 1200, noise: 0, scale: 2000 },
    );
    marks.push({
      kind: "road",
      road: { surface: "cobble", line: "None", walk: 650 },
      radius: 1600,
      points: [
        [m(x - 9), m(z), 0],
        [m(x + 9), m(z), 0],
      ],
    });
    for (const sign of [-1, 1]) {
      const tower = i === 3 && sign < 0;
      for (const offset of i === 3 ? [4] : [-5, 5]) {
        const cx = x + offset;
        s.blocks.push({
          type: "room",
          x: m(cx - 3),
          z: m(z + (sign < 0 ? -9 : 4)),
          y: 4400,
          w: 6000,
          d: 5000,
          h: tower ? 9400 : offset > 0 ? 3900 : 3250,
          thickness: 200,
          finish: "gray",
          profile: tower ? "tower" : "timber",
          cladding: i % 2 ? "stone" : "boards",
          door: sign < 0 ? "+Z" : "-Z",
          tint: [0xebbb82, 0xb2b2ac, 0xbc6d45, 0xc8b898][i],
          trim: true,
          windows: true,
          roof: true,
          base: 1400,
          blend: 1600,
          steps: 400,
        });
        // Individual eave beams, window shutters, stone sills and chimney
        // caps exercise the regional building budget. All remain selectable.
        const roofY = tower ? 13800 : offset > 0 ? 8300 : 7650;
        const piece = (x0:number, z0:number, y:number, w:number, d:number, h:number, tint:number) =>
          s.blocks.push({type:"wall",x:x0,z:z0,y,w,d,h,thickness:100,finish:"gray",tint});
        const chimney = m(cx + 1.5);
        const flueZ = m(z + sign * 6);
        piece(chimney-95,flueZ-95,tower?15600:10550,810,810,160,0x51463f);
        piece(chimney+80,flueZ+80,tower?15760:10710,460,460,210,0x3c3834);
        for (const edge of [-1,1]) {
          const facadeX=m(cx+edge*3);
          const centerZ=m(z+sign*6.5);
          const left=facadeX+(edge<0?-150:90);
          const wood=i%2 ? 0x45534c : 0x673730;
          piece(left-20,centerZ-2450,roofY-345,100,4900,145,0x583f32);
          piece(left-50,centerZ-1040,5100,190,2080,130,0x7a6e5e);
          for(const side of [-1,1])piece(left-20,centerZ+(side<0?-1020:720),5230,100,300,1290,wood);
        }
        s.blocks.push({
          type: "wall",
          x: chimney,
          z: m(z + sign * 6),
          y: 4400,
          w: 620,
          h: tower ? 11200 : 6150,
          d: 620,
          thickness: 100,
          finish: "gray",
          tint: 0x6e5d54,
        });
      }
      const px = m(x + 1.1),
        pz = m(z + sign * 3);
      // Floor brushes supply a support plane, so the lantern sits on the post.
      s.blocks.push({
        type: "floor",
        x: px - 165,
        z: pz - 165,
        y: 3550,
        w: 330,
        h: 1680,
        d: 330,
        thickness: 110,
        finish: "gray",
        tint: 0x5a412d,
      });
      poses.push({ x: px, z: pz, y: 5230, scale: 130, yaw: i * 35 });
      if(i===0 || i===3 || sign===(i===1?1:-1))s.lights.push({ x: px, z: pz, y: 5460, color: 0xffba71, power: 8, range: 5650 });
    }
  }
  s.models = [{ hash: assetId(model), model, poses }];
  // Forest masks concentrate the high-detail ground cover along the
  // route. Mixed oak clearings and fir stands stress instance residency.
  for (const [x, z] of [
    [103, 24],
    [117, -22],
    [152, -25],
    [174, 5],
    [207, -37],
    [218, 20],
    [238, -24],
    [253, 18],
    [278, -29],
    [299, 34],
    [-242, -202],
    [-205, -36],
    [-278, 139],
    [-180, 227],
    [12, 242],
    [135, 211],
    [228, 132],
    [224, -219],
    [23, -178],
    [-86, -260],
  ]) {
    const pine = roll(2);
    marks.push({
      kind: "forest",
      radius: 8000 + roll(2400),
      scale: 90 + roll(30),
      fringe: 34,
      mix: pine ? [13, 58, 18, 24] : [44, 10, 9, 48],
      points: [
        [m(x - 10), m(z - 3), 0],
        [m(x + 12), m(z + 2), 0],
      ],
    });
  }
  for (const [x, z] of [
    [99, 5],
    [145, -2],
    [166, -9],
    [227, -8],
    [282, 3],
  ])
    for (const side of [-1, 1])
      marks.push({
        kind: "forest",
        radius: 2300,
        scale: 88,
        fringe: 42,
        mix: [0, 0, 10, 88],
        points: [
          [m(x - 5), m(z + side * 3.5), 0],
          [m(x + 5), m(z + side * 3.6), 0],
        ],
      });
  s.signs = [...(s.signs ?? []), {
    ...defaults, ...comparisonButton, id: "be1100000640", soil: true,
    x: 650, y: 1360, z: 2550, yaw: 337,
  }];
  return normalize(world);
}
