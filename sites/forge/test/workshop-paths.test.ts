// A long path is several pieces in the save. For a building agent, too, it is one.
import { expect, it } from "vitest";
import { boxOfPath, likePath, layPath, piecesOf, whole } from "../src/voxel/long-path.js";
import { newRecipe } from "../src/voxel/recipe.js";
import { footprint, studio, type Studio } from "../src/voxel/studio.js";
import type { Point } from "../src/voxel/sketch.js";
import { made } from "./workshop-page.js";

function world() {
  const line = Array.from({ length: 16 }, (_, i): Point => [(i - 7) * 20000, 40000]);
  const { blocks } = layPath(line, { like: likePath(3000, 4000, "orange"), half: 320000, tall: true, room: 256 });
  const t = made(newRecipe(7, 640));
  t.adam((s: Studio) => { Object.assign(s, studio(), { blocks: [...blocks, footprint("wall", [0, 4, 0], [6, 4, 0], 500, 3000, 200, "orange")] }); });
  return { t, n: blocks.length, path: () => piecesOf(t.state().blocks, 0) };
}
const looked = async (t: ReturnType<typeof made>) => (await t.run("look", { x: 0, z: 40, within: 400, kinds: ["floor"] })) as { pieces: { piece: string; path?: string; x: number }[] };

it("shows a long path's pieces as one path, and gives all of them its material, height and place", async () => {
  const { t, n, path } = world(), before = structuredClone(t.state().blocks);
  expect(n).toBeGreaterThan(2);
  const seen = (await looked(t)).pieces;
  expect(new Set(seen.map((p) => p.path)).size).toBe(1);
  expect(seen.map((p) => p.piece)).toContain(seen[0].path);
  const at = seen[1];
  const done = await t.build("stone", [{ do: "change", piece: at.piece, set: { cladding: "stone", x: at.x + 5 } }]);
  expect(done).toMatchObject({ ok: true });
  const now = t.state().blocks;
  expect(path()).toHaveLength(n);
  path().forEach((i) => expect([now[i].cladding, now[i].x - before[i].x]).toEqual(["stone", 5000]));
  // The wall is as orange as it was.
  expect(now.at(-1)).toEqual(before.at(-1));
  const box = boxOfPath(now, path());
  await t.build("turn", [{ do: "change", piece: at.piece, set: { turn: 90 } }]);
  expect(whole(t.state().blocks)).toHaveLength(2);
  expect(path()).toHaveLength(n);
  expect(boxOfPath(t.state().blocks, path()).w).toBe(box.w);
});

it("removes the whole path, and one take-back brings it back", async () => {
  const { t, n } = world(), before = structuredClone(t.state().blocks), at = (await looked(t)).pieces[1].piece;
  expect(await t.build("away", [{ do: "remove", piece: at }])).toMatchObject({ ok: true });
  expect(t.state().blocks).toHaveLength(1);
  expect(await t.back("away")).toMatchObject({ ok: true });
  expect(t.state().blocks).toHaveLength(n + 1);
  expect(new Set(t.state().blocks.map((b) => JSON.stringify(b)))).toEqual(new Set(before.map((b) => JSON.stringify(b))));
});
