import { furnished } from "./cut-examples.js";
import { furnitureModels, type Furniture } from "./furniture-models.js";
import { putModel } from "./studio-assets.js";
import { normalize } from "./voxel/recipe.js";

// These are ordinary pinned Studio copies, including the second chair.
// Furniture is independent of the wall-mounted fittings and their budget.
export async function furnishedExample(place: "cabin" | "bunker") {
  const cabin = place === "cabin";
  const source = cabin ? (await import("./lakeside.js")).lakeside() : (await import("./bunker.js")).bunker(true);
  const recipe = furnished(source, place);
  const s = recipe.studio!;
  function put(name: Furniture, x: number, z: number, yaw: number, liftMm = 0) {
    s.models = putModel(s.models, furnitureModels[name](), {
      x, y: s.blocks[0].y, z, yaw, scale: 100, ...(liftMm ? { liftMm } : { solid: 1 }),
    });
  }
  if (cabin) {
    // Keep the approach from the door to the study clear on the right.
    put("table", -2450, -2910, 0);
    put("chair", -2210, -2130, 192);
    put("chair", -3590, -3000, 77);
    put("lamp", -2850, -2950, 18, 750);
    put("stove", -4210, -1230, 90);
  } else {
    // The full bunker uses all eight versions. Trade the decorative water
    // overlays for furniture here only. The sea and its collision stay put.
    s.models = s.models!.filter(a => !["Water", "Puddle"].includes(a.model.parts[0].name));
    const oldDesk = (p: {x:number; z:number}) => p.x === 6900 && p.z === 6000;
    for (const asset of s.models) asset.poses = asset.poses.filter(p => !oldDesk(p));
    s.zones = s.zones!.filter(z => z.kind !== "boundary" || !oldDesk(z));
    // Make space to pull the drawers out past the old blockout counter.
    s.blocks = s.blocks.filter(b => !(b.x === 5200 && b.z === 4900 && b.h === 1050));
    put("desk", 6700, 6360, 270);
    put("locker", 6780, 4930, 270);
  }
  return normalize(recipe);
}
