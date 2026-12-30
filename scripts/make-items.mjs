// The starter items (protocol/17-items.md): a few small things to carry, made here in code.
//
//   node scripts/make-items.mjs
//
// It writes each model as a binary glTF named by its SHA-256 in sites/items/models/, and what describes each in
// sites/items/items.json, ready for `nswp sign-item`. Nothing is drawn from a file made elsewhere: every shape is
// a box or a prism written out below, so the same script always gives the same bytes and the same hash. The
// models are committed: a description names its file by hash, and a hash that moved would orphan every bag.
//
// Change a shape and its hash changes: the item must then be signed and published again, and the old file kept
// where it is for the bags that still name it.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BLASTER_CLIPS, BLASTER_PARTS, DART_PARTS, MATERIALS as BLASTER_MATERIALS, SIGHT as BLASTER_SIGHT, TINTS as BLASTER_TINTS } from "./blaster-model.mjs";
import { HELD as RIFLE_HELD, NOTE as RIFLE_NOTE, rifleGlb, RIFLE_SCRIPT, SHOOTS, SIZE as RIFLE_SIZE, TINTS as RIFLE_TINTS, TRACER_SIZE, tracerGlb } from "./rifle-model.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "sites", "items");
/** Where the files are served from: the world sites.json says keeps them (scripts/build-sites.mjs). */
const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8"));
const HOST = `${sites.worlds[sites.keepsItems].url}items/`;

// ---------------------------------------------------------------- shapes
// A shape is a list of triangles, each three points, with a material's name. Every solid here is convex, so its
// faces are turned outward by looking at which way they face from its own middle.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
function solid(material, tris) {
  const all = tris.flat();
  const mid = [0, 1, 2].map((i) => all.reduce((s, p) => s + p[i], 0) / all.length);
  return tris
    .filter(([a, b, c]) => Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-12)
    .map(([a, b, c]) => {
      const n = cross(sub(b, a), sub(c, a));
      const face = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      return { material, points: dot(n, sub(face, mid)) >= 0 ? [a, b, c] : [a, c, b] };
    });
}
/** A box, by its middle and its size. */
function box(material, [cx, cy, cz], [sx, sy, sz]) {
  const [x0, x1, y0, y1, z0, z1] = [cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2];
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const quads = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [3, 2, 6, 7], [1, 2, 6, 5], [0, 3, 7, 4]];
  return solid(material, quads.flatMap(([a, b, c, d]) => [[p[a], p[b], p[c]], [p[a], p[c], p[d]]]));
}
/** A prism standing on the y axis: `sides` flat faces, one radius at the bottom and another at the top. */
function prism(material, { r0, r1 = r0, y0, y1, sides = 8, at = [0, 0], turn = 0 }) {
  const ring = (r, y) => Array.from({ length: sides }, (_, i) => {
    const a = turn + (i / sides) * Math.PI * 2;
    return [at[0] + Math.cos(a) * r, y, at[1] + Math.sin(a) * r];
  });
  const low = ring(r0, y0);
  const high = ring(r1, y1);
  const tris = [];
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    tris.push([low[i], low[j], high[j]], [low[i], high[j], high[i]]);
    tris.push([[at[0], y0, at[1]], low[i], low[j]], [[at[0], y1, at[1]], high[i], high[j]]);
  }
  return solid(material, tris);
}
/** A shape turned about the z axis through a point, in degrees. */
function turned(shape, degrees, [px, py]) {
  const a = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return shape.map((t) => ({ ...t, points: t.points.map(([x, y, z]) => [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c, z]) }));
}

// ---------------------------------------------------------------- materials
const M = {
  brass: { color: [0.8, 0.6, 0.22], metal: 0.6, rough: 0.4 },
  glow: { color: [1, 0.84, 0.45], metal: 0, rough: 0.6, emit: [1, 0.7, 0.3] },
  iron: { color: [0.12, 0.12, 0.14], metal: 0.5, rough: 0.6 },
  leather: { color: [0.36, 0.1, 0.08], metal: 0, rough: 0.8 },
  paper: { color: [0.93, 0.88, 0.74], metal: 0, rough: 0.9 },
  enamel: { color: [0.2, 0.34, 0.43], metal: 0.2, rough: 0.35 },
  tea: { color: [0.42, 0.22, 0.08], metal: 0, rough: 0.3 },
  clay: { color: [0.62, 0.3, 0.18], metal: 0, rough: 0.9 },
  soil: { color: [0.1, 0.07, 0.05], metal: 0, rough: 1 },
  bark: { color: [0.16, 0.13, 0.12], metal: 0, rough: 0.9 },
  leaf: { color: [0.85, 0.62, 0.25], metal: 0.1, rough: 0.7 },
  leafDark: { color: [0.55, 0.38, 0.14], metal: 0.1, rough: 0.7 },
  wood: { color: [0.5, 0.36, 0.2], metal: 0, rough: 0.8 },
  amber: { color: [0.95, 0.72, 0.25], metal: 0, rough: 0.7 },
  teal: { color: [0.25, 0.65, 0.62], metal: 0, rough: 0.7 },
};

// ---------------------------------------------------------------- the items
const ITEMS = [
  {
    d: "brass-lantern",
    // By its iron handle, the bar at its top running across it: the fist round the bar, the palm toward its back.
    held: { grips: [{ at: [0, 0.417, -0.025], palm: [0, 0, 1], fingers: [0, -1, 0], close: "wrap", closed: 0.8 }], carry: "side" },
    title: "Brass lantern",
    summary: "A small lantern with a warm light, like the ones in the Grove's trees.",
    shape: [
      ...prism("brass", { r0: 0.07, y0: 0, y1: 0.03 }),
      ...prism("brass", { r0: 0.056, y0: 0.03, y1: 0.05 }),
      ...prism("glow", { r0: 0.046, y0: 0.05, y1: 0.25, sides: 6 }),
      ...[0, 1, 2, 3].flatMap((i) => box("brass", [Math.cos((i + 0.5) * (Math.PI / 2)) * 0.054, 0.15, Math.sin((i + 0.5) * (Math.PI / 2)) * 0.054], [0.008, 0.2, 0.008])),
      ...prism("brass", { r0: 0.08, r1: 0.03, y0: 0.25, y1: 0.31 }),
      ...prism("brass", { r0: 0.015, y0: 0.31, y1: 0.335 }),
      ...box("iron", [-0.03, 0.365, 0], [0.006, 0.06, 0.006]),
      ...box("iron", [0.03, 0.365, 0], [0.006, 0.06, 0.006]),
      ...box("iron", [0, 0.397, 0], [0.066, 0.006, 0.006]),
    ],
  },
  {
    d: "old-book",
    // By its fore-edge, hanging at the side, the hand round its pages.
    held: { grips: [{ at: [0.085, 0.17, 0], palm: [-1, 0, 0], fingers: [0, -1, 0], close: "wrap", closed: 0.4 }], carry: "side" },
    title: "Old book",
    summary: "A worn book with a leather cover. Nobody has said what is in it.",
    shape: [
      ...box("leather", [0, 0.12, 0.0195], [0.17, 0.24, 0.006]),
      ...box("leather", [0, 0.12, -0.0195], [0.17, 0.24, 0.006]),
      ...box("leather", [-0.082, 0.12, 0], [0.006, 0.24, 0.045]),
      ...box("paper", [0.004, 0.12, 0], [0.156, 0.228, 0.033]),
      ...box("brass", [0, 0.19, 0.0228], [0.11, 0.012, 0.0008]),
      ...box("brass", [0, 0.05, 0.0228], [0.11, 0.012, 0.0008]),
    ],
  },
  {
    d: "tin-mug",
    // Pinched by its handle as a teacup (the 3D artist: the Docent's hand is wider than the mug is tall), carried
    // level: the pinch 5 cm along the fingers and 4 cm out of the palm, on the handle's bar.
    held: { grips: [{ at: [0.111, 0.0525, 0.05], palm: [-1, 0, 0], fingers: [0, 0, -1], close: "pinch" }], carry: "level" },
    title: "Tin mug",
    summary: "An enamel mug of tea that never goes cold.",
    shape: [
      ...prism("enamel", { r0: 0.04, r1: 0.043, y0: 0, y1: 0.095, sides: 12 }),
      ...prism("tea", { r0: 0.037, y0: 0.095, y1: 0.097, sides: 12 }),
      ...box("enamel", [0.056, 0.075, 0], [0.03, 0.008, 0.012]),
      ...box("enamel", [0.056, 0.03, 0], [0.03, 0.008, 0.012]),
      ...box("enamel", [0.071, 0.0525, 0], [0.008, 0.053, 0.012]),
    ],
  },
  {
    d: "lantern-seedling",
    // Round its pot, carried upright.
    held: { grips: [{ at: [0.062, 0.04, 0], palm: [-1, 0, 0], fingers: [0, 0, -1], close: "wrap", closed: 0.35 }], carry: "level" },
    title: "Lantern-tree seedling",
    summary: "A seedling of the Grove's lantern trees, in a clay pot. Its tip already glows.",
    shape: [
      ...prism("clay", { r0: 0.05, r1: 0.066, y0: 0, y1: 0.08, sides: 10 }),
      ...prism("soil", { r0: 0.058, y0: 0.08, y1: 0.083, sides: 10 }),
      ...prism("bark", { r0: 0.012, r1: 0.008, y0: 0.083, y1: 0.36, sides: 6 }),
      ...prism("leafDark", { r0: 0.11, r1: 0.03, y0: 0.17, y1: 0.225, sides: 6 }),
      ...prism("leaf", { r0: 0.085, r1: 0.022, y0: 0.25, y1: 0.305, sides: 6, turn: Math.PI / 6 }),
      ...prism("leafDark", { r0: 0.06, r1: 0.012, y0: 0.33, y1: 0.385, sides: 6 }),
      ...prism("glow", { r0: 0.014, r1: 0, y0: 0.385, y1: 0.42, sides: 4 }),
    ],
  },
  {
    d: "paper-pinwheel",
    // By its stick, low, upright before the body: the stick in the fist, 2.5 cm out of the palm, 3 cm along it.
    held: { grips: [{ at: [0.025, 0.08, 0.03], palm: [-1, 0, 0], fingers: [0, 0, -1], close: "wrap", closed: 0.85 }], carry: "level" },
    title: "Paper pinwheel",
    summary: "A pinwheel of folded paper on a stick.",
    shape: [
      ...box("wood", [0, 0.17, 0], [0.012, 0.34, 0.012]),
      ...prism("brass", { r0: 0.012, y0: -0.006, y1: 0.006, sides: 8 }).map((t) => ({ ...t, points: t.points.map(([x, y, z]) => [x, z + 0.34, y + 0.016]) })),
      ...[0, 1, 2, 3].flatMap((i) => turned(box(i % 2 ? "teal" : "amber", [0.062, 0.34 + 0.02, 0.012], [0.11, 0.05, 0.003]), 20 + i * 90, [0, 0.34])),
    ],
  },
];

// ---------------------------------------------------------------- a binary glTF
function glb(shape) {
  const names = [...new Set(shape.map((t) => t.material))];
  const round = (x) => Math.round(x * 1e5) / 1e5;
  const json = { asset: { version: "2.0", generator: "nswp make-items" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [] }], materials: [], buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [] };
  const parts = [];
  let offset = 0;
  const view = (bytes, target) => {
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target });
    parts.push(new Uint8Array(bytes.buffer));
    offset += bytes.byteLength;
    return json.bufferViews.length - 1;
  };
  for (const name of names) {
    const m = M[name];
    const tris = shape.filter((t) => t.material === name);
    const pos = new Float32Array(tris.flatMap((t) => t.points.flat().map(round)));
    const nor = new Float32Array(tris.flatMap((t) => { const n = unit(cross(sub(t.points[1], t.points[0]), sub(t.points[2], t.points[0]))).map(round); return [...n, ...n, ...n]; }));
    const count = tris.length * 3;
    const xs = [0, 1, 2].map((i) => Array.from({ length: count }, (_, k) => pos[k * 3 + i]));
    json.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...m.color, 1], metallicFactor: m.metal, roughnessFactor: m.rough }, ...(m.emit ? { emissiveFactor: m.emit } : {}) });
    json.accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count, type: "VEC3", min: xs.map((x) => Math.min(...x)), max: xs.map((x) => Math.max(...x)) });
    json.accessors.push({ bufferView: view(nor, 34962), componentType: 5126, count, type: "VEC3" });
    json.meshes[0].primitives.push({ attributes: { POSITION: json.accessors.length - 2, NORMAL: json.accessors.length - 1 }, material: json.materials.length - 1 });
  }
  json.buffers[0].byteLength = offset;
  const pad = (bytes, fill) => {
    const padded = new Uint8Array(bytes.length + ((4 - (bytes.length % 4)) % 4)).fill(fill);
    padded.set(bytes);
    return padded;
  };
  const head = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const bin = new Uint8Array(offset);
  let at = 0;
  for (const p of parts) {
    bin.set(p, at);
    at += p.length;
  }
  const body = pad(bin, 0);
  const file = new Uint8Array(12 + 8 + head.length + 8 + body.length);
  const v = new DataView(file.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, file.length, true);
  v.setUint32(12, head.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  file.set(head, 20);
  v.setUint32(20 + head.length, body.length, true);
  v.setUint32(24 + head.length, 0x004e4942, true);
  file.set(body, 28 + head.length);
  return file;
}

// ---------------------------------------------------------------- a thing with parts that move
// The first five items are one still shape each, and are written exactly as they were: their files are named by
// their bytes, and those names are published. A thing with moving parts is written by this, apart: each part is a
// node of its own, and an animation moves the nodes.
function glbMoving(parts, clips, M) {
  const names = [...new Set(parts.flatMap((p) => p.shape.map((t) => t.material)))];
  const round = (x) => Math.round(x * 1e5) / 1e5;
  const json = {
    asset: { version: "2.0", generator: "nswp make-items" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "all", children: parts.filter((p) => !p.under).map((p) => parts.indexOf(p) + 1) }, ...parts.map((p) => ({ name: p.name, mesh: parts.indexOf(p), ...(parts.some((c) => c.under === p.name) ? { children: parts.filter((c) => c.under === p.name).map((c) => parts.indexOf(c) + 1) } : {}) }))],
    meshes: [],
    materials: names.map((name) => ({ name, pbrMetallicRoughness: { baseColorFactor: [...M[name].color, M[name].alpha ?? 1], metallicFactor: M[name].metal, roughnessFactor: M[name].rough }, ...(M[name].emit ? { emissiveFactor: M[name].emit } : {}), ...(M[name].alpha === undefined ? {} : { alphaMode: "BLEND" }) })),
    animations: [],
    buffers: [{ byteLength: 0 }],
    bufferViews: [],
    accessors: [],
  };
  const chunks = [];
  let offset = 0;
  const view = (bytes, target) => {
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
    chunks.push(new Uint8Array(bytes.buffer));
    offset += bytes.byteLength;
    return json.bufferViews.length - 1;
  };
  for (const part of parts) {
    const mesh = { name: part.name, primitives: [] };
    for (const name of names) {
      const tris = part.shape.filter((t) => t.material === name);
      if (!tris.length) continue;
      const pos = new Float32Array(tris.flatMap((t) => t.points.flat().map(round)));
      // A shape that says which way each corner faces is shaded as round; one that doesn't, as flat faces.
      const nor = new Float32Array(tris.flatMap((t) => { if (t.normals) return t.normals.flat().map(round); const n = unit(cross(sub(t.points[1], t.points[0]), sub(t.points[2], t.points[0]))).map(round); return [...n, ...n, ...n]; }));
      const count = tris.length * 3;
      const xs = [0, 1, 2].map((i) => Array.from({ length: count }, (_, k) => pos[k * 3 + i]));
      json.accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count, type: "VEC3", min: xs.map((x) => Math.min(...x)), max: xs.map((x) => Math.max(...x)) });
      json.accessors.push({ bufferView: view(nor, 34962), componentType: 5126, count, type: "VEC3" });
      mesh.primitives.push({ attributes: { POSITION: json.accessors.length - 2, NORMAL: json.accessors.length - 1 }, material: names.indexOf(name) });
    }
    json.meshes.push(mesh);
  }
  for (const clip of clips) {
    const animation = { name: clip.name, samplers: [], channels: [] };
    for (const move of clip.moves) {
      const times = new Float32Array(move.times);
      const values = new Float32Array(move.values.flat().map(round));
      json.accessors.push({ bufferView: view(times), componentType: 5126, count: times.length, type: "SCALAR", min: [Math.min(...times)], max: [Math.max(...times)] });
      json.accessors.push({ bufferView: view(values), componentType: 5126, count: move.values.length, type: move.path === "rotation" ? "VEC4" : "VEC3" });
      animation.samplers.push({ input: json.accessors.length - 2, output: json.accessors.length - 1, interpolation: "LINEAR" });
      animation.channels.push({ sampler: animation.samplers.length - 1, target: { node: parts.findIndex((p) => p.name === move.node) + 1, path: move.path } });
    }
    json.animations.push(animation);
  }
  json.buffers[0].byteLength = offset;
  const pad = (bytes, fill) => {
    const padded = new Uint8Array(bytes.length + ((4 - (bytes.length % 4)) % 4)).fill(fill);
    padded.set(bytes);
    return padded;
  };
  const head = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const bin = new Uint8Array(offset);
  let at = 0;
  for (const c of chunks) {
    bin.set(c, at);
    at += c.length;
  }
  const body = pad(bin, 0);
  const file = new Uint8Array(12 + 8 + head.length + 8 + body.length);
  const v = new DataView(file.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, file.length, true);
  v.setUint32(12, head.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  file.set(head, 20);
  v.setUint32(20 + head.length, body.length, true);
  v.setUint32(24 + head.length, 0x004e4942, true);
  file.set(body, 28 + head.length);
  return file;
}
/** A prism lying along z, from `z0` back to `z1`, at height `y`: a barrel. */
const along = (material, o) => prism(material, { r0: o.r0, r1: o.r1 ?? o.r0, y0: o.z0, y1: o.z1, sides: o.sides ?? 10 }).map((t) => ({ ...t, points: t.points.map(([x, y, z]) => [x, z + o.y, y]) }));
/** A turn about the x axis, as glTF says one: x, y, z, w. */
const tip = (degrees) => [Math.sin((degrees * Math.PI) / 360), 0, 0, Math.cos((degrees * Math.PI) / 360)];

// ---------------------------------------------------------------- the dart blaster
// A toy: bright plastic, and nothing about it like a firearm. It points away from whoever holds it (toward -z).
// What it does is its script's to say, below. Its sounds are the owner's to pick by ear before it is signed: until
// then it is a draft, written to drafts.json and signed by nobody.
// The blaster has materials of its own (blaster-model.mjs): the ones above belong to the items already published,
// whose files are named by their bytes, and are never touched.
const BLASTER_SCRIPT = `// Dart blaster: five darts, then a reload, and no end of darts. Its note says how far a dart flies, how many it holds,
// how long a reload takes, and which sound and pose go with each moment, and the kit keeps the count
// (docs/plans/games-with-items.md). This says only that a press fires.
item.on("use", function () {
  item.send("dart");
});
`;

// ---------------------------------------------------------------- written out
/**
 * Where it is held from (protocol/17-items.md, "Where it is held from"), its points said from where the kit stands
 * it (`drawn`); its ways are the same in either space.
 */
const heldAs = (held, drawn) =>
  held
    ? {
        grips: held.grips.map((g) => ({ ...g, at: drawn(g.at), ...(g.trigger ? { trigger: drawn(g.trigger) } : {}) })),
        carry: held.carry,
        ...(held.muzzle ? { muzzle: drawn(held.muzzle) } : {}),
      }
    : {};
mkdirSync(join(out, "models"), { recursive: true });
const described = [];
const made = new Set();
for (const item of ITEMS) {
  const points = item.shape.flatMap((t) => t.points);
  const span = [0, 1, 2].map((i) => [Math.min(...points.map((p) => p[i])), Math.max(...points.map((p) => p[i]))]);
  const mm = (x) => Math.round(x * 1000) / 1000;
  const size = span.map(([a, b]) => mm(b - a));
  // As the kit draws it: stood on the middle of its base. Its hit box and where it is held are said from there.
  const base = [(span[0][0] + span[0][1]) / 2, span[1][0], (span[2][0] + span[2][1]) / 2];
  const drawn = (p) => p.map((x, i) => mm(x - base[i]));
  const bytes = glb(item.shape);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(out, "models", `${sha256}.glb`), bytes);
  made.add(`${sha256}.glb`);
  described.push({
    d: item.d,
    title: item.title,
    summary: item.summary,
    model: { url: `${HOST}${sha256}.glb`, sha256 },
    size,
    colliders: [{ shape: "box", centre: [0, mm(size[1] / 2), 0], size }],
    behaviors: ["holdable"],
    fits: ["place", "hand-left", "hand-right"],
    ...heldAs(item.held, drawn),
  });
  console.log(`${item.d}: ${item.shape.length} triangles, ${bytes.length} bytes, ${size.join(" × ")} m, ${sha256.slice(0, 12)}…`);
}
writeFileSync(join(out, "items.json"), `${JSON.stringify(described, null, 2)}\n`);

// The drafts: described, and signed by nobody yet.
const keep = (bytes, ext) => {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(out, "models", `${sha256}.${ext}`), bytes);
  made.add(`${sha256}.${ext}`);
  return { url: `${HOST}${sha256}.${ext}`, sha256 };
};
const boxOf = (shape) => {
  const points = shape.flatMap((t) => t.points);
  return [0, 1, 2].map((i) => Math.round((Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i]))) * 1000) / 1000);
};
const blasterShape = BLASTER_PARTS.flatMap((p) => p.shape);
// Where a point of the side view is, as the kit draws it: a model is stood on the middle of its base.
const blasterDrawn = (() => {
  const points = blasterShape.flatMap((t) => t.points);
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])));
  return ([x, v, z]) => [x - (lo[0] + hi[0]) / 2, v - lo[1], z - (lo[2] + hi[2]) / 2].map((n) => Math.round(n * 1000) / 1000);
})();
// Where its sight is, as the kit draws it: a model is stood on the middle of its base, so the point is said from there.
const sightAt = (() => {
  const points = blasterShape.flatMap((t) => t.points);
  const [lo, hi] = [0, 1, 2].reduce((acc, i) => [[...acc[0], Math.min(...points.map((p) => p[i]))], [...acc[1], Math.max(...points.map((p) => p[i]))]], [[], []]);
  const mm = (x) => Math.round(x * 1000) / 1000;
  return [mm(0 - (lo[0] + hi[0]) / 2), mm(BLASTER_SIGHT.v - lo[1]), mm(-BLASTER_SIGHT.u - (lo[2] + hi[2]) / 2)];
})();
// Sounds the owner has picked are kept beside the models, each under the name the script and the dart use.
// A sound may have more takes than one, named `<name>-2` up to `<name>-4`: the kit plays one of them each time.
const SOUND_NAMES = ["equip", "unequip", "reload", "fire", "impact", "impact-2", "fall", "hit", "tick"];
/** What the blaster needs before it is signed: one of each of these. */
const NEEDED = ["equip", "unequip", "reload", "fire", "impact", "fall", "hit", "tick"];
const picked = Object.fromEntries(SOUND_NAMES.filter((name) => existsSync(join(out, "sounds", `${name}.ogg`))).map((name) => [name, keep(readFileSync(join(out, "sounds", `${name}.ogg`)), "ogg")]));
const has = (name) => (picked[name] ? { [({ impact: "lands", fall: "drops", hit: "strikes", tick: "tells" })[name]]: name } : {});
const drafts = [
  {
    d: "dart-blaster",
    title: "Dart blaster",
    summary: "A toy blaster. Five foam darts, then a reload. Darts stick where they land for a moment, then drop off.",
    model: keep(glbMoving(BLASTER_PARTS, BLASTER_CLIPS, BLASTER_MATERIALS), "glb"),
    size: boxOf(blasterShape),
    behaviors: ["holdable"],
    fits: ["hand-left", "hand-right"],
    script: keep(new TextEncoder().encode(BLASTER_SCRIPT), "js"),
    ...(Object.keys(picked).length ? { sounds: picked } : {}),
    sends: [{ name: "dart", model: keep(glbMoving(DART_PARTS, [], BLASTER_MATERIALS), "glb"), size: boxOf(DART_PARTS[0].shape), ...has("impact"), ...has("fall"), ...has("hit"), ...has("tick"), trail: 0.22, speed: 40, stick: 3, spread: 0.015 }],
    // Five to a load, a 1.4 s reload; and which of its poses and sounds go with each moment: pose<n> as it is fired
    // with n left, reload with pose5 as a reload begins (the darts back in), fire, reload, equip and unequip.
    rounds: [{ of: "dart", count: 5, reload: 1.4 }],
    clips: { reload: "reload", rounds: "pose#" },
    plays: { use: "fire", reload: "reload", held: "equip", away: "unequip" },
    effects: [{ of: "dart", state: "health", take: 1 }],
    does: { use: "Fire", second: "Reload" },
    // Aimed by its sight: an eye brought to that point sees a little narrower, as through a toy scope.
    aim: { at: sightAt, zoom: 0.6 },
    // Held by its grip, raked back: the palm on its right side, the fingers forward round it, the index along the
    // frame to the trigger in its guard; the other hand cupped under the fist. Its darts leave the barrel's mouth.
    // Each point from the side view (u along the barrel, v up, x across), as the shape is drawn.
    grips: [
      { at: blasterDrawn([0.0225, 0.05, -0.0367]), palm: [-1, 0, 0], fingers: [0, -0.25, -1], close: "wrap", trigger: blasterDrawn([0, 0.086, -0.093]) },
      { at: blasterDrawn([0, -0.03, -0.03]), palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: 0.5 },
    ],
    carry: "aimed",
    muzzle: blasterDrawn([0, 0.135, -0.299]),
    // Two colours are the holder's to choose: the rear, muzzle and magazine; and the darts, with everything that glows.
    tints: [
      { slot: "accent", label: "Accent", color: BLASTER_TINTS.accent },
      { slot: "dart", label: "Darts", color: BLASTER_TINTS.dart },
    ],
  },
];
// With every sound picked it is no longer a draft: it is written with the rest, to be signed. Until then it waits.
const ready = NEEDED.every((name) => picked[name]);
if (ready) {
  described.push(...drafts);
  writeFileSync(join(out, "items.json"), `${JSON.stringify(described, null, 2)}\n`);
}
const waiting = ready ? [] : [...drafts];
for (const d of drafts) console.log(`${ready ? "ready to sign" : "draft"} ${d.d}: ${d.size.join(" × ")} m, model ${d.model.sha256.slice(0, 12)}…, script ${d.script.sha256.slice(0, 12)}…, sounds: ${Object.keys(d.sounds ?? {}).join(", ") || "none picked yet"}`);
// ---------------------------------------------------------------- the rifle
// Its shape, its clips, where it is held and every number of how it shoots are rifle-model.mjs's; its sounds are
// rifle-sounds.mjs's, kept in sites/items/sounds/rifle. This puts them together into what describes it.
// It is a draft until its signed note (rifle.event.json) is beside the others; then it is written with them.
const rifleSounds = Object.fromEntries(["equip", "unequip", "fire", "fire-2", "fire-3", "fire-4", "reload", "dry", "impact", "hit", "tick"].map((name) => [name, keep(readFileSync(join(out, "sounds", "rifle", `${name}.ogg`)), "ogg")]));
const rifle = {
  d: "rifle",
  title: "Rifle",
  summary: `A game rifle. ${SHOOTS.count} rounds, one shot for each press, then a reload. Every fourth round leaves a streak of light.`,
  model: keep(rifleGlb(), "glb"),
  size: RIFLE_SIZE,
  behaviors: ["holdable"],
  fits: ["hand-left", "hand-right"],
  script: keep(new TextEncoder().encode(RIFLE_SCRIPT), "js"),
  sounds: rifleSounds,
  sends: [{ name: SHOOTS.sends, model: keep(tracerGlb(), "glb"), size: TRACER_SIZE, lands: "impact", strikes: "hit", tells: "tick", ...RIFLE_NOTE.flight }],
  rounds: RIFLE_NOTE.rounds,
  clips: { use: "fire", reload: "reload", rounds: "pose#" },
  plays: { use: "fire", reload: "reload", held: "equip", away: "unequip", empty: "dry" },
  effects: RIFLE_NOTE.effects,
  does: { use: "Fire", second: "Reload" },
  ...RIFLE_HELD,
  tints: [{ slot: "tracer", label: "Tracers", color: RIFLE_TINTS.tracer }],
};
const rifleSigned = existsSync(join(out, "rifle.event.json"));
(rifleSigned ? described : waiting).push(rifle);
writeFileSync(join(out, "items.json"), `${JSON.stringify(described, null, 2)}\n`);
writeFileSync(join(out, "drafts.json"), `${JSON.stringify(waiting, null, 2)}\n`);
console.log(`${rifleSigned ? "signed" : "draft"} rifle: ${rifle.size.join(" × ")} m, model ${rifle.model.sha256.slice(0, 12)}…, script ${rifle.script.sha256.slice(0, 12)}…, tracer ${rifle.sends[0].model.sha256.slice(0, 12)}…`);

// ---------------------------------------------------------------- the hats
// The twelve hats (docs/backlog/hats.md), worn on the Docent's head (protocol/17-items.md, "Worn things"). Unlike
// everything above, each is the 3D artist's own file, not made here: bitportal-art 552b432,
// `assets/robot/docent/hats/<name>.glb`, copied into models/ under its SHA-256. This only reads each file and writes
// what describes it, in sites/items/hats.json, ready for `sign-as … sign-item`. It is offered in no world (the owner:
// only the dart blaster is); a hat reaches a bag through "Your look" (docs/plans/docent-figure.md, phase 3). Its
// tints are the file's own `tint:<part>` materials, each with the colour the artist gave it.
const core = await import(join(root, "packages", "core", "dist", "index.js"));
const HATS = [
  { d: "horns", title: "Horns", summary: "Two curved horns, each with a collar at its base.", sha256: "fb51ead4d93e148c64edc24c73394ff9c9067480d5069f5a9d2674ad27b463de", tints: { horns: "Horns", collars: "Collars" } },
  { d: "aerial", title: "TV aerial", summary: "Two wires in a V on a small base, with a glowing bead on each tip.", sha256: "d5988d1735e4c26e821cd7c554e2fc96336027f88a672aa2e84d0f49ba90b892", tints: { base: "Base", wires: "Wires", beads: "Beads" } },
  { d: "bubbles", title: "Bubbles", summary: "A diver's air hose from a valve, with glowing bubbles that rise from it and fade.", sha256: "5069be02e1b66a260fc85726ec4abcf837f8364e3fa7056f7d22698295a610cc", tints: { valve: "Valve", hose: "Hose", bubbles: "Bubbles" }, moves: true },
  { d: "party", title: "Party hat", summary: "A striped cone with a glowing pom on top.", sha256: "ecb5b3568bbcf1aa52b02e3a08faca16c4585073993c288ac9c8e3b4ccc0d994", tints: { cone: "Cone", stripes: "Stripes", pom: "Pom" } },
  { d: "propeller", title: "Propeller cap", summary: "A cap with a propeller on a glowing hub, turning slowly.", sha256: "4a981b8906154964f4df04f9b427e0378341d254777b80f1dd415d640b704b86", tints: { cap: "Cap", blades: "Blades", hub: "Hub" }, moves: true },
  { d: "sprout", title: "Sprout", summary: "A short stem with two leaves, growing from the top of the head.", sha256: "11eb2004228dee13aab9e46d58e8952b25f6a008654814a19f4f9998029170d6", tints: { stem: "Stem", leaves: "Leaves" } },
  { d: "crown", title: "Crown", summary: "A small crown set with glowing gems.", sha256: "0396100ac71925262e327810a6bb85c1566503d8662f378de5f8ab03ef4d7694", tints: { crown: "Crown", gems: "Gems" } },
  { d: "ears", title: "Cat ears", summary: "Two pointed ears, glowing inside.", sha256: "047c29f489ac06f95395668f41120260fab01bf6a250dc322edfc7c62f8acfef", tints: { ears: "Ears", inner: "Inside" } },
  { d: "bulb", title: "Light bulb", summary: "A bulb on a small base, its glass glowing.", sha256: "b88199262d79a7887fc4defeff58e3be52d92ad15fddc3605e6723dd14746f64", tints: { base: "Base", glass: "Glass" } },
  { d: "dish", title: "Satellite dish", summary: "A small dish on a stalk, with a glowing tip.", sha256: "7378b0adbc3c48674ff3ad0beb4d509f0833996d08cedadfc1a21c534ea12859", tints: { dish: "Dish", stalk: "Stalk", tip: "Tip" } },
  { d: "flame", title: "Pilot flame", summary: "A small burner with a glowing flame on it.", sha256: "73f74a7f8b5ea6e0ae083a014c1dde9b7921f0bc6568a00fa8a1719c4f50f077", tints: { burner: "Burner", flame: "Flame" } },
  { d: "unihorn", title: "Unihorn", summary: "One glowing horn, with a collar at its base.", sha256: "701d1cd882ef88e4a610ec21eb082d538a4a85b1010dcf03d3e055359d0b27cd", tints: { horn: "Horn", collar: "Collar" } },
];
const hats = HATS.map((h) => {
  const file = join(out, "models", `${h.sha256}.glb`);
  if (!existsSync(file)) throw new Error(`${h.d}: its file isn't in sites/items/models/ (${h.sha256}.glb): copy it from bitportal-art 552b432.`);
  const bytes = new Uint8Array(readFileSync(file));
  if (createHash("sha256").update(bytes).digest("hex") !== h.sha256) throw new Error(`${h.d}: ${h.sha256}.glb isn't the file its name says.`);
  // Within a hat's limits, as every wearer's kit holds it (HAT_BUDGET): what a crowd of wearers can afford.
  const read = core.readGlb(bytes, core.HAT_BUDGET);
  if (!read.ok) throw new Error(`${h.d}: over a hat's limits (${read.why}).`);
  const measured = core.measureGlb(bytes);
  // Its tints are the file's own, each named here for the menu: none missing, none made up.
  const inFile = measured.tints.map((t) => t.slot).sort();
  if (JSON.stringify(inFile) !== JSON.stringify(Object.keys(h.tints).sort())) throw new Error(`${h.d}: its file's tints are ${inFile.join(", ")}, and this names ${Object.keys(h.tints).join(", ")}.`);
  if (h.moves && !read.count.animations.includes("idle")) throw new Error(`${h.d}: it should move by a clip named idle, and its file has none.`);
  made.add(`${h.sha256}.glb`);
  const input = {
    d: h.d,
    title: h.title,
    summary: h.summary,
    model: { url: `${HOST}${h.sha256}.glb`, sha256: h.sha256 },
    size: measured.size,
    behaviors: ["wearable"],
    fits: ["head"],
    ...(h.moves ? { clips: { idle: "idle" } } : {}),
    tints: measured.tints.map((t) => ({ slot: t.slot, label: h.tints[t.slot], color: t.color })),
  };
  // As the core takes it: an item, worn on the head.
  const made1 = core.buildItem({ ...input, now: 1_800_000_000 });
  if (!made1 || !core.canBeWorn(core.parseItem({ ...made1, id: "0".repeat(64), pubkey: "1".repeat(64), sig: "2".repeat(128) }) ?? { behaviors: [], fits: [] })) throw new Error(`${h.d}: not a hat as the core reads one.`);
  console.log(`hat ${h.d}: ${read.count.triangles} triangles, ${(bytes.length / 1000).toFixed(1)} KB, ${measured.size.join(" × ")} m, tints ${input.tints.map((t) => t.slot).join(", ")}${h.moves ? ", moves" : ""}`);
  return input;
});
writeFileSync(join(out, "hats.json"), `${JSON.stringify(hats, null, 2)}\n`);

// A model no item names any more is still named by the bags that hold the older one: it is kept, and said.
const older = readdirSync(join(out, "models")).filter((f) => !made.has(f));
if (older.length) console.log(`kept, and named by no item now: ${older.join(", ")}`);
