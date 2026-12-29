import { hasWinter } from "./bare-controls.js";
import { garden, growth, type Garden,type Growth } from "./growth.js";
import { isSlot,plants,trees,type Slot } from "./tree-slots.js";
import { readSow,type Sow } from "./sown.js";

export const plantFile=(kind:Slot,form:Growth)=>({v:1,type:"plant",layer:kind.startsWith("tree")?"tree":"plant",form:growth(form,kind)});
/** Worlds with winter trees are read here, but this Forge makes none yet, not from a file either. */
function readOnly(f:Growth){
  if(hasWinter(f))throw Error("This design comes with a newer Forge.");
  return f;
}
function parse(text:string,type:"plant"|"wood"){
  if(text.length>524288)throw Error("Choose a smaller plant file.");
  const input=JSON.parse(text);
  if(input?.v!==1||input.type!==type)throw Error("Choose a Forge "+type+" file.");
  return input;
}
export function openPlant(text:string,kind:Slot){
  const input=parse(text,"plant");
  if(input.layer!==(kind.startsWith("tree")?"tree":"plant"))throw Error("Switch between trees and ground cover first.");
  return readOnly(growth(input.form,kind));
}

export function woodFile(source:Garden, mix:Sow){
  const designs:Garden={};
  const {without,...sow}=readSow(mix);
  for(const [k] of sow.plants)if(isSlot(k))designs[k]=growth(source[k]??{},k);
  return {v:1,type:"wood",designs,sow};
}

// Remap to free slots on import. Never overwrite a shared design, and never
// carry over holes left by individual removals at the previous planting site.
export function openWood(text:string,current:Garden){
  const file=parse(text,"wood");
  const from=garden(file.designs), next={...current};
  const {without,...sow}=readSow(file.sow);
  const used=new Set<Slot>();
  for(const entry of sow.plants){
    const k=entry[0];
    if(!isSlot(k))continue;
    const form=from[k];
    if(!form)throw Error("Missing plant design.");
    readOnly(form);
    const layer=k.startsWith("tree")?trees:plants;
    const json=JSON.stringify(form);
    const dest=layer.find(x=>!used.has(x)&&JSON.stringify(next[x])===json) ??
      layer.find(x=>!next[x]);
    if(!dest)throw Error("This mix needs more free designs.");
    used.add(dest);
    next[dest]=form;
    entry[0]=dest;
  }
  return {next,sow};
}
export function download(name:string,blob:Blob){
  const link=document.createElement("a");
  link.download=name;
  link.href=URL.createObjectURL(blob);
  try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
}
export function saveDesign(name:string,value:unknown){
  download(name+".json",new Blob([JSON.stringify(value)],{type:"application/json"}));
}
