// What one building command costs the page's own thread, part by part, without a browser or graphics.
// node --import tsx sites/forge/bench-around.mjs [empty|bellwater|palm] [after]     The workers' own time isn't counted.
// "after": a builder is there, and its changes go up as they do around somebody (landing.ts). Without a screen it has no
// pictures: what a step takes is right, how the steps spread over pictures isn't, nor what the graphics add.
import * as THREE from "three";
const raw = new Map(), store = { getItem: (k) => raw.get(k) ?? null, setItem: (k, v) => void raw.set(k, v), removeItem: (k) => void raw.delete(k), key: (i) => [...raw.keys()][i] ?? null, get length() { return raw.size; } };
const answers = [];
globalThis.self = { postMessage: (m) => answers.push(m) };
globalThis.localStorage = store;
const pen = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : k === "getImageData" || k === "createImageData" ? (_x, _y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h }) : k === "canvas" ? undefined : () => pen), set: () => true });
globalThis.document = { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen, addEventListener() {} }), addEventListener() {} };
await import("./src/voxel/worker.ts");
const work = self.onmessage;
let off = 0, line = Promise.resolve();
const { handed, land, wayAgain } = await import("./src/landing-job.ts");
// What a builder's worker does (release-worker.ts), its answer handed over like there.
const job = async ({ n, land: ask, way }) => { const value = ask ? await land(ask) : wayAgain(way); return structuredClone({ n, value }, { transfer: ask ? handed(value) : [] }); };
// Only the ground's worker and the builder's: pictures of leaves and the like do without.
globalThis.Worker = class { onmessage; constructor(url) { this.builds = String(url).includes("release-worker"); if (!this.builds && !String(url).includes("forge-worker")) throw Error("not here"); } postMessage(data) { const copy = structuredClone(data); line = line.then(async () => { const t = performance.now(); answers.length = 0; if (this.builds) answers.push(await job(copy)); else await work({ data: copy }); const out = answers.splice(0); off += performance.now() - t; for (const m of out) this.onmessage({ data: m }); }); } terminate() {} };
const { Forge } = await import("./src/forge.ts"), { AgentWorkshop } = await import("./src/workshop.ts"), { normalize, newRecipe } = await import("./src/voxel/recipe.ts");
const worlds = {
  empty: async () => [normalize({ seed: 7, terrain: { heightMm: 0 } }), 0, 12],
  bellwater: async () => [normalize((await import("./src/stress640.ts")).stressWorld640()), 0, 150],
  palm: async () => [normalize((await import("./src/palm-bay.ts")).palmBay()), -240, 100],
};
const which = process.argv[2] ?? "empty", [recipe, X, Z] = await worlds[which]();
const parts = new Map(), stack = [];
let on = false;
function wrap(o, name, label = name) {
  const f = o[name];
  if (typeof f !== "function") return console.log("no", label);
  o[name] = function (...a) {
    if (!on) return f.apply(this, a);
    const t = performance.now();
    stack.push(0);
    try { return f.apply(this, a); } finally {
      const all = performance.now() - t, inner = stack.pop(), p = parts.get(label) ?? { n: 0, all: 0, own: 0, most: 0 };
      p.n++; p.all += all; p.own += all - inner; p.most = Math.max(p.most, all); parts.set(label, p);
      if (stack.length) stack[stack.length - 1] += all;
    }
  };
}
const after = process.argv[3] === "after", kit = { scene: new THREE.Scene(), head: new THREE.Vector3(X + 14, 1.6, Z), editView: (c) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} }, f = new Forge(kit, recipe);
if (!await f.build(false)) throw Error("no world");
f.follow(new THREE.Vector3(X + 14, 1.6, Z), 0.01);
const { Builder } = after ? await import("./src/builder.ts") : {};
if (after) f.view.active = false;
const them = after && new Builder(f, kit, "Bench"), b = f.blockout, w = after ? them.workshop : new AgentWorkshop(f.workshopPage()), tag = w.author({ name: "Bench", kind: "agent" });
if (after) setInterval(() => them.update(0.05), 1);
for (const [o, names, pre] of [
  [w, ["carryOut", "build", "problem", "draft", "land", "settle"], "workshop."], [w.names, ["follow", "carry", "start"], "names."],
  [Forge.prototype, ["replace", "draw", "follow", "settleOnto", "liftSigns", "updateSign", "note"], "forge."],
  [b, ["apply", "refreshPlants", "applyLand", "buildStructures", "updateLights", "fixedShapes", "highlight", "indexBlocks"], "blockout."],
  [b.cladding.shade, ["finish", "clear"], "shade."], [b.cladding.shade.contacts, ["bake"], "contacts."],
  [b.atmosphere, ["apply"], "atmosphere."], [b.cladding, ["apply"], "cladding."],
  [b.water, ["rebuild", "configure", "settle"], "water."], [b.water.coast, ["update"], "coast."], [b.water.crags, ["rebuild"], "crags."],
  [b.planting, ["apply"], "planting."], [f.objects, ["apply", "bindBodies"], "objects."], [f.fx, ["apply"], "fx."],
  [f.displays, ["apply", "equipment"], "displays."], [f.volumes, ["apply"], "volumes."], [f.skybox, ["apply"], "skybox."], [f.stickers, ["apply"], "stickers."],
  [f.jobs, ["run", "shore", "dispatch", "answer"], "jobs."],
]) for (const n of names) wrap(o, n, pre + n);
const cm = (v) => Math.round(v * 100) / 100, box = (finish, x, y, z, width, height, depth) => ({ shape: "Box", finish, x, y, z, width, height, depth });
const legs = (x, z, h) => [[-x, -z], [x, -z], [-x, z], [x, z]].map(([u, v]) => box("Iron", u, Math.round(h / 2), v, 30, h, 30));
const house = (x, z, y) => [
  { do: "place", kind: "room", set: { x, z, w: 8, d: 6, h: 3, y, door: "+Z", style: "timber", roof: "gable", pitch: 40, trim: true, base: 0.5, blend: 1.5, openings: [{ wall: "+X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }, { wall: "-X", offset: 0, w: 1.6, h: 1.2, sill: 0.9 }] } },
  { do: "place", kind: "floor", set: { x, z: z + 4.2, w: 4, d: 2, h: 0.2, y: cm(y - 0.25) } },
  { do: "place", kind: "wall", set: { from: [x - 1, z - 2.8], to: [x - 1, z], y, h: 2.6, thickness: 0.1 } },
  { do: "place", kind: "wall", set: { from: [x - 6, z + 6], to: [x - 3, z + 6], y: cm(y - 0.3), h: 1.4 } },
  { do: "place", kind: "wall", set: { from: [x + 3, z + 6], to: [x + 6, z + 6], y: cm(y - 0.3), h: 1.4 } },
  { do: "place", kind: "light", set: { x: x + 1, z, y: cm(y + 2.5), power: 80, range: 7, color: "#ffd9a0" } },
  { do: "place", kind: "thing", set: { x: x + 1.5, z, y, size: 200, parts: [box("Enamel", 0, 370, 0, 600, 30, 400), ...legs(270, 170, 355)] } },
  { do: "place", kind: "thing", set: { x: x + 0.4, z, y, turn: 90, parts: [box("Porcelain", 0, 450, 0, 400, 40, 400), ...legs(170, 170, 430)] } },
  { do: "place", kind: "thing", set: { x: x + 1.5, z, y: cm(y + 0.78), model: "lantern" } },
  { do: "place", kind: "plant", set: { x: x + 7, z: z + 2, species: "oak", size: 60 } },
  { do: "place", kind: "sign", set: { x: x + 1.4, z: z + 3.05, y: cm(y + 1.7), w: 0.8, text: "A house" } },
];
// The main thread's longest unbroken stretches: from one real pause to the next.
let from = 0, offAt = 0; const blocks = [];
const ticks = () => { if (!on) return; const now = performance.now(); if (from) blocks.push(Math.max(0, now - from - (off - offAt))); from = now; offAt = off; setImmediate(ticks); };
async function timed(label, run) {
  parts.clear(); blocks.length = 0; off = offAt = 0; from = 0; on = true; if (after) them.landing.figures.clear(); ticks();
  const t = performance.now(), a = await run(), all = performance.now() - t;
  await new Promise((r) => setImmediate(r));
  on = false;
  console.log(`\n${which} · ${label}: ${a.ok ? "ok" : "refused: " + a.error} · ${all.toFixed(0)} ms, ${off.toFixed(0)} of them the workers' · longest stretches ${blocks.sort((p, q) => q - p).slice(0, 5).map((v) => v.toFixed(1)).join(", ")}`);
  if (after) console.log("steps of the landing:", [...them.landing.figures].sort((p, q) => q[1].most - p[1].most).map(([k, v]) => `${k} ${v.most.toFixed(1)} (${v.n}x, ${v.ms.toFixed(1)} in all)`).join(", "));
  for (const [k, p] of [...parts].sort((p, q) => q[1].own - p[1].own).filter(([, p]) => p.own > 0.15)) console.log(k.padEnd(28), String(p.n).padStart(4), "x  own", p.own.toFixed(1).padStart(7), " with inner", p.all.toFixed(1).padStart(7), " most", p.most.toFixed(1).padStart(6));
  return a;
}
let id = 0;
const free = async () => { for (const slope of [1.5, 5]) for (let ring = 0; ring < 30; ring++) for (const [u, v] of ring ? [[ring, 0], [-ring, 0], [0, ring], [0, -ring], [ring, ring], [-ring, -ring]] : [[0, 0]]) { const x = X + u * 10, z = Z + v * 10, g = await w.run(tag, "ground", { x, z, w: 16, d: 16 }); if (g.free && !g.paintedNear && g.highest - g.lowest < slope && g.highest < 20) return [x, z, cm(g.highest + 0.06)]; } throw Error("no free place"); };
console.log(which, "blocks", b.state.blocks.length, "lights", b.state.lights.length, "marks", b.state.marks?.length, "edits", f.recipe().edits.length, "heap", Math.round(process.memoryUsage().heapUsed / 1e6), "MB");
const [x, z, y] = await free();
console.log("at", x, z, y);
for (let round = 0; round < 3; round++) {
  const steps = house(x, z, y);
  if (round === 2) await timed("try", () => w.run(tag, "build", { job: "h" + round, try: true, steps }));
  const show = round === 2 ? timed : async (_, run) => { const a = await run(); if (!a.ok) console.log(a); return a; };
  const a = await show("build the house in one", () => w.run(tag, "build", { id: "b" + ++id, job: "h" + round, steps }));
  if (round === 2) {
    await timed("change one wall", () => w.run(tag, "build", { id: "b" + ++id, job: "h2", steps: [{ do: "change", piece: a.pieces[3], set: { h: 1.8 } }] }));
    await timed("one lantern more", () => w.run(tag, "build", { id: "b" + ++id, job: "h2", steps: [{ do: "place", kind: "thing", set: { x: x + 3, z: z + 9, model: "lantern" } }] }));
    await timed("refused, the last of 12 at fault", () => w.run(tag, "build", { id: "b" + ++id, job: "h2", steps: [...Array.from({ length: 11 }, (_, i) => ({ do: "place", kind: "wall", set: { from: [x + 12 + i * 0.5, z - 20], to: [x + 12 + i * 0.5, z - 18], y } })), { do: "place", kind: "room", set: { x, z, w: 1, d: 1, y } }] }));
  }
  if (round === 2) await timed("a change by hand, and its names", async () => { await f.change({ ...b.state, sun: b.state.sun - 1, blocks: b.state.blocks.map((o, i, all) => (i < all.length - 1 ? o : { ...o, h: o.h + 100 })) }); return w.run(tag, "world"); });
  await show("take it back", () => w.run(tag, "take_back", { id: "t" + ++id, job: "h" + round }));
}
process.exit(0);
