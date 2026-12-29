import type { ChrBone } from "../../../packages/sdk/src/characters/rig.js";
import type { Mesh, V, Query } from "./mesh/core.js";
import { bind, type WeightStep, type Span } from "./mesh/weights.js";

export function skeleton(dog: boolean) {
  const joints: ChrBone[] = [];
  const add = (name: string, parent: number, [x, y, z]: V, limit = 150) => {
    joints.push({ name, parent, rest: { x: x / 1000, y: y / 1000, z: z / 1000 }, limit: (limit * Math.PI) / 180 });
  };
  add("pelvis", -1, dog ? [0, 440, 0] : [0, 913, 0]);
  add("chest", 0, dog ? [0, 468, 158] : [0, 1160, 0]);
  add("head", 1, dog ? [0, 594, 304] : [0, 1524, 0], 65);
  add("tail", 0, dog ? [0, 483, -329] : [0, 920, -110]);
  function pair(arm: boolean, start: number, a: V, b: V, c: V) {
    const names = arm ? ["shoulder", "elbow", "hand"] : ["hip", "knee", "foot"];
    for (let i = 0; i < 2; i++)
      [a, b, c].forEach(([x, y, z], k) => {
        const n = joints.length;
        add(names[k] + (start + i), k ? n - 1 : arm ? 1 : 0, [i ? x : -x, y, z]);
        if (i) {
          joints[n].mirror = n - 3;
          joints[n - 3].mirror = n;
        }
      });
  }
  if (dog) {
    pair(false, 0, [95, 457, 205], [100, 258, 194], [101, 58, 205]);
    pair(false, 2, [91, 438, -212], [109, 290, -200], [110, 63, -257]);
  } else {
    pair(false, 0, [95, 871, 80], [124, 478, -24], [133, 111, -8]);
    pair(true, 0, [224, 1365, -8], [295, 1114, 30], [326, 867, 30]);
  }
  add("jaw", 2, dog ? [0, 579, 359] : [0, 1575, 23], dog ? 52 : 24);
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    add((dog ? "ear" : "lid") + i, 2, dog ? [s * 72, 706, 306] : [s * 36, 1631, 75], 45);
    add("brow" + i, 2, dog ? [s * 49, 680, 404] : [s * 35, 1655, 90], 20);
  }
  for (const i of [17, 18]) {
    joints[i].mirror = i + 2;
    joints[i + 2].mirror = i;
  }
  return joints;
}
export function skinField(m: Mesh, joints: ChrBone[], dog: boolean) {
  const pos = joints.map(({ rest: { x, y, z } }): V => [x * 1000, y * 1000, z * 1000]);
  const spans: Span[] = [];
  for (let j = 0; j < 16; j++) {
    const end = j === 0 ? 1 : j === 1 ? 2 : j >= 4 && (j - 4) % 3 !== 2 ? j + 1 : j;
    spans.push([j, pos[j], pos[end], j === 0 ? 120 : j === 1 ? 110 : j === 2 ? 104 : j === 3 ? 30 : 60]);
  }
  const edits: WeightStep[] = [["diffuse", 1, 36]];
  function pin(group: string, j: number) {
    if (m.groups.has(group)) edits.push(["pin", { group }, j]);
  }
  function ramp(group: string, a: number, b: number, origin: V, dir: V, width: number, filter: Query = {}) {
    if (m.groups.has(group)) edits.push(["ramp", { group, ...filter }, a, b, origin, dir, width]);
  }
  const up: V = [0, 1, 0],
    down: V = [0, -1, 0];
  pin("face", 2);
  pin("lip", 16);
  pin("jaw", 16);
  pin("tongue", 16);
  pin("groove", 16);
  pin("collar", 1);
  pin("tail", 3);
  for (const group of m.groups.keys())
    if (group.startsWith("@")) {
      const name = group.slice(1).split("/")[0];
      pin(
        group,
        joints.findIndex((j) => j.name === name),
      );
    }
  if (!dog) {
    ramp("vest", 0, 1, [0, 1090, 0], up, 115);
    pin("belt", 0);
    pin("seat", 0);
    pin("inseam", 0);
    for (let i = 0; i < 2; i++) {
      for (const group of ["seat", "inseam"]) {
        const set = m.groups.get(group)!;
        const ids = new Set(set.ids.flatMap((f) => m.faces[f]!.v));
        const points = [...ids].filter((k) => m.points[k]![0] * (2 * i - 1) > 0);
        edits.push(["ramp", { kind: "point", ids: points }, 0, 4 + i * 3, [0, 853, 0], down, 185]);
      }
    }
    pin("neck", 2);
    pin("beard", 16);
  } else {
    ramp("trunk", 0, 1, [0, 0, 0], [0, 0, 1], 180);
    pin("ruff", 1);
  }
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1;
    pin("lash" + s, 17 + i * 2);
    pin("earLining" + s, 17 + i * 2);
    pin("earRidge" + s, 17 + i * 2);
    pin("brow" + s, 18 + i * 2);
    pin((dog ? "ear" : "lid") + s, 17 + i * 2);
    if (!dog) {
      pin("chin" + s, 16);
      ramp("beardSide" + s, 2, 16, [0, 1547, 0], down, 34);
      const arm = 10 + 3 * i;
      pin("sleeve" + i, arm);
      ramp("sleeve" + i, arm, arm + 1, pos[arm + 1], down, 117, {
        bounds: [
          [-500, 0, -300],
          [500, 1225, 300],
        ],
      });
      ramp("arm" + i, arm, arm + 1, pos[arm + 1], down, 117);
      ramp("cuff" + i, arm, arm + 1, pos[arm + 1], down, 117);
      ramp("piping" + i, arm, arm + 1, pos[arm + 1], down, 117);
      pin("guard" + i, arm + 2);
      ramp("arm" + i, arm + 1, arm + 2, pos[arm + 2], down, 50, {
        bounds: [
          [-500, 0, -300],
          [500, 925, 300],
        ],
      });
      edits.push(["pin", { group: "hands", side: i ? 1 : -1 }, arm + 2]);
    }
  }
  for (let i = 0; i < (dog ? 4 : 2); i++) {
    const hip = 4 + i * 3,
      knee = hip + 1,
      foot = hip + 2;
    ramp("leg" + i, hip, knee, pos[knee], down, dog ? (i < 2 ? 121 : 170) : 157);
    if (!dog)
      ramp("leg" + i, 0, hip, pos[hip], down, 205, {
        bounds: [
          [-500, 665, -500],
          [500, 1500, 500],
        ],
      });
    else edits.push(["fade", { group: "leg" + i }, i < 2 ? 1 : 0, [0, i < 2 ? 283 : 307, 0], up, 137]);
    if (!dog) {
      const s = i ? 1 : -1;
      const ids = [
        ...new Set(
          ["leg" + i, "inseam", "seat"].flatMap((g) => m.groups.get(g)!.ids.flatMap((f) => m.faces[f]!.v)),
        ),
      ].filter((k) => m.points[k]![0] * s > 0 && m.points[k]![1] > 650);
      edits.push(["fade", { kind: "point", ids }, 0, [s * 98, 810, 0], [-s, 0.8, 0], 86]);
    }
    ramp("leg" + i, knee, foot, pos[foot], down, dog ? 50 : 82, {
      bounds: [
        [-500, -10, -500],
        [500, dog ? 140 : 215, 500],
      ],
    });
    ramp("boot" + i, knee, foot, [0, 146, 0], down, 58);
    ramp("welt" + i, knee, foot, [0, 146, 0], down, 58);
    for (const t of [-1, 1])
      for (const y of [97, 125, 157]) ramp("lace" + i + "/" + t + "/" + y, knee, foot, [0, 146, 0], down, 58);
    pin("sole" + i, foot);
    pin("paw" + i, foot);
  }
  const pairs: [number, number][] = [];
  joints.forEach((j, i) => {
    if (j.mirror !== undefined && j.mirror > i) pairs.push([i, j.mirror]);
  });
  edits.push(["reflect", 1, pairs]);
  return bind(m, joints.length, spans, edits);
}
