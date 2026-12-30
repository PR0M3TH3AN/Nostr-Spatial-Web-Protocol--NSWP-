// With our furniture on the shelf a level takes as many different models as every Forge with the Library reads, and any one of them can be
// duplicated as it stands.
import { expect, it, vi } from "vitest";
import * as T from "three";
import type { Model } from "../src/studio-model.js";

vi.hoisted(() => {
  for (const k of ["__forgeLibrary", "__treeGenWrite"]) vi.stubGlobal(k, true);
  // Any one piece: what counts is that this build has a shelf.
  vi.stubGlobal("__libraryShelf", [{ id: "chair", hash: "0".repeat(64), title: "Spindle chair", tags: "chair seat" }]);
});
const { me, page } = await import("./two-forges.js"), { noRoom, pieces } = await import("../src/library-models.js"), { assetId, putModel, readAssets } = await import("../src/studio-assets.js");
const { canDuplicate, duplicateRow } = await import("../src/duplicate-chosen.js"), { readRelease } = await import("../src/release-codec.js");
const block = (i: number) => ({ version: 1, next: 2, parts: [{ id: 1, name: "Block " + i, shape: "Box", finish: "Brass", x: 0, y: 50, z: 0, width: 100 + 10 * i, height: 100, depth: 100, yaw: 0 }] }) as unknown as Model;
const level = (n: number) => Array.from({ length: n }, (_, i) => ({ hash: assetId(block(i)), model: block(i), poses: [{ x: 1000 * i, y: 0, z: 0, yaw: 0, scale: 100 }] }));

it("takes 32 different models and says so at the 33rd", () => {
  expect(noRoom(level(31), block(31))).toBeUndefined();
  expect(putModel(level(31), block(31), { x: 0, y: 0, z: 0, yaw: 0, scale: 100 })).toHaveLength(32);
  expect(noRoom(level(32), block(32))).toBe("This world holds 32 different models already. Use one of those again, or remove all copies of one.");
  expect(noRoom(level(32), block(3))).toBeUndefined();
  expect(() => putModel(level(32), block(32), { x: 0, y: 0, z: 0, yaw: 0, scale: 100 })).toThrow("Use up to 32 Studio versions per world.");
  expect(() => readAssets(level(33))).toThrow();
});

it("still reads a public level in as many files as before", () => {
  const why = (n: number) => { try { readRelease({ format: "forge-release/5", info: {}, parts: Array.from({ length: n }, () => ({})) }); } catch (e) { return (e as Error).message; } };
  expect(why(58)).toBe("Unsupported game release.");
  expect(why(57)).not.toBe("Unsupported game release.");
});

it("leaves the plain ones off a shelf that has the real ones", () => {
  expect(pieces().map((p) => p.title)).toEqual(["Spindle chair"]);
});

it("duplicates the chosen one as it stands: size, turn and all, one step each, until it is put away", async () => {
  const { f, said } = await page(me, []), b = f.blockout, model = block(1), poses = () => b.state.models![0]!.poses;
  const row = duplicateRow(f, (w) => said.push(w));
  expect([canDuplicate(f), row.hidden!()]).toEqual([false, true]);
  await f.change({ ...b.state, models: [{ hash: assetId(model), model, poses: [{ x: 0, y: 4000, z: 0, yaw: 0, scale: 100 }, { x: 2000, y: 4000, z: 0, yaw: 45, scale: 180, solid: 1 }] }] });
  f.setMode("off", "select");
  b.copy = { hash: assetId(model), copy: 1 };
  expect([canDuplicate(f), row.hidden!()]).toEqual([true, false]);
  await row.act!();
  expect(f.placing).toMatchObject({ yaw: 45, scale: 180, loose: false });
  expect(said.at(-1)).toBe("Block 1 · Click to put it down. R turns it, Escape puts it away.");
  for (const x of [4, 6]) {
    f.begin(new T.Vector3(x, 4, 0), "mouse");
    await vi.waitFor(() => expect(poses()).toHaveLength(x / 2 + 1));
  }
  expect(poses().slice(2)).toEqual([4000, 6000].map((x) => ({ x, y: 4000, z: 0, yaw: 45, scale: 180, solid: 1 })));
  await f.undo();
  expect(poses()).toHaveLength(3);
});
