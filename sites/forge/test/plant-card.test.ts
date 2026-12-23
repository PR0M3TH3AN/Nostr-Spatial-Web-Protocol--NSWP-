import { expect, it, vi } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { heights, sides, takePictures } from "../src/plant-card.js";
import { pictures } from "../src/plant-card-worker.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import type { Plant } from "../src/voxel/studio.js";

const at = (c: ReturnType<typeof takePictures>, side: number, row: number, u: number, v: number) => {
  const q = (side * c.tile + Math.floor(u * c.tile) + (row * c.tile + Math.floor(v * c.tile)) * c.width) * 4;
  return Array.from(c.data.subarray(q, q + 4));
};

it("takes the picture from the side it is for, nearest thing first", () => {
  // A red sheet to the east and a blue one to the west, both facing east and west.
  const sheet = (x: number) => [x, -1, -1, x, -1, 1, x, 1, 1, x, 1, -1];
  const card = takePictures({ position: [...sheet(1), ...sheet(-1)], color: [...Array(4).fill([1, 0, 0]).flat(), ...Array(4).fill([0, 0, 1]).flat()], index: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] }, undefined, 32);
  const east = at(card, 0, 0, 0.5, 0.5), west = at(card, sides / 2, 0, 0.5, 0.5);
  expect([east[0] > 100, east[2], east[3]]).toEqual([true, 0, 255]);
  expect([west[0], west[2] > 100, west[3]]).toEqual([0, true, 255]);
  // Seen from the north, both sheets are edge on: nothing in the middle.
  expect(at(card, sides / 4, 0, 0.5, 0.5)[3]).toBe(0);
  expect([card.width, card.height]).toEqual([32 * sides, 32 * heights.length]);
});

it("fills every picture of a natural tree, and leaves its corners empty", () => {
  for (const ask of [{ kind: "oak", form: { style: 3 } }, { kind: "oak", form: { style: 2 } }, { kind: "pine" }] as const) {
    const c = pictures(ask, 32);
    for (let row = 0; row < heights.length; row++) for (let side = 0; side < sides; side++) {
      let solid = 0;
      for (let v = 0; v < 32; v++) for (let u = 0; u < 32; u++) if (at(c, side, row, u / 32, v / 32)[3] > 100) solid++;
      expect(solid / 1024).toBeGreaterThan(ask.kind === "pine" ? 0.06 : 0.2);
      expect([at(c, side, row, 0, 0)[3], at(c, side, row, 0.99, 0.99)[3]]).toEqual([0, 0]);
    }
  }
  // The card is no bigger than the plant, and nothing of the plant is outside it.
  for (const kind of ["oak", "pine"] as const) {
    const c = pictures(kind === "oak" ? { kind, form: { style: 3 } } : { kind }, 64);
    c.boxes.forEach(([l, b, r, t], row) => {
      expect(((r - l) * (t - b)) / 4).toBeLessThan(kind === "pine" ? 0.75 : 0.9);
      for (let side = 0; side < sides; side++) for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++)
        if (at(c, side, row, u / 64, v / 64)[3]) expect(u / 32 - 1 >= l && (u + 1) / 32 - 1 <= r && v / 32 - 1 >= b && (v + 1) / 32 - 1 <= t).toBe(true);
    });
  }
  expect(pictures({ kind: "pine" }, 32).data).toEqual(pictures({ kind: "pine" }, 32).data);
});

it("draws far natural trees as their picture once it is there, and low-poly ones never", () => {
  const plants: Plant[] = [{ kind: "pine", x: 0, z: 90000 }, { kind: "oak", x: 9000, z: 90000, form: { style: 1 } }, { kind: "oak", x: 18000, z: 90000, form: { style: 3, fixed: 1 } }];
  const group = new T.Group(), b = new Planting(group, new Wind(), new T.Vector3(0, 1.6, 0));
  b.apply(plants, () => 0, original, () => true);
  const shown = () => [...b.batches].filter(([, m]) => m.visible).map(([key]) => key.replace(/\{.*\}/, "")).sort();
  const look = () => b.viewer(0, 0, false, 1.6, new T.Vector3(0, 1.6, 0), 0.01);
  look();
  expect(shown()).toEqual(["oak@0", "oak@0", "pine@0"]);
  const styled = [...b.batches.values()].find((m) => String(m.userData.formKey).includes('"fixed"'))!.userData.formKey as string;
  b.cards.add("pine", pictures({ kind: "pine" }, 16)); b.cards.add(styled, pictures({ kind: "oak", form: { style: 3 } }, 16));
  look();
  expect(shown()).toEqual(["oak@0", "oak@card", "pine@card"]);
  const mesh = b.batches.get("pine@card")!, g = mesh.geometry;
  // The eye gets the card, the sun gets the solid tree.
  expect(g.drawRange).toEqual({ start: 0, count: 6 });
  (mesh.onBeforeShadow as () => void)(); expect(g.drawRange).toEqual({ start: 6, count: g.index!.count - 6 });
  (mesh.onAfterShadow as () => void)(); expect(g.drawRange).toEqual({ start: 0, count: 6 });
  // Close by, it is the real plant again.
  b.viewer(0, 88, false, 1.6, new T.Vector3(0, 1.6, 88), 0.01);
  expect(shown()).toContain("pine");
  // All pines gone and planted again: a new picture, never the thrown away one.
  const old = mesh.material;
  b.apply([], () => 0, original, () => true); b.apply(plants, () => 0, original, () => true);
  b.cards.add("pine", pictures({ kind: "pine" }, 16)); b.viewer(0, 0, false, 1.6, new T.Vector3(0, 1.6, 0), 0.01);
  expect(b.batches.get("pine@card")!.material).not.toBe(old);
});

it("says while a picture is on its way", async () => {
  const sent: { key: string }[] = []; let done!: (e: { data: unknown }) => void;
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class { set onmessage(f: typeof done) { done = f; } postMessage(m: { key: string }) { sent.push(m); } });
  try {
    const { PlantCards } = await import("../src/plant-cards.js"), c = new PlantCards(new T.MeshLambertMaterial());
    expect(c.taking).toBe(false);
    for (const key of ["pine", "oak"]) c.get({ key, kind: key as "pine" | "oak" });
    expect([c.taking, sent.length]).toEqual([true, 1]);
    const card = pictures({ kind: "pine" }, 16);
    done({ data: { key: "pine", card } }); expect([c.taking, sent.length]).toEqual([true, 2]);
    done({ data: { key: "oak", card } }); expect(c.taking).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});
it("takes at most eight full pictures and twenty in all, and the rest borrow one of their kind", async () => {
  const sent: { key: string; tile: number }[] = []; let done = (_: unknown) => {};
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class { set onmessage(f: typeof done) { done = f; } postMessage(m: { key: string; tile: number }) { sent.push(m); } });
  try {
    const { PlantCards, pictureLimit } = await import("../src/plant-cards.js"), c = new PlantCards(new T.MeshLambertMaterial());
    const oaks = Array.from({ length: 30 }, (_, i) => ({ key: "oak" + i, kind: "oak" as const, form: { style: 3 as const, seed: i }, count: 100 - i }));
    const all = [{ key: "pine", kind: "pine" as const, count: 1 }, { key: "grass", kind: "grass" as const, count: 900 }, ...oaks];
    const card = pictures({ kind: "pine" }, 16);
    const finish = (list: typeof all) => { for (const { count, ...ask } of list) if (ask.kind !== "grass") c.get(ask); while (c.taking) done({ data: { key: sent.at(-1)!.key, card } }); };
    c.plan(all); finish(all);
    // Twenty oaks, the most planted first, and one more for a pine that has nobody to borrow from.
    expect(sent.length).toBe(pictureLimit.all + 1);
    expect(sent.filter((m) => m.tile === 128).map((m) => m.key).sort()).toEqual(oaks.slice(0, pictureLimit.full).map((o) => o.key).sort());
    expect(c.get(oaks[29])).toBe(c.get(oaks[0]));
    expect([c.arrived.has("oak29"), c.arrived.has("grass")]).toEqual([true, false]);
    // Painting more of one changes no picture that is there.
    const before = c.get(oaks[12]);
    c.plan(all.map((d) => d.key === "oak12" ? { ...d, count: 500 } : d)); finish(all);
    expect(c.get(oaks[12])).toBe(before); expect(sent.length).toBe(pictureLimit.all + 1);
    // With fewer designs the borrowers get their own.
    const few = [...oaks.slice(0, 3), oaks[29]];
    c.plan(few); finish(few);
    expect(sent.at(-1)).toMatchObject({ key: "oak29", tile: 128 }); expect(c.get(oaks[29])).not.toBe(c.get(oaks[0]));
  } finally { vi.unstubAllGlobals(); }
});
