import { Pattern } from "./figure-tools.js";
import { add, sub, mul, mix, type Mesh, type V } from "./mesh/core.js";
import type { Station } from "./mesh/loft.js";
import type { ChrBone } from "../../../packages/sdk/src/characters/rig.js";
import { bind, type WeightStep } from "./mesh/weights.js";

const midnight = 0x252339,
  shell = 0x373548,
  bronze = 0xad4e21,
  gold = 0xf09d37;
const legs = [
  // attachment, patella and tarsal contact, from the face towards the abdomen
  [
    [108, 238, 194],
    [296, 455, 374],
    [460, 22, 549],
  ],
  [
    [127, 236, 125],
    [406, 420, 203],
    [617, 22, 241],
  ],
  [
    [127, 228, 51],
    [420, 401, -74],
    [629, 22, -148],
  ],
  [
    [104, 239, -15],
    [342, 447, -302],
    [496, 22, -501],
  ],
] as [V, V, V][];
function chain(i: number) {
  return legs[i >> 1].map(([x, y, z]): V => [i % 2 ? x : -x, y, z]);
}
export function spiderBones() {
  const bones: ChrBone[] = [];
  function joint(name: string, parent: number, [x, y, z]: V) {
    bones.push({ name, parent, rest: { x: x / 1000, y: y / 1000, z: z / 1000 }, limit: 2.68 });
  }
  joint("pelvis", -1, [0, 239, 0]);
  joint("chest", 0, [0, 245, 80]);
  joint("head", 1, [0, 252, 147]);
  joint("tail", 0, [0, 276, -64]);
  for (let i = 0; i < 8; i++)
    chain(i).forEach((at, k) => {
      const j = bones.length;
      joint(["hip", "knee", "foot"][k] + i, k ? j - 1 : 0, at);
      bones[j].mirror = i % 2 ? j - 3 : j + 3;
    });
  joint("fang0", 2, [-42, 212, 249]);
  joint("fang1", 2, [42, 212, 249]);
  bones[28].mirror = 29;
  bones[29].mirror = 28;
  return bones;
}
export function spiderWeights(m: Mesh, bones: ChrBone[]) {
  const corrections: WeightStep[] = [];
  for (const group of m.groups.keys()) {
    if (!group.startsWith("@") && group !== "mask") continue;
    const name = group === "mask" ? "head" : group.slice(1).split("/")[0];
    corrections.push(["pin", { group }, bones.findIndex((b) => b.name === name)]);
  }
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = chain(i),
      hip = 4 + 3 * i;
    corrections.push(["ramp", { group: "@hip" + i + "/femur" }, 1, hip, a, sub(b, a), 46]);
    corrections.push(["ramp", { group: "@knee" + i + "/tibia" }, hip + 1, hip + 2, c, sub(c, b), 31]);
  }
  return bind(m, bones.length, [[0, [0, 0, 0], [0, 240, 0], 80]], corrections);
}

export function spider(p: Pattern) {
  const { near, far } = p;
  const rows = (a: Station[], mid: number[], low: number[]) => (near ? a : (far ? low : mid).map((i) => a[i]));
  const spike = (path: V[], radius: number, color: number, sides = 4) => {
    p.do(["hair", path, radius, color, 0.74, sides], ["collect", "@" + p.pin + "/hairs"]);
  };
  // Lower rim of the face rolls under the eye field.
  p.loft(
    2,
    p.count(14, 10, 6),
    rows(
      [
        [0, 249, 100, 90, 76],
        [0, 257, 156, 127, 99],
        [0, 255, 210, 128, 96],
        [0, 251, 243, 107, 80],
        [0, 247, 264, 73, 64],
        [0, 248, 271, 39, 42],
      ],
      [0, 1, 3, 5],
      [0, 2, 4],
    ),
    7,
    midnight,
    undefined,
    0.84,
  );
  p.tint([0, 321, 226], 110, [1.46, 1.34, 1.79]);
  for (const s of [-1, 1]) {
    p.do(["eye", [s * 38, 267, 266], 34, 0xb74a1f, "round", p.tier]);
    if (!far) {
      p.do(["eye", [s * 90, 260, 246], 20, 0xffaa3f, "round", p.near ? 1 : 2]);
      p.do(["eye", [s * 33, 319, 260], 15, 0xdb6418, "round", 1]);
      p.do(["eye", [s * 76, 308, 248], 13, 0xeb8621, "round", 1]);
      p.loft(
        0,
        p.count(6, 4, 0),
        [
          [s * 6, 275, 287, 3, 6],
          [s * 37, 292, 287, 8, 10],
          [s * 75, 302, 261, 7, 9],
          [s * 107, 297, 228, 2, 2],
        ],
        7,
        0x773428,
      );
    }
  }
  p.do(["select", {}], ["name", "mask"]);
  for (const s of [-1, 1]) {
    p.pin = "fang" + (s > 0 ? 1 : 0);
    p.loft(
      1,
      p.count(9, 6, 4),
      rows(
        [
          [s * 42, 238, 244, 19, 22],
          [s * 44, 215, 261, 35, 35],
          [s * 46, 180, 276, 34, 31],
          [s * 47, 158, 281, 23, 25],
          [s * 47, 151, 283, 12, 15],
        ],
        [0, 1, 2, 4],
        [0, 2, 4],
      ),
      7,
      0x542039,
    );
    p.tint([s * 42, 177, 302], 49, [1.7, 1.46, 1.34]);
    p.line(
      p.count(8, 5, 3),
      rows(
        [
          [s * 47, 165, 284, 16, 15],
          [s * 45, 148, 300, 15, 14],
          [s * 39, 126, 319, 13, 10],
          [s * 28, 103, 329, 7, 6],
          [s * 10, 86, 321, 0.8, 0.8],
        ],
        [0, 1, 2, 4],
        [0, 2, 4],
      ),
      0,
      0xf2cd8f,
    );
    if (near) {
      p.line(
        6,
        [
          [s * 42, 184, 291, 18, 22],
          [s * 44, 172, 292, 20, 26],
          [s * 45, 159, 291, 17, 22],
        ],
        7,
        0x813134,
      );
      for (const t of [-1, 1])
        spike(
          [
            [s * (44 + t * 11), 185, 300],
            [s * (45 + t * 19), 157, 322],
          ],
          5,
          0xb35930,
        );
    }
    if (!far) {
      p.pin = "head";
      p.line(
        p.count(7, 5, 0),
        [
          [s * 84, 226, 214, 17, 14],
          [s * 112, 203, 257, 24, 21],
          [s * 121, 181, 294, 18, 16],
          [s * 94, 152, 319, 10, 9],
          [s * 68, 164, 341, 2, 3],
        ],
        7,
        shell,
      );
      p.tint([s * 114, 181, 294], 41, [2.84, 1.56, 0.72]);
      if (near)
        for (let i = 0; i < 3; i++)
          spike(
            [
              [s * 102, 196 + i * 10, 259],
              [s * (131 + i * 4), 175 + i * 13, 277],
            ],
            4,
            0x886352,
            3,
          );
    }
  }
  p.pin = "chest";
  p.loft(
    2,
    p.count(16, 10, 6),
    rows(
      [
        [0, 261, -119, 52, 52],
        [0, 258, -78, 104, 73],
        [0, 251, -16, 144, 92],
        [0, 242, 51, 165, 105],
        [0, 248, 112, 162, 109],
        [0, 255, 154, 143, 101],
        [0, 261, 194, 110, 84],
      ],
      [0, 2, 3, 4, 6],
      [0, 3, 6],
    ),
    7,
    shell,
  );
  p.tint([0, 339, 41], 129, [1.34, 1.39, 1.82]);
  if (!far)
    for (const s of [-1, 1]) {
      p.line(
        p.count(6, 4, 0),
        [
          [s * 43, 319, -49, 4, 5],
          [s * 80, 332, 9, 21, 13],
          [s * 92, 331, 94, 23, 13],
          [s * 73, 341, 168, 17, 11],
          [s * 53, 343, 187, 2, 3],
        ],
        7,
        0x62443f,
      );
    }
  // A heavy droplet with a dark underside and a broken dorsal ladder.
  p.pin = "pelvis";
  p.loft(
    2,
    p.count(20, 12, 8),
    rows(
      [
        [0, 341, -472, 47, 39],
        [0, 353, -449, 96, 87],
        [0, 363, -403, 151, 137],
        [0, 367, -328, 193, 178],
        [0, 363, -251, 197, 186],
        [0, 351, -168, 168, 161],
        [0, 324, -105, 121, 123],
        [0, 286, -58, 71, 69],
        [0, 264, -38, 52, 38],
      ],
      [0, 2, 3, 4, 5, 6, 8],
      [0, 2, 4, 6, 8],
    ),
    7,
    0x32263a,
    "@pelvis/abdomen",
  );
  p.tint([0, 501, -302], 254, [1.33, 1.52, 1.7]);
  p.tint([0, 198, -291], 190, [0.47, 0.47, 0.57]);
  if (!far) {
    for (const s of [-1, 1]) {
      for (const [x, y, z, w] of [
        [109, 430, -421, 15],
        [150, 474, -338, 22],
        [154, 480, -259, 26],
        [131, 456, -177, 23],
        [89, 405, -101, 14],
      ]) {
        p.do(
          [
            "inlay",
            "@pelvis/abdomen",
            [
              [s * 5, y + 69, z - 13],
              [s * x * 0.35, y + 70, z - 1],
              [s * x * 0.68, y + 51, z + 12],
              [s * x * 0.92, y + 21, z + 26],
              [s * x * 1.14, y - 21, z + 31],
              [s * x * 1.22, y - 65, z + 29],
            ],
            w,
            z === -259 ? gold : 0xd97228,
            "fur",
          ],
          ["collect", "@pelvis/marks"],
        );
      }
      p.line(
        p.count(7, 4, 0),
        [
          [s * 37, 327, -435, 16, 15],
          [s * 46, 294, -463, 23, 18],
          [s * 41, 270, -485, 12, 10],
          [s * 36, 257, -504, 4, 5],
        ],
        7,
        midnight,
      );
      if (near)
        p.line(
          6,
          [
            [s * 17, 320, -452, 12, 12],
            [s * 20, 301, -491, 9, 9],
            [s * 19, 286, -501, 3, 4],
          ],
          7,
          0x754834,
        );
    }
  }
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = chain(i),
      s = i % 2 ? 1 : -1;
    p.pin = "hip" + i;
    const station = (q: V, r: number, h = r): Station => [...q, r, h];
    const along = (u: V, v: V, t: number, r: number, h = r) => station(mix(u, v, t), r, h);
    p.line(
      p.count(8, 5, 4),
      rows(
        [
          along(a, b, -0.09, 24),
          along(a, b, 0.03, 41, 36),
          along(a, b, 0.15, 46, 40),
          along(a, b, 0.22, 34, 31),
          along(a, b, 0.44, 38, 33),
          along(a, b, 0.74, 29, 26),
          along(a, b, 0.86, 25),
          along(a, b, 0.91, 31),
          along(a, b, 1, 35),
          along(a, b, 1.068, 17),
        ],
        [0, 2, 4, 6, 8, 9],
        [0, 4, 8],
      ),
      7,
      0x443041,
      "@hip" + i + "/femur",
    );
    p.tint(b, 90, [3.47, 2.39, 0.66]);
    p.tint(a, 89, [1.93, 1.33, 0.93]);
    if (near) {
      spike([add(b, [-s * 30, 18, 0]), add(b, [-s * 6, 35, 0]), add(b, [s * 21, 56, 0])], 13, 0x9e4626, 5);
    }
    p.pin = "knee" + i;
    const tibia = (t: number, r: number) =>
      station(add(mix(b, c, t), [s * 21 * Math.sin(t * Math.PI), 0, 0]), r, r * 0.89);
    p.line(
      p.count(7, 5, 3),
      rows(
        [
          tibia(-0.04, 15),
          tibia(0, 31),
          tibia(0.09, 35),
          tibia(0.16, 27),
          tibia(0.24, 24),
          tibia(0.47, 21),
          tibia(0.58, 18),
          tibia(0.63, 23),
          tibia(0.72, 16),
          tibia(0.93, 11),
          tibia(1, 9),
        ],
        [0, 2, 4, 6, 7, 10],
        [0, 2, 7, 10],
      ),
      7,
      0x392c3c,
      "@knee" + i + "/tibia",
    );
    p.tint(b, 96, [3.8, 2.81, 0.69]);
    p.tint(mix(b, c, 0.63), 77, [2.6, 1.9, 1.04]);
    if (near) spike([add(mix(b, c, 0.55), [s * 30, 7, 0]), add(mix(b, c, 0.67), [s * 57, 9, 0])], 9, 0xbb6632, 4);
    if (near) {
      for (let j = 0; j < 6; j++) {
        const t = 0.16 + 0.093 * j;
        const q = add(mix(b, c, t), [s * (21 * Math.sin(t * Math.PI) + 14), 0, (j % 2 ? 1 : -1) * 6]);
        spike([q, add(q, [s * (36 - j * 2), -35 - j * 2, (j % 2 ? 1 : -1) * 26])], 6 - j * 0.38, midnight, 3);
      }
      p.pin = "hip" + i;
      for (let j = 0; j < 3; j++) {
        const q = add(mix(a, b, 0.32 + 0.115 * j), [-s * 10, 22, 0]);
        spike([q, add(q, [-s * 17, 39 - j * 2, j % 2 ? 21 : -21])], 6.5, 0x533742, 3);
      }
    }
    p.pin = "foot" + i;
    p.loft(
      1,
      p.count(6, 4, 3),
      rows(
        [
          [c[0] + s * 9, 0, c[2] + 7, 12, 18],
          [c[0] + s * 7, 6, c[2] + 5, 16, 23],
          [c[0], 20, c[2], 15, 17],
          [c[0], 32, c[2], 9, 11],
        ],
        [0, 2, 3],
        [0, 3],
      ),
      7,
      midnight,
    );
    if (near)
      for (const t of [-1, 1])
        p.line(
          4,
          [
            [c[0] + t * 7, 10, c[2] + 11, 6, 7],
            [c[0] + t * 10, 2, c[2] + 34, 1.2, 1.2],
          ],
          0,
          0xaf8058,
        );
  }
}
