// Only the bundled guard exhibit needs large Studio models in the editor.
// Read-only scenery never enters a recipe, selection or save. The tour builder
// validates the originals and resolves their edits under its own limits.
import type { Asset } from "./studio-assets.js";
import type { Part } from "./studio-model.js";
import type { Cage } from "./studio-cage.js";
import type { Recipe } from "./voxel/recipe.js";

export type GuardDisplay={recipe:Recipe; assets:Asset[]; cages:[number,number,Cage][]};
export const displayCages=new WeakMap<Part,Cage>();
declare const __speedExhibit: string;

export async function readDisplay(bytes:ArrayBuffer, pin:string) {
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  if (Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")!==pin)
    throw Error("The guard room changed. Reopen Forge.");
  const {recipe,assets,cages}=JSON.parse(new TextDecoder().decode(bytes)) as GuardDisplay;
  const {checked}=await import("./library.js");
  const room=checked(recipe);
  for(const [i,j,cage] of cages) displayCages.set(assets[i].model.parts[j],cage);
  return {recipe:room,assets};
}
export async function speedExhibit(signal:AbortSignal) {
  const response=await fetch("/speed-guard.json",{signal,mode:"same-origin",credentials:"omit",redirect:"error"});
  if (!response.ok) throw Error("Couldn't open the guard room.");
  return readDisplay(await response.arrayBuffer(),__speedExhibit);
}
