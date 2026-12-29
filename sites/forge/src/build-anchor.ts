import { isFlat,lineUp,onFace,worldBasis } from "./voxel/skins.js";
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
  return {...after,skins:after.skins.map(k=>{
    const old=before.skins!.find(p=>p.on===k.on&&p.side===k.side);
    if(!old)return k;
    const a=worldBasis(before,k.on,k.side),b=worldBasis(after,k.on,k.side);
    const angle=isFlat(k.on)?Math.atan2(a.right[0]*b.up[0]+a.right[1]*b.up[2],a.right[0]*b.right[0]+a.right[1]*b.right[1])*180/Math.PI:0;
    const {x,y,turn,scale,...surface}=k;
    return {...surface,...lineUp(old,onFace(a,[0,0,0]),onFace(b,[0,0,0]),Math.round(angle))};
  })};
}
// Only for transforms, where order and face identity are unchanged. Never run on
// undo, recipe reads, deletion, painting or changes of topology.
export function anchorTransform(from:Studio,to:Studio,anchor:Anchor){
  if(anchor==="world"&&from.blocks.length===to.blocks.length)
    to.blocks.forEach((b,i)=>{if(b.skins)to.blocks[i]=anchorRoom(from.blocks[i],b,anchor)});
  return to;
}
