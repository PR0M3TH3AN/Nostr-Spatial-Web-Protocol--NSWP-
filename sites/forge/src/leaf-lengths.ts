import table from "./leaf-lengths.json" with {type:"json"};

/**
 * True lengths in centimetres, by name: a middling grown leaf, which outside is anything from half to twice that. `leaf`: the blade of a simple leaf,
 * the whole of a divided one (ash, acacia, chestnut). `needle`: one needle or scale leaf.
 */
const read=(rows:Record<string,string[]>)=>new Map(Object.entries(rows).flatMap(([cm,names])=>names.map(n=>[n,Number(cm)] as const)));
const leaves=read(table.leaf),needles=read(table.needle);
export const hasLength=(species:string)=>leaves.has(species)||needles.has(species);
/**
 * How long, in metres, what the painter puts on a twig as one leaf is outside. For a conifer that is a small shoot with its needles: a pine's is three
 * needles long, and that of a fir, a spruce or a cypress about ten, though never under 18 cm or over 35.
 */
export function leafLength(species:string,pine=false):number {
  const needle=needles.get(species);
  if(needle!==undefined)return (pine?needle*3:Math.max(18,Math.min(35,needle*10)))/100;
  return (leaves.get(species)??10)/100;
}
