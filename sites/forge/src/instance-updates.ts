import type { InstancedBufferAttribute } from "three";

// Visibility may exchange a visible instance with one in the hidden tail.
// The next shadow, second camera or restored view must see both writes.
// Three clears updateRanges on transfer. Union ranges while a draw is
// deferred. If another writer has touched this buffer, publish every slot.
const published = new WeakMap<InstancedBufferAttribute,number>();
export function publishSlots(attr:InstancedBufferAttribute, count:number, first:number, end:number) {
  let lo=first*attr.itemSize, hi=end*attr.itemSize;
  if(published.get(attr)!==attr.version){lo=0;hi=count*attr.itemSize;}
  for(const r of attr.updateRanges){
    lo=Math.min(lo,r.start);
    hi=Math.max(hi,r.start+r.count);
  }
  attr.clearUpdateRanges();
  attr.addUpdateRange(lo,hi-lo);
  attr.needsUpdate=true;
  published.set(attr,attr.version);
}
