// The dart blaster's shape (protocol/17-items.md), made in code: a rounded toy of cream plastic with a coloured
// rear, muzzle and magazine, a grip, a flip-up sight, a chamber that glows, and a clear magazine with darts in it.
//
// It is drawn in a side view and given its width: `u` runs forward along the barrel, `v` up, `x` across. A model
// points away from whoever holds it, which is toward -z, so a point (u, v, x) is written out as [x, v, -u].
//
// Two of its materials are for the holder to colour (`tint:accent`, `tint:dart`): the kit recolours any material
// whose name begins "tint:" with what the holder chose, or leaves it as it is here.
//
// Every shape is a list of triangles, each with a material's name, three points, and where it is curved, the way
// each corner faces, so that a round thing is shaded as round.
//
// 2026-12-03, by the 3D artist (bitportal-art assets/items/dart-blaster/, for the builder to take): the grip, the
// trigger and its guard are made again. The grip was a slab whose outline ran clockwise, so its edge walls faced
// inward (drawn from outside it was two flat plates and nothing between) and its rounded foot came out as a spike;
// the trigger was the same; the guard was a half hoop whose front end hung open under the body whenever the
// magazine was away. Now: a rounded handle in level slices (`handle`), a pad let into each side (`pad`), a
// trigger whose outline runs the right way, and a guard that is a strap from the grip's front up into the body
// (`strap`). The size, the sight, the muzzle, both grips' points and the trigger's point are where they were.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** A place in the side view, as the model has it. And a direction. */
const at = (u, v, x = 0) => [x, v, -u];
const way = (du, dv, dx = 0) => unit([dx, dv, -du]);

/** One triangle, turned so that it faces the way its corners say it does. */
function face(material, points, normals) {
  const n = cross(sub(points[1], points[0]), sub(points[2], points[0]));
  if (Math.hypot(...n) < 1e-12) return [];
  const toward = [normals[0][0] + normals[1][0] + normals[2][0], normals[0][1] + normals[1][1] + normals[2][1], normals[0][2] + normals[1][2] + normals[2][2]];
  return dot(n, toward) >= 0 ? [{ material, points, normals }] : [{ material, points: [points[0], points[2], points[1]], normals: [normals[0], normals[2], normals[1]] }];
}
const quad = (material, [a, b, c, d], [na, nb, nc, nd]) => [...face(material, [a, b, c], [na, nb, nc]), ...face(material, [a, c, d], [na, nc, nd])];

/** An outline with its corners rounded: `pts` go round anticlockwise in the side view, and it bulges nowhere inward. */
export function rounded(pts, radius, steps = 4) {
  const out = [];
  pts.forEach((b, i) => {
    const a = pts[(i + pts.length - 1) % pts.length];
    const c = pts[(i + 1) % pts.length];
    const r = Array.isArray(radius) ? radius[i] : radius;
    const d1 = [a[0] - b[0], a[1] - b[1]];
    const d2 = [c[0] - b[0], c[1] - b[1]];
    const l1 = Math.hypot(...d1);
    const l2 = Math.hypot(...d2);
    const e1 = [d1[0] / l1, d1[1] / l1];
    const e2 = [d2[0] / l2, d2[1] / l2];
    const half = Math.acos(Math.max(-1, Math.min(1, e1[0] * e2[0] + e1[1] * e2[1]))) / 2;
    const reach = Math.min(r / Math.tan(half), l1 / 2.05, l2 / 2.05);
    const rr = reach * Math.tan(half);
    if (!(rr > 1e-5)) return void out.push(b);
    const mid = unit([e1[0] + e2[0], e1[1] + e2[1], 0]);
    const o = [b[0] + (mid[0] * rr) / Math.sin(half), b[1] + (mid[1] * rr) / Math.sin(half)];
    const p1 = [b[0] + e1[0] * reach, b[1] + e1[1] * reach];
    const p2 = [b[0] + e2[0] * reach, b[1] + e2[1] * reach];
    let a1 = Math.atan2(p1[1] - o[1], p1[0] - o[0]);
    let a2 = Math.atan2(p2[1] - o[1], p2[0] - o[0]);
    while (a2 - a1 > Math.PI) a2 -= Math.PI * 2;
    while (a2 - a1 < -Math.PI) a2 += Math.PI * 2;
    for (let k = 0; k <= steps; k++) {
      const t = a1 + ((a2 - a1) * k) / steps;
      out.push([o[0] + Math.cos(t) * rr, o[1] + Math.sin(t) * rr]);
    }
  });
  return out;
}

/** A slab: an outline in the side view, given a width, with its edges rounded over. */
export function slab(material, outline, half, bevel = 0.004, steps = 3, x0 = 0) {
  const n = outline.length;
  // Which way each corner of the outline faces, in the side view.
  const facing = outline.map((p, i) => {
    const a = outline[(i + n - 1) % n];
    const c = outline[(i + 1) % n];
    const e1 = unit([p[1] - a[1], -(p[0] - a[0]), 0]);
    const e2 = unit([c[1] - p[1], -(c[0] - p[0]), 0]);
    return unit([e1[0] + e2[0], e1[1] + e2[1], 0]);
  });
  const middle = [outline.reduce((s, p) => s + p[0], 0) / n, outline.reduce((s, p) => s + p[1], 0) / n];
  const tris = [];
  const b = Math.min(bevel, half * 0.9);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    // The wall round the middle.
    tris.push(
      ...quad(
        material,
        [at(outline[i][0], outline[i][1], x0 - (half - b)), at(outline[j][0], outline[j][1], x0 - (half - b)), at(outline[j][0], outline[j][1], x0 + (half - b)), at(outline[i][0], outline[i][1], x0 + (half - b))],
        [way(facing[i][0], facing[i][1]), way(facing[j][0], facing[j][1]), way(facing[j][0], facing[j][1]), way(facing[i][0], facing[i][1])],
      ),
    );
    for (const side of [-1, 1]) {
      // The edge rounded over, in a few steps, to the flat of the side.
      for (let k = 0; k < steps; k++) {
        const ring = (kk, q) => {
          const a = ((kk / steps) * Math.PI) / 2;
          const inset = b * (1 - Math.cos(a));
          return { p: at(outline[q][0] - facing[q][0] * inset, outline[q][1] - facing[q][1] * inset, x0 + side * (half - b + b * Math.sin(a))), n: way(facing[q][0] * Math.cos(a), facing[q][1] * Math.cos(a), side * Math.sin(a)) };
        };
        const [p, q, r, s] = [ring(k, i), ring(k, j), ring(k + 1, j), ring(k + 1, i)];
        tris.push(...quad(material, [p.p, q.p, r.p, s.p], [p.n, q.n, r.n, s.n]));
      }
      // And the flat of the side.
      const flat = (q) => at(outline[q][0] - facing[q][0] * b, outline[q][1] - facing[q][1] * b, x0 + side * half);
      const out = way(0, 0, side);
      tris.push(...face(material, [at(middle[0], middle[1], x0 + side * half), flat(i), flat(j)], [out, out, out]));
    }
  }
  return tris;
}

/** A round thing lying along the barrel: from `u0` to `u1`, of one radius at each end, with its ends closed or not. */
export function tube(material, { u0, u1, r0, r1 = r0, v, x = 0, sides = 20, ends = [true, true], flat = false }) {
  const tris = [];
  const ring = (u, r, i) => {
    const a = (i / sides) * Math.PI * 2;
    return { p: at(u, v + Math.cos(a) * r, x + Math.sin(a) * r), n: way(flat ? 0 : (r0 - r1) / Math.max(1e-6, Math.abs(u1 - u0)) * 0.6, Math.cos(a), Math.sin(a)) };
  };
  for (let i = 0; i < sides; i++) {
    const [a, b, c, d] = [ring(u0, r0, i), ring(u0, r0, i + 1), ring(u1, r1, i + 1), ring(u1, r1, i)];
    tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
    if (ends[0] && r0 > 0) tris.push(...face(material, [at(u0, v, x), a.p, b.p], [way(-1, 0), way(-1, 0), way(-1, 0)]));
    if (ends[1] && r1 > 0) tris.push(...face(material, [at(u1, v, x), d.p, c.p], [way(1, 0), way(1, 0), way(1, 0)]));
  }
  return tris;
}

/** A round thing lying across: a hinge. */
export function axle(material, { u, v, r, half, sides = 14 }) {
  const tris = [];
  const ring = (x, i) => {
    const a = (i / sides) * Math.PI * 2;
    return { p: at(u + Math.cos(a) * r, v + Math.sin(a) * r, x), n: way(Math.cos(a), Math.sin(a)) };
  };
  for (let i = 0; i < sides; i++) {
    const [a, b, c, d] = [ring(-half, i), ring(-half, i + 1), ring(half, i + 1), ring(half, i)];
    tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
    for (const side of [-1, 1]) tris.push(...face(material, [at(u, v, side * half), ring(side * half, i).p, ring(side * half, i + 1).p], [way(0, 0, side), way(0, 0, side), way(0, 0, side)]));
  }
  return tris;
}

/** A rod bent along part of a circle, in the side view: a trigger guard. */
export function hoop(material, { u, v, radius, from, to, r, along = 12, round = 8 }) {
  const tris = [];
  const point = (i, k) => {
    const t = ((from + ((to - from) * i) / along) * Math.PI) / 180;
    const a = (k / round) * Math.PI * 2;
    const out = [Math.cos(t), Math.sin(t)];
    return { p: at(u + out[0] * (radius + Math.cos(a) * r), v + out[1] * (radius + Math.cos(a) * r), Math.sin(a) * r), n: way(out[0] * Math.cos(a), out[1] * Math.cos(a), Math.sin(a)) };
  };
  for (let i = 0; i < along; i++) {
    for (let k = 0; k < round; k++) {
      const [a, b, c, d] = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)];
      tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
    }
  }
  return tris;
}

/** A point of a rounded section: `c` across (1 forward, -1 back), `s` to the side, on a curve between a round and a square. */
const squircle = (a, n) => [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / n), Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / n)];

/**
 * The skin of a handle: level slices from its foot up, each rounded, from its `back` to its `front` in the side view
 * and `half` its width, a little narrower toward the front as a grip is. `stations` rise in `v`.
 * Returns where a point of it is, and which way it faces, for any height and any angle round it.
 */
export function handleSkin(stations, { n = 2.5, taper = 0.12 } = {}) {
  const slice = (v) => {
    const i = Math.max(0, Math.min(stations.length - 2, stations.findIndex((s, k) => k + 1 < stations.length && v <= stations[k + 1].v)));
    const [a, b] = [stations[i], stations[i + 1]];
    const f = Math.max(0, Math.min(1, (v - a.v) / (b.v - a.v)));
    return { back: a.back + (b.back - a.back) * f, front: a.front + (b.front - a.front) * f, half: a.half + (b.half - a.half) * f };
  };
  const where = (v, a) => {
    const s = slice(v);
    const [c, w] = squircle(a, n);
    return [(s.back + s.front) / 2 + ((s.front - s.back) / 2) * c, v, s.half * w * (1 - taper * Math.max(c, 0) ** 2)];
  };
  const [v0, v1] = [stations[0].v, stations[stations.length - 1].v];
  const facing = (v, a) => {
    const e = 1e-4;
    const [p, q] = [where(v, a + 0.02), where(v, a - 0.02)];
    const [r, s] = [where(Math.min(v1, v + e), a), where(Math.max(v0, v - e), a)];
    const round = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const up = [r[0] - s[0], r[1] - s[1], r[2] - s[2]];
    const out = unit([round[1] * up[2] - round[2] * up[1], round[2] * up[0] - round[0] * up[2], round[0] * up[1] - round[1] * up[0]]);
    const sl = slice(v);
    const here = where(v, a);
    const outward = out[0] * (here[0] - (sl.back + sl.front) / 2) + out[2] * here[2];
    return outward >= 0 ? out : [-out[0], -out[1], -out[2]];
  };
  return { where, facing, slice };
}

/** A handle, from its skin: closed at its foot and at its top (which is inside the body). */
export function handle(material, stations, { sides = 20, ...shape } = {}) {
  const skin = handleSkin(stations, shape);
  const tris = [];
  const P = (i, k) => at(...skin.where(stations[i].v, (k / sides) * Math.PI * 2));
  const N = (i, k) => way(...skin.facing(stations[i].v, (k / sides) * Math.PI * 2));
  for (let i = 0; i + 1 < stations.length; i++) {
    for (let k = 0; k < sides; k++) tris.push(...quad(material, [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)], [N(i, k), N(i, k + 1), N(i + 1, k + 1), N(i + 1, k)]));
  }
  for (const [i, dv] of [[0, -1], [stations.length - 1, 1]]) {
    const s = stations[i];
    const out = way(0, dv);
    for (let k = 0; k < sides; k++) tris.push(...face(material, [at((s.back + s.front) / 2, s.v, 0), P(i, k), P(i, k + 1)], [out, out, out]));
  }
  return tris;
}

/**
 * A pad let into each side of a handle, standing a little proud of its skin and following it: from `v0` up to `v1`,
 * `spread` to each side of the middle of the side (an angle round the handle), its ends rounded, its edge going
 * down into the skin so that nothing of it is open.
 */
export function pad(material, skin, { v0, v1, spread, proud = 0.0012, sunk = 0.0005, rows = 10, cols = 6 }) {
  const tris = [];
  for (const side of [1, -1]) {
    const middle = side > 0 ? Math.PI / 2 : (Math.PI * 3) / 2;
    // Its rows lie closer together toward its two ends, where its outline turns fastest, so the ends are round.
    const along = (j) => -Math.cos((j / rows) * Math.PI);
    const reach = (j) => spread * (1 - Math.abs(along(j)) ** 4) ** 0.25;
    const point = (j, i, lift) => {
      const v = (v0 + v1) / 2 + ((v1 - v0) / 2) * along(j);
      const a = middle + reach(j) * ((i / cols) * 2 - 1);
      const [p, f] = [skin.where(v, a), skin.facing(v, a)];
      return { p: at(p[0] + f[0] * lift, p[1] + f[1] * lift, p[2] + f[2] * lift), n: way(...f) };
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [a, b, c, d] = [point(j, i, proud), point(j, i + 1, proud), point(j + 1, i + 1, proud), point(j + 1, i, proud)];
        tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
      }
      // Its edge, down into the skin: at each end of the row, facing away from the pad's middle.
      for (const i of [0, cols]) {
        const [a, b, c, d] = [point(j, i, proud), point(j + 1, i, proud), point(j + 1, i, -sunk), point(j, i, -sunk)];
        const away = way((i ? -1 : 1) * side, 0, 0);  // round the handle the angle grows toward its back on the right side
        tris.push(...quad(material, [a.p, b.p, c.p, d.p], [away, away, away, away]));
      }
    }
  }
  return tris;
}

/**
 * A strap bent along a line in the side view: a flat band `w` to each side and `t` thick each way, its edges
 * rounded, closed at both ends. A trigger guard.
 */
export function strap(material, line, { t, w, n = 3, round = 10 }) {
  const tris = [];
  const ringAt = (i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const along = unit([b[0] - a[0], b[1] - a[1], 0]);
    const across = [-along[1], along[0]];
    return Array.from({ length: round }, (_, k) => {
      const [c, s] = squircle((k / round) * Math.PI * 2, n);
      const tilt = unit([Math.sign(c) * Math.abs(c) ** (n - 1) / t, Math.sign(s) * Math.abs(s) ** (n - 1) / w, 0]);
      return { p: at(line[i][0] + across[0] * t * c, line[i][1] + across[1] * t * c, w * s), n: way(across[0] * tilt[0], across[1] * tilt[0], tilt[1]) };
    });
  };
  const rings = line.map((_, i) => ringAt(i));
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < round; k++) {
      const [a, b, c, d] = [rings[i][k], rings[i][(k + 1) % round], rings[i + 1][(k + 1) % round], rings[i + 1][k]];
      tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
    }
  }
  for (const [i, j] of [[0, 1], [line.length - 1, line.length - 2]]) {
    const out = way(...unit([line[i][0] - line[j][0], line[i][1] - line[j][1], 0]));
    for (let k = 0; k < round; k++) tris.push(...face(material, [at(line[i][0], line[i][1], 0), rings[i][k].p, rings[i][(k + 1) % round].p], [out, out, out]));
  }
  return tris;
}

/** A thin ring round the line of the barrel, as seen from behind: the mark a sight is aimed by. */
export function ring(material, { u, v, radius, r, round = 28, across = 6 }) {
  const tris = [];
  const point = (i, k) => {
    const t = (i / round) * Math.PI * 2;
    const a = (k / across) * Math.PI * 2;
    const out = [Math.cos(t), Math.sin(t)];
    return { p: at(u + Math.sin(a) * r, v + out[0] * (radius + Math.cos(a) * r), out[1] * (radius + Math.cos(a) * r)), n: way(Math.sin(a), out[0] * Math.cos(a), out[1] * Math.cos(a)) };
  };
  for (let i = 0; i < round; i++) {
    for (let k = 0; k < across; k++) {
      const [a, b, c, d] = [point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1)];
      tris.push(...quad(material, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]));
    }
  }
  return tris;
}

/** A flat mark on each side of a slab: an outline in the side view, just proud of the surface at `x`. */
export function mark(material, outline, x) {
  const middle = [outline.reduce((s, p) => s + p[0], 0) / outline.length, outline.reduce((s, p) => s + p[1], 0) / outline.length];
  const tris = [];
  for (const side of [-1, 1]) {
    const out = way(0, 0, side);
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length];
      tris.push(...face(material, [at(middle[0], middle[1], side * x), at(p[0], p[1], side * x), at(q[0], q[1], side * x)], [out, out, out]));
    });
  }
  return tris;
}

/** A stripe that follows a line across the side, wider at one end than the other. */
export function stripe(material, line, widths, x) {
  const tris = [];
  const edge = (i, sign) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const across = unit([-(b[1] - a[1]), b[0] - a[0], 0]);
    const w = widths[0] + ((widths[1] - widths[0]) * i) / (line.length - 1);
    return [line[i][0] + (across[0] * w * sign) / 2, line[i][1] + (across[1] * w * sign) / 2];
  };
  for (let i = 0; i + 1 < line.length; i++) tris.push(...mark(material, [edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1)], x));
  return tris;
}
/** A smooth line through a few points, as many more. */
const curve = (pts, steps = 6) => {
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
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];

// ---------------------------------------------------------------- what it is made of
/** A colour as it is written for a screen, as glTF wants it: in linear light. */
const hex = (h) => [1, 3, 5].map((i) => {
  const c = parseInt(h.slice(i, i + 2), 16) / 255;
  return Math.round((c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 1e4) / 1e4;
});
/** The colours the holder's two choices start from. The kit reads them from here too (`tint` in the description). */
export const TINTS = { accent: "#f2691c", dart: "#35f0e0" };
export const MATERIALS = {
  cream: { color: hex("#f4e7cd"), metal: 0, rough: 0.42 },
  teal: { color: hex("#12898b"), metal: 0, rough: 0.4 },
  // The holder's own colour for the rear, the muzzle and the magazine. Orange, unless they say otherwise.
  "tint:accent": { color: hex(TINTS.accent), metal: 0, rough: 0.4 },
  // The holder's own colour for the darts, and for everything about the blaster that glows.
  "tint:dart": { color: hex(TINTS.dart), metal: 0, rough: 0.5, emit: hex(TINTS.dart) },
  yellow: { color: hex("#f8bb2c"), metal: 0, rough: 0.5 },
  foam: { color: hex("#e8482c"), metal: 0, rough: 0.95 },
  dark: { color: hex("#14161a"), metal: 0, rough: 0.8 },
  glass: { color: hex("#0f5f66"), metal: 0, rough: 0.12, alpha: 0.78 },
  clear: { color: hex("#e8f4ff"), metal: 0, rough: 0.08, alpha: 0.2 },
  // The glass of the sight: almost nothing, so that what is aimed at is seen through it.
  lens: { color: hex("#bfeff2"), metal: 0, rough: 0.05, alpha: 0.1 },
};

const BODY = 0.027; // half its width
// Where the middle of the sight is: how far forward, and how high. The mark to aim by is here.
const SIGHT_U = 0.222;
const SIGHT_V = 0.208;
/** The point of the sight, in the side view: for the description to say where an eye is brought to. */
export const SIGHT = { u: SIGHT_U, v: SIGHT_V };
const AXIS = 0.135; // how high the barrel runs

// The grip in level slices, foot to top: how high, its back and its front in the side view, and half its width.
// Its back and front keep to the lines of the grip it replaces (back -0.002 + 0.2547 v, front 0.05 + 0.2642 v),
// within 3 mm, so a hand closes on it as it did; its top two slices are inside the body.
//
// The old grip's spike was the lowest and the rearmost point of the whole blaster, so it set the box the item's
// note is measured from (its size, and where its sight, muzzle and grips are said to be). The new grip's foot and
// heel are put exactly there, so the box, and with it every number in the note, is what it was. It also makes
// true what the magazine's own comment says: its foot is above the foot of the grip.
const FOOT_V = -0.008969733876761029;
const HEEL_U = -0.006675138809703352;
const GRIP = [
  { v: FOOT_V, back: -0.003, front: 0.0478, half: 0.0185 },
  { v: -0.007, back: -0.0058, front: 0.0503, half: 0.0212 },
  { v: -0.004, back: HEEL_U, front: 0.0513, half: 0.0222 },
  { v: 0.001, back: -0.0058, front: 0.051, half: 0.0222 },
  { v: 0.01, back: 0.0, front: 0.0518, half: 0.0209 },
  { v: 0.018, back: 0.0016, front: 0.0538, half: 0.0208 },
  { v: 0.035, back: 0.0071, front: 0.0574, half: 0.0211 },
  { v: 0.05, back: 0.0119, front: 0.0624, half: 0.0213 },
  { v: 0.065, back: 0.0156, front: 0.0654, half: 0.0211 },
  { v: 0.08, back: 0.018, front: 0.0705, half: 0.0206 },
  { v: 0.092, back: 0.0188, front: 0.0743, half: 0.0205 },
  { v: 0.1, back: 0.015, front: 0.077, half: 0.0205 },
  { v: 0.107, back: 0.0118, front: 0.0785, half: 0.0205 },
  { v: 0.113, back: 0.0125, front: 0.079, half: 0.02 },
  { v: 0.119, back: 0.017, front: 0.078, half: 0.019 },
];

const gun = [
  // The body: one long rounded shape, cut away to a slope at the back.
  ...slab("cream", rounded([[0.03, 0.098], [0.238, 0.098], [0.238, 0.172], [0.06, 0.172], [0.02, 0.152], [0.014, 0.118]], [0.012, 0.01, 0.012, 0.02, 0.014, 0.014]), BODY, 0.012, 5),
  // Its rear, in the holder's colour, a little prouder than the body it wraps.
  ...slab("tint:accent", rounded([[0.004, 0.12], [0.03, 0.097], [0.05, 0.097], [0.076, 0.1765], [0.05, 0.1765], [0.01, 0.156]], [0.012, 0.008, 0.004, 0.006, 0.02, 0.014]), BODY + 0.0016, 0.014, 5),
  // The two stripes that sweep along each side from the rear.
  ...stripe("tint:accent", curve([[0.066, 0.156], [0.1, 0.153], [0.128, 0.138], [0.16, 0.127], [0.212, 0.1215]]), [0.012, 0.0025], BODY + 0.0006),
  ...stripe("yellow", curve([[0.064, 0.144], [0.096, 0.14], [0.122, 0.126], [0.155, 0.117], [0.214, 0.113]]), [0.0055, 0.0018], BODY + 0.0006),
  // The chamber: dark glass on each side, with two rings of light in it and a small light ahead of it.
  ...slab("glass", rounded(rect(0.128, 0.139, 0.196, 0.166), 0.012), BODY + 0.0022, 0.004),
  ...mark("tint:dart", rounded(rect(0.1485, 0.1425, 0.1525, 0.1625), 0.0018, 2), BODY + 0.0028),
  ...mark("tint:dart", rounded(rect(0.1705, 0.1425, 0.1745, 0.1625), 0.0018, 2), BODY + 0.0028),
  ...mark("tint:dart", rounded(rect(0.206, 0.1205, 0.233, 0.1275), 0.0033, 3), BODY + 0.0007),
  // The muzzle: a broad ring in the holder's colour, a ring of light inside it, and the foam end of a dart.
  ...tube("tint:accent", { u0: 0.236, u1: 0.244, r0: 0.032, r1: 0.0375, v: AXIS, ends: [true, false] }),
  ...tube("tint:accent", { u0: 0.244, u1: 0.266, r0: 0.0375, v: AXIS, ends: [false, false] }),
  ...tube("tint:accent", { u0: 0.266, u1: 0.273, r0: 0.0375, r1: 0.032, v: AXIS, ends: [false, true] }),
  ...tube("tint:dart", { u0: 0.273, u1: 0.2745, r0: 0.0285, v: AXIS }),
  ...tube("dark", { u0: 0.2745, u1: 0.2752, r0: 0.0235, v: AXIS }),
  ...tube("foam", { u0: 0.27, u1: 0.299, r0: 0.0155, v: AXIS }),
  ...tube("dark", { u0: 0.299, u1: 0.2996, r0: 0.0085, v: AXIS }),
  // The grip: a rounded handle, raked back, a hand closes round. A flared foot (its heel is the rearmost point
  // of the whole blaster), a swell for the palm, and at its top a hump under the overhang for the web of the hand.
  ...handle("cream", GRIP),
  // A pad let into each side, proud of the skin: the palm lies on the right one (the first grip's point is on it).
  ...pad("teal", handleSkin(GRIP), { v0: 0.016, v1: 0.09, spread: 0.5 }),
  // The guard: a strap from the grip's front, forward under the trigger and up into the body just behind the
  // magazine, so it is whole when the magazine is away. And the trigger inside it, its outline anticlockwise.
  ...strap("cream", curve([[0.064, 0.08], [0.07, 0.0745], [0.08, 0.067], [0.093, 0.064], [0.106, 0.0665], [0.115, 0.076], [0.1165, 0.09], [0.1165, 0.106]], 2), { t: 0.0024, w: 0.0065 }),
  ...slab("tint:accent", curve([[0.0975, 0.071], [0.0962, 0.079], [0.0965, 0.088], [0.0985, 0.096], [0.1, 0.101], [0.086, 0.101], [0.0868, 0.09], [0.088, 0.08], [0.0905, 0.0725], [0.094, 0.0695], [0.0975, 0.071]], 2).slice(0, -1), 0.0055, 0.0022, 2),
  // The sight's hinge.
  ...axle("tint:accent", { u: 0.2, v: 0.179, r: 0.011, half: 0.021 }),
  // The sight: an upright frame with clear glass in it, and a ring and a dot of light to aim by. Looking along the
  // top of the blaster from behind, the dot sits on what the dart is aimed at.
  ...slab("teal", rect(SIGHT_U - 0.004, 0.185, SIGHT_U + 0.004, 0.1895), 0.0215, 0.0015, 2),
  ...slab("teal", rect(SIGHT_U - 0.004, 0.2265, SIGHT_U + 0.004, 0.231), 0.0215, 0.0015, 2),
  ...slab("teal", rect(SIGHT_U - 0.004, 0.185, SIGHT_U + 0.004, 0.231), 0.0018, 0.0008, 1, -0.0198),
  ...slab("teal", rect(SIGHT_U - 0.004, 0.185, SIGHT_U + 0.004, 0.231), 0.0018, 0.0008, 1, 0.0198),
  ...ring("tint:dart", { u: SIGHT_U, v: SIGHT_V, radius: 0.0085, r: 0.0006 }),
  ...tube("tint:dart", { u0: SIGHT_U - 0.0004, u1: SIGHT_U + 0.0004, r0: 0.0013, v: SIGHT_V, sides: 10 }),
  ...[[0, 1], [0, -1], [1, 0], [-1, 0]].flatMap(([dx, dv]) => slab("tint:dart", rect(SIGHT_U - 0.0004, SIGHT_V + dv * 0.0115 - (dv ? 0.002 : 0.0005), SIGHT_U + 0.0004, SIGHT_V + dv * 0.0115 + (dv ? 0.002 : 0.0005)), dx ? 0.002 : 0.0005, 0.0001, 1, dx * 0.0115)),
  ...slab("lens", rect(SIGHT_U - 0.0008, 0.1895, SIGHT_U + 0.0008, 0.2265), 0.018, 0.0003, 1),
];

// The top rail slides back as a dart is fed in.
const slide = slab("teal", rounded([[0.086, 0.1705], [0.168, 0.1705], [0.158, 0.187], [0.098, 0.187]], [0.003, 0.003, 0.008, 0.008]), 0.0145, 0.005);

// The magazine comes away and goes back on a reload: two ends in the holder's colour, a clear middle, darts inside.
// It holds the five darts the blaster fires, one above another, each a part of its own: as one is fired the rest
// are pushed up a place, so what is seen in the magazine is what is left.
const dartIn = (v) => [...tube("tint:dart", { u0: 0.149, u1: 0.186, r0: 0.0082, v, sides: 12 }), ...tube("foam", { u0: 0.186, u1: 0.197, r0: 0.0088, v, sides: 12 })];
/** How far apart the darts lie in the magazine, and where each lies when it is full: the top one is fed in next. */
const PITCH = 0.018;
const DART_SLOTS = [0.0835, 0.0655, 0.0475, 0.0295, 0.0115];
/** The foot of the magazine: two darts lower than the three it used to hold, and still above the foot of the grip. */
const FOOT = 0.03 - 2 * PITCH;
const clip = [
  ...slab("tint:accent", rounded(rect(0.116, FOOT, 0.146, 0.1005), [0.012, 0.004, 0.004, 0.012]), BODY, 0.009),
  ...slab("tint:accent", rounded(rect(0.199, FOOT, 0.229, 0.1005), [0.004, 0.016, 0.014, 0.004]), BODY, 0.009),
  ...slab("tint:accent", rect(0.144, FOOT, 0.201, FOOT + 0.0055), BODY - 0.0008, 0.003, 2),
  ...slab("tint:accent", rect(0.144, 0.095, 0.201, 0.1005), BODY - 0.0008, 0.003, 2),
  ...slab("clear", rect(0.1445, FOOT + 0.005, 0.2005, 0.0955), BODY - 0.0018, 0.002, 1),
];

export const BLASTER_PARTS = [
  { name: "gun", shape: gun },
  { name: "slide", under: "gun", shape: slide },
  { name: "clip", under: "gun", shape: clip },
  ...DART_SLOTS.map((v, i) => ({ name: `dart${i + 1}`, under: "clip", shape: dartIn(v) })),
];

/** A turn about the x axis, as glTF says one: x, y, z, w. */
const tip = (degrees) => [Math.sin((degrees * Math.PI) / 360), 0, 0, Math.cos((degrees * Math.PI) / 360)];
/** A part that is there, and one that has gone: too small to see, since a part can't be nothing at all. */
const THERE = [1, 1, 1];
const GONE = [0.001, 0.001, 0.001];
/** The kick of a shot: the blaster tips up and its rail slides back. */
const kick = [
  { node: "gun", path: "rotation", times: [0, 0.04, 0.16], values: [tip(0), tip(8), tip(0)] },
  { node: "slide", path: "translation", times: [0, 0.04, 0.16], values: [[0, 0, 0], [0, 0, 0.028], [0, 0, 0]] },
];
/**
 * A shot, leaving `left` darts: the kick, the top dart gone, and the rest pushed up a place into the blaster. Its
 * name begins "pose", so the magazine stays as the shot left it (protocol/17-items.md): what is seen is what is left.
 */
const shot = (left) => {
  const fired = DART_SLOTS.length - left;
  return {
    name: `pose${left}`,
    moves: [
      ...kick,
      ...DART_SLOTS.flatMap((_, i) =>
        i < fired
          ? [{ node: `dart${i + 1}`, path: "scale", times: [0, 0.16], values: [GONE, GONE] }]
          : [
              { node: `dart${i + 1}`, path: "scale", times: [0, 0.16], values: [THERE, THERE] },
              { node: `dart${i + 1}`, path: "translation", times: [0, 0.05, 0.16], values: [[0, (fired - 1) * PITCH, 0], [0, (fired - 1) * PITCH, 0], [0, fired * PITCH, 0]] },
            ],
      ),
    ],
  };
};
/** A full magazine: empty as it comes away, and filled while it is out of sight (the reload takes it away for half a second). */
const full = {
  name: `pose${DART_SLOTS.length}`,
  moves: DART_SLOTS.flatMap((_, i) => [
    { node: `dart${i + 1}`, path: "scale", times: [0, 0.5, 0.52, 1.4], values: [GONE, GONE, THERE, THERE] },
    { node: `dart${i + 1}`, path: "translation", times: [0, 1.4], values: [[0, 0, 0], [0, 0, 0]] },
  ]),
};
export const BLASTER_CLIPS = [
  full,
  ...[4, 3, 2, 1, 0].map(shot),
  {
    name: "reload",
    moves: [
      { node: "clip", path: "translation", times: [0, 0.28, 0.75, 1.05, 1.4], values: [[0, 0, 0], [0, -0.11, 0.012], [0, -0.11, 0.012], [0, 0, 0], [0, 0, 0]] },
      { node: "slide", path: "translation", times: [0, 1.05, 1.2, 1.32, 1.4], values: [[0, 0, 0], [0, 0, 0], [0, 0, 0.05], [0, 0, 0], [0, 0, 0]] },
      { node: "gun", path: "rotation", times: [0, 0.25, 0.9, 1.25, 1.4], values: [tip(0), tip(-22), tip(-22), tip(4), tip(0)] },
    ],
  },
  {
    name: "fire",
    moves: [
      { node: "gun", path: "rotation", times: [0, 0.04, 0.16], values: [tip(0), tip(8), tip(0)] },
      { node: "slide", path: "translation", times: [0, 0.04, 0.16], values: [[0, 0, 0], [0, 0, 0.028], [0, 0, 0]] },
    ],
  },
];

// A dart lies along the barrel with its tip forward; it is written out the other way round (tip toward +z), which
// is the way the kit turns a thing to where it is going. Foam in the holder's colour, and it glows.
const flip = (shape) => shape.map((t) => ({ ...t, points: [t.points[0], t.points[2], t.points[1]].map(([x, y, z]) => [x, y, -z]), normals: [t.normals[0], t.normals[2], t.normals[1]].map(([x, y, z]) => [x, y, -z]) }));
export const DART_PARTS = [{ name: "dart", shape: flip([...tube("tint:dart", { u0: -0.036, u1: 0.03, r0: 0.0085, v: 0.0125, sides: 10 }), ...tube("foam", { u0: 0.03, u1: 0.046, r0: 0.0122, r1: 0.0105, v: 0.0125, sides: 10 })]) }];
