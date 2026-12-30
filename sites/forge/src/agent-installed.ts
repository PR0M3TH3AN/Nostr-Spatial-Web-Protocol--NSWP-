// The preview only makes additions. Remember which slots the workshop actually
// appended, including copies grouped by model. Only a successful swap turns
// those slots into a claim. Never let an old name reappear on a replacement.
import type { Studio } from "./voxel/studio.js";
import { same, type Content } from "./workshop-names.js";

type List = "plants" | "lights" | "effects" | "poses";
type Slot = { list:List; hash?:string; index:number };
function pieces(s:Studio|undefined,slot:Slot):readonly object[]{
  return (slot.list==="poses" ? s?.models?.find(m=>m.hash===slot.hash)?.poses : s?.[slot.list])??[];
}

export function additions(before:Studio,after:Studio){
  const slots:Slot[]=[];
  function append(list:List,hash?:string){
    const slot={list,hash,index:0};
    const end=pieces(after,slot).length;
    for(let index=pieces(before,slot).length;index<end;index++)slots.push({...slot,index});
  }
  append("plants");append("lights");append("effects");
  for(const model of after.models??[])append("poses",model.hash);
  return slots;
}

function unique(list:readonly object[],was:Content){
  let match:object|undefined;
  for(const piece of list){
    const now=piece as Content;
    if(now.x!==was.x||now.z!==was.z||!same(now,was))continue;
    if(match)return;
    match=piece;
  }
  return match;
}

export class Installed {
  private claims:{slot:Slot; piece:object}[]=[];
  private last?:Studio;
  private drafts=new WeakMap<Studio,Map<object,object>>();
  copy(state:Studio){
    if(!this.claims.length)return structuredClone(state);
    // Clone once, with a second reference to each claimed piece. The clone
    // preserves those aliases even when the editor later splices an array.
    const originals=this.claims.map(c=>c.piece);
    const {draft,copies}=structuredClone({draft:state,copies:originals});
    this.drafts.set(draft,new Map(originals.map((piece,i)=>[piece,copies[i]])));
    return draft;
  }
  clear(){this.claims=[];this.last=undefined;}
  placed(s:Studio,slots:Slot[]){
    // Each approved stage contains the entire installed prefix of the same plan.
    this.last=s;
    this.claims=slots.map(slot=>({slot,piece:pieces(s,slot)[slot.index]}));
  }
  follow(s?:Studio,touched?:(old:object)=>boolean,input?:Studio){
    if(s===this.last&&!touched)return;
    // Layout normalization can replace every object. Keep only an unbroken,
    // unambiguous match through EACH edit. A removed claim never comes back.
    this.claims=this.claims.filter(claim=>{
      // The visiting workshop knows what it changed even if another object
      // ends up with exactly the old value in the same transaction.
      if(touched?.(claim.piece))return false;
      const list=pieces(s,claim.slot),before=pieces(this.last,claim.slot);
      if(list===before)return true;
      const was=claim.piece as Content;
      // A hand edit can preserve the actual objects until normalization.
      // Carry them by reference through that step, even identical copies.
      if(input&&!touched){
        const copies=this.drafts.get(input),expected=copies?.get(claim.piece)??claim.piece;
        const raw=pieces(input,claim.slot),index=raw.indexOf(expected);
        if(index>=0&&raw.lastIndexOf(expected)===index&&list[index]&&same(list[index] as Content,was)){
          claim.piece=list[index];
          return true;
        }
        // A known draft with no surviving match is a deletion or replacement.
        // Never transfer its claim to an identical object in the old slot.
        if(copies)return false;
      }
      // Check both sides. Two identical lamps reduced to one might leave
      // the person's original, even though the survivor is now unique.
      if(!unique(before,was))return false;
      const match=unique(list,was);
      if(!match)return false;
      // Without a named edit or a reference, a match at a different
      // position might belong to a person who just moved their own copy.
      if(!touched&&before.indexOf(claim.piece)!==list.indexOf(match))return false;
      claim.piece=match;
      return true;
    });
    this.last=s;
  }
  remaining(s?:Studio){
    this.follow(s);
    return this.claims.map(c=>c.piece);
  }
}
