import { furnished } from "./cut-examples.js";
import { furnitureModels, type Furniture } from "./furniture-models.js";
import { putModel } from "./studio-assets.js";
import { normalize } from "./voxel/recipe.js";

// These are ordinary pinned Studio copies, including the second chair.
// Furniture is independent of the wall-mounted fittings and their budget.
export async function furnishedExample(place: "cabin" | "bunker" | "shelf") {
  const cabin = place !== "bunker";
  const source = cabin ? (await import("./lakeside.js")).lakeside() : (await import("./bunker.js")).bunker(true);
  const recipe = furnished(source, cabin ? "cabin" : "bunker");
  const s = recipe.studio!;
  function put(name: Furniture, x: number, z: number, yaw: number, liftMm = 0) {
    s.models = putModel(s.models, furnitureModels[name](), {
      x, y: s.blocks[0].y, z, yaw, scale: 100, ...(liftMm ? { liftMm } : name === "rug" ? {} : { solid: 1 }),
    }, true);
  }
  if (place === "shelf") {
    // The other layouts already reach either the draw or version limit.
    // Keep a complete second arrangement with the pieces at their real heights.
    put("table", -2450, -2910, 0);
    put("stove", -4210, -1230, 90);
    put("rug", -1920, -1430, 0);
    put("clock", -3420, -226, 180, 1510);
    put("picture", 4780, -2550, 270, 1300);
    put("firewood", -4440, -2110, 90);
    put("coat", -580, -312, 180, 1040);
    put("mug", -1990, -2780, 350, 750);
    s.lights[0].power = 15;
    s.lights[1].power = 16;
  } else if (cabin) {
    // Keep the approach from the door to the study clear on the right.
    put("table", -2450, -2910, 0);
    put("chair", -2210, -2130, 192);
    put("chair", -3590, -3000, 77);
    put("lamp", -2850, -2950, 18, 750);
    put("stove", -4210, -1230, 90);
    put("bed", 2950, -4040, 0);
    put("bookshelf", 4540, -2080, 270);
    put("trunk", 2980, -660, 180);
    // One of the room's normal lights, independent of the model.
    s.lights[0].power = 15;
    s.lights.push({ x: -2850, y: 1140, z: -2950, power: 1, color: 0xffaf54, range: 950 });
  } else {
    // Reserve five of the eight versions in this example. Drop the water
    // overlays, pipe runs, lab benches and tanks with their matching bounds.
    const omitted = new Set(["Water", "Puddle", "Main", "Top", "Foot"]);
    const cleared = new Set(["6900,6000"]);
    s.models = s.models!.filter(a => {
      if (!omitted.has(a.model.parts[0].name)) return true;
      for (const p of a.poses) cleared.add([p.x,p.z].join());
      return false;
    });
    const removed = (p: {x:number; z:number}) => cleared.has([p.x,p.z].join());
    for (const asset of s.models) asset.poses = asset.poses.filter(p => !removed(p));
    s.zones = s.zones!.filter(z => z.kind !== "boundary" || !removed(z));
    // Trade the guard room's wall light for a hanging tube over the desk.
    const guard = s.blocks[1];
    guard.placed = guard.placed?.filter(p => p.kind !== "lamp");
    const tube = s.models.find(a => a.model.parts[0].name === "Housing")!;
    tube.poses.push({ x: 6240, y: 0, z: 6070, yaw: 90, scale: 200, liftMm: 2708 });
    s.lights.push({ x: 6000, y: 1950, z: 6040, power: 25, color: 0xffeed5, range: 7800 });
    // Make space to pull the drawers out past the old blockout counter.
    s.blocks = s.blocks.filter(b => !(b.x === 5200 && b.z === 4900 && b.h === 1050));
    put("desk", 6700, 6360, 270);
    put("locker", 6780, 4930, 270);
    put("bunk", 4370, 4870, 0);
    put("radio", 6720, 6660, 270, 760);
    put("crate", 3880, 7260, 180);
  }
  return normalize(recipe);
}
