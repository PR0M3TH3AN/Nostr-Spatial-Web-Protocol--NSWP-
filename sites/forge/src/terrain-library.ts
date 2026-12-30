import { mineralColors } from "./geology.js";
import type { Slot } from "./environment.js";

/**
 * Every material the terrain editor offers. Add an entry here and it appears in the picker, saves by its `id` and draws,
 * with nothing else to change. Never rename an `id`: saved worlds keep it. A world that uses an `id` an older Forge
 * doesn't know needs a new world format (voxel/recipe.ts), like any other new thing.
 *
 * A material is a colour and a `grain`: how the ground's own noise lightens and darkens it. All of it comes from the three
 * noise reads the ground makes anyway, so one more material costs no texture read. `slot` ties a layer to one of the
 * world's own materials instead, with the texture and bumps the material editor gave it.
 */
export type GroundMaterial = {
  id: string;
  name: string;
  group: (typeof materialGroups)[number];
  color: number;
  grain: Grain;
  slot?: Slot;
};
export const materialGroups = ["Grass and growth", "Rock", "Soil and rubble", "Sand", "Snow and ice", "This world's own"] as const;

/**
 * How the ground's noise shades a material: a base and the share of each pattern, `bump` for how much it stands out in
 * the light up close. The names are the patterns weathering.ts works out once for each pixel.
 */
export type Grain = Partial<Record<(typeof patterns)[number], number>> & { base: number; bump: number };
export const patterns = ["turf", "grit", "chip", "grain", "ridges", "beds", "cracks", "ripples", "bed"] as const;

export const grains = {
  turf: { base: 0.42, turf: 0.7, grit: 0.38, grain: 0.05, bump: 0.15 },
  gravel: { base: 0.72, chip: 0.55, grain: 0.42, bump: 0.6 },
  clay: { base: 0.76, turf: 0.34, cracks: 0.16, bump: 0.35 },
  mud: { base: 0.73, turf: 0.36, bump: 0.2 },
  soil: { base: 0.44, grit: 0.65, bed: 0.38, bump: 0.3 },
  sand: { base: 0.7, grit: 0.4, turf: 0.17, bump: 0.05 },
  ripples: { base: 0.7, grit: 0.4, turf: 0.17, ripples: 1, bump: 0.05 },
  granite: { base: 0.72, chip: 0.3, grain: 0.33, ridges: 0.19, bump: 1 },
  limestone: { base: 0.92, beds: 0.14, grain: 0.14, bed: 0.19, bump: 1 },
  sandstone: { base: 0.8, beds: 0.24, bed: 0.16, grain: 0.25, bump: 1 },
  slate: { base: 0.49, cracks: 0.65, ridges: 0.32, grain: 0.2, bump: 1 },
  basalt: { base: 0.58, chip: 0.46, cracks: 0.25, grain: 0.23, bump: 1 },
  volcanic: { base: 0.42, grit: 1, grain: 0.34, bump: 1 },
  /** The rock of a world without a stone of its own. */
  rock: { base: 0.55, beds: 0.05, cracks: 0.26, bed: 0.3, grain: 0.32, turf: 0.12, bump: 1 },
  snow: { base: 0.82, turf: 0.32, bump: 0 },
  ice: { base: 0.77, cracks: 0.32, chip: 0.24, bump: 0.3 },
} satisfies Record<string, Grain>;

const m = mineralColors;
export const groundMaterials: readonly GroundMaterial[] = [
  { id: "meadow", name: "Meadow", group: "Grass and growth", color: m.meadow, grain: grains.turf },
  { id: "moss", name: "Moss", group: "Grass and growth", color: m.moss, grain: grains.turf },
  { id: "lichen", name: "Lichen", group: "Grass and growth", color: m.lichen, grain: grains.turf },
  { id: "straw", name: "Dry grass", group: "Grass and growth", color: 0xb09a62, grain: grains.turf },
  { id: "granite", name: "Granite", group: "Rock", color: m.granite, grain: grains.granite },
  { id: "limestone", name: "Limestone", group: "Rock", color: m.limestone, grain: grains.limestone },
  { id: "sandstone", name: "Sandstone", group: "Rock", color: m.sandstone, grain: grains.sandstone },
  { id: "slate", name: "Slate", group: "Rock", color: m.slate, grain: grains.slate },
  { id: "basalt", name: "Basalt", group: "Rock", color: m.basalt, grain: grains.basalt },
  { id: "volcanic", name: "Volcanic rock", group: "Rock", color: m.volcanic, grain: grains.volcanic },
  { id: "mossrock", name: "Mossy rock", group: "Rock", color: 0x606b48, grain: grains.granite },
  { id: "humus", name: "Dark soil", group: "Soil and rubble", color: m.humus, grain: grains.mud },
  { id: "mud", name: "Mud", group: "Soil and rubble", color: m.mud, grain: grains.mud },
  { id: "cracked", name: "Cracked mud", group: "Soil and rubble", color: 0x9c8769, grain: { base: 0.72, cracks: 0.55, turf: 0.2, bump: 0.5 } },
  { id: "needles", name: "Pine needles", group: "Soil and rubble", color: 0x6d4c30, grain: grains.soil },
  { id: "leaves", name: "Fallen leaves", group: "Soil and rubble", color: 0x7d5a38, grain: grains.soil },
  { id: "clay", name: "Clay", group: "Soil and rubble", color: m.clay, grain: grains.clay },
  { id: "gravel", name: "Gravel", group: "Soil and rubble", color: m.gravel, grain: grains.gravel },
  { id: "pebbles", name: "Pebbles", group: "Soil and rubble", color: 0x8d877c, grain: grains.gravel },
  { id: "talus", name: "Loose rock", group: "Soil and rubble", color: m.talus, grain: grains.gravel },
  { id: "sand", name: "Pale sand", group: "Sand", color: 0xcdbd9c, grain: grains.sand },
  { id: "desert", name: "Desert sand", group: "Sand", color: m.desert, grain: grains.sand },
  { id: "ripples", name: "Rippled sand", group: "Sand", color: m.ripples, grain: grains.ripples },
  { id: "snow", name: "Snow", group: "Snow and ice", color: m.snow, grain: grains.snow },
  { id: "ice", name: "Ice", group: "Snow and ice", color: m.ice, grain: grains.ice },
  ...(
    [
      ["world-grass", "World grass", "grass", grains.turf],
      ["world-soil", "World soil", "soil", grains.soil],
      ["world-rock", "World rock", "rock", grains.rock],
      ["world-sand", "World sand", "sand", grains.sand],
      ["world-accent", "Mineral paint", "accent", grains.gravel],
      ["world-dirt", "Dirt road", "dirt", grains.soil],
      ["world-gravel", "Gravel road", "gravel", grains.gravel],
      ["world-cobble", "Cobblestone", "cobble", grains.gravel],
    ] as const
  ).map(([id, name, slot, grain]) => ({ id, name, group: "This world's own" as const, color: 0x888888, grain, slot })),
];
const byId = new Map(groundMaterials.map((v) => [v.id, v]));
export const groundMaterialOf = (id: string) => byId.get(id);
