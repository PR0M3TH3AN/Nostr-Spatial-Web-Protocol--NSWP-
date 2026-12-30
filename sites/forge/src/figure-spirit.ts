import type { Pattern } from "./figure-tools.js";
import type { Station } from "./mesh/loft.js";
import type { Mesh } from "./mesh/core.js";
import { bind } from "./mesh/weights.js";
import { skeleton } from "./figure-bind.js";

export function spiritBones() {
  const rig = skeleton(false).slice(0, 4);
  for (const [i, b] of rig.entries()) b.rest = { x: 0, y: 0.369, z: i === 3 ? -0.163 : 0 };
  return rig;
}
export function spiritWeights(m: Mesh) {
  return bind(
    m,
    4,
    [[2, [0, 177, 0], [0, 690, 0], 90]],
    [
      ["pin", {}, 2],
      ["ramp", { group: "smoke" }, 0, 2, [0, 144, 0], [0, 1, 0], 65],
    ],
  );
}
// Wick. Every turned section has its own editable vertical profile.
export function spirit(p: Pattern) {
  const { near, far } = p;
  const gold = 0xd9913e,
    leaf = 0xffce71,
    shade = 0x844026,
    green = 0x145360,
    rim = 0x278688,
    ink = 0x1b2938;
  function turn(n: number, rows: number[][], id: number, c: number, label?: string) {
    p.loft(
      1,
      n,
      rows.map(([y, r]) => [0, y, 0, r, r]),
      id,
      c,
      label,
    );
  }
  const n = p.count(24, 14, 8);
  turn(
    n,
    near
      ? [
          [143, 17],
          [157, 48],
          [173, 55],
          [186, 94],
          [210, 148],
          [228, 157],
          [239, 149],
        ]
      : [
          [145, 32],
          [199, 131],
          [231, 154],
        ],
    10,
    green,
    "bowl",
  );
  if (!far) {
    turn(
      n,
      [
        [150, 37],
        [157, 51],
        [169, 57],
      ],
      8,
      gold,
    );
    turn(
      n,
      [
        [204, 141],
        [211, 157],
        [220, 157],
      ],
      8,
      gold,
    );
    turn(
      n,
      [
        [227, 154],
        [235, 155],
        [239, 146],
      ],
      8,
      leaf,
    );
  }
  turn(
    n,
    near
      ? [
          [529, 174],
          [539, 193],
          [553, 187],
          [571, 155],
          [593, 127],
          [629, 91],
          [645, 84],
        ]
      : [
          [526, 180],
          [547, 191],
          [637, 80],
        ],
    10,
    green,
    "roof",
  );
  p.tint([0, 607, 128], 119, [1.28, 1.31, 1.24]);
  turn(
    n,
    [
      [518, 161],
      [530, 185],
      [538, 188],
    ],
    8,
    gold,
  );
  turn(
    p.count(16, 10, 6),
    near
      ? [
          [634, 89],
          [649, 91],
          [653, 56],
          [671, 54],
          [682, 38],
          [695, 21],
        ]
      : [
          [630, 89],
          [648, 80],
          [692, 22],
        ],
    8,
    gold,
    "cap",
  );
  if (near) {
    turn(
      n,
      [
        [540, 192],
        [546, 196],
        [550, 192],
      ],
      8,
      leaf,
    );
    turn(
      18,
      [
        [655, 56],
        [672, 58],
      ],
      10,
      rim,
    );
    turn(
      16,
      [
        [186, 100],
        [192, 119],
      ],
      8,
      shade,
    );
  }
  // Rounded top bail sunk into the finial at each end.
  const k = p.count(19, 13, 9);
  p.line(
    p.count(8, 6, 4),
    Array.from({ length: k }, (_, j) => {
      const a = (-0.91 + (j * 1.82) / (k - 1)) * Math.PI;
      return [54 * Math.sin(a), 741 + 61 * Math.cos(a), 0, 10, 11];
    }),
    8,
    gold,
    "bail",
  );
  for (let i = 0; i < 4; i++) {
    const sx = i & 1 ? -1 : 1,
      sz = i & 2 ? -1 : 1;
    p.loft(
      1,
      p.count(7, 6, 4),
      near
        ? [
            [sx * 99, 227, sz * 97, 21, 19],
            [sx * 107, 251, sz * 103, 16, 14],
            [sx * 123, 324, sz * 105, 9, 10],
            [sx * 129, 411, sz * 104, 9, 10],
            [sx * 125, 492, sz * 100, 13, 13],
            [sx * 114, 528, sz * 95, 26, 24],
          ]
        : [
            [sx * 104, 222, sz * 94, 17, 18],
            [sx * 127, 394, sz * 107, 11, 10],
            [sx * 115, 531, sz * 100, 21, 20],
          ],
      8,
      gold,
    );
    if (near)
      for (const y of [247, 498]) {
        const x = sx * (y === 247 ? 105 : 122);
        p.loft(
          1,
          8,
          [
            [x, y - 8, sz * 103, 16, 16],
            [x, y, sz * 103, 21, 21],
            [x, y + 9, sz * 103, 16, 16],
          ],
          8,
          leaf,
        );
      }
  }
  if (near)
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * i) / 6,
        x = Math.sin(a),
        z = Math.cos(a);
      p.line(
        5,
        [
          [x * 189, 550, z * 189, 6, 6],
          [x * 159, 571, z * 159, 5, 5],
          [x * 131, 593, z * 131, 5, 5],
          [x * 94, 629, z * 94, 4, 4],
          [x * 79, 642, z * 79, 2, 3],
        ],
        8,
        gold,
      );
      const u = Math.sin(a + Math.PI / 12),
        v = Math.cos(a + Math.PI / 12);
      p.loft(
        1,
        5,
        [
          [u * 175, 557, v * 175, 3, 4],
          [u * 154, 571, v * 154, 13, 12],
          [u * 126, 593, v * 126, 2, 2],
        ],
        10,
        rim,
      );
      p.loft(
        1,
        5,
        [
          [x * 101, 188, z * 101, 3, 3],
          [x * 125, 201, z * 125, 11, 12],
          [x * 145, 211, z * 145, 4, 5],
        ],
        8,
        gold,
      );
    }
  // Pair of repoussé wings, scalloped under the last feather.
  for (const s of [-1, 1]) {
    p.loft(
      1,
      p.count(8, 6, 4),
      [
        [s * 129, 214, 0, 18, 25],
        [s * 159, 347, 0, 12, 15],
        [s * 159, 400, 0, 15, 14],
        [s * 147, 530, 0, 20, 27],
      ],
      8,
      shade,
    );
    for (let i = 0; i < (far ? 1 : 3); i++) {
      const y = 400 - 35 * i,
        x = 281 - 28 * i;
      const rows: Station[] = [
        [s * 108, y - 24, 0, 19, 13],
        [s * 175, y, 1, 32, 18],
        [s * (x - 30), y + 34 - 14 * i, 6, 23, 12],
        [s * x, y + 76 - 20 * i, 16, 2, 2],
      ];
      p.loft(0, p.count(8, 6, 4), rows, 8, i === 0 ? leaf : gold);
      if (near) {
        p.loft(
          0,
          5,
          [
            [s * 136, y - 18, 17, 4, 4],
            [s * 179, y, 19, 16, 6],
            [s * (x - 32), y + 37 - 14 * i, 15, 10, 5],
            [s * (x - 8), y + 62 - 20 * i, 19, 1, 2],
          ],
          10,
          i === 0 ? rim : green,
        );
      }
    }
    if (!far) {
      p.loft(
        2,
        10,
        [
          [s * 165, 371, -27, 37, 45],
          [s * 165, 371, 22, 42, 50],
          [s * 165, 371, 33, 34, 40],
        ],
        8,
        gold,
      );
      p.loft(
        2,
        8,
        [
          [s * 165, 371, 30, 27, 32],
          [s * 165, 371, 45, 15, 19],
        ],
        10,
        rim,
      );
    }
  }
  // Backlight, held between the rear rods.
  if (!far) {
    p.loft(
      1,
      p.count(14, 8, 0),
      [
        [0, 227, -94, 102, 19],
        [0, 345, -100, 124, 24],
        [0, 450, -101, 127, 19],
        [0, 528, -96, 112, 15],
      ],
      10,
      0x206275,
      "reflector",
      0.54,
    );
    p.tint([0, 351, -121], 173, [1.5, 1.48, 1.4]);
    if (near) {
      for (const s of [-1, 1]) {
        p.line(
          6,
          [
            [0, 269, -115, 3, 4],
            [s * 69, 343, -124, 6, 6],
            [s * 78, 391, -124, 5, 6],
            [s * 50, 432, -122, 5, 6],
            [0, 477, -113, 3, 4],
          ],
          8,
          leaf,
        );
      }
      p.loft(
        1,
        8,
        [
          [0, 305, -119, 3, 3],
          [0, 367, -124, 40, 12],
          [0, 445, -114, 3, 3],
        ],
        8,
        gold,
      );
      p.loft(
        1,
        8,
        [
          [0, 337, -124, 2, 3],
          [0, 369, -133, 21, 9],
          [0, 412, -125, 2, 3],
        ],
        9,
        0x76e0ca,
      );
    }
  }
  // A flame visible straight through the gaps between the brass stays.
  p.loft(
    1,
    p.count(18, 12, 8),
    far
      ? [
          [0, 234, 0, 32, 31],
          [0, 351, 0, 117, 107],
          [0, 411, 1, 91, 80],
          [43, 520, 1, 6, 4],
        ]
      : [
          [0, 229, 0, 44, 39],
          [0, 262, 0, 75, 68],
          [0, 308, 6, 101, 94],
          [0, 357, 6, 111, 102],
          [-5, 397, 2, 99, 88],
          [-13, 440, 0, 77, 61],
          [5, 471, 0, 52, 39],
          [44, 501, 0, 28, 18],
          [42, 528, 0, 4, 4],
        ],
    9,
    0xff922c,
    "flame",
  );
  p.tint([0, 342, 100], 183, [1.1, 1.67, 2.8]);
  if (!far) {
    p.line(
      p.count(9, 6, 0),
      [
        [-72, 323, -11, 23, 31],
        [-102, 382, 0, 25, 24],
        [-103, 422, 6, 14, 13],
        [-80, 455, 6, 2, 2],
      ],
      9,
      0xffb648,
    );
    p.line(
      p.count(9, 6, 0),
      [
        [68, 334, -20, 29, 32],
        [94, 394, -18, 22, 24],
        [81, 443, -16, 13, 13],
        [89, 472, -7, 1, 2],
      ],
      9,
      0xffb648,
    );
  }
  for (const s of [-1, 1]) {
    p.do(["eye", [s * 42, 356, 100], far ? 18 : 15, 0x9a4e26, "round", p.tier], ["name", "eye" + s]);
    if (!far) {
      p.loft(
        0,
        6,
        [
          [s * 22, 381, 94, 2, 3],
          [s * 41, 389, 93, 5, 4],
          [s * 63, 381, 76, 1, 2],
        ],
        0,
        ink,
      );
      p.loft(
        2,
        7,
        [
          [s * 64, 329, 79, 18, 7],
          [s * 64, 329, 91, 13, 5],
        ],
        9,
        0xff6437,
      );
    }
  }
  if (!far)
    p.loft(
      0,
      6,
      [
        [-18, 326, 103, 2, 3],
        [-7, 319, 106, 4, 4],
        [7, 320, 106, 5, 5],
        [19, 328, 104, 1, 2],
      ],
      0,
      ink,
    );
  p.loft(
    1,
    p.count(10, 6, 4),
    Array.from({ length: p.count(17, 11, 7) }, (_, i) => {
      const t = i / p.count(16, 10, 6),
        a = t * 2.48 * Math.PI;
      return [-35 * Math.sin(a), 155 - 145 * t, 17 * Math.cos(a) - 5, 2 + 16 * (1 - t * t), 3 + 23 * (1 - t)];
    }),
    9,
    0x68c7c1,
  );
  p.do(["collect", "smoke"]);
  if (!far) {
    p.line(
      6,
      [
        [0, 154, 11, 7, 8],
        [4, 119, 18, 7, 11],
        [34, 88, 12, 6, 9],
        [26, 62, 9, 1, 2],
      ],
      9,
      0xf8c352,
    );
    p.do(["collect", "smoke"]);
  }
}
