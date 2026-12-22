import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canopy } from "../src/canopy.js";
import { template } from "../src/planting.js";
import { isLow, isSpecies, type Species } from "../src/flora.js";
import { prepareRoots } from "../src/prepared-roots.js";
import { original } from "../src/catalog.js";
import type { Growth } from "../src/growth.js";
import type { Plant } from "../src/voxel/studio.js";

// The four plants worlds were saved with before the table of plants. Their shapes, sizes and places must never move.
const kinds = ["oak", "pine", "fern", "grass"] as const;
const round = (list: ArrayLike<number>) => Array.from(list, (n) => Math.round(n * 1e4)).join();
const digest = (parts: string[]) => createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 16);

it("draws the first four plants exactly as before", () => {
  const shapes = Object.fromEntries(kinds.map((kind) => {
    const forms: (Growth | undefined)[] = [undefined, { seed: 41, height: 130, spread: 80, lean: 12, hue: 20, density: 5, twist: 9 }];
    if (kind === "oak" || kind === "pine") forms.push({ roots: 90, root: 2, reach: 120, bend: 15 });
    if (kind === "oak") forms.push({ style: 1 }, { style: 2, crown: 60 }, { style: 3 }, { style: 3, crown: 0 });
    const parts: string[] = [];
    for (const form of forms) for (const detail of [0, 1, 2] as const) {
      // The realistic oak got its own leaves in the middle distance on 22 December 2026. Close by it never changes.
      if (form?.style === 3 && detail === 1) continue;
      const g = template(kind, form, detail);
      for (const name of Object.keys(g.attributes).sort()) parts.push(name + round(g.getAttribute(name).array));
      parts.push(round(g.index!.array));
    }
    if (kind === "oak" || kind === "pine") for (const form of forms) for (const mini of [false, true]) {
      const g = canopy(kind, form, mini);
      parts.push(round(g.getAttribute("position").array), round(g.getAttribute("color").array), round(g.index!.array));
    }
    return [kind, digest(parts)];
  }));
  expect(shapes).toMatchInlineSnapshot(`
    {
      "fern": "6413d11e01dcf042",
      "grass": "f6900b438e5b653e",
      "oak": "aa3bfd795fa97c37",
      "pine": "6debdfcea9aeba81",
    }
  `);
});

it("stands the first four plants exactly where they stood", () => {
  const plants = Array.from({ length: 400 }, (_, i): Plant => ({ kind: kinds[i % 4], x: i * 977 - 190000, z: i * 613 - 120000, ...(i % 3 ? { scale: 60 + (i % 90) } : {}) }));
  const paint = { ...original, garden: { oak: { style: 3 }, fern: { height: 140 } } };
  const roots = prepareRoots(plants, (x, z) => (x + z) / 40, () => true, paint, 24);
  expect([roots.rows.length / 11, roots.designs.map((d) => d.kind + d.count).join(), digest([round(roots.rows)])]).toMatchInlineSnapshot(`
    [
      400,
      "oak28,pine100,fern100,grass100,oak27,oak21,oak24",
      "61927a2f03bf9854",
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
