// What the rifle's surface has seen: bare metal along its edges, chips, scratches, dings and dirt, worked out from its own shape.
//
//   node scripts/rifle-wear.mjs        makes the three pictures again: scripts/rifle-wear/{color,surface,normal}.jpg (needs ffmpeg)
//
// `layOut` lays the shape out flat on one square, always the same way, and rifle-model.mjs writes those places into the model. The pictures are
// made for just that layout, and kept: an encoder's bytes differ from one machine to the next, and a model is named by its bytes. Whoever changes
// the shape makes them again; `laid.json` says which layout they are of, and packages/core/test/rifle-item.test.ts holds the two together.
//
// An edge is worn by how far it stands out, not by its place on the square: each point asks how near the nearest outer edge is, how sharp
// that is, and how open to a hand or a wall.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => times(v, 1 / (Math.hypot(...v) || 1));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------- laid out flat
/** Points along each side of the pictures, and between two pieces on them. */
export const SHEET = 1024;
const GAP = 3;
/** What is laid out: the two finishes, but not the rounds, which are small, bright and nearly always out of sight. */
const isLaid = (part, t) => (t.material === "steel" || t.material === "matte") && !/^rounds|^casing/.test(part.name);
const said = (p) => p.map((x) => Math.round(x * 50) / 50 || 0).join();

/** How much of the pictures a triangle gets, against the rest: less where nobody looks closely. */
function share(t, light) {
  const back = Math.max(...t.p.map((p) => p[0])) < -215;
  const open = (light(t.p[0], t.n[0]) + light(t.p[1], t.n[1]) + light(t.p[2], t.n[2])) / 3;
  return (open < 0.16 ? 0.3 : open < 0.4 ? 0.65 : 1) * (back ? 0.5 : 1) * ({ HOLLOW: 0.3, POLYMER: 0.6, RUBBER: 0.6, LINEN: 0.7, LINEN_OLD: 0.7, SHIELD: 0.7 }[t.finish] ?? 1);
}

/**
 * Where each corner of each triangle is on the square, from 0 to 1, its foot down: `[part][triangle][corner]`, or null for one that isn't laid
 * out. `light(p, n)`: how open a corner is, from 0 to 1. A face stays together with the slopes along its edges, so that no seam runs where it is worn most. What is the same on the left
 * and on the right shares one place, since no eye sees both.
 */
export function layOut(parts, light) {
  const charts = [];
  parts.forEach((part, partNo) => {
    const tris = part.shape.map((t, i) => ({ t, i, n: unit(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))), a: Math.hypot(...cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))) / 2 })).filter((x) => isLaid(part, x.t));
    const sides = new Map();
    for (const x of tris) for (let k = 0; k < 3; k++) {
      const key = [said(x.t.p[k]), said(x.t.p[(k + 1) % 3])].sort().join("|");
      sides.set(key, [...(sides.get(key) ?? []), x]);
    }
    const done = new Set();
    for (const seed of [...tris].sort((a, b) => b.a - a.a || a.i - b.i)) {
      if (done.has(seed)) continue;
      const mine = [seed];
      done.add(seed);
      for (let q = 0; q < mine.length; q++) for (let k = 0; k < 3; k++) {
        const key = [said(mine[q].t.p[k]), said(mine[q].t.p[(k + 1) % 3])].sort().join("|");
        for (const y of sides.get(key)) if (!done.has(y) && y.t.finish === seed.t.finish && dot(y.n, seed.n) > 0.68) mine.push(y), done.add(y);
      }
      // Along the rifle wherever it can be, so that most pieces lie straight.
      const along = Math.abs(seed.n[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
      const u = unit(sub(along, times(seed.n, dot(along, seed.n))));
      const most = Math.max(...mine.map((x) => share(x.t, light)));
      charts.push({ part: partNo, tris: mine, u, v: cross(seed.n, u), n: seed.n, share: most, finish: seed.t.finish });
    }
  });
  // One place for a piece and for the same one seen in a mirror.
  const places = new Map();
  for (const c of charts) {
    const name = (flip) => c.finish + c.tris.flatMap(({ t }) => t.p.map((p) => said([p[0], p[1], p[2] * flip]))).sort().join(";");
    const twin = places.get(name(-1));
    if (twin && Math.abs(c.n[2]) > 0.2) c.as = twin;
    else places.set(name(1), c);
    const frame = c.as ?? c;
    const flat = ({ t }) => t.p.map((p) => { const q = c.as ? [p[0], p[1], -p[2]] : p; return [dot(q, frame.u), dot(q, frame.v)]; });
    c.flat = c.tris.map(flat);
    const all = c.flat.flat();
    c.low = [0, 1].map((k) => Math.min(...all.map((p) => p[k])));
    c.size = [0, 1].map((k) => Math.max(...all.map((p) => p[k])) - c.low[k]);
  }
  const alone = charts.filter((c) => !c.as);
  /** All of them in rows on the square, at so many points a millimetre; null where they don't fit. */
  const pack = (density) => {
    const boxes = alone.map((c) => {
      const [w, h] = c.size.map((s) => Math.ceil(s * density * c.share) + 1 + GAP);
      return { c, turned: h > w, w: Math.max(w, h), h: Math.min(w, h) };
    });
    boxes.sort((a, b) => b.h - a.h || b.w - a.w);
    // The lowest place it fits in, over what lies there already.
    const top = new Int32Array(SHEET);
    for (const b of boxes) {
      let [best, at] = [Infinity, 0];
      for (let x = 0; x + b.w <= SHEET; x++) {
        let y = 0;
        for (let i = x; i < x + b.w; i++) if (top[i] > y) { y = top[i]; if (y >= best) { x = i; break; } }
        if (y < best) [best, at] = [y, x], (x = Math.max(x, at));
      }
      if (best + b.h > SHEET) return null;
      top.fill(best + b.h, at, at + b.w);
      Object.assign(b, { x: at, y: best });
    }
    return boxes;
  };
  let [low, high, boxes] = [0.2, 6, null];
  for (let i = 0; i < 9; i++) {
    const mid = (low + high) / 2;
    const got = pack(mid);
    if (got) [low, boxes] = [mid, got];
    else high = mid;
  }
  for (const { c, x, y, turned } of boxes) Object.assign(c, { x: x + GAP / 2 + 0.5, y: y + GAP / 2 + 0.5, turned, scale: low * c.share });
  const out = parts.map((p) => p.shape.map(() => null));
  for (const c of charts) {
    const at = c.as ?? c;
    c.tris.forEach(({ i }, k) => {
      out[c.part][i] = c.flat[k].map(([a, b]) => {
        const [p, q] = [(a - at.low[0]) * at.scale, (b - at.low[1]) * at.scale];
        // Turned a quarter, not flipped.
        const [px, py] = at.turned ? [at.size[1] * at.scale - q, p] : [p, q];
        return [(at.x + px) / SHEET, (at.y + py) / SHEET];
      });
    });
  }
  return { places: out, charts: alone, density: low };
}
/** Which layout the pictures are of. */
export const layoutName = (laid) => createHash("sha256").update(JSON.stringify(laid.places.map((p) => p.map((t) => t && t.map((c) => c.map((x) => Math.round(x * 8192))))))).digest("hex").slice(0, 16);

// ---------------------------------------------------------------- made up, the same each time
const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y, z) => {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t));
  const row = (dy, dz) => lerp(hash(i, j + dy, k + dz), hash(i + 1, j + dy, k + dz), a);
  return lerp(lerp(row(0, 0), row(1, 0), b), lerp(row(0, 1), row(1, 1), b), c);
};
/** Cloudy, from about 0 to 1, its largest clouds `size` millimetres across. */
const cloud = (p, size, seed, octaves = 3) => {
  let [sum, most, k, f] = [0, 0, 1, 1 / size];
  for (let o = 0; o < octaves; o++, k *= 0.55, f *= 2.07) (sum += k * noise(p[0] * f + seed * 17.3, p[1] * f + seed * 5.1, p[2] * f + seed * 9.7)), (most += k);
  return clamp((sum / most - 0.5) * 1.7 + 0.5);
};
let dice = 1;
const roll = () => { dice = (Math.imul(dice, 1664525) + 1013904223) >>> 0; return dice / 4294967296; };

// ---------------------------------------------------------------- worn
const srgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/**
 * What lies under each finish, as it is on a screen: the bare stuff, how it shines (rough, metal), the light rim its paint has where it is
 * broken, how easily it goes, and how it was itself. Bare metal is said less metal than it is: a room without a sky to mirror would show it black. Rubber and plastic have no metal under them: they are scuffed pale and dull.
 */
const UNDER = {
  paint: { bare: "#a9acae", rough: 0.42, metal: 0.45, rim: "#8a8b72", eager: 1, own: [0.62, 0] },
  iron: { bare: "#9c9fa5", rough: 0.36, metal: 0.5, rim: "#5c5e65", eager: 0.95, own: [0.46, 0.7] },
  steel: { bare: "#b4b7bc", rough: 0.28, metal: 0.85, rim: "#a0a3a8", eager: 0.6, own: [0.4, 0.75] },
  plastic: { bare: "#48494d", rough: 0.88, metal: 0, rim: "#3a3b3f", eager: 0.6, own: [0.6, 0] },
  wood: { bare: "#b98a5e", rough: 0.82, metal: 0, rim: "#94623c", eager: 0.8, own: [0.55, 0] },
  cloth: { bare: "#8b7d60", rough: 0.95, metal: 0, rim: "#a39678", eager: 0.5, own: [0.92, 0] },
  none: { bare: "#0d0d0f", rough: 0.9, metal: 0, rim: "#0d0d0f", eager: 0, own: [0.9, 0] },
};
const KIND = { PAINT: "paint", PAINT_DARK: "paint", POLYMER: "plastic", RUBBER: "plastic", IRON: "iron", IRON_DARK: "iron", SHIELD: "steel", STEEL: "steel", HOLLOW: "none", WOOD: "wood", LINEN: "cloth", LINEN_OLD: "cloth", BRASS: "steel", COPPER: "steel", FOLLOWER: "plastic", RUBY: "none" };

/** Where hands, the ground and its own moving parts have been: in the side view, millimetres, how far round and how much. */
const RUBBED = [
  [[498, 192], 34, 0.32],
  [[327, 240], 30, 0.22],
  [[250, 192], 60, 0.12],
  [[-70, 198], 44, 0.3],
  [[-40, 128], 44, 0.34],
  [[-190, 212], 34, 0.36],
  [[-60, 262], 40, 0.2],
  [[-104, 110], 36, 0.24],
];

/** Every outer edge of the shape: its two ends, how sharp it is and how open its ends are. */
function edgesOf(parts, light) {
  const edges = [];
  for (const part of parts) {
    const sides = new Map();
    for (const t of part.shape) {
      if (!isLaid(part, t)) continue;
      const n = unit(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])));
      for (let k = 0; k < 3; k++) {
        const [a, b, c] = [t.p[k], t.p[(k + 1) % 3], t.p[(k + 2) % 3]];
        const key = [said(a), said(b)].sort().join("|");
        sides.set(key, [...(sides.get(key) ?? []), { a, b, c, n, t }]);
      }
    }
    for (const two of sides.values()) {
      if (two.length !== 2) continue;
      const [x, y] = two;
      // The way the two faces fold: outward where the other one lies behind this one.
      const fold = Math.acos(clamp(dot(x.n, y.n), -1, 1)) * (180 / Math.PI);
      if (fold < 24 || dot(sub(y.c, x.a), x.n) > -1e-3) continue;
      const out = unit(add(x.n, y.n));
      edges.push({ a: x.a, b: x.b, sharp: smooth(fold, 15, 60) * 0.55 + 0.45, open: [light(x.a, out), light(x.b, out)] });
    }
  }
  const cells = new Map();
  const CELL = 6;
  for (const e of edges) {
    const steps = Math.ceil(Math.hypot(...sub(e.b, e.a)) / (CELL / 2)) + 1;
    const near = new Set();
    for (let i = 0; i <= steps; i++) {
      const p = add(e.a, times(sub(e.b, e.a), i / steps)).map((x) => Math.floor(x / CELL));
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) near.add(`${p[0] + dx},${p[1] + dy},${p[2] + dz}`);
    }
    for (const key of near) { const l = cells.get(key); if (l) l.push(e); else cells.set(key, [e]); }
  }
  /** How much an edge near this point is worn there, from 0 to 1: all of it on the edge, nothing five millimetres off. */
  return (p) => {
    let most = 0;
    for (const e of cells.get(p.map((x) => Math.floor(x / CELL)).join()) ?? []) {
      const d = sub(e.b, e.a);
      const k = clamp(dot(sub(p, e.a), d) / (dot(d, d) || 1));
      const far = Math.hypot(...sub(p, add(e.a, times(d, k))));
      if (far > 5) continue;
      const open = smooth(lerp(e.open[0], e.open[1], k), 0.25, 0.75);
      most = Math.max(most, e.sharp * open * (1 - far / 5) ** 1.6);
    }
    return most;
  };
}

/** The three pictures, their first row at the top, three bytes a point: colour, (unused, rough, metal), and which way the surface leans. */
export function wear(parts, laid, light) {
  const size = SHEET * SHEET;
  const color = new Float32Array(size * 3), surface = new Float32Array(size * 3), high = new Float32Array(size), grid = new Int32Array(size).fill(-1);
  const edge = edgesOf(parts, light);
  laid.charts.forEach((c, chartNo) => {
    const what = UNDER[KIND[c.finish]];
    const [own, bare, rim] = [c.tris[0].t.paint, what.bare, what.rim].map(srgb);
    // Where it was struck and dragged along something: more of it on what is large.
    dice = 7919 * (chartNo + 1);
    const area = c.tris.reduce((s, x) => s + x.a, 0), hurt = what.eager * (KIND[c.finish] === "cloth" ? 0 : 1);
    const at = () => [c.low[0] + roll() * c.size[0], c.low[1] + roll() * c.size[1]];
    const lines = Array.from({ length: Math.round((area / 100) * 0.8 * hurt + roll() * 0.7 * hurt) }, () => {
      const [mid, turn, long] = [at(), (roll() < 0.7 ? 0.2 : 1.4) * (roll() - 0.5) * 2 + (roll() < 0.25 ? 1.2 : 0), 3 + roll() ** 2 * 26];
      return { mid, way: [Math.cos(turn), Math.sin(turn)], long, wide: 0.22 + roll() ** 2 * 0.5, deep: 0.35 + roll() * 0.65 };
    });
    const dents = Array.from({ length: Math.round((area / 100) * 0.17 * hurt + roll() * 0.4 * hurt) }, () => ({ mid: at(), r: 0.5 + roll() ** 2 * 1.5, deep: 0.4 + roll() * 0.6 }));
    const uvs = laid.places[c.part];
    for (const { t, i } of c.tris) {
      const q = uvs[i].map(([x, y]) => [x * SHEET - 0.5, y * SHEET - 0.5]);
      const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (Math.abs(det) < 1e-9) continue;
      const [x0, x1, y0, y1] = [Math.min, Math.max].flatMap((f, k) => [0, 1].map((d) => [d, f(...q.map((p) => p[d])), k])).sort((a, b) => a[0] - b[0] || a[2] - b[2]).map((x) => x[1]);
      for (let y = Math.max(0, Math.floor(y0 - 1)); y <= Math.min(SHEET - 1, Math.ceil(y1 + 1)); y++) for (let x = Math.max(0, Math.floor(x0 - 1)); x <= Math.min(SHEET - 1, Math.ceil(x1 + 1)); x++) {
        const kb = ((x - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (y - q[0][1])) / det;
        const kc = ((q[1][0] - q[0][0]) * (y - q[0][1]) - (x - q[0][0]) * (q[1][1] - q[0][1])) / det;
        const slack = -1.2 / Math.sqrt(Math.abs(det)), inside = kb >= -1e-6 && kc >= -1e-6 && kb + kc <= 1 + 1e-6;
        const k = (SHEET - 1 - y) * SHEET + x;
        // A point just outside is this triangle's only until one has it for its own.
        if (!inside && (grid[k] >= 0 || kb < slack || kc < slack || kb + kc > 1 - slack)) continue;
        grid[k] = inside ? 1 : 0;
        const p = [0, 1, 2].map((d) => t.p[0][d] + kb * (t.p[1][d] - t.p[0][d]) + kc * (t.p[2][d] - t.p[0][d]));
        const f = [dot(p, c.u), dot(p, c.v)];
        // Handled more here than there: large clouds, and the places everyone touches.
        const handled = 0.72 * cloud(p, 70, 1) + RUBBED.reduce((s, [m, r, much]) => s + much * Math.max(0, 1 - Math.hypot(p[0] - m[0], p[1] - m[1]) / (r * 1.6)), 0);
        const [ragged, fine] = [cloud(p, 3.4, 2, 4), cloud(p, 0.8, 3, 2)];
        const by = edge(p);
        // An edge goes first, in stretches; a flat only where something caught it.
        const stretch = cloud(p, 24, 8, 3);
        const gone = by * (0.52 + 0.6 * handled + 1.25 * (stretch - 0.5)) + (ragged - 0.5) * 0.62 * (0.15 + by) + (fine - 0.5) * 0.14 * (0.2 + by);
        const flat = smooth(cloud([p[0] * 0.55, p[1], p[2]], 13, 4, 4) + 0.12 * handled, 0.9, 0.96) * smooth(fine + ragged, 0.7, 1.1);
        let chip = Math.max(smooth(gone, 0.47, 0.55), flat * 0.9) * smooth(what.eager, 0, 0.4);
        const broken = Math.max(smooth(gone, 0.36, 0.46), flat) * smooth(what.eager, 0, 0.4);
        let sunk = -0.055 * chip;
        let line = 0;
        for (const l of lines) {
          const d = sub([...f, 0], [...l.mid, 0]), along = d[0] * l.way[0] + d[1] * l.way[1];
          if (Math.abs(along) > l.long / 2) continue;
          const off = Math.abs(d[1] * l.way[0] - d[0] * l.way[1] + 0.35 * (noise(along * 0.3, l.long, 3) - 0.5)), taper = Math.sqrt(1 - (2 * along / l.long) ** 2);
          const here = clamp(1 - off / (l.wide * taper + 0.05)) * l.deep;
          line = Math.max(line, here);
        }
        sunk -= 0.045 * line;
        let ding = 0;
        for (const { mid, r, deep } of dents) {
          const far = Math.hypot(f[0] - mid[0], f[1] - mid[1]) / r * (0.85 + 0.3 * ragged);
          if (far > 1.5) continue;
          sunk += deep * (far < 1 ? -0.2 * r * (1 - far * far) : 0.05 * r * smooth(1.5 - far, 0, 0.5));
          ding = Math.max(ding, deep * smooth(far, 0.45, 1) * smooth(1.35 - far, 0, 0.3));
        }
        chip = Math.max(chip, 0.9 * smooth(line, 0.3, 0.8), 0.6 * smooth(ding, 0.35, 0.9));
        // Its own finish: a little uneven, dull where it was wiped, and dark dirt where nothing comes to rub it off.
        const [tone, wiped] = [0.9 + 0.2 * cloud(p, 26, 5) + 0.07 * (fine - 0.5), smooth(handled, 0.45, 1)];
        const open = [0, 1, 2].reduce((s, n) => s + [1 - kb - kc, kb, kc][n] * light(t.p[n], t.n[n]), 0);
        const dirt = smooth(cloud(p, 34, 6, 4) + 0.55 * (1 - open), 0.6, 1.35) * 0.36 * (1 - by);
        const streak = 0.86 + 0.2 * noise(p[0] * 0.35, p[1] * 4, p[2] * 4) + 0.08 * (fine - 0.5);
        for (let d = 0; d < 3; d++) {
          let v = own[d] * tone * (1 - dirt * (1 - 0.12 * (2 - d)));
          v = lerp(v, rim[d] * tone, 0.7 * broken * (1 - chip));
          color[3 * k + d] = lerp(v, bare[d] * streak * (1 - 0.35 * dirt) * (0.8 + 0.4 * smooth(by, 0.5, 0.95)), chip);
        }
        surface[3 * k] = 1;
        surface[3 * k + 1] = clamp(lerp(what.own[0] + 0.12 * (fine - 0.5) + 0.16 * dirt - 0.1 * wiped, what.rough + 0.22 * (ragged - 0.4), chip), 0.12, 1);
        surface[3 * k + 2] = lerp(what.own[1] * (1 - 0.6 * dirt), what.metal, chip);
        high[k] = sunk + 0.012 * (fine - 0.5) + 0.008 * (noise(p[0] * 2.6, p[1] * 2.6, p[2] * 2.6) - 0.5);
      }
    }
  });
  // Which way it leans: how much higher the points beside it are, in millimetres over the millimetres between them.
  const normal = new Float32Array(size * 3);
  const step = new Float32Array(size);
  for (const c of laid.charts) for (const { i } of c.tris) {
    const q = laid.places[c.part][i].map(([x, y]) => [x * SHEET, (1 - y) * SHEET]);
    for (let y = Math.max(0, Math.floor(Math.min(...q.map((p) => p[1])) - 2)); y < Math.min(SHEET, Math.max(...q.map((p) => p[1])) + 2); y++) for (let x = Math.max(0, Math.floor(Math.min(...q.map((p) => p[0])) - 2)); x < Math.min(SHEET, Math.max(...q.map((p) => p[0])) + 2); x++) step[y * SHEET + x] = c.scale;
  }
  for (let y = 0; y < SHEET; y++) for (let x = 0; x < SHEET; x++) {
    const k = y * SHEET + x;
    const read = (dx, dy) => { const [a, b] = [x + dx, y + dy]; const j = a < 0 || b < 0 || a >= SHEET || b >= SHEET ? k : b * SHEET + a; return grid[j] < 0 ? high[k] : high[j]; };
    const n = grid[k] < 0 ? [0, 0, 1] : unit([-(read(1, 0) - read(-1, 0)) * step[k] * 0.5 * 1.7, (read(0, 1) - read(0, -1)) * step[k] * 0.5 * 1.7, 1]);
    for (let d = 0; d < 3; d++) normal[3 * k + d] = n[d] * 0.5 + 0.5;
  }
  // Out over the gaps, so that nothing else shines in at a border, seen from afar.
  for (let round = 0; round < 6; round++) {
    const was = grid.slice();
    for (let y = 0; y < SHEET; y++) for (let x = 0; x < SHEET; x++) {
      const k = y * SHEET + x;
      if (was[k] >= 0) continue;
      const from = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < SHEET && b < SHEET).map(([a, b]) => b * SHEET + a).find((j) => was[j] >= 0);
      if (from === undefined) continue;
      grid[k] = 0;
      for (const map of [color, surface, normal]) for (let d = 0; d < 3; d++) map[3 * k + d] = map[3 * from + d];
    }
  }
  const bytes = (map, empty) => Uint8Array.from(map, (x, i) => Math.round(255 * clamp(grid[(i / 3) | 0] < 0 ? empty[i % 3] : x)));
  return { color: bytes(color, [0.25, 0.26, 0.23]), surface: bytes(surface, [1, 0.6, 0.2]), normal: bytes(normal, [0.5, 0.5, 1]) };
}

export const WEAR = join(dirname(fileURLToPath(import.meta.url)), "rifle-wear");
/** Makes the pictures again. The model reads this file too, so it is only asked for once this one has been read. */
async function makePictures() {
  const { wornParts } = await import("./rifle-model.mjs");
  const { raw: parts, laid, light } = wornParts();
  console.log(`${laid.charts.length} pieces, ${laid.density.toFixed(2)} points a millimetre`);
  const maps = wear(parts, laid, light);
  mkdirSync(WEAR, { recursive: true });
  for (const [name, quality] of [["color", 3], ["surface", 6], ["normal", 3]]) {
    const raw = join(WEAR, name + ".rgb"), jpg = join(WEAR, name + ".jpg");
    writeFileSync(raw, maps[name]);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${SHEET}x${SHEET}`, "-i", raw, "-pix_fmt", "yuvj444p", "-q:v", String(quality), "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:v", "+bitexact", jpg]);
    rmSync(raw);
    console.log(`${name}.jpg ${(readFileSync(jpg).length / 1000).toFixed(0)} KB`);
  }
  writeFileSync(join(WEAR, "laid.json"), JSON.stringify({ layout: layoutName(laid) }) + "\n");
}
if (process.argv[1] === fileURLToPath(import.meta.url)) void makePictures();
