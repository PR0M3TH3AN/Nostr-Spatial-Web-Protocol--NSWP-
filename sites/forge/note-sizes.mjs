// node --import tsx sites/forge/note-sizes.mjs. Local synthetic data and an ephemeral key only.
// Same serialization, tag limits, origin, signature and verification as a public post. Never publishes.
import { woodland } from "./woodland.mjs";
import { chunkField, candidateChunks } from "./src/voxel/field.ts";
import { meshChunk } from "./src/voxel/mc.ts";
import { orchard } from "./orchard.mjs";
import { finalizeEvent, prepareForWorld } from "@nswp/core";
import { publicNote, openPost } from "./src/cloud.ts";
import { checked, fileOf, pack, thumbnail } from "./src/library.ts";
import { newRecipe, stateRoot } from "./src/voxel/recipe.ts";
import { footprint, studio } from "./src/voxel/studio.ts";

const key = crypto.getRandomValues(new Uint8Array(32));
const origin = "https://forge.bitblocks.network";
const now = 1797299717;
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
const rows = [];
async function measure(name, blocks, strokes, samples = 1) {
  const r = newRecipe(7);
  r.terrain.heightMm = 0;
  let seed = 987;
  const rand = n => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) % n);
  if (blocks) {
    const s = r.studio = studio();
    for (let i = 0; i < blocks; i++) {
      const x = -32 + (i % 16) * 4, z = -16 + Math.floor(i / 16) * 4;
      s.blocks.push(footprint("room", [x,4,z], [x+3.5,4,z+3.5], 500,3000,200,i % 3 ? "gray" : "orange"));
    }
  }
  for (let i = 0; i < strokes; i++) {
    let x = rand(46000)-23000, z = rand(46000)-23000;
    const pointsMm = Array.from({length:samples}, () => {
      x += 200+rand(120);
      z += rand(301)-150;
      return [x, 4000+rand(401)-200, z];
    });
    r.edits.push({ id:i+1, op: i%2 ? "add" : "dig", radiusMm:500, pointsMm });
  }
  return measureRecipe(name,r);
}
async function measureRecipe(name,r){
  const recipe = checked(r);
  const points = name === "Woodland"
    ? candidateChunks(recipe).map(c => meshChunk(chunkField(recipe,c),recipe.grid.cellMm).positions) : [];
  const info = { name:points.length ? name : "Workshop", root:await stateRoot(recipe), seed:recipe.seed, date:now*1000, count:recipe.edits.length,
    world:"f19fb91dd2d324917c2bf8b7", parent:null, thumb:thumbnail(points, recipe) };
  const doc = { info, recipe };
  const file = fileOf(doc), data = await pack(file);
  const row = { name, json:file.length, gzip:atob(data).length, base64:data.length, event:null, message:null, tags:null };
  try {
    const template = prepareForWorld(await publicNote(doc), origin, now);
    if (!template) throw Error("Signer refused the fixture");
    const e = finalizeEvent(template, key);
    if ((await openPost(e)).info.root !== info.root) throw Error("Changed after round trip");
    Object.assign(row, {event:bytes(e), message:bytes(["EVENT",e]), tags:e.tags.length});
  } catch (error) {
    if (!error.message.includes("Too large for one public post")) throw error;
  }
  rows.push(row);
}
for (const n of [0,1,32,128]) await measure(n + " rooms", n, 0);
for (const n of [1,100,500,1000,1500]) await measure(n + " dabs", 0, n);
for (const n of [1,25,50,75,100,200]) await measure(n + " strokes x20", 0, n,20);
await measure("128 rooms + 50 x20",128,50,20);
await measureRecipe("Orchard cottage",orchard());
await measureRecipe("Woodland",woodland());
console.table(rows);
