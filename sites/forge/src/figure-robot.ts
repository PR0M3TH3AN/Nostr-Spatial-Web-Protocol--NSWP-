import type { Pattern } from "./figure-tools.js";
import type { Station } from "./mesh/loft.js";
import type { Mesh } from "./mesh/core.js";
import { bind, type WeightStep } from "./mesh/weights.js";
import { skeleton } from "./figure-bind.js";

export function robotBones() {
  const bones = skeleton(false).slice(0, 16);
  function joint(i: number, x: number, y: number, z: number) {
    bones[i].rest = { x: x / 1000, y: y / 1000, z: z / 1000 };
  }
  joint(0, 0, 482, 0);
  joint(1, 0, 676, 0);
  joint(2, 0, 966, 0);
  joint(3, 0, 520, -165);
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1,
      k = 4 + i * 3;
    joint(k, 146 * s, 463, 0);
    joint(k + 1, 159 * s, 276, 24);
    joint(k + 2, 167 * s, 95, -9);
    joint(k + 6, 347 * s, 844, 0);
    joint(k + 7, 399 * s, 614, 4);
    joint(k + 8, 411 * s, 385, 27);
  }
  return bones;
}
export function robotWeights(m: Mesh) {
  const edits: WeightStep[] = [];
  for (const [name] of m.groups)
    if (name.startsWith("plate")) edits.push(["pin", { group: name }, Number(name.slice(5))]);
  return bind(m, 16, [[0, [0, 411, 0], [0, 497, 0], 120]], edits);
}
export function robot(p: Pattern) {
  const { near, far } = p;
  const iron = 0x283242,
    rubber = 0x19222c,
    red = 0xa6372b,
    orange = 0xda592c,
    edge = 0xffab59,
    brass = 0xcd813c,
    buff = 0xedd4a0,
    ice = 0x72f5ef,
    patina = 0x29616d;
  let pin = 0;
  const plate = (axis: 0 | 1 | 2 | "rail", n: number, rows: Station[], c: number, power = 0.56) => {
    if (!n) return;
    p.loft(axis, n, rows, c === ice ? 9 : c === brass || c === edge ? 8 : 10, c, undefined, power);
    p.do(["collect", "plate" + pin]);
  };
  const n = p.count(16, 10, 6),
    d = p.count(12, 8, 4);
  const stack = (x: number, z: number, rows: number[][], c: number, sides = n, shape = 0.56) =>
    plate(
      1,
      sides,
      rows.map(([y, w, b = w]) => [x, y, z, w, b]),
      c,
      shape,
    );
  const disc = (x: number, y: number, z: number, r: number, c: number, depth = 12, sides = d) => {
    plate(
      2,
      sides,
      [
        [x, y, z, r, r],
        [x, y, z + depth, r * 0.87, r * 0.87],
      ],
      c,
      1,
    );
  };
  stack(
    0,
    0,
    [
      [390, 148, 107],
      [428, 233, 134],
      [507, 238, 129],
      [541, 200, 112],
    ],
    iron,
  );
  if (!far)
    stack(
      0,
      0,
      [
        [472, 234, 140],
        [508, 245, 141],
      ],
      brass,
    );
  stack(
    0,
    0,
    [
      [517, 159, 111],
      [626, 164, 119],
    ],
    rubber,
    d,
  );
  if (near)
    for (let i = 0; i < 3; i++)
      stack(
        0,
        0,
        [
          [525 + i * 28, 184, 133],
          [540 + i * 28, 184, 133],
        ],
        patina,
      );
  pin = 1;
  stack(
    0,
    -7,
    near
      ? [
          [588, 198, 142],
          [611, 234, 172],
          [720, 254, 188],
          [823, 275, 182],
          [870, 251, 167],
          [900, 204, 135],
        ]
      : [
          [592, 218, 159],
          [812, 271, 182],
          [898, 221, 132],
        ],
    red,
  );
  p.tint([0, 638, 177], 226, [0.75, 0.77, 0.91]);
  if (!far) {
    stack(
      0,
      -7,
      [
        [586, 206, 149],
        [604, 234, 171],
        [616, 237, 174],
      ],
      brass,
    );
    stack(
      0,
      -7,
      [
        [807, 279, 189],
        [847, 272, 183],
        [869, 255, 174],
      ],
      orange,
    );
    disc(0, 746, 148, 108, iron, 39, 16);
    disc(0, 746, 181, 88, brass, 18, 16);
    disc(0, 746, 195, 70, buff, 8, 16);
    plate(
      0,
      5,
      [
        [-50, 712, 206, 2, 3],
        [0, 746, 207, 7, 5],
        [17, 760, 209, 5, 4],
      ],
      red,
    );
    if (near) {
      disc(0, 746, 205, 13, rubber);
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.58;
        disc(Math.sin(a) * 55, 746 + Math.cos(a) * 55, 202, 5, i === 3 ? orange : iron, 3, 5);
      }
      for (const s of [-1, 1]) {
        for (const y of [665, 704, 743, 782])
          plate(
            0,
            5,
            [
              [s * 116, y, 171, 9, 10],
              [s * 193, y, 159, 8, 12],
            ],
            rubber,
          );
        for (const y of [639, 824]) disc(s * 199, y, 145, 11, edge, 14, 6);
      }
      for (const y of [686, 728, 770, 812])
        plate(
          0,
          6,
          [
            [-151, y, -179, 12, 17],
            [0, y, -192, 15, 14],
            [151, y, -179, 12, 17],
          ],
          iron,
        );
      stack(
        -182,
        -124,
        [
          [835, 45],
          [954, 38],
          [967, 49],
          [985, 48],
        ],
        brass,
        10,
        1,
      );
      stack(
        -182,
        -124,
        [
          [982, 36],
          [988, 36],
        ],
        rubber,
        9,
        1,
      );
    }
  } else disc(0, 743, 154, 89, buff, 31);
  stack(
    0,
    0,
    [
      [874, 141, 116],
      [980, 131, 108],
    ],
    iron,
    d,
  );
  pin = 2;
  stack(
    0,
    0,
    near
      ? [
          [938, 136, 114],
          [960, 198, 142],
          [1002, 218, 158],
          [1139, 213, 153],
          [1184, 178, 138],
          [1201, 112, 94],
        ]
      : [
          [939, 165, 130],
          [1021, 221, 162],
          [1186, 184, 133],
        ],
    buff,
  );
  plate(
    2,
    n,
    [
      [0, 1065, 108, 201, 90],
      [0, 1065, 157, 193, 82],
      [0, 1065, 184, 168, 66],
    ],
    iron,
    0.63,
  );
  if (!far) {
    plate(
      2,
      n,
      [
        [0, 1065, 176, 169, 64],
        [0, 1065, 188, 158, 58],
      ],
      rubber,
    );
    stack(
      0,
      -1,
      [
        [1147, 221, 174],
        [1175, 220, 164],
        [1215, 136, 105],
      ],
      red,
    );
    plate(
      "rail",
      7,
      [
        [85, 1185, -42, 17, 16],
        [102, 1230, -48, 10, 11],
        [145, 1302, -62, 7, 7],
      ],
      iron,
    );
    stack(
      144,
      -62,
      [
        [1276, 15],
        [1309, 28],
        [1334, 15],
      ],
      ice,
      8,
      1,
    );
    if (near) {
      for (let j = -2; j <= 2; j++)
        plate(
          1,
          5,
          [
            [j * 23, 964, 150, 6, 9],
            [j * 23, 991, 164, 6, 8],
          ],
          iron,
        );
      plate(
        2,
        10,
        [
          [0, 1068, -154, 135, 56],
          [0, 1068, -141, 143, 70],
        ],
        patina,
      );
      for (let j = -2; j <= 2; j++)
        plate(
          1,
          6,
          [
            [j * 32, 1038, -155, 8, 8],
            [j * 32, 1098, -155, 8, 8],
          ],
          rubber,
        );
    }
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1,
      leg = 4 + i * 3,
      arm = leg + 6;
    pin = 2;
    plate(
      2,
      far ? d : n,
      [
        [s * 72, 1063, 184, 29, 46],
        [s * 72, 1063, 198, 20, 36],
      ],
      ice,
      0.86,
    );
    if (near) {
      plate(
        0,
        5,
        [
          [s * 26, 1106, 185, 2, 3],
          [s * 66, 1116, 187, 5, 5],
          [s * 117, 1109, 182, 2, 3],
        ],
        patina,
      );
      disc(s * 132, 1062, 184, 6, brass, 6, 6);
    }
    if (!far) {
      plate(
        0,
        d,
        [
          [s * 195, 1059, 0, 88, 70],
          [s * 238, 1059, 0, 75, 60],
          [s * 248, 1059, 0, 51, 40],
        ],
        brass,
        1,
      );
      plate(
        0,
        d,
        [
          [s * 243, 1059, 0, 47, 35],
          [s * 252, 1059, 0, 34, 31],
        ],
        patina,
        1,
      );
    }
    // Axle, outer washer and hex nut. Axles rotate with the distal shell.
    function axle(x: number, y: number, z: number, r: number) {
      plate(
        0,
        d,
        [
          [s * (x - r), y, z, r, r],
          [s * (x + r), y, z, r, r],
        ],
        iron,
        1,
      );
      if (far) return;
      plate(
        0,
        d,
        [
          [s * (x + r - 3), y, z, r * 0.78, r * 0.78],
          [s * (x + r + 11), y, z, r * 0.65, r * 0.65],
        ],
        brass,
        1,
      );
      if (near)
        plate(
          0,
          6,
          [
            [s * (x + r + 9), y, z, r * 0.43, r * 0.43],
            [s * (x + r + 18), y, z, r * 0.31, r * 0.31],
          ],
          rubber,
          1,
        );
    }
    pin = leg;
    stack(
      s * 151,
      8,
      [
        [273, 53],
        [367, 77, 80],
        [449, 85, 83],
      ],
      patina,
      d,
    );
    if (near) {
      stack(
        s * 151,
        77,
        [
          [312, 24],
          [412, 24],
        ],
        brass,
        8,
        1,
      );
      stack(
        s * 151,
        77,
        [
          [279, 15],
          [340, 15],
        ],
        buff,
        8,
        1,
      );
    }
    pin = leg + 1;
    axle(159, 276, 24, 68);
    stack(
      s * 164,
      -2,
      [
        [93, 72, 70],
        [136, 90, 87],
        [215, 89, 99],
      ],
      red,
      d,
    );
    if (!far) {
      stack(
        s * 164,
        -2,
        [
          [112, 91, 90],
          [143, 97, 94],
        ],
        brass,
        d,
      );
      disc(s * 159, 274, 84, 53, orange, 27);
      if (near) disc(s * 159, 274, 107, 17, buff, 9, 6);
    }
    pin = leg + 2;
    stack(
      s * 167,
      49,
      [
        [0, 109, 161],
        [40, 116, 171],
      ],
      rubber,
      d,
    );
    plate(
      1,
      n,
      [
        [s * 167, 30, 42, 108, 150],
        [s * 167, 76, 43, 108, 149],
        [s * 167, 119, 1, 97, 101],
      ],
      patina,
    );
    if (!far) {
      plate(
        1,
        d,
        [
          [s * 167, 37, 144, 109, 78],
          [s * 167, 75, 148, 109, 74],
          [s * 167, 96, 127, 104, 66],
        ],
        brass,
      );
      if (near) for (const dx of [-60, 60]) disc(s * 167 + dx, 55, 217, 8, edge, 9, 6);
    }
    if (near) {
      stack(
        s * 164,
        -2,
        [
          [199, 95, 104],
          [215, 95, 105],
        ],
        iron,
        d,
      );
      stack(
        s * 164,
        -2,
        [
          [197, 94, 101],
          [201, 94, 101],
        ],
        edge,
        d,
      );
      for (const dz of [-12, 44, 99])
        plate(
          0,
          5,
          [
            [s * 252, 60, dz, 7, 8],
            [s * 279, 60, dz, 6, 8],
          ],
          rubber,
        );
      for (const dx of [-61, 15, 36])
        plate(
          0,
          4,
          [
            [s * 167 + dx, 78, 218, 2, 3],
            [s * 167 + dx + 11, 74, 220, 3, 4],
          ],
          buff,
        );
    }
    pin = arm;
    plate(
      1,
      d,
      [
        [s * 400, 613, 4, 53, 49],
        [s * 356, 838, 0, 71, 67],
      ],
      iron,
    );
    stack(
      s * 341,
      0,
      [
        [760, 111, 111],
        [846, 120, 134],
        [909, 96, 110],
        [925, 61, 75],
      ],
      orange,
      n,
    );
    if (!far) {
      stack(
        s * 341,
        0,
        [
          [755, 116, 124],
          [778, 120, 126],
        ],
        brass,
        n,
      );
      if (near) {
        for (const dx of [-42, 42]) disc(s * 341 + dx, 823, 120, 10, buff, 12, 6);
        plate(
          1,
          8,
          [
            [s * 402, 628, 55, 14, 15],
            [s * 385, 713, 65, 14, 15],
          ],
          buff,
          1,
        );
        plate(
          1,
          8,
          [
            [s * 389, 679, 62, 22, 22],
            [s * 371, 783, 67, 24, 24],
          ],
          brass,
          1,
        );
      }
    }
    if (near) {
      stack(
        s * 341,
        0,
        [
          [837, 124, 137],
          [852, 124, 137],
        ],
        red,
        n,
      );
      for (const [dx, y] of [
        [-35, 775],
        [-26, 777],
        [34, 853],
      ])
        plate(
          0,
          4,
          [
            [s * 341 + dx, y, 124, 4, 4],
            [s * 341 + dx + 19, y + 5, 128, 1, 3],
          ],
          edge,
        );
      plate(
        0,
        8,
        [
          [s * 450, 842, 2, 63, 74],
          [s * 475, 842, 2, 59, 70],
        ],
        red,
        1,
      );
      plate(
        0,
        8,
        [
          [s * 470, 842, 2, 45, 51],
          [s * 484, 842, 2, 41, 47],
        ],
        brass,
        1,
      );
      plate(
        0,
        6,
        [
          [s * 482, 842, 2, 25, 33],
          [s * 492, 842, 2, 23, 29],
        ],
        iron,
        1,
      );
    }
    pin = arm + 1;
    axle(399, 614, 4, 64);
    plate(
      1,
      d,
      [
        [s * 411, 385, 23, 70, 77],
        [s * 407, 499, 9, 89, 96],
        [s * 405, 568, 6, 76, 83],
      ],
      buff,
    );
    if (!far) {
      stack(
        s * 411,
        23,
        [
          [373, 72, 77],
          [406, 83, 86],
          [425, 79, 84],
        ],
        red,
        d,
      );
      if (near)
        for (const y of [461, 494, 527])
          plate(
            0,
            6,
            [
              [s * 369, y, 102, 6, 8],
              [s * 444, y, 104, 6, 8],
            ],
            patina,
          );
    }
    pin = arm + 2;
    stack(
      s * 411,
      26,
      [
        [309, 58, 70],
        [365, 65, 70],
        [392, 48, 50],
      ],
      iron,
      d,
    );
    for (const side of [-1, 1]) {
      const x = s * 411;
      plate(
        1,
        d,
        [
          [x + side * 24, 222, 44, 14, 35],
          [x + side * 56, 263, 43, 19, 46],
          [x + side * 52, 326, 34, 22, 49],
        ],
        brass,
      );
      if (near) disc(x + side * 48, 317, 78, 14, rubber, 8, 6);
    }
  }
}
