// The dev world's page (/dev/), built beside the Forge: its doors read from the tour's own catalogue, its pictures checked
// and copied, and a bundle of its own with none of the Forge in it. A page of ours that nobody announces: `noindex`.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { devDoors } from "./dev-doors.mjs";

/** `world`: the Forge's own door (door/world.json), for its picture. `tour`: whether this build has the joined stops. */
export async function devPage({ dir, root, out, common, sites, world, tour }) {
  const json = (file) => JSON.parse(readFileSync(file, "utf8"));
  // The catalogue is the Forge's own code: run here once, for each stop's name, group and line.
  const file = join(out, "dev-stops.mjs");
  await build({ ...common, minify: false, define: { ...common.define, __questTour: JSON.stringify(tour) }, platform: "node", loader: { ".bin": "binary" }, external: ["@nswp/core"], legalComments: "none", outfile: file,
    stdin: { resolveDir: dir, loader: "ts", contents: 'export { tour } from "./src/quest-tour.ts";' } });
  const { tour: catalogue } = await import(file);
  rmSync(file);
  const stops = catalogue.map(({ id, name, group, detail }) => ({ id, name, group, detail }));
  const of = (type) => world.previews.find((p) => p.type === type);
  const own = json(join(dir, "dev-pictures.json"));
  const pictures = { ...json(join(root, "sites/previews/index.json")), forge: { ...of("pano"), soft: of("pano-soft") }, ...own };
  const list = devDoors({ list: json(join(dir, "dev-doors.json")), sites, stops, pictures });
  mkdirSync(join(out, "previews"), { recursive: true });
  for (const door of list.doors) for (const hash of [door.picture, door.soft].filter(Boolean)) {
    const from = [join(dir, "dev-previews"), join(root, "sites/previews"), join(dir, "door/previews")]
      .map((folder) => { try { return readFileSync(join(folder, hash + ".webp")); } catch { return null; } }).find(Boolean);
    if (!from || createHash("sha256").update(from).digest("hex") !== hash) throw Error("Dev world: no picture for " + door.id);
    writeFileSync(join(out, "previews", hash + ".webp"), from);
  }
  await build({ ...common, define: { ...common.define, __devWorld: JSON.stringify(list) }, entryPoints: { app: join(dir, "src/dev-world.ts") },
    splitting: true, outdir: join(out, "dev"), chunkNames: "chunks/[name]-[hash]" });
  const version = createHash("sha256").update(readFileSync(join(out, "dev/app.js"))).digest("hex").slice(0, 16);
  writeFileSync(join(out, "dev/index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex, nofollow">
<title>Dev world</title>
<link rel="icon" href="/mark.svg" type="image/svg+xml">
<style>
  html, body { margin: 0; height: 100%; background: #03100a; overflow: hidden; }
  #stage canvas { display: block; touch-action: none; }
</style>
</head>
<body>
<div id="stage"></div>
<script type="module" src="./app.js?v=${version}"></script>
</body>
</html>
`);
  console.log("The dev world: " + list.doors.length + " doors in " + list.halls.length + " halls, " + list.doors.filter((d) => d.picture).length + " with a picture");
  return list;
}
/** After the rule for everything: said again whole, with one line more for search engines. */
export const devHeaders = (rule) => ({ source: "/dev/(.*)", headers: [...rule.headers, { key: "X-Robots-Tag", value: "noindex, nofollow" }] });
