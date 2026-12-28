// Same test on authored views and the final full-resolution frame. RGB bytes in display order.
export function judgePixels(rgb) {
  let orange=0,dark=0;
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    // Strong orange only. Lamplight on wood is a paler orange, and it is meant to be there.
    if(r>115&&r>1.6*g&&g>1.26*b&&r-b>80)orange++;
    if(.21*r+.72*g+.07*b<45)dark++;
  }
  const pixels=rgb.length/3;
  return {orange:Math.round(100*orange/pixels),dark:Math.round(100*dark/pixels),
    tooOrange:orange>pixels*.28,tooDark:dark>pixels*.62};
}
