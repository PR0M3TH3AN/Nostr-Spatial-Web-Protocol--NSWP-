import { MeshDesk, crossings, mean } from "../../sites/forge/src/mesh/index.js";
import { recipe } from "../../sites/forge/src/figure-recipe.js";
const m = new MeshDesk().preview(recipe("dog", 0));
const tags = new Map<number, string>();
for (const [k, g] of m.groups) if (/^(trunk|leg|root)/.test(k)) for (const i of g.ids) tags.set(i, k);
const patch = { ...m, faces: m.faces.map((f, i) => (tags.has(i) ? f : null)) };
console.log(
  crossings(patch)
    .faces.slice(0, 8)
    .map((pair) => pair.map((id) => tags.get(id) + " " + mean(m, m.faces[id]!.v).map(Math.round))),
);
