// Recipes only. The same JSON commands can be edited or replayed at the desk.
import type { Command, Section } from "./edit.js";
import type { V } from "./core.js";

const one: V = [1, 1, 1];
function sections(...rows: [number, number, number, number, number?, number?, number?][]): Section[] {
  return rows.map(([t, x, y, z, sx = 1, sy = 1, sz = 1]) => [t, [x, y, z], [sx, sy, sz]]);
}

export function chair(): Command[] {
  const c: Command[] = [];
  const walnut = 0x81462d,
    cherry = 0xa65c32,
    edge = 0x542e24,
    brass = 0xe5ad60;
  function stock(name: string, centre: V, size: V, cuts: V, color = walnut, finish = "Walnut") {
    c.push(
      ["box", centre, size, cuts],
      ["name", name],
      ["paint", color, finish],
      ["crease", finish === "Leather" ? 0.05 : finish === "Brass" ? 0.08 : 0.52],
    );
  }
  // Long posts run all the way from the floor through the crest.
  for (const s of [-1, 1]) {
    stock("stile " + s, [196 * s, 481, -192], [49, 962, 49], [1, 10, 1]);
    c.push([
      "shape",
      1,
      sections(
        [0, 17 * s, 0, -53, 0.65, 1, 0.7],
        [0.33, 0, 0, -2, 0.86, 1, 0.9],
        [0.47, 0, 0, 0],
        [0.66, -6 * s, 0, -21, 0.86, 1, 0.85],
        [0.92, 0, 0, -79],
        [1, 5 * s, 0, -87, 1.07, 1, 1.07],
      ),
    ]);
    c.push(
      ["tint", [195 * s, 470, -192], 145, [0.65, 0.62, 0.68]],
      ["tint", [200 * s, 950, -265], 103, [1.32, 1.36, 1.22]],
    );
    stock("leg " + s, [196 * s, 214, 187], [52, 428, 52], [1, 6, 1]);
    c.push([
      "shape",
      1,
      sections(
        [0, 16 * s, 0, 17, 0.61, 1, 0.61],
        [0.38, 4 * s, 0, 2, 0.71, 1, 0.71],
        [0.76, 0, 0, 0],
        [1, 0, 0, 0],
      ),
    ]);
    c.push(
      ["tint", [208 * s, 4, 207], 149, [0.61, 0.57, 0.6]],
      ["tint", [196 * s, 355, 185], 100, [1.21, 1.19, 1.06]],
    );
    stock("side " + s, [196 * s, 387, -3], [31, 77, 370], [1, 2, 4]);
    c.push(["pull", [196 * s, 349, -3], 176, [0, 17, 0]]);
    stock("runner " + s, [202 * s, 171, -13], [22, 25, 396], [1, 2, 4], cherry);
    c.push(["pull", [202 * s, 171, -13], 208, [0, -17, 0]]);
  }
  stock("front rail", [0, 388, 186], [368, 75, 35], [6, 2, 1]);
  c.push(["pull", [0, 350, 186], 183, [0, 26, 0]]);
  stock("crossbar", [0, 156, -13], [396, 28, 23], [5, 2, 1]);
  stock("lower back", [0, 545, -204], [374, 54, 44], [6, 2, 1]);
  c.push(["pull", [0, 545, -204], 184, [0, -17, -19]]);
  stock("crest", [0, 891, -267], [395, 83, 46], [8, 3, 1], cherry);
  c.push(["pull", [0, 931, -267], 227, [0, 61, -12]], ["pull", [0, 854, -267], 184, [0, -14, 0]]);
  for (let i = -2; i <= 2; i++) {
    stock("splat " + i, [i * 63, 718, -235], [i ? 34 : 65, 340, 21], [1, 6, 1], i ? walnut : cherry);
    c.push([
      "shape",
      1,
      sections(
        [0, -i * 4, 0, 14 + Math.abs(i) * 7, 1.06],
        [0.3, -i * 6, 0, 9, 0.6],
        [0.56, -i * 3, 0, 6, 0.76],
        [0.87, i * 4, 0, -17, 1.09],
        [1, i * 5, 0, -34, 1.18],
      ),
    ]);
  }
  stock("seat frame", [0, 426, 11], [470, 26, 450], [5, 1, 5], edge);
  stock("saddle", [0, 459, 11], [468, 58, 441], [7, 5, 7], 0x457066, "Leather");
  c.push(
    [
      "select",
      {
        group: "saddle",
        bounds: [
          [-300, 446, -300],
          [300, 450, 300],
        ],
      },
    ],
    ["paint", 0x27463e, "Leather"],
    [
      "select",
      {
        group: "saddle",
        bounds: [
          [-300, 456, -300],
          [300, 462, 300],
        ],
      },
    ],
    ["paint", 0xb08d53, "Leather"],
    ["select", { group: "saddle" }],
    [
      "shape",
      1,
      sections(
        [0, 0, 0, 0, 0.96, 1, 0.96],
        [0.2, 0, 7, 0],
        [0.4, 0, -1, 0, 0.996, 1, 0.996],
        [0.6, 0, -8, 0, 1.015, 1, 1.015],
        [0.8, 0, -5, 0],
        [1, 0, 0, 0, 0.96, 1, 0.96],
      ),
    ],
    ["tint", [0, 481, 27], 238, [1.49, 1.2, 1.08]],
    ["tint", [-128, 481, 217], 98, [1.77, 1.3, 1.15]],
    ["tint", [119, 481, 218], 115, [1.56, 1.24, 1.12]],
    ["tint", [0, 446, -200], 220, [0.65, 0.73, 0.69]],
  );
  c.push(["pull", [0, 482, 25], 226, [0, -27, 0]], ["pull", [0, 473, 231], 168, [0, -9, 0]]);
  for (const s of [-1, 1]) {
    stock("crest leaf " + s, [44 * s, 912, -248], [86, 14, 7], [4, 1, 1], brass, "Brass");
    c.push(["shape", 0, sections([0, 0, -14, -1, 0.9, 0.15], [0.5, 0, 3, 0, 1, 1], [1, 0, -14, -1, 1, 0.15])]);
    for (const y of [381, 402]) stock("peg " + s + y, [196 * s, y, 213], [12, 12, 5], one, brass, "Brass");
  }
  for (let i = -4; i <= 4; i++) {
    stock("stud " + i, [i * 37, 399, 204], [9, 9, 6], one, brass, "Brass");
  }
  stock("keystone", [0, 923, -249], [25, 25, 9], one, brass, "Brass");
  c.push(["turn", [0, 0, 1], 45]);
  c.push(["modifier", ["smooth", 1]]);
  return c;
}

// Dorsum up, wrist towards -Z. A single closed grid grows five branches.
export function hand(bend?: number): Command[] {
  const skin = 0xc88361;
  const c: Command[] = [
    ["box", [0, 0, -19], [96, 33, 125], [4, 1, 5]],
    ["name", "palm"],
    ["paint", skin, "Skin"],
    [
      "shape",
      2,
      sections(
        [0, 0, -3, 0, 0.69, 1.29],
        [0.2, 1, -2, 0, 0.63, 0.94],
        [0.4, 1, -2, 0, 0.86, 1.08],
        [0.6, -1, 0, 0, 0.97, 1.13],
        [0.8, 0, 0, 0, 1, 1.04],
        [1, 0, 0, 0, 0.98, 0.8],
      ),
    ],
    ["pull", [46, 12, 44], 48, [-5, -7, -16]],
    ["pull", [-47, 14, 44], 36, [1, -1, -5]],
    ["pull", [0, 16, 21], 50, [0, 7, 1]],
    ["pull", [47, 14, -18], 52, [-9, -7, 0]],
    ["pull", [-48, 15, -35], 45, [5, -6, 0]],
    ["pull", [48, -14, 14], 40, [-5, 2, 0]],
    ["pull", [18, -16, -8], 34, [0, -6, 0]],
    ["pull", [-18, 17, -20], 54, [0, 3, 4]],
    ["pull", [0, -18, 10], 43, [0, 14, 0]],
    ["pull", [-24, -19, -13], 43, [-2, -9, 0]],
    ["pull", [41, 0, -28], 49, [6, -5, 0]],
    ["tint", [-29, -20, -10], 60, [1.12, 0.95, 0.92]],
    ["tint", [42, -12, 17], 44, [1.08, 0.88, 0.83]],
    ["tint", [2, 17, 20], 66, [1.13, 1.16, 1.12]],
    ["select", { group: "palm", facing: [-1, 0, 0], within: [[-46, 0, -7], 19] }],
    ["name", "thumb"],
    ["extrude", [-13, -6, 6], [1, 0.93, 0.72], [[0, 1, 0], 18]],
    ["extrude", [-9, -10, 12], [1, 0.82, 0.78], [[0, 1, 0], 28]],
    ["extrude", [-3, -9, 11], [0.9, 0.91, 0.95], [[0, 1, 0], 21]],
    ["extrude", [0, -4, 8], [1.1, 1.06, 1], [[0, 1, 0], 10]],
    ["extrude", [2, -5, 17], [0.93, 0.91, 0.91], [[0, 1, 0], 13]],
    ["select", { group: "thumb", grow: 1, facing: [-1, 0, 0.15] }],
    ["name", "thumbnail"],
    ["inset", 0.32],
    ["scale", [1, 0.84, 1.19]],
    ["move", [0, -0.5, 1.15]],
    ["crease", 0.77],
    ["extrude", [-0.35, 0, 0.05]],
    ["paint", 0xeab195, "Nail"],
    ["crease", 0.61],
    ["select", { group: "thumb" }],
    ["extrude", [2, -2, 4], [0.61, 0.65, 0.68]],
  ];
  // Cuff grows out of the wrist. Paint each cap before extrusion to
  // carry the finish down the new strip, without touching its neighbour.
  c.push(
    [
      "select",
      {
        group: "palm",
        facing: [0, 0, -1],
        bounds: [
          [-60, -40, -83],
          [60, 40, -80],
        ],
      },
    ],
    ["name", "wrist"],
    ["paint", 0x623d2c, "Leather"],
    ["extrude", [0, 0, -1], [1.12, 1.14, 1]],
    ["paint", 0xd9c399, "Linen"],
    ["extrude", [0, 0, -2], [1.11, 1.12, 1]],
    ["extrude", [0, 0, -6], [1.02, 1.03, 1]],
    ["crease", 0.55],
    ["paint", 0x887352, "Linen"],
    ["extrude", [0, 0, -2], [0.95, 0.93, 1]],
    ["paint", 0x204640, "Wool"],
    ["extrude", [0, 0, -2], [1.16, 1.18, 1]],
    ["extrude", [0, 0, -5], [1.02, 1.01, 1]],
    ["crease", 0.5],
    ["paint", 0xc89955, "Thread"],
    ["extrude", [0, 0, -2]],
    ["paint", 0x34605a, "Wool"],
    ["extrude", [0, 0, -14], [1.06, 1.07, 1]],
    ["crease", 0.5],
    ["select", { group: "wrist", grow: 7 }],
    ["pull", [-35, 19, -97], 31, [-2, -2, 4]],
    ["pull", [15, -23, -93], 23, [0, 2, -4]],
    ["pull", [34, 20, -110], 23, [0, 2, -3]],
  );
  const names = ["index", "middle", "ring", "little"];
  for (let i = 0; i < 4; i++) {
    const size = [0.96, 1.05, 0.98, 0.81][i],
      spread = [-0.08, -0.024, 0.01, 0.045][i];
    const x = -36 + 24 * i;
    c.push(
      ["select", { group: "palm", facing: [0, 0, 1], within: [[x, 0, i === 3 ? 36 : 44], 14] }],
      ["name", names[i]],
      ["inset", i === 3 ? 0.15 : 0.08],
    );
    let angle = 0;
    const path = [
      [7, 0, 1, 0.87],
      [20, 5, 0.81, 0.85],
      [5, 6, 1.17, 1.19],
      [6, 9, 0.98, 0.93],
      [13, 4, 0.83, 0.88],
      [4, 5, 1.18, 1.15],
      [4, 6, 0.98, 0.94],
      [13, 2, 0.93, 0.93],
      [5, 0, 0.59, 0.68],
    ];
    for (const [span, turn, width, depth] of path) {
      const degrees = turn * (bend === undefined ? 0.83 + i * 0.27 : bend / 37),
        a = ((angle + degrees / 2) * Math.PI) / 180;
      const d = span * size;
      c.push([
        "extrude",
        [d * spread, -d * Math.sin(a), d * Math.cos(a)],
        [width, depth, depth],
        [[1, 0, 0], degrees],
      ]);
      angle += degrees;
      if (span === 5 && turn === 6) {
        c.push(
          ["select", { group: names[i], grow: 1 }],
          ["tint", [x, 7, 70], 32, [1.08, 0.94, 0.89]],
          ["select", { group: names[i] }],
        );
      }
      if (span === 13 && turn === 2) {
        const up: V = [0, Math.cos(a), Math.sin(a)];
        c.push(
          ["select", { group: names[i], grow: 1, facing: up }],
          ["name", names[i] + " nail"],
          ["inset", 0.2],
          ["scale", [0.85, 1.09, 1.09]],
          ["crease", 0.58],
          ["extrude", [0, 0.33 * up[1], 0.33 * up[2]]],
          ["paint", 0xefa986, "Nail"],
          ["crease", 0.83],
          ["select", { group: names[i] }],
        );
      }
    }
  }
  c.push(
    ["select", { group: "palm", grow: 3 }],
    ["tint", [-50, -26, 10], 42, [1.1, 0.86, 0.85]],
    ["tint", [0, -11, 19], 37, [0.83, 0.67, 0.67]],
    ["tint", [-14, 18, 42], 44, [1.14, 0.91, 0.87]],
    ["tint", [25, 15, 37], 38, [1.14, 0.91, 0.87]],
    ["modifier", ["smooth", 1]],
    ["apply"],
    ["select", {}],
    ["pull", [-41, -16, 13], 26, [-4, -4, 6]],
    ["pull", [-20, -16, -28], 34, [-3, -5, -1]],
    ["pull", [32, -12, 4], 29, [0, -4, 0]],
    ["pull", [39, 8, 10], 26, [-1, -5, 0]],
    ["pull", [0, 15, -55], 26, [1, -4, 0]],
    ["pull", [0, 15, 40], 17, [0, -4, 0]],
    ["pull", [-25, 14, 39], 15, [0, -3, 1]],
    ["pull", [24, 12, 35], 14, [0, -3, 0]],
    ["pull", [-1, -8, 44], 16, [0, -1, 6]],
    ["pull", [23, -8, 39], 14, [0, 0, 6]],
    ["pull", [-23, -8, 42], 16, [0, 0, 6]],
  );
  for (let i = 0; i < 4; i++) {
    const x = -36 + 24 * i,
      y = i === 3 ? 8 : 16,
      z = i === 3 ? 32 : 40;
    c.push(
      ["pull", [x, y, z], 15, [0, 4, 1]],
      ["tint", [x, y, z], 17, [1.19, 1.06, 0.97]],
      ["pull", [x * 0.86, y + 2, 18], 15, [0, 3.1, 0]],
      ["pull", [x * 0.66, 18, -3], 13, [0, 1.7, 0]],
    );
  }
  // Round the cuff on the intermediate cage. Work into the thenar fold
  // and the pads at the bases of the fingers with the same pressure tools.
  for (const y of [-1, 1]) {
    c.push(
      [
        "brush",
        {
          tool: "grab",
          at: [34, 24 * y, -99],
          direction: [-6, -6 * y, 0],
          radius: 34,
          pressure: 0.95,
          mirror: true,
        },
      ],
      [
        "brush",
        {
          tool: "grab",
          at: [11, 24 * y, -100],
          direction: [0, 4 * y, -1],
          radius: 30,
          pressure: 0.8,
          mirror: true,
        },
      ],
    );
  }
  c.push(
    ["brush", { tool: "inflate", at: [-30, -23, -22], direction: [0, -1, 0], radius: 36, pressure: 0.55 }],
    ["brush", { tool: "inflate", at: [26, -16, -15], direction: [0, -1, 0], radius: 30, pressure: 0.65 }],
    ["brush", { tool: "flatten", at: [0, 18, -24], direction: [0, 1, 0], radius: 32, pressure: 0.63 }],
    ["brush", { tool: "smooth", at: [-51, -15, -10], direction: [0, -1, 0], radius: 28, pressure: 0.39 }],
  );
  for (const [x, y, z] of [
    [-7, -16, -30],
    [-7, -13, -20],
    [-10, -10, -9],
    [-17, -11, 4],
    [-25, -10, 15],
    [-14, -9, 28],
    [0, -8, 25],
    [12, -12, 23],
    [26, -14, 18],
  ]) {
    c.push(
      ["brush", { tool: "crease", at: [x, y, z], direction: [0, -1, 0], radius: 13, pressure: 0.58 }],
      ["tint", [x, y, z], 14, [0.87, 0.75, 0.72]],
    );
  }
  c.push(
    ["select", { material: "Nail" }],
    ["tint", [0, 0, 0], 900, [0.98, 1.035, 1.075]],
    ["select", {}],
    ["modifier", ["smooth", 1]],
  );
  return c;
}
