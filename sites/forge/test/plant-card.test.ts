import { expect, it, vi } from "vitest";
import * as T from "three";
import { original } from "../src/catalog.js";
import { heights, sides, takePictures, tileAt, turnsAt } from "../src/plant-card.js";
import { pictures } from "../src/plant-card-worker.js";
import { pictureSize } from "../src/plant-cards.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import type { Plant } from "../src/voxel/studio.js";

const at = (c: ReturnType<typeof takePictures>, side: number, row: number, u: number, v: number) => {
  // Where the shader looks: the picture's own part of the plant's ball, in its row.
  const [l, b, r, t] = c.boxes[row], [x0, y0, w, h] = c.rows[row], tile = tileAt(c.tile, row, c.above), x = ((Math.floor(u * tile) + 0.5) / tile) * 2 - 1, y = ((Math.floor(v * tile) + 0.5) / tile) * 2 - 1;
  if (x < l || x > r || y < b || y > t) return [0, 0, 0, 0];
  const q = (Math.floor((x0 + (side + (x - l) / (r - l)) * w) * c.width) + Math.floor((y0 + ((y - b) / (t - b)) * h) * c.height) * c.width) * 4;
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
  // Only what the plant fills is kept.
  expect(card.data.length).toBe(card.width * card.height * 4);
  expect(card.width * card.height).toBeLessThan(32 * sides * 32 * heights.length);
});

it("fills every picture of a natural tree, and leaves its corners empty", () => {
  for (const ask of [{ kind: "oak", form: { style: 3 } }, { kind: "oak", form: { style: 2 } }, { kind: "pine" }] as const) {
    const c = pictures(ask, 32);
    for (let row = 0; row < heights.length; row++) for (let side = 0; side < turnsAt(row); side++) {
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
      expect(((r - l) * (t - b)) / 4).toBeLessThan(kind === "pine" ? 0.8 : 0.95);
      for (let side = 0; side < turnsAt(row); side++) for (let v = 0; v < 64; v++) for (let u = 0; u < 64; u++)
        if (at(c, side, row, u / 64, v / 64)[3]) for (const [l2, b2, r2, t2] of [[l, b, r, t], c.fits[row * sides + side]]) expect(u / 32 - 1 >= l2 && (u + 1) / 32 - 1 <= r2 && v / 32 - 1 >= b2 && (v + 1) / 32 - 1 <= t2).toBe(true);
    });
  }
  expect(pictures({ kind: "pine" }, 32).data).toEqual(pictures({ kind: "pine" }, 32).data);
});

it.each([{ kind: "oak", form: { style: 3 } }, { kind: "treefern" }, { kind: "pine" }] as const)("is sharp for someone on foot and plainer from above, within its share of memory: $kind", (ask) => {
  const sharp = pictures(ask, pictureSize.full, pictureSize.above), plain = pictures(ask, pictureSize.full, pictureSize.plain), first = pictures(ask, pictureSize.first);
  const size = (c: typeof sharp) => (c.data.length * 4) / 3 / 2 ** 20;
  expect(size(sharp)).toBeLessThan(3.75); expect(size(plain)).toBeLessThan(3); expect(size(first)).toBeLessThan(0.55);
  // How many points of the picture the plant fills, in each of the first three rows.
  const filled = (c: typeof sharp) => [0, 1, 2].map((row) => { let n = 0; const tile = tileAt(c.tile, row, c.above); for (let v = 0; v < tile; v++) for (let u = 0; u < tile; u++) if (at(c, 1, row, (u + 0.5) / tile, (v + 0.5) / tile)[3] > 100) n++; return n; });
  const inSharp = filled(sharp), inPlain = filled(plain), inFirst = filled(first);
  expect(inSharp[0]).toBe(inPlain[0]); expect(inSharp[0] / inFirst[0]).toBeGreaterThan(10);
  for (const row of [1, 2]) { expect(inPlain[row]).toBe(inFirst[row]); expect(inSharp[row]).toBeGreaterThan(inPlain[row] * 3); }
});

it("draws every far tree as its picture once it is there, the low-poly ones too", () => {
  const plants: Plant[] = [{ kind: "pine", x: 0, z: 90000 }, { kind: "oak", x: 9000, z: 90000, form: { style: 1 } }, { kind: "oak", x: 18000, z: 90000, form: { style: 3, fixed: 1 } }];
  const group = new T.Group(), b = new Planting(group, new Wind(), new T.Vector3(0, 1.6, 0));
  b.apply(plants, () => 0, original, () => true);
  const shown = () => [...b.batches].filter(([, m]) => m.visible).map(([key]) => key.replace(/\{.*\}/, "")).sort();
  // Long enough for a picture that has just come to take the place of the full shape.
  const look = () => { for (let i = 0; i < 40; i++) b.viewer(0, 0, false, 1.6, new T.Vector3(0, 1.6, 0), 0.01); };
  look();
  // Until then each one keeps its full shape, in colour.
  expect(shown()).toEqual(["oak@2", "oak@2", "pine"]);
  for (const m of b.batches.values()) if (m.visible) expect(m.geometry.drawRange.count).toBe(Infinity);
  // Where a headset asks for pictures only, one that has none yet casts a shadow and never draws the solid far shape.
  b.lowPoly = true;
  expect(shown()).toEqual(["oak@0", "oak@0", "pine@0"]);
  for(const m of b.batches.values()){
    if (!m.visible) continue;
    expect(m.geometry.drawRange.count).toBe(0);
    (m.onBeforeShadow as ()=>void)();
    expect(m.geometry.drawRange.count).toBe(m.geometry.index!.count);
    (m.onAfterShadow as ()=>void)();
    expect(m.geometry.drawRange.count).toBe(0);
  }
  b.lowPoly = false;
  const pine = [...b.batches.values()].find((m) => m.name === "forge-pine")!.userData.formKey as string;
  const styled = [...b.batches.values()].find((m) => String(m.userData.formKey).includes('"fixed"'))!.userData.formKey as string;
  b.cards.add(pine, pictures({ kind: "pine" }, 16)); b.cards.add(styled, pictures({ kind: "oak", form: { style: 3 } }, 16));
  look();
  expect(shown()).toEqual(["oak@2", "oak@card", "pine@card"]);
  // The better picture takes the place of the first in the same batch.
  const first = b.batches.get(pine + "@card")!, map = (first.material as T.MeshLambertMaterial).map;
  b.cards.add(pine, pictures({ kind: "pine" }, 32)); look();
  expect(b.batches.get(pine + "@card")).toBe(first); expect((first.material as T.MeshLambertMaterial).map).not.toBe(map);
  const low = [...b.batches.values()].find((m) => String(m.userData.formKey).includes('"style":1'))!.userData.formKey as string;
  b.cards.add(low, pictures({ kind: "oak", form: { style: 1 } }, 16)); look();
  expect(shown()).toEqual(["oak@card", "oak@card", "pine@card"]);
  const mesh = b.batches.get(pine + "@card")!, g = mesh.geometry;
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
  b.cards.add(pine, pictures({ kind: "pine" }, 16)); look();
  expect(b.batches.get(pine + "@card")!.material).not.toBe(old);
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
  const sent: { key: string; tile: number; above?: number }[] = []; let done = (_: unknown) => {};
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("Worker", class { set onmessage(f: typeof done) { done = f; } postMessage(m: { key: string; tile: number; above?: number }) { sent.push(m); } });
  try {
    const { PlantCards, pictureLimit } = await import("../src/plant-cards.js"), c = new PlantCards(new T.MeshLambertMaterial());
    const oaks = Array.from({ length: 30 }, (_, i) => ({ key: "oak" + i, kind: "oak" as const, form: { style: 3 as const, seed: i }, count: 100 - i }));
    const all = [{ key: "pine", kind: "pine" as const, count: 1 }, { key: "grass", kind: "grass" as const, count: 900 }, ...oaks];
    const card = pictures({ kind: "pine" }, 16);
    const finish = (list: typeof all) => { for (const { count, ...ask } of list) if (ask.kind !== "grass") c.get(ask); while (c.taking) done({ data: { key: sent.at(-1)!.key, card } }); };
    c.plan(all); finish(all);
    // Twenty oaks, the most planted first, and one more for a pine that has nobody to borrow from. Each has a quick
    // picture first, and every plant has that one before any gets its better one.
    const own = pictureLimit.all + 1;
    expect(sent.length).toBe(own * 2);
    expect(sent.slice(0, own).every((m) => m.tile === pictureSize.first)).toBe(true);
    expect(sent.slice(own).every((m) => m.tile > pictureSize.first)).toBe(true);
    expect(sent.filter((m) => m.above === pictureSize.above).map((m) => m.key).sort()).toEqual(oaks.slice(0, pictureLimit.full).map((o) => o.key).sort());
    expect(c.get(oaks[29])).toBe(c.get(oaks[0]));
    expect([c.arrived.has("oak29"), c.arrived.has("grass")]).toEqual([true, false]);
    // Painting more of one changes no picture that is there.
    const before = c.get(oaks[12]);
    c.plan(all.map((d) => d.key === "oak12" ? { ...d, count: 500 } : d)); finish(all);
    expect(c.get(oaks[12])).toBe(before); expect(sent.length).toBe(own * 2);
    // With fewer designs the borrowers get their own.
    const few = [...oaks.slice(0, 3), oaks[29]];
    c.plan(few); finish(few);
    expect(sent.at(-1)).toMatchObject({ key: "oak29", tile: pictureSize.full, above: pictureSize.above }); expect(c.get(oaks[29])).not.toBe(c.get(oaks[0]));
  } finally { vi.unstubAllGlobals(); }
});
it("takes the picture from as far away as the plant is when it changes, so near branches look as big as they do there", () => {
  // Two upright posts of the same height, one nearer to the eye of the first picture and one further away.
  const post = (x: number, z: number) => [x, 0, z - .1, x, 0, z + .1, x, 2, z + .1, x, 2, z - .1];
  const shape = { position: [...post(1.5, -1), ...post(-1.5, 1)], color: Array(24).fill(1), index: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] };
  const tops = (away?: number) => {
    const c = takePictures(shape, undefined, 128, undefined, undefined, away), w = Math.round(c.rows[0][2] * c.width), h = Math.round(c.rows[0][3] * c.height), top = [0, 0];
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (c.data[((Math.round(c.rows[0][1] * c.height) + v) * c.width + Math.round(c.rows[0][0] * c.width) + u) * 4 + 3] > 127) top[u < w / 2 ? 0 : 1] = v;
    // The near one stands on the right.
    return top[1] - top[0];
  };
  // Seen from a little below, the near one reaches higher, and from close by much more so.
  expect(tops()).toBeGreaterThan(0);
  expect(tops(6)).toBeGreaterThan(tops()+3);
});
it("shows a tree from straight above as its crown alone, and with its trunk from a slant", () => {
  // Wood is redder than it is green. This trunk leans out far beyond a small crown.
  const crown = [-1, 3, -1, -1, 3, 1, 1, 3, 1, 1, 3, -1], trunk = [2, 0, -.5, 2, 0, .5, 4, 0, .5, 4, 0, -.5];
  const shape = { position: [...crown, ...trunk], color: [...Array(4).fill([.1, .6, .1]).flat(), ...Array(4).fill([.6, .3, .1]).flat()], index: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] };
  const wood = (row: number, tree: boolean) => {
    const c = takePictures(shape, undefined, 64, undefined, undefined, undefined, tree), [x, y, w, h] = c.rows[row].map((v, i) => Math.round(v * (i % 2 ? c.height : c.width)));
    let red = 0, green = 0;
    for (let v = y; v < y + h; v++) for (let u = x; u < x + w * turnsAt(row); u++) { const q = (v * c.width + u) * 4; if (c.data[q + 3] > 127) c.data[q] > c.data[q + 1] ? red++ : green++; }
    return [red > 0, green > 0];
  };
  const top = heights.length - 1;
  expect(heights[top]).toBe(90);
  expect(turnsAt(top)).toBe(1);
  expect([wood(top, true), wood(top - 1, true)]).toEqual([[false, true], [true, true]]);
  // Grass and ferns have brown blades, and keep them.
  expect(wood(top, false)).toEqual([true, true]);
});
