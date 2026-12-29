// A first rifle body for the Studio, made only of what a Studio model can hold today: a trial of the tool, not the
// finished item (docs/forge-rifle-trial.md). Original art: no maker's marks, and nothing measured from a real one.
//
//   node --import tsx sites/forge/rifle-trial/make-rifle.mjs     writes rifle.forge-model.json beside this file
//
// Millimetres, +y up, front toward -z, resting on y = 0: as an item is laid out (NSWP-17).
import { writeFileSync } from "node:fs";
import { readDraft, limit } from "../src/studio-model.ts";
import { modelTriangles } from "../src/studio-assets.ts";
import { writeModel, readModel } from "../src/studio-file.ts";
import { bodyBounds } from "../src/studio-bounds.ts";
import { maxDraft } from "../src/studio-limits.ts";

const parts = [];
const BORE = 192;

/** A plain part. `chamfer` trims all twelve edges of a box. */
function part(name, finish, shape, [x, y, z], [width, height, depth], chamfer = 0, yaw = 0) {
  parts.push({ id: parts.length + 1, name, shape, finish, x, y, z, width, height, depth, yaw,
    ...(chamfer ? { edits: [["Chamfer", chamfer, width, height, depth]] } : {}) });
}
const box = (name, finish, at, size, chamfer = 0) => part(name, finish, "Box", at, size, chamfer);

/** One part from rings of points: each list of rings is skinned and closed at both ends. Rings have an even count. */
function skin(name, finish, ...solids) {
  const points = [], faces = [];
  for (const rings of solids) {
    const n = rings[0].length, first = points.length, begin = faces.length;
    points.push(...rings.flat());
    const at = (r, i) => first + r * n + (i % n);
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < n; i++) faces.push([at(r, i), at(r, i + 1), at(r + 1, i + 1), at(r + 1, i)]);
    for (let i = 0; i < n / 2 - 1; i++) {
      faces.push([at(0, n - 1 - i), at(0, n - 2 - i), at(0, i + 1), at(0, i)]);
      faces.push([at(rings.length - 1, i), at(rings.length - 1, i + 1), at(rings.length - 1, n - 2 - i), at(rings.length - 1, n - 1 - i)]);
    }
    // Outward, whichever way the rings were written.
    const volume = faces.slice(begin).reduce((sum, f) => sum + [1, 2].reduce((v, j) => { const [a, b, c] = [f[0], f[j], f[j + 1]].map((k) => points[k]);
      return v + a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }, 0), 0);
    if (volume < 0) for (const f of faces.slice(begin)) f.reverse();
  }
  const low = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]))), high = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])));
  const size = low.map((v, k) => Math.max(2, Math.ceil((high[k] - v) / 2) * 2)), mid = low.map((v, k) => Math.round((v + high[k]) / 2));
  const local = points.flatMap((p) => p.map((v, k) => Math.round((1000 * (v - mid[k])) / size[k]) || 0));
  parts.push({ id: parts.length + 1, name, shape: "Box", finish, x: mid[0], y: mid[1], z: mid[2], width: size[0], height: size[1], depth: size[2], yaw: 0,
    edits: [["Mesh", points.length, ...local, ...faces.flat()]] });
}
/** A ring round the z axis, seen from the back: counterclockwise from +x. */
const round = (z, r, n = 12, x = 0, y = BORE, turn = 0.5) => Array.from({ length: n }, (_, i) => {
  const a = (2 * Math.PI * (i + turn)) / n;
  return [x + r * Math.cos(a), y + r * Math.sin(a), z];
});
/** The same along the x axis, for pins. */
const pin = (x, r, y, z, n = 6) => Array.from({ length: n }, (_, i) => { const a = (-2 * Math.PI * i) / n; return [x, y + r * Math.sin(a), z + r * Math.cos(a)]; });
/** An oblong with trimmed corners, across the z axis. */
const slab = (z, w, low, high, c = 4, x = 0) => [[w, low + c], [w, high - c], [w - c, high], [c - w, high], [-w, high - c], [-w, low + c], [c - w, low], [w - c, low]].map(([a, b]) => [x + a, b, z]);
/** The same lying flat, for things that stand up: at height y, from z0 to z1. */
const plan = (y, w, z0, z1, c = 4, drop = 0) => [[w - c, z0], [c - w, z0], [-w, z0 + c], [-w, z1 - c], [c - w, z1], [w - c, z1], [w, z1 - c], [w, z0 + c]].map(([a, z]) => [a, y + (drop * (z - z0)) / (z1 - z0), z]);
/** A strip of half width w and half thickness t that follows a line drawn on the side (z, y). */
const strip = (line, w, t) => line.map(([z, y], i) => {
  const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nz = (-(b[1] - a[1]) / l) * t, ny = ((b[0] - a[0]) / l) * t;
  return [[w, y + ny, z + nz], [-w, y + ny, z + nz], [-w, y - ny, z - nz], [w, y - ny, z - nz]];
});

// ---- barrel and brake
skin("Barrel", "Steel", [round(-452, 8), round(-300, 9)]);
skin("Brake", "Iron", [round(-472, 6), round(-498, 6), round(-498, 11), round(-494, 13), round(-452, 13), round(-446, 10)]);
for (const y of [BORE - 14, BORE + 8]) for (const z of [-486, -474, -462]) box("Brake slot", "Old brass", [0, y + 3, z], [22, 9, 5]);
box("Gas block", "Iron", [0, BORE + 6, -326], [28, 42, 30], 5);
box("Front post foot", "Iron", [0, BORE + 32, -326], [18, 12, 22], 3);
skin("Front ears", "Iron", strip([[-332, BORE + 36], [-329, BORE + 52], [-324, BORE + 60]], 9, 3), );
box("Front post", "Steel", [0, BORE + 50, -318], [3, 24, 3]);

// ---- handguard: dark core, open ribs over it
skin("Heat shield", "Steel", [round(-312, 17, 8), round(-14, 17, 8)]);
for (const s of [-1, 1]) {
  const bar = (low, high) => [slab(-308, 4, low, high, 2, s * 21), slab(-14, 4, low, high, 2, s * 21)];
  const rib = (z) => [[z + 12, BORE - 14], [z, BORE + 14]].map(([at, y]) => [[s * 21 + 4, y, at + 5], [s * 21 + 4, y, at - 5], [s * 21 - 4, y, at - 5], [s * 21 - 4, y, at + 5]]);
  skin(s < 0 ? "Left rails" : "Right rails", "Painted steel", bar(BORE + 12, BORE + 24), bar(BORE - 24, BORE - 12));
  skin(s < 0 ? "Left ribs" : "Right ribs", "Painted steel", ...[-300, -262, -224, -186, -148, -110, -72, -34].map(rib));
}
box("Handguard top", "Painted steel", [0, BORE + 24, -161], [36, 10, 294], 4);
box("Handguard floor", "Painted steel", [0, BORE - 25, -161], [40, 8, 294], 3);
skin("Collar", "Iron", [round(-18, 25, 12), round(-6, 27, 12), round(2, 27, 12)]);

// ---- receiver
skin("Upper receiver", "Painted steel", [slab(0, 17, 170, 214, 7), slab(8, 18, 168, 218, 7), slab(150, 18, 168, 218, 7), slab(186, 17, 170, 214, 7)]);
skin("Lower receiver", "Painted steel", [slab(2, 18, 118, 169, 4), slab(68, 18, 118, 169, 4), slab(74, 15, 134, 169, 4), slab(150, 15, 132, 169, 4), slab(192, 13, 152, 184, 4)]);
skin("Magazine well lip", "Steel", [plan(112, 21, -2, 74, 6), plan(122, 19, 0, 72, 6)]);
box("Top rail", "Iron", [0, BORE + 31, -62], [18, 8, 484], 2);
// A tooth is a part: at 14 mm apart the whole rail would take 35 of the 128 parts a model may have.
skin("Rail teeth front", "Iron", ...Array.from({ length: 13 }, (_, i) => { const z = -296 + i * 19; return [slab(z, 11, BORE + 33, BORE + 41, 3).filter((_, k) => k % 2 === 0), slab(z + 10, 11, BORE + 33, BORE + 41, 3).filter((_, k) => k % 2 === 0)]; }));
skin("Rail teeth back", "Iron", ...Array.from({ length: 11 }, (_, i) => { const z = -40 + i * 19; return [slab(z, 11, BORE + 33, BORE + 41, 3).filter((_, k) => k % 2 === 0), slab(z + 10, 11, BORE + 33, BORE + 41, 3).filter((_, k) => k % 2 === 0)]; }));
box("Casing port", "Iron", [18, 198, 66], [3, 20, 62], 1);
box("Bolt", "Steel", [19, 199, 76], [3, 14, 38], 1);
skin("Port cover", "Painted steel", [36, 96].map((z) => [[18, 188, z], [18, 186, z], [27, 178, z], [28, 180, z]]));
box("Deflector", "Painted steel", [20, 200, 108], [10, 16, 16], 4);
skin("Forward assist", "Iron", [round(128, 8, 8, 21, 196), round(150, 9, 8, 23, 196)]);
box("Charging handle", "Steel", [0, 213, 194], [44, 9, 14], 3);
box("Charging latch", "Iron", [-20, 213, 188], [12, 10, 18], 3);
box("Bolt catch", "Iron", [-17, 160, 84], [5, 26, 12], 2);
box("Magazine catch", "Iron", [17, 148, 80], [6, 10, 14], 2);
box("Selector", "Iron", [-17, 156, 132], [5, 7, 26], 2);
skin("Pins", "Steel", ...[[164, 10], [150, 104], [158, 126], [164, 176]].map(([y, z]) => [pin(-19, 4, y, z), pin(19, 4, y, z)]));

// ---- trigger and grip
skin("Trigger guard", "Iron", strip([[74, 130], [78, 108], [92, 100], [116, 100], [130, 112], [134, 128]], 6, 2));
skin("Trigger", "Steel", strip([[106, 136], [109, 124], [106, 114], [100, 108]], 3, 2.5));
skin("Grip", "Iron", [plan(136, 14, 132, 180, 6), plan(112, 14, 140, 180, 7), plan(74, 13, 151, 190, 7), plan(44, 14, 159, 202, 7), plan(36, 14, 162, 204, 7)]);
for (const [y, z] of [[96, 163], [84, 167], [72, 171]]) skin("Grip tape", "Linen", [plan(y - 5, 16, z - 21, z + 23, 8, -5), plan(y + 5, 16, z - 24, z + 20, 8, -5)]);

// ---- magazine: curved, with a slot that shows the rounds
const bend = (y) => 36 - 0.0016 * (120 - y) ** 2 - (120 - y) * 0.06;
const mag = (y, w = 12, l = 31, c = 4) => plan(y, w, bend(y) - l, bend(y) + l, c, -(120 - y) * 0.09);
skin("Magazine", "Iron", [mag(10), mag(40), mag(75), mag(124)]);
skin("Magazine foot", "Steel", [mag(0, 15, 35, 5), mag(12, 15, 35, 5)]);
for (const s of [-1, 1]) skin("Magazine ribs", "Iron", ...[-21, 21].map((at) => [20, 60, 106].map((y) => { const z = bend(y) + at; return [[s * 12 + 2, y, z - 4], [s * 12 - 2, y, z - 4], [s * 12 - 2, y, z + 4], [s * 12 + 2, y, z + 4]]; })));
for (const y of [26, 40, 54, 68, 82]) skin("Round", "Old brass", [round(bend(y) - 14, 5, 6, 0, y).map(([x, a, z]) => [x * 3, a, z]), round(bend(y) + 12, 5, 6, 0, y).map(([x, a, z]) => [x * 3, a, z])]);

// ---- stock: tube, body, pad, and a mend of cloth over a wooden cheek piece
skin("Stock tube", "Steel", [round(184, 15, 12, 0, 190), round(300, 15, 12, 0, 190)]);
skin("Tube nut", "Iron", [round(188, 20, 8, 0, 190), round(202, 20, 8, 0, 190)]);
skin("Stock", "Painted steel", [slab(236, 14, 168, 208, 6), slab(262, 18, 160, 212, 7), slab(330, 18, 128, 212, 7), slab(388, 18, 100, 213, 7)]);
skin("Butt pad", "Iron", [slab(388, 19, 96, 214, 6), slab(404, 19, 94, 215, 7), slab(410, 16, 98, 211, 7)]);
skin("Cheek piece", "Walnut", [slab(268, 14, 206, 220, 5), slab(282, 17, 206, 228, 7), slab(372, 17, 206, 228, 7), slab(384, 14, 206, 220, 5)]);
for (const [z, low] of [[292, 144], [306, 137], [360, 110]]) skin("Cloth wrap", "Linen", [slab(z, 21, low, 231, 8), slab(z + 13, 21, low - 6, 231, 8)]);
box("Sling loop", "Steel", [0, 112, 346], [8, 14, 20], 3);

// ---- the launcher under the barrel
const TUBE = 132;
skin("Launcher tube", "Painted steel", [round(-250, 17, 12, 0, TUBE), round(-286, 17, 12, 0, TUBE), round(-286, 23, 12, 0, TUBE), round(-272, 24, 12, 0, TUBE), round(-268, 21, 12, 0, TUBE), round(-84, 21, 12, 0, TUBE)]);
for (const z of [-236, -212, -188, -164]) skin("Launcher rib", "Iron", [round(z, 24, 12, 0, TUBE), round(z + 14, 24, 12, 0, TUBE)]);
box("Launcher breech", "Iron", [0, 138, -60], [40, 48, 56], 6);
box("Front clamp", "Steel", [0, 158, -254], [26, 12, 20], 3);
box("Back clamp", "Steel", [0, 163, -110], [26, 12, 24], 3);
skin("Launcher guard", "Iron", strip([[-84, 116], [-78, 98], [-52, 96], [-38, 116]], 5, 2));
skin("Launcher trigger", "Steel", strip([[-58, 118], [-60, 108], [-66, 103]], 3, 2));

// ---- flashlight on the left, laser on the right
const LX = -44, LY = BORE + 6;
skin("Flashlight", "Iron", [round(-300, 13, 12, LX, LY), round(-304, 13, 12, LX, LY), round(-304, 17, 12, LX, LY), round(-280, 16, 12, LX, LY), round(-268, 12, 12, LX, LY), round(-190, 12, 12, LX, LY), round(-182, 9, 12, LX, LY)]);
skin("Flashlight lens", "Porcelain", [round(-301, 12, 12, LX, LY), round(-298, 12, 12, LX, LY)]);
box("Flashlight clamp", "Steel", [-31, LY, -230], [14, 16, 26], 3);
skin("Flashlight tape", "Linen", [round(-216, 13.5, 8, LX, LY), round(-200, 13.5, 8, LX, LY)]);
box("Laser", "Painted steel", [37, BORE + 2, -262], [22, 26, 58], 4);
box("Laser clamp", "Steel", [27, BORE + 2, -262], [8, 18, 30], 2);
skin("Laser eye", "Embers", [round(-293, 4, 6, 37, BORE + 4), round(-290, 4, 6, 37, BORE + 4)]);

// ---- sight: an open frame with a pane in it
box("Sight foot", "Iron", [0, BORE + 47, 74], [30, 14, 62], 4);
for (const s of [-1, 1]) skin("Sight side", "Painted steel", [slab(48, 3, 246, 286, 2, s * 17), slab(76, 3, 246, 282, 2, s * 17)]);
box("Sight roof", "Painted steel", [0, 286, 62], [40, 5, 32], 2);
// Let 2 mm into the foot: a pane that only stands on it flickers there, for glass shows from behind too.
part("Sight pane", "Glass", "Box", [0, 264, 58], [30, 40, 2]);
skin("Sight knob", "Steel", [pin(18, 7, 243, 86, 8), pin(25, 7, 243, 86, 8)]);
box("Back sight", "Iron", [0, BORE + 48, 166], [24, 16, 14], 3);

const model = { version: 1, parts, next: parts.length + 1, grip: parts.find((p) => p.name === "Grip").id };
const b = bodyBounds(model, 100);
const stats = () => {
  const text = JSON.stringify(model), read = readDraft(text);
  const cages = [...read.meshes.values()];
  return { parts: `${parts.length} of ${limit}`, characters: `${text.length} of ${maxDraft}`, triangles: modelTriangles(model),
    points: cages.reduce((n, c) => n + c.points.length, 0), "most points in a part": Math.max(...cages.map((c) => c.points.length)),
    "needs the larger Studio": read.needs35, "size in mm": [b.w, b.h, b.d].join(" x "), finishes: [...new Set(parts.map((p) => p.finish))].join(", ") };
};
console.table(stats());
const text = writeModel(model, "Zone rifle, first body");
readModel(text);
writeFileSync(new URL("./rifle.forge-model.json", import.meta.url), text + "\n");
