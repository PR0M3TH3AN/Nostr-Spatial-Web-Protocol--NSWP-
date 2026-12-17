// The author samples the unmodified neighbourhood once per point. Store
// only the result so workers, collaborators and undo never resample it.
export function smoothTarget(top:(x:number,z:number)=>number,x:number,y:number,z:number,radius:number){
  const heights:number[]=[];
  const step=Math.max(250,Math.round(radius*.38));
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    if(i*i+j*j>5||(!i&&!j))continue;
    const h=top(x+i*step,z+j*step);
    if(Number.isFinite(h))heights.push(h);
  }
  if(heights.length<4)return y;
  heights.sort((a,b)=>a-b);
  // Trim both tails. A line of bad samples can run down the centre of
  // the brush. Opposite sides of an ordinary sloping plane still balance.
  const cut=Math.floor(heights.length/4);
  let sum=0;
  for(let k=cut;k<heights.length-cut;k++)sum+=heights[k];
  const h=Math.round(sum/(heights.length-2*cut));
  // On a very tall isolated outlier, make progress in bounded passes.
  // A large gap to a ceiling above the cursor can be a cave roof.
  const limit=Math.round(smoothReach(radius)*.65);
  if(h-y>limit && top(x,z)>y+radius)return y;
  return Math.max(y-limit,Math.min(y+limit,h));
}

// Reach up to catch a needle and down to fill a pit, independently of
// horizontal falloff. Bound the extra work to a single chunk each way.
export const smoothReach=(radius:number)=>Math.max(radius,Math.min(8000,Math.max(4000,3*radius)));
