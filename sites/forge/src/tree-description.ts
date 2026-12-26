// @ts-expect-error Pinned JavaScript inference engine.
import { loadEncoder } from "../vendor/tree-gen/editor/tree-prompt/encoder.js";
// @ts-expect-error Pinned JavaScript inference engine.
import { describeTree } from "../vendor/tree-gen/editor/tree-prompt/recipe.js";
import { growth,growthRanges,type Growth } from "./growth.js";
import { designHeight,models,variants } from "./tree-design.js";

const tree=(name:string)=>models.findIndex(([s,f])=>s===name&&f==="tree");
// Save only the supported, bounded authoring controls. No prompt, weights,
// procedural output, arbitrary upstream recipe or floating-point settings.
export function propose(text:string,bytes:Uint8Array):Growth{
  if(!text.trim()||text.length>256)throw Error("Use a short description.");
  const {recipe:r,patch:p={}}=describeTree(text,loadEncoder(bytes));
  const model=tree(r.species);
  if(model<0)throw Error("Try another tree name.");
  const form:Growth={model,height:designHeight(model)};
  if(r.barkSource)form.barkFrom=tree(r.barkSource);
  if(r.leafSource)form.leafFrom=tree(r.leafSource);
  const variant=variants(model).indexOf(r.habit);
  if(variant>=0)form.variant=variant;
  const controls={
    height:p.height*10,seed:p.seed,limbs:p.branches,divisions:p.forks,
    spread:p.spread*100,bendBy:p.bend*100,lean:p.lean*100,flare:p.flare*100,
    startAt:p.start*100,lift:p.lift*100,hang:p.droop*100,rough:p.irregularity*100,
    foliage:p.density*100,autumn:p.autumn*100,roots:p.surfaceRoots*100,years:p.growth?.age
  };
  for(const k of Object.keys(controls) as (keyof typeof controls)[]){
    const value=controls[k],[lo,hi]=growthRanges[k];
    if(Number.isFinite(value))form[k]=Math.min(hi,Math.max(lo,Math.round(value)));
  }
  return growth(form,"treeA");
}
