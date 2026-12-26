import type {Card} from "./plant-card.js";

declare const __treeStart:{name:string;keys:string[]}|null;
const pack=typeof __treeStart==="undefined"?null:__treeStart;
let loading:Promise<Map<string,Card>>|undefined;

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
