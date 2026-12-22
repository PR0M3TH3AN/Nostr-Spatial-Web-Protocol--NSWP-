// A species is a small list of numbers. One recipe and a seed give one plant, and every seed gives another. A world
// saves the numbers, never the shape, with the version of the grower that reads them: a later grower gets a new
// version, so a saved forest never moves. Lengths are in metres, angles in degrees, and plants have their real size.
import * as T from "three";
import type { Detail } from "./detail.js";

export const GROWER = 1;
/** A middle value and how far a plant may stray from it, either way. */
export type Vary = readonly [middle: number, stray: number];
export type Trunk = {
  height: Vary;
  /** Across at chest height, the top as a share of that, and the foot as a share of it. */
  width: Vary; top: number; foot: number;
  /** How far the top stands beside the foot, as a share of the height. It leans at the foot and rises again. */
  lean: Vary;
  bark: number;
};
/** Long leaves from the top of the trunk: a palm's, a tree fern's. */
export type Fronds = {
  leaf: (typeof leaves)[number];
  count: Vary; length: Vary; width: number;
  /** Degrees above level of the youngest and the oldest, and how much the tip hangs. */
  young: number; old: number; hang: number;
  /** Degrees that both halves fold down from the rib. */
  fold: number;
  /** Bare stalk, as a share of the length. */
  stalk: number;
  fresh: number; aged: number;
  /** Dry leaves that still hang below the crown. */
  dead: Vary; dry: number;
};
export type Fruit = { count: Vary; size: number; tone: number };
/** `far` is how light its far picture is, set beside the near plant under the same suns. */
export type PlantRecipe = { version: typeof GROWER; far: number; trunk: Trunk; fronds: Fronds; fruit?: Fruit };

export const recipes = {
  // Kew and FAO: 20 to 30 m when old, leaves 4 to 6 m, 25 to 35 of them, a trunk about 30 cm across on a swollen foot.
  coconut: {
    version: GROWER, far: 0.7,
    trunk: { height: [14, 4], width: [0.3, 0.04], top: 0.62, foot: 1.75, lean: [0.2, 0.18], bark: 0xc4b39c },
    fronds: { leaf: "feather", count: [31, 4], length: [5.2, 0.7], width: 0.66, young: 80, old: -34, hang: 88, fold: 38, stalk: 0.17, fresh: 0xa3c94e, aged: 0xc0bb58, dead: [2, 2], dry: 0xb58d5c },
    fruit: { count: [8, 5], size: 0.16, tone: 0xb3bd4e },
  },
  // Victoria's herbarium and Wikipedia on Sphaeropteris cooperi: up to 12 to 15 m, a trunk 15 to 30 cm across, leaves of 3.5 to 6 m.
  treefern: {
    version: GROWER, far: 0.62,
    trunk: { height: [4.6, 2.1], width: [0.21, 0.04], top: 0.85, foot: 1.9, lean: [0.07, 0.07], bark: 0x5d4632 },
    fronds: { leaf: "fern", count: [21, 4], length: [3.3, 0.5], width: 0.62, young: 66, old: -8, hang: 62, fold: 10, stalk: 0.12, fresh: 0x86b04a, aged: 0x6f9a48, dead: [4, 3], dry: 0x7d5a3a },
  },
  // Cultivated bananas stand 2 to 9 m; the trunk is rolled leaf sheaths, not wood.
  banana: {
    version: GROWER, far: 0.98,
    trunk: { height: [2.5, 0.8], width: [0.24, 0.04], top: 0.6, foot: 1.35, lean: [0.06, 0.06], bark: 0x94935c },
    fronds: { leaf: "broad", count: [9, 2], length: [2.5, 0.45], width: 0.34, young: 82, old: -6, hang: 84, fold: 22, stalk: 0.16, fresh: 0x7ba64a, aged: 0x8fa349, dead: [2, 2], dry: 0xa07b48 },
  },
} as const satisfies Record<string, PlantRecipe>;
export type RecipeName = keyof typeof recipes;

const V = T.Vector3, up = new V(0, 1, 0), rad = Math.PI / 180;
export function stream(seed: number) {
  let state = Math.imul(seed + 1, 2654435761) >>> 0;
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The leaves in the shared picture, after the bark: a palm's, a banana's, a tree fern's, a bunch of grass, an elephant ear, a sword fern's and the many small leaves of bamboo. */
export const leaves = ["feather", "broad", "fern", "blades", "ear", "sword", "plume"] as const;
const COLUMN = 256;
export const COLUMNS = leaves.length + 1;
/** Where a leaf's rib is across the picture, and how far its edges are from there. */
export const column = (leaf: (typeof leaves)[number]) => (leaves.indexOf(leaf) + 1.5) / COLUMNS;
column.half = 0.492 / COLUMNS;
/** The picture at half the size, a quarter and so on. Thin blades of grass and bamboo leaves would fade away in these, so theirs stay fuller. */
function smaller(data: Uint8Array, width: number, height: number) {
  const all = [{ data, width, height }], fuller = [1, ...leaves.map((leaf) => (leaf === "blades" ? 1.35 : leaf === "plume" ? 1.15 : 1))];
  for (let last = all[0]; last.width > 1 || last.height > 1; all.push(last)) {
    const w = Math.max(1, last.width >> 1), h = Math.max(1, last.height >> 1), next = new Uint8Array(w * h * 4), from = last.data, right = last.width > 1 ? 4 : 0, down = last.height > 1 ? last.width * 4 : 0;
    for (let y = 0, o = 0; y < h; y++) for (let x = 0, i = y * 2 * down; x < w; x++, o += 4, i += 2 * right) {
      // The picture is grey, so one colour does for all three.
      next[o] = next[o + 1] = next[o + 2] = (from[i] + from[i + right] + from[i + down] + from[i + right + down] + 2) >> 2;
      const more = fuller[Math.floor((x * COLUMNS) / w)], solid = from[i + 3] + from[i + right + 3] + from[i + down + 3] + from[i + right + down + 3];
      next[o + 3] = Math.min(255, more > 1 ? (solid * more) / 4 : (solid + 2) >> 2);
    }
    last = { data: next, width: w, height: h };
  }
  return all;
}
/** One picture for every grown plant: bark, then a column for each leaf with its rib in the middle. */
export function frondAtlas() {
  const w = COLUMN * COLUMNS, h = 512, data = new Uint8Array(w * h * 4), roll = stream(71);
  const dot = (x: number, y: number, n: number) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const i = (x + y * w) * 4; data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, Math.round(n))); data[i + 3] = 255;
  };
  // Rings where old leaves fell off, each a little uneven. The top meets the bottom.
  for (let y = 0; y < h; y++) for (let x = 0; x < COLUMN; x++) {
    const a = (x * 2 * Math.PI) / COLUMN, ring = (((y + 3 * Math.sin(a * 2) + 2 * Math.sin(a * 5 + 1)) / 64) % 1 + 1) % 1;
    dot(x, y, 222 - 84 * Math.exp(-((ring - 0.08) ** 2) / 0.003) + 20 * ring + 13 * Math.sin(x * 0.55 + 2 * Math.sin(y * 0.0368)) + 20 * (roll() - 0.5));
  }
  const reach = COLUMN / 2 - 4, middle = (leaf: number) => COLUMN * (leaf + 1.5);
  /** One leaflet or one strip of a leaf, from the rib outwards. */
  const strip = (x: number, side: number, y: number, long: number, rise: number, light: number, wide: number, blunt: number) => {
    for (let i = 0; i <= long * 0.96; i += 0.5) {
      const s = i / long, half = Math.max(1.6, wide * Math.min(1, 0.55 + 3 * s) * (1 - s ** blunt)), up = y + rise * s + 7 * s * s;
      for (let k = -half; k <= half; k += 0.5) dot(x + side * i, up + k, light + (k > 0 ? 14 : -20) - 14 * s);
    }
  };
  const rib = (x: number) => { for (let y = 0; y < h - 8; y++) for (let k = -3; k <= 3; k++) if (Math.abs(k) <= 3.4 * (1 - y / h) + 0.6) dot(x + k, y, 238 - 9 * Math.abs(k)); };
  for (const side of [-1, 1]) for (let j = 0; j < 42; j++) {
    // Short at both ends, longest a third of the way out, and leaning towards the tip.
    const t = (j + 0.5) / 42, long = reach * Math.min(1, 0.45 + 2.1 * t) * Math.min(1, 0.14 + 1.9 * (1 - t)) * (0.92 + 0.08 * roll());
    const rise = mix(16, 46, t) + 7 * roll(), light = 200 + 40 * roll();
    strip(middle(0), side, t * (h - 40), long, rise, light, 4.9 - 1.4 * t, 3);
  }
  rib(middle(0));
  // One wide blade with fine veins, torn by the wind here and there down to the rib.
  for (const side of [-1, 1]) {
    let tear = 60 + 60 * roll();
    for (let y = 4; y < h - 8; y += 0.5) {
      const t = y / h, edge = reach * Math.min(1, (t / 0.13) ** 0.6) * Math.min(1, ((1 - t) / 0.2) ** 0.62);
      if (y > tear + 7) tear = y + 34 + 90 * roll();
      const gap = Math.abs(y - tear);
      for (let x = 0; x <= edge; x += 0.5) {
        if (gap < 5 * (x / reach) ** 1.4 - 0.5) continue;
        dot(middle(1) + side * x, y + 16 * (x / reach) ** 1.3, 206 + 14 * Math.sin(y * 1.15) + 20 * (1 - x / reach) - (gap < 6 ? 24 : 0));
      }
    }
  }
  rib(middle(1));
  // A fern's leaf is feathered twice: every side leaf has leaflets of its own.
  for (const side of [-1, 1]) for (let j = 0; j < 23; j++) {
    const t = (j + 0.5) / 23, long = reach * Math.min(1, 0.5 + 1.9 * t) * Math.min(1, 0.06 + 1.55 * (1 - t)), y = t * (h - 34), light = 196 + 40 * roll(), rise = 26;
    for (let i = 2; i < long; i += 0.5) {
      const s = i / long, half = Math.max(1.3, 11.5 * (1 - s) ** 0.7 * Math.min(1, 0.5 + 4 * s)), cut = 0.62 + 0.38 * Math.sin((i / 6.2) * 2 * Math.PI);
      for (let k = -half * cut; k <= half * cut; k += 0.5) dot(middle(2) + side * i, y + rise * s + k, light + (Math.abs(k) < 1 ? 22 : 0) - 22 * s);
    }
  }
  rib(middle(2));
  // A bunch of grass: thin blades from one foot, each its own length, the outer ones leaning out.
  for (let j = 0; j < 13; j++) {
    const lean = ((j * 5) % 13) / 6 - 1, foot = lean * 80 + 12 * (roll() - 0.5), tip = lean * (reach - 6) + 26 * (roll() - 0.5), long = (h - 8) * (0.58 + 0.42 * roll()) * (1 - 0.2 * lean * lean), light = 178 + 60 * roll();
    for (let y = 0; y < long; y += 0.5) {
      const s = y / long, half = 9.5 * (1 - s) ** 0.75 + 0.8, x = middle(3) + mix(foot, tip, s ** 1.35);
      for (let k = -half; k <= half; k += 0.5) if (Math.abs(x + k - middle(3)) < reach) dot(x + k, y, light + (k > 0 ? 12 : -12) + 14 * s);
    }
  }
  // An elephant ear: a heart with a notch where the stalk holds on, a pale rib, and pale veins that lean to the tip.
  const notch = 0.2 * h;
  for (const side of [-1, 1]) for (let y = 3; y < h - 6; y += 0.5) {
    const t = y / h, edge = reach * (t < 0.3 ? Math.sqrt(1 - ((0.3 - t) / 0.3) ** 2) : Math.cos(((t - 0.3) / 0.7) * Math.PI / 2) ** 0.8) * (1 + 0.012 * Math.sin(y * 0.16)), gap = y < notch ? 34 * (1 - y / notch) ** 0.7 : 0;
    for (let x = gap; x <= Math.min(edge, reach + 2); x += 0.5) {
      const vein = Math.abs((((y - 0.55 * x) / 58) % 1 + 1) % 1 - 0.5) * 58, rim = edge - x;
      dot(middle(4) + side * x, y, 198 + 8 * Math.sin(x * 0.05 + y * 0.03) + 40 * Math.exp(-((vein / 2.6) ** 2)) - 10 * Math.exp(-(((vein - 9) / 7) ** 2)) + (rim < 4 ? 16 : 0) + 6 * (roll() - 0.5));
    }
  }
  for (let y = notch - 6; y < h - 10; y++) for (let k = -4; k <= 4; k++) if (Math.abs(k) <= 4 * (1 - y / h) + 0.8) dot(middle(4) + k, y, 250 - 6 * Math.abs(k));
  // A sword fern's leaf is feathered once, and nearly as wide at the foot as in the middle.
  for (const side of [-1, 1]) for (let j = 0; j < 21; j++) {
    const t = (j + (side > 0 ? 0.5 : 0.1)) / 21, long = reach * Math.min(1, 0.55 + 1.4 * t) * Math.min(1, 0.1 + 2.2 * (1 - t)) * (0.95 + 0.05 * roll()), y = 4 + t * (h - 30), light = 194 + 40 * roll();
    for (let i = 2; i < long; i += 0.5) {
      const s = i / long, half = 8.6 * Math.min(1, 0.75 + 2 * s) * (1 - s ** 1.8) + 1, rise = 24 * s ** 1.5;
      for (let k = -half; k <= half; k += 0.5) dot(middle(5) + side * i, y + rise + k, light + (Math.abs(k) < 1 ? 20 : k > 0 ? 6 : -14) - 10 * s);
    }
  }
  rib(middle(5));
  // Bamboo has too many leaves to draw each: thin side twigs, no two alike, with a few narrow blades hanging loose from each
  // and air in between. The top meets the bottom.
  const wrap = (n: number) => ((Math.round(n) % h) + h) % h;
  for (let j = 0; j < 13; j++) {
    const side = j % 2 ? 1 : -1, y = ((j + 0.9 * roll()) * h) / 13, reaches = 46 + 58 * roll(), rise = 0.15 + 0.95 * roll(), on = (x: number) => y + rise * x - (0.7 * rise * x * x) / reaches, way = 2.5 + 0.5 * (roll() - 0.5);
    for (let x = 0; x < reaches; x += 0.5) dot(middle(6) + side * x, wrap(on(x)), 186);
    for (let at = 5 + 8 * roll(); at < reaches; at += 9 + 9 * roll()) {
      // The outer leaves point out along the twig, the inner ones hang.
      const open = way - (0.75 * at) / reaches + 0.5 * (roll() - 0.5), long = 54 + 26 * roll(), light = 190 + 58 * roll(), cx = Math.sin(open) * side, cy = Math.cos(open);
      for (let i = 0; i < long; i += 0.5) {
        const s = i / long, half = 3 * Math.min(1, 0.15 + 3.4 * s) * (1 - s ** 2.2) + 0.4;
        for (let k = -half; k <= half; k += 0.5) { const x = side * at + cx * i + cy * k; if (Math.abs(x) < reach) dot(middle(6) + x, wrap(on(at) + cy * i - cx * k - 6 * s * s), light + (k > 0 ? 5 : -7)); }
      }
    }
  }
  // The clear parts are black, which darkens the edge of a leaf when the picture gets small. Blades this narrow are all edge.
  for (let y = 0; y < h; y++) for (let i = (y * w + COLUMN * 7) * 4, end = i + COLUMN * 4; i < end; i += 4) if (!data[i + 3]) data[i] = data[i + 1] = data[i + 2] = 216;
  const t = new T.DataTexture(data, w, h);
  t.mipmaps = smaller(data, w, h); t.generateMipmaps = false;
  t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

/** Collects one plant's corners and triangles. */
export function shape() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], flex: number[] = [], index: number[] = [];
  const put = (p: T.Vector3, n: T.Vector3, c: T.Color, light: number, u: number, v: number, bend: number, flutter = 0) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r * light, c.g * light, c.b * light); uv.push(u, v); flex.push(bend, flutter);
    return pos.length / 3 - 1;
  };
  const done = () => {
    const g = new T.BufferGeometry();
    for (const [name, values, size] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["uv", uv, 2], ["forgeFlex", flex, 2]] as const) g.setAttribute(name, new T.Float32BufferAttribute(values, size));
    g.setIndex(index);
    return g;
  };
  return { put, index, done };
}

/** Long leaves let the sun through: seen from below they glow a little, where other leaves would go dark. */
export const glow = (shader: { fragmentShader: string }) => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nif (!gl_FrontFacing) { normal = -normal; diffuseColor.rgb *= vec3(.8, .78, .5); }");
};
/** One plant; `leafy` is how many leaves it has beside the recipe's. The seed alone decides where everything is, so nearer and farther shapes of it agree. */
export function grow(recipe: PlantRecipe, seed: number, detail: Detail, leafy = 1) {
  const { trunk, fronds, fruit } = recipe, roll = stream(seed), some = ([m, s]: Vary) => m + s * (roll() * 2 - 1);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], flex: number[] = [], index: number[] = [];
  const height = some(trunk.height), width = some(trunk.width) / 2, lean = Math.max(0, some(trunk.lean)) * height, way = roll() * 2 * Math.PI, wave = (roll() - 0.5) * 0.05 * height;
  const put = (p: T.Vector3, n: T.Vector3, c: T.Color, light: number, u: number, v: number, flutter = 0) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(c.r * light, c.g * light, c.b * light); uv.push(u, v);
    flex.push(Math.max(0, p.y / height) ** 2 * 0.38, flutter);
    return pos.length / 3 - 1;
  };
  // The stem leans away at the foot and straightens, with a slow bend to one side.
  const stem = (t: number) => {
    const out = lean * (1 - (1 - t) ** 1.9), side = wave * Math.sin(t * Math.PI);
    return new V(Math.cos(way) * out - Math.sin(way) * side, t * height, Math.sin(way) * out + Math.cos(way) * side);
  };
  const bark = new T.Color(trunk.bark), sides = [4, 6, 9][detail], rings = [3, 6, 12][detail];
  for (let i = 0; i <= rings; i++) {
    // More rings at the foot, where it swells.
    const t = (i / rings) ** 1.35, at = stem(t), along = stem(Math.min(1, t + 0.01)).sub(stem(Math.max(0, t - 0.01))).normalize();
    const r = width * mix(1, trunk.top, t) * (1 + (trunk.foot - 1) * Math.exp(-t * height * 1.7));
    const across = new V().crossVectors(along, new V(0, 0, 1)).normalize(), other = new V().crossVectors(across, along);
    if (!i) at.y -= 0.35;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * 2 * Math.PI, n = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      const id = put(at.clone().addScaledVector(n, r), n, bark, 0.72 + 0.28 * Math.min(1, t * 6), (0.008 + (0.98 * j) / sides) / COLUMNS, (t * height) / 1.5);
      if (i && j) index.push(id - sides - 2, id - sides - 1, id, id - sides - 2, id, id - 1);
    }
  }
  const top = stem(1), crown = stem(1).sub(stem(0.97)).normalize(), count = Math.max(3, Math.round(some(fronds.count) * leafy)), dead = Math.max(0, Math.round(some(fronds.dead)));
  const fresh = new T.Color(fronds.fresh), aged = new T.Color(fronds.aged), dry = new T.Color(fronds.dry), turn = roll() * 6.28;
  const steps = [2, 3, 7][detail], skip = detail === 2 || count < 14 ? 1 : 2, mid = column(fronds.leaf);
  for (let i = 0; i < count + dead; i++) {
    // The youngest stand up in the middle, the oldest hang. Every plant draws the same numbers at every distance.
    const gone = i >= count, age = gone ? 1 : i / (count - 1), a = turn + i * 2.39996 + (roll() - 0.5) * 0.3, long = (gone ? Math.min(height * 1.05, some(fronds.length)) : some(fronds.length)) * (gone ? 0.8 : mix(0.72, 1, Math.min(1, age * 3))), lift = gone ? -74 : mix(fronds.young, fronds.old, age ** 0.85) + (roll() - 0.5) * 14, hang = fronds.hang * (0.75 + 0.5 * roll()) * (gone ? 0.2 : mix(0.45, 1, Math.min(1, age * 2.6)) * mix(1, 0.6, Math.max(0, age - 0.6) * 2.5)), tone = 0.86 + 0.28 * roll(), twist = (roll() - 0.5) * 0.7;
    if (i % skip) continue;
    const wide = fronds.width * (gone ? 0.5 : 1) * (skip > 1 ? 1.3 : 1), colour = gone ? dry : fresh.clone().lerp(aged, age ** 2);
    const out = new V(Math.cos(a), 0, Math.sin(a)), right = new V(-Math.sin(a), 0, Math.cos(a)), p = top.clone().addScaledVector(crown, -0.25 * age).addScaledVector(out, width * trunk.top * 0.7);
    let before = -1;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, e = Math.max(-84, lift - hang * t ** 1.7) * rad, along = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(up, Math.sin(e));
      if (k) {
        const m = Math.max(-84, lift - hang * ((k - 0.5) / steps) ** 1.7) * rad;
        p.addScaledVector(out, (Math.cos(m) * long) / steps).addScaledVector(up, (Math.sin(m) * long) / steps);
      }
      // A frond turns a little on its rib, more towards the tip.
      const flat = right.clone().applyAxisAngle(along, twist * t), face = new V().crossVectors(flat, along).normalize();
      if (face.y < 0 && !gone && e > -1.2) face.negate();
      const fold = (gone ? 62 : fronds.fold * (0.5 + 0.8 * t)) * rad, light = tone * mix(0.66, 1.1, Math.min(1, t * 2.4)), v = mix(-fronds.stalk, 0.985, t);
      const edge = (side: number) => p.clone().addScaledVector(flat, side * wide * Math.cos(fold)).addScaledVector(face, -wide * Math.sin(fold));
      // Lit as part of a round crown: mostly by its own face, partly by the way out and up.
      const n = (side: number) => face.clone().addScaledVector(flat, side * 0.45).addScaledVector(out, 0.2).normalize();
      const low = Math.max(0.002, v), pinch = v < 0 ? 0.03 : 1;
      const l = put(pinch < 1 ? p.clone().addScaledVector(flat, -0.05) : edge(-1), n(-1), colour, light, mid - column.half * pinch, low, 0.3 * t), c = put(p, face, colour, light, mid, low, 0.3 * t), r = put(pinch < 1 ? p.clone().addScaledVector(flat, 0.05) : edge(1), n(1), colour, light, mid + column.half * pinch, low, 0.3 * t);
      if (k) index.push(before, before + 1, c, before, c, l, before + 1, before + 2, r, before + 1, r, c);
      before = l;
    }
  }
  if (fruit && detail) {
    const tone = new T.Color(fruit.tone), n = Math.max(0, Math.round(some(fruit.count))), ball = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]].map((v) => new V(...(v as [number, number, number])));
    for (let i = 0; i < n; i++) {
      const a = turn + i * 2.1 + roll(), at = top.clone().add(new V(Math.cos(a) * 0.36, -0.5 - 0.34 * roll(), Math.sin(a) * 0.36)), light = 0.7 + 0.4 * roll();
      const base = pos.length / 3;
      for (const d of ball) put(at.clone().add(d.clone().multiplyScalar(fruit.size).multiply(new V(1, 1.25, 1))), d, tone, light * (d.y < 0 ? 0.6 : 1), 0.4 / COLUMNS, 0.06);
      for (let j = 1; j <= 4; j++) { const k = (j % 4) + 1; index.push(base, base + k, base + j, base + 5, base + j, base + k); }
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, values, size] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["uv", uv, 2], ["forgeFlex", flex, 2]] as const) g.setAttribute(name, new T.Float32BufferAttribute(values, size));
  g.setIndex(index);
  return g;
}
