import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { template } from "../src/planting.js";
import { isLow, isSpecies, type Species } from "../src/flora.js";
import { prepareRoots, rootStride } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import type { Growth } from "../src/growth.js";
import type { Plant } from "../src/voxel/studio.js";

// The four plants worlds were saved with before the table of plants. Their sizes and places must never move, nor their shapes unless we mean it.
const kinds = ["oak", "pine", "fern", "grass"] as const;
const round = (list: ArrayLike<number>) => Array.from(list, (n) => Math.round(n * 1e4)).join();
const digest = (parts: string[]) => createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 16);

it("draws the first four plants close by as they are", () => {
  const shapes = Object.fromEntries(kinds.map((kind) => {
    const forms: (Growth | undefined)[] = [undefined, { seed: 41, height: 130, spread: 80, lean: 12, hue: 20, density: 5, twist: 9 }];
    if (kind === "oak" || kind === "pine") forms.push({ roots: 90, root: 2, reach: 120, bend: 15 });
    if (kind === "oak") forms.push({ style: 1 }, { style: 2, crown: 60 }, { style: 3 }, { style: 3, crown: 0 });
    const parts: string[] = [];
    for (const form of forms) {
      const g = template(kind, form, 2);
      for (const name of Object.keys(g.attributes).sort()) parts.push(name + round(g.getAttribute(name).array));
      parts.push(round(g.index!.array));
    }
    return [kind, digest(parts)];
  }));
  expect(shapes).toMatchInlineSnapshot(`
    {
      "fern": "bebdd9f0b7320021",
      "grass": "7e3a1e240c0bad0e",
      "oak": "c930397ccb619870",
      "pine": "cbd42f0baa13d958",
    }
  `);
});

it("stands the first four plants exactly where they stood", () => {
  const plants = Array.from({ length: 400 }, (_, i): Plant => ({ kind: kinds[i % 4], x: i * 977 - 190000, z: i * 613 - 120000, ...(i % 3 ? { scale: 60 + (i % 90) } : {}) }));
  const paint = { ...original, garden: { oak: { style: 3 }, fern: { height: 140 } } };
  const roots = prepareRoots(plants, (x, z) => (x + z) / 40, () => true, paint, 24);
  // The last two of a row are the open sky (wood-shade.ts), which moves nothing.
  expect([roots.rows.length / rootStride, digest([round(roots.rows.filter((_, i) => i % rootStride && i % rootStride < 11))])]).toMatchInlineSnapshot(`
    [
      400,
      "8c4c4777c877b6ae",
    ]
  `);
});

it("refuses a name that is not a plant, also one every object has", () => {
  for (const name of ["cactus", "constructor", "", 4, null]) {
    expect(isSpecies(name)).toBe(false);
    expect(isLow(name as Species)).toBe(false);
  }
  expect(kinds.map(isLow)).toEqual([false, false, true, true]);
});
