import type {Box3,Mesh} from "three";
import {roomFittings} from "./new-kinds.js";
import {LIMITS} from "./voxel/strokes.js";
import {architecture,validateClearance} from "./voxel/architecture.js";
import {cellar,type Direction} from "./voxel/storeys.js";
import {walls} from "./voxel/openings.js";
import {toPlan} from "./voxel/frame.js";
import {nextStrokeId} from "./voxel/basins.js";
import type {Block,Studio,Face} from "./voxel/studio.js";
import type {Recipe,Stroke} from "./voxel/recipe.js";
import {wallName} from "./room-plan.js";
import type {Forge} from "./forge.js";
import type {UiAction} from "nswp-sdk/ui";

export function putFloor(b:Block,dir:Direction,wall:Face|"auto",s?:Studio){
  putFloors(b,{[dir]:wall},s);
}
export function putFloors(b:Block,changes:Partial<Record<Direction,Face|"auto">>,s?:Studio){
  if(!roomFittings.open)throw Error("Adding floors isn't open in this build.");
  if(b.type!=="room"||b.sketch||b.loft)throw Error("Choose a rectangular room without a loft.");
  let reason="No space for stairs.";
  const choices=(dir:Direction)=>{
    const wall=changes[dir]??b.floors?.[dir];
    if(wall==="auto")return ["+Z","-Z","-X","+X"] as const;
    if(wall!==undefined&&!walls.includes(wall))throw Error("Choose a stair wall.");
    return [wall];
  };
  for(const above of choices("above"))for(const below of choices("below")){
    const next:Block={...b,roof:true,floors:{...(above?{above}:{}),...(below?{below}:{})}};
    try{
      architecture(next);
      if(s)validateClearance({...s,blocks:s.blocks.map(q=>q===b?next:q)},s);
    }catch(e){reason=(e as Error).message;continue;}
    Object.assign(b,next);
    return;
  }
  throw Error(reason);
}

// A short raster of the existing round dig brush through the cellar volume.
// The whole recipe transaction keeps ground and building in one history entry.
function dig(b:Block,id:number){
  const edits:Stroke[]=[];
  const pointsMm:Stroke["pointsMm"]=[];
  const across=b.w>=b.d,short=across?b.d:b.w,long=across?b.w:b.d;
  // Reach the corners, but keep the cut outside the walls under the
  // 230 mm foot radius so there is no trench across the entrance.
  const inset=400,n=Math.ceil((short-2*inset)/500);
  if(n<1||n>182)throw Error("Keep the cellar inside the map.");
  for(let layer=0;layer<8;layer++){
    for(let i=0;i<=n;i++){
      const u=inset+(short-2*inset)*(layer%2?n-i:i)/n;
      const ends=[inset,long-inset];
      if(pointsMm.length%4)ends.reverse();
      for(const v of ends){
        const p=toPlan(b.frame,b.x+(across?v:u),b.z+(across?u:v));
        pointsMm.push([Math.round(p.x),b.y-cellar+30+layer*420,Math.round(p.z)]);
      }
    }
  }
  for(let i=0;i<pointsMm.length;i+=LIMITS.points)
    edits.push({op:"dig",id:id++,radiusMm:520,pointsMm:pointsMm.slice(i,i+LIMITS.points)});
  return edits;
}
export function excavation(source:Recipe,s:Studio,unmatched?:()=>void):Recipe|undefined{
  const sites=(studio?:Studio)=>new Map(studio?.blocks.filter(b=>b.floors?.below).map(b=>
    [[b.x,b.y,b.z,b.w,b.d,b.frame?.angle,b.frame?.x,b.frame?.z].join(","),b]));
  const old=sites(source.studio),next=sites(s);
  if(!old.size&&!next.size)return;
  let edits=source.edits;
  for(const [site,b] of old){
    if(next.has(site))continue;
    // Only withdraw a unique, intact series of ordinary brush strokes.
    const pattern=dig(b,0);
    const matches=edits.flatMap((stroke,i)=>stroke.op==="dig"&&stroke.radiusMm===520&&
      pattern.every((part,j)=>{
        const found=edits[i+j];
        return found?.id===stroke.id+j&&found.op==="dig"&&found.radiusMm===520&&
          Object.keys(found).length===4&&JSON.stringify(found.pointsMm)===JSON.stringify(part.pointsMm);
      })?[i]:[]);
    if(matches.length!==1){unmatched?.();continue;}
    const start=matches[0];
    edits=[...edits.slice(0,start),...edits.slice(start+pattern.length)];
  }
  let id=nextStrokeId(source);
  for(const [site,b] of next)if(!old.has(site)){
    const strokes=dig(b,id);
    id+=strokes.length;
    edits=edits.concat(strokes);
  }
  if(edits===source.edits)return;
  return {...source,studio:s,edits};
}

export function floorTools(f:Forge,add:(row:UiAction)=>void,change:(edit:(s:Studio)=>void)=>Promise<void>,refresh:()=>void){
  const b=f.blockout,room=()=>b.selectedBlock;
  const hidden=()=>!roomFittings.open||b.tool!=="select"||room()?.type!=="room"||!!room()?.sketch||!!room()?.loft;
  for(const dir of ["above","below"] as const){
    const host=()=>room()?.floors?.[dir];
    const move=(wall:Face|"auto")=>change(s=>putFloor(s.blocks[b.pick!.index],dir,wall,s));
    add({id:"fg-room-floor-"+dir,label:dir==="above"?"Add a floor above":"Add a cellar",icon:"step",
      hidden:()=>hidden()||!!host(),act:()=>move("auto")});
    for(const [i,wall] of walls.entries())add({
      id:"fg-room-floor-"+dir+"-"+i,
      label:()=>room()?wallName(room()!,wall).replace("Wall with the window","Window wall"):"Wall",
      hidden:()=>hidden()||!host(),on:()=>host()===wall,act:()=>move(wall)
    });
  }
  for(const [key,name,level] of [["all","Show all floors",undefined],["ground","Ground floor",0],["upper","Upstairs",1],["lower","Cellar",-1]] as const)add({
    id:"fg-room-floor-view-"+key,label:name,icon:"look",
    hidden:()=>!f.view.active||!room()?.floors||level===1&&!room()?.floors?.above||level===-1&&!room()?.floors?.below,
    on:()=>level===undefined?!b.floorName:b.floorName===name,
    act:()=>{b.showLevel(level);if(level!==undefined)f.frameFloor(level);refresh();}
  });
}

// In overview only, lift away the chunks above a buried room for one draw.
// These meshes, like the room bounds, use the model's metre coordinates.
export class FloorCover{
  private hidden:Mesh[]=[];
  hide(volume:Box3|undefined,chunks:Iterable<Mesh>){
    if(!volume)return;
    for(const m of chunks){
      if(!m.visible||!m.geometry.boundingBox?.intersectsBox(volume))continue;
      this.hidden.push(m);
      m.visible=false;
    }
  }
  restore(){
    for(const m of this.hidden)m.visible=true;
    this.hidden.length=0;
  }
}
