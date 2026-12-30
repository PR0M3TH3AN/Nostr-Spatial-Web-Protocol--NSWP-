import library from "./tree-library.json" with { type: "json" };
import type { Growth } from "./growth.js";
import { trees,plants,type Slot } from "./tree-slots.js";
import type { Sow } from "./sown.js";
export * from "./tree-slots.js";
export const models = library.rows as [string,string,number,number][];
export const variants = (id:number) => library.variants[models[id][3]];
export const idOf = (kind:string, f?:Growth) => f?.model ?? (kind.startsWith("tree") ? 0 : 101);
export const title = (kind:string, f?:Growth) => models[idOf(kind,f)][0];

// Templates fill only empty slots. A model with a hand-shaped form is never
// silently substituted or changed under a previously painted wood.
export const woods = {
  "Oak and bluebells":[[0,72],[1,28],[173,60],[392,40]],
  "Mountain pines":[[5,65],["pine",35],[113,76],[121,24]],
  "High meadow":[[113,45],[114,35],[213,20]],
  "Reed bank":[[142,30],[143,42],[192,28]],
  "Woodland floor":[[181,48],[148,30],[223,22]],
  "Stream bank":[[8,50],[2,30],[1,20],[142,60],[392,40]],
} as const;
export function woodDesigns(name:keyof typeof woods, garden:Partial<Record<Slot,Growth>>){
  const next={...garden}, mix:Sow["plants"]=[];
  for(const [model,weight] of woods[name]){
    if(typeof model==="string"){mix.push([model,weight]);continue;}
    const layer=models[model][1]==="tree"?trees:plants;
    const same=layer.find(k=>next[k] && idOf(k,next[k])===model);
    const slot=same??layer.find(k=>!next[k]);
    if(!slot)throw Error("No free designs for this mix. Choose an existing design instead.");
    next[slot]??=designForm(model);
    mix.push([slot,weight]);
  }
  return {next,mix};
}
export const designHeight=(id:number)=>Math.min(180,Math.max(30,Math.round(models[id][2]/(models[id][1]==="tree"?10:1))));
/**
 * A design as it comes from the shelf: as tall as its kind grows, and as wide as it is then. Height and width are both counted in percent of 10 m (a low
 * plant: 1 m), so a height alone would stretch a small tree, a fern or a daisy sideways, its trunk too.
 */
export const designForm=(model:number):Growth=>{
  const height=designHeight(model);
  return {model,height,...(height===100?{}:{spread:height})};
};
