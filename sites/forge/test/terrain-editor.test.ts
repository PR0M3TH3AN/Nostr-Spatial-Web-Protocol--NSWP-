import { expect, it, vi } from "vitest";
import { PlaneGeometry } from "three";
import type { UiAction } from "nswp-sdk/ui";
import { original } from "../src/catalog.js";
import type { Forge } from "../src/forge.js";
import { firstPlace, heightAt, landShape, TerrainEditor, whereText } from "../src/terrain-editor.js";
import { groundMaterials } from "../src/terrain-library.js";
import type { GroundLayer } from "../src/terrain-rules.js";
import { terrainRows } from "../src/terrain-rows.js";
import { layout, studio, type Studio } from "../src/voxel/studio.js";

const list: GroundLayer[] = [{ material: "meadow" }, { material: "granite", slope: [35, 90] }, { material: "snow", height: [12000, 384000] }];
/** A plane tipped by `angle` degrees and `size` metres long, which begins at the height 0. */
function ramp(angle: number, size = 40) {
  const a = (angle * Math.PI) / 180, g = new PlaneGeometry(size, size, 20, 20).rotateX(-Math.PI / 2 + a).translate(0, (Math.sin(a) * size) / 2, 0);
  return { position: g.attributes.position!, normal: g.attributes.normal! };
}
function world(start: Partial<Studio> = {}, land = [ramp(5), ramp(50)]) {
  const shown: unknown[] = [], changes: Studio[] = [], refused: string[] = [];
  const blockout = { state: layout({ ...studio(), surface: "natural", ...start }) as Studio, tool: null as string | null, layer: "grass", regionSet: 1, regionSoftness: 50, landRadius: 2000, showLand: (p: unknown) => shown.push(p) };
  const f = { ready: true, root: "a", panel: "build", inXR: false, blockout, note() {}, refuse: (w: string) => refused.push(w), groundPoints: () => land,
    setMode: (_: string, tool: string | null = null) => { blockout.tool = tool; },
    change: async (s: Studio) => { changes.push(s); blockout.state = layout(s); } };
  const editor = new TerrainEditor(f as unknown as Forge);
  return { f, editor, blockout, shown, changes, refused, layers: (area = 0) => (area ? blockout.state.paint?.regions?.[area - 1]?.layers : blockout.state.paint?.layers) };
}
const rest = () => new Promise((r) => setTimeout(r, 0));

it("reads the shape of the land from the points it is drawn with", () => {
  const land = landShape([ramp(5), ramp(50)])!, share = (from: number, to: number) => land.cells.reduce((n, v, i) => n + ((i % land.slopes) * 2 >= from && (i % land.slopes) * 2 < to ? v : 0), 0);
  expect([land.low, Math.round(land.high)]).toEqual([expect.closeTo(0, 0), Math.round(Math.sin((50 * Math.PI) / 180) * 40000)]);
  expect(share(4, 6)).toBeCloseTo(0.5, 1);
  expect(share(48, 52)).toBeCloseTo(0.5, 1);
  expect(heightAt(land, 1)).toBeCloseTo(land.high, -1);
  expect(heightAt(land, 0.3)).toBeLessThan(5000);
  expect(landShape([])).toBeUndefined();
});

it("puts a new material where it belongs in this land", () => {
  const land = landShape([ramp(5), ramp(50)])!;
  expect(firstPlace("granite", land)).toEqual({ slope: [35, 90] });
  expect(firstPlace("snow", land).height![0]).toBeGreaterThan(5000);
  expect(firstPlace("sand", land).height![1]).toBeLessThan(5000);
  // Flat land has no high or low part to put them.
  expect(firstPlace("snow", landShape([ramp(1, 10)])).height).toBeUndefined();
  expect(whereText({ material: "snow", slope: [0, 50], height: [12000, 384000] }, false)).toBe("Flatter than 50°, above 12 m");
  expect(whereText({ material: "mud", slope: [18, 38] }, false)).toBe("18° to 38°");
  expect(whereText({ material: "meadow" }, true)).toBe("Under everything else");
});

it("opens without changing a world, moves only the picture while a handle moves, and saves one step at the end", async () => {
  const { editor, layers, changes, shown, blockout } = world({ paint: { ...original } });
  editor.open();
  await rest();
  expect(changes).toHaveLength(0);
  expect(layers()).toBeUndefined();
  editor.use(list);
  await rest();
  expect([changes.length, layers()]).toEqual([1, list]);
  editor.pick(1);
  for (let a = 36; a <= 45; a++) editor.preview(editor.patch({ slope: [a, 90] }));
  expect(editor.layer!.slope).toEqual([45, 90]);
  expect((shown.at(-1) as { layers: GroundLayer[] }).layers[1]!.slope).toEqual([45, 90]);
  expect([changes.length, layers()![1]!.slope]).toEqual([1, [35, 90]]);
  editor.commit();
  await rest();
  expect([changes.length, layers()![1]!.slope]).toEqual([2, [45, 90]]);
  // Let go where it began: nothing to save. And a cancelled touch puts the picture back.
  editor.preview(editor.patch({ slope: [45, 90] }));
  editor.commit();
  editor.preview(editor.patch({ slope: [80, 90] }));
  editor.forget();
  await rest();
  expect(changes).toHaveLength(2);
  expect(editor.layer!.slope).toEqual([45, 90]);
  // Undo, seen from here, is another state of the world.
  blockout.state = layout({ ...blockout.state, paint: { ...original } });
  editor.update();
  expect(editor.list.map((l) => l.material)).toEqual(["world-grass", "world-soil", "world-rock"]);
});

it("keeps what was let go while the world is busy, and a hand that has moved on", async () => {
  const { f, editor, layers, changes } = world({ paint: { ...original, layers: list } });
  editor.open();
  f.ready = false;
  editor.set({ breakup: 70 });
  await rest();
  expect([changes.length, editor.layer!.breakup]).toEqual([0, 70]);
  f.ready = true;
  editor.update();
  editor.preview(editor.patch({ breakup: 80 }));
  await rest();
  expect([layers()![2]!.breakup, editor.layer!.breakup]).toEqual([70, 80]);
  editor.commit();
  await rest();
  expect(layers()![2]!.breakup).toBe(80);
  // The wrist's sliders say every place they pass, and make one step of it.
  vi.useFakeTimers({ toFake: ["performance"] });
  for (const breakup of [10, 11, 12]) editor.nudge(editor.patch({ breakup }));
  editor.update();
  expect(changes).toHaveLength(2);
  vi.advanceTimersByTime(500);
  editor.update();
  vi.useRealTimers();
  await rest();
  expect([changes.length, layers()![2]!.breakup]).toEqual([3, 12]);
});

it("adds, moves, hides and removes materials, and says only what isn't usual", async () => {
  const { editor, layers } = world({ paint: { ...original, layers: list } });
  editor.open();
  editor.add("sand");
  await rest();
  expect([editor.chosen, layers()!.length]).toEqual([3, 4]);
  editor.move(3, 1);
  await rest();
  expect([layers()!.map((l) => l.material), editor.chosen]).toEqual([["meadow", "sand", "granite", "snow"], 1]);
  editor.set({ off: true });
  editor.set({ off: undefined, breakup: 20, slope: [0, 90], height: [-128000, 384000] });
  await rest();
  expect(layers()![1]).toEqual({ material: "sand" });
  editor.remove();
  await rest();
  expect(layers()!.map((l) => l.material)).toEqual(["meadow", "granite", "snow"]);
  expect(editor.at(60, 0)).toBe(1);
  expect(editor.at(5, 30000)).toBe(2);
  editor.reset();
  await rest();
  expect(layers()).toBeUndefined();
});

it("gives a brushed area its own copy, leaves hand-painted ground alone and follows its strokes when one goes", async () => {
  const stroke = (set: number) => ({ kind: "region" as const, set, softness: 50, radius: 2000, points: [[0, 0, 0]] as [number, number, number][] }), grass = { kind: "grass" as const, softness: 50, facing: [0], radius: 2000, points: [[0, 0, 0]] as [number, number, number][] };
  const { f, editor, blockout, layers, refused } = world({ paint: { ...original, layers: list }, marks: [grass] });
  editor.open();
  await editor.addArea();
  expect([editor.area, layers(1), blockout.tool, blockout.layer, blockout.regionSet, f.panel]).toEqual([1, list, "land", "region", 1, "nature"]);
  expect(editor.brushing).toBe("paint");
  editor.set({ height: [20000, 384000] });
  await rest();
  expect([layers()![2]!.height![0], layers(1)![2]!.height![0]]).toEqual([12000, 20000]);
  editor.brush("erase");
  expect([blockout.regionSet, editor.brushing]).toEqual([0, "erase"]);
  await editor.rename("<b>");
  await editor.rename("Ridge");
  expect([refused.length, editor.areaName()]).toEqual([1, "Ridge"]);
  await editor.addArea();
  expect(editor.areaName()).toBe("Area 2");
  blockout.state = layout({ ...blockout.state, marks: [grass, stroke(1), stroke(2), stroke(0)] });
  editor.choose(1);
  await editor.removeArea();
  expect(blockout.state.paint!.regions!.map((r) => r.name)).toEqual(["Area 2"]);
  expect(blockout.state.marks!.map((m) => m.set)).toEqual([undefined, 0, 1, 0]);
  expect(blockout.state.marks![0]).toEqual(layout({ ...studio(), marks: [grass] }).marks![0]);
  expect([editor.area, blockout.tool]).toEqual([0, null]);
});

it("turns the older rules of an area into its list at the first change, and not before", async () => {
  const { editor, blockout } = world({ paint: { ...original, regions: [{ name: "Canyon", angle: 25, rock: 0xa04020 }] } });
  editor.open(1);
  await rest();
  expect(blockout.state.paint!.regions![0]).toEqual({ name: "Canyon", angle: 25, rock: 0xa04020 });
  editor.set({ breakup: 5 });
  await rest();
  const area = blockout.state.paint!.regions![0]!;
  expect(Object.keys(area).sort()).toEqual(["layers", "name"]);
  expect(area.layers![2]).toMatchObject({ material: "world-rock", color: 0xa04020, slope: [25, 90], breakup: 5 });
  expect(blockout.state.paint!.layers).toBeUndefined();
});

it("does the same on the wrist, and stays away from the desk", async () => {
  const { f, editor, layers } = world({ paint: { ...original, layers: list } }), rows = new Map<string, UiAction>(), row = (id: string) => rows.get("fg-ground-" + id)!, shown = (id: string) => !row(id).hidden?.();
  terrainRows(editor, (a) => rows.set(a.id, a as UiAction), () => {});
  expect([...rows.values()].every((r) => r.hidden!())).toBe(true);
  f.inXR = true;
  editor.open();
  expect(["layer-0", "layer-2", "layer-3", "slope-from", "back"].map(shown)).toEqual([true, true, false, true, false]);
  expect((row("layer-0").detail as () => string)()).toBe("Above 12 m");
  await row("layer-1").act();
  expect([editor.chosen, row("slope-from").slider!.value(), row("slope-from").slider!.text!()]).toEqual([1, 35, "35°"]);
  await row("slope-from").act("50");
  editor.commit();
  await rest();
  expect(layers()![1]!.slope).toEqual([50, 90]);
  await row("add").act();
  expect([shown("back"), shown("layer-0"), shown("pick-" + groundMaterials[0]!.id)]).toEqual([true, false, true]);
  await row("pick-slate").act();
  await rest();
  expect(layers()!.at(-1)).toEqual({ material: "slate", slope: [35, 90] });
  // The one under everything has no place of its own.
  await row("layer-3").act();
  expect(["slope-from", "hide", "change"].map(shown)).toEqual([false, false, true]);
});
