// The rifle (protocol/17-items.md), made in code: a worn carbine of our own design, with painted steel, a wooden cheek
// piece tied on with cloth, a sight one looks through, and a magazine with thirty rounds seen in its slots. A game prop:
// nothing in it is measured from a real one, and no maker's name, mark or number is on it.
//
// It grew out of the still body the Forge's Studio was tried with (sites/forge/rifle-trial/make-rifle.mjs), in the same
// millimetres, and is drawn as the dart blaster is (blaster-model.mjs): in a side view, `u` forward along the barrel,
// `v` up, `x` across to the holder's right. It is written out in metres as [x, v, -u], since a model points away from
// whoever holds it, toward -z.
//
// Every shape is a list of triangles; each corner says where it is, which way it faces (so that a round thing is shaded
// as round, and an edge is rounded over) and its finish. What the finish has been through, bare metal along the edges,
// scratches and dings, is in three pictures over the whole of it (rifle-wear.mjs); the corners say how dark a hollow is.
// So it needs few materials: the worn one, the bright rounds, and what glows. After a change of the shape, or of a
// finish, `node scripts/rifle-wear.mjs` makes the pictures again, and then `node scripts/make-items.mjs` the item.
//
// What moves is a part of its own, by name: `bolt`, `handle`, `trigger`, `magazine` with its `follower` and rounds in
// it, and two that are only seen in a clip, `flash` and `casing`. No random number and no clock: the same script gives
// the same bytes, and so the same hash.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { handleSkin, rounded } from "./blaster-model.mjs";
import { layOut, WEAR } from "./rifle-wear.mjs";

/**
 * How it shoots: every number of it, here and nowhere else. The clips below, the description and the script in the box
 * (`RIFLE_SCRIPT`) are all made from these. `perMinute` is the rifle's own rate, and is said in the description as the
 * least time between two (`every`). While it fires one for each press, what anyone may send in a second
 * (`PLAY_LIMITS`, `ITEM_ASKS`) is the lower of the two, and rules.
 */
export const SHOOTS = {
  sends: "tracer",
  mode: "single",
  perMinute: 700,
  count: 30,
  reload: 2.2,
  /** In a headset: its magazine out and another in by hand, from behind the shoulder; what was left in the old one is kept (protocol/17-items.md, `rounds`). */
  reloaded: { by: "hand", from: "shoulder", dropped: "kept" },
  /**
   * As a bullet (protocol/17-items.md, "A bullet"): metres a second as it leaves; how much the air slows it; how far above
   * the sight's line it is sent, in radians, so that it is on that line at 50 m, the barrel being 6.5 cm under it; and how
   * far off its aim it may go, 3 cm at 100 m.
   */
  bullet: { speed: 920, slows: 0.03544, lift: 0.0016, spread: 0.0003 },
  /**
   * The numbers from here to `trail` are what an older kit flies it by, which knows nothing of bullets.
   * Metres a second: the most anything but a bullet may be sent at.
   */
  speed: 40,
  /** How far off its aim a shot may go, in radians either way. */
  spread: 0.004,
  /** Sent this much above the sight, in radians, so that it has fallen back to the line of sight about 10 m off. */
  lift: 0.031,
  /** Seconds it stays where it struck, before it drops as a spark. */
  stick: 0.05,
  /** Seconds of its flight that its streak of light is long. */
  trail: 0.12,
  /** What it takes from the health of whoever it reaches: as much as a dart. */
  take: 1,
};
/** Seconds from one shot to the next, at its own rate. */
export const EVERY = Math.round((60 / SHOOTS.perMinute) * 1000) / 1000;

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const RAD = Math.PI / 180;

// ---------------------------------------------------------------- what it is made of
/** A colour as it is written for a screen, as glTF wants it: in linear light. */
const hex = (h) => [1, 3, 5].map((i) => {
  const c = parseInt(h.slice(i, i + 2), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

/** The one colour that is the holder's to choose: what it fires, the dot in its sight and the mark on its front post. */
export const TINTS = { tracer: "#ff9a3d" };
export const MATERIALS = {
  steel: { metal: 0.75, rough: 0.42 },
  matte: { metal: 0, rough: 0.66 },
  // Both of them where they are laid on the pictures of their wear (rifle-wear.mjs): colour, roughness and metal are there.
  worn: { metal: 1, rough: 1, pictures: true },
  "tint:tracer": { metal: 0, rough: 0.6, color: hex(TINTS.tracer), emit: hex(TINTS.tracer) },
  flash: { metal: 0, rough: 1, color: hex("#ffcf7a"), emit: hex("#ffd98f") },
  // The lenses of the lamp and of the laser as they are when on: too bright to have a shade.
  lamp: { metal: 0, rough: 1, color: hex("#eef5ff"), emit: hex("#f4f9ff") },
  laser: { metal: 0, rough: 1, color: hex("#ff2a1c"), emit: hex("#ff3626") },
  // The glass of the sight: almost nothing, so that what is aimed at is seen through it.
  lens: { metal: 0, rough: 0.08, color: hex("#a9d6d2"), alpha: 0.09 },
};
/** A finish: its material, its colour, and the colour of its worn edges. */
const finish = (material, color, edge) => ({ material, paint: color, color: hex(color), edge: hex(edge ?? color) });
const PAINT = finish("matte", "#565b46", "#86866e");
const PAINT_DARK = finish("matte", "#434837", "#74755f");
const POLYMER = finish("matte", "#26272a", "#404246");
const RUBBER = finish("matte", "#1d1d1f", "#2c2c2f");
const IRON = finish("steel", "#3b3c42", "#82858c");
const IRON_DARK = finish("steel", "#2a2b30", "#5d6067");
const SHIELD = finish("steel", "#777a80");
const STEEL = finish("steel", "#9a9da3", "#c9ccd1");
const HOLLOW = finish("matte", "#0d0d0f");
const WOOD = finish("matte", "#6f3f24", "#96603a");
const LINEN = finish("matte", "#b9ab8d", "#cfc3a8");
const LINEN_OLD = finish("matte", "#a39678", "#bdb092");
const BRASS = finish("steel", "#c49a4a", "#e0bd74");
const COPPER = finish("steel", "#b06a42", "#cf8a60");
const FOLLOWER = finish("matte", "#a8552b", "#c0703f");
const MARK = finish("tint:tracer", "#ffffff");
const FLASH = finish("flash", "#ffffff");
const LENS = finish("lens", "#ffffff");
const RUBY = finish("steel", "#4a1210");
const LAMP_LIT = finish("lamp", "#ffffff");
const LASER_LIT = finish("laser", "#ffffff");
// By name, for the wear each has (rifle-wear.mjs).
Object.entries({ PAINT, PAINT_DARK, POLYMER, RUBBER, IRON, IRON_DARK, SHIELD, STEEL, HOLLOW, WOOD, LINEN, LINEN_OLD, BRASS, COPPER, FOLLOWER, RUBY }).forEach(([name, f]) => (f.name = name));

// ---------------------------------------------------------------- shapes, in millimetres, as [u, v, x]
/** One triangle, its corners turned so that it faces the way they say they do. `worn`: 0 the finish, 1 its edge. */
function face(f, p, n, worn = 0) {
  const flat = cross(sub(p[1], p[0]), sub(p[2], p[0]));
  if (Math.hypot(...flat) < 1e-6) return [];
  const color = worn ? mix(f.color, f.edge, worn) : f.color;
  const t = { material: f.material, finish: f.name, paint: f.paint, p, n, c: [color, color, color] };
  return [dot(flat, add(add(n[0], n[1]), n[2])) >= 0 ? t : { ...t, p: [p[0], p[2], p[1]], n: [n[0], n[2], n[1]] }];
}
const quad = (f, p, n, worn) => [...face(f, [p[0], p[1], p[2]], [n[0], n[1], n[2]], worn), ...face(f, [p[0], p[2], p[3]], [n[0], n[2], n[3]], worn)];

const area2 = (o) => o.reduce((s, p, i) => s + p[0] * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * p[1], 0);
/** An outline, going round anticlockwise. */
const wound = (o) => (area2(o) < 0 ? [...o].reverse() : o);
/** An outline cut into triangles by its corners, whether or not it bulges inward: three numbers for each. */
function cut(outline) {
  const left = outline.map((_, i) => i);
  const out = [];
  const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  while (left.length > 3) {
    let best = -1;
    let bestSpan = Infinity;
    for (let k = 0; k < left.length; k++) {
      const [i, j, l] = [left[(k + left.length - 1) % left.length], left[k], left[(k + 1) % left.length]];
      const [a, b, c] = [outline[i], outline[j], outline[l]];
      if (turn(a, b, c) <= 1e-9) continue;
      if (left.some((q) => q !== i && q !== j && q !== l && turn(a, b, outline[q]) > -1e-9 && turn(b, c, outline[q]) > -1e-9 && turn(c, a, outline[q]) > -1e-9)) continue;
      // The shortest cut first: fewer long slivers.
      const span = Math.hypot(a[0] - c[0], a[1] - c[1]);
      if (span < bestSpan) [best, bestSpan] = [k, span];
    }
    if (best < 0) best = 0;
    out.push([left[(best + left.length - 1) % left.length], left[best], left[(best + 1) % left.length]]);
    left.splice(best, 1);
  }
  out.push([...left]);
  return out;
}
/**
 * At each corner of an outline: how far a point goes for each millimetre it is set in, and the way the edge on either
 * side of it faces. Corners that turn little are shaded as one round, by the longer of the two edges; sharper ones as corners.
 */
function cornersOf(o) {
  const n = o.length;
  const edges = o.map((p, i) => {
    const q = o[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return { way: [(q[1] - p[1]) / l, -(q[0] - p[0]) / l], l };
  });
  return o.map((_, i) => {
    const [a, b] = [edges[(i + n - 1) % n], edges[i]];
    const c = a.way[0] * b.way[0] + a.way[1] * b.way[1];
    const k = 1 / Math.max(0.3, 1 + c);
    const inset = [(a.way[0] + b.way[0]) * k, (a.way[1] + b.way[1]) * k];
    if (c < 0.6) return { inset, before: a.way, after: b.way };
    const w = [a.way[0] * a.l * a.l + b.way[0] * b.l * b.l, a.way[1] * a.l * a.l + b.way[1] * b.l * b.l];
    const l = Math.hypot(...w) || 1;
    return { inset, before: [w[0] / l, w[1] / l], after: [w[0] / l, w[1] / l] };
  });
}

/** Which way a plane drawn in lies: how a point of it, and a depth through it, are said as [u, v, x]. */
const SIDE = (a, b, d) => [a, b, d];
const FRONT = (a, b, d) => [d, b, a];
const TOP = (a, b, d) => [a, d, b];
/** A way in a plane (and through it), as [u, v, x]. */
const wayIn = (plane, w, through) => unit(sub(plane(w[0], w[1], through), plane(0, 0, 0)));

/**
 * An outline given a thickness, its edges rounded over: `from` and `to` in depth, `bevel` the rounding (one number, or
 * one for each end), `ends` which of its two ends are there.
 */
function solid(f, outline, from, to, { bevel = 1.2, steps = 1, plane = SIDE, ends = [true, true] } = {}) {
  const o = wound(outline);
  const corners = cornersOf(o);
  const [b0, b1] = Array.isArray(bevel) ? bevel : [bevel, bevel];
  const point = (i, inset, d) => plane(o[i][0] - corners[i].inset[0] * inset, o[i][1] - corners[i].inset[1] * inset, d);
  const caps = [
    [-1, b0, from, ends[0]],
    [1, b1, to, ends[1]],
  ].filter((c) => c[3]);
  const tris = [];
  o.forEach((_, i) => {
    const j = (i + 1) % o.length;
    const [wi, wj] = [corners[i].after, corners[j].before];
    const [ni, nj] = [wayIn(plane, wi, 0), wayIn(plane, wj, 0)];
    tris.push(...quad(f, [point(i, 0, from + b0), point(j, 0, from + b0), point(j, 0, to - b1), point(i, 0, to - b1)], [ni, nj, nj, ni]));
    for (const [side, b, d] of caps) {
      if (!(b > 0)) continue;
      const at = (q, k, w) => {
        const a = (k / steps) * 90 * RAD;
        return { p: point(q, b * (1 - Math.cos(a)), d - side * b * (1 - Math.sin(a))), n: wayIn(plane, [w[0] * Math.cos(a), w[1] * Math.cos(a)], side * Math.sin(a)) };
      };
      for (let k = 0; k < steps; k++) {
        const [p, q, r, s] = [at(i, k, wi), at(j, k, wj), at(j, k + 1, wj), at(i, k + 1, wi)];
        tris.push(...quad(f, [p.p, q.p, r.p, s.p], [p.n, q.n, r.n, s.n], 1));
      }
    }
  });
  const faces = cut(o);
  for (const [side, b, d] of caps) {
    const w = wayIn(plane, [0, 0], side);
    for (const t of faces) tris.push(...face(f, t.map((i) => point(i, b, d)), [w, w, w]));
  }
  return tris;
}
/** A thing on the right side and the same on the left, between `near` and `far` from the middle. */
const both = (f, outline, near, far, o) => [...solid(f, outline, near, far, o), ...solid(f, outline, -far, -near, o)];
/** The same where nothing is seen of their inner side: no rounding and no face there. */
const bothOutside = (f, outline, near, far, bevel) => [
  ...solid(f, outline, near, far, { bevel: [0, bevel], ends: [false, true] }),
  ...solid(f, outline, -far, -near, { bevel: [bevel, 0], ends: [true, false] }),
];
const rect = (a0, b0, a1, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]];
/** One flat face, seen from one side only: a dark hollow, a pane. */
const patch = (f, outline, d, side, plane = SIDE) => {
  const o = wound(outline);
  const w = wayIn(plane, [0, 0], side);
  return cut(o).flatMap((t) => face(f, t.map((i) => plane(o[i][0], o[i][1], d)), [w, w, w]));
};

/** Which way a round thing lies: how far along it, and round it, are said as [u, v, x]. */
const ALONG = (v, x = 0) => (t, c, s) => [t, v + c, x + s];
const ACROSS = (u, v) => (t, c, s) => [u + c, v + s, t];
const UPWARD = (u, x = 0) => (t, c, s) => [u + c, t, x + s];
/**
 * A round thing: a line of [how far along, how far out], turned. Where the line bends little it is shaded as one curve.
 * `round` draws only that much of the way round, from `turn` (in degrees): for what is seen from one side alone.
 */
function turned(f, line, to, { sides = 12, turn = 0, round = 360 } = {}) {
  const tris = [];
  const o = to(0, 0, 0);
  const segs = line.slice(1).map((q, i) => {
    const p = line[i];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(p[1] - q[1]) / l, (q[0] - p[0]) / l];
  });
  const smooth = (i, j) => {
    if (!segs[i] || !segs[j]) return segs[i] ?? segs[j];
    if (segs[i][0] * segs[j][0] + segs[i][1] * segs[j][1] < 0.8) return null;
    const l = Math.hypot(segs[i][0] + segs[j][0], segs[i][1] + segs[j][1]);
    return [(segs[i][0] + segs[j][0]) / l, (segs[i][1] + segs[j][1]) / l];
  };
  segs.forEach((seg, i) => {
    const [p, q] = [line[i], line[i + 1]];
    const np = smooth(i - 1, i) ?? seg;
    const nq = smooth(i, i + 1) ?? seg;
    // A narrow slope between two straight pieces is an edge, and worn as one.
    const worn = Math.abs(seg[0]) > 0.3 && Math.abs(seg[0]) < 0.95 && Math.hypot(q[0] - p[0], q[1] - p[1]) < 3 ? 1 : 0;
    for (let k = 0; k < sides; k++) {
      const at = (kk, [t, r], [nt, nr]) => {
        const a = (turn + (kk / sides) * round) * RAD;
        return { p: to(t, Math.cos(a) * r, Math.sin(a) * r), n: unit(sub(to(nt, Math.cos(a) * nr, Math.sin(a) * nr), o)) };
      };
      const [a, b, c, d] = [at(k, p, np), at(k + 1, p, np), at(k + 1, q, nq), at(k, q, nq)];
      tris.push(...quad(f, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n], worn));
    }
  });
  return tris;
}

/** A frame with a hole through it: an outline and a smaller one with as many points, both drawn from the front. */
function frame(f, outer, inner, u0, u1) {
  const tris = [];
  const at = (p, u) => FRONT(p[0], p[1], u);
  for (const [o, out] of [[wound(outer), 1], [wound(inner), -1]]) {
    const corners = cornersOf(o);
    o.forEach((p, i) => {
      const j = (i + 1) % o.length;
      const [ni, nj] = [corners[i].after, corners[j].before].map((w) => wayIn(FRONT, [w[0] * out, w[1] * out], 0));
      tris.push(...quad(f, [at(p, u0), at(o[j], u0), at(o[j], u1), at(p, u1)], [ni, nj, nj, ni]));
    });
  }
  outer.forEach((p, i) => {
    const j = (i + 1) % outer.length;
    for (const [u, w] of [[u0, [-1, 0, 0]], [u1, [1, 0, 0]]]) tris.push(...quad(f, [at(p, u), at(outer[j], u), at(inner[j], u), at(inner[i], u)], [w, w, w, w], 0.6));
  });
  return tris;
}

/** A flat strap bent along a line in the side view, `t` thick each way and `w` to each side: the guard, the trigger. */
function strap(f, line, t, w, bevel = 0.8) {
  const off = (i, k) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [line[i][0] - ((b[1] - a[1]) / l) * k, line[i][1] + ((b[0] - a[0]) / l) * k];
  };
  return solid(f, [...line.map((_, i) => off(i, -t)), ...line.map((_, i) => off(line.length - 1 - i, t))], -w, w, { bevel });
}
/** A smooth line through a few points, as many more. */
const curve = (pts, steps = 3) => {
  const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
/** A shape turned about a line through `at`: `axis` 0 the way it points, 1 up, 2 across. */
function tilt(shape, axis, degrees, at) {
  const [c, s] = [Math.cos(degrees * RAD), Math.sin(degrees * RAD)];
  const [i, j] = [(axis + 1) % 3, (axis + 2) % 3];
  const go = (p) => {
    const q = [...p];
    q[i] = p[i] * c - p[j] * s;
    q[j] = p[i] * s + p[j] * c;
    return q;
  };
  return shape.map((t) => ({ ...t, p: t.p.map((p) => add(go(sub(p, at)), at)), n: t.n.map(go) }));
}
const moved = (shape, by) => shape.map((t) => ({ ...t, p: t.p.map((p) => add(p, by)) }));

// ---------------------------------------------------------------- the rifle
/** How high the barrel runs, and how high the eye looks along the sight. */
const BORE = 192;
const SIGHT = 257;

const barrel = [
  ...turned(IRON_DARK, [[300, 9], [450, 8.2]], ALONG(BORE), { sides: 12 }),
  // The brake: a sleeve with three cuts round it, and a bore one can look into.
  ...turned(IRON, [[446, 8], [448, 11.4], [456, 12.6], [458, 12.6], [458, 9.2], [463, 9.2], [463, 12.6], [469, 12.6], [469, 9.2], [474, 9.2], [474, 12.6], [480, 12.6], [480, 9.2], [485, 9.2], [485, 12.6], [494, 12.6], [496, 11], [496, 6]], ALONG(BORE), { sides: 11 }),
  ...turned(HOLLOW, [[496, 6], [484, 5.2], [484, 0]], ALONG(BORE), { sides: 12 }),
  // The block over the barrel, and the front sight on it: a post between two ears, with a mark on its tip.
  ...solid(IRON, rounded([[-12, BORE - 14], [12, BORE - 14], [12, BORE + 16], [8, BORE + 25], [-8, BORE + 25], [-12, BORE + 16]], 3, 1), 312, 342, { bevel: 1.6, plane: FRONT }),
  ...solid(IRON, [[314, 214], [340, 214], [336, 233], [319, 233]], -9.5, 9.5, { bevel: 1.4 }),
  ...both(IRON, [[319, 231], [335, 231], [331, 262], [324, 262]], 7.4, 9.6, { bevel: 0.7 }),
  ...turned(IRON_DARK, [[232, 1.5], [SIGHT - 5.2, 1.3]], UPWARD(327), { sides: 6 }),
  ...turned(MARK, [[SIGHT - 5.2, 1.3], [SIGHT - 1.4, 1.2], [SIGHT - 1.4, 0]], UPWARD(327), { sides: 6 }),
];

// Leaning ribs on each side between two rails, with the bright shield round the barrel seen through them.
const RIBS = Array.from({ length: 7 }, (_, i) => 48 + i * 34);
const handguard = [
  ...turned(SHIELD, [[8, 16.5], [306, 16.5]], ALONG(BORE), { sides: 12, turn: 15 }),
  ...solid(PAINT, rounded([[-21.5, 203], [21.5, 203], [21.5, 211], [14, 219.5], [-14, 219.5], [-21.5, 211]], [0.8, 0.8, 3, 3, 3, 3], 1), 14, 305, { bevel: 1.6, plane: FRONT }),
  ...solid(PAINT, rounded([[21.5, 181], [-21.5, 181], [-21.5, 173], [-13, 163.5], [13, 163.5], [21.5, 173]], [0.8, 0.8, 4, 4, 4, 4], 1), 14, 305, { bevel: 1.6, plane: FRONT }),
  ...RIBS.flatMap((u) => bothOutside(PAINT, [[u, 180], [u + 10, 180], [u + 24, 204], [u + 14, 204]], 16.8, 21, 0.9)),
  ...bothOutside(PAINT, [[14.5, 180], [22, 180], [36, 204], [14.5, 204]], 16.8, 21, 0.9),
  ...bothOutside(PAINT, [[286, 180], [304.5, 180], [304.5, 204], [300, 204]], 16.8, 21, 0.9),
  // A ring at each end: the nut against the receiver, and the cap round the barrel.
  ...turned(IRON, [[-1, 18], [-1, 24], [1, 25.6], [11, 25.6], [13, 24], [15, 24], [15, 17]], ALONG(BORE), { sides: 14 }),
  ...turned(IRON_DARK, [[303, 16], [304, 19.5], [308, 19.5], [310, 17.5], [310, 8]], ALONG(BORE), { sides: 14 }),
  // A pad underneath, where the other hand takes it.
  ...solid(POLYMER, rounded(rect(-11, 160, 11, 165), 1.5, 1), 86, 206, { bevel: 1.5, plane: FRONT }),
];

// On the front of the fore-end, a short rail to each side: the lamp is clamped to the left one, the laser to the right.
// Each is a part of its own, its middle in the middle of its lens, which is how the kit knows where it shines from
// (packages/sdk/src/held-lamp.ts); beside each its lens as it glows, no size at all until it is on.
const LAMP_LENS = [318, 192, -39];
const LASER_LENS = [306, 197, 34];
const sideRails = bothOutside(IRON_DARK, rect(232, 184, 296, 200), 20.5, 25.5, 0.8);
const lamp = [
  // The tail with its cap, the body, and the wider head with a bright bowl one looks into.
  ...turned(IRON_DARK, [[222, 0], [222, 9], [224, 11], [236, 11], [237, 12.2], [286, 12.2], [294, 15.4], [317, 15.4], [319, 14.4], [319, 12.6]], ALONG(192, -39), { sides: 10 }),
  ...turned(STEEL, [[319, 12.6], [308, 5], [306, 0]], ALONG(192, -39), { sides: 10 }),
  ...solid(IRON, rounded(rect(248, 181.5, 272, 202.5), 2, 1), -34, -24.5, { bevel: 1 }),
];
const laser = [
  ...solid(IRON_DARK, rounded(rect(24.5, 183, 43, 206), 3, 1), 240, 304, { bevel: 1.6, plane: FRONT }),
  ...turned(IRON, [[303, 7.4], [307, 7.4], [307, 5], [305, 5]], ALONG(197, 34), { sides: 10 }),
  ...turned(RUBY, [[305, 5], [305, 0]], ALONG(197, 34), { sides: 10 }),
  ...solid(IRON, rounded(rect(254, 187, 268, 201), 2, 1), 42.6, 44, { bevel: 0.6 }),
];
const lampLit = turned(LAMP_LIT, [[317.4, 12], [318, 0]], ALONG(192, -39), { sides: 10 });
const laserLit = turned(LASER_LIT, [[305.6, 4.8], [306.2, 0]], ALONG(197, 34), { sides: 8 });

// The rail along the top, and its teeth: none under the sight, where they would never be seen.
const TOOTH = [[-7.5, 223.5], [7.5, 223.5], [10.4, 226.4], [7.6, 229.6], [-7.6, 229.6], [-10.4, 226.4]];
const rail = [
  ...solid(IRON_DARK, rect(-7.6, 217, 7.6, 224), -186, 304, { bevel: 0, plane: FRONT }),
  ...Array.from({ length: 28 }, (_, i) => -184 + i * 17.6).filter((u) => u < -94 || u > -26).flatMap((u) => solid(IRON_DARK, TOOTH, u, u + 9, { bevel: 0, plane: FRONT })),
];

// The upper receiver, in three lengths: in the middle one its right side is cut away, and the bolt runs in the cut.
const shell = [[-17, 171], [17, 171], [17, 209.5], [10.5, 219], [-10.5, 219], [-17, 209.5]];
const shellCut = [[-17, 171], [17, 171], [17, 187], [12.4, 187], [12.4, 208], [17, 208], [17, 209.5], [10.5, 219], [-10.5, 219], [-17, 209.5]];
const [PORT0, PORT1] = [-100, -38];
const receiver = [
  ...solid(PAINT, rounded(shell, [0, 0, 2.5, 3, 3, 2.5], 1), -190, PORT0, { bevel: [2.4, 0], plane: FRONT }),
  ...solid(PAINT, rounded(shellCut, [0, 0, 0, 0, 0, 0, 0.6, 3, 3, 2.5], 1), PORT0, PORT1, { bevel: 0, plane: FRONT, ends: [false, false] }),
  ...solid(PAINT, rounded(shell, [0, 0, 2.5, 3, 3, 2.5], 1), PORT1, -1, { bevel: [0, 2], plane: FRONT }),
  ...patch(HOLLOW, rect(PORT0, 187.2, PORT1, 207.8), 12.6, 1),
  // The cover of the port, hanging open under it; what turns a casing aside, behind it; and the button behind that.
  ...tilt(solid(PAINT_DARK, rounded(rect(PORT0 + 1, 167, PORT1 - 1, 186.5), 2.5, 1), 17.6, 19.6, { bevel: 0.8 }), 0, -13, [0, 186.5, 17.6]),
  ...turned(IRON_DARK, [[PORT0, 0], [PORT0, 2], [PORT1, 2], [PORT1, 0]], ALONG(186.6, 18.2), { sides: 6 }),
  ...solid(PAINT, rounded([[-103, 189], [-103, 209], [-121, 204], [-121, 194]], 2, 1), 15, 23.5, { bevel: [0, 2.6] }),
  ...moved(tilt(turned(IRON, [[-20, 0], [-20, 5.2], [-18.6, 6.4], [-14, 6.4], [-13, 5], [6, 5]], ALONG(199, 19), { sides: 10 }), 1, 24, [0, 199, 19]), [-128, 0, 0]),
  // The lower receiver: the well the magazine goes up into, and the housing behind it.
  ...solid(PAINT_DARK, rounded([[-1, 116], [0, 171.5], [-190, 171.5], [-191, 158], [-178, 143], [-152, 134], [-78, 131], [-76, 116]].reverse(), [2, 4, 8, 8, 5, 1, 1, 2], 2), -15, 15, { bevel: 2 }),
  ...solid(PAINT_DARK, rounded([[-78, 110], [1, 110], [2, 158], [-6, 166], [-72, 166], [-78, 158]], [2, 2, 5, 4, 4, 5], 1), -18.4, 18.4, { bevel: 2.2 }),
  ...solid(IRON, rounded(rect(-80.5, 107, 4, 115), 2.5, 1), -20.4, 20.4, { bevel: 1.8 }),
  ...patch(HOLLOW, rounded(rect(-71, -13.5, -4, 13.5), 2, 1), 106.8, -1, TOP),
  // Its pins, on both sides; on the left the selector and the catch for the bolt; on the right the magazine's button.
  ...[[-10, 164, 3.4], [-104, 152, 2.6], [-128, 157, 2.6], [-176, 163, 3.4]].flatMap(([u, v, r]) => [-1, 1].flatMap((side) => turned(IRON, [[side * 17, 0], [side * 17, r - 0.6], [side * 16.4, r], [side * 14.8, r]].sort((a, b) => a[0] - b[0] || side * (b[1] - a[1])), ACROSS(u, v), { sides: 8 }))),
  ...turned(IRON, [[-18.2, 0], [-18.2, 5.6], [-17.4, 6.4], [-15, 6.4]], ACROSS(-146, 153), { sides: 10 }),
  ...solid(IRON, rounded([[-146, 148.8], [-120, 151], [-120, 156], [-146, 157.2]], 1.5, 1), -20, -17.2, { bevel: 0.8 }),
  ...solid(IRON, rounded([[-92, 146], [-82, 146], [-84, 171], [-91, 176], [-95, 170]], 2, 1), -18.4, -14.5, { bevel: 0.9 }),
  ...solid(IRON, rounded(rect(-93, 143, -82, 155), 2, 1), 14.5, 18, { bevel: 0.9 }),
];

const GUARD = curve([[-77, 131], [-79, 112], [-87, 102.5], [-101, 99.5], [-118, 100], [-130, 106], [-135, 120]], 2);
/** The grip in level slices, foot to top (blaster-model.mjs, `handleSkin`), raked back, its top inside the housing. */
const GRIP = [
  { v: 30, back: -200, front: -168, half: 13 },
  { v: 33, back: -205, front: -162, half: 16 },
  { v: 40, back: -205, front: -160, half: 16.6 },
  { v: 58, back: -198, front: -155, half: 17 },
  { v: 78, back: -191, front: -150, half: 17.2 },
  { v: 98, back: -184, front: -143, half: 16.8 },
  { v: 114, back: -180.5, front: -138, half: 16.2 },
  { v: 126, back: -179.5, front: -135, half: 15.4 },
  { v: 138, back: -179, front: -133, half: 14.4 },
  { v: 150, back: -178, front: -133, half: 13.6 },
];
const GRIP_SIDES = 16;
const gripSkin = handleSkin(GRIP, { n: 2.5 });
/** Rings round the grip, each `[how high, how far out from its skin]` for an angle, joined one to the next. */
const wrapped = (f, rings) => {
  const at = (ring, k) => {
    const a = (k / GRIP_SIDES) * 2 * Math.PI;
    const [v, lift] = ring(a);
    const n = gripSkin.facing(v, a);
    return { p: add(gripSkin.where(v, a), times(n, lift)), n };
  };
  return rings.slice(1).flatMap((ring, i) =>
    Array.from({ length: GRIP_SIDES }, (_, k) => [at(rings[i], k), at(rings[i], k + 1), at(ring, k + 1), at(ring, k)]).flatMap((q) => quad(f, q.map((x) => x.p), q.map((x) => x.n))),
  );
};
const grip = [
  ...strap(IRON, GUARD, 1.7, 5.2),
  ...wrapped(POLYMER, GRIP.map((s) => () => [s.v, 0])),
  ...patch(POLYMER, Array.from({ length: GRIP_SIDES }, (_, k) => gripSkin.where(30, (k / GRIP_SIDES) * 2 * Math.PI)).map((p) => [p[0], p[2]]), 30, -1, TOP),
  // Cloth wound round it, three turns, each leaning and standing a little proud.
  ...[57, 69, 81].flatMap((v, i) => wrapped(i % 2 ? LINEN_OLD : LINEN, [[-6.6, -0.6], [-5.6, 1.5], [5, 1.7], [6, 0]].map(([up, lift]) => (a) => [v + up + 5 * Math.cos(a), lift]))),
];

const STOCK = [[-373, 213], [-373, 101], [-330, 125], [-270, 156], [-240, 164], [-236, 170], [-236, 200], [-242, 207], [-262, 211.5]];
const stock = [
  ...turned(IRON, [[-198.5, 14], [-198.5, 18], [-197, 19.5], [-188, 19.5]], ALONG(190), { sides: 14 }),
  ...turned(IRON_DARK, [[-240, 14], [-198, 14]], ALONG(190), { sides: 12 }),
  ...turned(IRON, [[-208, 14], [-208, 17], [-207, 18], [-201, 18], [-200, 17], [-200, 14]], ALONG(190), { sides: 8 }),
  ...solid(PAINT, rounded(STOCK, [2, 2, 20, 14, 4, 3, 3, 4, 8], 2), -15.5, 15.5, { bevel: 5, steps: 2 }),
  ...solid(RUBBER, rounded([[-386, 101], [-383, 96], [-371.5, 97], [-371.5, 215], [-383, 216], [-386, 211]], [2, 2, 1, 1, 2, 2], 1), -17, 17, { bevel: 3 }),
  ...solid(WOOD, rounded([[-360, 206], [-278, 206], [-272, 213], [-284, 225], [-350, 226], [-364, 214]], [2, 2, 4, 8, 8, 4], 2), -14, 14, { bevel: 5.5, steps: 2 }),
  // Three bands of cloth that tie the wood on.
  ...solid(LINEN, [[-302, 137], [-288.5, 144], [-290.5, 228], [-304.5, 228]], -17, 17, { bevel: 4, steps: 2 }),
  ...solid(LINEN_OLD, [[-315.5, 130], [-302, 137], [-304.5, 228.6], [-318, 228.6]], -17.4, 17.4, { bevel: 4, steps: 2 }),
  ...solid(LINEN, [[-352, 110], [-339, 117.5], [-341, 228.2], [-354.5, 228.2]], -17, 17, { bevel: 4, steps: 2 }),
];

// The sight: a hood one looks through, with a pane in it and a dot of light. Seen from the holder's eye the dot stands
// on the front post's mark, so a person in a headset knows they are looking straight along it.
const HOOD = rounded(rect(-19.5, SIGHT - 17.5, 19.5, SIGHT + 19), 6, 2);
const HOLE = rounded(rect(-16.6, SIGHT - 14.6, 16.6, SIGHT + 16.1), 4, 2);
const DOT_U = -44;
const sight = [
  ...solid(IRON, [[-90, 228], [-28, 228], [-28, 233], [-34, 241], [-84, 241], [-90, 233]], -12.5, 12.5, { bevel: 1.5 }),
  ...frame(PAINT_DARK, HOOD, HOLE, -68, -38),
  ...solid(POLYMER, rounded([[-86, 240], [-66, 240], [-66, 247], [-82, 247]], 2, 1), -11, 11, { bevel: 2 }),
  ...turned(STEEL, [[12, 6.4], [17, 6.4], [18.4, 5.2], [18.4, 0]], ACROSS(-58, 234), { sides: 10 }),
  ...turned(IRON, [[19, 5], [23, 5], [24, 4], [24, 0]], ACROSS(-53, 259), { sides: 10 }),
  ...solid(IRON, [[-160, 228], [-132, 228], [-135, 235], [-157, 235]], -9, 9, { bevel: 1.2 }),
  ...[1, -1].flatMap((side) => patch(LENS, HOLE, DOT_U + 3, side, FRONT)),
  ...turned(MARK, [[DOT_U, 0], [DOT_U, 0.75]], ALONG(SIGHT), { sides: 8 }),
];

const bolt = [
  ...solid(STEEL, rounded(rect(-95, 189, -44, 206.4), 2, 1), 12.7, 15.6, { bevel: 0.9 }),
  ...solid(IRON_DARK, rect(-88, 196, -66, 200), 15, 16, { bevel: 0.4 }),
];
const handle = [
  ...solid(IRON, rounded(rect(-21, 210.5, 21, 218.5), 2.5, 1), -200, -191, { bevel: 1.6, plane: FRONT }),
  ...solid(IRON, rounded(rect(-25, 209.5, -13, 219), 2.5, 1), -203, -193, { bevel: 1.6, plane: FRONT }),
  ...solid(IRON_DARK, rect(-6, 211.5, 6, 217.5), -192, -124, { bevel: 0, plane: FRONT }),
];
const TRIGGER_PIN = [-106, 137, 0];
const trigger = strap(STEEL, curve([[-105, 139], [-108, 126], [-106.5, 116], [-101, 108.5]], 2), 1.9, 3.2);

// ---- the magazine: bent along a circle, whose middle lies ahead of it, so it comes away along its own curve
const BEND = [384, 150];
const polar = (r, degrees) => [BEND[0] - r * Math.cos(degrees * RAD), BEND[1] - r * Math.sin(degrees * RAD)];
const arc = (r0, r1, a0, a1, steps = 5) => [...Array.from({ length: steps + 1 }, (_, i) => polar(r1, a0 + ((a1 - a0) * i) / steps)), ...Array.from({ length: steps + 1 }, (_, i) => polar(r0, a1 - ((a1 - a0) * i) / steps))];
/** How far apart the rounds lie round the bend, in degrees, and where the top one is. */
const COUNT = SHOOTS.count;
const PITCH = 0.614;
const TOP_AT = -0.9;
const magazine = [
  // Its front and its back; between them a slot down each side, with bars across it, where the rounds are seen.
  ...solid(POLYMER, arc(389, 403.5, -2.2, 17.8, 5), -11.6, 11.6, { bevel: 1.5 }),
  ...solid(POLYMER, arc(427.5, 451, -2.2, 17.8, 5), -11.6, 11.6, { bevel: 1.5 }),
  ...solid(HOLLOW, arc(402, 429, -1, 17.8, 3), -0.35, 0.35, { bevel: 0 }),
  ...both(POLYMER, arc(402.5, 428.5, -1.6, 6, 2), 9.8, 11.2, { bevel: 0.4 }),
  ...[9, 12.6].flatMap((a) => both(POLYMER, arc(402.5, 428.5, a, a + 0.55, 1), 9.8, 11.4, { bevel: 0.4 })),
  ...both(POLYMER, arc(402.5, 428.5, 16.1, 17.8, 1), 9.4, 11.3, { bevel: 0.4 }),
  // Its foot.
  ...solid(IRON, rounded(wound(arc(386, 454, 17.6, 19.3, 1)), 2, 1), -13.6, 13.6, { bevel: 1.8 }),
];
/** The `i`th round from the top: `whole` where all of it may be seen. */
const roundAt = (i, whole) => {
  const right = i % 2 === 0 ? 1 : -1;
  const [c, s] = [Math.cos((TOP_AT + i * PITCH) * RAD), Math.sin((TOP_AT + i * PITCH) * RAD)];
  // Along it: how far from the middle of the bend; round it: along the bend, and across.
  const to = (t, a, b) => [BEND[0] - t * c + a * s, BEND[1] - t * s - a * c, right * 4.7 + b];
  if (!whole) return turned(BRASS, [[429, 4.5], [414, 4.4], [409, 2.8], [402, 2.7]], to, { sides: 4, turn: right > 0 ? 10 : 190, round: 160 }).map(outward(to, right));
  return [...turned(BRASS, [[447, 0], [447, 4.5], [414, 4.4], [409, 2.8], [404, 2.7]], to, { sides: 6 }), ...turned(COPPER, [[404, 2.6], [397, 1.9], [391.5, 0]], to, { sides: 6 })].map(outward(to, right));
};
/** `turned` reads a line from its low end to its high one; a round is said from its base, the other way: faced outward here. */
const outward = (to, right) => (t) => {
  const middle = times(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3);
  const n = add(add(t.n[0], t.n[1]), t.n[2]);
  const from = to(0, 0, 0);
  const along = unit(sub(to(1, 0, 0), from));
  const r = sub(middle, from);
  const off = sub(r, times(along, dot(r, along)));
  const out = Math.hypot(...off) > 0.5 && Math.abs(dot(unit(n), along)) < 0.9 ? dot(n, off) : dot(n, times(along, dot(r, along) - 420));
  return out >= 0 ? t : { ...t, p: [t.p[0], t.p[2], t.p[1]], n: [t.n[0], t.n[2], t.n[1]].map((x) => times(x, -1)) };
};
/**
 * The rounds in five stacks, of 16, 8, 4, 2 and 1. Any number from none to 31 is some of them one under another, so
 * what is left is shown by five parts and never thirty. A stack is made where it lies when the magazine is full (the
 * last isn't in it then), and a pose turns it round the bend to where it lies now.
 */
const STACKS = [16, 8, 4, 2, 1];
const lies = (left) => {
  let above = 0;
  return STACKS.map((n) => {
    if (!(left & n)) return null;
    const at = above;
    above += n;
    return at;
  });
};
const FULL = lies(COUNT).map((at) => at ?? 0);
const stacks = STACKS.map((n, k) => ({ name: `rounds${n}`, hidden: !(COUNT & n), shape: Array.from({ length: n }, (_, i) => roundAt(FULL[k] + i, i < 2)).flat() }));
const follower = solid(FOLLOWER, arc(404, 427, TOP_AT + (COUNT - 0.4) * PITCH, TOP_AT + (COUNT + 1.4) * PITCH, 1), -9.4, 9.4, { bevel: 1 });

// ---- seen only as it fires: the flash before the muzzle, and the casing thrown out of the port
const MUZZLE = [497, BORE, 0];
const flash = [
  ...turned(FLASH, [[498, 3], [510, 9], [548, 0]], ALONG(BORE), { sides: 6 }),
  ...[0, 60, 120, 180, 240, 300].flatMap((a) => moved(tilt(tilt(turned(FLASH, [[0, 3], [8, 4.2], [30, 0]], ALONG(0), { sides: 4 }), 2, 62, [0, 0, 0]), 0, a + 30, [0, 0, 0]), [499, BORE, 0])),
];
const CASING = [-66, 198, 14];
const casing = moved(turned(BRASS, [[-20, 0], [-20, 4.6], [10, 4.5], [14, 3], [19, 3], [19, 0]], ALONG(CASING[1], CASING[2]), { sides: 7 }), [CASING[0], 0, 0]);

/** Where the whole of it turns from as it kicks: the shoulder it would be against. */
const SHOULDER = [-380, 188, 0];
const TINY = 0.001;
/**
 * The parts: a name, what it moves with (`under`), where it turns about (`pivot`, in the side view), and its shape.
 * `hidden`: too small to see until a clip shows it, since a part can't be nothing at all.
 */
const PARTS = [
  { name: "gun", pivot: SHOULDER, shape: [...barrel, ...handguard, ...sideRails, ...rail, ...receiver, ...grip, ...stock, ...sight] },
  { name: "bolt", under: "gun", pivot: [-70, 198, 14], shape: bolt },
  { name: "handle", under: "gun", pivot: [-196, 214, 0], shape: handle },
  { name: "trigger", under: "gun", pivot: TRIGGER_PIN, shape: trigger },
  { name: "magazine", under: "gun", pivot: [...BEND, 0], shape: magazine },
  { name: "follower", under: "magazine", pivot: [...BEND, 0], shape: follower },
  ...stacks.map((s) => ({ ...s, under: "magazine", pivot: [...BEND, 0] })),
  { name: "flashlight", under: "gun", pivot: LAMP_LENS, shape: lamp },
  { name: "flashlight-lit", under: "gun", pivot: LAMP_LENS, shape: lampLit, hidden: true },
  { name: "laser", under: "gun", pivot: LASER_LENS, shape: laser },
  { name: "laser-lit", under: "gun", pivot: LASER_LENS, shape: laserLit, hidden: true },
  { name: "flash", under: "gun", pivot: MUZZLE, shape: flash, hidden: true },
  { name: "casing", under: "gun", pivot: CASING, shape: casing, hidden: true },
];

// ---------------------------------------------------------------- how it moves
// A move is a list of [when, in seconds, and what]: `slide` in millimetres as [u, v, x] from where the part rests,
// `turn` in degrees as [roll, yaw, up] (`turnOf`), `size` from 0 to 1.
const HERE = 1;
const GONE = TINY;
/** Every part of the magazine's count, as `left` rounds lie in it. `from`: until then, it is as an empty one. */
const counted = (left, from = 0) => {
  const now = lies(left);
  const at = (value, before) => (from ? [[0, before], [from, before], [from + 0.002, value], [from + 0.05, value]] : [[0, value], [0.05, value]]);
  return [
    ...STACKS.flatMap((n, k) => {
      const turn = [0, 0, ((now[k] ?? 0) - FULL[k]) * PITCH];
      return [{ part: `rounds${n}`, size: at(now[k] === null ? GONE : HERE, GONE) }, ...(now[k] === null ? [] : [{ part: `rounds${n}`, turn: at(turn, turn) }])];
    }),
    { part: "follower", turn: at([0, 0, (left - COUNT) * PITCH], [0, 0, -COUNT * PITCH]) },
  ];
};
/** Turned about the line across it: the muzzle `up` by so many degrees, and rolled over to the right. */
const up = (degrees, roll = 0) => [roll, 0, degrees];
// The bolt is home again within the time of one shot at the rifle's own rate, so the same clip will do however fast it fires.
const fire = {
  name: "fire",
  moves: [
    { part: "gun", turn: [[0, up(0)], [0.03, up(1.5)], [0.075, up(0.9)], [0.16, up(0)]] },
    { part: "gun", slide: [[0, [0, 0, 0]], [0.025, [-9, 0, 0]], [0.16, [0, 0, 0]]] },
    { part: "bolt", slide: [[0, 0], [0.3, -45], [0.42, -45], [0.95, 0]].map(([k, u]) => [Math.round(k * EVERY * 1000) / 1000, [u, 0, 0]]) },
    { part: "trigger", turn: [[0, up(0)], [0.02, up(-14)], [0.07, up(-14)], [0.13, up(0)]] },
    { part: "flash", size: [[0, GONE], [0.008, HERE], [0.03, 0.6], [0.048, GONE]] },
    { part: "casing", size: [[0, GONE], [0.028, GONE], [0.03, HERE], [0.33, HERE], [0.36, GONE]] },
    { part: "casing", slide: [[0, [0, 0, 0]], [0.03, [0, 0, 4]], [0.12, [-28, 62, 130]], [0.22, [-60, 58, 270]], [0.36, [-105, -90, 450]]] },
    { part: "casing", turn: [[0, [0, 0, 0]], [0.12, [0, 110, 40]], [0.22, [0, 220, 80]], [0.36, [0, 350, 130]]] },
  ],
};
/** A turn said in the side view (degrees about the way it points, about up, and the muzzle up), as x, y, z, w. */
const turnOf = ([roll, yaw, pitch]) => {
  const q = (axis, degrees) => [...times(axis, Math.sin((degrees * RAD) / 2)), Math.cos((degrees * RAD) / 2)];
  const mul = ([ax, ay, az, aw], [bx, by, bz, bw]) => [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
  return mul(mul(q([1, 0, 0], pitch), q([0, 1, 0], yaw)), q([0, 0, -1], roll));
};
/** The hand's middle on the main grip, in the side view. */
const IN_HAND = [-166, 88, 16];
/** The slide that goes with a turn of the whole rifle, so that it turns in the hand that holds it and not out of it. */
const aboutTheGrip = (turns) => {
  const c = sub(IN_HAND, SHOULDER);
  const arm = [c[2], c[1], -c[0]];
  const steps = turns.flatMap(([t, turn], i) => (i === 0 ? [[t, turn]] : [[(turns[i - 1][0] + t) / 2, turn.map((d, k) => (d + turns[i - 1][1][k]) / 2)], [t, turn]]));
  return steps.map(([t, turn]) => {
    const [x, y, z, w] = turnOf(turn);
    const around = times(cross([x, y, z], arm), 2);
    const moved = [0, 1, 2].map((k) => arm[k] + w * around[k] + cross([x, y, z], around)[k]);
    const [right, high, back] = sub(arm, moved);
    return [t, [-back, high, right]];
  });
};
const TIPPED = [[0, up(0)], [0.26, up(15, 24)], [1.18, up(15, 24)], [1.24, up(16.4, 24)], [1.34, up(14.6, 23)], [1.5, up(11, 14)], [1.62, up(11, 14)], [1.76, up(11.6, 14)], [1.8, up(10, 13)], [2.08, up(-0.6)], [SHOOTS.reload, up(0)]];
// The rifle is tipped up and over so that its magazine is in view; the old one drops along its bend and is gone; a new
// one comes up the same way and is knocked home; the handle and the bolt are drawn back and let go.
const reload = {
  name: "reload",
  moves: [
    { part: "gun", turn: TIPPED },
    { part: "gun", slide: aboutTheGrip(TIPPED) },
    { part: "magazine", turn: [[0, up(0)], [0.3, up(0)], [0.44, up(9)], [0.56, up(20)], [0.7, up(24)], [0.98, up(24)], [1.16, up(4)], [1.2, up(0)], [SHOOTS.reload, up(0)]] },
    { part: "magazine", slide: [[0, [0, 0, 0]], [0.44, [0, 0, 0]], [0.56, [0, -30, 0]], [0.7, [-10, -260, 0]], [0.72, [40, -120, -30]], [0.98, [40, -120, -30]], [1.12, [0, 0, 0]], [SHOOTS.reload, [0, 0, 0]]] },
    { part: "magazine", size: [[0, HERE], [0.698, HERE], [0.7, GONE], [0.96, GONE], [0.98, HERE], [SHOOTS.reload, HERE]] },
    { part: "handle", slide: [[0, [0, 0, 0]], [1.5, [0, 0, 0]], [1.66, [-58, 0, 0]], [1.74, [-58, 0, 0]], [1.8, [0, 0, 0]], [SHOOTS.reload, [0, 0, 0]]] },
    { part: "bolt", slide: [[0, [0, 0, 0]], [1.52, [0, 0, 0]], [1.66, [-45, 0, 0]], [1.74, [-45, 0, 0]], [1.79, [0, 0, 0]], [SHOOTS.reload, [0, 0, 0]]] },
  ],
};
/**
 * The clips. A shot's (`fire`) and a reload's are moments; a count's name begins "pose", so the magazine stays as the
 * count left it (protocol/17-items.md). `pose30` fills it, while the reload has it out of sight.
 *
 * The first eight are chosen: a kit from before `MODEL_CLIPS` (packages/core/src/glb.ts) reads a model's first eight and
 * no more, and with these it still fires and reloads, and shows the magazine's level in steps of six.
 */
const COARSE = [30, 24, 18, 12, 6, 0];
const CLIPS = [fire, reload, ...[...COARSE, ...Array.from({ length: COUNT }, (_, i) => COUNT - i).filter((n) => !COARSE.includes(n))].map((left) => ({ name: `pose${left}`, moves: counted(left, left === COUNT ? 0.84 : 0) }))];

// ---------------------------------------------------------------- hollows a little darker
/** Boxes round boxes round triangles, for asking what lies near a corner. */
function tree(tris) {
  const boxed = tris.map((t) => ({ t, lo: [0, 1, 2].map((i) => Math.min(...t.p.map((p) => p[i]))), hi: [0, 1, 2].map((i) => Math.max(...t.p.map((p) => p[i]))) }));
  const make = (list) => {
    const lo = [0, 1, 2].map((i) => list.reduce((m, b) => Math.min(m, b.lo[i]), Infinity));
    const hi = [0, 1, 2].map((i) => list.reduce((m, b) => Math.max(m, b.hi[i]), -Infinity));
    if (list.length <= 6) return { lo, hi, list };
    const wide = [0, 1, 2].reduce((m, i) => (hi[i] - lo[i] > hi[m] - lo[m] ? i : m), 0);
    const sorted = [...list].sort((a, b) => a.lo[wide] + a.hi[wide] - b.lo[wide] - b.hi[wide]);
    const half = sorted.length >> 1;
    return { lo, hi, kids: [make(sorted.slice(0, half)), make(sorted.slice(half))] };
  };
  return make(boxed);
}
/** How far off the nearest triangle is that way, no farther than `far`; or `far`. */
function meets(node, o, d, far) {
  let near = 0;
  let last = far;
  for (let i = 0; i < 3; i++) {
    const k = 1 / (d[i] || 1e-12);
    const [a, b] = [(node.lo[i] - o[i]) * k, (node.hi[i] - o[i]) * k];
    near = Math.max(near, Math.min(a, b));
    last = Math.min(last, Math.max(a, b));
  }
  if (near > last) return far;
  if (node.kids) {
    const first = meets(node.kids[0], o, d, far);
    return Math.min(first, meets(node.kids[1], o, d, first));
  }
  let best = far;
  for (const { t } of node.list) {
    const [e1, e2] = [sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0])];
    const h = cross(d, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(o, t.p[0]);
    const a = dot(s, h) / det;
    if (a < 0 || a > 1) continue;
    const q = cross(s, e1);
    const b = dot(d, q) / det;
    if (b < 0 || a + b > 1) continue;
    const w = dot(e2, q) / det;
    if (w > 0.05 && w < best) best = w;
  }
  return best;
}
/** Ways spread evenly over a half ball, the middle of it up. */
const WAYS = Array.from({ length: 24 }, (_, i) => {
  const z = Math.sqrt((i + 0.5) / 24);
  const a = i * 2.399963;
  return [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z];
});
/** How open a corner of the shape is, from 0 to 1: how little of what it faces is taken up by the rifle itself, within 34 mm. */
function openness(about) {
  const FAR = 34;
  const known = new Map();
  return (p, n) => {
    const key = [...p, ...n].map((x) => x.toFixed(2)).join();
    let open = known.get(key);
    if (open === undefined) {
      const side = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      const other = cross(n, side);
      const o = add(p, times(n, 0.25));
      open = WAYS.reduce((s, w) => s + meets(about, o, add(add(times(side, w[0]), times(other, w[1])), times(n, w[2])), FAR) / FAR, 0) / WAYS.length;
      known.set(key, open);
    }
    return open;
  };
}
/**
 * The rifle's parts as they are written: each corner darkened by how little open it is, and its two finishes on the pictures of what they have
 * been through (rifle-wear.mjs), whose place there each corner is given. Then the finish's own colour is in the picture, and only the shade in the corner.
 */
export function wornParts() {
  const light = openness(tree(PARTS.filter((p) => !p.hidden).flatMap((p) => p.shape.filter((t) => t.material !== "lens"))));
  const laid = layOut(PARTS, light);
  const parts = PARTS.map((part, i) => ({
    ...part,
    shape: part.shape.map((t, k) => {
      const uv = laid.places[i][k];
      if (part.hidden || (t.material !== "steel" && t.material !== "matte")) return t;
      const shade = t.p.map((p, c) => 0.42 + 0.58 * light(p, t.n[c]));
      return uv ? { ...t, material: "worn", uv, c: shade.map((s) => [s, s, s]) } : { ...t, c: t.c.map((c, n) => times(c, shade[n])) };
    }),
  }));
  return { parts, raw: PARTS, laid, light };
}

// ---------------------------------------------------------------- written out
const point = ([u, v, x]) => [x / 1000, v / 1000, -u / 1000];
const facing = ([u, v, x]) => [x, v, -u];

/** The file: parts as nodes by name, clips by name, colours in the corners, and each corner written once. */
function glb(parts, clips, pictures = null) {
  const names = [...new Set(parts.flatMap((p) => p.shape.map((t) => t.material)))];
  const round = (x) => Math.round(x * 1e5) / 1e5 || 0;
  const at = (name) => parts.findIndex((p) => p.name === name);
  const home = (p) => point(p.pivot);
  const rest = (p) => sub(home(p), p.under ? home(parts[at(p.under)]) : [0, 0, 0]);
  const json = {
    asset: { version: "2.0", generator: "nswp make-items" },
    scene: 0,
    scenes: [{ nodes: parts.flatMap((p, i) => (p.under ? [] : [i])) }],
    nodes: parts.map((p, i) => {
      const children = parts.flatMap((c, k) => (c.under === p.name ? [k] : []));
      return { name: p.name, mesh: i, translation: rest(p).map(round), ...(p.hidden ? { scale: [TINY, TINY, TINY] } : {}), ...(children.length ? { children } : {}) };
    }),
    meshes: [],
    materials: names.map((name) => {
      const m = MATERIALS[name];
      return { name, pbrMetallicRoughness: { baseColorFactor: [...(m.color ?? [1, 1, 1]).map(round), m.alpha ?? 1], metallicFactor: m.metal, roughnessFactor: m.rough, ...(m.pictures ? { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 } } : {}) }, ...(m.pictures ? { normalTexture: { index: 2 } } : {}), ...(m.emit ? { emissiveFactor: m.emit.map(round) } : {}), ...(m.alpha === undefined ? {} : { alphaMode: "BLEND" }) };
    }),
    ...(clips.length ? { animations: [] } : {}),
    buffers: [{ byteLength: 0 }],
    bufferViews: [],
    accessors: [],
  };
  const chunks = [];
  let offset = 0;
  const view = (typed, target) => {
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: typed.byteLength, ...(target ? { target } : {}) });
    const padded = new Uint8Array(Math.ceil(typed.byteLength / 4) * 4);
    padded.set(new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength));
    chunks.push(padded);
    offset += padded.length;
    return json.bufferViews.length - 1;
  };
  if (pictures) {
    json.images = pictures.map(([name, bytes]) => ({ name, mimeType: "image/jpeg", bufferView: view(bytes) }));
    json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }];
    json.textures = pictures.map((_, source) => ({ sampler: 0, source }));
  }
  const put = (accessor) => json.accessors.push(accessor) - 1;
  for (const part of parts) {
    const mesh = { name: part.name, primitives: [] };
    for (const name of names) {
      const tris = part.shape.filter((t) => t.material === name);
      if (!tris.length) continue;
      const coloured = MATERIALS[name].color === undefined;
      const [pos, nor, col, uvs, index, seen] = [[], [], [], [], [], new Map()];
      for (const t of tris) {
        // The side view is written out the other way round, so each triangle is turned over with it.
        const p = t.p.map((q) => sub(point(q), home(part)).map(round));
        const flat = cross(sub(p[1], p[0]), sub(p[2], p[0]));
        const n = t.n.map((q) => facing(q).map((x) => Math.round(x * 1000) / 1000 || 0));
        for (const i of dot(flat, add(add(n[0], n[1]), n[2])) >= 0 ? [0, 1, 2] : [0, 2, 1]) {
          const c = t.c[i].map((x) => Math.round(Math.min(1, Math.max(0, x)) * 65535));
          // A picture's rows are said from its top.
          const uv = t.uv ? [t.uv[i][0], 1 - t.uv[i][1]].map((x) => Math.round(x * 65535)) : [];
          const key = [...p[i], ...n[i], ...(coloured ? c : []), ...uv].join();
          let k = seen.get(key);
          if (k === undefined) {
            seen.set(key, (k = pos.length / 3));
            pos.push(...p[i]);
            nor.push(...n[i]);
            col.push(...c, 65535);
            uvs.push(...uv);
          }
          index.push(k);
        }
      }
      const count = pos.length / 3;
      const edge = (pick) => [0, 1, 2].map((i) => Math.fround(pos.reduce((m, x, k) => (k % 3 === i ? pick(m, x) : m), pos[i])));
      const attributes = {
        POSITION: put({ bufferView: view(new Float32Array(pos), 34962), componentType: 5126, count, type: "VEC3", min: edge(Math.min), max: edge(Math.max) }),
        NORMAL: put({ bufferView: view(new Float32Array(nor), 34962), componentType: 5126, count, type: "VEC3" }),
        ...(coloured ? { COLOR_0: put({ bufferView: view(new Uint16Array(col), 34962), componentType: 5123, normalized: true, count, type: "VEC4" }) } : {}),
        ...(uvs.length ? { TEXCOORD_0: put({ bufferView: view(new Uint16Array(uvs), 34962), componentType: 5123, normalized: true, count, type: "VEC2" }) } : {}),
      };
      mesh.primitives.push({ attributes, indices: put({ bufferView: view(new Uint16Array(index), 34963), componentType: 5123, count: index.length, type: "SCALAR" }), material: names.indexOf(name) });
    }
    json.meshes.push(mesh);
  }
  // Keys that are the same in many clips (the poses') are written once.
  const kept = new Map();
  const keys = (values, type) => {
    const list = values.flat().map((x) => (type === "SCALAR" ? x : round(x)));
    const key = `${type} ${list.join()}`;
    if (!kept.has(key)) {
      const typed = new Float32Array(list);
      kept.set(key, put({ bufferView: view(typed), componentType: 5126, count: values.length, type, ...(type === "SCALAR" ? { min: [typed[0]], max: [typed[typed.length - 1]] } : {}) }));
    }
    return kept.get(key);
  };
  for (const clip of clips) {
    const animation = { name: clip.name, samplers: [], channels: [] };
    for (const move of clip.moves) {
      const node = at(move.part);
      const [path, list, type] = move.turn
        ? ["rotation", move.turn.map(([, d]) => turnOf(d)), "VEC4"]
        : move.slide
          ? ["translation", move.slide.map(([, d]) => add(rest(parts[node]), point(d))), "VEC3"]
          : ["scale", move.size.map(([, k]) => [k, k, k]), "VEC3"];
      const input = keys((move.turn ?? move.slide ?? move.size).map(([t]) => t), "SCALAR");
      animation.samplers.push({ input, output: keys(list, type), interpolation: "LINEAR" });
      animation.channels.push({ sampler: animation.samplers.length - 1, target: { node, path } });
    }
    json.animations.push(animation);
  }
  json.buffers[0].byteLength = offset;
  const said = new TextEncoder().encode(JSON.stringify(json));
  const head = new Uint8Array(Math.ceil(said.length / 4) * 4).fill(0x20);
  head.set(said);
  const file = new Uint8Array(28 + head.length + offset);
  const v = new DataView(file.buffer);
  for (const [i, n] of [[0, 0x46546c67], [4, 2], [8, file.length], [12, head.length], [16, 0x4e4f534a], [20 + head.length, offset], [24 + head.length, 0x004e4942]]) v.setUint32(i, n, true);
  file.set(head, 20);
  let to = 28 + head.length;
  for (const c of chunks) {
    file.set(c, to);
    to += c.length;
  }
  return file;
}

/** The rifle's file. */
export function rifleGlb() {
  const picture = (name) => [name, new Uint8Array(readFileSync(join(WEAR, name + ".jpg")))];
  return glb(wornParts().parts, CLIPS, ["color", "surface", "normal"].map(picture));
}

/** What it fires: a short streak of light, its tip toward +z, the way the kit turns a thing to where it is going. */
const TRACER = [{ name: SHOOTS.sends, pivot: [0, 0, 0], shape: turned(MARK, [[-26, 0], [-22, 2], [-4, 3], [14, 2.4], [26, 0]], ALONG(3), { sides: 6 }) }];
export const tracerGlb = () => glb(TRACER, []);

// ---------------------------------------------------------------- what describes it
const mm = (x) => Math.round(x * 1000) / 1000 || 0;
const boxOf = (shapes) => {
  const all = shapes.flatMap((s) => s.flatMap((t) => t.p.map(point)));
  return [0, 1, 2].map((i) => all.reduce(([a, b], p) => [Math.min(a, p[i]), Math.max(b, p[i])], [Infinity, -Infinity]));
};
const box = boxOf(PARTS.filter((p) => !p.hidden).map((p) => p.shape));
/** The box of each, in metres: across, up, and along. */
export const SIZE = box.map(([a, b]) => mm(b - a));
export const TRACER_SIZE = boxOf([TRACER[0].shape]).map(([a, b]) => mm(b - a));
/** A place in the side view as the description says it: in metres, from the middle of its base, as the kit stands it. */
const drawn = (u, v, x = 0) => {
  const p = point([u, v, x]);
  return [p[0] - (box[0][0] + box[0][1]) / 2, p[1] - box[1][0], p[2] - (box[2][0] + box[2][1]) / 2].map(mm);
};
/**
 * Where it is held, aimed and fires from. The palm lies on the right side of the grip, the index along the guard to the
 * trigger; the other hand is under the fore-end. `aim` is a place on the line of sight, the kit's arm's length (0.36 m)
 * ahead of the eye: so the eye comes to where a cheek on the wood puts it, a hand's breadth behind the hood.
 */
export const HELD = {
  aim: { at: drawn(118, SIGHT), zoom: 0.6 },
  grips: [
    { at: drawn(-166, 88, 31), palm: [-1, 0, 0], fingers: [0, -0.3, -1], close: "wrap", trigger: drawn(-104, 118, 0) },
    { at: drawn(130, 156, 0), palm: [0, 1, 0], fingers: [1, 0.15, -0.15], close: "wrap", closed: 0.5 },
  ],
  carry: "aimed",
  muzzle: drawn(498, BORE),
};
/** How it shoots, in the description's own words. */
export const NOTE = {
  flight: { speed: SHOOTS.speed, spread: SHOOTS.spread, lift: SHOOTS.lift, stick: SHOOTS.stick, trail: SHOOTS.trail, bullet: SHOOTS.bullet },
  rounds: [{ of: SHOOTS.sends, count: SHOOTS.count, reload: SHOOTS.reload, every: EVERY, ...SHOOTS.reloaded }],
  effects: [{ of: SHOOTS.sends, state: "health", take: SHOOTS.take }],
};
/** Its own logic, for the locked box. How far a shot flies, how many it holds and how fast it may fire are its note's to say. */
export const RIFLE_SCRIPT = `// Rifle: ${SHOOTS.count} rounds, then a reload. Its note says how a shot flies, how many it holds, how fast it may fire and which
// sound and pose go with each moment, and the kit keeps the count. This says only when a shot is asked for, by its mode.
var modes = {
  // One for each press.
  single: { use: function () { item.send("${SHOOTS.sends}"); } }
};
var mode = modes.${SHOOTS.mode};
item.on("use", function () { mode.use(); });
`;
export const PART_NAMES = PARTS.map((p) => p.name);
export const CLIP_NAMES = CLIPS.map((c) => c.name);
