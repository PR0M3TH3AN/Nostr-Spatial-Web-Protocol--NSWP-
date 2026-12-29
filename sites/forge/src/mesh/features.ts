import { axis, dot, integer, mix, need, num, sub, vec, vertices, type Mesh, type V } from "./core.js";

export type FurEdge = ["furEdge", V, V, number, number];
// Paint a feathered patch directly into the incident points. The direction
// points into the new colour. A width is the full width of the transition.
export function furEdge(m: Mesh, [, origin, along, width, rgb]: FurEdge) {
  vec(origin);
  const dir = axis(along);
  num(width, 0.001);
  integer(rgb, 0xffffff);
  const sel = m.selection;
  need(sel.kind === "face" && sel.ids.length > 0, "Choose the coat faces");
  const base = m.faces[sel.ids[0]]!.color;
  need(
    sel.ids.every((i) => m.faces[i]!.color === base),
    "Use one base colour at a time",
  );
  const channel = (s: number) => Math.min(4, ((rgb >> s) & 255) / Math.max(1, (base >> s) & 255));
  const gain: V = [channel(16), channel(8), channel(0)];
  for (const id of vertices(m)) {
    const t = Math.max(0, Math.min(1, 0.5 + dot(sub(m.points[id]!, origin), dir) / width));
    if (t) m.tint.set(id, mix(m.tint.get(id) ?? [1, 1, 1], gain, t * t * (3 - 2 * t)));
  }
}

import type { Command } from "./edit.js";
import type { Station } from "./loft.js";
export type Feature =
  | ["eye", V, number, number, "round" | "lid", number?]
  | ["hair", V[], number, number, number?, number?]
  | ["paw", V, number, number, number?, number?]
  | ["dress", V, number, number, number, number, number?];

// These are macros, with no private primitives. Their output can be
// expanded and edited station by station or selected as one new patch.
export function expandFeature(command: Feature): Command[] {
  const result: Command[] = [];
  function section(
    axis: 0 | 1 | 2 | "rail",
    n: number,
    rows: Station[],
    rgb: number,
    material = "plain",
    power = 1,
  ) {
    result.push(["loft", axis, n, rows, power], ["paint", integer(rgb, 0xffffff), material]);
  }
  switch (command[0]) {
    case "eye": {
      const [, [x, y, z], r, iris, type, tier = 0] = command;
      vec(command[1]);
      num(r, 0.1, 2000);
      integer(iris, 0xffffff);
      integer(tier, 2);
      need(type === "round" || type === "lid");
      const lid = type === "lid",
        n = [12, 8, 5][tier];
      const tile = (
        dx: number,
        dy: number,
        back: number,
        front: number,
        width: number,
        height: number,
        color: number,
        sides = n,
      ) => {
        section(
          2,
          sides,
          [
            [x + dx * r, y + dy * r, z + back * r, r * width, r * height],
            [x + dx * r, y + dy * r, z + front * r, r * width * 0.83, r * height * 0.85],
          ],
          color,
        );
      };
      tile(0, 0, -0.66, 0.13, 1.2, lid ? 0.72 : 1.19, 0x2b1d27);
      if (tier === 2) break;
      tile(0, 0, 0.1, 0.41, 1, lid ? 0.5 : 1, lid ? 0xffead0 : iris);
      if (lid) tile(0, 0, 0.4, 0.46, 0.52, 0.51, iris);
      tile(0, 0.035, lid ? 0.45 : 0.39, 0.57, lid ? 0.31 : 0.74, lid ? 0.36 : 0.76, 0x0f1220, n - 1);
      tile(-0.22, 0.24, 0.564, 0.63, 0.145, 0.145, 0xffffef, 6);
      if (!tier) {
        tile(0.24, -0.12, 0.57, 0.61, 0.063, 0.063, 0xdaf7ff, 4);
        if (lid)
          section(
            0,
            5,
            [-1, -0.55, 0, 0.57, 1].map((t) => [
              x + t * r,
              y + (0.46 - 0.4 * t * t) * r,
              z + (0.37 - 0.24 * t * t) * r,
              r * (0.105 - 0.06 * t * t),
              0.14 * r,
            ]),
            0x512b26,
          );
      }
      break;
    }
    case "hair": {
      const [, path, width, rgb, depth = 0.55, sides = 6] = command;
      need(Array.isArray(path) && path.length >= 2 && path.length <= 32);
      path.forEach((p) => vec(p));
      num(width, 0.1, 5000);
      num(depth, 0.15, 2);
      integer(sides, 10, 3);
      const rows: Station[] = path.map(([x, y, z], i) => {
        const t = i / (path.length - 1);
        const r = width * (i === path.length - 1 ? 0.066 : 0.76 + 0.33 * Math.sin(t * Math.PI) - 0.36 * t * t);
        return [x, y, z, r, r * depth];
      });
      section("rail", sides, rows, rgb, "fur");
      if (path.length > 2) result.push(["tint", path[Math.floor(path.length / 2)], width * 2, [1.15, 1.17, 1.15]]);
      break;
    }
    case "paw": {
      const [, [x, y, z], width, rgb, claw = 0x423339, tier = 0] = command;
      vec(command[1]);
      num(width, 2, 5000);
      integer(tier, 2);
      integer(claw, 0xffffff);
      const scale = width / 100,
        near = !tier;
      const foot = (rows: number[][], axis: 1 | 2, sides: number, c: number, power = 1) => {
        section(
          axis,
          sides,
          rows.map(([a, b, d, u, v]) => [x + scale * a, y + scale * b, z + scale * d, scale * u, scale * v]),
          c,
          axis === 2 ? "plain" : "fur",
          power,
        );
      };
      const pad = [
        [0, 0, 21, 42, 52],
        [0, 10, 22, 50, 55],
        [0, 32, 21, 48, 52],
        [0, 54, 12, 39, 47],
        [0, 72, 0, 29, 36],
      ];
      foot(near ? pad : [pad[0], pad[2], pad[4]], 1, [10, 7, 5][tier], rgb, 0.78);
      if (tier === 2) break;
      for (const side of [-1.5, -0.5, 0.5, 1.5]) {
        const a = side * 23,
          d = 75 - 11 * Math.abs(side);
        const toe = [
          [a, 2, d, 11, 24],
          [a, 11, d, 14, 33],
          [a, 27, d - 5, 13, 29],
          [a, 41, d - 15, 7, 14],
        ];
        foot(near ? toe : [toe[0], toe[2], toe[3]], 1, near ? 7 : 4, rgb);
        const t = Math.abs(side) < 1 ? 1.08 : 0.94;
        result.push(["tint", [x + a * scale, y + 15 * scale, z + d * scale], 48 * scale, [t, t, t]]);
        if (near)
          foot(
            [
              [a, 10, d + 22, 6, 7],
              [a, 6, d + 37, 2, 3],
            ],
            2,
            5,
            claw,
          );
      }
      break;
    }
    case "dress": {
      const [, [x, y, z], waist, drop, hem, cloth, tier = 0] = command;
      vec(command[1]);
      num(waist, 5, 5000);
      num(drop, 5, 15000);
      num(hem, 5, 8000);
      integer(tier, 2);
      const n = [24, 14, 8][tier];
      const rows = [0, 0.025, 0.105, 0.28, 0.59, 0.86, 0.97, 1];
      const profile = tier === 2 ? [0, 0.28, 1] : tier === 1 ? [0, 0.105, 0.28, 0.86, 1] : rows;
      section(
        1,
        n,
        profile.map((t) => {
          const r =
            waist +
            (hem - waist) * (0.65 * t + 0.35 * Math.sqrt(t)) +
            (t === 0.025 || t === 0.97 ? waist * 0.035 : 0);
          return [x, y - drop * t, z - t * waist * 0.075, r, r * 0.8, 3 * t, 2 * t];
        }),
        cloth,
        "wool",
      );
      if (!tier)
        for (let j = 0; j < n; j += 2) {
          const a = (j * Math.PI * 2) / n,
            dx = Math.cos(a),
            dz = -Math.sin(a);
          result.push(
            [
              "pull",
              [x + dx * hem, y - drop, z + dz * hem * 0.8 - waist * 0.075],
              hem * 0.255,
              [-dx * hem * 0.113, drop * (0.009 + 0.013 * Math.sin(3 * a)), -dz * hem * 0.105],
            ],
            ["tint", [x + dx * hem, y - drop, z + dz * hem * 0.8 - waist * 0.075], hem * 0.36, [0.68, 0.69, 0.77]],
          );
        }
      break;
    }
  }
  return result;
}
