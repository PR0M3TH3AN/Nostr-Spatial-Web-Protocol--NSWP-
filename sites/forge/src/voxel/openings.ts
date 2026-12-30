import type {Block,Face} from "./studio.js";
import {curvePieces,topped} from "./shapes.js";

// Numbered hosts follow the winding of a traced room. On a rectangle
// offsets run along +X or +Z, before the building transform.
export type Host=Face|number;
/** From world format 52 on an opening can have a round or pointed top, or be a circle. */
export type Topped={top?:"round"|"pointed"|"circle";
  /** How much of its height is curve, in mm. Left out it is half a circle, or as much as fits. */
  rise?:number};
export type Opening={wall:Host;offset:number;width:number;sill:number;height:number}&Topped;
const tops=["round","pointed","circle"];
/** Its curve in mm, whether it was said or follows from the width. */
export const riseOf=(o:Topped,width:number,height:number)=>o.top==="circle"?0:o.rise??Math.min(Math.round(width*(o.top==="pointed"?.866:.5)),height);
/** The outline of an opening with a top of its own, along the wall and up from the floor. */
export const toppedRim=(o:Topped,left:number,sill:number,width:number,height:number)=>topped([left,sill],[width,height],o.top!,riseOf(o,width,height),curvePieces(o.top!));
function readTop(b:Block,o:Topped,height:number,window:boolean):Topped{
  const {top,rise}=o;
  if(top===undefined){if(rise!==undefined)throw Error("A curve needs a round or pointed top.");return {};}
  if(!tops.includes(top)||top==="circle"&&(!window||rise!==undefined))throw Error("Unknown top of an opening.");
  if(b.sketch||b.loft)throw Error("Round tops need a room with four straight walls and no loft.");
  if(rise!==undefined&&(!Number.isSafeInteger(rise)||rise<20||rise>height))throw Error("Keep the curve of an opening within its height.");
  return {top,...(rise!==undefined?{rise}:{})};
}
export const walls=["-Z","+X","+Z","-X"] as const;
export function hosts(b:Block):Host[]{
  return b.sketch?b.sketch.points.map((_,i)=>i):[...walls];
}
export function front(b:Block):Host{return b.sketch?.entrance??b.door??"+Z";}
export function wallLength(b:Block,wall:Host){
  if(typeof wall!=="number")return wall.endsWith("X")?b.d:b.w;
  const pts=b.sketch!.points,a=pts[wall],c=pts[(wall+1)%pts.length];
  return Math.hypot(c[0]-a[0],c[1]-a[1]);
}

/** The passage between two joined rooms, and the entrance of a room that names no size of its own. In mm. */
export const standardDoor={width:1500,height:2200} as const;
type Doorway=Pick<Block,"doorWidth"|"doorHeight"|"doorTop"|"doorRise">;
/** How large a room's own entrance is. */
export const entrance=(b:Doorway)=>({width:b.doorWidth??standardDoor.width,height:b.doorHeight??standardDoor.height});
/** The stairs before it reach 15 cm further on both sides. */
export const stairWidth=(b:Doorway)=>entrance(b).width+300;
/** The widest entrance a wall holds, with the same frame at both ends as every opening. The standard one may do without that frame, as ever. */
export function widestDoor(b:Block,wall:Host){
  const free=Math.floor(wallLength(b,wall)-2*b.thickness);
  return Math.min(6000,Math.max(free-500,Math.min(standardDoor.width,free)));
}
export const doorFits=(b:Block,wall:Host)=>b.doorWidth===undefined||b.doorWidth<=widestDoor(b,wall);
export const wideDoor=(most:number)=>new OpeningError("This wall is too short for the entrance. Make the wall longer.",most<1000?"doorWidth needs a longer wall: it takes at least 1000 mm.":"doorWidth can be 1000 to "+most+" mm on this wall.");

/** Reads the entrance's own size (world format 22). The standard one is left out, so it is written as it always was. */
export function readEntrance(b:Block):Doorway{
  const {doorWidth:w,doorHeight:h}=b;
  if(w===undefined&&h===undefined&&b.doorTop===undefined&&b.doorRise===undefined)return {};
  if(b.type!=="room")throw Error("doorWidth and doorHeight need a room.");
  const {top:doorTop,rise:doorRise}=readTop(b,{top:b.doorTop,rise:b.doorRise},entrance(b).height,false);
  const tallest=(b.loft?.rise??b.h)-250;
  if(w!==undefined&&(!Number.isSafeInteger(w)||w<1000||w>6000))throw Error("doorWidth can be 1000 to 6000 mm.");
  if(h!==undefined&&(!Number.isSafeInteger(h)||h<2100||h>tallest))
    throw new OpeningError(h>tallest?"This wall is too low for the entrance. Make the wall higher.":"The entrance needs at least 2.1 m of headroom.",
      "doorHeight can be 2100 to "+tallest+" mm here. 25 cm stay under the wall's top.");
  // A traced wall is measured with its trace.
  if(!b.sketch&&!doorFits(b,front(b)))throw wideDoor(widestDoor(b,front(b)));
  return {...(w!==undefined&&w!==standardDoor.width?{doorWidth:w}:{}),...(h!==undefined&&h!==standardDoor.height?{doorHeight:h}:{}),
    ...(doorTop&&doorTop!=="circle"?{doorTop}:{}),...(doorRise!==undefined?{doorRise}:{})};
}

/** The walls taken out of a room, in the order they stand around it, or nothing. At least one stays: a room without any is a floor. */
export function readGone(b:Block):Host[]|undefined{
  const list=b.gone;
  if(list===undefined)return;
  if(b.type!=="room"||!Array.isArray(list)||!list.length)throw Error("Only a room can have walls taken out.");
  if(b.loft)throw Error("A room with an upper floor keeps all its walls.");
  const all=hosts(b),out=all.filter(w=>list.includes(w));
  if(out.length!==list.length)throw Error("Unknown wall.");
  if(out.length===all.length)throw Error("Keep at least one wall, or delete the room.");
  if(b.openings?.some(o=>out.includes(o.wall)))throw Error("A wall that is gone has no openings.");
  return out;
}

/** Its message is for the person at the wall and names what they see. `exact` is for agents: they know a wall by its name and an opening by its number. */
export class OpeningError extends Error{
  constructor(message:string,readonly exact:string){super(message);}
}
export const exactWords=(e:unknown)=>e instanceof OpeningError?e.exact:e instanceof Error?e.message:String(e);

export function readOpenings(b:Block){
  const list=b.openings;
  if(list===undefined)return;
  if(!Array.isArray(list)||!list.length||list.length>12||b.type!=="room")throw Error("Use up to 12 fitted openings per room.");
  const available=hosts(b);
  return list.map(o=>{
    if(!o || typeof o!=="object" || !available.includes(o.wall) ||
       Object.keys(o).some(k=>!["wall","offset","width","sill","height","top","rise"].includes(k)) ||
       ![o.offset,o.width,o.sill,o.height].every(Number.isSafeInteger) || Math.abs(o.offset)>91000 ||
       o.width<500||o.width>6000||o.sill<0||o.height<400||o.sill+o.height>(b.loft?.rise??b.h)-250)
      throw Error("Keep the cut inside the wall with 25 cm above it.");
    if(!o.sill && (o.height<2100 || o.width<1000))throw Error("Passages need at least 1 m width and 2.1 m headroom.");
    if(o.sill && o.sill<300)throw Error("Raise the sill to 30 cm or choose a passage.");
    return {wall:o.wall,offset:o.offset||0,width:o.width,sill:o.sill||0,height:o.height,...readTop(b,o,o.height,!!o.sill)};
  });
}

// Custom cuts override automatic bays on this wall only. Always retain the
// primary entrance. Never silently displace a shared passage or a staircase.
export function fitted(b:Block,wall:Host,length:number,margin:number,linked=false){
  const list=b.openings?.filter(o=>o.wall===wall);
  if(!list?.length)return;
  if(linked)throw new OpeningError("Rooms joined at this wall share one doorway. Remove its other doors and windows first, or choose another wall.",
    "Reset the fitted openings before connecting this wall.");
  const name=typeof wall==="number"?wall+1:wall,own=entrance(b),middle="the middle "+own.width/1000+" m of its wall";
  const cuts=list.map(o=>({center:length/2+o.offset,width:o.width,sill:o.sill,head:o.sill+o.height,door:!o.sill,top:o.top,rise:o.rise})),given=[...cuts];
  if(wall===front(b)){
    // A short traced wall holds its entrance without the frame at both ends, and then nothing beside it.
    // So below, the entrance always fits by itself: what fails first there is in the list, or has one of the list before it.
    if(length/2-own.width/2<margin || length/2+own.width/2>length-margin)
      throw new OpeningError("The entrance leaves no room beside it on this wall. Choose another wall.",
        "The entrance on wall "+name+" keeps "+middle+", and that leaves no room for an opening beside it.");
    cuts.push({center:length/2,width:own.width,sill:0,head:own.height,door:true,top:b.doorTop,rise:b.doorRise});
  }
  cuts.sort((a,c)=>a.center-c.center);
  let left=margin;
  for(const [i,c] of cuts.entries()){
    if(c.center-c.width/2<left || c.center+c.width/2>length-margin) {
      // By its place in the room's own list, so that it can be found there. The entrance isn't in it.
      const last=i?cuts[i-1]:undefined,door=[c,last].some(k=>k && !given.includes(k)),it=given.includes(c)||!last?c:last;
      const beside=c.center-c.width/2<left?last:undefined,noun=(k:typeof c)=>k.door?"doorway":"window",one=noun(it);
      const plain=beside && door ? "This "+one+" is too close to the entrance. Leave 45 cm between them, or choose another wall."
        : beside ? (noun(c)===noun(beside) ? "These two "+one+"s are" : "This doorway and the window beside it are")+" too close together. Leave 45 cm between them."
        : c.width>length-2*margin ? "This wall is too short for this "+one+". Choose a longer wall or make the "+one+" narrower."
        : "This "+one+" is too close to the corner of the room. Move it toward the middle of the wall.";
      throw new OpeningError(plain,"Opening "+(b.openings!.indexOf(list[given.indexOf(it)])+1)+" on wall "+name+(door && c.center-c.width/2<left ?
        " is too close to the entrance, which keeps "+middle+" and 45 cm beside it." : " needs more room between frames or corners."));
    }
    left=c.center+c.width/2+450;
  }
  return cuts;
}

// Choose the nearest available gap to the wall centre, with stable framing
// clearance across all four kits. Keep the other manual bays untouched.
export function placeOpening(b:Block,wall:Host,passage:boolean){
  const length=wallLength(b,wall),margin=Math.max(500,b.thickness+250);
  const intervals=(fitted(b,wall,length,margin)??(front(b)===wall?[{center:length/2,width:entrance(b).width}]:[]));
  let start=margin;
  const opts:{offset:number;width:number}[]=[];
  for(const cut of [...intervals,{center:length-margin,width:0}]){
    const end=cut.center-cut.width/2-(cut.width?450:0);
    const width=Math.min(passage?standardDoor.width:1200,Math.floor((end-start)/50)*50);
    if(width>=(passage?1000:500)){
      const offset=Math.round((start+end-length)/2);
      if(length/2+offset-width/2>=start && length/2+offset+width/2<=end)opts.push({offset,width});
    }
    start=cut.center+cut.width/2+450;
  }
  const gap=opts.sort((a,c)=>c.width-a.width || Math.abs(a.offset)-Math.abs(c.offset))[0];
  if(!gap)throw Error("No free bay here. Choose a longer wall or move an opening.");
  (b.openings??=[]).push({wall,...gap,sill:passage?0:900,height:passage?standardDoor.height:1200});
}

/** The opening of a wall that is chosen: the first where none was named, none where the wall itself is meant (-1). */
export const chosenCut = <T>(cuts: T[] | undefined, which = 0): T | undefined => (which < 0 ? undefined : (cuts?.[which] ?? cuts?.[0]));
