import { entrance, fitted, OpeningError, stairWidth, standardDoor } from "./openings.js";
import { roomStyle } from "../catalog.js";
import type { BoxPart as Part } from "./architecture.js";
import type { Sockets } from "./joints.js";
import { stairCount } from "./sketch.js";
import type { Block, Face } from "./studio.js";

// One editable room owns the flight, both landings, floor cut, wall apertures
// and guard. All values are millimetres in the room's own frame.
export interface Loft {
  rise: number;
  side: "left" | "right";
  bay: number;
}
const flightWidth = 1250, deck = 180, landing = 1100, tread = 270;
export const flightRun = (rise:number) => (Math.ceil(rise / 190) - 1) * tread;

export function readLoft(b:Block): Loft {
  const v=b.loft;
  if (b.type!=="room" || b.sketch!==undefined || !v || typeof v!=="object" || Array.isArray(v) ||
      Object.keys(v).some(k=>k!=="rise" && k!=="side" && k!=="bay") ||
      (v.side!=="left" && v.side!=="right")) throw Error("Choose a rectangular room for an upper floor.");
  if (!Number.isSafeInteger(v.rise) || v.rise<2700 || v.rise>3600 || b.h-v.rise<2500)
    throw Error("Use a floor rise of 2.7–3.6 m and keep 2.5 m above it.");
  if (!Number.isSafeInteger(v.bay) || v.bay<700 || v.bay>1600)
    throw Error("Choose a window width of 0.7–1.6 m.");
  const across=b.door?.endsWith("X");
  const width=across?b.d:b.w, depth=across?b.w:b.d;
  const minDepth=2*b.thickness+2*landing+flightRun(v.rise);
  if (width<6000 || depth<minDepth)
    throw Error("Allow 6 m across the entrance and "+minDepth/1000+" m of depth for both stair landings.");
  const widest=width-2*b.thickness-2*(v.bay+500);
  const own=entrance(b).width;
  if (own!==standardDoor.width && widest>=1000) {
    // Without windows only the wall itself limits a door of its own width.
    if (b.windows && own>widest) throw new OpeningError("The entrance is too wide to stand between these windows. Make the windows narrower or the wall longer.",
      "doorWidth can be 1000 to "+Math.min(6000,widest)+" mm between these windows.");
  } else if (widest<standardDoor.width)
    throw Error("Narrow the windows or widen the entrance wall.");
  return {rise:v.rise,side:v.side,bay:v.bay};
}

// Called on the proposed revision. Retain the previous clear height upstairs.
export function setLoft(b:Block,enabled:boolean) {
  if (enabled && !b.loft) {
    const next={...b,h:b.h+3000,loft:{rise:3000,side:"left" as const,bay:1200}};
    readLoft(next);
    Object.assign(b,next);
  } else if (!enabled && b.loft) {
    b.h-=b.loft.rise;
    delete b.loft;
  }
}

// Coordinates u and v are measured to the right and inwards as seen by
// someone entering the room. The room frame, if present, is applied later.
export function flight(b:Block) {
  const {rise,side}=readLoft(b);
  const face=b.door??"+Z", across=face.endsWith("X");
  const forward=face.startsWith("-"), right=face==="+Z" || face==="-X";
  const w=across?b.d:b.w, d=across?b.w:b.d, t=b.thickness;
  const left=side==="left", run=flightRun(rise);
  const start=(d-run)/2, line=left?t:w-t-flightWidth;
  const wall:Face=across ? (right===left?"-Z":"+Z") : (right===left?"-X":"+X");
  const box=(u:number,v:number,bottom:number,width:number,length:number,h:number):Part=>{
    const a=right?u:w-u-width, c=forward?v:d-v-length;
    return {x:b.x+(across?c:a),z:b.z+(across?a:c),y:b.y+bottom,
      w:across?length:width,d:across?width:length,h};
  };
  return {rise,left,run,line,start,wall,w,d,box};
}

export function stairClearance(b:Block):Part[] {
  const {rise,run,line,start,box}=flight(b);
  // Both landing approaches plus the swept flight. This check also covers
  // existing brushes when changing the side or moving the room.
  return [
    box(line,start-landing,0,flightWidth,landing,2100),
    box(line,start,0,flightWidth,run,rise+2100),
    box(line,start+run,rise,flightWidth,landing,2100)
  ];
}

export function inn(b:Block,cuts:Sockets,limit:number) {
  const {rise,left,run,line,start,wall,w,d,box}=flight(b);
  const {x,y,z,h,thickness:t}=b,front=b.door??"+Z";
  if (cuts[wall]!==undefined) throw Error("Move the stairs to the other wall before connecting rooms here.");
  const style=roomStyle(b), bay=b.loft!.bay;
  const base=Math.max(t,b.base??t);
  const out:Part[]=[{x,y:y-base,z,w:b.w,h:base,d:b.d,support:true}];
  const details:Part[]=[];
  const top=(part:Part)=>out.push({...part,upper:true,accent:true});
  // Three non-overlapping deck sections. The stairwell ends at the last
  // riser. A solid guard protects the two open sides upstairs.
  const slab=(u:number,v:number,width:number,length:number)=>
    top({...box(u,v,rise-deck,width,length,deck),support:true});
  slab(t,t,w-2*t,start-t);
  slab(t,start+run,w-2*t,d-t-start-run);
  slab(left?line+flightWidth:t,start,w-2*t-flightWidth,run);
  top(box(left?line+flightWidth:line-80,start,rise,80,run,950));
  top(box(line,start-80,rise,flightWidth,80,950));
  const count=run/tread;
  for(let i=0;i<count;i++){
    const height=Math.round((i+1)*rise/(count+1));
    const next=Math.round((i+2)*rise/(count+1));
    out.push({...box(line,start+tread*i,0,flightWidth,tread,height),support:true,accent:true,
      ramp:{axis:front.endsWith("X")?"x":"z",positive:front.startsWith("-"),rise:(next-height)/1000,lead:i===0?height/1000:undefined}});
  }
  if(b.steps){
    const n=stairCount(b.steps), wide=stairWidth(b);
    for(let i=0;i<n;i++)out.push({...box(w/2-wide/2,-(i+1)*320,-b.steps,wide,320,
      b.steps-Math.round((i+1)*b.steps/(n+1))),support:true});
  }
  for(const side of [front,...(["+Z","-X","-Z","+X"] as const).filter(f=>f!==front)]){
    const across=side.endsWith("X"), positive=side.startsWith("+");
    const width=across?b.d:b.w, inset=across?t:0, end=width-inset;
    const edge=(across?x:z)+(positive?(across?b.w:b.d):0);
    const linked=cuts[side]!==undefined;
    for(const upper of [false,true]){
      const low=upper?rise:0, high=upper?h:rise;
      const add=(u:number,bottom:number,length:number,height:number,trim=false)=>{
        if (length<=0 || height<=0) return;
        const depth=trim?80:t;
        const v=edge+(positive?(trim?0:-t):(trim?-depth:0));
        (trim?details:out).push({x:across?v:x+u,z:across?z+u:v,y:y+bottom,
          w:across?depth:length,d:across?length:depth,h:height,upper,
          ...(trim?{detail:true,accent:true,glow:b.profile==="tower"}:{})});
      };
      let cursor=inset;
      const opening=(center:number,size:number,sill:number,head:number)=>{
        const a=center-size/2;
        if(a<cursor || a+size>end)throw Error("Move the openings apart.");
        add(cursor,low,a-cursor,high-low);
        add(a,low,size,sill);
        add(a,low+head,size,high-low-head);
        cursor=a+size;
      };
      const windowAt=(center:number)=>opening(center,bay,style.sill,style.head);
      const manual=upper?undefined:fitted(b,side,width,t+250,linked);
      if(manual){
        if(side===wall)throw Error("Move the flight before cutting the stair wall.");
        for(const cut of manual)opening(cut.center,cut.width,cut.sill,cut.head);
      } else if(linked) {
        if(!upper)opening(cuts[side]!-(across?z:x),standardDoor.width,0,standardDoor.height);
      } else if(side===front) {
        const door=entrance(b), offset=(width/2-t+door.width/2)/2;
        if(b.windows)windowAt(width/2-offset);
        if(!upper)opening(width/2,door.width,0,door.height);
        if(b.windows)windowAt(width/2+offset);
      } else if(b.windows && side!==wall)windowAt(width/2);
      add(cursor,low,end-cursor,high-low);
      if(b.trim && !linked) add(inset,high-style.trim,end-inset,style.trim,true);
    }
  }
  if(b.roof)out.push({x,y:y+h,z,w:b.w,h:180,d:b.d,accent:true});
  // Keep the 80-instance reservation even with 15 exterior steps. Spend
  // leftover capacity on bands in deterministic pairs.
  if(out.length>limit)throw Error("Too many parts in this room.");
  out.push(...details.slice(0,2*Math.floor((limit-out.length)/2)));
  return out;
}
