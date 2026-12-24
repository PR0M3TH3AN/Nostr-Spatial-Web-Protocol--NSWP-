import { expect, it } from "vitest";
import { Group, Scene } from "three";
import type { UiAction } from "nswp-sdk/ui";
import type { Forge } from "../src/forge.js";
import { appearance } from "../src/appearance-tools.js";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { original, regionPaint, type Paint } from "../src/catalog.js";
import { highland } from "../src/geology.js";
import { GroundRegions } from "../src/region-paint.js";
import { FORMAT, normalize, recipeText, type Recipe } from "../src/voxel/recipe.js";
import { layout, studio, type Mark, type Studio } from "../src/voxel/studio.js";

const canyon = { name: "Canyon", angle: 30, geology: { ...highland, stone: "sandstone" as const }, rock: 0xb0502a };
const stroke = (set: number, x = 0, radius = 4000, softness = 0): Mark =>
  ({ kind: "region", set, softness, radius, points: [[x, -10000, 0], [x, 10000, 0]] });

it("writes the world format only when a world uses ground layer sets, and refuses a newer one by name", () => {
  const plain = normalize({ seed: 1, studio: layout({ ...studio(), paint: original }) });
  expect(plain.format).toBeUndefined();
  expect(recipeText(plain)).not.toContain("format");
  const painted = normalize({ seed: 1, studio: { ...studio(), paint: { ...original, regions: [canyon] }, marks: [stroke(1)] } });
  expect(painted.format).toBe(1);
  expect(normalize(JSON.parse(recipeText(painted))).format).toBe(1);
  expect(() => normalize({ seed: 1, format: FORMAT + 1 } as unknown as Recipe)).toThrow(
    "This world needs a newer Forge: world format " + (FORMAT + 1) + ", and this one reads up to " + FORMAT + ". Reload to get the newest.",
  );
});

it("checks ground layer sets and their strokes", () => {
  const s = layout({ ...studio(), paint: { ...original, regions: [canyon] }, marks: [{ kind: "region", set: 1, radius: 2000, points: [[0, 0, 0]] }] });
  expect(s.marks![0]).toEqual({ kind: "region", set: 1, softness: 50, radius: 2000, points: [[0, 0, 0]] });
  expect(() => layout({ ...studio(), marks: [{ kind: "region", set: 4, radius: 2000, points: [[0, 0, 0]] }] })).toThrow();
  expect(() => layout({ ...studio(), marks: [{ kind: "grass", set: 1, radius: 2000, points: [[0, 0, 0]] }] })).toThrow(/ground layer set/);
  expect(() => layout({ ...studio(), paint: { ...original, regions: [canyon, canyon, canyon, canyon] } })).toThrow(/Up to 3/);
  expect(() => layout({ ...studio(), paint: { ...original, regions: [{ ...canyon, extra: 1 } as never] } })).toThrow();
});

it("shades a set with its own rules and colours over the world's", () => {
  const p: Paint = { ...original, angle: 50, regions: [canyon] };
  const q = regionPaint(p, 1);
  expect(q.angle).toBe(30);
  expect(q.geology?.stone).toBe("sandstone");
  expect(q.finishes?.rock?.color).toBe(0xb0502a);
  expect(q.regions).toEqual(p.regions);
  expect(regionPaint(p, 0)).toBe(p);
  expect(regionPaint(p, 2)).toBe(p); // a stroke for a set that isn't there shades as the world
});

it("paints where each set holds, with later strokes over earlier ones and set 0 restoring the world", () => {
  const r = new GroundRegions(32000);
  expect(r.update([stroke(1, 0, 4000)])).toBe(true);
  expect(r.at(0, 0)[0]).toBeCloseTo(1);
  expect(r.at(10000, 0)).toEqual([0, 0, 0]);
  r.update([stroke(1, 0, 4000), stroke(2, 2000, 4000)]);
  expect(r.at(3000, 0)[1]).toBeCloseTo(1);
  expect(r.at(3000, 0)[0]).toBeCloseTo(0);
  expect(r.at(-3000, 0)[0]).toBeCloseTo(1);
  r.update([stroke(1, 0, 4000), stroke(0, 0, 4000)]);
  expect(r.at(0, 0)).toEqual([0, 0, 0]);
  const soft = new GroundRegions(32000);
  soft.update([stroke(1, 0, 4000, 100)]);
  expect(soft.at(2000, 0)[0]).toBeGreaterThan(0.2);
  expect(soft.at(2000, 0)[0]).toBeLessThan(0.8);
  expect(new GroundRegions(320000).side).toBe(640);
  expect(r.update([stroke(1, 0, 4000), stroke(0, 0, 4000)])).toBe(false);
});

it("hands the painted sets and their rules to the terrain shader", () => {
  const mat = groundMaterial();
  const b = new Blockout(new Scene(), new Group(), mat);
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "", fragmentShader: "" };
  mat.onBeforeCompile(shader as never, {} as never);
  b.apply(layout({ ...studio(), surface: "natural", paint: { ...original, angle: 50, regions: [canyon] }, marks: [stroke(1)] }));
  expect(shader.uniforms.forgeRegionOn.value).toBe(true);
  expect(shader.uniforms.forgeRegionWidth.value).toBe(64);
  const slopes = shader.uniforms.forgeSetSlopes.value as { x: number }[];
  expect(slopes[0].x).toBeCloseTo(Math.cos((30 + 12) * Math.PI / 180));
  // Undefined sets shade as the world.
  expect(slopes[1].x).toBeCloseTo(Math.cos((50 + 12) * Math.PI / 180));
  expect((shader.uniforms.forgeSetRock.value as { getHex(): number }[])[0].getHex()).toBe(0xb0502a);
  expect(b.regions.at(0, 0)[0]).toBeCloseTo(1);
  b.apply(layout({ ...studio(), surface: "natural", paint: original }));
  expect(shader.uniforms.forgeRegionOn.value).toBe(false);
});

it("works out one ground where a set covers fully, and two only at its edge", () => {
  const shader = { uniforms: {}, vertexShader: "", fragmentShader: "#include <map_fragment>\n#include <color_fragment>\n#include <alphamap_fragment>" };
  groundMaterial().onBeforeCompile(shader as never, {} as never);
  const text = shader.fragmentShader, layerings = [...text.matchAll(/float slope=1\.-smoothstep\(forgeSlopes/g)].map((m) => m.index);
  expect(layerings).toHaveLength(2);
  const second = text.indexOf("if(regionW>.004&&!regionFull){");
  expect(layerings[0]).toBeLessThan(second);
  expect(layerings[1]).toBeGreaterThan(second);
  // Every number the ground is made from comes from the set in the first one, or it would be a mix of two grounds.
  for (const name of ["Slopes", "Kinds", "Climate", "Bedrock", "Sediment", "Carpet", "Grass", "Rock", "Soil", "Bedding", "Edges"])
    expect(text.slice(0, layerings[0]), name).toMatch(new RegExp(`forge${name}=regionFull\\?`));
});

it("makes, edits, paints and removes a set from Ground layers", async () => {
  const actions = new Map<string, UiAction>();
  const blockout = { state: layout({ ...studio(), paint: original }) as Studio, tool: null as string | null, layer: "grass", regionSet: 1,
    road: { surface: "asphalt" as const, line: "Dashed" as const, walk: 0 }, roadRadius: 2500 };
  const modes: unknown[] = [];
  const f = { blockout, panel: "nature", materialsOpen: false, inXR: false, openInspector() {}, wrist: { open() {} },
    setMode: (...a: unknown[]) => { modes.push(a); blockout.tool = a[1] as string; } } as unknown as Forge;
  const env = appearance(f, (a) => actions.set(a.id, a), async (change) => {
    const copy = structuredClone(blockout.state);
    change(copy);
    blockout.state = layout(copy);
  }, () => {});
  env.materials();
  const row = (id: string) => actions.get(id)!;
  env.openGround(0, "Paint tool");
  expect(row("fg-mat-channel-ground").on?.()).toBe(true);
  expect(row("fg-mat-ground-set-1").hidden?.()).toBe(true);
  await row("fg-mat-ground-new").act();
  expect(blockout.state.paint?.regions).toEqual([{ name: "Set 1" }]);
  expect(row("fg-mat-ground-set-1").on?.()).toBe(true);
  await row("fg-mat-ground-angle").act("28");
  await row("fg-mat-ground-rock").act("#a04020");
  await row("fg-mat-ground-name").act("Canyon");
  expect(blockout.state.paint?.regions?.[0]).toEqual({ name: "Canyon", angle: 28, rock: 0xa04020 });
  expect(blockout.state.paint?.angle).toBeUndefined(); // the world's own rules are unchanged
  expect(blockout.state.surface).toBe("natural");
  await row("fg-mat-ground-paint").act();
  expect(blockout.layer).toBe("region");
  expect(blockout.regionSet).toBe(1);
  expect(f.panel).toBe("nature");
  blockout.state = layout({ ...blockout.state, paint: { ...blockout.state.paint!, regions: [...blockout.state.paint!.regions!, { name: "Ridge" }] },
    marks: [stroke(1), stroke(2), stroke(0)] });
  env.openGround(1, "Paint tool");
  await row("fg-mat-ground-remove").act();
  expect(blockout.state.paint?.regions).toEqual([{ name: "Ridge" }]);
  expect(blockout.state.marks?.map((m) => m.set)).toEqual([0, 1, 0]);
});
