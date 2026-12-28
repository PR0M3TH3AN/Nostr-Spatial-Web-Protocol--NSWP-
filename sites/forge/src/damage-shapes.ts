// Damage with real depth: bullet holes, chips, cracks and render that has come off a brick wall. Shapes, not pictures.
//
// What is broken out lies behind the wall's face as a small mesh. A lid of the same outline, which nobody sees, is put into
// the depth picture in front of it, a hair before the wall. So the wall leaves that place out, without a hole having been
// cut into it, and pays nothing there. Both eyes see true depth, and a broken edge is an edge.
//
// Everything here is worked out from a seed, in metres on the face: u to the right, v up. Nothing is saved but where it is.

/** The pictures and relief a point of damage has in the shader (damage.ts). */
export const looks = { broken: 0, brick: 1, mortar: 2, steel: 3, tile: 4, dark: 5 } as const;
type Look = (typeof looks)[keyof typeof looks];
type RGB = readonly [number, number, number];
export const damageKinds = ["render", "bullet", "chip", "crack", "tiles"] as const;
export type DamageKind = (typeof damageKinds)[number];
export type Damage = {
  kind: DamageKind;
  /** The middle, on the wall's face, in metres of the world's model, and which way the face looks. */
  at: readonly [number, number, number]; normal: readonly [number, number, number];
  /** Metres across and up. For a crack, how far it runs. */
  size: readonly [number, number];
  turn?: number; seed: number;
  /** What is hit. Paint on steel flakes and dents where concrete breaks. */
  of?: "concrete" | "steel" | "tile";
  /** How bright broken stone is here, beside a wall of ordinary concrete at 1. */
  tone?: number;
};
/** One face's worth of triangles. `lift` is the way out of the wall, less than 0 inside. */
export type Shape = { flat: number[]; lift: number[]; normal: number[]; tone: number[]; look: number[]; rim: number[]; index: number[]; lid: number[]; lidIndex: number[]; stain: number[]; stainTone: number[]; stainIndex: number[] };
export const sectors = 8;

const TAU = Math.PI * 2, clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function dice(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
function hash(i: number, j: number, s: number) { let n = Math.imul(i, 0x1f1f1f1f) ^ Math.imul(j, 0x45d9f3b) ^ Math.imul(s, 0x27d4eb2d); n = Math.imul(n ^ (n >>> 16), 0x7feb352d); n = Math.imul(n ^ (n >>> 15), 0x846ca68b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
/** Smooth and random, from -1 to 1. */
function noise(x: number, y: number, s: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return 2 * mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v) - 1;
}
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const blend = (a: RGB, b: RGB, t: number): RGB => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** Linear, as light is counted. */
const srgb = (hex: number): RGB => [16, 8, 0].map((n) => { const c = ((hex >> n) & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }) as unknown as RGB;
const fresh = srgb(0x938c7e), under = srgb(0x6f675a), dust = srgb(0xa19a8c), bare = srgb(0xa7a9a8), rust = srgb(0x6a4128), black = srgb(0x0b0a09), bed = srgb(0x9a9386);

const blank = (): Shape => ({ flat: [], lift: [], normal: [], tone: [], look: [], rim: [], index: [], lid: [], lidIndex: [], stain: [], stainTone: [], stainIndex: [] });
type Height = (u: number, v: number) => number;
/** How far up the edge of the hole stands around a point, in eight directions: 0 is open, 1 is straight up. */
export function horizon(height: Height, u: number, v: number, h: number, reach: number) {
  return Array.from({ length: sectors }, (_, k) => {
    const a = k * TAU / sectors, c = Math.cos(a), s = Math.sin(a);
    let most = 0;
    for (let i = 1; i <= 9; i++) { const t = reach * (i / 9) ** 1.6; most = Math.max(most, (height(u + c * t, v + s * t) - h) / t); }
    return most / Math.hypot(1, most);
  });
}

class Builder {
  readonly shape = blank();
  constructor(readonly height: Height, private reach = .06) {}
  /** The slope of the ground there, as the light sees it. */
  private slope(u: number, v: number): [number, number, number] {
    const e = .0025, x = (this.height(u - e, v) - this.height(u + e, v)) / (2 * e), y = (this.height(u, v - e) - this.height(u, v + e)) / (2 * e), n = Math.hypot(x, y, 1);
    return [x / n, y / n, 1 / n];
  }
  private readonly known = new Map<string, number>();
  point(u: number, v: number, lift: number, colour: RGB, look: Look, gloss = 0, normal?: readonly [number, number, number], open = false) {
    const s = this.shape, i = s.lift.length;
    // Neighbours share a corner: looking round from it is the slow part.
    if (!normal || (!open && !normal[0] && !normal[1])) {
      const key = [u, v, lift].map((n) => Math.round(n * 1e6)).join() + look, had = this.known.get(key);
      if (had !== undefined) return had;
      this.known.set(key, i);
    }
    s.flat.push(u, v); s.lift.push(lift); s.normal.push(...(normal ?? this.slope(u, v)));
    const around = open ? new Array<number>(sectors).fill(0) : horizon(this.height, u, v, lift, this.reach);
    const shut = around.reduce((a, b) => a + b, 0) / sectors;
    s.tone.push(...colour, 1 - .72 * shut); s.look.push(look, gloss); s.rim.push(...around);
    return i;
  }
  fan(ring: readonly number[]) { for (let i = 2; i < ring.length; i++) this.shape.index.push(ring[0]!, ring[i - 1]!, ring[i]!); }
  quad(a: number, b: number, c: number, d: number) { this.shape.index.push(a, b, c, a, c, d); }
  lid(points: readonly (readonly [number, number])[]) {
    const s = this.shape, at = s.lid.length / 2;
    for (const p of points) s.lid.push(p[0], p[1]);
    for (let i = 2; i < points.length; i++) s.lidIndex.push(at, at + i - 1, at + i);
  }
  /** Round about: rings of [radius, tone], where .5 leaves the wall as it is, less is darker and more is lighter. */
  stain(u: number, v: number, rings: readonly (readonly [number, RGB])[], seed: number, squash = 1, turn = 0) {
    const s = this.shape, n = 18, middle = s.stain.length / 2, at = middle + 1, c = Math.cos(turn), d = Math.sin(turn);
    s.stain.push(u, v); s.stainTone.push(...rings[0]![1]);
    for (let i = 0; i < n; i++) s.stainIndex.push(middle, at + i, at + (i + 1) % n);
    rings.forEach(([r, tone], k) => {
      for (let i = 0; i < n; i++) {
        const a = i * TAU / n, w = r * (1 + (k ? .28 * noise(2 + 2 * Math.cos(a), 2 + 2 * Math.sin(a), seed + k) : 0)), x = w * Math.cos(a), y = w * Math.sin(a) * squash;
        s.stain.push(u + x * c - y * d, v + x * d + y * c); s.stainTone.push(...tone);
        if (k) { const j = (i + 1) % n, p = at + (k - 1) * n; s.stainIndex.push(p + i, p + n + i, p + n + j, p + i, p + n + j, p + j); }
      }
    });
  }
}
const even: RGB = [.5, .5, .5];

/** A hole that a hit has broken out: a crisp rim, a dish of broken stone, and, for a bullet, the bore in the middle of it. */
function crater(d: Damage): Shape {
  const rnd = dice(d.seed), n = d.kind === "bullet" ? 16 : 26, steel = d.of === "steel", bore = d.kind === "bullet" ? .0047 + .001 * rnd() : 0;
  const [w, h] = [d.size[0] / 2, d.size[1] / 2], deep = steel ? .0045 : d.kind === "bullet" ? .009 + .10 * w : .008 + .07 * Math.min(w, h);
  const edge = Array.from({ length: n }, (_, i) => { const a = i * TAU / n; return 1 + .20 * noise(3 + 1.6 * Math.cos(a), 3 + 1.6 * Math.sin(a), d.seed) + (steel ? .05 : .13) * (rnd() - .5); });
  const radius = (a: number) => { const t = ((a / TAU) % 1 + 1) % 1 * n, i = Math.floor(t); return mix(edge[i % n]!, edge[(i + 1) % n]!, t - i); };
  const lip = steel ? .0004 : .0022;
  const height: Height = (u, v) => {
    const q = Math.hypot(u / w, v / h) / radius(Math.atan2(v / h, u / w)), r = Math.hypot(u, v);
    if (q >= 1) return 0;
    if (bore && r < bore) return -(steel ? .03 : deep + .028);
    // Stone breaks in shells. Steel bends in evenly.
    return -lip - (deep - lip) * (steel ? (1 - q) ** 1.4 : (1 - q) ** .75) - (steel ? 0 : .0032 * noise(u * 95, v * 95, d.seed + 5) * smooth(1, .75, q));
  };
  const b = new Builder(height, steel ? .03 : Math.max(.04, .8 * Math.min(w, h))), rings: number[][] = [];
  const ring = (q: number, lift: ((u: number, v: number) => number) | undefined, colour: (u: number, v: number) => RGB, look: Look, normal?: (a: number) => [number, number, number], fixed?: number) => rings.push(Array.from({ length: n }, (_, i) => {
    const a = (i + (fixed ? 0 : .16 * (hash(i, rings.length, d.seed) - .5))) * TAU / n, r = q * radius(a), u = fixed ? fixed * Math.cos(a) : w * r * Math.cos(a), v = fixed ? fixed * Math.sin(a) : h * r * Math.sin(a);
    return b.point(u, v, lift ? lift(u, v) : height(u, v), colour(u, v), look, 0, normal?.(a));
  }));
  const inward = (a: number): [number, number, number] => [-.8 * Math.cos(a), -.8 * Math.sin(a), .6];
  const stone = (u: number, v: number) => blend(blend(fresh, dust, .35 + .35 * noise(u * 60, v * 60, d.seed + 9)), under, .3 + .3 * noise(u * 24, v * 24, d.seed + 3)), metal = (u: number, v: number) => blend(bare, rust, .45 * smooth(.35, 1, Math.hypot(u / w, v / h)) + .25 * noise(u * 300, v * 300, 4));
  const tint = steel ? metal : stone, look = steel ? looks.steel : looks.broken;
  // The rim twice: its own torn face, and where the dish begins. The rim is the outline of the lid too.
  ring(1, () => 0, (u, v) => shade(tint(u, v), 1.12), look, steel ? undefined : inward);
  ring(steel ? .96 : .965, undefined, (u, v) => shade(tint(u, v), 1.12), look, steel ? undefined : inward);
  ring(.955, undefined, tint, look);
  for (const q of steel ? [.66, .42] : d.kind === "bullet" ? [.78, .56, .36] : [.84, .7, .55, .38, .2]) ring(q, undefined, tint, look);
  if (bore) {
    const dark = () => black;
    ring(0, (u, v) => -(steel ? .0048 : deep * .97), tint, look, undefined, bore * 1.22);
    ring(0, () => -(steel ? .006 : deep + .004), () => shade(under, .4), looks.dark, inward, bore);
    ring(0, () => -(steel ? .03 : deep + .028), dark, looks.dark, inward, bore * .9);
  }
  for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.quad(rings[k]![i]!, rings[k - 1]![i]!, rings[k - 1]![j]!, rings[k]![j]!); }
  b.fan(rings.at(-1)!);
  const s = b.shape;
  // From the middle: seen from there every point of the rim is in view, and a dent in the outline stays one.
  const outline = rings[0]!.map((i) => [s.flat[2 * i]!, s.flat[2 * i + 1]!] as const);
  b.lid([[0, 0], ...outline, outline[0]!]);
  if (steel) b.stain(0, 0, [[w * .8, [.36, .33, .3]], [w * 1.5, [.42, .4, .38]], [w * 2.6, even]], d.seed, h / w);
  else b.stain(0, 0, [[w * .8, [.565, .56, .55]], [w * 1.35, [.535, .533, .528]], [w * 2.4, even]], d.seed, h / w);
  return s;
}

/** A crack as a narrow ditch, thin at its ends, with a few short branches. */
function crack(d: Damage): Shape {
  const rnd = dice(d.seed), b = new Builder(() => 0), step = .016;
  const run = (u: number, v: number, a: number, length: number, wide: number, fork: boolean) => {
    const n = Math.max(3, Math.round(length / step)), left: number[] = [], floor: number[] = [], right: number[] = [], path: [number, number][] = [];
    let wander = 0;
    const line: [number, number][] = [[u, v]];
    for (let i = 1; i <= n; i++) {
      wander = wander * .86 + (rnd() - .5) * .95;
      const t = a + wander;
      u += step * Math.cos(t); v += step * Math.sin(t);
      line.push([u, v]);
      if (fork && rnd() < .075) run(u, v, a + (rnd() < .5 ? -1 : 1) * (.5 + .7 * rnd()), length * (.12 + .2 * rnd()), wide * .55, false);
    }
    line.forEach(([x, y], i) => {
      const p = line[Math.max(0, i - 1)]!, q = line[Math.min(n, i + 1)]!, along = Math.atan2(q[1] - p[1], q[0] - p[0]), t = i / n;
      const w = Math.max(.00025, wide * .5 * (fork ? Math.sin(Math.PI * t) ** .5 : 1 - t) * (.6 + .8 * rnd())), nx = -Math.sin(along), ny = Math.cos(along), tone = shade(under, .62 + .2 * rnd());
      left.push(b.point(x + nx * w, y + ny * w, 0, tone, looks.broken, 0, [-.85 * nx, -.85 * ny, .53], true));
      floor.push(b.point(x + nx * w * .2, y + ny * w * .2, -Math.min(.012, 4 * w + .001), shade(black, 2), looks.dark, 0, [0, 0, 1], true));
      right.push(b.point(x - nx * w, y - ny * w, 0, tone, looks.broken, 0, [.85 * nx, .85 * ny, .53], true));
      path.push([x + nx * w, y + ny * w], [x - nx * w, y - ny * w]);
    });
    for (let i = 1; i <= n; i++) {
      b.quad(floor[i - 1]!, floor[i]!, left[i]!, left[i - 1]!); b.quad(right[i - 1]!, right[i]!, floor[i]!, floor[i - 1]!);
      b.lid([path[2 * i - 1]!, path[2 * i + 1]!, path[2 * i]!, path[2 * i - 2]!]);
    }
  };
  const [w, h] = d.size, a = Math.atan2(h, w);
  run(-w / 2, -h / 2, a, Math.hypot(w, h), .0042, true);
  return b.shape;
}

/** Render that has come off a brick wall: a coat 18 mm thick, first its rough under coat and then the bricks. */
function render(d: Damage): Shape {
  const [w, h] = [d.size[0] / 2, d.size[1] / 2], seed = d.seed, coat = .007, brick = .019, second = .16;
  // Above 0 where the top coat is gone, above `second` where the under coat is too.
  const gone = (u: number, v: number) => 1 - Math.hypot(u / w, v / h) ** 1.25 * .92 + .34 * noise(u * 5.2, v * 5.2, seed) + .17 * noise(u * 13, v * 13, seed + 1) + .075 * noise(u * 34, v * 34, seed + 2) - .1 - smooth(.95, 1.2, Math.max(Math.abs(u / w), Math.abs(v / h)));
  const inner = (u: number, v: number) => gone(u, v) - second - .16 * noise(u * 8 + 9, v * 8, seed + 4) - .05 * noise(u * 30, v * 30, seed + 6);
  const height: Height = (u, v) => (gone(u, v) <= 0 ? 0 : inner(u, v) <= 0 ? -coat - .0016 * noise(u * 70, v * 70, seed + 7) : -brick);
  const b = new Builder(height, .07), step = .017, nu = Math.ceil(2.5 * w / step), nv = Math.ceil(2.5 * h / step);
  type P = { u: number; v: number; g: number; k: number };
  const at = (i: number, j: number): P => { const u = (i - nu / 2) * step + .3 * step * (hash(i, j, seed) - .5), v = (j - nv / 2) * step + .3 * step * (hash(j, i, seed) - .5); return { u, v, g: gone(u, v), k: inner(u, v) }; };
  const between = (a: P, c: P, t: number): P => ({ u: mix(a.u, c.u, t), v: mix(a.v, c.v, t), g: mix(a.g, c.g, t), k: mix(a.k, c.k, t) });
  const cut = (ring: P[], f: (p: P) => number) => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]!, a = f(p), c = f(q); return [...(a >= 0 ? [p] : []), ...((a >= 0) !== (c >= 0) ? [between(p, q, a / (a - c))] : [])]; });
  const rough = (u: number, v: number) => blend(under, fresh, .4 + .4 * noise(u * 40, v * 40, seed + 11));
  /** The torn face between two depths, along the line where `f` is 0. Its foot stands a little further in than its top. */
  const cliff = (ring: P[], f: (p: P) => number, top: number, foot: (p: P) => number, field: Height) => {
    const ends = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]!, a = f(p), c = f(q); return (a >= 0) !== (c >= 0) ? [{ p: between(p, q, a / (a - c)), out: a >= 0 }] : []; });
    if (ends.length !== 2) return;
    // Walk so that the open side is on the left.
    const [from, to] = ends[0]!.out ? [ends[0]!.p, ends[1]!.p] : [ends[1]!.p, ends[0]!.p];
    const side = (p: P) => { const e = .011, x = field(p.u + e, p.v) - field(p.u - e, p.v), y = field(p.u, p.v + e) - field(p.u, p.v - e), n = Math.hypot(x, y) || 1; return [x / n, y / n] as const; };
    const make = (p: P, lift: number, inwards: number, k: number) => { const [x, y] = side(p); return b.point(p.u + x * inwards, p.v + y * inwards, lift, shade(blend(fresh, dust, .5), k), looks.broken, 0, [.86 * x, .86 * y, .5]); };
    b.quad(make(from, top, 0, 1.15), make(from, foot(from), .0028, .8), make(to, foot(to), .0028, .8), make(to, top, 0, 1.15));
  };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
    for (const tri of [[q[0]!, q[1]!, q[2]!], [q[0]!, q[2]!, q[3]!]]) {
      if (tri.every((p) => p.g < 0)) continue;
      const open = cut(tri, (p) => p.g);
      if (open.length < 3) continue;
      b.lid(open.map((p) => [p.u, p.v] as const));
      const upper = cut(open, (p) => -p.k), lower = cut(open, (p) => p.k);
      if (upper.length > 2) b.fan(upper.map((p) => b.point(p.u, p.v, Math.min(-coat * .6, -coat - .0016 * noise(p.u * 70, p.v * 70, seed + 7)), rough(p.u, p.v), looks.mortar)));
      if (lower.length > 2) b.fan(lower.map((p) => b.point(p.u, p.v, -brick, [1, 1, 1], looks.brick, 0, [0, 0, 1])));
      cliff(tri, (p) => p.g, 0, (p) => (p.k > 0 ? -brick : -coat), gone);
      if (open.length > 2) cliff(open, (p) => p.k, -coat, () => -brick, inner);
    }
  }
  b.stain(0, -h * .1, [[w * .5, [.47, .465, .46]], [w * .95, [.46, .455, .45]], [w * 1.35, even]], seed, h / w);
  // What it left on the wall as it ran down.
  b.stain(0, -h * 1.25, [[w * .2, [.44, .43, .415]], [w * .7, [.47, .465, .455]], [w, even]], seed + 1, .9);
  return b.shape;
}

/** Glazed tiles, each a piece of its own, 7 mm proud. Some have come off and left their bed, some are cracked across. */
function tiles(d: Damage): Shape {
  const pitch = .1, gap = .0014, proud = .0075, base = .0016, rnd = dice(d.seed), nu = Math.round(d.size[0] / pitch), nv = Math.round(d.size[1] / pitch);
  const state = Array.from({ length: nu * nv }, (_, k) => { const i = k % nu, j = Math.floor(k / nu), edge = i === 0 || j === 0 || i === nu - 1 || j === nv - 1, r = rnd(); return r < (edge ? .14 : .05) || (j > nv - 3 && i > nu - 3 && r < .75) ? "off" : r > .9 ? "split" : "whole"; });
  const is = (u: number, v: number) => { const i = Math.floor(u / pitch + nu / 2), j = Math.floor(v / pitch + nv / 2); return i < 0 || j < 0 || i >= nu || j >= nv ? undefined : { i, j, s: state[j * nu + i]!, x: u / pitch + nu / 2 - i, y: v / pitch + nv / 2 - j }; };
  const height: Height = (u, v) => { const t = is(u, v); return !t ? 0 : t.s === "off" || Math.min(t.x, t.y, 1 - t.x, 1 - t.y) * pitch < gap ? base : proud; };
  const b = new Builder(height, .03), glaze = srgb(0xaeb6aa), old = srgb(0x98a390);
  // The bed under all of it, with the ridges of the comb. Its edge stands on the wall.
  const m = 2, side = (n: number) => Array.from({ length: n * m + 1 }, (_, i) => (i / m - n / 2) * pitch);
  const us = side(nu), vs = side(nv), grid = vs.map((v) => us.map((u) => b.point(u, v, base, shade(bed, .9 + .2 * noise(u * 30, v * 30, 7)), looks.mortar, 0, [0, 0, 1])));
  for (let j = 1; j < vs.length; j++) for (let i = 1; i < us.length; i++) b.quad(grid[j - 1]![i - 1]!, grid[j - 1]![i]!, grid[j]![i]!, grid[j]![i - 1]!);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const s = state[j * nu + i]!;
    if (s === "off") continue;
    const u0 = (i - nu / 2) * pitch + gap, v0 = (j - nv / 2) * pitch + gap, u1 = u0 + pitch - 2 * gap, v1 = v0 + pitch - 2 * gap;
    const colour = shade(blend(glaze, old, hash(i, j, d.seed)), .94 + .1 * hash(j, i, d.seed)), lean = [.012 * (hash(i, j, 5) - .5), .012 * (hash(i, j, 6) - .5)] as const;
    const slab = (ring: [number, number][], tilt: readonly [number, number], drop: number) => {
      const cu = ring.reduce((a, p) => a + p[0], 0) / ring.length, cv = ring.reduce((a, p) => a + p[1], 0) / ring.length, round = .0022;
      const lift = (u: number, v: number) => proud - drop - tilt[0] * (u - cu) - tilt[1] * (v - cv), face: [number, number, number] = [tilt[0], tilt[1], 1];
      const inset = ring.map(([u, v]) => { const x = cu - u, y = cv - v, n = Math.hypot(x, y); return [u + x / n * round * 1.4, v + y / n * round * 1.4] as [number, number]; });
      const top = inset.map(([u, v]) => b.point(u, v, lift(u, v), colour, looks.tile, 1, face, true));
      b.fan(top);
      ring.forEach(([u, v], k) => {
        const [x, y] = ring[(k + 1) % ring.length]!, [iu, iv] = inset[k]!, [ix, iy] = inset[(k + 1) % ring.length]!, nx = y - v, ny = u - x, n = Math.hypot(nx, ny), o = [nx / n, ny / n] as const;
        const edge = (pu: number, pv: number, h: number, out: number, c: RGB, g: number) => b.point(pu, pv, h, c, looks.tile, g, [o[0] * out, o[1] * out, Math.sqrt(1 - out * out)], true);
        const a = edge(iu, iv, lift(iu, iv), .12, colour, 1), c = edge(ix, iy, lift(ix, iy), .12, colour, 1), e = edge(u, v, lift(u, v) - round * .7, .8, colour, 1), f = edge(x, y, lift(x, y) - round * .7, .8, colour, 1);
        const g = edge(u, v, 0, .98, shade(bed, .45), 0), q = edge(x, y, 0, .98, shade(bed, .45), 0);
        b.quad(a, e, f, c); b.quad(e, g, q, f);
      });
    };
    const all: [number, number][] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    if (s === "whole") { slab(all, lean, 0); continue; }
    // Broken across from one side to the other, the pieces a little apart and not quite level.
    const a = .25 + .5 * hash(i, j, 8), c = .25 + .5 * hash(i, j, 9), slit = .0005, x0 = mix(u0, u1, a), x1 = mix(u0, u1, c);
    slab([[u0, v0], [x0 - slit, v0], [x1 - slit, v1], [u0, v1]], [.02 + lean[0], -.012], 0);
    slab([[x0 + slit, v0], [u1, v0], [u1, v1], [x1 + slit, v1]], [-.016, .02 + lean[1]], .0008);
  }
  b.stain(0, 0, [[d.size[0] * .42, [.42, .415, .4]], [d.size[0] * .62, [.45, .445, .435]], [d.size[0] * .8, even]], d.seed, d.size[1] / d.size[0]);
  return b.shape;
}

export function damageShape(d: Damage): Shape {
  const s = d.kind === "crack" ? crack(d) : d.kind === "render" ? render(d) : d.kind === "tiles" ? tiles(d) : crater(d);
  if (d.tone !== undefined) s.tone = s.tone.map((t, i) => (i % 4 === 3 ? t : t * d.tone!));
  return s;
}
