// Editable plans, expressed in metres. Only Forge brushes and kit pigments.
// No scene geometry or runtime hooks. Run with node --import tsx.
import { woodlandDive } from "./src/dive.ts";
import { woodland } from "./woodland.mjs";
import { collections } from "./src/catalog.ts";
import { checked, thumbnail } from "./src/library.ts";
import { stateRoot } from "./src/voxel/recipe.ts";
import { trace } from "./src/voxel/sketch.ts";
import { asBackdrop, sceneryMesh } from "./src/scenery.ts";
import { storageSize } from "./src/cloud.ts";
import { writeFileSync } from "node:fs";
const mm = (v) => Math.round(v * 1000) || 0;
function draft(kit, seed, sky, fill, sun, azimuth, elevation) {
  const { profile, paint: palette } = collections.find((v) => v.name === kit);
  // The original signed, dry showcases predate the optional water pigment.
  const paint = { ...palette };
  delete paint.water;
  const s = { sky, fill, sun, azimuth, elevation, paint, blocks: [], lights: [], plants: [], surface: profile ? "natural" : "gray" };
  const r = { seed, studio: s, edits: [], terrain: { heightMm: 0 } };
  let a = seed;
  const rand = () => (a = (Math.imul(1664525, a) + 1013904223) >>> 0) / 4294967296;
  function box(x, z, y, w, d, h, tint, cladding, ang = 0, extra = {}) {
    const b = {
      type: h < 0.51 ? "floor" : "wall",
      finish: "gray",
      x: mm(x - w / 2),
      z: mm(z - d / 2),
      y: mm(y + 4),
      w: mm(w),
      d: mm(d),
      h: mm(h),
      thickness: 200,
      ...extra,
    };
    if (tint === "orange") b.finish = tint;
    else if (tint != null) b.tint = tint;
    if (cladding) b.cladding = cladding;
    if (ang) b.frame = { angle: (Math.round(ang * 100) + 36000) % 36000, x: mm(x), z: mm(z) };
    s.blocks.push(b);
    return b;
  }
  function room(x, z, w, d, h, y = 0.16, tint, ang = 0, door = "+Z", style = profile) {
    const b = box(x, z, y, w, d, h, tint, null, ang, {
      type: "room",
      door,
      profile: style,
      roof: true,
      trim: true,
      windows: true,
      base: y > 3 ? 200 : mm(y + 0.12),
    });
    if (y > 0.2 && y <= 3) b.steps = mm(y);
    return b;
  }
  function path(points, width, color, cladding = "stone", y = 0) {
    const b = trace(
      "path",
      points.map((p) => p.map(mm)),
      mm(4 + y),
      200,
      200,
      "gray",
      mm(width),
    );
    Object.assign(b, { cladding, tint: color });
    s.blocks.push(b);
  }
  function hill(radius, points, pattern) {
    r.edits.push({
      id: r.edits.length + 1,
      op: pattern ? "erode" : "add",
      radiusMm: mm(radius),
      pointsMm: points.map(([x, y, z]) => [mm(x), mm(y + 4), mm(z)]),
      ...(pattern ? { pattern, strength: 3 } : {}),
    });
  }
  const plant = (kind, x, z) => s.plants.push({ kind, x: mm(x), z: mm(z) });
  function grass(x, z, w, d, n) {
    for (let i = 0; i < n; i++) plant("grass", x + (rand() - 0.5) * w, z + (rand() - 0.5) * d);
  }
  const light = (x, z, y, color, power = 40, range = 7) =>
    s.lights.push({ x: mm(x), z: mm(z), y: mm(y + 4), color, power, range: mm(range) });
  function vista(city = false) {
    const v = draft(kit, seed + 1, sky, fill, sun, azimuth, elevation);
    if (city) {
      for (let i = 0; i < 54; i++) {
        const theta = i * 2.4,
          rad = 14 + rand() * 14,
          x = rad * Math.cos(theta),
          z = rad * Math.sin(theta);
        v.box(x, z, 0, 1 + rand() * 3, 1 + rand() * 3, 1 + rand() * 10, i % 3 ? 0x343554 : 0x715581, "panels");
      }
    } else {
      for (let i = 0; i < 12; i++) {
        const t = (i * Math.PI) / 6,
          h = rand() * 4 + 1;
        v.hill(3.7, [
          [21 * Math.cos(t), -0.5, 21 * Math.sin(t)],
          [22 * Math.cos(t + 0.19), h, 22 * Math.sin(t + 0.19)],
          [22 * Math.cos(t + 0.48), 2, 22 * Math.sin(t + 0.48)],
        ]);
      }
      for (let i = 0; i < 22; i++) {
        const t = i * 2.4,
          rad = 17 + rand() * 10,
          x = rad * Math.cos(t),
          z = rad * Math.sin(t);
        v.hill(1.6, [
          [x, 0, z],
          [x + 1, rand() * 6 + 3, z + 1],
        ]);
        for (let j = -1; j <= 1; j++) v.plant("pine", x + j, Math.sign(z) * Math.min(28, Math.abs(z) + 3 + rand() * 2));
      }
      v.r.terrain.heightMm = 5300;
    }
    s.backdrop = asBackdrop(checked(v.r));
    s.backdrop.scale = 6;
  }
  return { s, r, box, room, path, plant, light, hill, vista, grass, rand };
}
function orchard() {
  const { box, room, path, plant, light, hill, vista, grass, rand, r } = draft("Orchard", 457, 0xffddad, 164, 295, 318, 29);
  vista();
  const wood = 0x70412a,
    slate = 0x625250,
    cream = 0xffe6ba;
  function house(x, z, w, d, h, tint, ang = 0, y = 0.35) {
    room(x, z, w, d, h, y, tint, ang);
    box(x + w * 0.23, z - 0.55, y + h - 0.15, 0.8, 0.74, 2.8, slate, "stone", ang);
    box(x + w * 0.23, z - 0.55, y + h + 2.6, 1, 0.96, 0.24, wood, "stone", ang);
  }
  house(0.3, -14, 7, 7.2, 4.2, cream, 0, 0.65);
  house(-6.6, -14.4, 5.2, 5.9, 3.1, 0xe7ab76, -8);
  house(8.9, -12.6, 6.8, 7, 3.5, 0xffedca, 19);
  house(-10.8, -4, 5, 7, 3.3, 0xffce83, -65);
  house(13, 5, 6, 8, 3, 0xe99757, 90);
  house(-17.5, 12, 7, 7, 4, 0xebcc96, -10);
  house(-2, 19, 7, 5, 3.3, cream, 180);
  room(-2.7, -21.2, 4.5, 5, 8.7, 0.3, 0xc39064);
  room(-2.7, -21.2, 5.1, 5.4, 2.6, 9.2, cream);
  for (const x of [-2.85, 3.45]) box(x, -10.24, 0.16, 0.25, 0.29, 4.7, wood, "boards");
  for (const y of [2.92, 4.52]) box(0.3, -10.26, y, 7.2, 0.26, 0.21, wood, "boards");
  path(
    [
      [0, 15],
      [0, 4],
      [-1, 1],
      [0.5, -3],
      [1, -6],
      [0.3, -9.3],
    ],
    2.4,
    0xb89b78,
  );
  path(
    [
      [-12, -4],
      [-5, -3],
      [0, -5],
      [5, -6],
      [8, -9],
    ],
    1.65,
    0xbca289,
    "stone",
    0.015,
  );
  for (const k of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      const x = k * (2.5 + j * 0.45),
        z = -2 + j * 0.5;
      box(x, z, 0, 0.17, 0.19, 1.05, wood, "boards", 42);
    }
    for (const y of [0.34, 0.78]) box(k * 4.975, 0.75, y, 7.55, 0.12, 0.15, 0xa1693f, "boards", k * 48);
    grass(k * 4.1, -3.5, 4.5, 3.8, 74);
    grass(k * 3, 2, 2, 4, 34);
    plant("oak", k * 5.7, -0.7);
    plant("oak", k * 4.6, -7);
    for (let i = 0; i < 29; i++) plant(i % 4 ? "pine" : "oak", k * (14 + rand() * 15), rand() * 50 - 26);
    hill(5, [
      [k * 21, 0, 11],
      [k * 22, 4, -11],
      [k * 18, 3, -20],
    ]);
  }
  for (let i = 0; i < 18; i++) plant("pine", rand() * 35 - 17, -24 - rand() * 6);
  hill(5, [
    [-16, 1, -26],
    [-3, 2, -27],
    [16, 3, -25],
  ]);
  // Window frames, shutters, porch, fireplace and a long table.
  for (const x of [-1.63, 2.23]) {
    box(x, -10.33, 1.45, 1.3, 0.15, 1.32, 0x422b26, "boards");
    box(x, -10.43, 1.55, 1.07, 0.11, 1.06, 0xe4aa56, "panels");
    box(x, -10.51, 2.02, 1.15, 0.11, 0.1, wood, "boards");
    box(x, -10.51, 1.48, 0.1, 0.11, 1.22, wood, "boards");
    for (const k of [-1, 1]) box(x + k * 0.83, -10.51, 1.47, 0.38, 0.12, 1.27, 0x487569, "boards");
    box(x, -10.5, 1.33, 1.54, 0.42, 0.16, slate, "stone");
  }
  for (const x of [-0.77, 1.37]) {
    box(x, -9.6, 0.05, 0.16, 0.2, 3, wood, "boards");
    box(x, -9.61, 0, 0.32, 0.36, 0.51, slate, "stone");
  }
  box(0.3, -9.85, 3, 2.7, 1.35, 0.22, wood, "boards");
  for (const x of [-1.55, 2.15]) {
    box(x, -14.4, 0.65, 0.74, 3, 0.8, wood, "boards");
    box(x, -14.4, 1.45, 1.04, 3.2, 0.14, 0xc18849, "boards");
  }
  box(0.3, -17.4, 0.65, 3.2, 0.6, 2.55, slate, "stone");
  box(0.3, -17, 0.65, 1.65, 0.31, 1.5, 0x382624, "stone");
  for (const k of [-1, 1]) {
    for (let j = 0; j < 4; j++) box(k * (2.1 + j * 0.25), -2 + j * 0.51, 0, 0.32, 0.38, 0.42 + j * 0.09, slate, "stone", j * 14);
    if (k === 1)
      for (const j of [-2, 2]) box(8.9 + j * 0.946 - 1.17, -12.6 + j * 0.326 + 3.37, 1.4, 1.23, 0.18, 1.4, wood, "boards", 19);
    box(k * 2.25, -2.3, 0, 0.16, 0.17, 2.6, wood, "boards");
    box(k * 2.25, -2.3, 2.56, 0.46, 0.44, 0.15, slate, "stone");
    box(k * 2.25, -2.3, 2.06, 0.36, 0.35, 0.14, slate, "stone");
    light(k * 2.25, -2.3, 2.38, 0xffac46, 10);
  }
  light(0.3, -9.85, 2.87, 0xffa441, 9);
  light(0.3, -16.7, 1.1, 0xff7214, 48);
  return r;
}
function neon() {
  const { box, room, path, plant, light, vista, r } = draft("Neon", 38, 0x372945, 76, 120, 314, 35);
  vista(true);
  const navy = 0x202438,
    cyan = 0x57e5ed,
    pink = 0xff387a,
    gold = 0xffbb54;
  box(0, 0, -0.17, 60, 60, 0.2, 0x29283d, "panels");
  for (const k of [-1, 1]) {
    box(k * 3.3, 0, 0.03, 2.4, 58, 0.15, 0x4a5065, "panels");
    box(k * 2.12, 0, 0.18, 0.11, 58, 0.1, k < 0 ? cyan : pink, "panels");
    for (let i = 0; i < 6; i++) {
      let z = 23 - i * 9,
        x = k * 8.1,
        tiers = 2 + ((i + (k + 1) / 2) % 3);
      room(x, z, 7, 8.4, 3.8, 0.18, navy, 0, k > 0 ? "-X" : "+X");
      for (let j = 1; j <= tiers; j++) {
        let y = 4.2 + (j - 1) * 3.4;
        room(x + k * j * 0.4, z, 6.8, 8.15, 3.16, y, (j + i) % 2 ? 0x34324e : 0x50546f, 0, "-Z");
      }
      box(k * 4.32, z, 3.62, 0.9, 8.4, 0.23, i % 2 ? cyan : pink, "panels");
    }
    for (let i = 0; i < 6; i++) box(k * 3.54, 2 - i * 4.55, 0.18, 0.32, 0.44, 1.3, i % 2 ? gold : navy, "panels");
    for (let i = 0; i < 4; i++) {
      box(k * 3.7, -4 - i * 6, 4, 1.25, 0.25, 2.7, (i + k + 1) % 2 ? pink : cyan, "panels");
      box(k * 3.7, -3.84 - i * 6, 5, 0.55, 0.1, 0.75, navy, "panels");
    }
    for (let i = 0; i < 3; i++) plant("pine", k * 3.8, 8 + i * 6);
  }
  for (let i = 0; i < 9; i++) box(0, 16 - i * 4.7, 0.03, 0.14, 2.15, 0.1, 0xf7ae35, "panels");
  for (const z of [-8, -18, 14]) {
    box(0, z, 6.8, 10.8, 2, 0.5, navy, "panels");
    box(0, z + 1, 7.22, 10.8, 0.2, 0.21, gold, "panels");
    for (const k of [-1, 1]) box(k * 2.7, z, 7.3, 0.18, 1.7, 1.3, cyan, "panels");
  }
  room(0, -26, 8, 6, 5, 0.9, 0x534069);
  room(0, -26, 7, 5, 8, 6.2, 0x27263b);
  box(0, -22.7, 6, 1, 0.75, 11, pink, "panels");
  for (const k of [-1, 1]) {
    for (const z of [-3, -11]) box(k * 3.75, z, 3.3, 1.3, 0.58, 0.18, navy, "panels");
    box(k * 1.9, -27, 1, 0.45, 2, 3, cyan, "panels");
  }
  light(-3.4, -3, 3, 0x00eaff, 155, 11);
  light(3.35, -3, 3, 0xff0079, 210, 12);
  light(-3, -11, 3, 0xff1769, 160, 12);
  light(3, -12, 3, 0x1ffffe, 180, 12);
  return r;
}
function fjord() {
  const { box, room, path, plant, light, hill, vista, grass, rand, r } = draft("Fjord", 81, 0xb6d4e6, 139, 325, 322, 26);
  vista();
  const ice = 0xd6e5ec,
    red = 0xd34e27,
    steel = 0x384954;
  for (const k of [-1, 1]) {
    hill(5, [
      [k * 12, 0, 19],
      [k * 14, 5, 2],
      [k * 15, 6, -13],
      [k * 18, 4, -21],
    ]);
    hill(4, [
      [k * 14, 4, 7],
      [k * 15, 10, -3],
      [k * 17, 6, -15],
    ]);
    hill(
      3,
      [
        [k * 9, 4, 3],
        [k * 11, 4, -6],
        [k * 11, 6, -13],
      ],
      "strata",
    );
    hill(4, [
      [k * 18, 5, -15],
      [k * 13, 7, -23],
      [k * 6, 2, -26],
    ]);
    for (let i = 0; i < 37; i++) plant("pine", k * (6.4 + rand() * 12), rand() * 50 - 25);
    grass(k * 5, -2, 3, 15, 86);
    room(k * 6.2, -10, 5.6, 6.7, 3.3, 1, ice, 0, k < 0 ? "+X" : "-X");
    box(k * 6.2, -6.6, 3.2, 5.9, 0.44, 0.48, red, "panels");
    for (const z of [1, -2, -5, -8]) {
      box(k * 2.16, z, 0, 0.23, 0.3, 1.13, steel, "panels");
      box(k * 2.16, z, 1.13, 0.32, 0.4, 0.19, red, "panels");
    }
    for (const h of [0.47, 0.98]) box(k * 2.16, -3.5, h, 0.13, 9.3, 0.14, steel, "panels");
    for (let i = 0; i < 4; i++) box(k * 1.81, 1.5 - 3 * i, 0.11, 0.14, 2.4, 0.1, red, "panels");
    box(k * 3.1, -12.8, 0, 0.5, 0.52, 7.1, steel, "panels");
    box(k * 3.1, -12.8, 6.7, 0.8, 0.8, 0.66, red, "panels");
    for (let j = 0; j < 4; j++) box(k * 4.6, 8 + j * 5, 0, 2.6, 4.6, 1.5 + j * 0.3, j % 2 ? red : ice, "panels");
  }
  box(0, -4, -0.05, 4.5, 13, 0.18, 0x677883, "panels");
  path(
    [
      [0, 2],
      [1, 9],
      [-1, 15],
      [0, 21],
    ],
    3,
    steel,
    "panels",
  );
  room(0, -17, 9, 7, 4, 1.35, ice);
  room(0.2, -18, 5, 5, 4, 5.66, red);
  room(0.2, -18, 6, 6, 3.1, 10.1, ice);
  box(0, -18, 13.2, 0.3, 0.3, 5.6, steel, "panels");
  for (let i = 0; i < 4; i++) box(0.2, -18, 14 + i * 0.9, 2.3 - i * 0.45, 0.3, 0.19, red, "panels");
  box(0, -12.8, 6, 7, 0.6, 0.72, red, "panels");
  room(1, 23, 8, 7, 4, 0.6, 0xed7a45, 0, "-Z");
  for (const x of [-2.58, 2.58]) {
    box(x, -13.4, 2.25, 1.56, 0.29, 1.28, steel, "panels");
    for (let i = 0; i < 3; i++) box(x, -13.23, 2.42 + i * 0.33, 1.44, 0.18, 0.13, ice, "panels");
    box(x, -17, 1.35, 1.67, 2.6, 0.96, steel, "panels");
    box(x, -17, 2.3, 1.9, 2.8, 0.12, red, "panels");
  }
  for (let i = 0; i < 4; i++) box(-1.5 + i, -19.6, 2, 0.88, 0.3, 1.5, steel, "panels");
  for (const k of [-1, 1]) {
    box(k * 2.95, -12.8, 5.64, 0.75, 1, 0.32, steel, "panels");
    for (let j = 0; j < 6; j++) box(k * (7 + j * 0.36), -6.9, 0, 0.29, 0.32, 2 + j * 0.15, steel, "panels");
  }
  box(0, -13, 4.52, 2.4, 1.12, 0.2, steel, "panels");
  light(0, -13, 4.25, 0xffa243, 28);
  light(-3, -10, 2.5, 0xffbb55);
  light(3, -10, 2.5, 0x82eeff);
  light(0, -17, 3.6, 0x57ceff, 60);
  return r;
}
function atrium() {
  const { box, room, path, plant, light, vista, grass, r } = draft("Atrium", 91, 0xbadceb, 154, 304, 320, 39);
  vista();
  const clay = 0xb35f42,
    brass = 0xc4934a,
    ivory = 0xfff1d1,
    dark = 0x334347;
  for (const k of [-1, 1]) {
    for (const z of [14, 9, 4, -1, -6, -11]) {
      box(k * 6, z, 0, 0.65, 0.85, 5.45, ivory, "stone");
      box(k * 6, z, 0, 0.97, 1.1, 0.55, dark, "stone");
      box(k * 6, z, 4.8, 0.97, 1.1, 0.23, brass, "panels");
      plant("oak", k * 9, z);
      grass(k * 8, z, 2.9, 4.4, 19);
    }
    box(k * 7.6, 1.5, 5.12, 4.5, 29, 0.35, ivory, "stone");
    box(k * 5.3, 1.5, 5.24, 0.2, 29, 0.28, clay, "stone");
    for (const z of [-9, 7]) {
      room(k * 17, z, 9, 12, 4, 0.45, ivory, 0, k > 0 ? "-X" : "+X");
      room(k * 17, z, 8, 10, 3.3, 4.7, clay, 0, "-Z");
    }
    for (let i = 0; i < 3; i++) box(k * 3.9, 7 - i * 6, 0, 1.38, 4, 0.42, 0x98754e, "boards");
    for (let i = 0; i < 9; i++) plant("pine", k * 25, 25 - i * 6);
  }
  box(0, 0, -0.14, 13, 47, 0.2, 0xd1c4a4, "stone");
  for (let i = 0; i < 6; i++) box(0, -10.48 - 0.64 * i, 0.06, 11, 0.64, 0.16 * (i + 1), ivory, "stone").type = "floor";
  delete room(0, -19, 17, 10, 5, 1, ivory).steps;
  room(0, -19, 10, 9, 3, 6.4, clay);
  for (const x of [-4.6, -2.7, 2.7, 4.6]) box(x, -13.72, 1, 0.38, 0.5, 5.6, dark, "panels");
  box(0, -13.7, 6.28, 17.5, 1.2, 0.5, ivory, "stone");
  box(0, -13.1, 6.4, 8, 0.17, 0.18, brass, "panels");
  for (let j = 0; j < 9; j++) {
    const x = (j - 4) * 1.7;
    box(x, -23.3, 1, 1.55, 0.8, 3.5, 0x603625, "boards");
    for (const h of [1.36, 2.8]) box(x, -22.86, h, 1.5, 0.14, 0.15, brass, "panels");
  }
  for (const k of [-1, 1]) {
    for (let j = 0; j < 5; j++) box(k * (1.58 + j * 0.5), -18.7, 1, 0.4, 0.4, 1.5 + j * 0.55, brass, "panels");
    box(k * 5, 1, 0, 0.4, 0.4, 0.87, dark, "stone");
    box(k * 5, 1, 1.18, 0.56, 0.56, 0.16, clay, "stone");
    box(k * 3, -13.34, 1, 0.3, 0.22, 4.75, brass, "panels");
  }
  for (const z of [11, -3]) {
    for (let i = 0; i < 6; i++) box(0, z - i * 0.64, 5.18, 11, 0.26, 0.42, clay, "boards");
  }
  for (const k of [-1, 1]) {
    const points = Array.from({ length: 11 }, (_, i) => [
      k * (3 + 16 * Math.sin((i * Math.PI) / 10)),
      19 - 6 * Math.cos((i * Math.PI) / 10),
    ]);
    path(points, 2.5, 0xd1c4a4);
    light(k * 3, -13, 3, 0xffbf54, 19);
    light(k * 5, 1, 1, 0xff9b3c, 14);
  }
  return r;
}
function studio() {
  const { box, room, light, r } = draft("Studio", 826, 0x9bb6cf, 182, 266, 316, 34);
  const dark = 0x364457,
    o = "orange",
    white = 0xf0f1ee;
  for (const k of [-1, 1]) {
    box(k * 10, 0, 0, 4, 45, 2.2, dark);
    for (let i = 0; i < 8; i++) {
      const z = 18 - i * 5;
      box(k * 9.2, z, 2.2, 3.4, 4, 1 + (i % 4) * 1.2, i % 3 ? white : o);
      box(k * 7.35, z, 0, 0.45, 1, 4.5 + (i % 3), o);
    }
    for (let i = 0; i < 7; i++) box(k * 5.6, -0.86 - i * 0.65, 0, 2.45, 0.66, 0.2 * (i + 1), i % 2 ? dark : o).type = "floor";
    box(k * 5.6, -9.6, 0, 2.5, 8.5, 1.55, dark).type = "floor";
    for (let j = 0; j < 7; j++) box(k * 4.15, 12 - j * 4.5, 0, 0.3, 2, 0.1, o);
    for (let i = 0; i < 4; i++) {
      const z = 10 - i * 7;
      box(k * 3.6, z, 0, 0.68, 0.75, 4.8, white);
      box(k * 3.6, z, 3.35, 0.8, 0.91, 1.25, o);
    }
  }
  for (const z of [10, 3, -4, -11]) {
    box(0, z, 4.7, 8, 0.86, 0.62, o);
    box(0, z, 4.4, 4, 0.65, 0.3, dark);
  }
  room(0, -20, 10, 9, 4.5, 0.3, white);
  for (let i = 0; i < 7; i++) box(0, -20, 5.1 + i * 0.78, 6, 0.56, 0.62, i % 2 ? white : o, null, i * 19 + 4);
  for (let i = 0; i < 4; i++) {
    const z = 5 - i * 5;
    box(0, z, 0, 3.8, 2.8, 0.12, dark);
    for (const k of [-1, 1]) box(k * 0.42, z, 0.12, 1.23, 0.28, 0.11, o, null, k * 37);
  }
  for (const k of [-1, 1]) {
    light(k * 3.15, -4, 2, 0xff8d24, 33);
    light(k * 3.15, -11, 2, 0x42bfff, 30);
    for (let j = 0; j < 8; j++) box(k * 5.6, -18.7 + j * 0.64, 0, 2.45, 0.64, 0.18 * (j + 1), j % 2 ? white : o).type = "floor";
  }
  return r;
}
// Derive the published expedition from the same recipe as the editor playtest.
function expedition() {
  const recipe = checked(woodland());
  woodlandDive(recipe.studio);
  return recipe;
}
export const tours = [
  ["woodland", "Woodland", "Orchard", "Follow the shore of a forest pond to a waterfall. Watch gusts move through the pines and ferns.", woodland],
  ["emberwick", "Emberwick", "Orchard", "Climb the old mill lane through a hillside village of timber cottages.", orchard],
  ["signal-nine", "Signal Nine", "Fjord", "Follow the orange causeway to a relay station between two pine ridges.", fjord],
  ["afterlight", "Afterlight", "Neon", "Explore a midnight arcade of stacked towers, skybridges and colored light.", neon],
  ["court-of-the-sun", "Court of the Sun", "Atrium", "Walk a double colonnade to the sun court and its terraced archive.", atrium],
  ["switchyard", "Switchyard", "Studio", "Take the high lanes or follow the arrows through a measured orange test course.", studio],
  ["woodland-dive", "Woodland Dive", "Orchard", "Meet Mira at the air station, dive into the forest spring and refill your tank. Open the Field journal to ask Mira about the ridge trail.", expedition],
];
export async function compile() {
  const out = [];
  for (const [slug, name, kit, summary, make] of tours) {
    const recipe = checked(make()),
      root = await stateRoot(recipe),
      s = recipe.studio;
    if (s.backdrop) sceneryMesh(s.backdrop.source);
    const info = {
      name,
      world: (await import("node:crypto"))
        .createHash("sha256")
        .update("forge:" + slug)
        .digest("hex")
        .slice(0, 24),
      date: Date.UTC(2026, 11, 15),
      parent: null,
      count: recipe.edits.length,
      seed: recipe.seed,
      thumb: thumbnail([], recipe),
      root,
    };
    const doc = { recipe, info };
    const size = await storageSize(doc);
    console.log(slug, s.blocks.length, s.plants?.length, size.encoded);
    if (!size.message) throw Error("Too large for a Forge post");
    out.push({ slug, name, kit, summary, doc });
  }
  return out;
}
