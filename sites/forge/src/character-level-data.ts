// Level placement is an anchor, never a snapshot of the walker.
// Every build reads and draws characters (world format 50). Only one made with --cast places or changes them.
declare const __forgeCast: boolean;
export const chrWrites = typeof __forgeCast !== "undefined" && __forgeCast;
export const chrLimit = 12;
export const chrPeople = ["villager", "child", "robot", "dog", "spider", "spirit", "mara", "tobin", "wolf"] as const;
export type ChrPerson = typeof chrPeople[number];
export const chrBehavior = { stay:"Stays here", roam:"Walks around", follow:"Follows me" } as const;
export type ChrBehavior = keyof typeof chrBehavior;
export type ChrAnchor = {
  id: number;
  who: ChrPerson;
  x: number; y: number; z: number; // mm, y identifies a floor
  turn: number; // degrees, zero faces +Z
  size: number; // percent
  mode: ChrBehavior;
  ring: number; // mm from the saved anchor
};
/**
 * The lowest and highest place for feet on a map of this size, mm. A large map always gives its whole range: opened piece by piece,
 * the hill that somebody stands on comes later than they do. Placing them asks the ground itself (character-level-edit.ts).
 */
const chrHeights=(half:number)=>half>=160000?[-128000,384000]:[-8000,24000];
export function chrRead(value:unknown, half:number): ChrAnchor[] {
  const [bottom,top]=chrHeights(half);
  if (!Array.isArray(value) || !value.length || value.length>chrLimit) throw Error("Use 1 to 12 characters.");
  const ids=new Set<number>();
  const int=(v:number,a:number,b:number)=>Number.isSafeInteger(v)&&v>=a&&v<=b;
  return Array.from(value,(p:ChrAnchor)=>{
    if(!p || typeof p!=="object" || Array.isArray(p) ||
       Object.keys(p).some(k=>!["id","who","x","y","z","turn","size","mode","ring"].includes(k)) ||
       !int(p.id,1,2147483647)||ids.has(p.id)||!chrPeople.includes(p.who)||
       typeof p.mode!=="string"||!Object.hasOwn(chrBehavior,p.mode)) throw Error("Choose distinct characters and a listed behavior.");
    if(!int(p.x,-half,half)||!int(p.y,bottom,top)||!int(p.z,-half,half)) throw Error("Keep each character inside the world.");
    if(!int(p.turn,0,359)||!int(p.size,50,200)||!int(p.ring,1000,10000)) throw Error("Use 0–359 degrees, 50–200% size and a 1–10 m ring.");
    ids.add(p.id);
    return {...p};
  });
}

const chrBodies:Record<ChrPerson,[number,number]> = {
  villager:[.31,1.8], child:[.25,1.26], robot:[.42,1.4], dog:[.51,.9], spider:[.8,.57],
  spirit:[.28,1.22], mara:[.3,1.75], tobin:[.35,1.72], wolf:[.59,1],
};
export const chrRadius=(a:ChrAnchor)=>chrBodies[a.who][0]*a.size/100;
export const chrHeight=(a:ChrAnchor)=>chrBodies[a.who][1]*a.size/100;

// Library adapters use the same unambiguous choice as the two shelves.
export const chrLevelCards = (["moving","standing"] as const).flatMap(shelf=>
  chrPeople.slice(0,shelf==="moving"?6:9).map(who=>({
    id:"character-"+shelf+"-"+who, shelf, who,
    title:({villager:"Villager", child:"Child", robot:"Robot", dog:"Dog", spider:"Spider",
      spirit:"Lantern spirit", mara:"Mara", tobin:"Tobin", wolf:"Wolf"})[who],
    mode: shelf==="moving"?"roam" as const:"stay" as const,
  })));
