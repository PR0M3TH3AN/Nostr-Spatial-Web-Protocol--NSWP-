// What B or Y takes back is named from the change itself: afterwards every piece of the level is a copy, and thousands would have to be
// compared in the middle of a headset's picture.
import { expect, it, vi } from "vitest";
vi.hoisted(() => { vi.stubGlobal("__forgeLibrary", true); });
const { page, me } = await import("./two-forges.js"), { lantern } = await import("../src/studio-model.js");

it("names a thing, a change of it and a sky, each without looking through the level again", async () => {
  const { f, put, said } = await page(me, []), lights = (x: number) => [{ x, y: 2300, z: 0, color: 0xffd9a0, power: 40, range: 9000 }] as never;
  Object.defineProperty(f, "inXR", { value: true });
  await f.change({ ...f.blockout.state, lights: lights(0) });
  await f.change({ ...f.blockout.state, lights: lights(900) });
  put(lantern()); await vi.waitFor(() => expect(f.blockout.state.models).toHaveLength(1));
  await vi.waitFor(() => expect(f.ready).toBe(true));
  await f.change({ ...f.blockout.state, sun: 7 });
  said.length = 0;
  const kept = (f as unknown as { changes: { gone?: { name: string; at?: number[] } }[] }).changes, back = () => (f as unknown as { undoByHand(): Promise<void> }).undoByHand();
  for (let i = 0; i < 5; i++) await back();
  expect(said).toEqual(["Undone: sky and light", "Undone: model", "Undone: light", "Undone: light"]);
  expect(kept.map((c) => c.gone?.at?.[0])).toEqual([0, 0, expect.any(Number), undefined]);
  // It is this name that is said, not one looked up afterwards.
  await f.redo(); kept[0]!.gone!.name = "marker"; said.length = 0; await back();
  expect(said).toEqual(["Undone: marker"]);
});
