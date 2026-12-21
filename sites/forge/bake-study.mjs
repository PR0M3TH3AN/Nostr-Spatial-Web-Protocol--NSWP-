// sh scripts/heavy.sh node --import tsx sites/forge/bake-study.mjs
// CPU-side numbers for the paint-and-bake design, on the Bellwater 320 m and 640 m recipes. No browser, GPU or
// network. Per 32 m page: how many ground materials show, how steep the ground is, and how long a simplified CPU
// bake of one page takes at each level. Download sizes are measured only when `sharp` can be imported (it is not a
// dependency of this repository); otherwise that part is skipped. Results are a floor, not a device measurement:
// the CPU bake leaves out paint, roads, water and material stacks, and its images are simpler than real pages.
import { highlands } from "./src/highlands.ts";
import { stressWorld640 } from "./src/stress640.ts";
import { fieldReader, strokeBox } from "./src/voxel/field.ts";
import { groundWeights } from "./src/ground-layers.ts";
import { baseColor } from "./src/appearance-tools.ts";
import { weatherTile } from "./src/weathering.ts";
import { Roads } from "./src/roads.ts";
import { residentPlan, sideOf } from "./src/bake-plan.ts";

const sharp = await import("sharp").then((m) => m.default).catch(() => undefined);
const noise = weatherTile().image.data;
const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const result = {};
for (const [name, recipe, sample] of [
  ["bellwater320", highlands(), [[5, 5], [2, 7], [8, 1]]],
  ["bellwater640", stressWorld640(), [[10, 10], [12, 9], [3, 15]]],
]) {
  const half = recipe.boundsMm[3], s = recipe.studio, paint = s.paint, reader = fieldReader(recipe);
  const pages = (2 * half) / 32000, n = (2 * half) / 1000 + 1;
  // Heights on a 1 m grid for the whole map.
  const h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[i + j * n] = reader.top(-half + i * 1000, -half + j * 1000) / 1000;
  const roads = new Roads(half);
  roads.update(s.marks);
  const counts = [];
  let cells = 0, steep = 0;
  for (let pj = 0; pj < pages; pj++)
    for (let pi = 0; pi < pages; pi++) {
      const mats = new Set();
      for (let j = pj * 32; j < pj * 32 + 32; j++)
        for (let i = pi * 32; i < pi * 32 + 32; i++) {
          const a = h[i + j * n], bx = h[i + 1 + j * n], bz = h[i + (j + 1) * n];
          if (![a, bx, bz].every(Number.isFinite)) continue;
          const angle = (Math.atan(Math.hypot(bx - a, bz - a)) * 180) / Math.PI;
          cells++;
          if (angle > 55) steep++;
          const w = groundWeights(paint, angle, a);
          for (const k of ["cover", "earth", "rock", "snow"]) if (w[k] > 0.1) mats.add(k);
        }
      const x0 = -half + pi * 32000, z0 = -half + pj * 32000;
      for (const m of s.marks ?? []) {
        if (!m.points.some(([x, z]) => x + m.radius > x0 && x - m.radius < x0 + 32000 && z + m.radius > z0 && z - m.radius < z0 + 32000)) continue;
        if (m.kind === "road") mats.add("road:" + m.road.surface);
        else if (m.kind === "pond" || m.kind === "river") mats.add("shore").add("bed");
        else if (["grass", "soil", "rock", "sand", "mineral"].includes(m.kind)) mats.add("paint:" + m.kind);
      }
      counts.push(mats.size);
    }
  // Only 3D sculpt strokes make overhangs and caves; their 8 m columns bound that area from above.
  const columns = new Set();
  for (const e of recipe.edits)
    if (!e.profile && (e.op === "add" || e.op === "dig")) {
      const b = strokeBox(e);
      for (let x = Math.floor(b[0] / 8000); x <= Math.floor(b[3] / 8000); x++)
        for (let z = Math.floor(b[2] / 8000); z <= Math.floor(b[5] / 8000); z++) columns.add(x + "," + z);
    }
  // A simplified CPU bake of sample pages at every level.
  const cols = { cover: rgb(baseColor(paint, "grass")), earth: rgb(baseColor(paint, "soil")), rock: rgb(baseColor(paint, "rock")), snow: [219, 230, 248] };
  const ms = { 1: [], 2: [], 3: [], 4: [] }, bytes = {}, heightMs = [];
  for (const [pi, pj] of sample) {
    const x0 = -half + pi * 32000, z0 = -half + pj * 32000, H = new Float32Array(129 * 129);
    const t0 = performance.now();
    for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) H[i + j * 129] = reader.top(x0 + i * 250, z0 + j * 250) / 1000;
    heightMs.push(performance.now() - t0);
    for (const level of [4, 3, 2, 1]) {
      const side = sideOf(level), px = new Uint8Array(side * side * 3), t1 = performance.now();
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const u = (x / side) * 128, v = (y / side) * 128, i = Math.min(127, Math.floor(u)), j = Math.min(127, Math.floor(v));
          const fu = u - i, fv = v - j, h00 = H[i + j * 129], h10 = H[i + 1 + j * 129], h01 = H[i + (j + 1) * 129], h11 = H[i + 1 + (j + 1) * 129];
          const height = (h00 * (1 - fu) + h10 * fu) * (1 - fv) + (h01 * (1 - fu) + h11 * fu) * fv;
          const w = groundWeights(paint, Math.atan(Math.hypot(h10 - h00, h01 - h00) / 0.25) * 57.2958, height);
          const wx = x0 / 1000 + u / 4, wz = z0 / 1000 + v / 4;
          const tex = (f, c) => noise[4 * ((Math.floor(wx * f * 128) & 127) + 128 * (Math.floor(wz * f * 128) & 127)) + c] / 255;
          const shade = 0.7 + 0.6 * (0.52 * tex(0.217, 0) + 0.3 * tex(0.91, 1) + 0.18 * tex(3.1, 1));
          const k = 3 * (x + y * side);
          for (let c = 0; c < 3; c++) px[k + c] = Math.min(255, (w.cover * cols.cover[c] + w.earth * cols.earth[c] + w.rock * cols.rock[c] + w.snow * cols.snow[c]) * shade);
        }
      ms[level].push(performance.now() - t1);
      if (sharp)
        for (const [fmt, opts] of [["webp", { quality: 80 }], ["avif", { quality: 50 }]])
          (bytes[fmt] ??= {}, bytes[fmt][level] ??= []).push(
            (await sharp(Buffer.from(px), { raw: { width: side, height: side, channels: 3 } })[fmt](opts).toBuffer()).length,
          );
    }
  }
  const shading = Object.fromEntries(Object.entries(ms).map(([k, v]) => [k, +avg(v).toFixed(1)]));
  let cold = 0;
  for (const level of residentPlan(half, 0, 0).values()) for (let l = 4; l >= level; l--) cold += shading[l];
  const hist = {};
  for (const c of counts) hist[c] = (hist[c] ?? 0) + 1;
  result[name] = {
    pages: counts.length,
    materialsPerPage: hist,
    pagesOver4: counts.filter((c) => c > 4).length,
    pagesOver8: counts.filter((c) => c > 8).length,
    steepOver55Percent: +((100 * steep) / cells).toFixed(2),
    overhangColumnsPercentAtMost: +((100 * columns.size * 64) / (2 * half / 1000) ** 2).toFixed(1),
    cpuShadingMsPerPage: shading,
    cpuHeightsMsPerPage: Math.round(avg(heightMs)),
    coldStartShadingSeconds: +(cold / 1000).toFixed(1),
    astc4x4WholeMapMB: +((pages * pages * [1, 2, 3, 4].reduce((s, l) => s + sideOf(l) ** 2, 0)) / 2 ** 20).toFixed(1),
    ...(sharp
      ? Object.fromEntries(Object.entries(bytes).map(([fmt, levels]) => [fmt + "WholeMapMB",
          +((pages * pages * Object.values(levels).reduce((s, v) => s + avg(v), 0)) / 2 ** 20).toFixed(1)]))
      : { downloadSizes: "skipped: sharp is not installed" }),
  };
}
console.log(JSON.stringify(result, null, 1));
