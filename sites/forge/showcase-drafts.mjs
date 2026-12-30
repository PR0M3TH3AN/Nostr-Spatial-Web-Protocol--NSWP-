// Drafts of two signed levels as they could be signed next. Nothing here is signed, published or in a build.
//   node --import tsx sites/forge/showcase-drafts.mjs <folder>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
globalThis.__questTour = true;
globalThis.document ??= { baseURI: "https://forge.test/" };
const { compile } = await import("./showcase.mjs");
const { checked } = await import("./src/library.js");
const { storageSize } = await import("./src/cloud.js");
const { recipeText, stateRoot } = await import("./src/voxel/recipe.js");

const drafts = {
  // The hill strokes go around three houses instead of through their rooms, and the hearth no longer dyes the inn orange.
  emberwick(r) {
    r.edits[0].pointsMm = [[-28000, 4000, 11000], [-24000, 8000, -11000], [-18000, 7000, -20000]];
    r.edits[1].pointsMm = [[24000, 4000, 11000], [23000, 8000, -11000], [18000, 7000, -20000]];
    r.edits[2].pointsMm[1][2] = -30000;
    Object.assign(r.studio.lights.find((l) => l.power === 48), { power: 16, color: 0xff9f54, range: 5000 });
  },
  // A ceiling light in twelve of the black rooms. Undecided: only the four nearest lamps burn at once, so from the
  // street these put out two of the street's own.
  afterlight(r) {
    for (const side of [-1, 1]) for (let i = 0; i < 6; i++)
      r.studio.lights.push({ x: side * 8100, y: 7300, z: (23 - i * 9) * 1000, color: i % 2 ? 0x57e5ed : 0xff387a, power: 70, range: 7000 });
  },
};

const out = process.argv[2];
if (!out) throw Error("Name a folder for the drafts");
mkdirSync(out, { recursive: true });
const catalog = JSON.parse(readFileSync(new URL("./door/catalog.json", import.meta.url), "utf8"));
for (const { slug, doc } of await compile()) {
  if (!drafts[slug]) continue;
  const signed = catalog.find((row) => row.slug === slug).root;
  if (await stateRoot(doc.recipe) !== signed) throw Error(slug + " is no longer the signed level");
  const draft = structuredClone(doc.recipe);
  drafts[slug](draft);
  const recipe = checked(draft), root = await stateRoot(recipe);
  if (!(await storageSize({ recipe, info: { ...doc.info, root } })).message) throw Error("Too large for a Forge post");
  writeFileSync(join(out, slug + ".json"), recipeText(recipe));
  console.log(slug, "signed", signed.slice(0, 8), "draft", root);
}
