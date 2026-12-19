import { expect, it } from "vitest";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { studio, layout, footprint, type Studio } from "../src/voxel/studio.js";
import { appearance } from "../src/appearance-tools.js";
import { materialUsers } from "../src/material-links.js";
import { roadRepeat, textureRepeat } from "../src/road-pattern.js";
import { groundBands, groundWeights } from "../src/ground-layers.js";
import { palettes } from "../src/workspace.js";
import { original, type Paint } from "../src/catalog.js";
import { highland } from "../src/geology.js";

function editor() {
  const actions = new Map<string, UiAction>();
  const opened: unknown[][] = [];
  const blockout = {
    state: studio() as Studio,
    tool: "land" as string | null,
    road: { surface: "cobble" as const, line: "Dashed" as const, walk: 0 },
    roadRadius: 2500,
  };
  const f = {
    blockout, panel: "nature", materialsOpen: false, inXR: false,
    openInspector: (...args: unknown[]) => opened.push(args),
    wrist: { open() {} },
  } as unknown as Forge & { blockout: typeof blockout };
  const env = appearance(f, (a) => actions.set(a.id, a), async (change) => {
    const copy = structuredClone(blockout.state);
    change(copy);
    blockout.state = layout(copy);
  }, () => {});
  env.materials();
  return { f, env, blockout, actions, opened, row: (id: string) => actions.get(id)! };
}
const shown = (a?: UiAction) => !!a && !a.hidden?.();
const label = (a: UiAction) => (typeof a.label === "function" ? a.label() : a.label);

it("says who shares a material, so an edit from one wall is not a surprise", () => {
  const s = studio();
  s.blocks.push(footprint("room", [0, 4, 0], [6, 4, 5], 500, 3000, 200, "orange"));
  s.blocks.push(footprint("wall", [8, 4, 0], [8, 4, 5], 500, 3000, 200, "orange"));
  s.blocks.push(footprint("wall", [9, 4, 0], [9, 4, 5], 500, 3000, 200, "orange"));
  expect(materialUsers(s, "orange")).toBe("Used by 1 room, 2 walls. Changes apply to all of them.");
  expect(materialUsers(s, "cobble")).toBe("Not used in this world yet.");
  s.marks = [{ kind: "road", radius: 2500, points: [[0, 0, 0]], road: { surface: "cobble", line: "None", walk: 1200 } }];
  expect(materialUsers(s, "cobble")).toMatch(/^Used by 1 road stroke\./);
  expect(materialUsers(s, "sidewalk")).toMatch(/^Used by 1 road stroke\./);
});

it("opens the shared editor on a tool's material and goes back to the tool", async () => {
  const { f, env, row, opened, blockout } = editor();
  env.link({ id: "fg-road-mat", hidden: () => false, slot: () => blockout.road.surface, owner: () => "Road tool" });
  expect(label(row("fg-road-mat"))).toBe("Material · Road · Cobblestone");
  await row("fg-road-mat-edit").act();
  expect(f.panel).toBe("terrain");
  expect(f.materialsOpen).toBe(true);
  expect(opened.at(-1)).toEqual(["Materials"]);
  expect(label(row("fg-mat-slot"))).toBe("Material · Road · Cobblestone ›");
  // A street opens on its road pattern.
  expect(row("fg-mat-channel-road").on?.()).toBe(true);
  expect(shown(row("fg-mat-channel-ground"))).toBe(false);
  expect(label(row("fg-mat-back"))).toBe("‹ Back to Road tool");
  await row("fg-mat-back").act();
  expect(f.panel).toBe("nature");
  expect(f.materialsOpen).toBe(false);
  expect(opened.at(-1)).toEqual([undefined, true]);
  // Opened from the toolbar later: nothing to go back to.
  f.materialsOpen = true;
  expect(shown(row("fg-mat-back"))).toBe(false);
});

it("edits a road's repeat from the road pattern channel and says what repeats", async () => {
  const { env, row, blockout } = editor();
  env.openMaterial("cobble", "Road tool");
  expect(label(row("fg-mat-road-repeat"))).toBe("Cobbles 36 cm × 21 cm, staggered · Dashes 1.75 m every 3.2 m");
  expect(row("fg-mat-road-plain").on?.()).toBe(true);
  expect(shown(row("fg-mat-road-size"))).toBe(false);
  await row("fg-mat-road-type-brick").act();
  expect(blockout.state.paint?.finishes?.cobble).toMatchObject({ pattern: "brick", mix: 50 });
  expect(shown(row("fg-mat-road-size"))).toBe(true);
  await row("fg-mat-road-size").act("190"); // slider value is offset from its minimum of 10
  await row("fg-mat-road-turn-90").act();
  expect(blockout.state.paint?.finishes?.cobble).toMatchObject({ scale: 200, rotate: 90 });
  expect(label(row("fg-mat-road-repeat"))).toContain("Bricks 1 m × 50 cm at 90° · 50% strength");
  await row("fg-mat-road-line-solid").act();
  expect(blockout.road.line).toBe("Solid");
  await row("fg-mat-road-plain").act();
  expect(textureRepeat(blockout.state.paint!.finishes!.cobble!)).toBeUndefined();
  expect(roadRepeat("sidewalk", {}, "Dashed")).toBe("Slabs 1.2 m × 1.2 m");
  expect(roadRepeat("asphalt", {}, "None")).toBe("No lane paint");
});

it("shows and moves the natural ground's layers by slope and height", async () => {
  const { env, row, blockout } = editor();
  env.openMaterial("rock", "Paint tool");
  await row("fg-mat-channel-ground").act();
  expect(shown(row("fg-mat-ground-chart"))).toBe(true);
  expect(label(row("fg-mat-ground-band-0"))).toBe("Cover · flatter than 37°");
  expect(label(row("fg-mat-ground-band-2"))).toBe("Rock · steeper than 45°");
  // Snow waits for geological materials.
  expect(shown(row("fg-mat-ground-snow"))).toBe(false);
  await row("fg-mat-ground-angle").act("60");
  expect(blockout.state.paint?.angle).toBe(60);
  await row("fg-mat-ground-band-1").act();
  expect(label(row("fg-mat-slot"))).toBe("Material · Soil ›");
  blockout.state = layout({ ...blockout.state, paint: { ...blockout.state.paint!, geology: highland } });
  await row("fg-mat-ground-snow").act(String(16 + 20)); // −8 m minimum, half-metre steps
  expect(blockout.state.paint?.geology?.snow).toBe(10000);
  expect(blockout.state.surface).toBe("natural");
});

it("weighs ground layers as the terrain shader does", () => {
  const p: Paint = { ...original, geology: { ...highland, snow: 10000 } };
  const sum = (w: ReturnType<typeof groundWeights>) => w.cover + w.earth + w.rock + w.snow;
  for (const [a, h] of [[0, 0], [30, 5], [44, 12], [80, 20]]) expect(sum(groundWeights(p, a, h))).toBeCloseTo(1);
  expect(groundWeights(p, 5, 0).cover).toBeCloseTo(1);
  expect(groundWeights(p, 75, 0).rock).toBeCloseTo(1);
  expect(groundWeights(p, 5, 20).snow).toBeCloseTo(1);
  expect(groundWeights(p, 85, 20).snow).toBe(0);
  expect(groundBands(p).at(-1)!.text).toBe("Snow · above 10 m on slopes under about 60°");
});

it("keeps each material link in the palette of the tool it belongs to", () => {
  expect(palettes.Surfaces.test("fg-coat-link")).toBe(true);
  expect(palettes.Paint.test("fg-road-mat-edit")).toBe(true);
  expect(palettes.Paint.test("fg-paint-mat")).toBe(true);
  expect(palettes.Water.test("fg-water-mat")).toBe(true);
  for (const id of ["fg-mat-back", "fg-mat-road-preview", "fg-mat-ground-chart"]) expect(palettes.Materials.test(id)).toBe(true);
});
