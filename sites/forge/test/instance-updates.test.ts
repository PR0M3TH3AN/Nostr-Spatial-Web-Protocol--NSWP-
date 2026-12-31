import { expect, it } from "vitest";
import * as T from "three";
import { publishSlots } from "../src/instance-updates.js";

it("keeps every live instance correct through deferred transfers, swaps and edits",()=>{
  for(const size of [3,16]){
    const attr=new T.InstancedBufferAttribute(new Float32Array(16*size),size);
    const gpu=attr.array.slice();
    function transfer(){
      for(const {start,count} of attr.updateRanges)gpu.set(attr.array.subarray(start,start+count),start);
      attr.clearUpdateRanges();
      expect(gpu).toEqual(attr.array);
    }
    attr.setX(15,1);publishSlots(attr,16,15,16);
    expect(attr.updateRanges).toEqual([{start:0,count:size*16}]);
    transfer();
    attr.setX(12,2);publishSlots(attr,16,12,13);
    attr.setX(5,3);publishSlots(attr,16,5,6);
    expect(attr.updateRanges).toEqual([{start:5*size,count:8*size}]);
    transfer();
    attr.setX(0,4);attr.needsUpdate=true;
    attr.setX(10,5);publishSlots(attr,16,10,11);
    expect(attr.updateRanges).toEqual([{start:0,count:16*size}]);
    transfer();
    for(let i=0;i<350;i++){
      const a=i*31%16,b=(i*7+11)%16;
      attr.setX(a,i);attr.setX(b,-i);
      publishSlots(attr,16,Math.min(a,b),Math.max(a,b)+1);
      if(i%3===2)transfer();
    }
    transfer();
  }
});
