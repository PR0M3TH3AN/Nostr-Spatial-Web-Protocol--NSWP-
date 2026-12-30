// Our furniture while two people build together. Most pieces are far too large for one change, so a page that has them on its own shelf
// is only told which one it is.
import { beforeEach, expect, it, vi } from "vitest";
import type { Model } from "../src/studio-model.js";

const shelf = vi.hoisted(() => {
  vi.stubGlobal("__forgeLibrary", true);
  vi.stubGlobal("__treeGenWrite", true);
  const list: { id: string; hash: string; title: string; tags: string }[] = [];
  vi.stubGlobal("__libraryShelf", list);
  return list;
});
const { furnitureModels } = await import("../src/furniture-models.js"), { assetId } = await import("../src/studio-assets.js");
const models = Object.fromEntries(Object.entries(furnitureModels).map(([id, make]) => [id, make()])) as Record<string, Model>;
for (const [id, model] of Object.entries(models)) shelf.push({ id, hash: assetId(model), title: id, tags: id });
// Both Forges are one page here, so what one has read the other has too. trials/forge-coop-reload.mjs has two pages ("furniture-both").
const { page, me, together } = await import("./two-forges.js"), { SAYS } = await import("../src/coop.js"), shelved = await import("../src/shelf-models.js");
const { difference, applyEdit, readShelved, editBytes } = await import("../src/collaboration.js"), { studio } = await import("../src/voxel/studio.js"), { normalize } = await import("../src/voxel/recipe.js");

beforeEach(() => {
  vi.stubGlobal("fetch", async (at: URL) => new Response(JSON.stringify(models[at.pathname.match(/\/shelf\/([a-z]+)\.json$/)![1]!])));
});
const before = () => SAYS.filter((n) => n !== shelved.SHELVED);
const placed = (model: Model) => ({ ...studio(), models: [{ hash: assetId(model), model, poses: [{ x: -31000, y: 4000, z: -20111, yaw: 100, scale: 100 }] }] });

// First of all, while this page hasn't read either piece yet.
it("reads a piece that waited when the page was closed, and what was built after it goes in too", async () => {
  const e = await page(me, []), at = (id: string, x: number) => ({ patch: [["models", 0, 0, [{ hash: assetId(models[id]!), shelf: true, poses: [{ x, y: 4000, z: -20000, yaw: 0, scale: 100 }] }]]] });
  localStorage.setItem("forge-coop-waits", JSON.stringify({ inTurn: true, root: e.f.root, edits: [at("stall", -20000), { patch: [["models", 1, 0, at("well", -10000).patch[0]![3]]] }] }));
  for (let i = 0; i < 12; i++) { vi.advanceTimersByTime(1500); for (let k = 0; k < 15; k++) await new Promise((r) => setTimeout(r, 1)); }
  expect([e.kinds(), e.said, e.f.team!.waits]).toEqual([[assetId(models.stall!), assetId(models.well!)], [], false]);
});

it.each(Object.keys(models))("sends %s in one change, and the other page reads the same piece from its own shelf", async (id) => {
  const base = normalize({ seed: 7, terrain: { heightMm: 0 } } as never), edit = difference(studio(), placed(models[id]!)), text = JSON.stringify(edit);
  expect(text.length).toBeLessThan(Math.min(400, editBytes));
  const got = JSON.parse(text);
  await readShelved(got);
  expect(applyEdit(base, got).studio!.models![0]!.model).toEqual(models[id]);
});

it("doesn't take a piece from anybody's word that isn't on this shelf", async () => {
  const edit = difference(studio(), placed(models.well!));
  (edit as unknown as { patch: [string, number, number, { hash: string }[]][] }).patch[0]![3][0]!.hash = "f".repeat(64);
  await expect(readShelved(edit)).rejects.toThrow("isn't in this Forge's Library");
});

it("puts the largest pieces down for both, deletes one and brings it back", async () => {
  const { a, b, beat } = await together(), hashes: string[] = [];
  for (const [i, id] of ["bunk", "well", "stall", "chair"].entries()) {
    (i % 2 ? b : a).put(models[id]!, 100, i * 5);
    hashes.push(assetId(models[id]!));
    await beat(5);
    expect([id, a.kinds(), b.kinds()]).toEqual([id, hashes, hashes]);
  }
  const s = structuredClone(b.f.blockout.state), well = s.models!.splice(1, 1)[0]!;
  await b.f.change(s); await beat(5);
  expect(a.kinds()).toEqual(hashes.filter((h) => h !== well.hash));
  s.models!.splice(1, 0, well);
  await b.f.change(structuredClone(s)); await beat(5);
  expect([a.kinds(), b.kinds()]).toEqual([hashes, hashes]);
  expect(a.f.root).toBe(b.f.root);
});

it.each([false, true])("beside a page of the release before, a small piece goes in at once and a large one waits for its reload (host is the older one: %s)", async (hostIsOld) => {
  let reads = before();
  const two = await together(() => reads, hostIsOld), [mine, theirs] = hostIsOld ? [two.b, two.a] : [two.a, two.b];
  mine.put(models.chair!); await two.beat(5);
  expect([mine.kinds(), theirs.kinds()]).toEqual([[assetId(models.chair!)], [assetId(models.chair!)]]);
  mine.put(models.well!, 100, 5); await two.beat(3);
  expect(mine.said.at(-1)).toBe((hostIsOld ? "Ada · aaaaaa" : "Ben · bbbbbb") + " needs to reload first. Your change is kept, and goes in after that.");
  expect([mine.kinds().length, theirs.kinds().length]).toEqual([1, 1]);
  if (hostIsOld) return;
  reads = SAYS; await two.beat(6);
  expect(mine.kinds()).toEqual([assetId(models.chair!), assetId(models.well!)]);
  expect(theirs.f.root).toBe(mine.f.root);
});
