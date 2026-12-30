import {expect,it} from "vitest";
import {fineTiles,side} from "../src/surface-tiles.js";
import {plasterUV} from "../src/surface-plaster.js";

// A four-metre square at 32 samples/m. Sample across each pixel footprint
// at 1, 2 and 4 m under a grazing light and also test just pigment. Compare
// overlapping regions only, removing each region's own mean and contrast.
const n=128;
function wall(pixels:Uint8Array,distance:number,uv:typeof plasterUV) {
  const pigment=new Float64Array(n*n),lit=new Float64Array(n*n);
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)/32-2,y=(Math.floor(i/n)+.5)/32-2;
    const t=Math.min(1,(Math.hypot(distance,x,y)-.65)/(3-.65));
    const fade=1-t*t*(3-2*t);
    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
      const [u,v]=uv(x+dx*distance/600,y+dy*distance/600);
      const p=4*(side*side+(Math.floor(u*side)&255)+side*(Math.floor(v*side)&255));
      const b=pixels[p+2]-128;
      pigment[i]+=b*fade/9;
      lit[i]+=(b+.9*(pixels[p]-128)+.4*(pixels[p+1]-128))*fade/9;
    }
  }
  return {pigment,lit};
}
function repetition(values:Float64Array) {
  let peak=0;
  for(const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]])for(let lag=8;lag<=64;lag++){
    const w=n-lag*Math.abs(dx),h=n-lag*dy;
    let s=0,t=0,ss=0,tt=0,st=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*n+x+(dx<0?lag:0),a=values[i],b=values[i+lag*(dy*n+dx)];
      s+=a;t+=b;ss+=a*a;tt+=b*b;st+=a*b;
    }
    const count=w*h;
    peak=Math.max(peak,(st-s*t/count)/Math.sqrt((ss-s*s/count)*(tt-t*t/count)));
  }
  return peak;
}

it("rejects repeating plaster across 4 m and removes the fine layer at 4 m",()=>{
  const pixels=fineTiles();
  const control=repetition(wall(pixels,1,(x,y)=>[x*2,y*2]).lit);
  expect(control).toBeGreaterThan(.9);
  for(const distance of [1,2]){
    const {pigment,lit}=wall(pixels,distance,plasterUV);
    const peaks=[repetition(pigment),repetition(lit)];
    console.info({distance,control,peaks});
    expect(Math.max(...peaks)).toBeLessThan(.25);
    expect(Math.max(...lit)).toBeGreaterThan(5);
  }
  const far=wall(pixels,4,plasterUV);
  expect(far.pigment.every(v=>v===0) && far.lit.every(v=>v===0)).toBe(true);
});
