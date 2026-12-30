import type {Card} from "./plant-card.js";

type Pack={name:string;keys:string[]};
declare const __treeStart:Pack|null;
declare const __plantStart:Pack&{packs:Record<string,string>}|null;
const pack=typeof __treeStart==="undefined"?null:__treeStart;
/** The designs that stand in for the oldest kinds (old-plants.ts), as the build made them ready. Nothing in a page without a build. */
export const plantStart=typeof __plantStart==="undefined"?null:__plantStart;
let loading:Promise<Map<string,Card>>|undefined, standing:Promise<Map<string,Card>>|undefined;
/** The far pictures of those designs, by name. Kept: nearly every world has them. Asked for again after a failure. */
export function standCards(){
  if(!plantStart)return;
  return standing??=read(plantStart.name).catch(()=>{standing=undefined;return new Map<string,Card>();});
}

// Only the exact, unedited designs in the preview mix have bundled cards.
// Other worlds never request the pack. Nothing here delays worker dispatch.
export function starterCards(keys:Set<string>){
  if(!pack || !pack.keys.some(k=>keys.has(k)))return;
  return loading??=read(pack.name).catch(()=>{
    // A missing preview must never prevent normal worker generation.
    return new Map<string,Card>();
  }).finally(()=>{loading=undefined;});
}

async function read(name:string){
  const response=await fetch(new URL(name,document.baseURI),{credentials:"omit"});
  if(!response.ok || !response.body)throw Error("No plant pictures");
  const stream=response.body.pipeThrough(new DecompressionStream("gzip"));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  let offset=bytes.indexOf(10);
  if(offset<0)throw Error("Missing picture index");
  const index:[string,Omit<Card,"data">][]=JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset++)));
  const cards=new Map<string,Card>();
  for(const [key,meta] of index){
    const end=offset+4*meta.width*meta.height;
    if(end>bytes.length)throw Error("Short picture");
    cards.set(key,{...meta,data:bytes.slice(offset,end)});
    offset=end;
  }
  return cards;
}
