import * as T from "three";
import type { Growth } from "./growth.js";

const V = T.Vector3;
type Point = T.Vector3;
type Limb = { path: Point[]; widths: number[]; depth: number };
import type { Detail } from "./detail.js";
function noise(seed: number) {
  let state = ((seed + 1) * 2654435761) >>> 0;
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
}
const radial = (a: number, r: number, y: number) => new V(Math.cos(a) * r, y, Math.sin(a) * r);

// Growth has its own random stream. Bark, foliage, art direction and LOD
// never change the attachment points, even for a completely bare tree.
export function skeleton(form: Growth) {
  const seed = form.seed ?? 359,
    roll = noise(seed),
    twist = ((form.twist ?? 0) * Math.PI) / 180;
  const limbs: Limb[] = [],
    tips: Point[][] = [];
  const trunk = [new V(0, -0.26, 0), new V(), new V(0.04, 0.32, 0)];
  for (let i = 0; i < 8; i++)
    trunk.push(
      trunk
        .at(-1)!
        .clone()
        .add(radial(roll() * 6.28, 0.06 + roll() * 0.13, 0.46)),
    );
  limbs.push({ path: trunk, widths: [0.41, 0.37, 0.26, 0.226, 0.2, 0.18, 0.15, 0.125, 0.09, 0.057, 0.02], depth: 0 });
  const count = form.forks ?? 7;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = i * 2.4 + roll() * 0.75 + twist * t;
    const start = trunk[4 + Math.floor(t * 5)];
    const length = (1.96 - 0.98 * t) * (0.82 + 0.38 * roll());
    const lift = 0.83 + t * 0.34 + roll() * 0.61,
      sag = (form.droop ?? 100) * 0.003 * (1 - t * 0.6);
    const points = [start];
    for (let j = 1; j <= 4; j++) {
      const u = j / 4;
      points.push(
        start
          .clone()
          .add(
            radial(
              a + (roll() - 0.5) * 0.23,
              u * length,
              lift * u - sag * Math.sin(u * Math.PI) + Math.sin(u * 6.28) * 0.065 + (roll() - 0.5) * 0.13,
            ),
          ),
      );
    }
    const width = 0.126 - 0.065 * t;
    limbs.push({ path: points, widths: [width, width * 0.83, width * 0.58, width * 0.32, 0.012], depth: 1 });
    const cluster = [points[4]];
    for (const side of [-1, 1]) {
      const fork = points[side === 1 ? 2 : 3],
        b = a + side * (0.65 + roll() * 0.6);
      const end = fork.clone().add(radial(b, 0.63 + roll() * 0.56, 0.6 + roll() * 0.68));
      const elbow = fork
        .clone()
        .lerp(end, 0.56)
        .add(radial(b + 1.57, 0.12, -0.14));
      limbs.push({ path: [fork, elbow, end], widths: [width * 0.49, 0.029, 0.009], depth: 2 });
      cluster.push(end);
      for (const sign of [-1, 1]) {
        const bud = elbow.clone().add(radial(b + sign * 1.05, 0.31 + roll() * 0.23, 0.38 + roll() * 0.41));
        limbs.push({ path: [elbow, bud], widths: [0.021, 0.006], depth: 3 });
        cluster.push(bud);
      }
    }
    tips.push(cluster);
  }
  tips.push([trunk.at(-1)!]);
  const rootRoll = noise(seed + 51);
  if (form.roots)
    for (let j = 1; j <= 5; j++) {
      const chosen = j === (form.root ?? 1);
      const a = j * 1.257 + rootRoll() * 0.36,
        b = a + (chosen ? ((form.bend ?? 0) * Math.PI) / 180 : 0);
      const length = (((0.75 + 0.48 * rootRoll()) * form.roots) / 100) * (chosen ? (form.reach ?? 100) / 100 : 1);
      limbs.push({
        path: [
          new V(0, 0.44, 0),
          radial(a, length * 0.36, 0.105),
          radial(b, length * 0.8, 0.015),
          radial(b, length, -0.19),
        ],
        widths: [0.175, 0.116, 0.062, 0.012],
        depth: -1,
      });
    }
  return { limbs, tips };
}

// One small shared atlas. The left half is furrowed bark. The right half
// is a twig with lobed leaves. Opaque alpha testing writes stereo depth.
export function oakAtlas() {
  const size = 256,
    pixels = new Uint8Array(2 * size * size * 4),
    roll = noise(183);
  const dot = (x: number, y: number, n: number) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= size * 2 || y < 0 || y >= size) return;
    const i = (y * size * 2 + x) * 4;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.min(255, Math.round(n));
    pixels[i + 3] = 255;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = (y * Math.PI * 2) / size;
      const u = x + 3 * Math.sin(v * 2 + x * 0.14) + 1.4 * Math.sin(v * 5 - x * 0.17);
      const ridges = Math.abs(Math.sin(0.28 * u + Math.sin(v * 3 + 0.39 * u)));
      dot(x, y, 125 + 76 * ridges + 22 * Math.sin(u * 1.34 + v * 2) + 30 * roll());
    }
  function leaf(x: number, y: number, a: number, length: number) {
    const c = Math.cos(a),
      s = Math.sin(a),
      light = 161 + roll() * 78;
    for (let i = 0; i < length; i += 0.6) {
      const t = i / length,
        w = Math.sqrt(t * (1 - t)) * length * (0.68 + 0.13 * Math.sin(t * 24));
      for (let j = -w; j <= w; j += 0.6)
        dot(x + i * c - j * s, y + i * s + j * c, Math.abs(j) < 0.7 ? 250 : light + (j < 0 ? 12 : -13));
    }
  }
  function spray(x: number, y: number, a: number, length: number, count: number) {
    const c = Math.cos(a),
      s = Math.sin(a);
    for (let i = 0; i < length; i += 0.6) for (let j = -1; j <= 1; j++) dot(x + i * c + j, y + i * s, 95);
    for (let j = 1; j <= count; j++) {
      const b = (length * j) / (count + 1);
      leaf(x + b * c, y + b * s, a + (j % 2 ? 1 : -1) * (0.68 + roll() * 0.61), 30 + roll() * 18);
    }
    leaf(x + c * length, y + s * length, a, 31);
  }
  spray(384, 4, Math.PI / 2, 211, 12);
  for (const sign of [-1, 1])
    for (let j = 0; j < 4; j++) spray(384, 25 + j * 39, Math.PI / 2 + sign * (0.87 + roll() * 0.34), 98 - 9 * j, 7);
  const atlas = new T.DataTexture(pixels, 512, 256);
  atlas.generateMipmaps = true;
  atlas.minFilter = T.LinearMipmapLinearFilter;
  atlas.magFilter = T.LinearFilter;
  atlas.needsUpdate = true;
  return atlas;
}

export function oak(form: Growth, detail: Detail) {
  const { limbs, tips } = skeleton(form),
    style = form.style!;
  const realistic = style === 3,
    painted = style === 2;
  const pos: number[] = [],
    col: number[] = [],
    uv: number[] = [],
    flex: number[] = [],
    idx: number[] = [];
  const height = (form.height ?? 100) * 0.01,
    spread = (form.spread ?? 100) * 0.01,
    lean = (form.lean ?? 0) * 0.01;
  const point = (p: Point, c: T.Color, u = 0.25, v = 0.5, flutter = 0) => {
    const y = p.y * height;
    pos.push(p.x * spread + Math.max(0, y) * lean, y, p.z * spread);
    col.push(c.r, c.g, c.b);
    uv.push(u, v);
    flex.push(Math.max(0, p.y / 5) ** 2 * 0.38, flutter);
    return pos.length / 3 - 1;
  };
  const bark = new T.Color(realistic ? 0x977863 : painted ? 0x784238 : 0x935d42);
  // Orient sections perpendicular to each curve, transporting the previous
  // radial axis around bends to keep the bark seam continuous.
  for (const { path, widths, depth } of limbs) {
    if (depth > (detail === 2 ? 3 : detail === 1 ? 2 : 1)) continue;
    if (detail === 0 && depth < 0) continue;
    const sides = depth === 0 ? [4, 6, style === 1 ? 7 : 12][detail] : detail === 2 && depth <= 1 ? 6 : 3;
    const stride = sides + 1;
    let across = new V(1, 0, 0);
    for (let i = 0; i < path.length; i++) {
      if (!detail && i !== 0 && i !== path.length - 1 && depth !== 0) continue;
      if (detail === 1 && depth === 2 && i === 1) continue;
      const tangent = path[Math.min(path.length - 1, i + 1)]
        .clone()
        .sub(path[Math.max(0, i - 1)])
        .normalize();
      if (Math.abs(across.dot(tangent)) > 0.98) across.set(0, 1, 0);
      const other = new V().crossVectors(tangent, across).normalize();
      across.crossVectors(other, tangent).normalize();

      for (let j = 0; j <= sides; j++) {
        const a = (j / sides) * Math.PI * 2,
          r = widths[i] * (1 + 0.09 * Math.sin(3 * a + i * 0.28));
        const p = path[i]
          .clone()
          .addScaledVector(across, Math.cos(a) * r)
          .addScaledVector(other, Math.sin(a) * r);
        const id = point(
          p,
          bark.clone().multiplyScalar(0.72 + 0.27 * Math.min(1, p.y) + 0.09 * Math.sin(a * 4)),
          0.01 + (0.47 * j) / sides,
          i / (path.length - 1),
        );
        if (i && j) idx.push(id - stride - 1, id - stride, id, id - stride - 1, id, id - 1);
      }
    }
  }
  const green = new T.Color(realistic ? 0x80aa49 : painted ? 0x74bb64 : 0x8bb946).offsetHSL(
    (form.hue ?? 0) / 360,
    0,
    0,
  );
  const crown = (form.crown ?? 100) / 100,
    seed = form.seed ?? 359;
  const density = (form.density ?? 4) / 4;
  // Closed canopy cores cover distant leaves without layering transparent planes.
  function tuft(center: Point, r: number, sides: number, rand: () => number, color: T.Color) {
    // Staggered rings give the foliage volume. Rotate each lobe independently.
    const phase = rand() * Math.PI,
      slope = (rand() - 0.5) * 0.6;
    const top = point(center.clone().add(radial(phase, 0.19 * r, 0.8 * r)), color.clone().multiplyScalar(1.36));
    const bottom = point(center.clone().add(radial(phase, -0.19 * r, -0.74 * r)), color.clone().multiplyScalar(0.41));
    for (let j = 0; j < sides; j++) {
      const a = phase + (j * 2 * Math.PI) / sides,
        side = Math.cos(a) * slope;
      const lower = center
        .clone()
        .add(radial(a, r * (0.72 + 0.31 * rand()), r * (-0.32 + side + 0.24 * (rand() - 0.5))));
      const upper = center
        .clone()
        .add(radial(a + Math.PI / sides, r * (0.7 + 0.26 * rand()), r * (0.36 + side + 0.24 * (rand() - 0.5))));
      const k = point(lower, color.clone().multiplyScalar(0.52 + 0.24 * rand())),
        next = j === sides - 1 ? top + 2 : k + 2;
      point(upper, color.clone().multiplyScalar(0.91 + 0.37 * rand()));
      idx.push(top, next + 1, k + 1, bottom, k, next, k, k + 1, next, next, k + 1, next + 1);
    }
  }
  if (crown > 0)
    for (const [i, cluster] of tips.entries()) {
      const mid = cluster.reduce((p, v) => p.add(v), new V()).multiplyScalar(1 / cluster.length);
      const rand = noise(seed + 953 * i),
        shade = green.clone().offsetHSL((rand() - 0.5) * 0.052, 0, (mid.y - 3) * 0.035);
      const radius = crown * (0.64 + 0.36 * density);
      if (detail === 0) {
        tuft(mid, radius * (cluster.length === 1 ? 0.95 : 1.25), 4, rand, shade);
        continue;
      }
      for (const [j, bud] of cluster.entries()) {
        if (detail === 1 && !realistic && j !== 0 && j !== 1 && j !== 4) continue;
        const rand = noise(seed + 953 * i + 31 * j + 741);
        const r = radius * (cluster.length === 1 ? 1.03 : j === 0 ? 0.91 : 0.72) * (0.88 + rand() * 0.25);
        const color = shade.clone().multiplyScalar(0.76 + rand() * 0.42);
        // In the middle distance one core behind each cluster is enough. The leaves hide the rest.
        if (!(realistic && detail === 1) || j === 0) tuft(
          bud,
          r * (realistic && detail === 1 ? 0.62 : realistic ? 0.48 : detail === 1 ? 1.19 : 1),
          detail === 1 ? 3 : 5,
          rand,
          color,
        );
        if (style === 1 || (detail === 1 && painted)) continue;
        const count = detail === 1 ? (j === 0 ? 6 : 3) : Math.round((painted ? 4 : 23) * density);
        for (let k = 0; k < count; k++) {
          const a = k * 2.4 + i,
            tilt = rand() * 1.9 - 0.74;
          const dir = radial(a, Math.cos(tilt), Math.sin(tilt));
          const tip = bud.clone().addScaledVector(dir, r * (0.76 + rand() * 0.53) * (detail === 1 ? 1.12 : 1));
          const light = color.clone().offsetHSL(-0.027 * dir.y, 0, dir.y * 0.065 + (rand() - 0.48) * 0.06);
          if (painted) {
            // Soft, overlapping elliptical dabs. Each starts inside its parent.
            tip.lerp(bud, 0.28);
            light.offsetHSL(-0.034, 0.05, 0.038);
            tuft(tip, r * 0.47, 4, rand, light);
          } else {
            const base = bud.clone().lerp(tip, 0.23);
            const side = radial(a + 1.57, 1, rand() * 2 - 1)
              .normalize()
              .multiplyScalar((detail === 1 ? 0.8 : 0.46) * r);
            const h = point(base.clone().sub(side), light, 0.505, 0.006);
            point(base.clone().add(side), light, 0.996, 0.006);
            point(tip.clone().add(side), light, 0.996, 0.994, 0.42);
            point(tip.clone().sub(side), light, 0.505, 0.994, 0.42);
            idx.push(h, h + 1, h + 2, h, h + 2, h + 3);
          }
        }
      }
    }
  const g = new T.BufferGeometry();
  for (const [name, values, size] of [
    ["position", pos, 3],
    ["color", col, 3],
    ["forgeFlex", flex, 2],
    ["uv", uv, 2],
  ] as const)
    g.setAttribute(name, new T.Float32BufferAttribute(values, size));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
