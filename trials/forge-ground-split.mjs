// What a helper's work on the ground is made of, in Node: no browser, one thread, one build.
//
//   node trials/forge-ground-split.mjs [<checkout>]     ROUNDS=5 · CASES=heap,tunnel,room,river,bellwater,palmbay,crowded
//
// Each case has a process of its own, so its first round is also the engine's first look at the code. A place on the crowded
// map gets six lines one after the other: the first touch, then the strokes after it. A map is opened whole, as at arrival.
// The helper's own two figures (`fieldMs`, `meshMs`) can't be used for this: on a hillside piece the heights are found inside
// `hillGrid`, so they are counted as mesh there.
//   water    the beds of rivers and ponds            texts   which older strokes are known already (BrushCache.prepare)
//   heights  the ground of hillside pieces           cubes   the ground of exact pieces
//   seams    heights along borders of other detail   mesh    triangles, corners and slopes
//   paint    which paint lies on a corner            fewer   the coarser versions (meshoptimizer, already WebAssembly)
//   copies   the world to a helper, once, and the pieces back
// "Engine cold" is the first time in a process; for a place, its lines were laid out before, which has run a part of the code.
// Then, from a run of its own that nothing is timed in, the functions the time is spent in.
// Not in it: the page, the plants, the shore, waiting for a helper, the headset.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const me = fileURLToPath(import.meta.url), root = resolve(process.argv[2] ?? join(dirname(me), ".."));
const places = ["heap", "tunnel", "room", "river"], maps = ["bellwater", "palmbay", "crowded"], kinds = ["water", "texts", "heights", "cubes", "seams", "mesh", "paint", "fewer", "copies"];
const ROUNDS = Number(process.env.ROUNDS ?? 5), LINES = 6;

if (!process.env.CASE) {
  const out = mkdtempSync(join(tmpdir(), "forge-split-"));
  try {
    const src = join(root, "sites/forge/src") + "/";
    const made = await build({
      stdin: { resolveDir: root, loader: "ts", contents: ["voxel/field", "voxel/residency", "voxel/basins", "voxel/kept-heights", "voxel/mc", "voxel/surface", "voxel/distant", "voxel/smooth", "crowded", "stress640", "palm-bay"]
        .map((f, i) => `export * as m${i} from ${JSON.stringify(src + f + ".ts")};`).join("\n") },
      bundle: true, platform: "node", format: "esm", write: false, logLevel: "error", loader: { ".json": "json" },
      plugins: [{ name: "heights-apart", setup(b) {
        // The one place where two kinds of work share a function: its first half is timed by itself.
        b.onLoad({ filter: /voxel\/residency\.ts$/ }, ({ path }) => {
          let text = readFileSync(path, "utf8");
          for (const [was, now] of [
            ["const sampleHeight=profileHeight(r,p.x,p.z,p.span,keep);", "const splitFrom=performance.now();const sampleHeight=profileHeight(r,p.x,p.z,p.span,keep);"],
            ["const positions=new Float32Array(n*n*3), normals=new Float32Array(n*n*3);", "globalThis.splitHeights+=performance.now()-splitFrom;const positions=new Float32Array(n*n*3), normals=new Float32Array(n*n*3);"],
          ]) {
            if (text.split(was).length !== 2) throw Error("hillGrid reads differently in this build: the heights can't be told apart");
            text = text.replace(was, now);
          }
          return { contents: text, loader: "ts" };
        });
      } }],
    });
    writeFileSync(join(out, "forge.mjs"), made.outputFiles[0].text);
    for (const CASE of (process.env.CASES ?? [...places, ...maps].join()).split(",")) execFileSync(process.execPath, [me, root], { stdio: "inherit", env: { ...process.env, CASE, FORGE: join(out, "forge.mjs") } });
  } finally { rmSync(out, { recursive: true, force: true }); }
  process.exit();
}

const { m0: f, m1: t, m2: basins, m3: kept, m4: mc, m5: surface, m6: distant, m7: smooth, m8: crowd, m9: stress, m10: bay } = await import(pathToFileURL(process.env.FORGE).href);
const name = process.env.CASE, at = { heap: crowd.heap, tunnel: crowd.overTunnel, room: crowd.besideRoom, river: crowd.riverWood }[name];
const world = name === "bellwater" ? stress.stressWorld640() : name === "palmbay" ? bay.palmBay() : crowd.crowdedCave();
const none = () => ({ ...Object.fromEntries(kinds.map((k) => [k, 0])), pieces: 0, cubes8: 0 });
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
let cost;
const timed = (kind, work) => { const from = performance.now(), got = work(); cost[kind] += performance.now() - from; return got; };

/** One helper's memory, and what it does with pieces of ground, step by step as in voxel/worker.ts. */
function helper(visit) {
  const fields = new f.BrushCache(), surfaces = new kept.KeptHeights(), beds = new basins.BasinCache();
  return async (world, tiles) => {
    const r = timed("copies", () => structuredClone(world)), answers = [];
    timed("water", () => f.sculptedBasin(r, beds));
    let field;
    for (const p of tiles) {
      const c = { cx: p.x / p.span, cy: p.cy, cz: p.z / p.span }, cell = p.span * 1000 / 32;
      let cube, m = null;
      cost.pieces++;
      if (!p.surface && cell === 250) { cost.cubes8++; field ??= timed("texts", () => fields.prepare(r, !visit)); cube = timed("cubes", () => field(c)); }
      else if (!p.surface && p.volume) cube = timed("cubes", () => t.volumeField(r, p, p.cy));
      if (cube) { if (cube.crosses) m = timed("mesh", () => mc.meshChunk(cube, cell, true, p.volume ? r.boundsMm : undefined)); }
      else {
        globalThis.splitHeights = 0;
        const from = performance.now();
        m = t.hillGrid(r, p, visit ? undefined : surfaces);
        cost.heights += splitHeights;
        cost.mesh += performance.now() - from - splitHeights;
      }
      if (!m?.indices.length) continue;
      if (cube && p.edges.some((e) => e > .25)) timed("seams", () => t.border(r, p, m));
      const paint = timed("paint", () => surface.surfaceWeights(r.studio?.marks, c, m.positions, m.normals, p.span, p.surface));
      const from = performance.now(), levels = await distant.terrainLevels(m, paint, p.span, true);
      cost.fewer += performance.now() - from;
      answers.push({ ...m, ...levels, paint });
    }
    timed("copies", () => { for (const a of answers) structuredClone(a, { transfer: [a.positions.buffer, a.normals.buffer, a.indices.buffer, a.paint.buffer] }); });
  };
}

/** The lines at a place, each with the world it is in and the pieces it reaches. Made once: working out where they lie isn't what is timed. */
function strokes([X, , Z]) {
  const { top } = f.fieldReader(world), R = 2500, made = [];
  let edits = world.edits;
  for (let line = 0; line < LINES; line++) {
    const pointsMm = Array.from({ length: 6 }, (_, i) => { const x = X * 1000 + line * 300 + i * 625, z = Z * 1000 + line * 250, y = Math.round(top(x, z)); return [x, smooth.smoothTarget(top, x, y, z, R), z]; });
    edits = [...edits, { id: world.edits.length + 1 + line, op: "smooth", radiusMm: R, pointsMm, strength: 2, profile: { curve: "round", core: 35, height: 500, noise: 0, scale: 4000 } }];
    const r = { ...world, edits }, b = f.liftedBox(r, r.edits.at(-1));
    const reached = (p) => { const w = p.span * 1000, e = w / 16; return b[0] <= p.x * 1000 + w + e && b[3] >= p.x * 1000 - e && b[2] <= p.z * 1000 + w + e && b[5] >= p.z * 1000 - e; };
    made.push({ r, tiles: [...t.tilePlan(r, [t.activeFocus({ x: X, z: Z }, { x: X, z: Z, radius: R / 1000 }, undefined, 1)]).values()].filter(reached) });
  }
  return made;
}
const lines = at && strokes(at);

/** Everything once: a list of what each part of it cost. */
async function round() {
  const costs = [];
  if (!at) {
    // As somebody opens it: the pieces around the entrance, finer near it.
    const e = world.studio?.entities?.find((x) => x.kind === "spawn") ?? { x: 0, z: 4000 };
    const plan = t.streamedPlan(world, t.nextFocus(e.x / 1000, e.z / 1000), undefined, [], true);
    cost = none();
    await helper(name !== "crowded")(world, plan.keys.map((k) => plan.tiles.get(k)));
    return [cost];
  }
  const work = helper(false);
  for (const { r, tiles } of lines) { cost = none(); await work(r, tiles); costs.push(cost); }
  return costs;
}

const rounds = [];
for (let n = 0; n <= ROUNDS; n++) rounds.push(await round());
const sum = (c) => kinds.reduce((n, k) => n + c[k], 0), ms = (v) => v.toFixed(v < 10 ? 1 : 0);
/** The middle round by its whole time, so that the parts add up. */
const tell = (what, list) => {
  const c = [...list].sort((a, b) => sum(a) - sum(b))[list.length >> 1], all = sum(c);
  console.log(`${name}, ${what}: ${ms(all)} ms, ${c.pieces} pieces, ${c.cubes8} of them exact · ` + kinds.map((k) => `${k} ${ms(c[k])} (${(c[k] * 100 / all).toFixed(0)} %)`).join(" · ") + ` · ${ms(Math.min(...list.map(sum)))} to ${ms(Math.max(...list.map(sum)))}`);
};
const warm = rounds.slice(1);
console.log("");
if (at) {
  tell("first touch, engine cold", [rounds[0][0]]);
  tell("first touch", warm.map((r) => r[0]));
  tell("strokes after it", warm.flatMap((r) => r.slice(1)));
} else { tell("opened, engine cold", [rounds[0][0]]); tell("opened again", warm.map((r) => r[0])); }

const session = new Session();
session.connect();
await session.post("Profiler.enable");
await session.post("Profiler.setSamplingInterval", { interval: 200 });
await session.post("Profiler.start");
for (let n = 0; n < 3; n++) await round();
const { profile } = await session.post("Profiler.stop");
const own = new Map(), text = readFileSync(process.env.FORGE, "utf8").split("\n");
// A function without a name is told by how its line begins.
const names = new Map(profile.nodes.map(({ id, callFrame: c }) => [id, c.functionName || (c.url.endsWith("forge.mjs") ? "[" + text[c.lineNumber].trim().slice(0, 40) + "]" : "(other)")]));
profile.samples.forEach((id, i) => own.set(names.get(id), (own.get(names.get(id)) ?? 0) + profile.timeDeltas[i]));
const whole = [...own].filter(([n]) => !n.startsWith("(idle)")).reduce((n, [, v]) => n + v, 0);
console.log("     spent in: " + [...own].filter(([n]) => !n.startsWith("(idle)")).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, v]) => `${n} ${(v * 100 / whole).toFixed(1)} %`).join(", "));
