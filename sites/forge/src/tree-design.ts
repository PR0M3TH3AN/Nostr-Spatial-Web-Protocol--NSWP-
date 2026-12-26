import library from "./tree-library.json" with { type: "json" };
import type { Growth } from "./growth.js";
import type { Species } from "./flora.js";

// Slot keys, row numbers and variants are persistent. Updates may only append.
// Keep a bounded palette even when an entire district is sown.
export const trees = ["treeA","treeB","treeC","treeD","treeE","treeF","treeG","treeH"] as const;
export const plants = ["plantA","plantB","plantC","plantD","plantE","plantF"] as const;
export const slots = [...trees,...plants] as const;
export type Slot = typeof slots[number];
export const isSlot = (kind:string):kind is Slot => (slots as readonly string[]).includes(kind);
export const models = library.rows as [string,string,number,number][];
export const variants = (id:number) => library.variants[models[id][3]];
export const idOf = (kind:string, f?:Growth) => f?.model ?? (kind.startsWith("tree") ? 0 : 101);
export const title = (kind:string, f?:Growth) => models[idOf(kind,f)][0];
export const controls = {
  model:[0,models.length-1,-1], variant:[0,13,0], yaw:[0,359,0],
  limbs:[1,20,0], divisions:[1,6,0], startAt:[2,85,0], lift:[0,150,-1],
  bendBy:[0,200,-1], girth:[25,200,100], flare:[0,250,-1], cut:[0,100,0],
  foliage:[0,100,100], blade:[30,200,100], autumn:[0,100,0],
  hang:[0,200,-1], rough:[0,200,-1], noise:[0,200,-1],
  barkHue:[-180,180,0], bloom:[0,80,-1], bloomSize:[30,200,100],
  curl:[-40,45,-41], fold:[-45,65,-46], tilt:[-100,100,-101],
} as const;
export type Extra = keyof typeof controls;
export function checkSlot(kind:Species,form:Growth) {
  if(!isSlot(kind))return;
  const id=idOf(kind,form);
  if((models[id][1]==="tree")!==kind.startsWith("tree") || !variants(id)[form.variant??0])
    throw Error("Choose a matching plant and growth stage.");
}
