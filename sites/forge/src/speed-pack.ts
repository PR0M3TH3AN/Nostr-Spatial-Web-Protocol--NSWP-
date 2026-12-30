// Called only by quest-rooms.mjs while building the tour, never by the browser.
import { cage } from "./studio-cage.js";
import { guardDressing } from "./guard-dressing.js";
import { checked } from "./library.js";
import type { GuardDisplay } from "./speed-exhibit.js";
import type { Recipe } from "./voxel/recipe.js";

export function packGuard(source:Recipe, rifle:string):GuardDisplay {
  const room=checked(source);
  const assets=guardDressing(rifle)(room.studio!.models!);
  const cages:GuardDisplay["cages"]=[];
  assets.forEach((a,i)=>a.model.parts.forEach((p,j)=>{
    if (p.edits) cages.push([i,j,cage(p.shape,p.edits)]);
  }));
  const recipe=checked({...room,studio:{...room.studio,models:undefined}});
  return {recipe,assets,cages};
}
