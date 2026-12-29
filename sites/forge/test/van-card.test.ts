// The van's card in the Library: put down, chosen, moved, turned and deleted like any model, and by two people at once.
import { expect, it, vi } from "vitest";
import * as T from "three";

vi.hoisted(() => { for (const k of ["__forgeLibrary", "__treeGenWrite", "__readSurveyVan", "__surveyVan"]) vi.stubGlobal(k, true); });
const { me, page, together } = await import("./two-forges.js"), { pieces, titleOf } = await import("../src/library-models.js"), { vansFull, withVans } = await import("../src/van-choice.js");
const { selection } = await import("../src/transform-selection.js"), { chosen, deleteRow } = await import("../src/delete-chosen.js"), { VAN, FORMAT_WAITING } = await import("../src/van-placement.js");
const { catalog, search } = await import("../src/library-list.js"), { studio } = await import("../src/voxel/studio.js");
const card = pieces().find((p) => p.id === "van")!;

it("is one card among the models, found by what people call it", () => {
  const all = catalog(studio(), false);
  expect(all.filter((c) => c.piece?.own).map((c) => [c.title, c.section])).toEqual([["Survey van", "Models"]]);
  for (const word of ["van", "car", "truck", "vehicle"]) expect(search(all, "All", word)[0]?.title).toBe("Survey van");
});

it("stands where it was put, is chosen by a press, moves, turns, and goes with Delete, one step each", async () => {
  const { f, said } = await page(me, []), b = f.blockout, line = () => b.state.vans?.map((v) => [v.x, v.z, v.yaw]);
  Object.defineProperty(f.view, "active", { value: false, configurable: true });
  f.localEye.set(0, 5.6, 15);
  await card.own!.put(f, { x: 0, z: 0 }, 90);
  expect(line()).toEqual([[0, 0, 90]]);
  expect(f.recipe().format).toBe(FORMAT_WAITING);
  await expect(card.own!.put(f, { x: 2, z: 0 }, 90)).rejects.toThrow("Leave more space between vans.");
  await card.own!.put(f, { x: 0, z: 8 }, 0);
  const hit = b.models!.pick(new T.Ray(new T.Vector3(0, 5, 20), new T.Vector3(0, 0, -1)))!;
  expect([hit.hash, hit.copy, Math.round(hit.at.z * 100)]).toEqual([VAN, 1, 1039]);
  f.setMode("off", "select");
  b.copy = { hash: hit.hash, copy: hit.copy };
  expect(b.selectedCopy).toBe(b.state.vans![1]);
  const box = b.models!.frame(VAN, 1)!;
  expect(box.size.toArray()).toEqual([2.2, 2.35, 4.78]);
  const grips = selection(f)!;
  expect(grips.axes).toBe("xzr"); // No height and no size.
  grips.commit("x", 3000);
  await vi.waitFor(() => expect(line()).toEqual([[0, 0, 90], [3000, 8000, 0]]));
  expect(b.copy).toEqual({ hash: VAN, copy: 1 });
  selection(f)!.commit("turn", 45);
  await vi.waitFor(() => expect(line()![1]).toEqual([3000, 8000, 45]));
  selection(f)!.commit("z", -6000);
  await vi.waitFor(() => expect(said.at(-1)).toBe("Leave more space between vans."));
  expect(chosen(f)?.name).toBe("van");
  const change = async (edit: (s: typeof b.state) => void) => { const s = structuredClone(b.state); edit(s); await f.change(s); };
  await deleteRow(f, [], change, (w) => said.push(w)).act();
  expect([line(), b.copy, said.at(-1)]).toEqual([[[0, 0, 90]], undefined, "Van deleted · Undo brings it back"]);
});

it("holds three, and says so before one is in hand", () => {
  const v = { x: 0, y: 0, z: 0, yaw: 0 };
  expect([vansFull({ ...studio(), vans: [v, v] }), vansFull({ ...studio(), vans: [v, v, v] })]).toEqual([undefined, "This level holds three vans already. Remove one first."]);
});

it("leaves the models to Select as they were", () => {
  const model = { hash: "m", copy: 0, at: new T.Vector3(0, 1, 2) }, both = withVans({ pick: () => model, frame: () => undefined }, () => [{ x: 0, y: 0, z: 0, yaw: 0 }]);
  expect(both.pick(new T.Ray(new T.Vector3(0, 1, 10), new T.Vector3(0, 0, -1)))!.hash).toBe(VAN);
  model.at.z = 9;
  expect(both.pick(new T.Ray(new T.Vector3(0, 1, 10), new T.Vector3(0, 0, -1)))!.hash).toBe("m");
  expect(titleOf(pieces()[0]!.load() as never)).toBe(pieces()[0]!.title);
});

it("goes to both who build together, and goes away for both", async () => {
  const { a, b, beat } = await together();
  Object.defineProperty(b.f, "workshopPage", { value: () => ({ ...a.f.workshopPage(), standing: undefined }) });
  await card.own!.put(b.f, { x: 4, z: 4 }, 0); await beat(5);
  expect(a.f.blockout.state.vans).toHaveLength(1);
  expect(a.f.root).toBe(b.f.root);
  const s = structuredClone(a.f.blockout.state); delete s.vans;
  await a.f.change(s); await beat(5);
  expect([a.f.blockout.state.vans, b.f.blockout.state.vans]).toEqual([undefined, undefined]);
});

it("waits for a page that doesn't know it yet", async () => {
  const old = await together(() => [35, 47, 48, 49, 50, 1001]);
  await card.own!.put(old.a.f, { x: 4, z: 4 }, 0); await old.beat(3);
  expect(old.a.said.at(-1)).toBe("Ben · bbbbbb needs to reload first. Your change is kept, and goes in after that.");
});
