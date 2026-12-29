import type { LayerView } from "./layers-ground.js";
import type { Recipe } from "./voxel/recipe.js";

// The old layout can have terrain-relative signs, lights and paint.
// Resolve a held height only in the drawing. Their soil bindings and the
// complete watercourses stay in the maker's copy for Undo and editing.
export function drawingRecipe(view: Pick<LayerView,"world"|"held"|"reaches">): Recipe {
  const {world,held,reaches}=view;
  if (!world.studio || (!held.size && !reaches.size)) return world;
  const studio={...world.studio};
  if (reaches.size) studio.marks=studio.marks?.map((m,i)=>{
    const reach=reaches.get(i);
    if (!reach) return m;
    const {followBank,...rest}=m;
    return {...rest,points:m.points.slice(reach.start,reach.end)};
  });
  if (held.size) {
    studio.lights=studio.lights.map((p,i)=>{
      const y=held.get("light:"+i);
      if (y===undefined) return p;
      const {aboveSoil,...rest}=p;
      return {...rest,y};
    });
    if (studio.signs) studio.signs=studio.signs.map((p,i)=>{
      const y=held.get("sign:"+i);
      if (y===undefined) return p;
      const {soil,...rest}=p;
      return {...rest,y};
    });
    if (studio.decals) studio.decals=studio.decals.map((p,i)=>{
      const y=held.get("decal:"+i);
      if (y===undefined) return p;
      const {soil,...rest}=p;
      return {...rest,y};
    });
  }
  return {...world,studio};
}
