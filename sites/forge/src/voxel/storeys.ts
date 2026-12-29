import type {Block,Face} from "./studio.js";
import {hulls,isBox,type BoxPart,type Part} from "./architecture.js";
import {walls} from "./openings.js";

export type Direction="above"|"below";
export type Storeys=Partial<Record<Direction,Face>>;
export const deck=180, cellar=3000, bedroom=2700;
export const levels=(b:Block)=>1+Number(!!b.floors?.above)+Number(!!b.floors?.below);
export function envelope(b:Block):Block{
  if(!b.floors)return b;
  const down=b.floors.below?cellar:0;
  return {...b,y:b.y-down,h:b.h+down+(b.floors.above?deck+bedroom:0)};
}
export function readFloors(b:Block,bottom:number,top:number){
  const v=b.floors;
  if(v===undefined)return;
  if(!v||typeof v!=="object"||Array.isArray(v)||!Object.keys(v).length||
    Object.entries(v).some(([key,on])=>!["above","below"].includes(key)||!walls.includes(on))||
    b.type!=="room"||b.sketch||b.loft||b.gone?.length||!b.roof)
    throw Error("Choose a covered rectangular room with four walls.");
  if(v.below&&(b.base||b.blend||b.steps)||b.cuts?.some(c=>v.above&&c.on==="ceiling"||v.below&&c.on==="floor"))
    throw Error("Clear the connecting slab, foundation and exterior steps first.");
  const outer=envelope(b);
  if(outer.y-b.thickness<bottom||outer.y+outer.h>top)throw Error("Keep all floors inside the map.");
  return {...(v.above?{above:v.above}:{}),...(v.below?{below:v.below}:{})};
}

// The stair's local axes run along the host wall and into the room.
export function stairPlan(b:Block,dir:Direction){
  const wall=b.floors![dir]!,across=wall.endsWith("X"),t=b.thickness;
  const span=across?b.d:b.w,depth=across?b.w:b.d;
  const rise=dir==="above"?b.h+deck:cellar,base=dir==="above"?b.y:b.y-cellar;
  const count=Math.ceil(rise/200)-1,width=1000;
  const landings=Math.max(1800,Math.min(2400,span-2*t-185*count));
  const pitch=Math.min(275,Math.floor((span-2*t-landings)/count));
  const run=count*pitch,start=Math.floor((span-run)/2);
  const gap=wall===(b.door??"+Z")?1220:wall==="-Z"?700:wall==="+X"?1080:450;
  if(pitch<180||gap+width+850>depth-2*t||count>22)
    throw Error("Leave more room for the steps and both landings.");
  const lane=t+gap;
  function box(u:number,v:number,y:number,w:number,d:number,h:number):BoxPart{
    const q=wall[0]==="+"?depth-v-d:v;
    return {x:b.x+(across?q:u),z:b.z+(across?u:q),y:base+y,w:across?d:w,d:across?w:d,h};
  }
  const hole=box(start,lane,rise-deck,run,width,deck);
  const space=box(start-800,lane,0,run+1600,width,rise+2100);
  return {wall,base,rise,start,run,lane,width,box,count,pitch,hole,space,across};
}

type Flight=ReturnType<typeof stairPlan>;
const cross=(a:BoxPart,b:BoxPart)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.z<b.z+b.d&&a.z+a.d>b.z;
function stairs(out:Part[],f:Flight,upper:0|1,b:Block){
  const {box,start,run,width,lane,count,pitch,across,rise,hole}=f;
  const slab=(x:number,z:number,w:number,d:number)=>{
    if(w>0&&d>0)out.push({x,z,y:hole.y,w,d,h:deck,support:true,level:upper,landing:true});
  };
  slab(b.x,b.z,b.w,hole.z-b.z);
  slab(b.x,hole.z+hole.d,b.w,b.z+b.d-hole.z-hole.d);
  slab(b.x,hole.z,hole.x-b.x,hole.d);
  slab(hole.x+hole.w,hole.z,b.x+b.w-hole.x-hole.w,hole.d);
  const rail=(u:number,v:number,w:number,d:number,y:number,h:number)=>
    out.push({...box(u,v,rise+y,w,d,h),level:upper,accent:true,banister:true});
  for(const v of [lane-60,lane+width]){
    // The lower rail passes through the posts, 5 mm inside their faces.
    rail(start-55,v+5,run+50,50,420,60);
    rail(start-60,v,run+60,60,940,60);
    for(const u of [start-60,start+run/2,start+run-60])rail(u,v,60,60,0,940);
  }
  rail(start-55,lane,50,width,420,60);
  rail(start-60,lane,60,width,940,60);
  const step=rise/(count+1);
  for(const v of [lane-46,lane+width-2]){
    // Its ends stay 5 mm behind the first riser and the posts. In one plane they flicker.
    const beam=box(start+5,v,(rise-step)/2-35,run-10,48,step+62);
    out.push({...beam,level:upper?0:-1,detail:true,stringer:{across,slope:(rise-step)/run}});
  }
  for(let i=0;i<count;i++){
    const h=Math.round((i+1)*rise/(count+1)),next=Math.round((i+2)*rise/(count+1));
    const u=start+pitch*i,level=upper?0:-1;
    // 2 mm short of the step on each side, where the stringers cover it.
    out.push({...box(u-15,lane+2,h-18,45,width-4,21),level,detail:true,nosing:true});
    out.push({...box(u,lane,0,pitch,width,h),level,support:true,
      ramp:{axis:across?"z":"x",positive:true,lead:i===0?h/1000:undefined,rise:(next-h)/1000}});
  }
}
export function buildFloors(b:Block,parts:Part[],limit:number,
  upperParts:(b:Block)=>Part[]){
  const up=b.floors?.above&&stairPlan(b,"above"),down=b.floors?.below&&stairPlan(b,"below");
  if(up&&down&&cross(up.space,down.space))throw Error("Put the two stairs on opposite walls.");
  const out=parts.filter(p=>!isBox(p)||!(up&&p.y===b.y+b.h||down&&p.support&&p.y+p.h===b.y));
  for(const flight of [up,down]){
    if(!flight)continue;
    if(out.flatMap(hulls).some(p=>!p.detail&&p.y>=b.y&&p.y<b.y+b.h&&cross(p,flight.space)))
      throw Error("Leave the flight and landings clear.");
  }
  const budget=limit*levels(b);
  if(up)stairs(out,up,1,b);
  if(down){
    stairs(out,down,0,b);
    const {x,z,w,d,thickness:t}=b;
    for(const a of [x,x+w-t])out.push({x:a,z:z+t,w:t,d:d-2*t,y:down.base,h:cellar-deck,level:-1});
    for(const a of [z,z+d-t])out.push({x,z:a,w,d:t,y:down.base,h:cellar-deck,level:-1});
    out.push({x:b.x,z:b.z,w:b.w,d:b.d,y:down.base-b.thickness,h:b.thickness,level:-1,support:true,landing:true});
  }
  if(up){
    const upper={...b,y:b.y+up.rise,h:bedroom,steps:undefined,placed:undefined,fittings:undefined,
      doorHeight:undefined,doorWidth:undefined,doorTop:undefined,doorRise:undefined};
    const shell=upperParts(upper).filter(isBox);
    // Reserve the whole lower flight before fitting any decorative woodwork.
    const free=budget-out.length;
    const inside=(p:BoxPart)=>p.x>=b.x&&p.z>=b.z&&p.x+p.w<=b.x+b.w&&p.z+p.d<=b.z+b.d;
    let keep=shell;
    if(keep.length>free)keep=keep.filter(p=>!p.detail||!inside(p));
    if(keep.length>free)keep=keep.filter(p=>!p.detail||p.h>bedroom*.8);
    if(keep.length>free)keep=keep.filter(p=>!p.detail);
    for(const p of keep)out.push({...p,level:1});
  }
  if(out.length>budget)throw Error("Simplify the room before adding a floor.");
  return out;
}
