import { quality } from "./quality-trials.js";
import { renderDefaults } from "./render-defaults.js";
import type { Vector4 } from "three";
import { x10Try } from "./address.js";

const choices=x10Try && typeof location!=="undefined" ? new URLSearchParams(location.search).getAll("mirrorAtlas") : [];
export const visibleAtlas=!!quality.water || renderDefaults.visibleAtlas || choices.length===1 && choices[0]==="visible";

// The stereo render uses a single viewport. Keep its width and seam intact
// and move the viewport vertically over a shorter texture. Each boundary
// lies on the original mip-3 grid. Include a full transparent mip-3 texel
// wherever the read can run off the new edge (CLAMP_TO_EDGE).
export class MirrorRows {
  private capacity=0;
  private full=0;
  private stable=0;

  fit(full:number, crop?:Vector4){
    if(full!==this.full){
      this.full=full;
      this.capacity=this.stable=0;
    }
    if(!crop || full%8!==0){
      this.capacity=full;this.stable=0;
      return {start:0,height:full};
    }
    const low=Math.max(0,8*Math.floor(crop.y/8)-8);
    const high=Math.min(full,8*Math.ceil((crop.y+crop.w)/8)+8);
    // Small head movements should only change the viewport. Grow at once,
    // shrink only after a sustained reduction, and reserve slack at edges.
    const wanted=Math.min(full,64*Math.ceil((high-low+16)/64));
    if(this.capacity<high-low){
      this.capacity=wanted;this.stable=0;
    }else if(wanted<this.capacity){
      if(++this.stable>=90){this.capacity=wanted;this.stable=0;}
    }else this.stable=0;
    const start=Math.max(0,Math.min(full-this.capacity,8*Math.floor((low+high-this.capacity)/16)));
    return {start,height:this.capacity};
  }
}

// Switch both eyes together. A brief glance at a small sliver of water
// should not reallocate the atlas. Restore detail immediately as it opens.
export class MirrorDensity {
  private reduced=false;
  private steady=0;
  private last?:object;
  choose(bank:object,mode:number,coverage:number,rough:number){
    if(bank!==this.last){this.reduced=false;this.steady=0;this.last=bank;}
    if(!(coverage<.58 && rough>=.4 && mode)){
      this.steady=0;this.reduced=false;
    }else if(!this.reduced){
      this.steady=coverage<.4?this.steady+1:0;
      if(this.steady>=45)this.reduced=true;
    }
    return mode===2?(this.reduced?.19:.27):mode===1?(this.reduced?.29:.32):.38;
  }
}
