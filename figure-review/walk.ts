// Optional integration proof. Pass the path to the matching characters
// worktree on the command line. No imports into the site from that tree.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { figure, weightsFor } from "../sites/forge/src/figure-index.js";

import { copy, type Mesh, type V } from "../sites/forge/src/mesh/index.js";
export async function walk(m: Mesh, id: string, path: string) {
  const module = (name: string) =>
    import(pathToFileURL(resolve(path, "sites/forge/src/character-" + name + ".ts")).href);
  const { chrExample } = await module("examples"),
    { ChrActor } = await module("course"),
    { ChrBatch } = await module("draw");
  const f = figure(id)!;
  const actor = new ChrActor(
      chrExample(id === "mara" || id === "tobin" ? "villager" : id === "wolf" ? "dog" : id),
      0,
      f,
    ),
    batch = new ChrBatch([actor]);
  const field = weightsFor(id, m, f.joints),
    result: Mesh[] = [];
  for (let step = 0; step <= 130; step++) {
    actor.root.z = step * 0.011;
    actor.pose.step(actor.root, 1 / 72);
    if (![72, 89, 106, 123].includes(step)) continue;
    const binding = batch.bindings[0],
      skin = binding.skin;
    skin.begin();
    binding.solve();
    binding.draw(0);
    skin.finish();
    const t = skin.data;
    if (t.some((x: number) => !Number.isFinite(x))) throw Error("Nonfinite palette");
    const out = copy(m);
    m.points.forEach((v, i) => {
      if (!v) return;
      const q: V = [0, 0, 0];
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const a = field.joint[k] * 16;
        for (let j = 0; j < 3; j++)
          q[j] +=
            ((t[a + j] * v[0] + t[a + j + 4] * v[1] + t[a + j + 8] * v[2] + 1000 * t[a + j + 12]) *
              field.weight[k]) /
            255;
      }
      q[2] -= actor.root.z * 1000;
      out.points[i] = q;
    });
    result.push(out);
  }
  batch.dispose();
  return result;
}
