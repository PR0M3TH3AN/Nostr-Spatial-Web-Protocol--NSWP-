import { checkWinter,winterControls } from "./bare-controls.js";
import type { Growth } from "./growth.js";
import type { Species } from "./flora.js";

// Slot keys, row numbers and variants are persistent. Updates may only append.
// Keep a bounded palette even when an entire district is sown.
export const trees = ["treeA","treeB","treeC","treeD","treeE","treeF","treeG","treeH","treeI","treeJ","treeK","treeL","treeM","treeN","treeO","treeP","treeQ","treeR","treeS","treeT","treeU","treeV","treeW","treeX","treeY","treeZ"] as const;
export const plants = ["plantA","plantB","plantC","plantD","plantE","plantF","plantG","plantH","plantI","plantJ","plantK","plantL","plantM","plantN","plantO","plantP","plantQ","plantR","plantS","plantT","plantU","plantV","plantW","plantX","plantY","plantZ"] as const;
export const slots = [...trees,...plants] as const;
export type Slot = typeof slots[number];
const slotSet = new Set<string>(slots);
export const isSlot = (kind:string):kind is Slot => slotSet.has(kind);
// Ordinals stay stable across upstream updates. Zero always means the native design.
export const finishes={
  barkType:["native","furrowed","paper","plate","mottled","ringed","fine","rainbow","ironbark","stringybark","box","block","diamond","cork","shaggy","ribbon","scroll","smooth","lenticel","satin","spotted","scribbly","lace","scaly","fibrous","reticulate"],
  leafForm:["native","ellipse","ovate","obovate","lance","strap","oblong","diamond","triangle","pointed","elm","chestnut","cordate","fiddle","mitten","lobed","bilobed","spoon"],
  margin:["native","entire","serrate","double","scalloped","spiny","wavy"],
  venation:["native","pinnate","palmate","parallel","arcuate","marginal","forked"],
  arrangement:["native","alternate","opposite","whorled","spiral"],
  organ:["native","none","flower","fruit","cone"],
} as const;
export const axes = ["a","b","c"] as const;
export const limbSettings = {
  span:[0,85,0], at:[5,95,55], angle:[0,359,0], rise:[-50,65,10], arch:[-25,25,0], width:[20,200,100], shoots:[0,8,4]
} as const;
export type LimbKey=`${typeof axes[number]}${keyof typeof limbSettings}`;
const limbRanges=Object.fromEntries(axes.flatMap(k=>Object.entries(limbSettings).map(([name,range])=>[k+name,range]))) as
  Record<LimbKey,readonly [number,number,number]>;
export const sites={
  soil:["loam","sand","clay","peat","rocky"],
  terrain:["level","slope","ridge","valley"],
  host:["Mixed","Orchids","Bromeliads","Moss"]
} as const;
export const treeControls={
  barkFrom:[0,2057,-1],leafFrom:[0,2057,-1],
  years:[0,500,0],soil:[0,4,0],terrain:[0,3,0],water:[0,80,24],sunlight:[0,100,85],
  fertility:[0,100,80],sunAngle:[0,359,30],wind:[0,100,15],
  slope:[0,60,0],heading:[0,359,0],exposure:[0,100,72],rootReach:[30,250,100],branching:[0,100,65],
  stubs:[0,100,0],stubLength:[0,100,35],host:[0,3,0],epiphytes:[0,100,0],hostScale:[25,300,100],
} as const;
export const controls = {
  ...winterControls, whorled:[0,1,0],
  ...treeControls,
  day:[0,365,0],
  ...limbRanges,
  barkType:[0,25,0],leafForm:[0,17,0],margin:[0,6,0],venation:[0,6,0],arrangement:[0,4,0],organ:[0,4,0],
  scars:[0,100,-1],lichen:[0,100,-1],grain:[-50,50,-51],grooves:[0,200,-1],peel:[0,100,-1],
  cup:[-45,55,-46],age:[0,100,-1],spacing:[55,180,-1],teeth:[0,42,-1],
  rule:[1,1,1], model:[0,2057,-1], variant:[0,13,0], yaw:[0,359,0],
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
  checkWinter(kind.startsWith("tree"),form);
  const id=form.model??(kind.startsWith("tree")?0:101), family=index[id];
  for(const donor of [form.barkFrom,form.leafFrom]){
    if(donor!==undefined && !(index[donor]>16))throw Error("Choose a tree as the texture source.");
  }
  if(!family || (family>16)!==kind.startsWith("tree") || (form.variant??0)>=(family&15))
    throw Error("Choose a matching plant and growth stage.");
}
// Rule 1 is implicit. Each model needs only its layer and stage count here.
// Keep this table small so terrain workers never load two thousand species names.
import index from "./tree-index.json" with { type: "json" };
