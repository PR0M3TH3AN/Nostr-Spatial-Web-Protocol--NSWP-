import { valueNoise } from "./noise.js";

export const regions = {
  canyon:"Sandstone canyon", rockies:"Rocky Mountains",
  moor:"Scottish Highlands", fold:"Appalachians",
} as const;
export type RegionKind=keyof typeof regions;
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
function ramp(a:number,b:number,x:number) {
  const v=clamp((x-a)/(b-a));
  return v*v*(3-2*v);
}

// Normalized to the 640 m study. Use the same coordinates at other map
// sizes so the winding river, side ridges and loch keep their proportions.
export function regionalHeight(kind:RegionKind,seed:number,i:number,j:number,roughness:number) {
  const x=i*2.5,z=j*2.5,grain=roughness/60;
  // A sixteenth of a metre per noise unit in the study frame, with fractional
  // warp precision. Keep coordinates safe even at the last atlas address.
  const noise=(a:number,b:number,s:number,k:number)=>
    valueNoise(seed,Math.round(a*16),Math.round(b*16),s*16,k)/32767.5-1;
  const a=noise(x,z,148,1),b=noise(x,z,87,2),d=noise(x,z,43,3);
  const p=noise(x,z,24,4)*grain,f=noise(x,z,11,5)*grain,t=noise(x,z,5,6)*grain;
  const grit=3*p+1.5*f+0.8*t;
  switch(kind) {
    case "canyon": {
      const curve=78*noise(0,z,162,8)+29*noise(0,z,86,9)+10*noise(0,z,42,11);
      const dx=Math.abs(x-curve);
      const dist=dx+Math.min(1,dx/85)*(26*b+19*d+8*p+3*f);
      const gullies=Math.abs(noise(x,z+12*d,91,23));
      const cut=ramp(64,190,dx)*(1-ramp(0,0.14,gullies))*29;
      return (-5+10*ramp(9,18,dx)+10*ramp(15,45,dist)+49*ramp(40,54,dist)
        +13*ramp(52,89,dist)+41*ramp(87,97,dist)+17*ramp(98,146,dist)
        +ramp(18,105,dx)*(13*a+7*b+3*d+grit-cut))/165;
    }
    case "rockies": {
      const u=x+22*b+9*d+3*p,v=z+29*a+6*p;
      const crest=1-Math.abs(noise(u,v,112,15));
      const peak=1-Math.abs(noise(u,v,54,16));
      const massif=clamp(0.55+0.38*a+0.18*b-0.35*clamp(z/320));
      return (5+massif*(30+89*crest*crest+37*peak*peak+13*d+8*p+4*f+3*t)+12*b)/158;
    }
    case "moor": {
      const flank=Math.abs(x+40*a+23*b+10*d);
      const glen=ramp(51,245,flank+26*b+9*d);
      const basin=Math.sqrt((x+27*b+45)**2*3+(z+57)**2);
      return (12+glen*(68+32*a+22*b+6*d+grit)+6*a+5*b+2*d+0.45*grit
        -24*(1-ramp(65,144,basin)))/147;
    }
    case "fold": {
      const u=x*0.51+z*0.86+21*a+9*d+5*b,v=x*0.86-z*0.51;
      // Smooth triangular wave avoids engine-dependent cosine rounding.
      const phase=u/143;
      const band=ramp(0,0.5,Math.abs(phase-Math.floor(phase)-0.5));
      const spine=band*(0.75+0.25*band);
      return (9+(47+18*noise(u,v,133,30)+13*b)*spine+11*a+6*b+3*d+0.55*grit)/120;
    }
  }
}
