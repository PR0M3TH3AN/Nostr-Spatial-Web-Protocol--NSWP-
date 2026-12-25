// What the helpers' ground costs after a stroke, build beside build, in Node: no browser, one thread.
//
//   node trials/forge-ground-cost.mjs before=<checkout> after=<checkout> [again=<the first checkout once more>]
//   TIMES=1,10  how crowded (sites/forge/test/crowded-caves.ts) · PLACES=heap,tunnel,bank · TOOLS=smooth,add,level · LINES=6
//
// Six lines one after the other at one place, every build taking each line in turn, with what a helper keeps between strokes.
// The first line is the first touch of the place; the others are the strokes after it. Give the first build twice (`again`):
// how far it lies from itself is the noise. It ends with 1 where two builds' ground differs by a single byte, or where a
// place didn't ask for the kind of ground it stands for, since then the figure would say nothing about it.
// Not in it: the mesh of exact cubes, the paint, the page, the plants, the headset.
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = join(dirname(fileURLToPath(import.meta.url)), ".."), list = (name, or) => (process.env[name] ?? or).split(",");
const given = process.argv.slice(2).map((a) => a.split(/=(.*)/s).slice(0, 2));
if (!given.length || given.some(([, path]) => !path)) { console.error("Which builds? before=<checkout> after=<checkout>"); process.exit(2); }
const LINES = Number(process.env.LINES ?? 6), out = mkdtempSync(join(tmpdir(), "forge-ground-"));
const kinds = { heap: "surface", tunnel: "exact", bank: "exact" };
const bundle = async (name, contents) => {
  const file = join(out, name + ".mjs");
  const made = await build({ stdin: { resolveDir: here, contents, loader: "ts" }, bundle: true, platform: "node", format: "esm", write: false, logLevel: "error" });
  writeFileSync(file, made.outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ms = (v) => v.toFixed(v < 10 ? 1 : 0);
let failed = false;
try {
  const maps = await bundle("maps", `export { crowdedCaves, places } from "./sites/forge/test/crowded-caves.ts"; export { fieldReader } from "./sites/forge/src/voxel/field.ts"; export { smoothTarget } from "./sites/forge/src/voxel/smooth.ts";`);
  const code = {};
  for (const [name, path] of given) {
    const src = JSON.stringify(join(resolve(path), "sites/forge/src/voxel") + "/").slice(1, -1);
    code[name] = await bundle("build-" + name, `import * as f from "${src}field.ts"; import * as t from "${src}residency.ts"; import * as b from "${src}basins.ts"; import * as k from "${src}kept-heights.ts"; export { f, t, b, k };`);
  }
  const names = Object.keys(code);
  for (const times of list("TIMES", "1,10").map(Number)) {
    const world = maps.crowdedCaves(times), g = maps.fieldReader(world);
    console.log(`\n${world.edits.length} strokes`);
    for (const place of list("PLACES", "heap,tunnel,bank")) for (const tool of list("TOOLS", "smooth,add,level")) {
      const [X, Z] = maps.places[place], R = 2500;
      const kept = Object.fromEntries(names.map((n) => { const { f, b, k } = code[n]; return [n, { fields: new f.BrushCache(), surfaces: new k.KeptHeights(), beds: new b.BasinCache(), took: [], beds1: [], whole: [] }]; }));
      let edits = world.edits, count;
      for (let line = 0; line < LINES; line++) {
        const at = (i) => { const x = X * 1000 + line * 300 + i * 625, z = Z * 1000 + line * 250, y = Math.round(g.top(x, z)); return [x, tool === "smooth" ? maps.smoothTarget(g.top, x, y, z, R) : y, z]; };
        const pointsMm = Array.from({ length: 6 }, (_, i) => at(i));
        if (tool === "level") for (const p of pointsMm) p[1] = pointsMm[0][1];
        const s = { id: world.edits.length + 1 + line, op: tool === "smooth" ? "smooth" : "add", radiusMm: R, pointsMm, profile: { curve: tool === "level" ? "level" : "round", core: 35, height: 500, noise: 0, scale: 4000 }, ...(tool === "smooth" ? { strength: 2 } : {}) };
        edits = [...edits, s];
        const sums = new Set();
        for (let turn = 0; turn < names.length; turn++) {
          const name = names[(turn + line) % names.length], { f, t } = code[name], mine = kept[name];
          // A finished stroke reaches the helpers as a new copy of the world.
          const r = structuredClone({ ...world, edits }), b = f.liftedBox(r, r.edits.at(-1)), reach = (p) => { const w = p.span * 1000, e = w / 16; return b[0] <= p.x * 1000 + w + e && b[3] >= p.x * 1000 - e && b[2] <= p.z * 1000 + w + e && b[5] >= p.z * 1000 - e; };
          const tiles = [...t.tilePlan(r, [t.activeFocus({ x: X, z: Z }, { x: X, z: Z, radius: R / 1000 }, undefined, 1)]).values()].filter(reach);
          const surface = tiles.filter((p) => p.surface || (p.span > 8 && !p.volume)), exact = tiles.filter((p) => p.span === 8 && !p.surface);
          const fresh = structuredClone(r), made = [];
          const wholeBefore = mine.surfaces.misses;
          let from = performance.now();
          f.sculptedBasin(fresh, mine.beds);
          mine.beds1.push(performance.now() - from);
          from = performance.now();
          for (const p of surface) made.push(t.hillGrid(fresh, p, mine.surfaces).positions);
          if (exact.length) { const field = mine.fields.prepare(fresh); for (const p of exact) made.push(field({ cx: p.x / 8, cy: p.cy, cz: p.z / 8 }).values); }
          mine.took.push(performance.now() - from);
          mine.whole.push(mine.surfaces.misses - wholeBefore);
          const sum = createHash("sha256");
          for (const a of made) sum.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
          sums.add(sum.digest("hex"));
          count = { surface: surface.length, exact: exact.length };
        }
        if (sums.size > 1) { failed = true; console.log(`NOT THE SAME GROUND: ${place}, ${tool}, line ${line + 1}`); }
      }
      if (!count[kinds[place]]) { failed = true; console.log(`NO ANSWER: ${place} has no ${kinds[place]} ground`); }
      console.log(`${place}, ${tool} (${count.surface} surface, ${count.exact} exact): ` + names.map((n) => {
        const { took, beds1, fields, surfaces, whole } = kept[n], after = took.slice(1);
        return `${n} first ${ms(took[0])}, then ${ms(mid(after))} (${ms(Math.min(...after))}-${ms(Math.max(...after))}), beds ${ms(mid(beds1.slice(1)))}, kept used ${surfaces.hits} columns ${fields.checkpointHits} cubes, columns worked out whole by line ${whole.join("/")}, ms by line ${took.map(ms).join("/")}`;
      }).join(" | "));
    }
  }
} finally { rmSync(out, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
