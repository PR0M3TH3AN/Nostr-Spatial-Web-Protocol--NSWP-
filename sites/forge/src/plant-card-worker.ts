import { oakNear, template, treeNear } from "./planting.js";
import { grassBlades } from "./grass.js";
import { evergreenAtlas } from "./evergreen.js";
import { oakAtlas } from "./oak.js";
import { takePictures, type Leaf, type Shade } from "./plant-card.js";
import type { Growth } from "./growth.js";
import { isGrown, isLow, tallness, type Species } from "./flora.js";
import { clumps } from "./clump-recipe.js";
import { painted, type LeafPicture } from "./leaf-pictures.js";
import { frondAtlas, recipes } from "./plant-recipe.js";

export type CardAsk = { key: string; kind: Species; form?: Growth; tile: number; above?: number; /** Grass in blades (grass.ts), as it stands in the world. */ blades?: boolean };
const leaves = new Map<string, Leaf>();
/** The cut-out leaves the near plant is drawn with. A plant painted in plain colours has none. */
function leaf(kind: Species, form?: Growth): Leaf | undefined {
  const make = isGrown(kind) ? frondAtlas : kind === "pine" ? evergreenAtlas : form?.style === 3 ? oakAtlas : undefined;
  if (!make) return;
  if (!leaves.has(kind)) { const { data, width, height } = make().image as unknown as { data: Uint8Array; width: number; height: number }; leaves.set(kind, { data, width, height, cut: kind === "pine" ? 0.43 : 0.44 }); }
  return leaves.get(kind);
}
// Set side by side with the near plants under the same light, at noon and under cloud. The light that comes up from the
// ground reaches the undersides of broad leaves too.
const broad: Shade = { under: 0.35, fall: 1.2 }, needled: Shade = { under: 0.42, fall: 1 }, frond: Shade = { under: 0.45, fall: 1 };
/** Grows the near plant and takes its pictures. */
export function pictures({ kind, form, blades }: Omit<CardAsk, "key" | "tile">, tile?: number, above?: number) {
  if (blades) {
    const g = grassBlades(form, 2, false), tint = [0.34, 0.5, 0.2], color = Float32Array.from(g.getAttribute("color").array, (v, i) => v * tint[i % 3]!);
    return takePictures({ position: g.getAttribute("position").array, color, index: g.index!.array }, undefined, tile, { under: 0.7, fall: 1, light: 1.25 }, above);
  }
  const g = template(kind, form, 2);
  return takePictures({ position: g.getAttribute("position").array, color: g.getAttribute("color").array, uv: g.getAttribute("uv")?.array, index: g.index!.array }, leaf(kind, form), tile, isGrown(kind) ? { ...frond, light: ({ ...recipes, ...clumps } as Record<string, { far: number } | undefined>)[kind]?.far } : kind === "pine" ? needled : form?.style === 3 ? broad : undefined, above, kind === "oak" ? oakNear : isLow(kind) ? undefined : treeNear * tallness(kind), !isLow(kind), isLow(kind));
}
if (typeof document === "undefined" && typeof self !== "undefined") self.onmessage = ({ data }: MessageEvent<CardAsk | { paint: LeafPicture }>) => {
  if ("paint" in data) {
    const picture = painted(data.paint);
    return (self as unknown as Worker).postMessage({ name: data.paint, picture }, [...new Set([picture.data, ...picture.mipmaps.map((m) => m.data)].map((d) => d.buffer))]);
  }
  const card = pictures(data, data.tile, data.above);
  (self as unknown as Worker).postMessage({ key: data.key, card }, [card.data.buffer]);
};
