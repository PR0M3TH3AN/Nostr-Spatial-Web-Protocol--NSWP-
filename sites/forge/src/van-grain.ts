// Offline: tileable pits, flakes and raised rims. Repeat the 8 px border into
// the padding before filtering, keeping bilinear samples off the charts.
import {clamp} from "./vehicle-skin.js";
import {field} from "./vehicle-wear.js";

export function grainPatch(paint:Uint8Array,seed:number){
  const noise=field(seed);
  function relief(x:number,y:number){
    const a=noise(x*2,y*2),b=noise(x*8,y*8);
    const pits=noise(x*32,y*32),low=noise(x*4+74,y*4+91);
    return clamp(.24*a+.19*low+.22*b+.19*pits+.16*noise(x*16,y*16)
      -.24*clamp((pits-.69)*9)+.14*clamp(1-15*Math.abs(pits-.65)));
  }
  const srgb=(linear:number)=>Math.round(255*Math.pow(clamp(linear),1/2.2));
  for(let y=-8;y<136;y++)for(let x=-8;x<136;x++){
    const k=((1912+y)*2048+8+x)*4;
    paint[k]=srgb(.51+1.5*(relief(x-1,y)-relief(x+1,y)));
    paint[k+1]=srgb(.51+1.5*(relief(x,y-1)-relief(x,y+1)));
    paint[k+2]=srgb(noise(2*x,2*y));
    paint[k+3]=Math.round(255*clamp(.5+1.85*(relief(x,y)-.47)));
  }
}
