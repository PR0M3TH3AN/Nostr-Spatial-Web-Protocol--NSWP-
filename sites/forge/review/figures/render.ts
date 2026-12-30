// Offline only. node --import tsx sites/forge/review/figures/render.ts chair 01
import { readFileSync, writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import {
  add,
  check,
  cross,
  dot,
  evaluate,
  MeshDesk,
  sub,
  summary,
  surface,
  triangles,
  unit,
  type Mesh,
  type V,
} from "../../src/mesh/index.js";
import { reduce } from "../../src/mesh/reduce.js";
import { chair, hand } from "../../src/mesh/studies.js";

function uint(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(tag: string, bytes: Buffer) {
  const data = Buffer.concat([Buffer.from(tag), bytes]);
  return Buffer.concat([uint(bytes.length), data, uint(crc32(data))]);
}
function png(name: string, w: number, h: number, data: Buffer) {
  const header = Buffer.concat([uint(w), uint(h), Buffer.from([8, 2, 0, 0, 0])]);
  const rows = Array.from({ length: h }, (_, i) =>
    Buffer.concat([Buffer.from([0]), data.subarray(i * w * 3, (i + 1) * w * 3)]),
  );
  writeFileSync(
    "sites/forge/review/figures/" + name + ".png",
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(Buffer.concat(rows))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
type View = { yaw: number; pitch: number; target: V; size: number; mode?: "wire" | "black" };
function picture(mesh: Mesh, width: number, height: number, { yaw, pitch, target, size, mode }: View) {
  const buffers = mesh === m ? display : surface(mesh);
  const factor = process.argv[4] === "draft" ? 1 : 2,
    w = width * factor,
    h = height * factor,
    scale = h / size;
  const a = (yaw * Math.PI) / 180,
    b = (pitch * Math.PI) / 180;
  const eye: V = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
  const right: V = [Math.cos(a), 0, -Math.sin(a)],
    up = cross(eye, right);
  const cam = (v: V): V => [dot(v, right), dot(v, up), dot(v, eye)];
  const project = (v: V): V => {
    const [x, y, z] = cam(sub(v, target));
    return [w / 2 + x * scale, h / 2 - y * scale, z * scale];
  };
  const p = mesh.points.map((v) => (v ? project(v) : ([0, 0, 0] as V)));
  // Orthographic projection of the chair onto the floor. Two separable
  // filter widths keep contact tight under each foot and soften the cast.
  const floor = new Float32Array(w * h);
  if (which === "chair" && pitch > 0 && !mode) {
    for (const contact of [false, true]) {
      const mask = new Float32Array(w * h),
        work = new Float32Array(w * h);
      const shadow = mesh.points.map((q) =>
        q ? project([q[0] + q[1] * (contact ? 0 : 0.31), 0, q[2] - q[1] * (contact ? 0 : 0.24)]) : [0, 0, 0],
      );
      for (const f of mesh.faces)
        if (f && (!contact || f.v.some((i) => mesh.points[i]![1] < 35))) {
          for (const [i, j, k] of triangles(mesh, f.v)) {
            const [x, y] = shadow[i],
              [u, v] = shadow[j],
              [s, t] = shadow[k];
            const det = (u - x) * (t - y) - (s - x) * (v - y);
            if (!det) continue;
            const x0 = Math.max(0, Math.floor(Math.min(x, u, s))),
              x1 = Math.min(w - 1, Math.ceil(Math.max(x, u, s)));
            const y0 = Math.max(0, Math.floor(Math.min(y, v, t))),
              y1 = Math.min(h - 1, Math.ceil(Math.max(y, v, t)));
            for (let Y = y0; Y <= y1; Y++)
              for (let X = x0; X <= x1; X++) {
                const a = ((X - x) * (t - y) - (Y - y) * (s - x)) / det,
                  b = ((Y - y) * (u - x) - (X - x) * (v - y)) / det;
                if (a >= 0 && b >= 0 && a + b <= 1) mask[Y * w + X] = 1;
              }
          }
        }
      const radius = Math.max(1, Math.round(scale * (contact ? 12 : 42)));
      function blur(
        from: Float32Array,
        to: Float32Array,
        rows: number,
        cols: number,
        step: number,
        stride: number,
      ) {
        for (let i = 0; i < rows; i++) {
          let sum = 0;
          for (let j = -radius; j < cols; j++) {
            const k = i * stride + j * step;
            if (j + radius < cols) sum += from[k + radius * step];
            if (j - radius - 1 >= 0) sum -= from[k - (radius + 1) * step];
            if (j >= 0) to[k] = sum / (2 * radius + 1);
          }
        }
      }
      for (let pass = 0; pass < 2; pass++) {
        blur(mask, work, h, w, 1, w);
        blur(work, mask, w, h, w, 1);
      }
      for (let i = 0; i < floor.length; i++) floor[i] += mask[i] * (contact ? 110 : 47);
    }
  }
  const depth = new Float32Array(w * h).fill(-Infinity),
    pixels = new Uint8ClampedArray(w * h * 3);
  const key = unit([-0.55, 0.76, 0.65]),
    rim = unit([0.7, 0.4, -0.5]),
    half = unit(add(key, [0, 0, 1]));
  let next = 0;
  const readNormal = (): V => {
    const i = buffers.index[next++] * 3;
    return cam([buffers.normal[i], buffers.normal[i + 1], buffers.normal[i + 2]]);
  };
  mesh.faces.forEach((f, id) => {
    if (!f) return;
    const { color, material } = f;
    const r = color >> 16,
      g = (color >> 8) & 255,
      bl = color & 255;
    const metal = material === "Brass" || material === "brass";
    for (const [i, j, k] of triangles(mesh, f.v)) {
      const A = readNormal(),
        B = readNormal(),
        C = readNormal();
      const [x, y, z] = p[i],
        [u, v, d] = p[j],
        [s, t, e] = p[k];
      const det = (u - x) * (t - y) - (s - x) * (v - y);
      if (det >= -1e-8) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(x, u, s))),
        x1 = Math.min(w - 1, Math.floor(Math.max(x, u, s)));
      const y0 = Math.max(0, Math.ceil(Math.min(y, v, t))),
        y1 = Math.min(h - 1, Math.floor(Math.max(y, v, t)));
      const [ta, tb, tc] = [i, j, k].map((l) => mesh.tint.get(l) ?? [1, 1, 1]);

      for (let Y = y0; Y <= y1; Y++)
        for (let X = x0; X <= x1; X++) {
          const J = ((X - x) * (t - y) - (Y - y) * (s - x)) / det,
            K = ((Y - y) * (u - x) - (X - x) * (v - y)) / det,
            I = 1 - J - K;
          if (I < -1e-8 || J < -1e-8 || K < -1e-8) continue;
          const slot = Y * w + X,
            Z = I * z + J * d + K * e;
          if (Z <= depth[slot]) continue;
          depth[slot] = Z;
          if (mode === "black") continue;
          const nx = A[0] * I + B[0] * J + C[0] * K,
            ny = A[1] * I + B[1] * J + C[1] * K,
            nz = A[2] * I + B[2] * J + C[2] * K;
          const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
          const n: V = [nx * inv, ny * inv, nz * inv];
          const keyLight = Math.max(0, dot(n, key)),
            edge = Math.max(0, dot(n, rim));
          const light = (material === "flame" ? 0.29 : 0) + 0.57 + 0.49 * keyLight + 0.1 * n[1] + 0.28 * edge;
          const spec =
            (metal ? 105 : material === "Leather" ? 20 : 12) * Math.max(0, dot(n, half)) ** (metal ? 36 : 18);
          pixels[3 * slot] = r * (I * ta[0] + J * tb[0] + K * tc[0]) * light + spec;
          pixels[3 * slot + 1] = g * (I * ta[1] + J * tb[1] + K * tc[1]) * light + spec * 0.93;
          pixels[3 * slot + 2] =
            bl * (I * ta[2] + J * tb[2] + K * tc[2]) * (light + 0.08 * (1 - keyLight)) + spec * 0.82;
        }
    }
  });
  if (mode === "wire")
    for (const f of mesh.faces)
      f?.v.forEach((id, i) => {
        const [x, y, z] = p[id],
          [u, v, d] = p[f.v[(i + 1) % f.v.length]],
          l = Math.ceil(Math.hypot(u - x, v - y));
        for (let j = 0; j <= l; j++) {
          const t = j / (l || 1),
            X = Math.round(x + t * (u - x)),
            Y = Math.round(y + t * (v - y)),
            slot = Y * w + X;
          if (X >= 0 && X < w && Y >= 0 && Y < h && depth[slot] < z + t * (d - z) + 1.7)
            pixels.set([28, 34, 38], slot * 3);
        }
      });
  // Short depth rays for local contact. No textures or reference pictures.
  const rays = Array.from({ length: 20 }, (_, i) => {
    const d = 2 + (i / 20) ** 2 * h * 0.065;
    return [Math.round(Math.sin(i * 2.4) * d), Math.round(Math.cos(i * 2.4) * d), d];
  });
  const sums = new Float32Array(width * height * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const slot = y * w + x,
        offset = 3 * (Math.floor(y / factor) * width + Math.floor(x / factor)),
        z = depth[slot];
      const bg = mode === "black" ? 255 : 224 + (15 * y) / h - floor[slot];
      let shade = 1;
      if (Number.isFinite(z) && !mode)
        for (const [dx, dy, d] of rays) {
          const gap = depth[slot + dy * w + dx] - z;
          if (gap > d * 0.52 && gap < h * 0.105)
            shade -= 0.036 * Math.min(1, (gap / d - 0.52) * 0.8) * (1 - gap / (h * 0.105));
        }
      for (let j = 0; j < 3; j++) {
        const c = Number.isFinite(z) ? pixels[3 * slot + j] * shade : bg - (mode === "black" ? 0 : [0, 2, 6][j]);
        sums[offset + j] += c / (factor * factor);
      }
    }
  const out = Buffer.alloc(sums.length);
  for (let i = 0; i < sums.length; i++) {
    const dither = (Math.imul(Math.floor(i / 3), 0x9e3779b9) >>> 0) / 4294967296;
    out[i] = Math.min(255, Math.max(0, Math.floor(sums[i] + dither)));
  }
  return out;
}
function sheet(name: string, m: Mesh, views: View[], cols: number, w: number, h: number) {
  const rows = Math.ceil(views.length / cols),
    data = Buffer.alloc(cols * w * rows * h * 3);
  views.forEach((v, i) => {
    const tile = picture(m, w, h, v);
    for (let y = 0; y < h; y++)
      tile.copy(
        data,
        3 * ((Math.floor(i / cols) * h + y) * cols * w + (i % cols) * w),
        y * w * 3,
        (y + 1) * w * 3,
      );
  });
  png(name, w * cols, h * rows, data);
}

const [which = "chair", version = "01", kind = "draft"] = process.argv.slice(2);
const isHand = which === "hand",
  desk = new MeshDesk();
import { poses } from "./flex.js";
import { recipe } from "../../src/figure-recipe.js";
const study = [
  "head",
  "villager",
  "dog",
  "spider",
  "mara",
  "portrait",
  "tobin",
  "wolf",
  "spirit",
  "robot",
  "child",
].includes(which);
const tier = Number(process.argv[5] ?? 0) as 0 | 1 | 2;
const commands = study
  ? recipe(which, tier)
  : isHand
    ? hand()
    : which === "chair"
      ? chair()
      : JSON.parse(readFileSync(which, "utf8"));
const start = performance.now();
let full!: Mesh;
desk.run(commands, (m) => {
  full = evaluate(m);
});
const build = performance.now() - start;
const reduced = !study && Number(process.argv[5]) ? await reduce(full, Number(process.argv[5])) : undefined;
const m = reduced?.mesh ?? full;
const display = reduced?.buffers ?? surface(m);
const name = version + "-" + (study || isHand || which === "chair" ? which : "study");
const source = JSON.stringify(commands),
  result = JSON.stringify([m.points, [...m.tint], m.faces.map((f) => f && [f.v, f.color, f.material])]);
console.log({
  name,
  steps: commands.length,
  bytes: source.length,
  compressed: deflateSync(source).length,
  result: result.length,
  resultCompressed: deflateSync(result).length,
  ms: build,
  cage: summary(desk.state).points,
  ...summary(m),
  groups: m.groups.size,
});
for (const [what, part] of [
  ["cage", desk.state],
  ["result", m],
] as const) {
  const checks = check(part);
  console.log(what, Object.fromEntries(Object.entries(checks).map(([k, a]) => [k, a.length])));
  if (checks.folded.length) console.log("folded", checks.folded.slice(0, 16));
}
const view = (yaw: number, pitch: number, mode?: View["mode"]): View => ({
  yaw,
  pitch,
  mode,
  target: isHand ? [-8, -8, 3] : [0, 490, 0],
  size: isHand ? 282 : 1190,
});
const front = isHand ? view(-24, 60) : view(34, 16),
  back = isHand ? view(-32, -48) : view(-142, 10);
const set = [front, back, isHand ? view(70, 16) : view(90, 8), isHand ? view(-64, 25) : view(0, 1)];
if (study && kind === "walk") {
  const { walk } = await import("./walk.js");
  const dog = ["dog", "spider", "wolf"].includes(which),
    w = 478,
    h = dog ? 434 : 634;
  const data = Buffer.alloc(w * h * 3 * 4);
  const frames = await walk(m, which, process.argv[6]);
  frames.forEach((out, i) => {
    const yaw = [dog ? 55 : 35, 85, -35, -110][i];
    const tile = picture(out, w, h, {
      target:
        which === "child"
          ? [0, 568, 0]
          : which === "robot"
            ? [0, 622, 0]
            : which === "spirit"
              ? [0, 635, 0]
              : which === "spider"
                ? [0, 245, 0]
                : dog
                  ? [0, 432, -39]
                  : [0, 871, 0],
      yaw,
      pitch: 5,
      size:
        which === "child"
          ? 1450
          : which === "robot"
            ? 1660
            : which === "spirit"
              ? 1160
              : which === "spider"
                ? 1830
                : which === "wolf"
                  ? 1780
                  : dog
                    ? 1430
                    : 2050,
    });
    for (let y = 0; y < h; y++)
      tile.copy(data, 3 * ((Math.floor(i / 2) * h + y) * 2 * w + (i % 2) * w), y * w * 3, (y + 1) * w * 3);
  });
  png(name, w * 2, h * 2, data);
} else if (study && kind === "flex") {
  const dog = ["dog", "spider", "wolf"].includes(which),
    w = 351,
    h = 320;
  const data = Buffer.alloc(w * h * 3 * 4 * 6);
  const results = [];
  for (const { out, origin, result, size } of poses(m, dog).tests()) {
    const i = results.length;
    results.push(result);
    const target: V = [...origin];
    if (result.label === "jaw") target[2] += 55;
    if (result.label === "neck") target[1] += dog ? 67 : 92;
    const yaw = result.label === "shoulder" && !dog ? 12 : result.label === "neck" ? 32 : 78;
    const tile = picture(out, w, h, { target, yaw, pitch: 3, size });
    for (let y = 0; y < h; y++)
      tile.copy(data, 3 * ((Math.floor(i / 4) * h + y) * 4 * w + (i % 4) * w), y * w * 3, (y + 1) * w * 3);
  }
  console.table(results);
  writeFileSync("sites/forge/review/figures/" + name + ".json", JSON.stringify(results, null, 2));
  png(name, w * 4, h * 6, data);
} else if (study && kind !== "camera") {
  const head = ["head", "portrait"].includes(which),
    dog = ["dog", "spider", "wolf"].includes(which);
  const target: V =
    which === "child"
      ? [0, 577, 0]
      : which === "robot"
        ? [0, 667, 0]
        : which === "spirit"
          ? [0, 421, 0]
          : which === "portrait"
            ? [0, 1541, 0]
            : head
              ? [0, 1635, 12]
              : which === "spider"
                ? [0, 245, 0]
                : dog
                  ? [0, 403, 12]
                  : [0, 888, 0];
  const size =
    which === "child"
      ? 1370
      : which === "robot"
        ? 1590
        : which === "spirit"
          ? 941
          : which === "portrait"
            ? 399
            : head
              ? 345
              : which === "spider"
                ? 1380
                : which === "wolf"
                  ? 1710
                  : dog
                    ? 1440
                    : 2050;
  const pose = (yaw: number, pitch = which === "spider" ? 22 : 4, mode?: View["mode"]): View => ({
    yaw,
    pitch,
    target,
    size,
    mode,
  });
  if (kind === "turn" || kind === "black")
    sheet(
      name,
      m,
      Array.from({ length: 8 }, (_, i) =>
        pose(i * 45, which === "spider" ? 24 : 5, kind === "black" ? "black" : undefined),
      ),
      4,
      376,
      head ? 390 : dog ? 320 : 516,
    );
  else if (kind === "wire") sheet(name, m, [pose(32, 4, "wire"), pose(215, 9, "wire")], 2, 690, 830);
  else if (kind === "hero")
    sheet(
      name,
      m,
      [
        pose(head ? 18 : which === "spider" ? 20 : dog ? 53 : 25, head ? 0 : which === "spider" ? 15 : 7),
        pose(head ? -46 : which === "spider" ? -139 : dog ? -80 : -26, which === "spider" ? 46 : 3),
      ],
      2,
      740,
      head ? 804 : dog ? 590 : 1060,
    );
  else if (kind === "range") sheet(name, m, [{ ...pose(24), size: tier === 2 ? 10919 : 2184 }], 1, 650, 960);
  else sheet(name, m, [pose(0), pose(36), pose(86), pose(-38, -8)], 2, 420, head ? 420 : dog ? 320 : 540);
} else if (kind === "camera") {
  const [yaw, pitch, x, y, z, size] = process.argv.slice(6).map(Number);
  if (![yaw, pitch, x, y, z, size].every(Number.isFinite) || size <= 0)
    throw Error("Supply yaw pitch targetX targetY targetZ size");
  const mode = process.argv[12];
  sheet(
    name,
    mode === "wire" ? desk.state : m,
    [{ yaw, pitch, target: [x, y, z], size, mode: mode === "black" || mode === "wire" ? mode : undefined }],
    1,
    720,
    720,
  );
} else if (kind === "bend") {
  const w = 415,
    h = 430,
    data = Buffer.alloc(w * h * 3 * 3);
  for (const [i, bend] of [45, 90, 120].entries()) {
    const pose = new MeshDesk();
    pose.run(hand(bend));
    const shape = evaluate(pose.state);
    const issues = check(shape);
    console.log(bend, "folded", issues.folded.length, "thin", issues.thin.length, "border", issues.border.length);
    const tile = picture(shape, w, h, view(71, 19));
    for (let y = 0; y < h; y++) tile.copy(data, (3 * y + i) * w * 3, y * w * 3, (y + 1) * w * 3);
  }
  png(name, w * 3, h, data);
} else if (kind === "draft") sheet(name, m, set, 2, 420, 450);
else if (kind === "hero") sheet(name, m, [front, back], 2, 680, 790);
else if (kind === "wire")
  sheet(
    name,
    desk.state,
    [
      { ...front, mode: "wire" },
      { ...back, mode: "wire" },
    ],
    2,
    640,
    680,
  );
else if (kind === "turn")
  sheet(
    name,
    m,
    Array.from({ length: 8 }, (_, i) => (isHand ? { ...view(90, 45 * i), size: 308 } : view(i * 45, 12))),
    4,
    350,
    400,
  );
else if (kind === "black")
  sheet(
    name,
    m,
    set.map((v) => ({ ...v, mode: "black" })),
    4,
    300,
    340,
  );
else if (kind === "close")
  sheet(
    name,
    m,
    isHand
      ? [
          { yaw: 0, pitch: 72, target: [0, -10, 78], size: 126 },
          { yaw: -68, pitch: 34, target: [-48, -18, 29], size: 154 },
        ]
      : [
          { yaw: 20, pitch: 40, target: [0, 455, 70], size: 550 },
          { yaw: -14, pitch: 8, target: [0, 810, -235], size: 440 },
        ],
    2,
    600,
    560,
  );
