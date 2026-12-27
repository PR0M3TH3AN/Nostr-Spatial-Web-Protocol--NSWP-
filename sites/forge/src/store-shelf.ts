import { furnitureModels, type Furniture } from "./furniture-models.js";
import { furnitureTitle } from "./furniture-labels.js";
import type { Model } from "./studio-model.js";
import { assetId, putModel, type Asset } from "./studio-assets.js";

export const categories = ["All", "Furniture", "Lighting", "Props"] as const;
export type Category = typeof categories[number];
export const full = "Too much for this room. Remove something, or choose a lighter one.";

// Local selection, no relay, external pictures, imitation signatures or scripts.
// Give the first row a mix of silhouettes. Keep matching local and predictable.
const words = {
  chair:"cabin seat dining", bar:"tavern pub counter", lamp:"cabin oil flame", barrel:"tavern cask",
  table:"cabin dining", bed:"cabin sleeping blanket", rug:"cabin runner", stove:"cabin fireplace",
  stool:"tavern seat", lantern:"tavern sconce", trestle:"tavern dining", bench:"tavern seat",
  bottles:"tavern wine drinks", tankard:"tavern cup beer", sign:"tavern pub cup", chandelier:"tavern candles",
  bottle:"tavern wine drink", bookshelf:"cabin books", mug:"cabin cup", firewood:"cabin logs",
  clock:"cabin wall", picture:"cabin art lake", coat:"cabin jacket hook", trunk:"cabin chest storage",
  desk:"bunker office", locker:"bunker storage", bunk:"bunker beds sleeping", crate:"bunker box",
  radio:"bunker communications", cart:"village wagon", well:"village water", gate:"village fence", fence:"village",
  armchair:"cabin seat cushion", sack:"grain flour market", loaf:"bread board kitchen",
  signpost:"village directions road", streetlamp:"village street lamp", stall:"village market fruit",
  bucket:"village pail water", ladder:"village climbing", woodpile:"village firewood logs shelter",
} satisfies Record<Furniture,string>;
// The local build records this beside the picture. Opening the shelf on a
// headset must not replay every recipe and check thousands of mesh edits.
type Index = Record<Furniture,{hash:string; finishes:string[]}>;
declare const __storeIndex: Index;
export function describe(model:Model) {
  return {hash:assetId(model), finishes:[...new Set(model.parts.map(p=>p.finish))]};
}
export function shelf() {
  return (Object.keys(words) as Furniture[]).map(id=>{
    const {hash,finishes}=typeof __storeIndex==="undefined" ? describe(furnitureModels[id]()) : __storeIndex[id];
    const title=furnitureTitle(hash);
    if(!title) throw Error("Missing Studio label for "+id);
    const category:Category = ["lantern","lamp","chandelier","streetlamp"].includes(id)?"Lighting":
      ["chair","bar","table","bed","stool","trestle","bench","bookshelf","trunk","desk","locker","bunk","armchair"].includes(id)?"Furniture":"Props";
    const tags=[title,words[id],category,...finishes,"BitPortal",finishes.some(f=>f==="Walnut"||f==="Oak")?"wood":""].join(" ").toLowerCase();
    return {id,hash,title,category,tags,src:"./shelf/"+id+".png",load(){
      const model=furnitureModels[id]();
      if(assetId(model)!==hash)throw Error("The shelf picture needs refreshing.");
      return model;
    }};
  });
}
export type Entry = ReturnType<typeof shelf>[number];
export function matches(entries:Entry[], category:Category, query:string) {
  const terms=query.trim().toLowerCase().split(/\s+/);
  return entries.filter(e=>(category==="All"||e.category===category)&&terms.every(t=>e.tags.includes(t)));
}
export function fits(assets:Asset[]|undefined, model:Model) {
  // Leave the actual coordinate and support check to the placement tool.
  if((assets??[]).reduce((n,a)=>n+a.poses.length,0)>=64)return false;
  try {
    putModel(assets,model,{x:0,y:0,z:0,scale:100,yaw:0});
    return true;
  } catch { return false; }
}
