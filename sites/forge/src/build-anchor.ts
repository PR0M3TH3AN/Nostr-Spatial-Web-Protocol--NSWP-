import { lineUp,onFace,worldBasis } from "./voxel/skins.js";
import type { Block,Studio } from "./voxel/studio.js";

export type Anchor = "piece" | "world";
// Pull already settles an unmoved edge in voxel/skins.ts. A rigid move normally carries
// face coordinates along. World lock instead preserves the pattern at a fixed datum.
// Upright faces keep their courses level as their horizontal axis swings around.
export function anchorRoom(before:Block, after:Block, anchor:Anchor):Block {
  if(anchor==="piece" || !before.skins || !after.skins || before.type!=="room" || after.type!=="room")return after;
  if(before.sketch?.points.length!==after.sketch?.points.length)return after;
  if(before.x===after.x&&before.y===after.y&&before.z===after.z&&before.h===after.h&&
     JSON.stringify(before.frame)===JSON.stringify(after.frame)&&JSON.stringify(before.sketch)===JSON.stringify(after.sketch))return after;
  // Quantize absolute orientations before subtracting. Otherwise the
  // rounded steps of a closed turn can add up to a nonzero rotation.
  const delta=Math.round((after.frame?.angle??0)/100)-Math.round((before.frame?.angle??0)/100);
  // Connected rooms turn around one pivot. A point per room would pull their
  // patterns apart by the part of a degree a placing can't hold.
  const pivot=after.frame??before.frame??before;
  const fixed:[number,number,number]=[pivot.x,before.y,pivot.z];
  return {...after,skins:after.skins.map(k=>{
    const old=before.skins!.find(p=>p.on===k.on&&p.side===k.side);
    if(!old)return k;
    const a=worldBasis(before,k.on,k.side),b=worldBasis(after,k.on,k.side);
    const angle=k.on==="floor"?delta:k.on==="ceiling"?-delta:0;
    const {x,y,turn,scale,...surface}=k;
    return {...surface,...lineUp(old,onFace(a,fixed),onFace(b,fixed),angle)};
  })};
}
// Only for transforms, where order and face identity are unchanged. Never run on
// undo, recipe reads, deletion, painting or changes of topology.
export function anchorTransform(from:Studio,to:Studio,anchor:Anchor){
  if(anchor==="world"&&from.blocks.length===to.blocks.length)
    to.blocks.forEach((b,i)=>{if(b.skins)to.blocks[i]=anchorRoom(from.blocks[i],b,anchor)});
  return to;
}
