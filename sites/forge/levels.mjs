// Every level of ours against what the Forge can do now, so that one left behind is seen at each release (docs/releases, "Our own levels").
//   node --import tsx sites/forge/levels.mjs [dist] [--json]
// The levels are the stops of the tour (src/quest-tour.ts), loaded as a visit loads them, from the build in `dist`. Nothing is drawn or changed.
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2), dist = args.find((a) => !a.startsWith("--")) ?? join(dirname(fileURLToPath(import.meta.url)), "dist");
globalThis.location = new URL("http://levels.localhost/");
globalThis.__questTour = globalThis.__roomFittings = true;
globalThis.document ??= { baseURI: location.href };
const online = globalThis.fetch;
globalThis.fetch = async (to, ...rest) => {
  const url = new URL(to?.url ?? to, location.href);
  if (url.origin !== location.origin) return online(to, ...rest);
  try { return new Response(readFileSync(join(dist, normalize(decodeURIComponent(url.pathname)))), { status: 200, headers: { "content-type": "application/json" } }); } catch { return new Response("", { status: 404 }); }
};
const { tour } = await import("./src/quest-tour.ts");
const { hasLayers } = await import("./src/terrain-rules.ts");
const { isSlot } = await import("./src/tree-slots.ts");
const old = new Set(["oak", "pine", "fern", "swordfern", "grass", "longgrass"]);

/** Each feature by name, and whether a level has it. A new one belongs here with the release that brings it. */
export const features = {
  sky: (s) => !!s.atmosphere,
  haze: (s) => !!s.atmosphere?.haze,
  wind: (s) => !!s.wind,
  "ground layers": (s) => !!s.paint && (hasLayers(s.paint) || !!s.paint.geology),
  finishes: (s) => !!s.paint?.finishes,
  lights: (s) => (s.lights?.length ?? 0) > 0,
  effects: (s) => (s.effects?.length ?? 0) > 0,
  sounds: (s) => !!s.sounds,
  entrance: (s) => (s.entities ?? []).some((e) => e.kind === "spawn"),
};
export function read(recipe) {
  const s = recipe.studio ?? {}, counts = {};
  let chosen = 0;
  for (const p of s.plants ?? []) { if (isSlot(p.kind)) chosen++; else counts[p.kind] = (counts[p.kind] ?? 0) + 1; }
  const forests = (s.marks ?? []).filter((m) => m.kind === "forest");
  const plain = forests.filter((m) => !m.sow || m.sow.plants.some(([k]) => old.has(k))).length;
  return {
    /** Plants of the oldest kinds: drawn from the library, with a species nobody chose. */
    old: Object.fromEntries(Object.entries(counts).filter(([k]) => old.has(k))),
    tropical: Object.entries(counts).filter(([k]) => !old.has(k)).reduce((n, [, v]) => n + v, 0),
    chosen, designs: Object.keys(s.paint?.garden ?? {}).filter(isSlot).length,
    forests: { plain, chosen: forests.length - plain },
    without: Object.entries(features).filter(([, has]) => !has(s)).map(([name]) => name),
  };
}
const rows = [];
for (const stop of tour) {
  try {
    const got = await stop.load();
    rows.push({ id: stop.id, name: stop.name, ...read(got.recipe ?? got) });
  } catch (e) { rows.push({ id: stop.id, name: stop.name, error: String(e.message ?? e).slice(0, 90) }); }
}
if (args.includes("--json")) console.log(JSON.stringify(rows, null, 1));
else {
  console.log("Level".padEnd(24) + "old kinds".padEnd(50) + "chosen  forests old/chosen  without");
  for (const r of rows) console.log(r.name.padEnd(24) + (r.error ? "NOT READ: " + r.error : (Object.entries(r.old).map(([k, n]) => n + " " + k).join(", ") || "none").padEnd(50) + String(r.chosen).padEnd(8) + (r.forests.plain + "/" + r.forests.chosen).padEnd(20) + r.without.join(", ")));
  const behind = rows.filter((r) => r.error || Object.keys(r.old).length || r.forests?.plain);
  console.log(`\n${rows.length} levels. Old kinds or not read: ${behind.length ? behind.map((r) => r.name).join(", ") : "none"}.`);
}
process.exit(0);
