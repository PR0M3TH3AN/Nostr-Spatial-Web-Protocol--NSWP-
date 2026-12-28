import type { UiAction } from "nswp-sdk/ui";
import type { TerrainEditor } from "./terrain-editor.js";
import { whereText } from "./terrain-editor.js";
import { groundMaterialOf, groundMaterials } from "./terrain-library.js";
import { heightLimits, layerDefaults, maxGroundLayers, swatchOf, type GroundLayer } from "./terrain-rules.js";
import { layersPicture } from "./terrain-swatch.js";

const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

/**
 * The terrain material editor on the wrist: the chart, the materials top first and the chosen one's sliders. A page at a
 * desk has terrain-panel.ts instead, and these rows stay away there.
 */
export function terrainRows(editor: TerrainEditor, add: (a: Omit<UiAction, "section">) => void, refresh: () => void) {
  const { f } = editor, b = f.blockout;
  /** Choosing a material: for a new layer, or for the chosen one. */
  let picking: "add" | "change" | undefined;
  const row = (id: string, a: Omit<UiAction, "id" | "section">) => {
    const { hidden } = a;
    add({ ...a, id: "fg-ground-" + id, hidden: () => !f.inXR || !!hidden?.() });
  };
  const list = () => !!picking, upper = () => !!picking || !editor.chosen || !editor.layer;
  const reach = (): [number, number] => {
    editor.look();
    const { land } = editor, low = Math.floor(((land?.low ?? 0) - 3000) / 1000) * 1000, high = Math.ceil(((land?.high ?? 24000) + 3000) / 1000) * 1000;
    return [Math.max(heightLimits[0], low), Math.min(heightLimits[1], high)];
  };
  let chart: HTMLCanvasElement | undefined, drawn = "";
  row("chart", {
    kind: "tile", hidden: list,
    label: "Slope across, height up. Press for the next material",
    picture: () => {
      const [low, high] = reach(), key = JSON.stringify([editor.list, editor.area, low, high, editor.paint.grass, editor.paint.rock, editor.paint.geology, editor.paint.finishes]);
      if (key !== drawn || !chart) {
        chart = layersPicture(editor.paint, editor.list, low, high, editor.land, 180, 88, chart);
        drawn = key;
      }
      return chart;
    },
    act() { editor.pick(editor.chosen ? editor.chosen - 1 : editor.list.length - 1); refresh(); },
  });
  for (const i of [0, 1, 2, 3])
    row("area-" + i, { hidden: () => list() || (i > 0 && !editor.areas[i - 1]) || !editor.areas.length, label: () => editor.areaName(i), on: () => editor.area === i, act() { editor.choose(i); refresh(); } });
  row("area-new", { hidden: () => list() || !editor.canAdd, label: "Brush an area with materials of its own", act: () => editor.addArea() });
  row("paint", { hidden: () => list() || !editor.area, label: () => "Brush " + editor.areaName() + " on", on: () => editor.brushing === "paint", act: () => editor.brush(editor.brushing === "paint" ? undefined : "paint") });
  row("erase", { hidden: () => list() || !editor.area, label: () => "Rub " + editor.areaName() + " out", on: () => editor.brushing === "erase", act: () => editor.brush(editor.brushing === "erase" ? undefined : "erase") });
  const slider = (id: string, label: string, hidden: () => boolean, max: () => number, get: () => number, text: () => string, put: (n: number) => void) =>
    row(id, { kind: "slider", label, hidden, slider: { value: get, max, text }, act(value) { const n = Math.round(Number(value)); if (Number.isFinite(n) && n >= 0 && n <= max()) put(n); } });
  slider("size", "Brush size", () => list() || !editor.brushing, () => Math.max(63, Math.ceil(b.landRadius / 250)), () => Math.round(b.landRadius / 250) - 1, () => b.landRadius / 1000 + " m", (n) => { b.landRadius = (n + 1) * 250; f.note(); refresh(); });
  slider("soft", "Soft edge", () => list() || !editor.brushing, () => 100, () => b.regionSoftness, () => b.regionSoftness + "%", (n) => { b.regionSoftness = n; refresh(); });

  // The materials, top first, and under the chosen one what it does.
  for (let n = 0; n < maxGroundLayers; n++) {
    const at = () => editor.list.length - 1 - n, layer = () => editor.list[at()];
    row("layer-" + n, {
      kind: "swatch", hidden: () => list() || !layer(),
      color: () => hex(swatchOf(editor.paint, layer()!)),
      label: () => (layer() ? groundMaterialOf(layer()!.material)!.name : ""),
      detail: () => (layer() ? whereText(layer()!, !at()) : ""),
      on: () => editor.chosen === at(),
      act() { editor.pick(at()); refresh(); },
    });
  }
  const drag = (change: Partial<GroundLayer>) => { editor.nudge(editor.patch(change)); refresh(); };
  const slope = () => editor.layer?.slope ?? ([0, 90] as [number, number]);
  slider("slope-from", "From this slope", upper, () => 89, () => slope()[0], () => slope()[0] + "°", (v) => drag({ slope: [Math.min(v, slope()[1] - 1), slope()[1]] }));
  slider("slope-to", "Up to this slope", upper, () => 89, () => slope()[1] - 1, () => slope()[1] + "°", (v) => drag({ slope: [slope()[0], Math.max(v + 1, slope()[0] + 1)] }));
  // Half metres above the lowest ground. The two ends stand for no limit.
  const steps = () => { const [low, high] = reach(); return (high - low) / 500; };
  const height = () => editor.layer?.height ?? ([...heightLimits] as [number, number]);
  const place = (mm: number) => Math.max(0, Math.min(steps(), Math.round((mm - reach()[0]) / 500)));
  slider("height-from", "From this height", upper, steps, () => place(height()[0]), () => (height()[0] === heightLimits[0] ? "Any" : height()[0] / 1000 + " m"),
    (n) => { const h = height(); drag({ height: [n ? Math.min(reach()[0] + n * 500, h[1] - 500) : heightLimits[0], h[1]] }); });
  slider("height-to", "Up to this height", upper, steps, () => place(height()[1]), () => (height()[1] === heightLimits[1] ? "Any" : height()[1] / 1000 + " m"),
    (n) => { const h = height(); drag({ height: [h[0], n < steps() ? Math.max(reach()[0] + n * 500, h[0] + 500) : heightLimits[1]] }); });
  slider("ragged", "Ragged edges", upper, () => 100, () => editor.layer?.breakup ?? layerDefaults.breakup, () => (editor.layer?.breakup ?? layerDefaults.breakup) + "%", (breakup) => drag({ breakup }));
  row("change", { hidden: () => list() || !editor.layer, label: "Choose another material ›", act() { picking = "change"; refresh(); } });
  row("raise", { hidden: () => list() || editor.chosen >= editor.list.length - 1, label: "Lay it over the one above", act: () => editor.move(editor.chosen, editor.chosen + 1) });
  row("hide", { hidden: upper, label: () => (editor.layer?.off ? "Show it again" : "Hide it"), act: () => editor.set({ off: editor.layer?.off ? undefined : true }) });
  row("remove", { hidden: () => list() || editor.list.length < 2, label: "Take it off", act: () => editor.remove() });
  row("add", { hidden: () => list() || editor.list.length >= maxGroundLayers, label: "Add a material ›", act() { picking = "add"; refresh(); } });

  row("back", { hidden: () => !picking, label: "‹ Terrain materials", act() { picking = undefined; refresh(); } });
  for (const m of groundMaterials)
    row("pick-" + m.id, {
      kind: "swatch", hidden: () => !picking, label: m.name, color: () => hex(swatchOf(editor.paint, { material: m.id })), on: () => picking === "change" && editor.layer?.material === m.id,
      act() {
        const what = picking;
        picking = undefined;
        if (what === "add") editor.add(m.id);
        else editor.set({ material: m.id, color: undefined });
        refresh();
      },
    });
  return { leave() { picking = undefined; } };
}
